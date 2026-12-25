import { useSyncExternalStore } from 'react';
import { DEFAULT_CHARACTER_ID, ROSTER } from '../characters/roster.js';
import { mixTeams } from '../match/teams.js';
import { MODES, RULESETS } from '../modes/modes.js';
import { VIEWS } from '../play/views.js';
import { DEFAULT_VENUE_ID, VENUES } from '../venues/registry.js';

// The app-wide game state: which screen is showing, who you picked, which
// mode, and your settings. A tiny store made with React's
// useSyncExternalStore, so there's no extra library to learn.

const SETTINGS_KEY = 'courtside:settings';
const RECORDS_KEY = 'courtside:records';
const VENUE_KEY = 'courtside:venue';
const RIVAL_KEY = 'courtside:rival';
const DIFFICULTY_KEY = 'courtside:difficulty';
const LENGTH_KEY = 'courtside:length';
const RULES_KEY = 'courtside:rules';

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

// Looking at the graphics chip takes the browser up to 0.4 s, so the answer is
// kept for the next visit.
const GUESS_KEY = 'courtside:graphics';
function guessQuality() {
  if (typeof document === 'undefined') return 'high';
  try {
    const known = localStorage.getItem(GUESS_KEY);
    if (QUALITY_LEVELS.includes(known)) return known;
    const level = detectQuality();
    localStorage.setItem(GUESS_KEY, level);
    return level;
  } catch {
    return detectQuality(); // private mode
  }
}

const QUALITY_LEVELS = ['low', 'medium', 'high', 'ultra'];
const DIFFICULTY_LEVELS = ['easy', 'medium', 'hard'];
const GAME_LENGTHS = ['short', 'official']; // 3 on 3
const isRuleset = (id) => RULESETS.some((rules) => rules.id === id);

const defaultSettings = {
  quality: null,        // 'low' | 'medium' | 'high' | 'ultra', null = not known yet (store.findQuality)
  sound: true,
  music: true,
  volume: 0.8,
  cameraShake: true,
  showControls: true,
  view: VIEWS[0].id,    // the camera
  mouseSpeed: 1,        // 0.3 .. 2.5
  autoHand: false,      // your player changes hands by themselves when somebody grabs at the ball
};
const isView = (id) => VIEWS.some((view) => view.id === id);
const within = (value, low, high, fallback) => (Number.isFinite(Number(value)) ? Math.min(high, Math.max(low, Number(value))) : fallback);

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
  if (!isView(settings.view)) settings.view = defaultSettings.view;
  settings.volume = within(settings.volume, 0, 1, defaultSettings.volume);
  settings.mouseSpeed = within(settings.mouseSpeed, 0.3, 2.5, defaultSettings.mouseSpeed);
  for (const key of ['sound', 'music', 'cameraShake', 'showControls', 'autoHand']) {
    if (typeof settings[key] !== 'boolean') settings[key] = defaultSettings[key];
  }
  return settings;
}

// Keeps only records with a real number as the score.
function loadRecords() {
  const records = load(RECORDS_KEY, {});
  for (const [modeId, record] of Object.entries(records)) {
    if (!record || typeof record !== 'object' || !Number.isFinite(record.score)) delete records[modeId];
    // Only Larry Bird could get more than 30, and he isn't in the game any more.
    else if (modeId === 'three-point' && record.score > 30) delete records[modeId];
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

function read(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // private mode
  }
}
function write(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}

// The legend you play against: the last one, or anybody else but yourself.
function rivalFor(characterId, wanted) {
  const others = ROSTER.filter(({ id }) => id !== characterId);
  return (others.find(({ id }) => id === wanted) ?? others[Math.floor(Math.random() * others.length)]).id;
}

// You, your opponent and who else is in the two teams of 3 on 3.
function lineup(characterId, wanted) {
  const rivalId = rivalFor(characterId, wanted);
  return { characterId, rivalId, teams: mixTeams(characterId, rivalId) };
}

const savedDifficulty = read(DIFFICULTY_KEY);
const savedLength = read(LENGTH_KEY);
const savedRules = read(RULES_KEY);

let state = {
  screen: 'title',      // 'title' | 'select' | 'venue' | 'modes' | 'game'
  venueId: savedVenue(),
  ...lineup(savedCharacter(), read(RIVAL_KEY)), // characterId, rivalId, teams: { mates: [id, id], rivals: [id, id] }
  modeId: 'shootaround',
  length: GAME_LENGTHS.includes(savedLength) ? savedLength : 'official',
  rules: isRuleset(savedRules) ? savedRules : 'nba', // of 3 on 3: 'nba' | 'street'
  difficulty: DIFFICULTY_LEVELS.includes(savedDifficulty) ? savedDifficulty : 'medium',
  demo: false,          // the computer also plays for you (for tests)
  settings: loadSettings(),
  records: loadRecords(), // { [modeId]: { score, characterId, date } }, against others: score = games won, plus losses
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
    if (screen === 'modes' || screen === 'game') store.findQuality();
    store.set({ screen });
  },
  // Picks a graphics level for this computer, if you haven't picked one.
  findQuality() {
    if (state.settings.quality) return;
    store.set({ settings: { ...state.settings, quality: guessQuality() } });
  },
  pickCharacter(characterId) {
    write('courtside:character', characterId);
    store.set(lineup(characterId, state.rivalId));
  },
  pickRival(id) {
    store.set(lineup(state.characterId, id));
    write(RIVAL_KEY, state.rivalId);
  },
  mixTeams() {
    store.set(lineup(state.characterId, state.rivalId));
  },
  pickLength(length) {
    if (!GAME_LENGTHS.includes(length)) return;
    write(LENGTH_KEY, length);
    store.set({ length });
  },
  pickRules(rules) {
    if (!isRuleset(rules)) return;
    write(RULES_KEY, rules);
    store.set({ rules });
  },
  pickDifficulty(difficulty) {
    if (!DIFFICULTY_LEVELS.includes(difficulty)) return;
    write(DIFFICULTY_KEY, difficulty);
    store.set({ difficulty });
  },
  pickVenue(venueId) {
    if (!VENUES.some((venue) => venue.id === venueId)) return;
    write(VENUE_KEY, venueId);
    store.set({ venueId });
  },
  startGame(modeId) {
    store.findQuality();
    store.set((current) => ({ modeId, screen: 'game', session: current.session + 1 }));
  },
  updateSettings(patch) {
    const settings = { ...state.settings, ...patch };
    write(SETTINGS_KEY, JSON.stringify(settings));
    store.set({ settings });
  },
  // Saves the score if it beats the record. Returns true for a new record.
  // lowerIsBetter: for timed races like Around the World.
  submitScore(modeId, score, characterId, lowerIsBetter = false) {
    const previous = state.records[modeId];
    if (!lowerIsBetter && score <= 0) return false;
    if (previous && (lowerIsBetter ? previous.score <= score : previous.score >= score)) return false;
    saveRecord(modeId, { score, characterId });
    return true;
  },
  // Games against others: counts how many you won and lost.
  addResult(modeId, won, characterId) {
    const { score = 0, losses = 0 } = state.records[modeId] ?? {};
    saveRecord(modeId, { score: score + (won ? 1 : 0), losses: losses + (won ? 0 : 1), characterId });
  },
};

function saveRecord(modeId, record) {
  const records = { ...state.records, [modeId]: { ...record, date: new Date().toISOString() } };
  write(RECORDS_KEY, JSON.stringify(records));
  store.set({ records });
}

export function useGameStore(selector = (s) => s) {
  return useSyncExternalStore(store.subscribe, () => selector(state), () => selector(state));
}

// Shortcut links for testing and sharing, e.g.
//   /?legend=jordan&venue=beach&autostart=shootaround&quality=high
//   /?legend=curry&rival=jordan&difficulty=hard&autostart=horse&demo
//   /?legend=kyrie&rival=shaq&autostart=three-on-three&rules=street&length=short
//   /?view=eyes&autostart=one-on-one
// jump straight into a game. Unknown values are ignored. With `demo` the
// computer plays for you too.
function applyUrlShortcuts() {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  const legend = params.get('legend');
  const venue = params.get('venue');
  const quality = params.get('quality');
  const autostart = params.get('autostart');
  const difficulty = params.get('difficulty');
  const length = params.get('length');
  const rules = params.get('rules');
  const view = params.get('view');
  state = { ...state, ...lineup(ROSTER.some((c) => c.id === legend) ? legend : state.characterId, params.get('rival') ?? state.rivalId) };
  if (DIFFICULTY_LEVELS.includes(difficulty)) state = { ...state, difficulty };
  if (GAME_LENGTHS.includes(length)) state = { ...state, length };
  if (isRuleset(rules)) state = { ...state, rules };
  if (params.has('demo')) state = { ...state, demo: true };
  if (venue && VENUES.some((v) => v.id === venue)) state = { ...state, venueId: venue };
  if (quality && QUALITY_LEVELS.includes(quality)) state = { ...state, settings: { ...state.settings, quality } };
  if (isView(view)) state = { ...state, settings: { ...state.settings, view } };
  if (autostart) {
    const modeId = MODES.some((mode) => mode.id === autostart) ? autostart : 'shootaround';
    state = { ...state, modeId, screen: 'game', session: state.session + 1 };
    store.findQuality();
  }
}
applyUrlShortcuts();
