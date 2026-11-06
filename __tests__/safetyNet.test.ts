import fs from 'fs';
import path from 'path';

import { MAX_TEACHER_IMAGES } from '../features/packs/teacherImages';

// The migration is run by hand in Supabase, so these keep it from losing the things it exists to protect.
const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261008100000_safety_net.sql'), 'utf8');

describe('the safety-net migration', () => {
  it('keeps the old version of the live content on every publish, and nobody can read or change it from the app', () => {
    expect(sql).toMatch(/create table if not exists public\.published_admin_content_history/);
    expect(sql).toMatch(/alter table public\.published_admin_content_history enable row level security/);
    expect(sql).toMatch(/revoke all on table public\.published_admin_content_history from anon, authenticated/);
    expect(sql).toMatch(/before update on public\.published_admin_content/);
    expect(sql).toMatch(/values \(old\.version, old\.payload/);
    expect(sql).toMatch(/offset 100 limit 1/);
  });

  it('runs as the table owner, so the app’s accounts never touch the history', () => {
    expect(sql).toMatch(/function public\.keep_live_content_history\(\)[\s\S]*security definer/);
    expect(sql).not.toMatch(/grant [^;]*published_admin_content_history/);
  });

  it('caps a teacher’s pictures at the number the app tells them, and never the owner', () => {
    expect(MAX_TEACHER_IMAGES).toBe(400);
    expect(sql).toContain('teacher_image_count() < 400');
    expect(sql).toMatch(/or exists \(select 1 from public\.admin_content_publishers where user_id = auth\.uid\(\)\)/);
    // Still only into their own folder, and only for approved teachers.
    expect(sql).toMatch(/foldername\(name\)\)\[1\] = auth\.uid\(\)::text\s+and public\.is_class_pack_teacher\(\)/);
  });

  it('only adds: it drops no table and no data', () => {
    expect(sql).not.toMatch(/drop table|truncate|delete from public\.published_admin_content\b(?!_history)/i);
  });
});

describe('the teacher-picture policy fix', () => {
  const fix = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261030110000_fix_teacher_image_policy.sql'), 'utf8');
  // Everything but the comments.
  const code = fix.replace(/^--.*$/gm, '');

  it('never reads the closed publishers table from the policy: a policy runs as the signed-in user', () => {
    const policy = code.slice(code.indexOf('create policy'));
    expect(policy).not.toMatch(/admin_content_publishers/);
    expect(policy).toContain('public.is_admin_content_publisher()');
    expect(policy).toContain('teacher_image_count() < 400');
    expect(policy).toMatch(/foldername\(name\)\)\[1\] = auth\.uid\(\)::text\s+and public\.is_class_pack_teacher\(\)/);
  });

  it('reads it through a security definer function that signed-out visitors cannot call', () => {
    expect(code).toMatch(/function public\.is_admin_content_publisher\(\)[\s\S]*security definer/);
    expect(code).toMatch(/revoke execute on function public\.is_admin_content_publisher\(\) from anon/);
    expect(code).toMatch(/grant execute on function public\.is_admin_content_publisher\(\) to authenticated/);
  });

  it('only adds: it drops no table and no data', () => {
    expect(code).not.toMatch(/drop table|truncate|delete from/i);
  });
});
