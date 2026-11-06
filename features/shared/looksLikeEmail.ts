// Students sometimes use their e-mail address as their name. This is the one rule for "looks like an e-mail address",
// used to refuse it as a new username or name, to hide it on the leaderboard, and to ask the student for a nickname.
// The leaderboard function in the database uses the same pattern (leaderboard_name() in
// supabase/migrations/20261029100000_leaderboard.sql); a test compares them.
export const EMAIL_LIKE_SOURCE =
  '@|gmail|googlemail|hotmail|outlook|yahoo|icloud|proton|wanadoo|laposte|\\.(com|fr|net|org|edu|be|ch|eu)([^a-z]|$)';

const EMAIL_LIKE = new RegExp(EMAIL_LIKE_SOURCE, 'i');

export const looksLikeEmail = (value: string) => EMAIL_LIKE.test(value);
