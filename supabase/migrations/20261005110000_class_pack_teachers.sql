-- Who may create and publish class packs. Added by hand for now (no public sign-up).
create table if not exists public.class_pack_teachers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.class_pack_teachers enable row level security;
revoke all on table public.class_pack_teachers from anon, authenticated;

-- Existing content admins can use the teacher space too.
insert into public.class_pack_teachers (user_id)
select user_id from public.admin_content_publishers
on conflict (user_id) do nothing;

create index if not exists class_packs_owner_idx on public.class_packs (owner_id);
