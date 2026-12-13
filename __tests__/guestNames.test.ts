import fs from 'fs';
import path from 'path';
import { GUEST_ADJECTIVES, GUEST_ANIMALS, randomGuestName } from '../features/battle/guestNames';
import { randomGuestIdentity } from '../features/battle/guestIdentity';
import { ACCOUNT_AVATAR_PRESETS } from '../features/account/accountAvatarStorage';

const migration = fs.readFileSync(
  path.join(__dirname, '../supabase/migrations/20261213100000_battle_guests_and_fairness.sql'),
  'utf8'
);
const sqlList = (after: string) => {
  const start = migration.indexOf(after);
  const body = migration.slice(migration.indexOf('array[', start) + 6, migration.indexOf(']', start));
  return body.split(',').map((word) => word.trim().replace(/'/g, ''));
};

describe('guest names', () => {
  it('uses the same words as the server', () => {
    expect(sqlList("split_part(p_name, ' ', 1)")).toEqual([...GUEST_ADJECTIVES]);
    expect(sqlList("split_part(p_name, ' ', 2)")).toEqual([...GUEST_ANIMALS]);
  });

  it('draws two capitalised words the server accepts, never the same name twice in a row', () => {
    let name = randomGuestName();
    for (let i = 0; i < 50; i += 1) {
      const next = randomGuestName(name);
      expect(next).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
      expect(next).not.toBe(name);
      name = next;
    }
  });

  it('draws an avatar that exists and a plain colour, in ids the server keeps', () => {
    const ids = new Set(ACCOUNT_AVATAR_PRESETS.map((preset) => preset.id));
    for (let i = 0; i < 30; i += 1) {
      const identity = randomGuestIdentity();
      expect(ids.has(identity.avatarId as never)).toBe(true);
      expect(identity.avatarId).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(identity.colorId).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(['cosmic', 'legend-gold']).not.toContain(identity.colorId);
    }
  });
});
