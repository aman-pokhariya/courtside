// The app store: venue choice and the shortcut links
// (/?legend=jordan&venue=beach&autostart=shootaround&quality=high).
// The store reads localStorage and window when it loads, so each scenario
// imports a fresh copy of the module (a different ?query) with a fake window.
// In Node there is no localStorage, so saving silently does nothing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CHARACTER_ID, ROSTER } from '../src/game/characters/roster.js';
import { DEFAULT_VENUE_ID } from '../src/game/venues/registry.js';

let copy = 0;
async function freshStore(search) {
  if (search === undefined) delete globalThis.window;
  else globalThis.window = { location: { search } };
  copy += 1;
  const module = await import(`../src/game/state/store.js?copy=${copy}`);
  delete globalThis.window;
  return module.store;
}

test('a first visit starts on the title screen at the default venue', async () => {
  const store = await freshStore(undefined);
  const state = store.get();
  assert.equal(state.screen, 'title');
  assert.equal(state.venueId, DEFAULT_VENUE_ID);
  assert.equal(state.characterId, DEFAULT_CHARACTER_ID);
});

test('pickVenue switches venue and ignores unknown venues', async () => {
  const store = await freshStore(undefined);
  store.pickVenue('beach');
  assert.equal(store.get().venueId, 'beach');
  store.pickVenue('the-moon');
  assert.equal(store.get().venueId, 'beach');
});

test('the venue survives starting and restarting games', async () => {
  const store = await freshStore(undefined);
  store.pickVenue('gully');
  store.startGame('blitz');
  assert.equal(store.get().screen, 'game');
  assert.equal(store.get().venueId, 'gully');
  const session = store.get().session;
  store.startGame('blitz');
  assert.equal(store.get().session, session + 1);
  assert.equal(store.get().venueId, 'gully');
});

test('a shortcut link jumps straight into a game with that legend, venue, mode and quality', async () => {
  const store = await freshStore('?legend=jordan&venue=gully&autostart=blitz&quality=low');
  const state = store.get();
  assert.equal(state.characterId, 'jordan');
  assert.equal(state.venueId, 'gully');
  assert.equal(state.modeId, 'blitz');
  assert.equal(state.screen, 'game');
  assert.equal(state.settings.quality, 'low');
  assert.ok(state.session >= 1, 'session bumps so the game screen mounts fresh');
});

test('unknown values in a shortcut link are ignored', async () => {
  const store = await freshStore('?legend=nobody&venue=the-moon&quality=insane');
  const state = store.get();
  assert.equal(state.characterId, DEFAULT_CHARACTER_ID);
  assert.equal(state.venueId, DEFAULT_VENUE_ID);
  assert.notEqual(state.settings.quality, 'insane');
  assert.equal(state.screen, 'title', 'no autostart = stay on the title screen');
});

test('autostart with an unknown mode falls back to Shootaround', async () => {
  const store = await freshStore('?autostart=dunk-contest');
  assert.equal(store.get().screen, 'game');
  assert.equal(store.get().modeId, 'shootaround');
});

test('a game against others: opponent, difficulty, length and the computer playing for you, from a link', async () => {
  const store = await freshStore('?legend=kyrie&rival=shaq&difficulty=hard&length=short&autostart=three-on-three&demo');
  const { characterId, rivalId, difficulty, length, modeId, demo } = store.get();
  assert.deepEqual([characterId, rivalId, difficulty, length, modeId, demo], ['kyrie', 'shaq', 'hard', 'short', 'three-on-three', true]);
  const other = await freshStore('?legend=kyrie&rival=kyrie&difficulty=impossible&length=forever');
  assert.notEqual(other.get().rivalId, 'kyrie', 'never against yourself');
  assert.deepEqual([other.get().difficulty, other.get().length], ['medium', 'official']);
});

test('rules and camera from a link, and only the ones that exist', async () => {
  const store = await freshStore('?rules=street&view=eyes&autostart=three-on-three');
  assert.deepEqual([store.get().rules, store.get().settings.view], ['street', 'eyes']);
  const other = await freshStore('?rules=football&view=drone');
  assert.deepEqual([other.get().rules, other.get().settings.view], ['nba', 'follow']);
  other.pickRules('street');
  other.pickRules('football');
  assert.equal(other.get().rules, 'street');
});

test('settings from an older version, or edited by hand, never break the game', async () => {
  const saved = {
    'courtside:settings': JSON.stringify({ quality: 'insane', volume: 7, mouseSpeed: 'fast', view: 'drone', autoHand: 'yes', sound: false }),
    'courtside:character': 'bird', // not in the game any more
    'courtside:rival': 'bird',
    'courtside:venue': 'canyon',
    'courtside:rules': 'football',
    'courtside:records': JSON.stringify({ 'three-point': { score: 36, characterId: 'bird' }, blitz: { score: 41, characterId: 'curry' } }),
  };
  globalThis.localStorage = { getItem: (key) => saved[key] ?? null, setItem(key, value) { saved[key] = value; } };
  try {
    const store = await freshStore(undefined);
    const { settings, characterId, rivalId, venueId, rules } = store.get();
    assert.deepEqual([settings.quality, settings.volume, settings.mouseSpeed, settings.view, settings.autoHand, settings.sound], [null, 1, 1, 'follow', false, false]);
    assert.deepEqual([characterId, venueId, rules], [DEFAULT_CHARACTER_ID, DEFAULT_VENUE_ID, 'nba']);
    assert.ok(ROSTER.some(({ id }) => id === rivalId) && rivalId !== characterId);
    assert.deepEqual(Object.keys(store.get().records), ['blitz'], 'nobody can beat 36 points any more');
    store.updateSettings({ mouseSpeed: 1.6, view: 'eyes', autoHand: true });
    store.pickRules('street');
    const again = await freshStore(undefined);
    assert.deepEqual([again.get().settings.mouseSpeed, again.get().settings.view, again.get().settings.autoHand, again.get().rules], [1.6, 'eyes', true, 'street']);
  } finally {
    delete globalThis.localStorage;
  }
});

test('the teams always fit the legend and the opponent you picked', async () => {
  const store = await freshStore(undefined);
  const check = () => {
    const { characterId, rivalId, teams: { mates, rivals } } = store.get();
    assert.equal(new Set([characterId, rivalId, ...mates, ...rivals]).size, 6);
  };
  check();
  for (const { id } of ROSTER) {
    store.pickCharacter(id);
    check();
    store.pickRival(ROSTER.find((other) => other.id !== id).id);
    check();
    store.mixTeams();
    check();
  }
  store.pickLength('short');
  store.pickLength('endless');
  assert.equal(store.get().length, 'short');
});
