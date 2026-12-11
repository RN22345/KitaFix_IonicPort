-- =============================================================================
-- KitaFix - migration 0101
-- Team 2 - Booking & Scheduling
-- =============================================================================
--
-- The shop is closed on Sundays. A booking may not be made on a Sunday, and
-- no one (customer or admin) may move a booking to a Sunday.
--
-- This extends the date trigger from 0023. Like that trigger, it only checks
-- the date when a booking is made or its date/time changes, so:
--   - existing Sunday bookings stay as they are;
--   - status updates, notes and cancels on any booking still work.
--
-- The app checks the same rule first (date pickers grey out Sundays; Team 3's
-- reschedule dialog refuses them). The error keeps SQLSTATE 23514 and says
-- "Sunday", so both apps can show a friendly message.
--
-- Safe to re-run.
-- =============================================================================

create or replace function public.repairs_booking_date_rule()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT'
     or new.booking_date is distinct from old.booking_date
     or new.booking_time is distinct from old.booking_time then
    if new.booking_date < current_date then
      -- 23514 = check_violation, so the app keeps showing the same message.
      raise exception 'The booking date cannot be in the past.'
        using errcode = '23514';
    end if;
    -- isodow: Monday = 1 ... Sunday = 7
    if extract(isodow from new.booking_date) = 7 then
      raise exception 'The shop is closed on Sundays.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end
$$;

revoke execute on function public.repairs_booking_date_rule() from public, anon, authenticated;

-- The trigger from 0023 already calls this function; nothing else to change.
