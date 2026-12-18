import { useSyncExternalStore } from 'react';
import { getTheme, subscribeTheme } from '../lib/theme.js';

// Returns "day" or "night" and re-renders the component when it changes.
// useSyncExternalStore is React's way to read a value that lives outside React.
export function useTheme() {
  return useSyncExternalStore(subscribeTheme, getTheme, () => 'night');
}
