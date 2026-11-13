import { Text } from 'react-native';
import { act, render } from '@testing-library/react-native';

import { createTypedAnswerStore, useHasTypedAnswer, useTypedAnswer } from '../features/vocabulary/useTypingGame';

// The typed text is kept out of React state so a keystroke redraws only the input and the
// Check button, not the whole typing screen.
describe('the typed answer store', () => {
  it('holds the text and tells subscribers when it changes', () => {
    const store = createTypedAnswerStore();
    const seen: string[] = [];
    const unsubscribe = store.subscribe(() => seen.push(store.get()));

    store.set('ca');
    store.set('cat');
    store.set('cat'); // unchanged: no notification
    expect(seen).toEqual(['ca', 'cat']);

    unsubscribe();
    store.set('cats');
    expect(seen).toEqual(['ca', 'cat']);
    expect(store.get()).toBe('cats');
  });

  it('re-renders the input on every keystroke, but the Check button only when the answer appears or vanishes', () => {
    const store = createTypedAnswerStore();
    let inputRenders = 0;
    let buttonRenders = 0;

    const Input = () => {
      inputRenders += 1;
      return <Text>{useTypedAnswer(store)}</Text>;
    };
    const Button = () => {
      buttonRenders += 1;
      return <Text>{useHasTypedAnswer(store) ? 'Check' : 'Type first'}</Text>;
    };

    const { getByText } = render(
      <>
        <Input />
        <Button />
      </>
    );
    expect(getByText('Type first')).toBeTruthy();

    act(() => store.set('c'));
    act(() => store.set('ca'));
    act(() => store.set('cat'));
    expect(getByText('cat')).toBeTruthy();
    expect(getByText('Check')).toBeTruthy();
    expect(inputRenders).toBe(4);
    expect(buttonRenders).toBe(2);

    act(() => store.set(''));
    expect(getByText('Type first')).toBeTruthy();
    expect(buttonRenders).toBe(3);
  });
});
