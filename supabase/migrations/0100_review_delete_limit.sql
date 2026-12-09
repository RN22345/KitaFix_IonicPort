-- =============================================================================
-- 0100_review_delete_limit.sql - anti-spam: a customer may delete their own
-- review of a repair at most 3 times. After that, any review they post on that
-- repair is PERMANENT: the customer can no longer delete it (an admin still can).
-- =============================================================================
-- Counted PER REPAIR (reviews.repair_id), not per customer.
--
--   * Each time a CUSTOMER deletes their own review, one row is written to
--     public.review_deletions (the review row itself is gone, so the count
--     must live somewhere else).
--   * Posting a review is never blocked by this migration.
--   * Before a customer deletes a review, the log for that repair is counted.
--     3 or more -> the delete is refused ("you used all your deletes").
--   * Admin deletions (moderation) and server-side deletes (auth.uid() is null,
--     e.g. seed scripts / cascade) are NOT counted and are never refused.
--   * Editing is unaffected (it is already limited to 1 hour by 0040).
--
-- Replaces two functions from 0040 (t4_reviews_before_insert and
-- t4_reviews_before_delete); every original check is kept. The insert function
-- is re-created exactly as in 0040 so this file also cleanly replaces an
-- earlier draft that locked posting instead. Run after 0040 and 0094.
-- Safe to re-run.
-- =============================================================================
begin;

-- -----------------------------------------------------------------------------
-- 1. Deletion log (one row per customer-initiated delete)
-- -----------------------------------------------------------------------------
create table if not exists public.review_deletions (
  id          uuid primary key default gen_random_uuid(),
  repair_id   uuid not null references public.repairs (id)  on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  deleted_at  timestamptz not null default now()
);

create index if not exists review_deletions_repair_idx
  on public.review_deletions (repair_id);

comment on table public.review_deletions is
  'Anti-spam log: one row each time a customer deletes their own review. 3 rows for a repair = the customer cannot delete their review of it any more.';

-- Customers never read or write this table directly; only the trigger
-- function below (security definer) and get_review_deletes_left() touch it.
alter table public.review_deletions enable row level security;
revoke all on public.review_deletions from anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Before INSERT: exactly the rules from 0040 (posting is NOT limited)
-- -----------------------------------------------------------------------------
create or replace function public.t4_reviews_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_status public.repair_status;
  v_owner  uuid;
begin
  select r.status, r.customer_id
    into v_status, v_owner
  from public.repairs r
  where r.id = new.repair_id;

  if not found then
    raise exception 'Repair not found.' using errcode = '23503';
  end if;

  if v_status <> 'completed' then
    raise exception 'Only a completed repair can be reviewed.' using errcode = '23514';
  end if;

  if v_owner is distinct from new.customer_id then
    raise exception 'You can only review your own repair.' using errcode = '42501';
  end if;

  -- A signed-in client can never pre-fill the staff reply or backdate a review.
  if auth.uid() is not null then
    new.reply_text := null;
    new.replied_by := null;
    new.replied_at := null;
  end if;

  new.comment    := nullif(btrim(new.comment), '');
  new.created_at := now();
  new.updated_at := now();
  return new;
end
$$;

drop trigger if exists t4_reviews_before_insert on public.reviews;
create trigger t4_reviews_before_insert
  before insert on public.reviews
  for each row execute function public.t4_reviews_before_insert();

-- -----------------------------------------------------------------------------
-- 3. Before DELETE: 0040's checks + the 3-delete limit + log the deletion
--    (security definer so it can read/write review_deletions)
-- -----------------------------------------------------------------------------
create or replace function public.t4_reviews_before_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c_max_deletes constant integer := 3;
  v_deletes     integer;
begin
  -- Admin / server-side deletes: allowed any time and NOT counted.
  if auth.uid() is null or public.my_role() = 'admin' then
    return old;
  end if;

  if old.customer_id is distinct from auth.uid() then
    raise exception 'You can only delete your own review.' using errcode = '42501';
  end if;

  if now() > old.created_at + interval '1 hour' then
    raise exception 'This review can no longer be deleted by you. Ask an administrator to delete it.'
      using errcode = '42501';
  end if;

  -- NEW: all deletes already used on this repair -> the review stays.
  select count(*) into v_deletes
  from public.review_deletions d
  where d.repair_id = old.repair_id;

  if v_deletes >= c_max_deletes then
    raise exception 'You have already deleted your review for this repair % times, so this review can no longer be deleted. Please contact support if this is a mistake.', c_max_deletes
      using errcode = '42501';
  end if;

  -- NEW: remember this deletion (it counts toward the limit of 3).
  insert into public.review_deletions (repair_id, customer_id)
  values (old.repair_id, old.customer_id);

  return old;
end
$$;

drop trigger if exists t4_reviews_before_delete on public.reviews;
create trigger t4_reviews_before_delete
  before delete on public.reviews
  for each row execute function public.t4_reviews_before_delete();

-- -----------------------------------------------------------------------------
-- 4. Helper for the app: how many deletes does this customer have left on one
--    of their own repairs? (3 = untouched, 0 = next review is permanent)
-- -----------------------------------------------------------------------------
create or replace function public.get_review_deletes_left(p_repair_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    3 - (select count(*)::integer
         from public.review_deletions d
         where d.repair_id = p_repair_id),
    0)
  where exists (
    select 1 from public.repairs r
    where r.id = p_repair_id and r.customer_id = auth.uid()
  );
$$;
revoke all on function public.get_review_deletes_left(uuid) from public, anon;
grant execute on function public.get_review_deletes_left(uuid) to authenticated;

commit;
