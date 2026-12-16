import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import { supabaseAnonKey, supabaseUrl } from '../../lib/config';
import { bilingual } from '../shared/bilingual';
import { fetchWithTimeout } from '../shared/fetchWithTimeout';
import { looksLikeEmail } from '../shared/looksLikeEmail';
import { isNameBlocked } from './nameFilter';
import { clearPendingCloudUploads, cloudItemId, markCloudUploadPending } from './pendingCloudUploads';

const LEGACY_ACCOUNT_SESSION_KEY = '@ellie_account_session';
const PROFILE_TABLE = 'student_profiles';
const PROGRESS_TABLE = 'student_progress_items';
const DELETE_ACCOUNT_RPC = 'delete_current_student_account';
const DAILY_XP_TABLE = 'student_daily_xp';
const LEADERBOARD_RPC = 'get_leaderboard';
const WEEK_RESULTS_RPC = 'get_week_results';
const ACCOUNT_PROGRESS_OWNER_KEY = '@ellie_account_progress_owner';
const USERNAME_EMAIL_DOMAIN = 'ellie-students.example.com';
// Messages about Supabase setup are for the teacher and stay English-only.
const NOT_SIGNED_IN_MESSAGE = bilingual('You are not signed in.', 'Tu dois d’abord te connecter.');
export type AccountUser = {
  id: string;
  username: string;
  displayName: string;
  xp: number;
  updatedAt?: string;
  // Set when the owner reset this account's XP and this app has not taken it yet.
  pendingXpResetAt?: string;
};

export type AccountSession = {
  token: string;
  user: AccountUser;
};

type StudentProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  xp: number | null;
  updated_at?: string | null;
  xp_reset_at?: string | null;
  xp_reset_seen?: string | null;
};

// A reset by the owner that this account has not taken yet (see 20261202110000_owner_xp_reset.sql).
const pendingXpReset = (profile?: Pick<StudentProfile, 'xp_reset_at' | 'xp_reset_seen'> | null) =>
  profile?.xp_reset_at && profile.xp_reset_at !== profile.xp_reset_seen ? profile.xp_reset_at : undefined;

export type CloudProgressType = 'grammar_correct' | 'vocab_learnt' | 'timer_best' | 'achievement';

export type CloudProgressItem = {
  type: CloudProgressType;
  itemKey: string;
  value?: Record<string, unknown>;
  updatedAt?: string;
};

type StudentProgressRow = {
  user_id: string;
  type: string | null;
  item_key: string | null;
  value: Record<string, unknown> | null;
  updated_at?: string | null;
};

let supabaseClient: SupabaseClient | null = null;

export const isAccountBackendConfigured = () => supabaseUrl.length > 0 && supabaseAnonKey.length > 0;

export const getAccountBackendUrl = () => supabaseUrl;

export const getLocalProgressOwner = async () => {
  try {
    return await AsyncStorage.getItem(ACCOUNT_PROGRESS_OWNER_KEY);
  } catch {
    return null;
  }
};

export const setLocalProgressOwner = async (accountId: string) => {
  try {
    await AsyncStorage.setItem(ACCOUNT_PROGRESS_OWNER_KEY, accountId);
  } catch {}
};

export const clearLocalProgressOwner = async () => {
  try {
    await AsyncStorage.removeItem(ACCOUNT_PROGRESS_OWNER_KEY);
  } catch {}
};

const localProgressBelongsToAccount = async (accountId: string) =>
  (await getLocalProgressOwner()) === accountId;

export const getSupabaseClient = () => {
  if (!isAccountBackendConfigured()) {
    throw new Error('Supabase is not configured yet.');
  }

  if (!supabaseClient) {
    supabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        storage: AsyncStorage as any,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
      global: { fetch: fetchWithTimeout(20_000) },
    });
  }

  return supabaseClient;
};

const normalizeXP = (value: unknown) => {
  const numberValue = typeof value === 'number' ? value : Number(value);

  if (!Number.isFinite(numberValue)) return 0;

  return Math.max(0, Math.floor(numberValue));
};

// Accents are folded ("anaïs" -> "anais"), not dropped ("anas").
const normalizeUsername = (username: string) =>
  username
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');

// How usernames were made before accents were folded. Older accounts may exist under this spelling.
const legacyNormalizeUsername = (username: string) =>
  username
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/[^a-z0-9._-]/g, '');

const NAME_CHECK_RPC = 'student_name_is_blocked';
const BAN_CHECK_RPC = 'current_student_is_banned';
const ACCOUNT_BANNED_CODE = 'ACCOUNT_BANNED';

type ErrorWithCode = Error & { code?: string };

export const isAccountBannedError = (error: unknown) =>
  error instanceof Error && (error as ErrorWithCode).code === ACCOUNT_BANNED_CODE;

const nameNotAllowedMessage = (kind: 'Username' | 'Name') => bilingual(
  `${kind} is not allowed. Choose a respectful name.`,
  `${kind === 'Username' ? 'Ce nom d’utilisateur' : 'Ce nom'} n’est pas autorisé. Choisis un nom respectueux.`
);

// A name can change once a week (supabase/migrations/20261209130000_weekly_name_change.sql). The server sends the
// time of the next possible change after the code.
export const nameChangeTooSoonMessage = (rawMessage: string) => {
  const when = new Date(rawMessage.match(/student_name_change_too_soon:(\S+)/)?.[1] ?? '');
  if (Number.isNaN(when.getTime())) {
    return bilingual('You can change your name once a week. Try again later.', 'Tu peux changer de nom une fois par semaine. Réessaie plus tard.');
  }
  const format = (locale: string) => when.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
  return bilingual(
    `You can change your name once a week. Try again on ${format('en-GB')}.`,
    `Tu peux changer de nom une fois par semaine. Réessaie le ${format('fr-FR')}.`
  );
};

// The server list (edited from Studio) decides; the built-in list is used only when the server cannot answer.
const assertStudentNameIsAllowed = async (value: string, kind: 'Username' | 'Name') => {
  let blocked: boolean | null = null;
  try {
    const { data, error } = await getSupabaseClient().rpc(NAME_CHECK_RPC, { p_name: value });
    if (!error && typeof data === 'boolean') blocked = data;
  } catch {}

  if (blocked ?? isNameBlocked(value)) {
    throw new Error(nameNotAllowedMessage(kind));
  }
};

const usernameToEmail = (username: string) => `${normalizeUsername(username)}@${USERNAME_EMAIL_DOMAIN}`;

const getReadableAuthError = (error: unknown) => {
  let message = '';

  if (error instanceof Error) {
    message = error.message;
  } else if (typeof error === 'string') {
    message = error;
  } else if (error && typeof error === 'object') {
    const errorRecord = error as Record<string, unknown>;
    const messageParts = ['message', 'error_description', 'details', 'hint', 'code']
      .map((key) => errorRecord[key])
      .filter((value): value is string => typeof value === 'string' && value.trim().length > 0);

    message = messageParts.join(' ');

    if (!message) {
      try {
        message = JSON.stringify(error);
      } catch {
        message = '';
      }
    }
  }

  if (!message) {
    message = bilingual('Account action failed.', 'L’action sur le compte a échoué.');
  }

  const normalized = message.toLowerCase();

  if (normalized.includes('student_name_not_allowed')) {
    return nameNotAllowedMessage('Name');
  }

  if (normalized.includes('student_name_change_too_soon')) {
    return nameChangeTooSoonMessage(message);
  }

  if (normalized.includes('email rate limit')) {
    return 'Supabase is trying to send auth emails. Disable Confirm email in Supabase Auth settings, then wait for the rate limit to reset.';
  }

  if (normalized.includes('invalid login credentials')) {
    return bilingual('Wrong username or password.', 'Nom d’utilisateur ou mot de passe incorrect.');
  }

  if (normalized.includes('user already registered') || normalized.includes('already registered')) {
    return bilingual('This username already exists. Choose another username or sign in.', 'Ce nom d’utilisateur existe déjà. Choisis-en un autre ou connecte-toi.');
  }

  if (
    normalized.includes('student_profiles') &&
    (normalized.includes('does not exist') || normalized.includes('schema cache') || normalized.includes('could not find'))
  ) {
    return 'Supabase is linked, but the student_profiles table is missing. Run the SQL setup in docs/supabase-accounts.md.';
  }

  if (
    normalized.includes('student_progress_items') &&
    (normalized.includes('does not exist') || normalized.includes('schema cache') || normalized.includes('could not find'))
  ) {
    return 'Supabase is linked, but the student_progress_items table is missing. Run the progress SQL setup in docs/supabase-accounts.md.';
  }

  if (
    normalized.includes(DELETE_ACCOUNT_RPC) ||
    normalized.includes('could not find the function') ||
    normalized.includes('function') && normalized.includes('schema cache')
  ) {
    return 'Delete account is not set up in Supabase yet. Run the delete-account SQL in docs/supabase-accounts.md.';
  }

  return message;
};

const getAuthMetadata = (user: User) => {
  const metadata = user.user_metadata ?? {};
  const username = typeof metadata.username === 'string' ? metadata.username : '';
  const displayName = typeof metadata.display_name === 'string' ? metadata.display_name : '';

  return {
    username,
    displayName,
  };
};

const mapProfileToUser = (authUser: User, profile?: StudentProfile | null): AccountUser => {
  const metadata = getAuthMetadata(authUser);
  const username = profile?.username || metadata.username || authUser.email?.split('@')[0] || '';
  const displayName = profile?.display_name || metadata.displayName || username;

  return {
    id: authUser.id,
    username,
    displayName,
    xp: normalizeXP(profile?.xp),
    updatedAt: profile?.updated_at ?? undefined,
    pendingXpResetAt: pendingXpReset(profile),
  };
};

const fetchProfile = async (userId: string) => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .select('*')
    .eq('id', userId)
    .maybeSingle<StudentProfile>();

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  return data;
};

const upsertProfile = async (
  authUser: User,
  username: string,
  displayName: string,
  xp: number
) => {
  const supabase = getSupabaseClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .upsert({
      id: authUser.id,
      username: normalizeUsername(username),
      display_name: displayName.trim() || normalizeUsername(username),
      xp: normalizeXP(xp),
      updated_at: now,
    })
    .select('id, username, display_name, xp, updated_at')
    .single<StudentProfile>();

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  return data;
};

// A saved username or name that breaks the name filter bans the account until the owner renames it in Studio.
// The server decides; the built-in list is used only when the server cannot answer.
const assertAccountNotBanned = async (profile: StudentProfile | null) => {
  if (!profile) return;

  let banned: boolean | null = null;
  try {
    const { data, error } = await getSupabaseClient().rpc(BAN_CHECK_RPC);
    if (!error && typeof data === 'boolean') banned = data;
  } catch {}

  if (banned ?? (isNameBlocked(profile.username ?? '') || isNameBlocked(profile.display_name ?? ''))) {
    try {
      await getSupabaseClient().auth.signOut();
    } catch {}
    const error: ErrorWithCode = new Error(bilingual(
      'This account is blocked. Ask your teacher.',
      'Ce compte est bloqué. Demande à ton professeur.'
    ));
    error.code = ACCOUNT_BANNED_CODE;
    throw error;
  }
};

const buildAccountSession = async (
  authSession: Session,
  options: { fallbackUsername?: string; fallbackDisplayName?: string; initialXP?: number } = {}
) => {
  const profile = await fetchProfile(authSession.user.id);
  await assertAccountNotBanned(profile);
  const metadata = getAuthMetadata(authSession.user);
  const fallbackUsername = normalizeUsername(
    options.fallbackUsername || metadata.username || authSession.user.email?.split('@')[0] || ''
  );

  if (!profile) {
    const createdProfile = await upsertProfile(
      authSession.user,
      fallbackUsername,
      options.fallbackDisplayName || metadata.displayName || fallbackUsername,
      options.initialXP ?? 0
    );

    return {
      token: authSession.access_token,
      user: mapProfileToUser(authSession.user, createdProfile),
    };
  }

  return {
    token: authSession.access_token,
    user: mapProfileToUser(authSession.user, profile),
  };
};

const getActiveAuthSession = async () => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.auth.getSession();

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  return data.session;
};

export const getSignedInAccountIdIfSignedIn = async () => {
  if (!isAccountBackendConfigured()) return null;

  try {
    const authSession = await getActiveAuthSession();
    return authSession?.user.id ?? null;
  } catch {
    return null;
  }
};

export const getSignedInAccountAccessToken = async () => {
  if (!isAccountBackendConfigured()) return null;

  try {
    const authSession = await getActiveAuthSession();
    return authSession?.access_token ?? null;
  } catch {
    return null;
  }
};

const normalizeProgressValue = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

  return value as Record<string, unknown>;
};

const mapProgressRow = (row: StudentProgressRow): CloudProgressItem | null => {
  if (!row.type || !row.item_key) return null;

  const validTypes: CloudProgressType[] = ['grammar_correct', 'vocab_learnt', 'timer_best', 'achievement'];
  if (!validTypes.includes(row.type as CloudProgressType)) return null;

  return {
    type: row.type as CloudProgressType,
    itemKey: row.item_key,
    value: normalizeProgressValue(row.value),
    updatedAt: row.updated_at ?? undefined,
  };
};

// Every progress item of the account, or with since only those uploaded after it (see progressPullStorage).
export const fetchCloudProgressItems = async (options: { since?: string | null } = {}): Promise<CloudProgressItem[]> => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  let query = getSupabaseClient()
    .from(PROGRESS_TABLE)
    .select('user_id, type, item_key, value, updated_at')
    .eq('user_id', authSession.user.id);
  if (options.since) query = query.gt('updated_at', options.since);
  const { data, error } = await query;

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  return ((data ?? []) as StudentProgressRow[])
    .map(mapProgressRow)
    .filter((item): item is CloudProgressItem => !!item);
};

export const upsertCloudProgressItems = async (items: CloudProgressItem[]) => {
  const validItems = items.filter((item) => item.itemKey.trim().length > 0);
  if (validItems.length === 0) return;

  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const now = new Date().toISOString();
  const rows = validItems.map((item) => ({
    user_id: authSession.user.id,
    type: item.type,
    item_key: item.itemKey,
    value: item.value ?? {},
    updated_at: now,
  }));

  const { error } = await getSupabaseClient()
    .from(PROGRESS_TABLE)
    .upsert(rows, { onConflict: 'user_id,type,item_key' });

  if (error) {
    throw new Error(getReadableAuthError(error));
  }
};

export const deleteCloudProgressItem = async (type: CloudProgressType, itemKey: string) => {
  const normalizedItemKey = itemKey.trim();
  if (!normalizedItemKey) return;

  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const { error } = await getSupabaseClient()
    .from(PROGRESS_TABLE)
    .delete()
    .eq('user_id', authSession.user.id)
    .eq('type', type)
    .eq('item_key', normalizedItemKey);

  if (error) {
    throw new Error(getReadableAuthError(error));
  }
};

export const clearCloudProgressItems = async () => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const { error } = await getSupabaseClient()
    .from(PROGRESS_TABLE)
    .delete()
    .eq('user_id', authSession.user.id);

  if (error) {
    throw new Error(getReadableAuthError(error));
  }
};

export const loadAccountSession = async (): Promise<AccountSession | null> => {
  if (!isAccountBackendConfigured()) return null;

  try {
    await AsyncStorage.removeItem(LEGACY_ACCOUNT_SESSION_KEY);
    const authSession = await getActiveAuthSession();

    if (!authSession) return null;

    const metadata = getAuthMetadata(authSession.user);
    const username = normalizeUsername(metadata.username || authSession.user.email?.split('@')[0] || '');

    if (!username) return null;

    return {
      token: authSession.access_token,
      user: {
        id: authSession.user.id,
        username,
        displayName: metadata.displayName || username,
        xp: 0,
      },
    };
  } catch {
    return null;
  }
};

export const clearAccountSession = async () => {
  await AsyncStorage.removeItem(LEGACY_ACCOUNT_SESSION_KEY);

  if (!isAccountBackendConfigured()) return;

  try {
    await getSupabaseClient().auth.signOut();
  } catch {}
};

export const deleteSupabaseAccount = async () => {
  const supabase = getSupabaseClient();
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const { error } = await supabase.rpc(DELETE_ACCOUNT_RPC);

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  await AsyncStorage.removeItem(LEGACY_ACCOUNT_SESSION_KEY);

  try {
    await supabase.auth.signOut();
  } catch {}
};

export const signInWithSupabase = async (username: string, password: string) => {
  const normalizedUsername = normalizeUsername(username);

  if (normalizedUsername.length < 3) {
    throw new Error(bilingual('Enter a username with at least 3 characters.', 'Entre un nom d’utilisateur d’au moins 3 caractères.'));
  }

  await assertStudentNameIsAllowed(normalizedUsername, 'Username');

  let usedUsername = normalizedUsername;
  let { data, error } = await getSupabaseClient().auth.signInWithPassword({
    email: usernameToEmail(normalizedUsername),
    password,
  });

  // Accounts made before accents were folded were saved without them ("anaïs" -> "anas").
  const legacyUsername = legacyNormalizeUsername(username);
  if (error && legacyUsername !== normalizedUsername && legacyUsername.length >= 3) {
    const retry = await getSupabaseClient().auth.signInWithPassword({
      email: usernameToEmail(legacyUsername),
      password,
    });
    if (!retry.error) {
      data = retry.data;
      error = retry.error;
      usedUsername = legacyUsername;
    }
  }

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  if (!data.session) {
    throw new Error('Sign in failed. Check the account settings in Supabase.');
  }

  return buildAccountSession(data.session, { fallbackUsername: usedUsername });
};

// The owner account: a real email address, not a student username. It never gets a student profile
// (so it cannot be found, or reset, by username) and the app's own sign-in cannot reach it.
export const signInWithEmail = async (email: string, password: string): Promise<AccountSession> => {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  if (!data.session) {
    throw new Error('Sign in failed. Check the account settings in Supabase.');
  }

  const username = normalizeUsername(data.session.user.email?.split('@')[0] || '') || 'owner';

  return {
    token: data.session.access_token,
    user: { id: data.session.user.id, username, displayName: username, xp: 0 },
  };
};

export const createSupabaseAccount = async (
  username: string,
  password: string,
  initialXP: number
) => {
  const normalizedUsername = normalizeUsername(username);

  // The username shows up in the app and, for older accounts, on the leaderboard: never an e-mail address.
  if (looksLikeEmail(username)) {
    throw new Error(bilingual(
      'Do not use your email address as a username. Choose a nickname that does not show your real name.',
      'N’utilise pas ton adresse e-mail comme nom d’utilisateur. Choisis un pseudo qui ne montre pas ton vrai nom.'
    ));
  }

  if (normalizedUsername.length < 3) {
    throw new Error(bilingual('Choose a username with at least 3 characters.', 'Choisis un nom d’utilisateur d’au moins 3 caractères.'));
  }

  await assertStudentNameIsAllowed(normalizedUsername, 'Username');

  if (password.length < 6) {
    throw new Error(bilingual('Choose a password with at least 6 characters.', 'Choisis un mot de passe d’au moins 6 caractères.'));
  }

  const normalizedDisplayName = normalizedUsername;
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: usernameToEmail(normalizedUsername),
    password,
    options: {
      data: {
        username: normalizedUsername,
        display_name: normalizedDisplayName,
      },
    },
  });

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  if (!data.session) {
    throw new Error('Account created, but email confirmation is enabled. Disable Confirm email in Supabase Auth settings for username-only accounts.');
  }

  await upsertProfile(data.session.user, normalizedUsername, normalizedDisplayName, initialXP);

  return buildAccountSession(data.session, {
    fallbackUsername: normalizedUsername,
    fallbackDisplayName: normalizedDisplayName,
    initialXP,
  });
};

export const refreshSupabaseUser = async () => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  return buildAccountSession(authSession);
};

export const updateSupabaseXP = async (session: AccountSession, xp: number) => {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .update({
      xp: normalizeXP(xp),
      updated_at: new Date().toISOString(),
    })
    .eq('id', session.user.id)
    .select('id, username, display_name, xp, updated_at')
    .single<StudentProfile>();

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  return {
    token: authSession.access_token,
    user: mapProfileToUser(authSession.user, data),
  };
};

export const updateSupabaseDisplayName = async (
  session: AccountSession,
  displayName: string
) => {
  const cleanedDisplayName = displayName.trim().replace(/\s+/g, ' ');

  if (cleanedDisplayName.length < 1) {
    throw new Error(bilingual('Enter a name.', 'Entre un nom.'));
  }

  if (cleanedDisplayName.length > 40) {
    throw new Error(bilingual('Use a shorter name.', 'Choisis un nom plus court.'));
  }

  if (looksLikeEmail(cleanedDisplayName)) {
    throw new Error(bilingual(
      'Do not use your email address as your name. Choose a nickname.',
      'N’utilise pas ton adresse e-mail comme nom. Choisis un pseudo.'
    ));
  }

  await assertStudentNameIsAllowed(cleanedDisplayName, 'Name');

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from(PROFILE_TABLE)
    .update({
      display_name: cleanedDisplayName,
      updated_at: new Date().toISOString(),
    })
    .eq('id', session.user.id)
    .select('id, username, display_name, xp, updated_at')
    .single<StudentProfile>();

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  return {
    token: authSession.access_token,
    user: mapProfileToUser(authSession.user, data),
  };
};

// ---- Leaderboard (supabase/migrations/20261029100000_leaderboard.sql) ----


const LEADERBOARD_UNAVAILABLE_CODE = 'leaderboard-unavailable';

// True when the migration hasn't been run in Supabase yet, so the screen can say "not open yet"
// instead of showing a technical message to a student.
export const isLeaderboardUnavailable = (error: unknown) =>
  (error as ErrorWithCode | null)?.code === LEADERBOARD_UNAVAILABLE_CODE;

const isMissingLeaderboardSetup = (error: unknown) => {
  const record = (error && typeof error === 'object' ? error : {}) as Record<string, unknown>;
  const text = [record.message, record.details, record.hint]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLowerCase();

  return record.code === 'PGRST202' || text.includes(LEADERBOARD_RPC) || text.includes(DAILY_XP_TABLE);
};

// Returns the raw answer; features/leaderboard/leaderboardLogic.ts (parseLeaderboard) reads it.
// A board asked for again within 90 seconds (switching tabs, coming back to the screen) is not fetched again,
// unless this phone has sent XP since, which would move the student on it.
const LEADERBOARD_CACHE_MS = 90_000;
const leaderboardCache = new Map<string, { at: number; data: unknown }>();
export const forgetLeaderboardCache = () => leaderboardCache.clear();

export const fetchLeaderboard = async (scope: 'week' | 'year' | 'all', now = Date.now()): Promise<unknown> => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const cacheKey = `${authSession.user.id}:${scope}`;
  const cachedBoard = leaderboardCache.get(cacheKey);
  if (cachedBoard && now - cachedBoard.at < LEADERBOARD_CACHE_MS) return cachedBoard.data;

  const { data, error } = await getSupabaseClient().rpc(LEADERBOARD_RPC, { p_scope: scope });

  if (error) {
    if (isMissingLeaderboardSetup(error)) {
      const unavailable: ErrorWithCode = new Error('The leaderboard is not set up in Supabase yet.');
      unavailable.code = LEADERBOARD_UNAVAILABLE_CODE;
      throw unavailable;
    }

    throw new Error(getReadableAuthError(error));
  }

  leaderboardCache.set(cacheKey, { at: now, data });
  return data;
};

// How many leaderboard weeks the signed-in student has won (Pixel mode unlocks with the first).
export const fetchWeeksWon = async (): Promise<number | null> => {
  const authSession = await getActiveAuthSession();
  if (!authSession) return null;
  const { data, error } = await getSupabaseClient().rpc('my_weeks_won');
  if (error || typeof data !== 'number') return null;
  return data;
};

// The signed-in student's result for the week that has just finished (parseWeekResults reads it).
export const fetchWeekResults = async (): Promise<unknown> => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const { data, error } = await getSupabaseClient().rpc(WEEK_RESULTS_RPC);

  if (error) {
    if (error.code === 'PGRST202' || `${error.message}`.includes(WEEK_RESULTS_RPC)) {
      const unavailable: ErrorWithCode = new Error('Week results are not set up in Supabase yet.');
      unavailable.code = LEADERBOARD_UNAVAILABLE_CODE;
      throw unavailable;
    }

    throw new Error(getReadableAuthError(error));
  }

  return data;
};

// Copies per-day XP totals for the weekly board. Quiet when nobody is signed in or the local
// progress belongs to someone else; throws on a real upload failure so callers can decide.
export const upsertDailyXpIfSignedIn = async (days: Array<{ day: string; xp: number }>) => {
  if (!isAccountBackendConfigured()) return null;

  const authSession = await getActiveAuthSession();
  if (!authSession) return null;
  if (!(await localProgressBelongsToAccount(authSession.user.id))) return null;

  const now = new Date().toISOString();
  const rows = days
    .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.day) && item.xp > 0)
    .map((item) => ({
      user_id: authSession.user.id,
      day: item.day,
      xp: normalizeXP(item.xp),
      updated_at: now,
    }));

  if (rows.length === 0) return null;

  const { error } = await getSupabaseClient().from(DAILY_XP_TABLE).upsert(rows, { onConflict: 'user_id,day' });

  if (error) {
    throw new Error(getReadableAuthError(error));
  }

  return rows.length;
};

export const clearCloudDailyXp = async () => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const { error } = await getSupabaseClient().from(DAILY_XP_TABLE).delete().eq('user_id', authSession.user.id);

  if (error && !isMissingLeaderboardSetup(error)) {
    throw new Error(getReadableAuthError(error));
  }
};

export const setLeaderboardHidden = async (hidden: boolean) => {
  const authSession = await getActiveAuthSession();

  if (!authSession) {
    throw new Error(NOT_SIGNED_IN_MESSAGE);
  }

  const { error } = await getSupabaseClient()
    .from(PROFILE_TABLE)
    .update({ hide_from_leaderboard: hidden })
    .eq('id', authSession.user.id);

  if (error) {
    if (isMissingLeaderboardSetup(error) || `${error.message}`.includes('hide_from_leaderboard')) {
      const unavailable: ErrorWithCode = new Error('The leaderboard is not set up in Supabase yet.');
      unavailable.code = LEADERBOARD_UNAVAILABLE_CODE;
      throw unavailable;
    }

    throw new Error(getReadableAuthError(error));
  }
};

// Uploads made while practising are grouped: sent one by one, a quiz cost a request per answer and
// several per XP gain. They wait here and leave together shortly after the last change, when the app
// goes to the background, and before sign-out. Items are also marked pending, so a batch lost with
// the app (closed before it left) is sent by the periodic sync next time.
// A batch is up to three requests (answers, XP total, leaderboard days), so it waits for a pause in
// practice. The leaderboard sends what is waiting before it loads, so it never shows stale XP.
const UPLOAD_DELAY_MS = 30_000;
const UPLOAD_MAX_WAIT_MS = 90_000;

type UploadBatch = {
  userId: string;
  startedAt: number;
  items: Map<string, CloudProgressItem>;
  // Other writes that go with the batch (XP total, the leaderboard days); the latest per key wins.
  jobs: Map<string, () => Promise<unknown>>;
};

let uploadBatch: UploadBatch | null = null;
let uploadTimer: ReturnType<typeof setTimeout> | null = null;
let uploadInFlight: Promise<void> | null = null;

const batchFor = (userId: string) => {
  if (!uploadBatch || uploadBatch.userId !== userId) {
    uploadBatch = { userId, startedAt: Date.now(), items: new Map(), jobs: new Map() };
  }
  const wait = Math.max(0, Math.min(UPLOAD_DELAY_MS, uploadBatch.startedAt + UPLOAD_MAX_WAIT_MS - Date.now()));
  if (uploadTimer) clearTimeout(uploadTimer);
  uploadTimer = setTimeout(() => {
    void flushQueuedCloudUploads();
  }, wait);
  return uploadBatch;
};

// Sends what is waiting now. Never throws: an item that fails stays marked pending for the periodic sync.
export const flushQueuedCloudUploads = async (): Promise<void> => {
  if (uploadTimer) {
    clearTimeout(uploadTimer);
    uploadTimer = null;
  }
  if (uploadInFlight) await uploadInFlight;

  const batch = uploadBatch;
  uploadBatch = null;
  if (!batch) return;
  forgetLeaderboardCache();

  uploadInFlight = (async () => {
    try {
      // A batch never follows its student to another account.
      const authSession = await getActiveAuthSession();
      if (!authSession || authSession.user.id !== batch.userId) return;
      if (!(await localProgressBelongsToAccount(batch.userId))) return;

      const items = [...batch.items.values()];
      await Promise.all([
        items.length > 0
          ? upsertCloudProgressItems(items)
              .then(() => clearPendingCloudUploads(batch.items.keys()))
              .catch(() => {})
          : null,
        ...[...batch.jobs.values()].map((job) => job().catch(() => {})),
      ]);
    } catch {
    } finally {
      uploadInFlight = null;
    }
  })();

  return uploadInFlight;
};

// Forgets what is waiting, for when the progress it describes is being erased.
export const dropQueuedCloudUploads = () => {
  if (uploadTimer) {
    clearTimeout(uploadTimer);
    uploadTimer = null;
  }
  uploadBatch = null;
};

const signedInOwnerId = async () => {
  if (!isAccountBackendConfigured()) return null;

  try {
    const authSession = await getActiveAuthSession();
    if (!authSession) return null;
    if (!(await localProgressBelongsToAccount(authSession.user.id))) return null;
    return authSession.user.id;
  } catch {
    return null;
  }
};

// Adds a write to the next batch. `key` names what it writes: a newer job with the same key replaces
// the one waiting, so twenty XP gains in a row still make one upload.
export const queueCloudUploadJobIfSignedIn = async (key: string, job: () => Promise<unknown>) => {
  const userId = await signedInOwnerId();
  if (!userId) return;
  batchFor(userId).jobs.set(key, job);
};

export const syncXPToCloudIfSignedIn = async (xp: number) => {
  const userId = await signedInOwnerId();
  if (!userId) return;

  batchFor(userId).jobs.set('xp', async () => {
    const { error } = await getSupabaseClient()
      .from(PROFILE_TABLE)
      .update({ xp: normalizeXP(xp), updated_at: new Date().toISOString() })
      .eq('id', userId);
    if (error) throw new Error(getReadableAuthError(error));
  });
};

export const syncProgressItemToCloudIfSignedIn = async (item: CloudProgressItem) => {
  const userId = await signedInOwnerId();
  if (!userId) return null;

  batchFor(userId).items.set(cloudItemId(item.type, item.itemKey), item);
  void markCloudUploadPending(item.type, item.itemKey);
  return item;
};

// Same checks as syncProgressItemToCloudIfSignedIn, but upload errors are thrown rather
// than swallowed, for callers that tell the student when a backup didn't work.
export const uploadProgressItemIfSignedIn = async (item: CloudProgressItem) => {
  if (!isAccountBackendConfigured()) return null;

  const authSession = await getActiveAuthSession();
  if (!authSession) return null;
  if (!(await localProgressBelongsToAccount(authSession.user.id))) return null;

  try {
    await upsertCloudProgressItems([item]);
  } catch (error) {
    void markCloudUploadPending(item.type, item.itemKey);
    throw error;
  }
  return item;
};

export const deleteProgressItemFromCloudIfSignedIn = async (
  type: CloudProgressType,
  itemKey: string
) => {
  if (!isAccountBackendConfigured()) return null;

  try {
    const authSession = await getActiveAuthSession();
    if (!authSession) return null;
    if (!(await localProgressBelongsToAccount(authSession.user.id))) return null;

    // Or the batch would put it back a few seconds later.
    uploadBatch?.items.delete(cloudItemId(type, itemKey));
    await deleteCloudProgressItem(type, itemKey);
    return true;
  } catch {
    return null;
  }
};

export type AccountXpState = { xp: number; xpDayItem: CloudProgressItem | null; pendingXpResetAt?: string };

// Tells the server this app took the owner's XP reset: from then on its XP counts again.
export const acknowledgeXpReset = async (resetAt: string) => {
  const authSession = await getActiveAuthSession();
  if (!authSession) return;

  const { error } = await getSupabaseClient()
    .from(PROFILE_TABLE)
    .update({ xp_reset_seen: resetAt })
    .eq('id', authSession.user.id);

  if (error) {
    throw new Error(getReadableAuthError(error));
  }
};

const XP_STATE_RPC = 'get_my_xp_state';
let xpStateRpcMissing = false;

// PostgREST's answer when a function does not exist (yet) on the server.
export const isMissingFunctionError = (error: unknown) => {
  const value = error as { code?: unknown; message?: unknown } | null;
  return value?.code === 'PGRST202' || /could not find the function/i.test(String(value?.message ?? ''));
};

// The account's XP total and today's XP record (taper, replay discount), read just before XP
// is given so every device builds on the same figures. Null when nobody is signed in, the local
// progress belongs to someone else, or the network does not answer in time (stay on local).
export const fetchAccountXpStateIfSignedIn = async (
  xpDayKey: string,
  timeoutMs = 3000
): Promise<AccountXpState | null> => {
  if (!isAccountBackendConfigured()) return null;

  try {
    const authSession = await getActiveAuthSession();
    if (!authSession) return null;
    if (!(await localProgressBelongsToAccount(authSession.user.id))) return null;

    const supabase = getSupabaseClient();
    const userId = authSession.user.id;

    // One request (get_my_xp_state, 20261213120000_lighter_requests.sql); the two-query way below is kept
    // for a server where that migration has not run yet.
    if (!xpStateRpcMissing) {
      const call = supabase.rpc(XP_STATE_RPC, { p_day_key: xpDayKey });
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
      const answer = await Promise.race([call, timeout]);
      if (!answer) return null;
      if (!answer.error) {
        const state = (answer.data ?? {}) as {
          xp?: unknown;
          xpResetAt?: string | null;
          xpResetSeen?: string | null;
          dayItem?: StudentProgressRow | null;
        };
        return {
          xp: normalizeXP(state.xp),
          xpDayItem: state.dayItem ? mapProgressRow({ ...state.dayItem, user_id: userId }) : null,
          pendingXpResetAt: pendingXpReset({ xp_reset_at: state.xpResetAt ?? null, xp_reset_seen: state.xpResetSeen ?? null }),
        };
      }
      if (!isMissingFunctionError(answer.error)) return null;
      xpStateRpcMissing = true;
    }

    const fetchBoth = Promise.all([
      supabase.from(PROFILE_TABLE).select('*').eq('id', userId).maybeSingle<StudentProfile>(),
      supabase
        .from(PROGRESS_TABLE)
        .select('user_id, type, item_key, value, updated_at')
        .eq('user_id', userId)
        .eq('type', 'achievement')
        .eq('item_key', xpDayKey)
        .maybeSingle<StudentProgressRow>(),
    ]);
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    const result = await Promise.race([fetchBoth, timeout]);
    if (!result) return null;

    const [profile, progress] = result;
    if (profile.error || progress.error) return null;

    return {
      xp: normalizeXP(profile.data?.xp),
      xpDayItem: progress.data ? mapProgressRow(progress.data) : null,
      pendingXpResetAt: pendingXpReset(profile.data),
    };
  } catch {
    return null;
  }
};
