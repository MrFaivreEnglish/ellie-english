import fs from 'fs';
import path from 'path';

// The owner's XP reset lives in a migration pasted into Supabase by hand: this fails if it drifts from what
// the app relies on (the app confirms a reset by writing xp_reset_seen = xp_reset_at).
const sql = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261202110000_owner_xp_reset.sql'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('owner XP reset', () => {
  it('stops a student from changing the reset stamp', () => {
    expect(sql).toMatch(/new\.xp_reset_at := old\.xp_reset_at;/);
  });

  it('ignores XP from a phone that has not confirmed the reset', () => {
    expect(sql).toMatch(/new\.xp_reset_seen is distinct from old\.xp_reset_at then\n\s*new\.xp := old\.xp;/);
    expect(sql).toMatch(/p\.xp_reset_seen is distinct from p\.xp_reset_at\n\s*\) then\n\s*return null;/);
  });

  it('leaves the owner (service role) free to reset', () => {
    expect(sql.match(/if auth\.uid\(\) is null then\n\s*return new;/g)).toHaveLength(2);
  });
});
