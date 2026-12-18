import { useEffect } from 'react';

// Sets the text shown on the browser tab.
export function usePageTitle(title) {
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
}
