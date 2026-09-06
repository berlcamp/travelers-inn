// Integration test for the public portal booking path against the real local
// stack: a portal booking uses the shared engine, records source='portal', and
// auto-confirms; a fully-booked type is rejected.
//
// Run: npm run db:start && node supabase/tests/portal.test.mjs
import assert from "node:assert/strict";
import { adminBooking, resetIdentity } from "./_helpers.mjs";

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

const W = ["2026-09-10T14:00:00Z", "2026-09-12T12:00:00Z"]; // 2 nights

function one(data) {
  return Array.isArray(data) ? data[0] : data;
}

async function main() {
  console.log("public portal");
  await resetIdentity();
  const b = adminBooking();
  await b.from("bookings").delete().not("id", "is", null);
  await b.from("rooms").delete().not("id", "is", null);
  await b.from("room_types").delete().not("id", "is", null);

  // Single-room type so we can exhaust it.
  const { data: solo } = await b
    .from("room_types")
    .insert({ name: "Portal Solo", base_occupancy: 2, max_occupancy: 2, excess_person_rate: 0 })
    .select("id")
    .single();
  await b.from("rooms").insert({ room_type_id: solo.id, label: "P1" });
  const { data: tier } = await b
    .from("rate_tiers")
    .insert({ room_type_id: solo.id, label: "Overnight", kind: "overnight", price: 1200 })
    .select("id")
    .single();

  await test("a portal booking auto-confirms with source='portal'", async () => {
    const { data, error } = await b.rpc("fn_create_booking", {
      p_guest_name: "Web Guest",
      p_guest_phone: "09170000000",
      p_guest_email: "",
      p_room_type_id: solo.id,
      p_rate_tier_id: tier.id,
      p_guest_count: 2,
      p_check_in: W[0],
      p_check_out: W[1],
      p_source: "portal",
      p_notes: "",
    });
    assert.equal(error, null, error?.message);
    const row = one(data);
    assert.equal(row.source, "portal");
    assert.equal(row.status, "confirmed");
    assert.equal(Number(row.quoted_total), 2400, "2 nights × 1200");
  });

  await test("a second overlapping portal booking is rejected (no availability)", async () => {
    const { error } = await b.rpc("fn_create_booking", {
      p_guest_name: "Late Guest",
      p_guest_phone: "09171111111",
      p_guest_email: "",
      p_room_type_id: solo.id,
      p_rate_tier_id: tier.id,
      p_guest_count: 2,
      p_check_in: W[0],
      p_check_out: W[1],
      p_source: "portal",
      p_notes: "",
    });
    assert.ok(error, "expected a no-availability error");
    assert.match(error.message, /No rooms/i);
  });

  // ---- what the website may offer -----------------------------------------
  // Staff: "a room that is out of service, or already confirmed for the date
  // specified on the website, must not show as bookable." Both are decided by
  // fn_count_available, which is the only thing the portal cards read.
  await b.from("bookings").delete().not("id", "is", null);
  await b.from("rooms").delete().not("id", "is", null);

  const countFor = (checkIn, checkOut) =>
    b.rpc("fn_count_available", {
      p_room_type_id: solo.id,
      p_check_in: checkIn,
      p_check_out: checkOut,
    });

  // The window the SearchBar actually produces for "10 Sep", on the inn's
  // clock: 13:00 that day through 12:00 the next.
  const INN_NIGHT = ["2026-09-10T13:00:00+08:00", "2026-09-11T12:00:00+08:00"];

  await test("a room that is out of service is never offered", async () => {
    const { data: room } = await b
      .from("rooms")
      .insert({ room_type_id: solo.id, label: "P9", status: "out_of_service" })
      .select("id")
      .single();
    const { data: count } = await countFor(...INN_NIGHT);
    assert.equal(count, 0, "out of service is not sellable at any hour");
    await b.from("rooms").update({ status: "vacant" }).eq("id", room.id);
    const { data: back } = await countFor(...INN_NIGHT);
    assert.equal(back, 1, "and it comes back when the room returns to service");
  });

  await test("a room confirmed for that date is not offered for that date", async () => {
    // A 6-hour block from 2pm — the awkward case, because it occupies only
    // part of the day rather than the whole night.
    const { data: blockTier } = await b
      .from("rate_tiers")
      .insert({
        room_type_id: solo.id,
        label: "6 hrs",
        kind: "block",
        duration_hours: 6,
        price: 600,
      })
      .select("id")
      .single();
    const { error } = await b.rpc("fn_create_booking", {
      p_guest_name: "Afternoon Guest",
      p_guest_phone: "",
      p_guest_email: "",
      p_room_type_id: solo.id,
      p_rate_tier_id: blockTier.id,
      p_guest_count: 2,
      p_check_in: "2026-09-10T14:00:00+08:00",
      p_check_out: null,
      p_source: "walk_in",
      p_notes: "",
    });
    assert.equal(error, null, error?.message);

    const { data: count } = await countFor(...INN_NIGHT);
    assert.equal(count, 0, "the only room is taken that afternoon");
  });

  await test("the inn's window and a zoneless-parsed one are not interchangeable", async () => {
    // Why (portal)/book/page.tsx must read the URL's wall-clock dates with
    // fromInnClock: parsed with `new Date()` on a UTC server the same "10 Sep"
    // becomes 13:00Z–12:00Z, which the 2–8pm block does not overlap. The page
    // then advertised the room as bookable for a date it was confirmed on.
    // These two must keep disagreeing, or the distinction has been lost.
    const { data: shifted } = await countFor("2026-09-10T13:00:00Z", "2026-09-11T12:00:00Z");
    assert.equal(shifted, 1, "the shifted window misses the block entirely");
    const { data: inn } = await countFor(...INN_NIGHT);
    assert.equal(inn, 0, "the inn's own window sees it");
  });

  await b.from("bookings").delete().not("id", "is", null);
  await b.from("rooms").delete().not("id", "is", null);
  await b.from("room_types").delete().not("id", "is", null);
  await resetIdentity();

  if (process.exitCode) console.error(`\n${passed} passed, with failures.`);
  else console.log(`\nAll ${passed} tests passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
