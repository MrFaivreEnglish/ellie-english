// Challenges (Battle and Vocab Rush in one place) is open to every signed-in student.

// Players without an account can join battles as guests ("Brave Otter"), known by a random code kept on the
// phone. Turn on once migration 20261213100000 has run in Supabase.
export const GUEST_BATTLES_OPEN = false;

export const canSeeChallenges = (session: { user?: { username?: string | null } } | null | undefined) =>
  Boolean(session?.user);

// The Challenges button on Home: every signed-in student, and anyone signed out once guests can join battles.
export const canOpenChallengesPage = (
  session: { user?: { username?: string | null } } | null | undefined,
  guestsOpen = GUEST_BATTLES_OPEN
) => canSeeChallenges(session) || (!session && guestsOpen);
