const store: Record<string, string> = {};
const mockFetchWeeksWon = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn((key: string) => Promise.resolve(store[key] ?? null)),
  setItem: jest.fn((key: string, value: string) => {
    store[key] = value;
    return Promise.resolve();
  }),
}));

jest.mock('../features/account/accountStorage', () => ({
  fetchWeekResults: jest.fn(),
  fetchWeeksWon: () => mockFetchWeeksWon(),
}));

import { checkWeekWin, rememberWeekWin } from '../features/leaderboard/weekResultsStorage';

describe('Pixel mode week win check', () => {
  beforeEach(() => {
    Object.keys(store).forEach((key) => delete store[key]);
    mockFetchWeeksWon.mockReset();
  });

  it('reports a first win, then remembers it without asking again', async () => {
    mockFetchWeeksWon.mockResolvedValue(1);
    await expect(checkWeekWin('a')).resolves.toBe('new');
    await expect(checkWeekWin('a')).resolves.toBe('known');
    expect(mockFetchWeeksWon).toHaveBeenCalledTimes(1);
  });

  it('asks at most once a day when the student has not won', async () => {
    mockFetchWeeksWon.mockResolvedValue(0);
    await expect(checkWeekWin('a')).resolves.toBe('no');
    await expect(checkWeekWin('a')).resolves.toBe('no');
    expect(mockFetchWeeksWon).toHaveBeenCalledTimes(1);
  });

  it('tries again later when the server cannot answer', async () => {
    mockFetchWeeksWon.mockResolvedValue(null);
    await expect(checkWeekWin('a')).resolves.toBe('no');
    mockFetchWeeksWon.mockResolvedValue(2);
    await expect(checkWeekWin('a')).resolves.toBe('new');
  });

  it('keeps each account apart', async () => {
    await rememberWeekWin('a');
    mockFetchWeeksWon.mockResolvedValue(0);
    await expect(checkWeekWin('a')).resolves.toBe('known');
    await expect(checkWeekWin('b')).resolves.toBe('no');
  });
});
