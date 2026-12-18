import { useEffect, useState } from 'react';
import { onScrollFrame } from '../lib/scrollFrame.js';

// Returns the id of the section you're reading: the last one (in page order)
// whose top has passed 45% of the way down the screen. The navbar and the
// section dots use it to highlight where you are. It measures along with the
// other scroll effects (lib/scrollFrame.js), only while the page scrolls.
export function useActiveSection(ids) {
  const [active, setActive] = useState('');
  const idsKey = ids.join(',');

  useEffect(() => {
    if (!idsKey) return undefined;
    const list = idsKey.split(',');
    return onScrollFrame(() => {
      const line = window.innerHeight * 0.45;
      let current = '';
      for (const id of list) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= line) current = id;
      }
      return current;
    }, setActive);
  }, [idsKey]);

  return idsKey ? active : '';
}
