// Challenges (Battle and Vocab Rush in one place) is tried out on these accounts first.
// Everyone else keeps the Vocab Rush button on the Vocabulary page.
// To open it to every student, make canSeeChallenges return true.
export const CHALLENGES_TEST_USERNAMES = ['skadouille', 'mrsfaivre'];

// Players without an account can join battles as guests ("Brave Otter"), known by a random code kept on the
// phone. Turn on once migration 20261213100000 has run in Supabase.
export const GUEST_BATTLES_OPEN = false;

export const canSeeChallenges = (session: { user?: { username?: string | null } } | null | undefined) => {
  const username = String(session?.user?.username ?? '').trim().toLowerCase();
  return CHALLENGES_TEST_USERNAMES.includes(username);
};

// The Challenges button on Home: the test accounts, and anyone signed out once guests can join battles.
export const canOpenChallengesPage = (
  session: { user?: { username?: string | null } } | null | undefined,
  guestsOpen = GUEST_BATTLES_OPEN
) => canSeeChallenges(session) || (!session && guestsOpen);
