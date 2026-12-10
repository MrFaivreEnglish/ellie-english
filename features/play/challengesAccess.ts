// Challenges (Battle, Vocab Rush and My words in one place) is tried out on these accounts first.
// Everyone else keeps the Vocab Rush button and the My words pill on the Vocabulary page.
// To open it to every student, make canSeeChallenges return true.
export const CHALLENGES_TEST_USERNAMES = ['skadouille', 'mrsfaivre'];

export const canSeeChallenges = (session: { user?: { username?: string | null } } | null | undefined) => {
  const username = String(session?.user?.username ?? '').trim().toLowerCase();
  return CHALLENGES_TEST_USERNAMES.includes(username);
};
