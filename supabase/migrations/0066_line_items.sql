-- Options become line items you can count, price and leave a trail of.
--
-- 1. STATUS. An option is a winner, still being considered, or rejected
--    (kept on the board, greyed out, never counted). is_winner stays as a
--    mirror of status = 'winner' so every existing reader and writer keeps
--    working; a trigger keeps the two in step whichever one is written.
--    Several winners can now count at once in one category (a package of
--    food lines, say); the budget already sums every winner.
-- 2. QUANTITIES. unit price × quantity = the line's total, worked out here so
--    every reader (budget, category cards, roll-ups) keeps reading actual_cost.
--    The unit price is a price, so it lives with the other prices in
--    page_option_costs (0031) under the same cost access rules.
-- 3. HEADCOUNTS. A quantity can follow a planner-wide number ("all guests",
--    "on-site guests") times a multiplier; change the number and every line
--    tied to it recalculates.
-- 4. SOURCE. Where a line came from ("Château Sentout package", "Self-sourced")
--    plus the supplier's own reference.
-- 5. DIARY. A dated winner has its own diary entry (dates on considering or
--    rejected lines don't), kept in step by the database instead of the app,
--    so several winners in one category each get theirs.
--
-- Safe to run before the app deploy: nothing existing changes meaning.

-- ── 1. Status ──────────────────────────────────────────────────────────────
alter table page_options
  add column if not exists status text not null default 'considering'
    check (status in ('winner', 'considering', 'rejected')),
  add column if not exists status_reason text;

update page_options set status = case when is_winner then 'winner' else 'considering' end;

create or replace function fn_page_options_status_sync()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.is_winner := coalesce(new.is_winner, false) or new.status = 'winner';
    if new.is_winner then
      new.status := 'winner';
    end if;
  elsif new.status is distinct from old.status then
    new.is_winner := new.status = 'winner';
  elsif new.is_winner is distinct from old.is_winner then
    new.status := case
      when new.is_winner then 'winner'
      when old.status = 'winner' then 'considering'
      else old.status
    end;
  end if;
  if new.status <> 'rejected' then
    new.status_reason := null;
  end if;
  return new;
end;
$$;

drop trigger if exists page_options_status_sync on page_options;
create trigger page_options_status_sync
  before insert or update on page_options
  for each row execute function fn_page_options_status_sync();

-- Choosing (or rejecting) on a category board is the couple's call, as
-- choosing the winner always was (0033, 0047). Same body as 0047's version,
-- now also watching status.
create or replace function fn_guard_category_winner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category uuid;
begin
  if (new.is_winner is distinct from old.is_winner or new.status is distinct from old.status)
     and auth.uid() is not null and not is_couple() then
    select g.category_page_id into v_category from option_groups g where g.id = new.option_group_id;
    if v_category is not null and not fn_is_board_category_admin(v_category) then
      raise exception 'Only the couple can choose, consider or reject options for a category.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists page_options_guard_category_winner on page_options;
create trigger page_options_guard_category_winner
  before update of is_winner, status on page_options
  for each row execute function fn_guard_category_winner();

-- ── 2–4. Quantities, headcounts, source ────────────────────────────────────
alter table page_options
  add column if not exists quantity numeric(12,3) check (quantity is null or quantity >= 0),
  add column if not exists unit_label text,
  add column if not exists headcount_key text,
  add column if not exists headcount_multiplier numeric(8,3) not null default 1 check (headcount_multiplier >= 0),
  add column if not exists source text,
  add column if not exists source_ref text,
  add column if not exists option_end_date date;

alter table page_option_costs
  add column if not exists unit_price numeric(12,4) check (unit_price is null or unit_price >= 0);

create table if not exists planner_headcounts (
  id uuid primary key default gen_random_uuid(),
  wedding_id uuid not null default current_wedding_id() references weddings(id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]+$'),
  label text not null,
  value integer not null default 0 check (value >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (wedding_id, key)
);

alter table planner_headcounts enable row level security;
drop policy if exists "only this wedding" on planner_headcounts;
create policy "only this wedding" on planner_headcounts as restrictive for all
  using (wedding_id = (select current_wedding_id()))
  with check (wedding_id = (select current_wedding_id()));
drop policy if exists "read headcounts" on planner_headcounts;
create policy "read headcounts" on planner_headcounts for select using (
  is_family_or_above() or is_couple_or_wedding_party()
);
drop policy if exists "couple manages headcounts" on planner_headcounts;
create policy "couple manages headcounts" on planner_headcounts for all using (is_couple()) with check (is_couple());

grant select, insert, update, delete on planner_headcounts to authenticated;
grant all on planner_headcounts to service_role;

-- A linked quantity follows its headcount; working out the line total needs
-- the quantity, so this runs before the row is written.
create or replace function fn_page_options_linked_quantity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_value integer;
begin
  if new.headcount_key is not null then
    select value into v_value from planner_headcounts
    where wedding_id = new.wedding_id and key = new.headcount_key;
    if found then
      new.quantity := round(v_value * new.headcount_multiplier, 3);
    else
      -- The headcount has gone: keep the number, drop the link.
      new.headcount_key := null;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists page_options_linked_quantity on page_options;
create trigger page_options_linked_quantity
  before insert or update of headcount_key, headcount_multiplier, quantity on page_options
  for each row execute function fn_page_options_linked_quantity();

-- Line total = unit price × quantity (quantity 1 when none is set), rounded
-- to the penny, written into actual_cost so nothing that reads costs changes.
create or replace function fn_line_total(p_unit numeric, p_qty numeric)
returns numeric
language sql
immutable
as $$ select round(p_unit * coalesce(p_qty, 1), 2) $$;

create or replace function fn_page_option_costs_line_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.unit_price is not null then
    new.actual_cost := fn_line_total(new.unit_price,
      (select quantity from page_options where id = new.page_option_id));
  end if;
  return new;
end;
$$;

drop trigger if exists page_option_costs_line_total on page_option_costs;
create trigger page_option_costs_line_total
  before insert or update on page_option_costs
  for each row execute function fn_page_option_costs_line_total();

create or replace function fn_page_options_refresh_line_total()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update page_option_costs
  set actual_cost = fn_line_total(unit_price, new.quantity), updated_at = now()
  where page_option_id = new.id
    and unit_price is not null
    and actual_cost is distinct from fn_line_total(unit_price, new.quantity);
  return null;
end;
$$;

drop trigger if exists page_options_refresh_line_total on page_options;
create trigger page_options_refresh_line_total
  after update of quantity on page_options
  for each row execute function fn_page_options_refresh_line_total();

-- Change a headcount and every line tied to it follows; delete one and the
-- lines keep their last number.
create or replace function fn_planner_headcounts_cascade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update page_options set headcount_key = null
    where wedding_id = old.wedding_id and headcount_key = old.key;
    return old;
  end if;
  update page_options
  set quantity = round(new.value * headcount_multiplier, 3)
  where wedding_id = new.wedding_id and headcount_key = new.key;
  return new;
end;
$$;

drop trigger if exists planner_headcounts_cascade on planner_headcounts;
create trigger planner_headcounts_cascade
  after update of value or delete on planner_headcounts
  for each row execute function fn_planner_headcounts_cascade();

-- ── 5. Diary ───────────────────────────────────────────────────────────────
alter table diary_entries
  add column if not exists page_option_id uuid references page_options(id) on delete cascade;
create unique index if not exists diary_entries_page_option_key on diary_entries (page_option_id);

create or replace function fn_page_options_diary_sync()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_category uuid;
  v_title text;
begin
  select category_page_id into v_category from option_groups where id = new.option_group_id;
  if v_category is null or new.status <> 'winner' or new.option_date is null then
    delete from diary_entries where page_option_id = new.id;
    return null;
  end if;
  v_title := new.name || case
    when new.option_end_date is not null and new.option_end_date > new.option_date
      then ' (until ' || to_char(new.option_end_date, 'FMDD Mon') || ')'
    else ''
  end;
  insert into diary_entries (wedding_id, title, entry_date, source, category_page_id, page_option_id)
  values (new.wedding_id, v_title, new.option_date, 'page_option', v_category, new.id)
  on conflict (page_option_id) do update
    set title = excluded.title, entry_date = excluded.entry_date, category_page_id = excluded.category_page_id;
  return null;
end;
$$;

drop trigger if exists page_options_diary_sync on page_options;
create trigger page_options_diary_sync
  after insert or update of status, is_winner, option_date, option_end_date, name, option_group_id on page_options
  for each row execute function fn_page_options_diary_sync();

-- Entries the app used to write for a winner (one per category, no link to
-- the option) are replaced by linked ones.
delete from diary_entries where source = 'page_option' and page_option_id is null;
insert into diary_entries (wedding_id, title, entry_date, source, category_page_id, page_option_id)
select o.wedding_id, o.name, o.option_date, 'page_option', g.category_page_id, o.id
from page_options o
join option_groups g on g.id = o.option_group_id
where o.status = 'winner' and o.option_date is not null and g.category_page_id is not null
on conflict (page_option_id) do nothing;
