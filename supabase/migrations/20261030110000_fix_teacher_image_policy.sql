create or replace function public.is_admin_content_publisher()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.admin_content_publishers where user_id = auth.uid());
$$;

revoke all on function public.is_admin_content_publisher() from public;
revoke execute on function public.is_admin_content_publisher() from anon;
grant execute on function public.is_admin_content_publisher() to authenticated;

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
    or public.is_admin_content_publisher()
  )
);
