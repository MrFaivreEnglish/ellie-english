const mockStore = new Map<string, string>();
const mockRpc = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
}));

jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: () => ({ rpc: mockRpc }),
}));

const loadApi = () => {
  let api: typeof import('../features/battle/battleApi');
  jest.isolateModules(() => {
    api = require('../features/battle/battleApi');
  });
  return api!;
};

beforeEach(() => {
  mockStore.clear();
  mockRpc.mockReset();
});

test('a guest code is 32 characters the server accepts', () => {
  const { makeGuestToken } = loadApi();
  const token = makeGuestToken();
  expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
  expect(makeGuestToken()).not.toBe(token);
});

test('the same random numbers give the same code', () => {
  const { makeGuestToken } = loadApi();
  const steps = () => {
    let n = 0;
    return () => ((n += 0.37) % 1);
  };
  expect(makeGuestToken(steps())).toBe(makeGuestToken(steps()));
});

test('the phone keeps its code between launches', async () => {
  const first = await loadApi().getGuestToken();
  const second = await loadApi().getGuestToken();
  expect(second).toBe(first);
});

test('a damaged stored code is replaced', async () => {
  mockStore.set('@ellie_battle_guest_token_v1', 'short');
  const token = await loadApi().getGuestToken();
  expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
  expect(mockStore.get('@ellie_battle_guest_token_v1')).toBe(token);
});

test('guests send their code, name and avatar; accounts send neither', async () => {
  const api = loadApi();
  mockRpc.mockResolvedValue({ data: null, error: null });
  await api.finishBattle('K7QPZ', 1234.4, 2, { guest: true });
  const token = await api.getGuestToken();
  expect(mockRpc).toHaveBeenLastCalledWith('finish_battle', { p_code: 'K7QPZ', p_time_ms: 1234, p_mistakes: 2, p_guest_token: token });

  await api.finishBattle('K7QPZ', 1000, 0);
  expect(mockRpc).toHaveBeenLastCalledWith('finish_battle', { p_code: 'K7QPZ', p_time_ms: 1000, p_mistakes: 0 });

  await expect(
    api.joinBattle('K7QPZ', { guest: true, guestAs: { name: 'Brave Otter', avatarId: 'a', colorId: 'c' } })
  ).rejects.toThrow();
  expect(mockRpc).toHaveBeenLastCalledWith('join_battle', {
    p_code: 'K7QPZ',
    p_guest_name: 'Brave Otter',
    p_guest_avatar: 'a',
    p_guest_color: 'c',
    p_guest_token: token,
    p_lobby_ok: true,
  });
});

test('server errors keep their reason', async () => {
  const api = loadApi();
  mockRpc.mockResolvedValue({ data: null, error: { message: 'battle_name_taken' } });
  await expect(api.fetchBattleResults('K7QPZ', { guest: true })).rejects.toMatchObject({ reason: 'battle_name_taken' });
});

test('every battle opens a waiting room and sends its game; Grammar sends its questions', async () => {
  const api = loadApi();
  mockRpc.mockResolvedValue({ data: { code: 'K7QPZ' }, error: null });
  const words = [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }];

  await api.createBattle({ game: 'matching', lessonTitle: 'Animals', words }, 5);
  expect(mockRpc).toHaveBeenLastCalledWith('create_battle', {
    p_lesson_title: 'Animals',
    p_words: words,
    p_pairs_per_set: 5,
    p_game: 'matching',
    p_exercises: null,
    p_room_code: null,
    p_lobby: true,
  });

  await api.createBattle({ game: 'writing', lessonTitle: 'Animals', words }, 5);
  expect(mockRpc).toHaveBeenLastCalledWith('create_battle', expect.objectContaining({ p_game: 'writing', p_exercises: null }));

  const exercises = [{ question: 'Q', answer: true }];
  await expect(api.createBattle({ game: 'grammar', lessonTitle: 'Tenses', words: [], exercises }, 5)).resolves.toBe('K7QPZ');
  expect(mockRpc).toHaveBeenLastCalledWith('create_battle', expect.objectContaining({ p_game: 'grammar', p_exercises: exercises }));
});

test('the host starts the game, and the waiting room is read with the guest code', async () => {
  const api = loadApi();
  mockRpc.mockResolvedValue({ data: { code: 'K7QPZ', startedAt: '2026-12-16T10:00:05Z', closesAt: '2026-12-16T10:03:05Z', now: '2026-12-16T10:00:00Z' }, error: null });
  const started = await api.startBattle('K7QPZ');
  expect(mockRpc).toHaveBeenLastCalledWith('start_battle', { p_code: 'K7QPZ' });
  expect(started.startedAt).toBe(Date.parse('2026-12-16T10:00:05Z'));

  mockRpc.mockResolvedValue({ data: { code: 'K7QPZ', startedAt: null, closesAt: '2026-12-16T10:15:00Z', now: '2026-12-16T10:00:00Z', players: [{ name: 'Tom' }] }, error: null });
  const lobby = await api.fetchBattleLobby('K7QPZ', { guest: true });
  expect(mockRpc).toHaveBeenLastCalledWith('battle_lobby', { p_code: 'K7QPZ', p_guest_token: await api.getGuestToken() });
  expect(lobby.startedAt).toBeNull();
  expect(lobby.players.map((player: { name: string }) => player.name)).toEqual(['Tom']);
});

test('the next game on a code sends the code and its game, even for Matching', async () => {
  const api = loadApi();
  mockRpc.mockResolvedValue({ data: { code: 'M8RTW' }, error: null });
  const words = [{ english: 'cat', french: 'chat' }, { english: 'dog', french: 'chien' }];

  await expect(api.createBattle({ game: 'matching', lessonTitle: 'Animals', words, room: 'K7QPZ' }, 6)).resolves.toBe('M8RTW');
  expect(mockRpc).toHaveBeenLastCalledWith('create_battle', expect.objectContaining({ p_game: 'matching', p_room_code: 'K7QPZ' }));
});
