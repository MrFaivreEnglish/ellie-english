-- Fewer and smaller requests, to stay within the free plan:
-- - get_class_pack takes the version the phone already has and then answers without the payload when nothing
--   changed (the phone keeps its copy). Called with the code alone it answers as before, for older apps;
-- - get_my_xp_state gives the account's XP total, a pending owner reset and today's XP record in one request
--   (the app used two), read just before XP is given.

drop function if exists public.get_class_pack(text);

create or replace function public.get_class_pack(p_code text, p_known_version integer default null)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select case
    when p_known_version is not null and cp.version = p_known_version then jsonb_build_object(
      'code', cp.code,
      'name', cp.name,
      'version', cp.version,
      'unchanged', true
    )
    else jsonb_build_object(
      'code', cp.code,
      'name', cp.name,
      'version', cp.version,
      'payload', cp.payload,
      'publishedAt', cp.published_at
    )
  end
  from public.class_packs cp
  where cp.code = upper(trim(p_code))
    and not exists (
      select 1 from public.class_pack_teachers t
      where t.user_id = cp.owner_id and t.suspended
    )
  limit 1;
$$;

revoke all on function public.get_class_pack(text, integer) from public;
grant execute on function public.get_class_pack(text, integer) to anon, authenticated;

create or replace function public.get_my_xp_state(p_day_key text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'xp', coalesce((select p.xp from public.student_profiles p where p.id = auth.uid()), 0),
    'xpResetAt', (select p.xp_reset_at from public.student_profiles p where p.id = auth.uid()),
    'xpResetSeen', (select p.xp_reset_seen from public.student_profiles p where p.id = auth.uid()),
    'dayItem', (
      select jsonb_build_object('type', i.type, 'item_key', i.item_key, 'value', i.value, 'updated_at', i.updated_at)
      from public.student_progress_items i
      where i.user_id = auth.uid() and i.type = 'achievement' and i.item_key = p_day_key
    )
  )
  where auth.uid() is not null
$$;

revoke all on function public.get_my_xp_state(text) from public, anon;
grant execute on function public.get_my_xp_state(text) to authenticated;
