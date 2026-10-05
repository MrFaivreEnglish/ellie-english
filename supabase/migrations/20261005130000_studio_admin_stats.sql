-- Studio admin + usage numbers. Additive only.
--  * class_pack_teachers.suspended: the owner can pause a teacher; a paused teacher's Ellie is no
--    longer served to students.
--  * class_pack_daily: one number per Ellie per day, "how many times it was opened on a device".
--    No student, device or IP is stored, only the count.

alter table public.class_pack_teachers
  add column if not exists suspended boolean not null default false;

create table if not exists public.class_pack_daily (
  code text not null references public.class_packs(code) on delete cascade,
  day date not null,
  opens integer not null default 0 check (opens >= 0),
  primary key (code, day)
);

alter table public.class_pack_daily enable row level security;
revoke all on table public.class_pack_daily from anon, authenticated;

-- Called by the app at most once per device per day.
create or replace function public.record_pack_open(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.class_pack_daily (code, day, opens)
  select cp.code, (now() at time zone 'utc')::date, 1
  from public.class_packs cp
  where cp.code = upper(trim(p_code))
    and not exists (
      select 1 from public.class_pack_teachers t
      where t.user_id = cp.owner_id and t.suspended
    )
  on conflict (code, day) do update set opens = public.class_pack_daily.opens + 1;
end;
$$;

revoke all on function public.record_pack_open(text) from public;
grant execute on function public.record_pack_open(text) to anon, authenticated;

-- A paused teacher's Ellie is not served.
create or replace function public.get_class_pack(p_code text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'code', cp.code,
    'name', cp.name,
    'version', cp.version,
    'payload', cp.payload,
    'publishedAt', cp.published_at
  )
  from public.class_packs cp
  where cp.code = upper(trim(p_code))
    and not exists (
      select 1 from public.class_pack_teachers t
      where t.user_id = cp.owner_id and t.suspended
    )
  limit 1;
$$;

revoke all on function public.get_class_pack(text) from public;
grant execute on function public.get_class_pack(text) to anon, authenticated;
