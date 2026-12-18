import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, Box3, Group, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { PLAYER_ANIMATIONS, preparePlayerClip } from '../src/features/court/playerAnimations.js';
import { createDribbleRig } from '../src/features/court/dribbleRig.js';
import { advanceDribblePhase, createDribbleSample, sampleDribble } from '../src/features/court/dribbleMotion.js';

// Exercise the shipped skeleton and animation data without a DOM or GPU.
const loader = new GLTFLoader();
loader.register(() => ({ name: 'TEST_SKIP_IMAGES', loadTexture: () => Promise.resolve(new Texture()) }));
async function loadAsset(url) {
  const bytes = await readFile(new URL(`../public${url}`, import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}
const avatar = await loadAsset('/models/player.glb');
const animationFiles = await Promise.all(PLAYER_ANIMATIONS.map(([, url]) => loadAsset(url)));

for (const [index, [name]] of PLAYER_ANIMATIONS.entries()) {
  test(`${name}: binds to the shipped avatar, keeps Y bounce, removes X/Z drift without mutating the source`, () => {
    const model = clone(avatar.scene);
    const asset = animationFiles[index];
    const source = asset.animations[0];
    const snapshot = source.tracks.map((track) => Array.from(track.values));
    const clip = preparePlayerClip(source, name, model, asset.scene);
    assert.equal(clip.name, name);
    assert.ok(clip.duration > 0);
    assert.ok(clip.tracks.length >= 50);
    const hips = model.getObjectByName('Hips');
    const rest = hips.position.clone();
    const track = clip.tracks.find((track) => track.name === 'Hips.position');
    const original = source.tracks.find((track) => track.name === 'Hips.position');
    assert.ok(track);
    const yValues = [];
    for (let i = 0; i < track.values.length; i += 3) {
      assert.ok(Math.abs(track.values[i] - rest.x) < 1e-6);
      assert.ok(Math.abs(track.values[i + 2] - rest.z) < 1e-6);
      // Only a constant rest-height correction may affect vertical motion.
      assert.ok(Math.abs((track.values[i + 1] - track.values[1]) - (original.values[i + 1] - original.values[1])) < 1e-6);
      yValues.push(track.values[i + 1]);
    }
    const originalY = Array.from(original.values).filter((_, i) => i % 3 === 1);
    const originalRange = Math.max(...originalY) - Math.min(...originalY);
    assert.ok(Math.abs(Math.max(...yValues) - Math.min(...yValues) - originalRange) < 1e-6);
    for (const track of clip.tracks) {
      assert.ok(model.getObjectByName(track.name.slice(0, track.name.lastIndexOf('.'))));
      assert.ok(!track.name.endsWith('.position') || track.name === 'Hips.position');
    }
    const mixer = new AnimationMixer(model);
    mixer.clipAction(clip).play();
    const arm = model.getObjectByName('LeftForeArm');
    const boneLength = arm.position.length();
    for (let frame = 0; frame < 120; frame++) {
      mixer.update(clip.duration / 60);
      model.updateMatrixWorld(true);
      assert.ok(Math.abs(hips.position.x - rest.x) < 1e-6);
      assert.ok(Math.abs(hips.position.z - rest.z) < 1e-6);
      assert.equal(arm.position.length(), boneLength);
      assert.ok(arm.getWorldPosition(new Vector3()).toArray().every(Number.isFinite));
    }
    mixer.stopAllAction(); mixer.uncacheRoot(model);
    source.tracks.forEach((track, i) => assert.deepEqual(Array.from(track.values), snapshot[i]));
  });
}

test('all five states crossfade on an independent skeleton', () => {
  const model = clone(avatar.scene);
  const clips = PLAYER_ANIMATIONS.map(([name], i) => preparePlayerClip(animationFiles[i].animations[0], name, model, animationFiles[i].scene));
  const sourceHips = avatar.scene.getObjectByName('Hips');
  const original = sourceHips.position.clone();
  const mixer = new AnimationMixer(model);
  let previous;
  for (const clip of clips) {
    const next = mixer.clipAction(clip).reset().play();
    if (previous) next.crossFadeFrom(previous, 0.2, false);
    for (let frame = 0; frame < 30; frame++) mixer.update(1 / 60);
    assert.equal(next.getEffectiveWeight(), 1);
    assert.deepEqual(sourceHips.position, original);
    previous = next;
  }
  mixer.stopAllAction(); mixer.uncacheRoot(model);
});

test('the playable avatar reaches the ball during a push without shifting its animated feet', () => {
  const cases = [
    { speed: 0, timeScale: 1 },
    { speed: 2.45, timeScale: 2.45 / 2.2 },
    { speed: 5.4, timeScale: 5.4 / 4.5 },
    { speed: 8.6, timeScale: 8.6 / 7.2 },
  ];
  for (const [index, { speed, timeScale }] of cases.entries()) {
    const model = clone(avatar.scene);
    const actor = new Group();
    actor.add(model);
    const bounds = new Box3().setFromObject(model);
    const scale = 1.88 / (bounds.max.y - bounds.min.y);
    model.scale.setScalar(scale);
    model.position.y = -bounds.min.y * scale;

    const name = PLAYER_ANIMATIONS[index][0];
    const source = animationFiles[index];
    const mixer = new AnimationMixer(model);
    mixer.clipAction(preparePlayerClip(source.animations[0], name, model, source.scene)).setEffectiveTimeScale(timeScale).play();
    const rig = createDribbleRig(model);
    const rightHand = model.getObjectByName('RightHand');
    const ankles = ['LeftFoot', 'RightFoot'].map((foot) => model.getObjectByName(foot));
    const sample = createDribbleSample();
    let phase = 0;
    let greatestContactGap = 0;
    let contacts = 0;
    for (let frame = 0; frame < 480; frame++) {
      rig.restore();
      mixer.update(1 / 120);
      actor.position.set(4, 0, -3);
      actor.rotation.y = frame * 0.012;
      const originalFeet = ankles.map((ankle) => ankle.getWorldPosition(new Vector3()));
      phase = advanceDribblePhase(phase, 1 / 120, speed);
      sampleDribble(sample, phase, speed, -1);
      rig.apply(actor, sample, speed, 1);
      for (const [foot, ankle] of ankles.entries()) {
        assert.ok(ankle.getWorldPosition(new Vector3()).distanceTo(originalFeet[foot]) < 0.005, `${name} keeps the animated foot position`);
      }
      if (sample.inContact) {
        contacts++;
        const actualPalm = rightHand.localToWorld(new Vector3(0.005, 0.06, 0.011));
        greatestContactGap = Math.max(greatestContactGap, actor.worldToLocal(actualPalm).distanceTo(sample.palm));
      }
    }
    assert.ok(contacts > 20);
    assert.ok(greatestContactGap < 0.025, `${name} palm separated from the ball by ${greatestContactGap}m`);
    rig.restore();
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
  }
});
