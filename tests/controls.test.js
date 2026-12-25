// Mouse, keys and camera (src/game/play/Controls.js, FollowCamera.js), played
// without a browser: what the two mouse buttons do and how the view turns.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { getCharacter } from '../src/game/characters/roster.js';
import { HOOPS, PLAYER_START } from '../src/game/court/courtConfig.js';
import { Controls } from '../src/game/play/Controls.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { aimAt } from '../src/game/play/defence.js';
import { FollowCamera } from '../src/game/play/FollowCamera.js';
import { Player } from '../src/game/play/Player.js';
import { hoopInView, nearestHoop, rimPoint } from '../src/game/play/space.js';
import { VIEWS } from '../src/game/play/views.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);
const [LEFT, RIGHT] = [0, 2];

function newGame({ rules = {} } = {}) {
  const court = new Court();
  const [me, other] = [new Player(getCharacter('curry')), new Player(getCharacter('kobe'), { team: 1 })];
  court.rules = { ...DEFAULT_RULES, live: true, hoopFor: () => HOOPS[0], ...rules };
  court.setPlayers([me, other]);
  me.place(0, -9, RIM);
  other.place(0, -10, me.position);
  const camera = new FollowCamera();
  const lens = new PerspectiveCamera(50, 16 / 9, 0.1, 200);
  camera.behind(me.position, RIM);
  const controls = new Controls(court, camera);
  controls.enabled = true;
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += STEP) {
      controls.update(STEP);
      court.update(STEP);
      camera.update(STEP, lens, court.focus);
      court.sight = camera.sight;
    }
  };
  return { court, me, other, camera, lens, controls, run };
}

test('with the ball: left shoots, right changes hands', () => {
  const { court, me, controls } = newGame();
  controls.mouseDown(RIGHT);
  assert.deepEqual([me.hand, me.action], [1, 'free']);
  controls.mouseDown(LEFT);
  assert.equal(me.action, 'charging');
  assert.equal(court.ball.holder, me);
});

test('in defence: left grabs at the ball, right jumps', () => {
  for (const [button, action] of [[LEFT, 'reaching'], [RIGHT, 'jumping']]) {
    const { court, me, other, controls } = newGame();
    court.ball.setState('held', other);
    controls.mouseDown(button);
    assert.equal(me.action, action);
  }
});

test('the big and the small button on phones do the same', () => {
  const attack = newGame();
  attack.controls.press();
  assert.equal(attack.me.action, 'charging');
  const fake = newGame();
  fake.controls.trick();
  assert.equal(fake.me.action, 'faking');
  const hand = newGame();
  hand.controls.changeHand();
  assert.equal(hand.me.hand, 1);
  const defence = newGame();
  defence.court.ball.setState('held', defence.other);
  defence.controls.press();
  assert.equal(defence.me.action, 'jumping');
});

test('moving the mouse turns the view, but one huge step out of nowhere does not', () => {
  const { camera, controls, run } = newGame();
  camera.hold(true);
  run(0.5);
  const before = camera.yaw;
  controls.mouseMoved(40, 0);
  assert.ok(camera.yaw < before, 'to the right');
  const now = camera.yaw;
  controls.mouseMoved(2, 0);
  controls.mouseMoved(-900, 300);
  assert.ok(Math.abs(camera.yaw - now) < 0.02, 'a mistake of the browser');
  // A real quick turn gets faster step by step.
  const start = camera.yaw;
  for (const dx of [-30, -120, -320, -500]) controls.mouseMoved(dx, 0);
  assert.ok(camera.yaw - start > 1.5, `${camera.yaw - start}`);
  // Up and down only as far as a head can turn.
  for (let i = 0; i < 200; i += 1) controls.mouseMoved(0, 60);
  assert.ok(camera.pitch < Math.PI / 2 && camera.pitch > 1);
  for (let i = 0; i < 400; i += 1) controls.mouseMoved(0, -60);
  assert.ok(camera.pitch > -Math.PI / 2 && camera.pitch < -0.8);
});

test('with the mouse the view stands over the shoulder, and the dot is never on your own back', () => {
  const { court, me, camera, run } = newGame();
  run(1);
  assert.equal(camera.kind, 'outside');
  assert.equal(camera.sight, null, 'no dot without the mouse');
  camera.hold(true);
  run(1);
  assert.equal(camera.kind, 'shoulder');
  const { eye, way } = camera.sight;
  assert.ok(Math.abs(way.length() - 1) < 1e-6);
  const back = new Vector3(me.position.x, 1.3, me.position.z).sub(eye);
  assert.ok(back.dot(way) > 1, 'you stand in front of the camera');
  assert.ok(back.clone().addScaledVector(way, -back.dot(way)).length() > 0.4, 'and beside the dot');
  assert.equal(court.sight, camera.sight);
});

test('first person: the camera is where the eyes are, and the body looks where you look', () => {
  const { me, camera, lens, controls, run } = newGame();
  camera.setView('eyes');
  run(1);
  assert.equal(camera.kind, 'eyes');
  assert.ok(Math.hypot(lens.position.x - me.position.x, lens.position.z - me.position.z) < 0.4);
  assert.ok(lens.position.y > 1.5 && lens.position.y < 2.1, `${lens.position.y}`);
  assert.equal(me.motion.view.on, true);
  camera.yaw += 0.8;
  run(1);
  const difference = Math.atan2(Math.sin(me.yaw - camera.yaw - Math.PI), Math.cos(me.yaw - camera.yaw - Math.PI));
  assert.ok(Math.abs(difference) < 0.02, `${difference}`);
  assert.ok(me.ahead > 0.95, 'the ball further in front, so you can see it');
  // Forward is where you look now.
  controls.joystick.y = -1;
  controls.update(STEP);
  assert.ok(me.wish.x * -Math.sin(camera.yaw) + me.wish.z * -Math.cos(camera.yaw) > 0.99);
  camera.setView('follow');
  controls.joystick.y = 0;
  run(0.2);
  assert.equal(me.motion.view.on, false);
});

test('when the other team gets the ball the view turns to them, until the dot is close to it', () => {
  const { court, me, other, camera, run } = newGame();
  camera.hold(true);
  other.place(3, -7.5, me.position);
  run(1);
  court.ball.setState('held', other);
  run(1.4);
  assert.notEqual(aimAt(court.sight, new Vector3(other.position.x, 1.12, other.position.z)), 'far');
});

test('from the side and from above the mouse only turns the view for a moment', () => {
  for (const id of ['broadcast', 'sky']) {
    const { me, camera, controls, run } = newGame();
    camera.hold(true);
    camera.setView(id);
    camera.aim = RIM;
    camera.also = me.position;
    run(2);
    const usual = camera.yaw;
    controls.mouseMoved(150, 0);
    run(0.5);
    assert.ok(usual - camera.yaw > 0.3, `${id} turns`);
    run(4);
    assert.ok(Math.abs(camera.yaw - usual) < 0.02, `${id} goes back: ${usual} -> ${camera.yaw}`);
    // A shot doesn't turn it either.
    controls.press();
    run(0.8);
    assert.ok(Math.abs(camera.yaw - usual) < 0.02, `${id} stays`);
  }
});

test('on your own a shot goes to the hoop you look at, unless the other one is much closer', () => {
  const [north, south] = HOOPS;
  const start = { x: PLAYER_START[0], z: PLAYER_START[2] };
  assert.equal(nearestHoop(start), north, 'the game starts with the view to the north');
  for (const z of [-4, 0, 4]) {
    assert.equal(hoopInView({ x: 2, z }, 0), north, `z ${z}, looking north`);
    assert.equal(hoopInView({ x: 2, z }, Math.PI), south, `z ${z}, looking south`);
  }
  // Under the hoop you may look anywhere.
  for (const yaw of [0, 1, 2, Math.PI, 4, 5]) {
    assert.equal(hoopInView({ x: 1, z: -17 }, yaw), north);
    assert.equal(hoopInView({ x: 1, z: 17 }, yaw), south);
  }
  // The view turns to the hoop of the shot, also when you look away meanwhile.
  const { court, me, camera, controls, run } = newGame({ rules: { live: false, hoopFor: ({ position }) => hoopInView(position, camera.yaw) } });
  me.place(0, 1, RIM);
  camera.hold(true);
  camera.behind(me.position, RIM);
  run(0.5);
  controls.mouseDown(LEFT);
  assert.equal(me.charge.hoop, north);
  camera.yaw += 2;
  run(2.5);
  assert.ok(Math.abs(camera.yaw) < 0.05, `${camera.yaw}`);
  assert.equal(court.ball.holder, me);
});

test('V goes through all views, and a dot is only there with a caught mouse', () => {
  const { me, camera, controls, run } = newGame();
  const names = VIEWS.map(({ id }) => id);
  assert.equal(names[1], 'eyes', 'first person comes second');
  const seen = [];
  controls.onView = (id) => seen.push(id);
  for (let i = 0; i < VIEWS.length; i += 1) controls.nextView();
  assert.deepEqual(seen, [...names.slice(1), names[0]]);
  assert.equal(camera.view, 0);
  camera.hold(true);
  for (const id of ['broadcast', 'sky']) {
    camera.setView(id);
    run(0.3);
    assert.deepEqual([camera.kind, camera.sight], ['outside', null], id);
  }
  assert.equal(me.action, 'free');
});

test('a pause leaves the view where it is', () => {
  const { court, camera, run } = newGame();
  camera.hold(true);
  camera.aim = RIM;
  run(2);
  camera.yaw = Math.PI; // you look away from your hoop
  camera.hold(false);   // the menu gets the mouse
  court.paused = true;
  run(2);
  assert.equal(camera.yaw, Math.PI);
});

test('a button that was down when the game paused is not down any more', () => {
  const { court, me, controls, run } = newGame();
  controls.mouseDown(LEFT);
  controls.release();
  run(1.5);
  assert.equal(me.action, 'free');
  court.fake();
  run(1.5);
  assert.equal(me.action, 'free');
});

test('from the side and from above the mouse only tilts the view for a moment', () => {
  for (const id of ['broadcast', 'sky']) {
    const { camera, controls, run } = newGame();
    camera.hold(true);
    camera.setView(id);
    camera.aim = RIM;
    run(1);
    controls.mouseMoved(0, -200);
    assert.ok(Math.abs(camera.pitch - camera.usualPitch) > 0.1, `${id} tilts`);
    run(5);
    assert.ok(Math.abs(camera.pitch - camera.usualPitch) < 0.02, `${id} goes back`);
  }
});

test('keys that you hold during the countdown count when the game starts', () => {
  const { controls } = newGame();
  Object.assign(globalThis, { window: new EventTarget(), document: new EventTarget() });
  try {
    const stop = controls.listen(new EventTarget());
    const send = (type, code) => window.dispatchEvent(Object.assign(new Event(type), { code }));
    controls.enabled = false;
    send('keydown', 'ShiftLeft');
    send('keydown', 'KeyW');
    controls.enabled = true;
    assert.ok(controls.is('sprint') && controls.is('up'));
    send('keyup', 'ShiftLeft');
    assert.ok(!controls.is('sprint') && controls.is('up'));
    stop();
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});
