create table if not exists public.class_packs (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code) and code ~ '^[A-Z0-9-]{4,16}$'),
  name text not null check (length(trim(name)) > 0),
  owner_id uuid references auth.users(id) on delete set null,
  version bigint not null default 1 check (version >= 1),
  payload jsonb not null default jsonb_build_object(
    'chapterLinkOverrides', '[]'::jsonb,
    'customChapters', '[]'::jsonb,
    'customVocabularyLessons', '[]'::jsonb,
    'libraryVocabIds', '[]'::jsonb
  ),
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.class_packs enable row level security;
revoke all on table public.class_packs from anon, authenticated;

create or replace function public.get_class_pack(p_code text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'code', code,
    'name', name,
    'version', version,
    'payload', payload,
    'publishedAt', published_at
  )
  from public.class_packs
  where code = upper(trim(p_code))
  limit 1;
$$;

revoke all on function public.get_class_pack(text) from public;
grant execute on function public.get_class_pack(text) to anon, authenticated;
