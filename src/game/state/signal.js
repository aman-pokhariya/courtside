// One value outside React that components can follow. The 3D court uses it, so
// a new score re-renders the jumbotron and nothing else.
import { useSyncExternalStore } from 'react';

export function createSignal(value) {
  let current = value;
  const listeners = new Set();
  return {
    get: () => current,
    set(next) {
      if (Object.is(next, current)) return;
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const useSignal = (signal) => useSyncExternalStore(signal.subscribe, signal.get);
