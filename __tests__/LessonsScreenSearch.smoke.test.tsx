import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()) }),
  useFocusEffect: jest.fn(),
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

import LessonsScreen from '../features/lessons/LessonsScreen';
import { lessonCategories } from '../content/lessons/chapterData';

const renderScreen = async () => {
  const screen = render(<LessonsScreen />);
  await act(async () => {});
  return screen;
};

describe('Chapters search', () => {
  it('opens the matching level and shows only the chapters that match', async () => {
    const level = lessonCategories[0];
    const chapter = level.lessons[1];
    const word = chapter.title.split(/[:\s]+/).filter((part) => part.length > 4).slice(-1)[0];
    const screen = await renderScreen();

    fireEvent.changeText(screen.getByPlaceholderText('Search chapters and lessons'), word);
    expect(screen.getAllByLabelText(new RegExp(`^Open .*${word}`, 'i')).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText(`Open ${level.lessons[0].title}`)).toBeNull();
  });

  it('says when nothing matches, and clears', async () => {
    const screen = await renderScreen();
    fireEvent.changeText(screen.getByPlaceholderText('Search chapters and lessons'), 'zzqqxx');
    expect(screen.getByText('Nothing found for "zzqqxx".')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Clear the search'));
    expect(screen.queryByText(/Nothing found/)).toBeNull();
  });
});
