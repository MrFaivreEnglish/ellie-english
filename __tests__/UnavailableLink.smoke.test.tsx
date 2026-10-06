import { render } from '@testing-library/react-native';
import UnavailableLinkScreen from '../features/packs/UnavailableLinkScreen';

describe('UnavailableLinkScreen', () => {
  it('says the link is not available in English and French, with nothing to tap', () => {
    const { getByText, queryAllByRole } = render(<UnavailableLinkScreen />);
    expect(getByText('This link isn’t available.')).toBeTruthy();
    expect(getByText('Ce lien n’est pas disponible.')).toBeTruthy();
    expect(queryAllByRole('button')).toHaveLength(0);
    expect(queryAllByRole('link')).toHaveLength(0);
  });
});
