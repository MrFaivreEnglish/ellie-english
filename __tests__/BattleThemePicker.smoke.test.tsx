import { fireEvent, render } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockPopTo = jest.fn();
const mockParams: { current: { room?: string } | undefined } = { current: undefined };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, popTo: mockPopTo, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams.current }),
}));
jest.mock('../features/account/AccountContext', () => ({
  useAccount: () => ({ isConfigured: true, session: null }),
}));
jest.mock('../features/lessons/useBuiltInEdits', () => {
  const { emptyBuiltInEdits } = jest.requireActual('../features/lessons/builtInEditsSchema');
  return { useBuiltInEdits: () => ({ edits: emptyBuiltInEdits(), refresh: jest.fn() }) };
});
jest.mock('../features/grammar/useGrammarCatalog', () => {
  const { emptyBuiltInEdits } = jest.requireActual('../features/lessons/builtInEditsSchema');
  const { buildGrammarCatalog } = jest.requireActual('../features/grammar/customGrammarStorage');
  const catalog = buildGrammarCatalog([], emptyBuiltInEdits());
  return { useGrammarCatalog: () => ({ categories: catalog.categories, lessons: catalog.lessons }) };
});

import BattleThemePicker from '../features/battle/BattleThemePicker';

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.current = undefined;
});

describe('BattleThemePicker', () => {
  it('sorts the real lessons into school years, classes and grammar, and vocabulary', () => {
    const screen = render(<BattleThemePicker />);
    expect(screen.getAllByText('School years')).toHaveLength(2);
    expect(screen.getAllByText('Classes & grammar')).toHaveLength(2);
    expect(screen.getAllByText('Vocabulary').length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^6e, \d+ tournament/)).toBeTruthy();
    expect(screen.getByLabelText(/^3A, \d+ tournament/)).toBeTruthy();
    expect(screen.getByLabelText(/^Basics, \d+ tournament/)).toBeTruthy();
    expect(screen.getByLabelText(/^Essentials, \d+ tournament/)).toBeTruthy();
    expect(screen.getAllByText(/^\d+ to play$/)).toHaveLength(3);
    expect(screen.queryByText(/cup/i)).toBeNull();
  });

  it('opens one card at a time and plays a tournament: the first game now, the others after it', () => {
    const screen = render(<BattleThemePicker />);
    expect(screen.getByLabelText(/^6e, /).props.accessibilityState).toEqual({ expanded: true });
    fireEvent.press(screen.getByLabelText(/^5e, /));
    expect(screen.getByLabelText(/^6e, /).props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByLabelText('Play 6e 1')).toBeNull();
    fireEvent.press(screen.getByLabelText(/^6e, /));
    fireEvent.press(screen.getByLabelText('Play 6e 1'));
    const [route, params] = mockNavigate.mock.calls[0];
    expect(route).toBe('Battle');
    expect(params.start.lessonTitle).toMatch(/^6e 1 · /);
    expect(params.cup).toEqual({ title: '6e 1', races: params.series.length + 1 });
    expect(params.series.length).toBeGreaterThanOrEqual(1);
  });

  it('goes back to the battle with its code when played as the next game, without a code entry', () => {
    mockParams.current = { room: 'K7QPZ' };
    const screen = render(<BattleThemePicker />);
    expect(screen.queryByLabelText('Code character 1 of 5')).toBeNull();
    fireEvent.press(screen.getByLabelText(/^Essentials, \d+ tournament/));
    fireEvent.press(screen.getByLabelText(/^Play Essentials/));
    expect(mockPopTo).toHaveBeenCalledWith('Battle', expect.objectContaining({
      start: expect.objectContaining({ game: 'grammar', room: 'K7QPZ' }),
    }));
  });

  it('filters by section and by search', () => {
    const screen = render(<BattleThemePicker />);
    fireEvent.press(screen.getAllByText('Vocabulary')[0]);
    expect(screen.queryByLabelText(/^6e, /)).toBeNull();
    expect(screen.getByLabelText(/^Food, /)).toBeTruthy();
    fireEvent.press(screen.getAllByText('All')[0]);
    fireEvent.changeText(screen.getByLabelText('Search tournaments'), 'food');
    expect(screen.getByLabelText(/^Food, /)).toBeTruthy();
    expect(screen.queryByLabelText(/^5e, /)).toBeNull();
    fireEvent.changeText(screen.getByLabelText('Search tournaments'), 'zzzz');
    expect(screen.getByText('Nothing found')).toBeTruthy();
  });

  it('joins a battle when a full code is pasted into the boxes', () => {
    const screen = render(<BattleThemePicker />);
    fireEvent.changeText(screen.getByLabelText('Code character 1 of 5'), 'k7q-pz');
    expect(mockNavigate).toHaveBeenCalledWith('Battle', { code: 'K7QPZ', join: true });
  });

  it('fills the boxes one character at a time', () => {
    const screen = render(<BattleThemePicker />);
    'K7QP'.split('').forEach((char, index) => fireEvent.changeText(screen.getByLabelText(`Code character ${index + 1} of 5`), char));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Code character 4 of 5').props.value).toBe('P');
    fireEvent.changeText(screen.getByLabelText('Code character 5 of 5'), 'z');
    fireEvent.press(screen.getByLabelText('Join'));
    expect(mockNavigate).toHaveBeenCalledWith('Battle', { code: 'K7QPZ', join: true });
  });
});
