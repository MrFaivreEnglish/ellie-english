import { fireEvent, render } from '@testing-library/react-native';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));

import LegalScreen from '../features/legal/LegalScreen';
import OpenSourceLicensesScreen from '../features/legal/OpenSourceLicensesScreen';

describe('legal pages', () => {
  it('shows the publisher, the hosts, the rights and the CNIL', () => {
    const { getByText, getAllByText } = render(<LegalScreen />);

    expect(getByText('En bref')).toBeTruthy();
    expect(getByText(/Éditeur et directeur/)).toBeTruthy();
    expect(getByText(/Supabase Pte\. Ltd\./)).toBeTruthy();
    expect(getAllByText(/cnil\.fr/).length).toBeGreaterThan(0);

    fireEvent.press(getByText('Licences open source'));
    expect(mockNavigate).toHaveBeenCalledWith('OpenSourceLicenses');
  });

  it('lists the shipped packages with their licence text', () => {
    const { getByLabelText, getByText } = render(<OpenSourceLicensesScreen />);
    const licenses = require('../content/legal/openSourceLicenses.json');
    const first = licenses.packages[0];

    fireEvent.press(getByLabelText(`${first.name}, ${first.license}`));
    expect(getByText(first.text >= 0 ? licenses.texts[first.text] : new RegExp(first.name))).toBeTruthy();
  });
});
