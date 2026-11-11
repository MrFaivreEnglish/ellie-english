import { dedupeWordsByCardText } from '../features/vocabulary/knownWords';

describe('dedupeWordsByCardText (a card text appears once in matching)', () => {
  it('drops a word whose English card is already there, even with another translation', () => {
    const words = [
      { english: 'pretty', french: 'joli' },
      { english: 'Pretty', french: 'jolie' },
      { english: 'cat', french: 'chat' },
    ];
    expect(dedupeWordsByCardText(words)).toEqual([
      { english: 'pretty', french: 'joli' },
      { english: 'cat', french: 'chat' },
    ]);
  });

  it('drops a word whose French card is already there', () => {
    const words = [
      { english: 'nice', french: 'gentil' },
      { english: 'kind', french: 'gentil.' },
    ];
    expect(dedupeWordsByCardText(words)).toEqual([{ english: 'nice', french: 'gentil' }]);
  });

  it('keeps everything when no card text repeats, in the same order', () => {
    const words = [
      { english: 'dog', french: 'chien' },
      { english: 'cat', french: 'chat' },
    ];
    expect(dedupeWordsByCardText(words)).toEqual(words);
  });
});
