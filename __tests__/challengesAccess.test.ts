import { canOpenChallengesPage, canSeeChallenges } from '../features/play/challengesAccess';

describe('canSeeChallenges', () => {
  it('opens Challenges to every signed-in student', () => {
    expect(canSeeChallenges({ user: { username: 'skadouille' } })).toBe(true);
    expect(canSeeChallenges({ user: { username: 'zyad' } })).toBe(true);
    expect(canSeeChallenges(null)).toBe(false);
  });

  it('shows the Challenges button to signed-out players only once guests can join battles', () => {
    expect(canOpenChallengesPage(null, false)).toBe(false);
    expect(canOpenChallengesPage(null, true)).toBe(true);
    expect(canOpenChallengesPage({ user: { username: 'zyad' } }, false)).toBe(true);
    expect(canOpenChallengesPage({ user: { username: 'skadouille' } }, false)).toBe(true);
  });
});
