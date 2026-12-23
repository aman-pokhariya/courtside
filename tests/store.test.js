// The app store: venue choice and the shortcut links
// (/?legend=jordan&venue=beach&autostart=shootaround&quality=high).
// The store reads localStorage and window when it loads, so each scenario
// imports a fresh copy of the module (a different ?query) with a fake window.
// In Node there is no localStorage, so saving silently does nothing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_CHARACTER_ID } from '../src/game/characters/roster.js';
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
