-- A safety net for the content of the original Ellie, and a cap on teachers' pictures. Additive only.
--
--  * published_admin_content_history: every time the live content (the original Ellie) is published, the
--    version it replaces is kept, last 100. A mistake, or someone using your account, can then be undone.
--    Nobody can read or change the history from the app or from Studio: only you, in the SQL editor.
--  * teacher pictures: a teacher can upload at most 400 pictures (about 20-30 MB). The owner has no limit.
--
-- To see the versions and put one back, see docs/OWNER_CHEATSHEET.md ("Undo a publish").

create table if not exists public.published_admin_content_history (
  id bigint generated always as identity primary key,
  version bigint not null,
  payload jsonb not null,
  published_at timestamptz,
  published_by uuid,
  saved_at timestamptz not null default now()
);

alter table public.published_admin_content_history enable row level security;
revoke all on table public.published_admin_content_history from anon, authenticated;

create or replace function public.keep_live_content_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.published_admin_content_history (version, payload, published_at, published_by)
  values (old.version, old.payload, old.published_at, old.published_by);

  -- Keep the 100 most recent versions.
  delete from public.published_admin_content_history
  where id <= (select id from public.published_admin_content_history order by id desc offset 100 limit 1);

  return new;
end;
$$;

revoke all on function public.keep_live_content_history() from public;

drop trigger if exists keep_live_content_history on public.published_admin_content;
create trigger keep_live_content_history
before update on public.published_admin_content
for each row
execute function public.keep_live_content_history();

-- How many pictures the signed-in teacher already has.
create or replace function public.teacher_image_count()
returns bigint
language sql
security definer
set search_path = public, storage
stable
as $$
  select count(*)
  from storage.objects
  where bucket_id = 'teacher-images'
    and (storage.foldername(name))[1] = auth.uid()::text;
$$;

revoke all on function public.teacher_image_count() from public;
grant execute on function public.teacher_image_count() to authenticated;
revoke execute on function public.teacher_image_count() from anon;

drop policy if exists "Teachers upload to their own folder" on storage.objects;
create policy "Teachers upload to their own folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'teacher-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_class_pack_teacher()
  and (
    public.teacher_image_count() < 400
    or exists (select 1 from public.admin_content_publishers where user_id = auth.uid())
  )
);
