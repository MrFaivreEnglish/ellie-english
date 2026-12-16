-- The host leaving the waiting room closes the battle, so players are not left waiting for a Start.
create or replace function public.cancel_battle(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'battle_sign_in';
  end if;
  delete from public.battles
  where code = upper(btrim(coalesce(p_code, '')))
    and created_by = me
    and started_at is null;
end;
$$;

revoke all on function public.cancel_battle(text) from public, anon;
grant execute on function public.cancel_battle(text) to authenticated;
