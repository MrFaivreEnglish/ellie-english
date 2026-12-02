import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import type { WeekResults } from '../features/leaderboard/weekResultsLogic';

const mockReducedMotion = { current: true };
const mockReplace = jest.fn();
const mockGoBack = jest.fn();
const mockParams: { current: any } = { current: null };

jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({
    session: { user: { id: 'me-id', displayName: 'Lou' } },
    accountAvatarId: undefined,
    accountAvatarColorId: undefined,
  }),
}));

jest.mock('../features/shared/useReducedMotion', () => ({
  __esModule: true,
  default: () => mockReducedMotion.current,
}));

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: mockReplace, goBack: mockGoBack, navigate: jest.fn() }),
  useRoute: () => ({ params: mockParams.current }),
}));

jest.mock('../features/account/AccountAvatar', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: () => <View /> };
});

import WeekResultsScreen from '../features/leaderboard/WeekResultsScreen';

const top = [
  { place: 1, name: 'Maël', xp: 27713, me: false, key: 'a', avatarId: null, colorId: null },
  { place: 2, name: 'Inès', xp: 20100, me: false, key: 'b', avatarId: null, colorId: null },
  { place: 3, name: 'Tom', xp: 18050, me: false, key: 'c', avatarId: null, colorId: null },
];

const results = (overrides: Partial<WeekResults> = {}): WeekResults => ({
  weekStart: '2026-11-09',
  hidden: false,
  place: 1204,
  xp: 1200,
  total: 2480,
  previousPlace: 1300,
  top,
  ...overrides,
});

const open = (value: WeekResults, extra: Record<string, unknown> = {}) => {
  mockParams.current = { results: value, from: 'home', ...extra };
  return render(<WeekResultsScreen />);
};

beforeEach(() => {
  mockReducedMotion.current = true;
  mockReplace.mockClear();
  mockGoBack.mockClear();
});

describe('climb screen', () => {
  it('shows the climb, the sticker and the week before', () => {
    const screen = open(results());
    expect(screen.getByText('Week finished!')).toBeTruthy();
    expect(screen.getByText('LAST WEEK')).toBeTruthy();
    expect(screen.getByText('1,200 XP · out of 2,480 students')).toBeTruthy();
    expect(screen.getByText('▲ Up 96 places')).toBeTruthy();
    expect(screen.getByText('the week before')).toBeTruthy();
    expect(screen.getByText('FINAL TOP 3')).toBeTruthy();
    expect(screen.getByText('Maël')).toBeTruthy();
    expect(screen.getByText('27,713')).toBeTruthy();
    expect(screen.getByText('Everyone starts the new week at 0 XP')).toBeTruthy();
  });

  it.each([
    ['dropped', 1100],
    ['kept the same place', 1204],
    ['had no place the week before', null],
  ])('has no track, sticker or week before when the student %s', (_label, previousPlace) => {
    const screen = open(results({ previousPlace: previousPlace as number | null }));
    expect(screen.queryByText(/▲ Up/)).toBeNull();
    expect(screen.queryByText('the week before')).toBeNull();
    expect(screen.getByText('Week finished!')).toBeTruthy();
  });

  it('opens the reset leaderboard', () => {
    const screen = open(results());
    fireEvent.press(screen.getByLabelText('Start the new week'));
    expect(mockReplace).toHaveBeenCalledWith('Leaderboard', { focusTitle: true });
  });

  it('goes back to the leaderboard when opened from it', () => {
    const screen = open(results(), { replay: true, from: 'leaderboard' });
    fireEvent.press(screen.getByLabelText('Start the new week'));
    expect(mockGoBack).toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('reads the result as one sentence', () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    open(results());
    expect(announce).toHaveBeenCalledWith('Week finished. You placed 1,204th out of 2,480 students with 1,200 XP, up 96 places.');
    announce.mockRestore();
  });
});

describe('medal screen', () => {
  it.each([1, 2, 3])('shows place %i with the student marked "You"', (place) => {
    const mine = top.map((row) => ({ ...row, me: row.place === place }));
    const screen = open(results({ place, xp: mine[place - 1].xp, previousPlace: 5, top: mine }));
    expect(screen.getByText('You made the podium!')).toBeTruthy();
    expect(screen.getByText(`You finished ${['1st', '2nd', '3rd'][place - 1]}`)).toBeTruthy();
    expect(screen.getByText('You')).toBeTruthy();
    expect(screen.queryByText('FINAL TOP 3')).toBeNull();
    expect(screen.queryByText(/▲ Up/)).toBeNull();
  });
});

describe('animation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockReducedMotion.current = false;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('keeps the button off until it is visible, and a tap elsewhere skips to the end', () => {
    const screen = open(results());
    fireEvent.press(screen.getByLabelText('Start the new week'));
    expect(mockReplace).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText('Week finished!'));
    fireEvent.press(screen.getByLabelText('Start the new week'));
    expect(mockReplace).toHaveBeenCalled();
  });

  it('enables the button when it rises in', () => {
    const screen = open(results());
    act(() => {
      jest.advanceTimersByTime(2800);
    });
    fireEvent.press(screen.getByLabelText('Start the new week'));
    expect(mockReplace).toHaveBeenCalled();
  });
});
