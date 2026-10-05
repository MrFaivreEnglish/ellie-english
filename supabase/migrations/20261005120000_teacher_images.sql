-- Pictures teachers upload for their own lessons (card thumbnail + lesson image).
-- Additive only. Public read (students see the pictures), but only approved teachers can
-- upload, and only into a folder named after their own user id.

create or replace function public.is_class_pack_teacher()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.class_pack_teachers where user_id = auth.uid())
      or exists (select 1 from public.admin_content_publishers where user_id = auth.uid());
$$;

revoke all on function public.is_class_pack_teacher() from public;
grant execute on function public.is_class_pack_teacher() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('teacher-images', 'teacher-images', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Teachers upload to their own folder" on storage.objects;
create policy "Teachers upload to their own folder"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'teacher-images'
  and (storage.foldername(name))[1] = auth.uid()::text
  and public.is_class_pack_teacher()
);

drop policy if exists "Teachers delete their own images" on storage.objects;
create policy "Teachers delete their own images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'teacher-images'
  and (storage.foldername(name))[1] = auth.uid()::text
);
