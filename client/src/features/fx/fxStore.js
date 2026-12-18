// The visitor's effect settings (Part 21): animations "crazy" or "calm",
// smooth scrolling, the custom cursor, sound effects and ambient sound.
//
// Like the theme (Part 11), they're saved in this browser only. If the
// visitor's computer asks for reduced motion, the site is always calm,
// whatever is saved here.
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'portfolio:fx';
const DEFAULTS = { motion: 'crazy', smooth: true, cursor: true, sound: false, ambient: false };
const reducedMotionQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;

function load() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

let saved = load();
let state = null;
const listeners = new Set();

function update() {
  const systemReduced = Boolean(reducedMotionQuery?.matches);
  const calm = systemReduced || saved.motion === 'calm';
  state = { ...saved, systemReduced, calm, crazy: !calm };
  // CSS reads this: html[data-motion="calm"] switches the extra animations off.
  document.documentElement.dataset.motion = calm ? 'calm' : 'crazy';
  listeners.forEach((listener) => listener());
}

update();
reducedMotionQuery?.addEventListener?.('change', update);

export const fx = {
  get: () => state,
  set(patch) {
    saved = { ...saved, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // Storage blocked: the setting works until the page is closed.
    }
    update();
  },
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

// const { crazy, sound } = useFx()
export function useFx() {
  return useSyncExternalStore(fx.subscribe, fx.get, fx.get);
}

// True when animations should stay calm, for code outside React.
export const isCalm = () => state.calm;

// A fine pointer is a mouse or trackpad. Phones and tablets have coarse pointers,
// so effects that follow the pointer are skipped there.
export const hasFinePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;
