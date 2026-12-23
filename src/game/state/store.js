import { useSyncExternalStore } from 'react';
import { DEFAULT_CHARACTER_ID, ROSTER } from '../characters/roster.js';
import { DEFAULT_VENUE_ID, VENUES } from '../venues/registry.js';

// The app-wide game state: which screen is showing, who you picked, which
// mode, and your settings. A tiny store made with React's
// useSyncExternalStore, so there's no extra library to learn.

const SETTINGS_KEY = 'courtside:settings';
const RECORDS_KEY = 'courtside:records';
const VENUE_KEY = 'courtside:venue';

function load(key, fallback) {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') };
  } catch {
    return { ...fallback };
  }
}

// First visit: guess a quality level from the graphics chip. Laptop chips
// that share memory with the CPU (Intel UHD/Iris, AMD Radeon "Graphics")
// start on Medium; dedicated cards start on High. Players can change it.
function detectQuality() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'low';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
    if (mobile || /SwiftShader|llvmpipe|Software/i.test(renderer)) return 'low';
    const integrated = /Intel|UHD|Iris|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d|Mali|Adreno|Apple GPU/i.test(renderer);
    if (integrated || (navigator.deviceMemory && navigator.deviceMemory <= 4)) return 'medium';
    return 'high';
  } catch {
    return 'medium';
  }
}

const defaultSettings = {
  quality: typeof document === 'undefined' ? 'high' : detectQuality(), // 'low' | 'medium' | 'high' | 'ultra'
  sound: true,
  music: true,
  volume: 0.8,
  cameraShake: true,
  showControls: true,
};

const QUALITY_LEVELS = ['low', 'medium', 'high', 'ultra'];

function savedCharacter() {
  try {
    const id = localStorage.getItem('courtside:character');
    return ROSTER.some((c) => c.id === id) ? id : DEFAULT_CHARACTER_ID;
  } catch {
    return DEFAULT_CHARACTER_ID;
  }
}

// Saved settings from an older version (or edited by hand) can hold values
// the game no longer understands: fall back to the defaults for those.
function loadSettings() {
  const settings = load(SETTINGS_KEY, defaultSettings);
  if (!QUALITY_LEVELS.includes(settings.quality)) settings.quality = defaultSettings.quality;
  const volume = Number(settings.volume);
  settings.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : defaultSettings.volume;
  for (const key of ['sound', 'music', 'cameraShake', 'showControls']) {
    if (typeof settings[key] !== 'boolean') settings[key] = defaultSettings[key];
  }
  return settings;
}

// Keeps only records with a real number as the score.
function loadRecords() {
  const records = load(RECORDS_KEY, {});
  for (const [modeId, record] of Object.entries(records)) {
    if (!record || typeof record !== 'object' || !Number.isFinite(record.score)) delete records[modeId];
  }
  return records;
}

function savedVenue() {
  try {
    const id = localStorage.getItem(VENUE_KEY);
    return VENUES.some((venue) => venue.id === id) ? id : DEFAULT_VENUE_ID;
  } catch {
    return DEFAULT_VENUE_ID;
  }
}

let state = {
  screen: 'title',      // 'title' | 'select' | 'venue' | 'modes' | 'game'
  venueId: savedVenue(),
  characterId: savedCharacter(),
  modeId: 'shootaround',
  settings: loadSettings(),
  records: loadRecords(), // { [modeId]: { score, characterId, date } }
  session: 0,           // bumps on every new game so the game screen remounts fresh
};

const subscribers = new Set();
const emit = () => subscribers.forEach((fn) => fn());

export const store = {
  get: () => state,
  subscribe(fn) {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
  },
  set(patch) {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    emit();
  },
  setScreen(screen) {
    store.set({ screen });
  },
  pickCharacter(characterId) {
    try { localStorage.setItem('courtside:character', characterId); } catch { /* private mode */ }
    store.set({ characterId });
  },
  pickVenue(venueId) {
    if (!VENUES.some((venue) => venue.id === venueId)) return;
    try { localStorage.setItem(VENUE_KEY, venueId); } catch { /* private mode */ }
    store.set({ venueId });
  },
  startGame(modeId) {
    store.set((current) => ({ modeId, screen: 'game', session: current.session + 1 }));
  },
  updateSettings(patch) {
    const settings = { ...state.settings, ...patch };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
    store.set({ settings });
  },
  // Saves the score if it beats the record. Returns true for a new record.
  // lowerIsBetter: for timed races like Around the World.
  submitScore(modeId, score, characterId, lowerIsBetter = false) {
    const previous = state.records[modeId];
    if (!lowerIsBetter && score <= 0) return false;
    if (previous && (lowerIsBetter ? previous.score <= score : previous.score >= score)) return false;
    const records = { ...state.records, [modeId]: { score, characterId, date: new Date().toISOString() } };
    try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch { /* private mode */ }
    store.set({ records });
    return true;
  },
};

export function useGameStore(selector = (s) => s) {
  return useSyncExternalStore(store.subscribe, () => selector(state), () => selector(state));
}

// Shortcut links for testing and sharing, e.g.
//   /?legend=jordan&venue=beach&autostart=shootaround&quality=high
// jump straight into a game. Unknown values are ignored.
function applyUrlShortcuts() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const legend = params.get('legend');
  const venue = params.get('venue');
  const quality = params.get('quality');
  const autostart = params.get('autostart');
  if (legend && ROSTER.some((c) => c.id === legend)) state = { ...state, characterId: legend };
  if (venue && VENUES.some((v) => v.id === venue)) state = { ...state, venueId: venue };
  if (quality && QUALITY_LEVELS.includes(quality)) state = { ...state, settings: { ...state.settings, quality } };
  if (autostart) {
    const modeId = ['shootaround', 'blitz', 'three-point', 'around-world'].includes(autostart) ? autostart : 'shootaround';
    state = { ...state, modeId, screen: 'game', session: state.session + 1 };
  }
}
applyUrlShortcuts();
