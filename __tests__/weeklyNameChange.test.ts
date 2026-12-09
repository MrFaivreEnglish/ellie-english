import fs from 'fs';
import path from 'path';

import { nameChangeTooSoonMessage } from '../features/account/accountStorage';

const migration = fs
  .readFileSync(path.join(__dirname, '../supabase/migrations/20261209130000_weekly_name_change.sql'), 'utf8')
  .replace(/\r\n/g, '\n');

describe('one name change a week', () => {
  it('lets the owner rename at any time and keeps the first change free', () => {
    expect(migration).toMatch(/if auth\.uid\(\) is not null and old\.display_name_changed_at is not null then/);
  });

  it('never trusts a date sent by the app', () => {
    expect(migration).toMatch(/new\.display_name_changed_at := old\.display_name_changed_at;/);
    expect(migration).toMatch(/new\.display_name_changed_at := now\(\);/);
  });

  it('sends the time of the next change in the error', () => {
    expect(migration).toMatch(/raise exception 'student_name_change_too_soon:%'/);
  });
});

describe('the too-soon message', () => {
  it('says the day of the next change in English and French', () => {
    const message = nameChangeTooSoonMessage('student_name_change_too_soon:2026-12-16T09:30:00Z');
    expect(message).toContain('once a week');
    expect(message).toMatch(/16 December/);
    expect(message).toMatch(/16 décembre/);
  });

  it('still explains the rule when the date is missing', () => {
    expect(nameChangeTooSoonMessage('student_name_change_too_soon')).toContain('Try again later');
  });
});
