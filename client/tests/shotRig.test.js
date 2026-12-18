import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { AnimationMixer, Box3, Group, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { preparePlayerClip } from '../src/features/court/playerAnimations.js';
import { createShotRig } from '../src/features/court/shotRig.js';
import { createShotPose, getShotOrigin, sampleShotGather, sampleShotRelease, SHOT_GATHER_SECONDS, SHOT_LAND_SECONDS, SHOT_POSE_END, SHOT_RELEASE_SECONDS } from '../src/features/court/shotMotion.js';
import { PLAY_BALL_RADIUS } from '../src/features/court/dribbleMotion.js';

const loader = new GLTFLoader();
loader.register(() => ({ name: 'TEST_SKIP_IMAGES', loadTexture: () => Promise.resolve(new Texture()) }));
async function loadAsset(name) {
  const bytes = await readFile(new URL(`../public/models/${name}`, import.meta.url));
  return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

test('shot pose holds the ball with two hands, plants the feet and releases from the shooting hand', async () => {
  const [avatar, idle] = await Promise.all([loadAsset('player.glb'), loadAsset('anim-idle.glb')]);
  const actor = new Group();
  const model = clone(avatar.scene);
  actor.add(model);
  const bounds = new Box3().setFromObject(model);
  const scale = 1.88 / (bounds.max.y - bounds.min.y);
  const rig = createShotRig(model);
  model.scale.setScalar(scale);
  model.position.y = -bounds.min.y * scale;
  actor.position.set(7, 0, -5);
  actor.rotation.y = -1.48;
  const mixer = new AnimationMixer(model);
  mixer.clipAction(preparePlayerClip(idle.animations[0], 'idle', model, idle.scene)).play();

  const pose = createShotPose();
  const catchBall = new Vector3(-0.37, 0.92, 0.34);
  const rightPalm = new Vector3(0.005, 0.06, 0.011);
  const leftPalm = new Vector3(-0.005, 0.06, 0.011);
  const rightHand = model.getObjectByName('RightHand');
  const leftHand = model.getObjectByName('LeftHand');
  const hips = model.getObjectByName('Hips');
  const feet = ['RightFoot', 'LeftFoot'].map((name) => model.getObjectByName(name));
  const position = new Vector3();
  let plantedFeet;

  function applyPose() {
    rig.restore();
    mixer.update(1 / 120);
    actor.position.y = pose.lift;
    rig.apply(actor, pose);
  }

  function assertHand(hand, offset, target) {
    const palm = actor.worldToLocal(hand.localToWorld(position.copy(offset)));
    assert.ok(palm.distanceTo(target) < 0.018, `${hand.name} should reach the contact point`);
  }

  for (let t = 0; t <= SHOT_GATHER_SECONDS; t += 1 / 120) {
    sampleShotGather(pose, t, catchBall);
    applyPose();
    if (t < SHOT_GATHER_SECONDS * 0.75) continue;
    assertHand(rightHand, rightPalm, pose.rightPalm);
    assertHand(leftHand, leftPalm, pose.leftPalm);
    const placement = feet.map((foot) => actor.worldToLocal(foot.getWorldPosition(new Vector3())));
    plantedFeet ??= placement;
    placement.forEach((foot, index) => assert.ok(foot.distanceTo(plantedFeet[index]) < 0.008));
  }
  assert.ok(plantedFeet[0].z - plantedFeet[1].z > 0.10, 'shooting-side foot leads the stance');
  const loadedHipHeight = actor.worldToLocal(hips.getWorldPosition(position)).y;

  for (let t = 0; t < SHOT_POSE_END; t += 1 / 120) {
    sampleShotRelease(pose, t);
    applyPose();
    if (t <= SHOT_RELEASE_SECONDS) assertHand(rightHand, rightPalm, pose.rightPalm);
  }
  sampleShotRelease(pose, SHOT_RELEASE_SECONDS);
  applyPose();
  assertHand(rightHand, rightPalm, pose.rightPalm);
  const extendedHipHeight = actor.worldToLocal(hips.getWorldPosition(position)).y;
  assert.ok(extendedHipHeight - loadedHipHeight > 0.09, 'the legs extend from the loaded stance as the ball rises');
  const actualContact = actor.worldToLocal(rightHand.localToWorld(position.copy(rightPalm)));
  assert.ok(Math.abs(actualContact.distanceTo(pose.ball) - PLAY_BALL_RADIUS) < 0.018);
  assert.ok(pose.leftPalm.distanceTo(pose.ball) > PLAY_BALL_RADIUS, 'guide hand peels away before release');
  const headY = actor.worldToLocal(model.getObjectByName('Head').getWorldPosition(new Vector3())).y;
  assert.ok(actualContact.y - headY > 0.24, 'shooting hand extends above the head');
  const elbow = model.getObjectByName('RightForeArm').getWorldPosition(new Vector3());
  const upperArm = model.getObjectByName('RightArm').getWorldPosition(new Vector3()).sub(elbow).normalize();
  const forearm = rightHand.getWorldPosition(new Vector3()).sub(elbow).normalize();
  assert.ok(upperArm.dot(forearm) < -0.65, 'the shooting elbow extends into release');

  const courtPosition = new Vector3(actor.position.x, 0, actor.position.z);
  const releaseOrigin = getShotOrigin(new Vector3(), pose, courtPosition, actor.rotation.y);
  assert.ok(releaseOrigin.distanceTo(actor.localToWorld(pose.ball.clone())) < 1e-9, 'flight starts at the held ball position');

  rig.restore();
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
});

test('the gather blends into the throw, which releases airborne and absorbs the landing', () => {
  const held = sampleShotGather(createShotPose(), SHOT_GATHER_SECONDS, new Vector3(-0.36, 0.97, 0.25));
  const pose = sampleShotRelease(createShotPose(), 0);
  for (const key of ['ball', 'rightPalm', 'leftPalm']) assert.ok(pose[key].distanceTo(held[key]) < 1e-9);
  assert.equal(pose.lift, 0);
  assert.ok(held.load > 0.6);

  sampleShotRelease(pose, SHOT_RELEASE_SECONDS);
  assert.ok(pose.lift > 0.2);
  assert.ok(pose.extension > 0.9);
  sampleShotRelease(pose, SHOT_LAND_SECONDS + 0.07);
  assert.equal(pose.lift, 0);
  assert.ok(pose.landing > 0.9);
  sampleShotRelease(pose, SHOT_POSE_END);
  assert.equal(pose.strength, 0);
});
