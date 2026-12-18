import { useEffect, useState } from 'react';
import { useFx } from '../features/fx/fxStore.js';

// Types each word letter by letter, waits, deletes it, and moves to the next word.
// In calm mode (Part 21, which includes "reduce motion") it just shows the first word.
export function useTypewriter(words, { typeMs = 75, deleteMs = 40, holdMs = 1600 } = {}) {
  const { calm } = useFx();
  const [text, setText] = useState('');
  const [wordIndex, setWordIndex] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const wordsKey = words.join('|'); // a stable value to compare between renders

  useEffect(() => {
    if (words.length === 0 || calm) return undefined;
    const word = words[wordIndex % words.length];

    let delay = deleting ? deleteMs : typeMs;
    let next = () => setText(deleting ? word.slice(0, text.length - 1) : word.slice(0, text.length + 1));

    if (!deleting && text === word) {
      delay = holdMs;
      next = () => setDeleting(true);
    } else if (deleting && text === '') {
      delay = 300;
      next = () => {
        setDeleting(false);
        setWordIndex((index) => index + 1);
      };
    }

    const timer = setTimeout(next, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, deleting, wordIndex, wordsKey, typeMs, deleteMs, holdMs, calm]);

  return calm ? (words[0] ?? '') : text;
}
