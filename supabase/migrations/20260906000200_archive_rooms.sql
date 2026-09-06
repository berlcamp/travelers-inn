-- ============================================================
-- Travelers Inn · Archiving a room
--
-- A room that the inn stops renting -- converted to storage, taken out of the
-- let, renumbered -- could not be removed from the system. deleteRoom refuses
-- any room with a booking against it (features/rooms/actions.ts, and the
-- rooms FK is `on delete restrict`), which is every room that has ever been
-- sold. So retired rooms stayed on the list forever, and the only lever staff
-- had was `out_of_service`.
--
-- out_of_service is the wrong lever, and deliberately so. It is a HOUSEKEEPING
-- state -- "this room is broken, we are fixing it" -- and it belongs on the
-- board precisely so somebody keeps seeing it. Retirement is the opposite: the
-- room should leave the board and stay gone. Two different facts, so a
-- separate column rather than a fifth room_status value; folding it into the
-- enum would also put "Archived" in the housekeeping dropdown next to
-- "Cleaning", and cost an archived room the housekeeping state it had.
--
-- is_archived is therefore orthogonal to status, and the room keeps its
-- history: every past booking, payment and piece of feedback still points at
-- it, and every report that ever counted it still counts it. Only the future
-- changes -- an archived room is not part of the sellable inventory.
-- ============================================================

alter table booking.rooms
  add column if not exists is_archived boolean not null default false;

-- Every availability read filters on this, and the live inventory is the small
-- side of the split, so index that half only.
create index if not exists rooms_active_idx
  on booking.rooms (room_type_id, label) where not is_archived;

-- RLS is unchanged on purpose. `rooms_staff_update` (migration 5) already
-- gives active staff UPDATE on rooms so front desk can set housekeeping, and
-- Postgres RLS has no column-level WITH CHECK -- so gating this one column at
-- the database would mean a SECURITY DEFINER writer, as booking.profiles
-- needed for is_active (20260807000100). It isn't warranted here: front desk
-- can already make any room unsellable by marking it out_of_service, so
-- archiving grants no capability the policy doesn't. Admin-only is a product
-- boundary and lives in the server action.

-- ---- availability: an archived room is not inventory -------------------------
-- Same three readers as 20260906000100, and for the same reason: the exclusion
-- constraint cannot express this either (it is about a column on rooms, not
-- about two bookings overlapping), so it has to hold in every path that
-- decides what is sellable.
create or replace function booking.fn_count_available(
  p_room_type_id uuid, p_check_in timestamptz, p_check_out timestamptz
) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from booking.rooms r
  where r.room_type_id = p_room_type_id
    and r.status <> 'out_of_service'
    and not r.is_archived
    and not exists (
      select 1 from booking.bookings b
      where b.room_id = r.id
        and b.status in ('pending_verification', 'confirmed', 'checked_in')
        and (
          b.period && tstzrange(p_check_in, p_check_out, '[)')
          or (b.status = 'checked_in'
              and upper(b.period) <= now()
              and upper(b.period) > now() - interval '24 hours'
              and p_check_in <= now())
        )
    );
$$;

create or replace function booking.fn_available_rooms(
  p_room_type_id uuid,
  p_check_in timestamptz,
  p_check_out timestamptz,
  p_exclude_booking uuid default null
) returns setof booking.rooms language sql stable security definer set search_path = '' as $$
  select r.* from booking.rooms r
  where r.room_type_id = p_room_type_id
    and r.status <> 'out_of_service'
    and not r.is_archived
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

-- Signature unchanged, so this is a plain replace; the body is 20260906000100's
-- with the archived filter added to the auto-assign loop, the named-room
-- validation and the held-rooms diagnostic.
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
    -- Archived is retirement, not a housekeeping state: the room is gone from
    -- the inventory and naming it must fail as plainly as naming a room that
    -- was deleted. Checked here as well as in the loop because this path
    -- bypasses it entirely.
    if v_picked.is_archived then
      raise exception 'Room % is archived and can no longer be booked.', v_picked.label;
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
      and not r.is_archived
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
    and not r.is_archived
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

-- Unchanged signatures, so privileges are preserved -- re-stated because who
-- may execute the booking engine must never drift. See 20260726000600.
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
