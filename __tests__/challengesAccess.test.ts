import { canSeeChallenges } from '../features/play/challengesAccess';

describe('canSeeChallenges', () => {
  it('opens Challenges to the two test accounts only', () => {
    expect(canSeeChallenges({ user: { username: 'skadouille' } })).toBe(true);
    expect(canSeeChallenges({ user: { username: 'MrsFaivre' } })).toBe(true);
    expect(canSeeChallenges({ user: { username: 'zyad' } })).toBe(false);
    expect(canSeeChallenges(null)).toBe(false);
  });
});
