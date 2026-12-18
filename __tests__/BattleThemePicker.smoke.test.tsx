import { fireEvent, render } from '@testing-library/react-native';

const mockNavigate = jest.fn();
const mockPopTo = jest.fn();
const mockParams: { current: { room?: string } | undefined } = { current: undefined };

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: mockNavigate, popTo: mockPopTo, goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams.current }),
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
  it('lists tournaments for school years, vocabulary groups and grammar stages from the real lessons', () => {
    const screen = render(<BattleThemePicker />);
    expect(screen.getByText('Tournaments')).toBeTruthy();
    expect(screen.getByText('6e')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/^6e, \d+ tournament/));
    expect(screen.getByLabelText(/^6e 1, /)).toBeTruthy();
    expect(screen.getByLabelText(/^Basics, \d+ tournament/)).toBeTruthy();
    expect(screen.getByLabelText(/^Essentials, \d+ tournament/)).toBeTruthy();
    expect(screen.queryByText(/cup/i)).toBeNull();
  });

  it('opens a group with a single tournament straight on its games', () => {
    const screen = render(<BattleThemePicker />);
    fireEvent.press(screen.getByLabelText(/^Food, 1 tournament$/));
    expect(screen.getByLabelText(/^Food, \d+ games/).props.accessibilityState).toEqual({ expanded: true });
    expect(screen.getByText('Play this tournament')).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/^Food, 1 tournament$/));
    expect(screen.queryByText('Play this tournament')).toBeNull();
  });

  it('plays a tournament: the first game now, the others after it, the name in every title', () => {
    const screen = render(<BattleThemePicker />);
    fireEvent.press(screen.getByLabelText(/^6e, \d+ tournament/));
    fireEvent.press(screen.getByLabelText(/^6e 1, /));
    fireEvent.press(screen.getByText('Play this tournament'));
    const [route, params] = mockNavigate.mock.calls[0];
    expect(route).toBe('Battle');
    expect(params.start.lessonTitle).toMatch(/^6e 1 · /);
    expect(params.cup).toEqual({ title: '6e 1', races: params.series.length + 1 });
    expect(params.series.length).toBeGreaterThanOrEqual(1);
  });

  it('goes back to the battle with its code when played as the next game', () => {
    mockParams.current = { room: 'K7QPZ' };
    const screen = render(<BattleThemePicker />);
    fireEvent.press(screen.getByLabelText(/^Essentials, \d+ tournament/));
    fireEvent.press(screen.getByText('Play this tournament'));
    expect(mockPopTo).toHaveBeenCalledWith('Battle', expect.objectContaining({
      start: expect.objectContaining({ game: 'grammar', room: 'K7QPZ' }),
    }));
  });
});
