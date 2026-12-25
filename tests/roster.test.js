// Data checks for the playable legends in src/game/characters/roster.js:
// the fields the game rules and menus rely on must exist and be sane.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CHARACTER_ID,
  getCharacter,
  getHeightScale,
  getOverall,
  getSpeedFactor,
  ROSTER,
} from '../src/game/characters/roster.js';

const HEX = /^#[0-9a-f]{6}$/i;
const STAT_KEYS = ['three', 'mid', 'inside', 'dunk', 'release', 'speed', 'handles', 'ft'];
const RULE_SIGNATURES = ['logo-range', 'air-time', 'mamba-mentality', 'high-release', 'ankle-breaker'];

test('the roster has the requested legends, each listed once', () => {
  const ids = ROSTER.map((player) => player.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  for (const id of ['curry', 'jordan', 'kobe', 'kyrie']) assert.ok(ids.includes(id), `${id} is playable`);
  assert.ok(ROSTER.length >= 6, 'a real choice of players');
  assert.ok(ids.includes(DEFAULT_CHARACTER_ID));
  assert.equal(getCharacter('not-a-player').id, ROSTER[0].id, 'unknown ids fall back to the first player');
});

test('every legend has complete, sane data', () => {
  for (const player of ROSTER) {
    const label = player.id;
    for (const key of ['name', 'shortName', 'nickname', 'position', 'era', 'heightLabel', 'bio', 'celebration']) {
      assert.equal(typeof player[key], 'string', `${label}.${key}`);
      assert.ok(player[key].length > 0, `${label}.${key} is not empty`);
    }
    assert.ok(Number.isInteger(player.number) && player.number >= 0 && player.number <= 99, `${label}.number`);
    assert.ok(player.heightM >= 1.7 && player.heightM <= 2.3, `${label}.heightM in metres`);
    for (const key of STAT_KEYS) {
      const value = player.stats[key];
      assert.ok(Number.isInteger(value) && value >= 0 && value <= 100, `${label}.stats.${key} = ${value}`);
    }
    assert.ok(player.signature?.id && player.signature?.name && player.signature?.description, `${label}.signature`);
    assert.match(player.skin, HEX, `${label}.skin`);
    assert.match(player.accent, HEX, `${label}.accent`);
    assert.match(player.hair.color, HEX, `${label}.hair.color`);
    assert.match(player.facialHair.color, HEX, `${label}.facialHair.color`);
    assert.ok(Array.isArray(player.accessories), `${label}.accessories`);
    for (const [key, value] of Object.entries(player.kit)) {
      if (typeof value === 'string' && value.startsWith('#')) assert.match(value, HEX, `${label}.kit.${key}`);
    }
    assert.ok(player.kit.wordmark, `${label}.kit.wordmark`);
    for (const key of ['shoulders', 'torso', 'arms', 'legs', 'head']) {
      assert.ok(player.build[key] > 0.6 && player.build[key] < 1.6, `${label}.build.${key}`);
    }
  }
});

test('signature abilities used by the scoring rules belong to one player each', () => {
  for (const id of RULE_SIGNATURES) {
    const owners = ROSTER.filter((player) => player.signature.id === id);
    assert.equal(owners.length, 1, `${id} has exactly one owner (${owners.map((p) => p.id).join(', ')})`);
  }
  assert.equal(getCharacter('curry').signature.id, 'logo-range');
  assert.equal(getCharacter('jordan').signature.id, 'air-time');
  assert.equal(getCharacter('kobe').signature.id, 'mamba-mentality');
});

test('derived numbers: overall rating, speed and height scale', () => {
  for (const player of ROSTER) {
    const overall = getOverall(player.stats);
    assert.ok(overall >= 50 && overall <= 99, `${player.id} overall ${overall}`);
    const speed = getSpeedFactor(player);
    assert.ok(speed > 0.85 && speed < 1.15, `${player.id} speed factor ${speed}`);
  }
  assert.equal(getHeightScale(getCharacter('curry')), 1, 'Curry is the 1.88 m base avatar');
  assert.ok(getHeightScale(getCharacter('shaq')) > getHeightScale(getCharacter('iverson')));
  assert.ok(getSpeedFactor(getCharacter('iverson')) > getSpeedFactor(getCharacter('shaq')), 'The Answer is quicker than the Diesel');
});
