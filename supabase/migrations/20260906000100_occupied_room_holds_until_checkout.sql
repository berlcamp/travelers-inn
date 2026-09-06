-- ============================================================
-- Travelers Inn · A checked-in guest holds the room until they are CHECKED OUT
--
-- Reported by staff: "the system still accepts a booking even when we're fully
-- booked." Reproduced against the real stack — and it is not a false alarm, it
-- puts two guests in one room:
--
--   Two 12-hour blocks taken at 20:00, both due out at 08:00. Both guests are
--   checked in. At 09:00 neither has been checked out — the rooms are flagged
--   `occupied` and both guests are physically still inside.
--     fn_count_available(...now, now+20h)  ->  2      (!!)
--     fn_create_booking(... walk-in at now) -> accepted into room 101,
--                                              on top of the guest in it.
--
-- Cause: availability was derived from the BOOKED WINDOW alone. The instant a
-- stay's booked check-out passed, its `checked_in` row stopped blocking the
-- room — even though the only thing that actually frees a room is somebody
-- pressing "Check out". The no_overlap GiST constraint cannot catch this
-- either, and never could: the two periods genuinely do not overlap, which is
-- exactly why the booking sailed through. The constraint answers "can these two
-- BOOKINGS coexist?"; nobody was answering "is anyone still in the room?".
--
-- The rule added here: a `checked_in` booking whose booked check-out has passed
-- holds its room RIGHT UP TO THE PRESENT MOMENT. So:
--
--   * a walk-in for now  -> refused while the previous guest is still in    ✓
--   * checking that guest out -> the hold vanishes instantly, room sellable ✓
--   * a guest inside their booked window -> unchanged (greatest is the       ✓
--     booked end; same-day turnover at exactly 12:00 still works, because
--     the ordinary test stays the half-open `&&` it always was)
--   * an ADVANCE reservation for tomorrow / next week -> unaffected, because  ✓
--     its window starts after now. This is the whole reason the hold stops at
--     now() instead of running to infinity: an overstaying guest must not cost
--     the inn a portal reservation for next Tuesday.
--
-- The hold also EXPIRES 24 hours past the booked check-out, and that bound is
-- the important half of the design rather than a detail. Without it the rule
-- is unbounded in the other direction: one stay that nobody ever pressed
-- "Check out" on would hold its room for the rest of time, and the only
-- symptom staff would ever see is rooms quietly going missing from
-- availability with no booking to explain it -- a worse bug than the one being
-- fixed, and a much harder one to diagnose. A guest still in the room is a
-- fact with a shelf life: within a day of their due-out time they are
-- plausibly still there and the room must not be sold; a week later the row is
-- not an occupant, it is a check-out somebody forgot to press, and holding the
-- room helps nobody. 24 hours is one inn-day, comfortably longer than any real
-- overstay the desk would not have already noticed.
--
-- Deliberately NOT keyed off `rooms.status = 'occupied'`, which is the other
-- obvious signal: that column is HOUSEKEEPING state, and this codebase already
-- decided it is not trustworthy as occupancy (features/rooms/occupancy.ts --
-- "a stale value is just a wrong word on a screen"). Occupancy is derived from
-- bookings everywhere else; it is derived from bookings here too.
--
-- It is deliberately NOT in the exclusion constraint. An index predicate must
-- be immutable and `now()` is not, so this can only live in the availability
-- path. That split is honest about what each layer is for: the constraint is
-- the double-booking guarantee over booked windows and is unchanged, this is
-- the "somebody is still in there" rule and it is time-dependent by nature.
--
-- The predicate below is repeated verbatim in all three readers, matching how
-- the status list is already repeated across them. Change one, change all three:
--
--   b.period && <requested window>
--   or (b.status = 'checked_in'
--       and upper(b.period) <= now()
--       and upper(b.period) > now() - interval '24 hours'
--       and <start> <= now())
-- ============================================================

-- ---- how many rooms of a type are free --------------------------------------
create or replace function booking.fn_count_available(
  p_room_type_id uuid, p_check_in timestamptz, p_check_out timestamptz
) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from booking.rooms r
  where r.room_type_id = p_room_type_id
    and r.status <> 'out_of_service'
    and not exists (
      select 1 from booking.bookings b
      where b.room_id = r.id
        and b.status in ('pending_verification', 'confirmed', 'checked_in')
        and (
          b.period && tstzrange(p_check_in, p_check_out, '[)')
          -- Still in the room: checked in, past their booked check-out, and
          -- nobody has checked them out. They hold it up to this moment.
          or (b.status = 'checked_in'
              and upper(b.period) <= now()
              and upper(b.period) > now() - interval '24 hours'
              and p_check_in <= now())
        )
    );
$$;

-- ---- which rooms of a type are free -----------------------------------------
create or replace function booking.fn_available_rooms(
  p_room_type_id uuid,
  p_check_in timestamptz,
  p_check_out timestamptz,
  p_exclude_booking uuid default null
) returns setof booking.rooms language sql stable security definer set search_path = '' as $$
  select r.* from booking.rooms r
  where r.room_type_id = p_room_type_id
    and r.status <> 'out_of_service'
    and not exists (
      select 1 from booking.bookings b
      where b.room_id = r.id
        and b.status in ('pending_verification', 'confirmed', 'checked_in')
        and (p_exclude_booking is null or b.id <> p_exclude_booking)
        and (
          b.period && tstzrange(p_check_in, p_check_out, '[)')
          or (b.status = 'checked_in'
              and upper(b.period) <= now()
              and upper(b.period) > now() - interval '24 hours'
              and p_check_in <= now())
        )
    )
  order by r.label;
$$;

-- ---- the booking engine ------------------------------------------------------
-- Signature is unchanged, so this is a plain replace: no drop, and every
-- existing caller (walk-in action, portal action, tests) is untouched.
create or replace function booking.fn_create_booking(
  p_guest_name text,
  p_guest_phone text,
  p_guest_email text,
  p_room_type_id uuid,
  p_rate_tier_id uuid,
  p_guest_count int,
  p_check_in timestamptz,
  p_check_out timestamptz,
  p_source booking.booking_source,
  p_notes text default null,
  p_status booking.booking_status default 'confirmed',
  p_room_id uuid default null
) returns booking.bookings language plpgsql security definer set search_path = '' as $$
declare
  v_type booking.room_types;
  v_tier booking.rate_tiers;
  v_check_out timestamptz;
  v_period tstzrange;
  v_nights int;
  v_excess_heads int;
  v_excess_per_unit numeric(10,2);
  v_total numeric(10,2);
  v_room record;
  v_picked booking.rooms;
  v_booking booking.bookings;
  v_held int;
  v_held_labels text;
begin
  if p_status not in ('confirmed', 'pending_verification') then
    raise exception 'A new booking must start confirmed or pending verification.';
  end if;

  select * into v_type from booking.room_types where id = p_room_type_id and is_active;
  if v_type.id is null then
    raise exception 'That room type is not bookable.';
  end if;

  select * into v_tier from booking.rate_tiers
    where id = p_rate_tier_id and room_type_id = p_room_type_id and is_active;
  if v_tier.id is null then
    raise exception 'That rate is not available for this room type.';
  end if;

  if p_guest_count < 1 then
    raise exception 'At least one guest is required.';
  end if;
  if p_guest_count > v_type.max_occupancy then
    raise exception 'This room accommodates at most % guests.', v_type.max_occupancy;
  end if;

  -- Validate the named room BEFORE pricing, so a bad room id fails on its own
  -- terms rather than as a surprise at insert time.
  if p_room_id is not null then
    select * into v_picked from booking.rooms where id = p_room_id;
    if v_picked.id is null then
      raise exception 'That room does not exist.';
    end if;
    if v_picked.room_type_id <> p_room_type_id then
      raise exception 'Room % is not of the selected room type.', v_picked.label;
    end if;
    if v_picked.status = 'out_of_service' then
      raise exception 'Room % is out of service.', v_picked.label;
    end if;
    -- The named-room path inserts directly and leans on no_overlap to referee.
    -- An overstaying guest is invisible to that constraint (their booked window
    -- has already ended), so this is the only place that can catch them — and
    -- it must, or naming the room would be a way around the loop's check below.
    if exists (
      select 1 from booking.bookings b
      where b.room_id = p_room_id
        and b.status = 'checked_in'
        and upper(b.period) <= now()
        and upper(b.period) > now() - interval '24 hours'
        and p_check_in <= now()
    ) then
      raise exception
        'Room % still has a guest in it — check them out before booking it again.',
        v_picked.label;
    end if;
  end if;

  v_excess_heads := greatest(0, p_guest_count - v_type.base_occupancy);
  v_excess_per_unit := v_excess_heads * v_type.excess_person_rate;

  if v_tier.kind = 'block' then
    v_check_out := p_check_in + make_interval(hours => v_tier.duration_hours);
    v_total := v_tier.price + v_excess_per_unit;
  else
    if p_check_out <= p_check_in then
      raise exception 'Check-out must be after check-in.';
    end if;
    v_nights := greatest(1, ceil(extract(epoch from (p_check_out - p_check_in)) / 86400.0)::int);
    v_check_out := p_check_out;
    v_total := (v_tier.price + v_excess_per_unit) * v_nights;
  end if;

  v_period := tstzrange(p_check_in, v_check_out, '[)');

  -- Named room: one attempt, and losing the race is an error rather than a
  -- fallback. The exclusion constraint is still what decides, so this is as
  -- race-safe as the loop below — it just reports instead of substituting.
  if p_room_id is not null then
    begin
      insert into booking.bookings
        (guest_name, guest_phone, guest_email, room_type_id, room_id, rate_tier_id,
         guest_count, period, source, status, quoted_total, notes, created_by)
      values
        (p_guest_name, nullif(p_guest_phone, ''), nullif(p_guest_email, ''),
         p_room_type_id, p_room_id, p_rate_tier_id, p_guest_count, v_period, p_source,
         p_status, v_total, nullif(p_notes, ''), (select auth.uid()))
      returning * into v_booking;
      return v_booking;
    exception when exclusion_violation then
      raise exception 'Room % is already booked for those dates.', v_picked.label;
    end;
  end if;

  for v_room in
    select r.id from booking.rooms r
    where r.room_type_id = p_room_type_id
      and r.status <> 'out_of_service'
      and not exists (
        select 1 from booking.bookings b
        where b.room_id = r.id
          and b.status in ('pending_verification', 'confirmed', 'checked_in')
          and (
            b.period && v_period
            or (b.status = 'checked_in'
                and upper(b.period) <= now()
                and upper(b.period) > now() - interval '24 hours'
                and p_check_in <= now())
          )
      )
    order by r.label
  loop
    begin
      insert into booking.bookings
        (guest_name, guest_phone, guest_email, room_type_id, room_id, rate_tier_id,
         guest_count, period, source, status, quoted_total, notes, created_by)
      values
        (p_guest_name, nullif(p_guest_phone, ''), nullif(p_guest_email, ''),
         p_room_type_id, v_room.id, p_rate_tier_id, p_guest_count, v_period, p_source,
         p_status, v_total, nullif(p_notes, ''), (select auth.uid()))
      returning * into v_booking;
      return v_booking;
    exception when exclusion_violation then
      -- Lost the race for this room; try the next free one.
      continue;
    end;
  end loop;

  -- Say WHICH kind of "full" this is. "No rooms are free" sent staff looking
  -- for a booking that isn't there, because the room is being held by a guest
  -- whose stay has already ended on paper -- the exact confusion that got this
  -- reported as "it still accepts bookings when we're full". Naming the rooms
  -- turns it into an instruction: check those guests out and the rooms return.
  select count(*)::int, string_agg(r.label, ', ' order by r.label)
    into v_held, v_held_labels
  from booking.rooms r
  where r.room_type_id = p_room_type_id
    and r.status <> 'out_of_service'
    and exists (
      select 1 from booking.bookings b
      where b.room_id = r.id
        and b.status = 'checked_in'
        and upper(b.period) <= now()
        and upper(b.period) > now() - interval '24 hours'
    )
    and not exists (
      select 1 from booking.bookings b
      where b.room_id = r.id
        and b.status in ('pending_verification', 'confirmed', 'checked_in')
        and b.period && v_period
    );

  if v_held > 0 then
    raise exception
      'No rooms of that type are free. Room(s) % still have guests who have not been checked out — check them out to free the room.',
      v_held_labels;
  end if;

  raise exception 'No rooms of that type are free for those dates.';
end;
$$;

-- All three are `create or replace` over an EXISTING signature, which preserves
-- privileges — no new function object is minted, so migration 1's default-
-- privileges trap (see 20260726000600) does not fire here. Re-stated anyway:
-- it is idempotent, and the one thing that must never silently drift on this
-- schema is who can execute the booking engine.
revoke execute on function booking.fn_count_available(uuid, timestamptz, timestamptz)
  from public, anon;
grant execute on function booking.fn_count_available(uuid, timestamptz, timestamptz)
  to authenticated, service_role;

revoke execute on function booking.fn_available_rooms(uuid, timestamptz, timestamptz, uuid)
  from public, anon;
grant execute on function booking.fn_available_rooms(uuid, timestamptz, timestamptz, uuid)
  to authenticated, service_role;

revoke execute on function booking.fn_create_booking(
  text, text, text, uuid, uuid, integer, timestamptz, timestamptz,
  booking.booking_source, text, booking.booking_status, uuid
) from public, anon;
grant execute on function booking.fn_create_booking(
  text, text, text, uuid, uuid, integer, timestamptz, timestamptz,
  booking.booking_source, text, booking.booking_status, uuid
) to authenticated, service_role;
