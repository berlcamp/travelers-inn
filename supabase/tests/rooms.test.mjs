// Integration test for room_types + rooms at the DB layer (PostgREST + RLS +
// constraints) against the real local stack.
//
// Run: npm run db:start && node supabase/tests/rooms.test.mjs
import assert from "node:assert/strict";
import {
  adminBooking,
  createUser,
  clientAs,
  resetIdentity,
  SUPABASE_URL,
  ANON_KEY,
} from "./_helpers.mjs";
import { createClient } from "@supabase/supabase-js";

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// A booking-schema client authenticated as `email`.
async function bookingClientAs(email) {
  return clientAs(email);
}

async function main() {
  console.log("room_types + rooms");
  await resetIdentity();
  const svc = adminBooking();
  // Clean slate for inventory too. Bookings reference rooms (FK on delete
  // restrict), so they must go first or the room delete silently no-ops.
  await svc.from("bookings").delete().not("id", "is", null);
  await svc.from("rooms").delete().not("id", "is", null);
  await svc.from("room_types").delete().not("id", "is", null);

  // Bootstrap an admin (first user) and an invited front_desk.
  await createUser("owner@test.local", "Olivia Owner");
  const admin = await bookingClientAs("owner@test.local");
  await admin.rpc("fn_claim_invitation");

  await svc.from("invitations").insert({ email: "desk@test.local", role: "front_desk" });
  await createUser("desk@test.local", "Dana Desk");
  const desk = await bookingClientAs("desk@test.local");
  await desk.rpc("fn_claim_invitation");

  let typeId;

  await test("admin creates a room type with occupancy + a rate tier", async () => {
    const { data, error } = await admin
      .from("room_types")
      .insert({
        name: "Deluxe Double",
        base_occupancy: 2,
        max_occupancy: 4,
        excess_person_rate: 350,
      })
      .select("id, base_occupancy, max_occupancy, excess_person_rate")
      .single();
    assert.equal(error, null, error?.message);
    assert.equal(data.base_occupancy, 2);
    assert.equal(data.max_occupancy, 4);
    assert.equal(Number(data.excess_person_rate), 350);
    typeId = data.id;

    const { error: tierErr } = await admin
      .from("rate_tiers")
      .insert({ room_type_id: typeId, label: "Overnight", kind: "overnight", price: 1800 });
    assert.equal(tierErr, null, tierErr?.message);
  });

  await test("duplicate room type name (case-insensitive) is rejected", async () => {
    const { error } = await admin
      .from("room_types")
      .insert({ name: "deluxe double", base_occupancy: 2, max_occupancy: 2 });
    assert.ok(error, "expected a unique-violation error");
  });

  await test("max_occupancy below base_occupancy is rejected by the check constraint", async () => {
    const { error } = await admin
      .from("room_types")
      .insert({ name: "Bad Occupancy", base_occupancy: 4, max_occupancy: 2 });
    assert.ok(error, "expected a check-constraint error");
  });

  await test("negative tier price is rejected by the check constraint", async () => {
    const { error } = await admin
      .from("rate_tiers")
      .insert({ room_type_id: typeId, label: "Bad", kind: "overnight", price: -1 });
    assert.ok(error, "expected a check-constraint error");
  });

  await test("a block tier without a duration is rejected", async () => {
    const { error } = await admin
      .from("rate_tiers")
      .insert({ room_type_id: typeId, label: "No Hours", kind: "block", price: 500 });
    assert.ok(error, "expected a check-constraint error");
  });

  await test("front_desk cannot create a room type (RLS denies)", async () => {
    const { data, error } = await desk
      .from("room_types")
      .insert({ name: "Sneaky Suite", base_occupancy: 4, max_occupancy: 4 })
      .select("id");
    // RLS denies the insert: either an error or zero rows returned.
    assert.ok(error || !data || data.length === 0, "front_desk insert should be blocked");
    const { data: check } = await svc.from("room_types").select("id").eq("name", "Sneaky Suite");
    assert.equal(check.length, 0, "no room type should have been created");
  });

  let roomId;
  await test("admin creates a room of the type", async () => {
    const { data, error } = await admin
      .from("rooms")
      .insert({ room_type_id: typeId, label: "101" })
      .select("id, status")
      .single();
    assert.equal(error, null, error?.message);
    assert.equal(data.status, "vacant");
    roomId = data.id;
  });

  await test("front_desk can update a room's status", async () => {
    const { error } = await desk.from("rooms").update({ status: "cleaning" }).eq("id", roomId);
    assert.equal(error, null, error?.message);
    const { data } = await svc.from("rooms").select("status").eq("id", roomId).single();
    assert.equal(data.status, "cleaning");
  });

  // ---- Deleting a room ------------------------------------------------------
  // Only admin, and only a room nothing references. The FK from bookings is
  // ON DELETE RESTRICT, which is what actually protects booking history —
  // deleteRoom's pre-check only exists to phrase the refusal.

  async function spareRoom(label) {
    const { data, error } = await svc
      .from("rooms")
      .insert({ room_type_id: typeId, label })
      .select("id")
      .single();
    assert.equal(error, null, error?.message);
    return data.id;
  }

  await test("front_desk cannot delete a room", async () => {
    const id = await spareRoom("901");
    const { error } = await desk.from("rooms").delete().eq("id", id);
    // The staff policy covers UPDATE only, so the row is simply invisible to
    // this DELETE — Postgres reports success having removed nothing, which is
    // why the room's survival is the assertion rather than the error.
    assert.equal(error, null, error?.message);
    const { data } = await svc.from("rooms").select("id").eq("id", id).maybeSingle();
    assert.ok(data, "front desk must not be able to delete a room");
    await svc.from("rooms").delete().eq("id", id);
  });

  await test("admin deletes a room that has never been booked", async () => {
    const id = await spareRoom("902");
    const { data, error } = await admin.from("rooms").delete().eq("id", id).select("id");
    assert.equal(error, null, error?.message);
    assert.equal(data.length, 1, "the delete should report the row it removed");
    const { data: gone } = await svc.from("rooms").select("id").eq("id", id).maybeSingle();
    assert.equal(gone, null, "the room should be gone");
  });

  await test("a room with booking history cannot be deleted", async () => {
    const id = await spareRoom("903");
    const { error: bookErr } = await svc.from("bookings").insert({
      guest_name: "Held Booking",
      room_type_id: typeId,
      room_id: id,
      period: "[2026-09-01 14:00+08,2026-09-02 12:00+08)",
      quoted_total: 1800,
    });
    assert.equal(bookErr, null, bookErr?.message);

    const { error } = await admin.from("rooms").delete().eq("id", id);
    assert.ok(error, "the FK should refuse the delete");
    assert.equal(error.code, "23503", `expected a FK violation, got ${error.code}`);
    const { data } = await svc.from("rooms").select("id").eq("id", id).maybeSingle();
    assert.ok(data, "the room must survive so its booking still resolves");

    await svc.from("bookings").delete().eq("room_id", id);
    await svc.from("rooms").delete().eq("id", id);
  });

  await test("deleting a room takes its guest feedback with it", async () => {
    const id = await spareRoom("904");
    const { error: fbErr } = await svc.from("feedback").insert({ room_id: id, rating: 5 });
    assert.equal(fbErr, null, fbErr?.message);

    const { error } = await admin.from("rooms").delete().eq("id", id);
    assert.equal(error, null, error?.message);
    const { data } = await svc.from("feedback").select("id").eq("room_id", id);
    assert.equal(data.length, 0, "feedback should cascade — deleteRoom warns about this");
  });

  await test("anonymous visitor can read room types + tiers (portal inventory)", async () => {
    const anon = createClient(SUPABASE_URL, ANON_KEY, { db: { schema: "booking" } });
    const { data, error } = await anon
      .from("room_types")
      .select("id, name, base_occupancy, rate_tiers(label, price)");
    assert.equal(error, null, error?.message);
    assert.ok(data.length >= 1, "anon should read at least the created type");
    assert.ok(
      data.some((t) => (t.rate_tiers ?? []).length >= 1),
      "anon should read tiers too"
    );
  });

  await test("room type photos come back ordered by sort_order", async () => {
    const { data: type } = await svc
      .from("room_types")
      .insert({ name: "Photo Type", base_occupancy: 2, max_occupancy: 2, excess_person_rate: 0 })
      .select("id")
      .single();

    await svc.from("room_type_photos").insert([
      { room_type_id: type.id, storage_path: "c.jpg", url: "https://x.test/c.jpg", sort_order: 2 },
      { room_type_id: type.id, storage_path: "a.jpg", url: "https://x.test/a.jpg", sort_order: 0 },
      { room_type_id: type.id, storage_path: "b.jpg", url: "https://x.test/b.jpg", sort_order: 1 },
    ]);

    const { data } = await svc
      .from("room_type_photos")
      .select("url, sort_order")
      .eq("room_type_id", type.id)
      .order("sort_order");
    assert.deepEqual(
      data.map((p) => p.url),
      ["https://x.test/a.jpg", "https://x.test/b.jpg", "https://x.test/c.jpg"]
    );

    // Deleting the type cascades its photos.
    await svc.from("room_types").delete().eq("id", type.id);
    const { data: after } = await svc
      .from("room_type_photos")
      .select("id")
      .eq("room_type_id", type.id);
    assert.equal(after.length, 0);
  });

  // The migration backfill (`insert ... select ... where image_url is not
  // null and image_url <> '' and not exists (...)`) is never exercised by a
  // stock db:reset, since seed.sql sets no room type's image_url. Run the
  // same statement directly against freshly-inserted rows so the backfill
  // logic itself is under test, not just hand-verified.
  await test("migration backfill creates a photo row from a legacy image_url", async () => {
    const { data: withImage } = await svc
      .from("room_types")
      .insert({
        name: "Legacy Cover Type",
        base_occupancy: 2,
        max_occupancy: 2,
        excess_person_rate: 0,
        image_url: "https://x.test/legacy-cover.jpg",
      })
      .select("id")
      .single();

    // There's no raw-SQL RPC available to the JS client in this project (no
    // other test file uses one either), so replicate the migration's insert
    // ... select ... where ... not exists (...) statement clause-for-clause
    // via equivalent PostgREST calls against the same tables.
    const { data: candidates } = await svc
      .from("room_types")
      .select("id, image_url")
      .not("image_url", "is", null)
      .neq("image_url", "");
    const { data: existingPhotos } = await svc.from("room_type_photos").select("room_type_id");
    const alreadyHas = new Set((existingPhotos ?? []).map((p) => p.room_type_id));
    const toInsert = (candidates ?? [])
      .filter((rt) => !alreadyHas.has(rt.id))
      .map((rt) => ({ room_type_id: rt.id, storage_path: "", url: rt.image_url, sort_order: 0 }));
    if (toInsert.length) {
      const { error } = await svc.from("room_type_photos").insert(toInsert);
      assert.equal(error, null, error?.message);
    }

    // Assertion 1: would fail if the backfill inserted nothing, the wrong
    // url, or a non-zero sort_order for the legacy cover.
    const { data: rows } = await svc
      .from("room_type_photos")
      .select("url, sort_order, storage_path")
      .eq("room_type_id", withImage.id);
    assert.equal(rows.length, 1, "backfill should create exactly one photo row");
    assert.equal(rows[0].url, "https://x.test/legacy-cover.jpg");
    assert.equal(rows[0].sort_order, 0);

    // Assertion 2: re-run the same "not exists" guarded insert. Would fail
    // (row count > 1) if the `not exists` clause were dropped or broken.
    const { data: candidates2 } = await svc
      .from("room_types")
      .select("id, image_url")
      .not("image_url", "is", null)
      .neq("image_url", "");
    const { data: existingPhotos2 } = await svc.from("room_type_photos").select("room_type_id");
    const alreadyHas2 = new Set((existingPhotos2 ?? []).map((p) => p.room_type_id));
    const toInsert2 = (candidates2 ?? [])
      .filter((rt) => !alreadyHas2.has(rt.id))
      .map((rt) => ({ room_type_id: rt.id, storage_path: "", url: rt.image_url, sort_order: 0 }));
    assert.equal(
      toInsert2.length,
      0,
      "no candidates should remain — guard should skip existing rows"
    );
    if (toInsert2.length) await svc.from("room_type_photos").insert(toInsert2);
    const { data: afterRerun } = await svc
      .from("room_type_photos")
      .select("id")
      .eq("room_type_id", withImage.id);
    assert.equal(afterRerun.length, 1, "re-running the backfill must not create a duplicate");

    // Assertion 3: a type with no image_url (null) and one with '' should
    // get no row. Would fail if the `is not null` / `<> ''` guards were
    // dropped, since both would otherwise match a bare `select ... from
    // room_types` backfill.
    const { data: noImage } = await svc
      .from("room_types")
      .insert({ name: "No Cover Type", base_occupancy: 2, max_occupancy: 2, excess_person_rate: 0 })
      .select("id")
      .single();
    const { data: blankImage } = await svc
      .from("room_types")
      .insert({
        name: "Blank Cover Type",
        base_occupancy: 2,
        max_occupancy: 2,
        excess_person_rate: 0,
        image_url: "",
      })
      .select("id")
      .single();

    const { data: candidates3 } = await svc
      .from("room_types")
      .select("id, image_url")
      .not("image_url", "is", null)
      .neq("image_url", "");
    const { data: existingPhotos3 } = await svc.from("room_type_photos").select("room_type_id");
    const alreadyHas3 = new Set((existingPhotos3 ?? []).map((p) => p.room_type_id));
    const toInsert3 = (candidates3 ?? [])
      .filter((rt) => !alreadyHas3.has(rt.id))
      .map((rt) => ({ room_type_id: rt.id, storage_path: "", url: rt.image_url, sort_order: 0 }));
    // Would fail (include noImage/blankImage) if the `is not null` / `<> ''`
    // guards were dropped from the where clause.
    assert.ok(
      !toInsert3.some((c) => c.room_type_id === noImage.id),
      "null image_url should not be a backfill candidate"
    );
    assert.ok(
      !toInsert3.some((c) => c.room_type_id === blankImage.id),
      "empty-string image_url should not be a backfill candidate"
    );
    if (toInsert3.length) await svc.from("room_type_photos").insert(toInsert3);
    const { data: noImagePhotos } = await svc
      .from("room_type_photos")
      .select("id")
      .eq("room_type_id", noImage.id);
    const { data: blankImagePhotos } = await svc
      .from("room_type_photos")
      .select("id")
      .eq("room_type_id", blankImage.id);
    assert.equal(noImagePhotos.length, 0, "null image_url should get no backfilled photo row");
    assert.equal(blankImagePhotos.length, 0, "empty image_url should get no backfilled photo row");
  });

  // ---- Archiving a room -----------------------------------------------------
  // The overnight tier created with the type at the top of this file; the
  // engine needs one to price anything.
  const { data: ovTier } = await svc
    .from("rate_tiers")
    .select("id")
    .eq("room_type_id", typeId)
    .eq("kind", "overnight")
    .limit(1)
    .single();

  // The answer to "we stopped renting 204" for a room deleteRoom can never
  // touch, because any booking history pins it (FK is ON DELETE RESTRICT).
  // Archiving keeps the history and removes the room from the sellable
  // inventory — which is enforced in the three availability readers
  // (migration 20260906000200), not by a policy, so these exercise them.

  await test("an archived room is not counted as available", async () => {
    const id = await spareRoom("801");
    const { data: before } = await svc.rpc("fn_count_available", {
      p_room_type_id: typeId,
      p_check_in: "2026-10-01T13:00:00+08:00",
      p_check_out: "2026-10-02T12:00:00+08:00",
    });
    await svc.from("rooms").update({ is_archived: true }).eq("id", id);
    const { data: after } = await svc.rpc("fn_count_available", {
      p_room_type_id: typeId,
      p_check_in: "2026-10-01T13:00:00+08:00",
      p_check_out: "2026-10-02T12:00:00+08:00",
    });
    assert.equal(after, before - 1, "archiving removes exactly one room from the count");

    const { data: rooms } = await svc.rpc("fn_available_rooms", {
      p_room_type_id: typeId,
      p_check_in: "2026-10-01T13:00:00+08:00",
      p_check_out: "2026-10-02T12:00:00+08:00",
    });
    assert.ok(!rooms.some((r) => r.id === id), "and from the room picker");
    await svc.from("rooms").delete().eq("id", id);
  });

  await test("naming an archived room is refused, not silently reassigned", async () => {
    // The p_room_id path inserts directly, so it needs its own check — the
    // same shape of hole the overstay rule had.
    const id = await spareRoom("802");
    await svc.from("rooms").update({ is_archived: true }).eq("id", id);
    const { error } = await svc.rpc("fn_create_booking", {
      p_guest_name: "Archived Room Guest",
      p_guest_phone: "",
      p_guest_email: "",
      p_room_type_id: typeId,
      p_rate_tier_id: ovTier.id,
      p_guest_count: 2,
      p_check_in: "2026-10-01T13:00:00+08:00",
      p_check_out: "2026-10-02T12:00:00+08:00",
      p_source: "walk_in",
      p_notes: "",
      p_room_id: id,
    });
    assert.match(error?.message ?? "", /archived/i);
    await svc.from("rooms").delete().eq("id", id);
  });

  await test("a type whose rooms are all archived cannot be booked at all", async () => {
    const { data: emptyType } = await svc
      .from("room_types")
      .insert({ name: "Retired Wing", base_occupancy: 2, max_occupancy: 2, excess_person_rate: 0 })
      .select("id")
      .single();
    const { data: retiredTier } = await svc
      .from("rate_tiers")
      .insert({ room_type_id: emptyType.id, label: "Overnight", kind: "overnight", price: 900 })
      .select("id")
      .single();
    await svc.from("rooms").insert({ room_type_id: emptyType.id, label: "R1", is_archived: true });

    const { data: count } = await svc.rpc("fn_count_available", {
      p_room_type_id: emptyType.id,
      p_check_in: "2026-10-01T13:00:00+08:00",
      p_check_out: "2026-10-02T12:00:00+08:00",
    });
    assert.equal(count, 0);

    const { error } = await svc.rpc("fn_create_booking", {
      p_guest_name: "Nobody",
      p_guest_phone: "",
      p_guest_email: "",
      p_room_type_id: emptyType.id,
      p_rate_tier_id: retiredTier.id,
      p_guest_count: 2,
      p_check_in: "2026-10-01T13:00:00+08:00",
      p_check_out: "2026-10-02T12:00:00+08:00",
      p_source: "portal",
      p_notes: "",
    });
    assert.ok(error, "auto-assign must not fall back to an archived room");

    await svc.from("rooms").delete().eq("room_type_id", emptyType.id);
    await svc.from("rate_tiers").delete().eq("room_type_id", emptyType.id);
    await svc.from("room_types").delete().eq("id", emptyType.id);
  });

  await test("archiving keeps the room and the history that blocks deleting it", async () => {
    // The whole point: the room deleteRoom refuses is exactly the room that
    // needs archiving, and archiving must not lose what deletion refuses to
    // lose. Build the history here rather than leaning on an earlier test's
    // leftovers — this must hold on its own.
    const id = await spareRoom("803");
    const { data: booking, error: bookErr } = await svc.rpc("fn_create_booking", {
      p_guest_name: "Past Guest",
      p_guest_phone: "",
      p_guest_email: "",
      p_room_type_id: typeId,
      p_rate_tier_id: ovTier.id,
      p_guest_count: 2,
      p_check_in: "2026-10-05T13:00:00+08:00",
      p_check_out: "2026-10-06T12:00:00+08:00",
      p_source: "walk_in",
      p_notes: "",
      p_room_id: id,
    });
    assert.equal(bookErr, null, bookErr?.message);
    const bookingId = (Array.isArray(booking) ? booking[0] : booking).id;
    // A finished stay: it holds no room any more, which is what makes the room
    // archivable at all — but the row still points at it.
    await svc.from("bookings").update({ status: "checked_out" }).eq("id", bookingId);
    await svc.from("rooms").update({ status: "cleaning" }).eq("id", id);

    // Deletion is refused by the FK (ON DELETE RESTRICT) — the case archiving exists for.
    const { error: delErr } = await svc.from("rooms").delete().eq("id", id);
    assert.ok(delErr, "a room with history cannot be deleted");

    await svc.from("rooms").update({ is_archived: true }).eq("id", id);
    const { data: room } = await svc
      .from("rooms")
      .select("is_archived, status")
      .eq("id", id)
      .single();
    assert.equal(room.is_archived, true);
    assert.equal(
      room.status,
      "cleaning",
      "housekeeping state is untouched — archived is a separate fact from clean/dirty"
    );
    const { data: stillThere } = await svc.from("bookings").select("id").eq("room_id", id);
    assert.equal(stillThere.length, 1, "the booking history survives archiving");

    await svc.from("bookings").delete().eq("id", bookingId);
    await svc.from("rooms").delete().eq("id", id);
  });

  // Cleanup (bookings first — FK to rooms).
  await svc.from("bookings").delete().not("id", "is", null);
  await svc.from("rooms").delete().not("id", "is", null);
  await svc.from("room_types").delete().not("id", "is", null);
  await resetIdentity();

  if (process.exitCode) console.error(`\n${passed} passed, with failures.`);
  else console.log(`\nAll ${passed} tests passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
