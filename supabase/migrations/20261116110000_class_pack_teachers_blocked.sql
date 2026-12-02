-- A deleted teacher keeps a row marked blocked: hidden from the owner's list, and refused if they try to
-- sign up as a teacher again. Their student account is not touched.
alter table public.class_pack_teachers add column if not exists blocked boolean not null default false;
