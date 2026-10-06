import { render, waitFor } from '@testing-library/react-native';

const mockGetActivePack = jest.fn();
jest.mock('../features/packs/packStorage', () => ({
  getActivePack: (...args: unknown[]) => mockGetActivePack(...args),
}));

import TeacherCreditLine from '../features/packs/TeacherCreditLine';

describe('teacher credit line in Settings', () => {
  beforeEach(() => mockGetActivePack.mockReset());

  it('names the teacher the student joined', async () => {
    mockGetActivePack.mockResolvedValue({ code: 'SNYN-77', name: ' Mrs Martin ' });
    const { findByText } = render(<TeacherCreditLine />);
    expect(await findByText('- Your teacher: Mrs Martin')).toBeTruthy();
  });

  it('shows nothing on the original Ellie', async () => {
    mockGetActivePack.mockResolvedValue(null);
    const { toJSON } = render(<TeacherCreditLine />);
    await waitFor(() => expect(mockGetActivePack).toHaveBeenCalled());
    expect(toJSON()).toBeNull();
  });

  it('shows nothing for a teacher without a name, or if reading fails', async () => {
    mockGetActivePack.mockResolvedValue({ code: 'SNYN-77', name: '  ' });
    const blank = render(<TeacherCreditLine />);
    await waitFor(() => expect(mockGetActivePack).toHaveBeenCalled());
    expect(blank.toJSON()).toBeNull();

    mockGetActivePack.mockRejectedValue(new Error('storage broken'));
    const broken = render(<TeacherCreditLine />);
    await waitFor(() => expect(mockGetActivePack).toHaveBeenCalledTimes(2));
    expect(broken.toJSON()).toBeNull();
  });
});
