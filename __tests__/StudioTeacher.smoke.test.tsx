import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/config', () => ({
  teacherFeaturesEnabled: true,
  supabaseUrl: 'https://example.supabase.co',
  supabaseAnonKey: 'anon-key',
  builtInTeacherCode: '',
  studentAppUrl: 'https://example.github.io/ellie/',
}));
jest.mock('../features/account/accountStorage', () => ({
  getSupabaseClient: jest.fn(),
  getSignedInAccountAccessToken: jest.fn(() => Promise.resolve('token')),
}));
// The share card draws a QR code after it mounts; nothing here looks at it, and a late state update only makes act() warnings.
jest.mock('../features/packs/teacherShare', () => ({
  ...jest.requireActual('../features/packs/teacherShare'),
  makeQrDataUrl: jest.fn(() => new Promise(() => {})),
}));

import { FirstSetup } from '../features/packs/StudioFirstSetup';
import { TeacherHome } from '../features/packs/StudioTeacherHome';
import { StudioTextProvider } from '../features/packs/studioText';
import type { TeacherPack } from '../features/packs/teacherPackApi';
import type { PackDraft } from '../features/packs/teacherPackLogic';
import { vocabularyCategories } from '../content/lessons/vocabularyRegistry';
import { teacherLibraryCategories } from '../features/packs/packLibrary';

const draft = (patch: Partial<PackDraft> = {}): PackDraft => ({
  name: 'Mr Dupont',
  welcome: '',
  showCredit: true,
  creditName: '',
  libraryIds: [],
  lessons: [],
  chapters: [],
  hiddenGrammarTopics: [],
  hiddenGrammarLessons: [],
  ...patch,
});

const pack = (patch: Partial<TeacherPack> = {}): TeacherPack => ({ ...draft(), code: 'ABC123', version: 1, publishedAt: '', ...patch }) as TeacherPack;

const flush = () => act(async () => {});

describe('First set-up of a teacher’s Ellie', () => {
  beforeAll(() => {
    Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
  });

  const renderSetup = (onCreate = jest.fn()) => ({ onCreate, ...render(<StudioTextProvider><FirstSetup busy={false} onCreate={onCreate} /></StudioTextProvider>) });

  it('asks for a name first and only lets the teacher go on once there is one', () => {
    const { getByLabelText, getByText, queryByText } = renderSetup();
    expect(getByText('Name your Ellie')).toBeTruthy();
    expect(getByLabelText('Step 1 of 2')).toBeTruthy();
    fireEvent.press(getByText('Next'));
    expect(queryByText('Start with some lessons')).toBeNull();
    fireEvent.changeText(getByLabelText('Your name'), 'Mrs Martin');
    fireEvent.press(getByText('Next'));
    expect(getByText('Start with some lessons')).toBeTruthy();
  });

  it('keeps the name when going back, and creates with the name and the chosen lessons', () => {
    const { getByLabelText, getAllByLabelText, getByText, onCreate } = renderSetup();
    fireEvent.changeText(getByLabelText('Your name'), '  Mrs Martin ');
    fireEvent.press(getByText('Next'));

    // The first group is open, with its single lessons to tick.
    const first: any = teacherLibraryCategories(vocabularyCategories)[0].lessons[0];
    fireEvent.press(getAllByLabelText(String(first.title))[0]);
    fireEvent.press(getByText('Back'));
    expect(getByLabelText('Your name').props.value).toBe('  Mrs Martin ');
    fireEvent.press(getByText('Next'));
    fireEvent.press(getByText('Create my Ellie'));

    expect(onCreate).toHaveBeenCalledTimes(1);
    const values = onCreate.mock.calls[0][0];
    expect(values).toMatchObject({ name: 'Mrs Martin', welcome: '', showCredit: true });
    expect(values.libraryIds).toEqual([String(first.id)]);
  });

  it('offers a whole group in one tap as well', () => {
    const { getByLabelText, getByText, getAllByText, onCreate } = renderSetup();
    fireEvent.changeText(getByLabelText('Your name'), 'Mrs Martin');
    fireEvent.press(getByText('Next'));
    fireEvent.press(getAllByText('Select all')[0]);
    fireEvent.press(getByText('Create my Ellie'));
    const group = teacherLibraryCategories(vocabularyCategories)[0];
    expect(onCreate.mock.calls[0][0].libraryIds).toEqual(group.lessons.map((lesson: any) => String(lesson.id)));
  });
});

describe('A teacher’s Your Ellie page', () => {
  const renderHome = (value: PackDraft, teacherPack: TeacherPack, onGo = jest.fn()) => ({
    onGo,
    ...render(
      <StudioTextProvider>
        <TeacherHome pack={teacherPack} draft={value} isDirty={false} onChange={() => {}} onGo={onGo} stats={[]} />
      </StudioTextProvider>
    ),
  });

  it('lists what is left to do, with the progress, and each step leads to its page', async () => {
    const { getByText, getByLabelText, onGo } = renderHome(draft(), pack());
    await flush();
    expect(getByText('0 of 3 steps done')).toBeTruthy();
    fireEvent.press(getByText('Choose your lessons'));
    expect(onGo).toHaveBeenCalledWith('library');
    expect(getByLabelText('Your name').props.value).toBe('Mr Dupont');
  });

  it('tells a teacher who has not published yet that students cannot see the Ellie', async () => {
    const { getByText, queryByText, rerender } = renderHome(draft(), pack({ version: 1 }));
    await flush();
    expect(getByText(/Publish first/)).toBeTruthy();
    expect(getByText('ABC123')).toBeTruthy();
    rerender(
      <StudioTextProvider>
        <TeacherHome pack={pack({ version: 3 })} draft={draft()} isDirty={false} onChange={() => {}} onGo={() => {}} stats={[]} />
      </StudioTextProvider>
    );
    await flush();
    expect(queryByText(/Publish first/)).toBeNull();
  });

  it('drops the checklist once everything is done', async () => {
    const done = draft({ libraryIds: ['1'], lessons: [{ id: 'x', title: 'Mine', flashcards: [] } as any] });
    const { queryByText } = renderHome(done, pack({ version: 2 }));
    await flush();
    expect(queryByText(/steps done/)).toBeNull();
  });
});
