// Checks every legend in the roster (the data is complete and valid) and the
// celebrations. Their 3D bodies are tested in humans.test.js and body.test.js.
// Runs in Node (no browser): `npm test`.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { CELEBRATION_IDS, createCelebrationRig } from '../src/game/characters/celebrationRig.js';
import { loadHumanFiles } from '../src/game/characters/dev/loadForNode.mjs';
import { getCharacter, getHeightScale, getOverall, getSpeedFactor, ROSTER } from '../src/game/characters/roster.js';

const HEX = /^#[0-9a-f]{6}$/i;
const STAT_KEYS = ['three', 'mid', 'inside', 'dunk', 'release', 'speed', 'handles'];
const BUILD_KEYS = ['shoulders', 'torso', 'arms', 'legs', 'head'];

const loader = new GLTFLoader();
loader.register(() => ({ name: 'TEST_SKIP_IMAGES', loadTexture: () => Promise.resolve(new Texture()) }));
async function loadPlayer() {
  const bytes = await readFile(new URL('../public/models/player.glb', import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

test('roster: every legend has a unique id, name, number and valid stats', () => {
  assert.ok(ROSTER.length >= 8, 'at least 8 legends');
  const ids = new Set();
  for (const player of ROSTER) {
    assert.ok(!ids.has(player.id), `duplicate id ${player.id}`);
    ids.add(player.id);
    assert.equal(typeof player.name, 'string');
    assert.equal(typeof player.shortName, 'string');
    assert.ok(Number.isInteger(player.number) && player.number >= 0 && player.number <= 99, `${player.id} number`);
    assert.ok(player.heightM > 1.7 && player.heightM < 2.3, `${player.id} height`);
    for (const key of STAT_KEYS) {
      const value = player.stats[key];
      assert.ok(Number.isFinite(value) && value >= 0 && value <= 100, `${player.id}.stats.${key} = ${value}`);
    }
    for (const key of BUILD_KEYS) {
      const value = player.build[key];
      assert.ok(value > 0.6 && value < 1.6, `${player.id}.build.${key} = ${value}`);
    }
    const overall = getOverall(player.stats);
    assert.ok(overall >= 40 && overall <= 100, `${player.id} overall ${overall}`);
    assert.ok(getSpeedFactor(player) > 0.8 && getSpeedFactor(player) < 1.2);
    assert.ok(Math.abs(getHeightScale(player) - player.heightM / 1.88) < 1e-9);
  }
  assert.equal(getCharacter('nobody').id, ROSTER[0].id, 'unknown ids fall back to the first legend');
});

test('roster: colours are hex and every look matches the painted face', async () => {
  const known = /^(headband|(arm-sleeve|wristband|knee-sleeve)-(left|right))$/;
  for (const player of ROSTER) {
    assert.match(player.skin, HEX, `${player.id}.skin`);
    assert.match(player.accent, HEX, `${player.id}.accent`);
    assert.match(player.hair.color, HEX, `${player.id}.hair.color`);
    for (const [key, value] of Object.entries(player.kit)) {
      if (typeof value === 'string' && value.startsWith('#')) assert.match(value, HEX, `${player.id}.kit.${key}`);
    }
    for (const item of player.accessories) assert.match(item, known, `${player.id} accessory ${item}`);
    assert.ok(CELEBRATION_IDS.includes(player.celebration), `${player.id} celebration ${player.celebration}`);
    const { look } = (await loadHumanFiles(player.id)).shape.meta;
    assert.equal(look.hair.style === 'bald', player.hair.style === 'bald', `${player.id}: bald in both places or in none`);
    assert.equal(Boolean(look.headband), player.accessories.includes('headband'), `${player.id}: headband in both places or in none`);
  }
});

test('celebration rig: every celebration moves the hands and fades out cleanly', async () => {
  const gltf = await loadPlayer();
  const scene = clone(gltf.scene);
  scene.updateMatrixWorld(true);
  const rig = createCelebrationRig(scene);
  assert.ok(rig, 'rig created');
  const hand = scene.getObjectByName('RightHand');
  const before = hand.getWorldPosition(new Vector3());
  for (const id of CELEBRATION_IDS) {
    rig.apply(scene, { celebration: { id, time: 0.9, active: true } });
    scene.updateMatrixWorld(true);
    const during = hand.getWorldPosition(new Vector3());
    const leftDuring = scene.getObjectByName('LeftHand').getWorldPosition(new Vector3());
    rig.restore();
    scene.updateMatrixWorld(true);
    const after = hand.getWorldPosition(new Vector3());
    assert.ok(after.distanceTo(before) < 1e-6, `${id}: restore() returns to the rest pose`);
    const leftRest = scene.getObjectByName('LeftHand').getWorldPosition(new Vector3());
    assert.ok(during.distanceTo(before) > 0.05 || leftDuring.distanceTo(leftRest) > 0.05, `${id}: a hand moves`);
  }
  // Inactive celebration: nothing changes.
  rig.apply(scene, { celebration: { id: 'shrug', time: 0.5, active: false } });
  scene.updateMatrixWorld(true);
  assert.ok(hand.getWorldPosition(new Vector3()).distanceTo(before) < 1e-6);
});

test('celebration rig works on a uniformly scaled actor (tall legends)', async () => {
  const gltf = await loadPlayer();
  const scene = clone(gltf.scene);
  scene.scale.setScalar(2.16 / 1.88);
  scene.updateMatrixWorld(true);
  const rig = createCelebrationRig(scene);
  rig.apply(scene, { celebration: { id: 'finger-up', time: 0.9, active: true } });
  scene.updateMatrixWorld(true);
  const hand = scene.getObjectByName('RightHand').getWorldPosition(new Vector3());
  // Finger-up raises the hand above the head: target y 2.16 local -> about 2.4 m for Shaq.
  assert.ok(hand.y > 1.95 * (2.16 / 1.88), `hand raised to ${hand.y.toFixed(2)} m`);
  rig.restore();
});
