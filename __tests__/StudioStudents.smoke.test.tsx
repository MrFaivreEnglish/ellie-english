import type { ReactElement } from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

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

const students = [
  { id: '00000000-0000-0000-0000-000000000001', place: 1, name: 'Zoé', username: 'zoe', xp: 900, totalXp: 900, hidden: false, blockedName: false, banned: false },
  { id: '00000000-0000-0000-0000-000000000002', place: 2, name: 'Badname', username: 'badname', xp: 500, totalXp: 500, hidden: false, blockedName: true, banned: false },
  { id: '00000000-0000-0000-0000-000000000003', place: 3, name: 'Adam', username: 'adam', xp: 0, totalXp: 0, hidden: false, blockedName: false, banned: false },
];
const mockFetch = jest.fn(() => Promise.resolve(students.map((student) => ({ ...student }))));
const mockRename = jest.fn((_id: string, name: string) => Promise.resolve(name));
const mockSetBanned = jest.fn((_id: string, _banned: boolean) => Promise.resolve());
jest.mock('../features/lessons/admin/adminDialogs', () => ({
  confirmDestructive: (_title: string, _body: string, run: () => void) => run(),
}));
jest.mock('../features/packs/teacherPackApi', () => ({
  fetchAdminLeaderboard: () => mockFetch(),
  renameStudent: (id: string, name: string) => mockRename(id, name),
  resetStudentXp: jest.fn(() => Promise.resolve()),
  setStudentBanned: (id: string, banned: boolean) => mockSetBanned(id, banned),
  resetStudentPassword: jest.fn(),
  addNameRule: jest.fn(),
  checkStudentName: jest.fn(),
}));

import { StudentsPage } from '../features/packs/StudioStudents';
import { LeaderboardPage } from '../features/packs/StudioLeaderboard';
import { StudioTextProvider } from '../features/packs/studioText';

beforeAll(() => {
  Object.defineProperty(globalThis.navigator, 'language', { value: 'en-GB', configurable: true });
});

const renderPage = (page: ReactElement) => render(<StudioTextProvider>{page}</StudioTextProvider>);

describe('Studio Students page', () => {
  it('lists every student with banned ones first, then by name', async () => {
    const view = renderPage(<StudentsPage />);
    await waitFor(() => expect(view.getByText('Badname')).toBeTruthy());
    const names = view.getAllByText(/^(Zoé|Badname|Adam)$/).map((node) => node.props.children);
    expect(names).toEqual(['Badname', 'Adam', 'Zoé']);
    expect(view.getByText('Banned: name blocked')).toBeTruthy();
    expect(view.getByText("Reset a student's password")).toBeTruthy();
  });

  it('finds a student without accents and shows only the banned ones on request', async () => {
    const view = renderPage(<StudentsPage />);
    await waitFor(() => expect(view.getByText('Zoé')).toBeTruthy());
    fireEvent.changeText(view.getByLabelText('Find a student'), 'zoe');
    expect(view.queryByText('Adam')).toBeNull();
    expect(view.getByText('Zoé')).toBeTruthy();
    fireEvent.changeText(view.getByLabelText('Find a student'), '');
    fireEvent.press(view.getByText('Banned (1)'));
    expect(view.queryByText('Zoé')).toBeNull();
    expect(view.getByText('Badname')).toBeTruthy();
  });

  it('bans a student, who then counts as banned, and unbans them', async () => {
    const view = renderPage(<StudentsPage />);
    await waitFor(() => expect(view.getByText('Zoé')).toBeTruthy());
    await act(async () => {
      fireEvent.press(view.getByLabelText('Ban Zoé'));
    });
    expect(mockSetBanned).toHaveBeenCalledWith('00000000-0000-0000-0000-000000000001', true);
    expect(view.getByText('Banned')).toBeTruthy();
    expect(view.getByText('Banned (2)')).toBeTruthy();
    await act(async () => {
      fireEvent.press(view.getByLabelText('Unban Zoé'));
    });
    expect(mockSetBanned).toHaveBeenLastCalledWith('00000000-0000-0000-0000-000000000001', false);
    expect(view.getByText('Banned (1)')).toBeTruthy();
  });

  it('renames a student', async () => {
    const view = renderPage(<StudentsPage />);
    await waitFor(() => expect(view.getByText('Badname')).toBeTruthy());
    fireEvent.press(view.getByLabelText('Rename Badname'));
    fireEvent.changeText(view.getByLabelText('Rename Badname'), 'Nice name');
    await act(async () => {
      fireEvent.press(view.getByText('Save'));
    });
    expect(mockRename).toHaveBeenCalledWith('00000000-0000-0000-0000-000000000002', 'Nice name');
  });
});

describe('Studio Leaderboard page', () => {
  it('only ranks: no rename, reset or name filter there', async () => {
    const view = renderPage(<LeaderboardPage />);
    await waitFor(() => expect(view.getByText('Zoé')).toBeTruthy());
    expect(view.queryByText('Rename')).toBeNull();
    expect(view.queryByText('Reset XP')).toBeNull();
    expect(view.queryByText('Name filter')).toBeNull();
  });
});
