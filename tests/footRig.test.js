// The shoes stay out of the floor in every move (src/game/court/footRig.js).
// Plays the real game with real bodies, in Node.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, Vector3 } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadHumanFiles, loadModel } from '../src/game/characters/dev/loadForNode.mjs';
import { getCharacter } from '../src/game/characters/roster.js';
import { LegendBody, LOCOMOTION_CLIPS } from '../src/game/court/legendBody.js';
import { Court } from '../src/game/play/Court.js';
import { Player } from '../src/game/play/Player.js';
import { finish } from '../src/game/steps.js';

const STEP = 1 / 60;
const RIM = { x: 0, z: -18.8 };

async function makeBody(id) {
  const [avatar, ...clipFiles] = await Promise.all(['player.glb', ...LOCOMOTION_CLIPS.map(([, url]) => url.split('/').at(-1))].map(loadModel));
  const body = finish(LegendBody.steps({ scene: clone(avatar.scene), character: getCharacter(id), assets: await loadHumanFiles(id), clipFiles, simple: true }));
  body.scene.scale.setScalar(body.scale);
  body.scene.position.y = body.offsetY;
  const actor = new Group();
  actor.add(body.scene);
  return { body, actor };
}

// Height of the lowest point of the shoes, checked on all their points.
const point = new Vector3();
function lowestOfShoes({ body, actor }) {
  const mesh = body.dressing.shoes;
  const { position } = mesh.geometry.attributes;
  actor.updateMatrixWorld(true);
  let lowest = Infinity;
  for (let i = 0; i < position.count; i += 1) {
    mesh.applyBoneTransform(i, point.fromBufferAttribute(position, i));
    lowest = Math.min(lowest, point.applyMatrix4(mesh.matrixWorld).y);
  }
  return lowest;
}

// Where they start, what they do and for how long (seconds).
const SCENES = {
  'jump shot': { at: [0, -12.5], press: (court, me) => court.pressShoot(me), seconds: 1.7 },
  'step back': { at: [0, -12.5], press: (court, me) => court.stepBack(me), seconds: 0.9 },
  floater: { at: [1, -11], run: true, when: 3.9, press: (court, me) => court.pressShoot(me), seconds: 1.3 },
  'finger roll': { at: [1.6, -12], run: true, when: 2.6, press: (court, me) => court.pressShoot(me), seconds: 1.3 },
  defence: { at: [0, -12], foe: [0, -10.8], press: () => {}, seconds: 0.6 },
  slide: { at: [0, -12], foe: [0, -10.8], slide: 1, press: () => {}, seconds: 1 },
  block: { at: [0, -12], foe: [0, -11], press: (court, me) => court.jump(me), seconds: 1.2 },
  steal: { at: [0, -12], foe: [0, -10.9], press: (court, me) => court.reach(me), seconds: 0.8 },
};

// Plays one and returns the height of the shoes in every picture.
function play(model, id, { at, foe, run, when, slide, press, seconds }) {
  const court = new Court();
  const me = new Player(getCharacter(id));
  court.setPlayers([me]);
  court.quiet = true;
  me.place(...at, RIM);
  let rival = null;
  if (foe) {
    rival = new Player(getCharacter('kobe'), { team: 1 });
    court.setPlayers([me, rival]);
    court.rules = { ...court.rules, live: true };
    rival.place(...foe, RIM);
    me.place(...at, rival.position);
    me.guarding = rival.position;
    court.ball.setState('held', rival);
  }
  const heights = [];
  let clock = null;
  for (let f = 0; f < 400 && (clock ?? 0) < seconds; f += 1) {
    const away = Math.hypot(RIM.x - me.position.x, RIM.z - me.position.z);
    const running = run && clock === null;
    me.wish.x = running ? (RIM.x - me.position.x) / away : clock !== null && slide ? slide : 0;
    me.wish.z = running ? (RIM.z - me.position.z) / away : 0;
    me.wish.gear = 'run';
    if (rival && slide) rival.place(me.position.x + 0.1, me.position.z + 1.2, RIM);
    if (clock !== null) clock += STEP;
    else if (f > 30 && away <= (when ?? 99)) {
      clock = 0;
      press(court, me);
    }
    if (me.isCharging && me.charge.value >= 0.74) court.releaseShoot(me);
    court.update(STEP);
    model.actor.position.set(me.position.x, me.lift, me.position.z);
    model.actor.rotation.set(0, me.yaw, me.lean, 'YXZ');
    model.actor.scale.setScalar(me.heightScale);
    model.body.update(STEP, me.motion, model.actor);
    if (clock !== null) heights.push({ shoes: lowestOfShoes(model), down: me.lift < 0.005 });
  }
  assert.ok(clock >= seconds, 'the scene plays to its end');
  return heights;
}

test('the shoes never go through the floor, whatever a player does', async () => {
  for (const id of ['curry', 'shaq']) {
    const model = await makeBody(id);
    for (const [name, scene] of Object.entries(SCENES)) {
      const heights = play(model, id, scene);
      const deepest = Math.min(...heights.map(({ shoes }) => shoes));
      assert.ok(deepest > -0.015, `${id}, ${name}: ${(deepest * -100).toFixed(1)} cm deep in the floor`);
      if (name === 'defence') for (const { shoes } of heights) assert.ok(shoes < 0.005, `${id}: floats ${(shoes * 100).toFixed(1)} cm above the floor`);
    }
    model.body.dispose();
  }
});

test('a straight leg gives way by bending the knee forward, and gets its pose back', async () => {
  const model = await makeBody('jordan');
  const { body, actor } = model;
  const bone = (name) => body.scene.getObjectByName(name);
  const names = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
  const before = names.map((name) => bone(name).quaternion.clone());
  actor.position.y = -0.12; // 12 cm too low
  body.feet.apply(actor);
  const heights = lowestOfShoes(model);
  assert.ok(heights > -0.01 && heights < 0.001, `${(heights * 100).toFixed(1)} cm`);
  const at = (name) => bone(name).getWorldPosition(new Vector3());
  for (const side of ['Left', 'Right']) {
    const middle = at(`${side}UpLeg`).add(at(`${side}Foot`)).multiplyScalar(0.5);
    assert.ok(at(`${side}Leg`).z - middle.z > 0.1, `the ${side.toLowerCase()} knee points forward`);
  }
  body.feet.restore();
  names.forEach((name, i) => assert.deepEqual(bone(name).quaternion.toArray(), before[i].toArray(), name));
  body.dispose();
});
