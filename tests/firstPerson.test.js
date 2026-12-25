// First person: in a shot the hands and the ball go up right in front of the
// eyes. Closer than the camera can see, they were cut open (play/FollowCamera.js).
// Plays the real game with real bodies, in Node, and looks through the eyes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { bodyInNode, moveBody } from '../src/game/characters/dev/loadForNode.mjs';
import { getCharacter } from '../src/game/characters/roster.js';
import { HOOPS } from '../src/game/court/courtConfig.js';
import { Controls } from '../src/game/play/Controls.js';
import { Court, DEFAULT_RULES } from '../src/game/play/Court.js';
import { FollowCamera } from '../src/game/play/FollowCamera.js';
import { Player } from '../src/game/play/Player.js';
import { rimPoint } from '../src/game/play/space.js';

const STEP = 1 / 60;
const RIM = rimPoint(HOOPS[0]);
const BALL = 0.12;

const finish = (kind, when, at = [1.2, -12.4]) => ({ at, when, kind, press: (court) => court.pressShoot() });
const SHOTS = {
  'jump shot': { at: [0, -11.5], press: (court) => court.pressShoot() },
  fake: { at: [0, -11.5], press: (court) => court.fake() },
  'finger roll': finish('finger', 2.4),
  'reverse layup': finish('reverse', 2.4, [4.5, -18.2]),
  'euro step': finish('euro', 3),
  floater: finish('floater', 3.4),
  'power layup': finish('power', 1.9),
  dunk: finish('dunk', 2.6),
  rebound: { at: [0, -11.5], press: (court) => { // caught in the air
    court.rules.live = true;
    court.ball.position.set(0.1, 3.4, -11.7);
    court.ball.knock(0, 0, 0);
    court.jump();
  } },
};

// The points of the skin that hang on bones with such a name.
function pointsOf({ body }, names) {
  const mesh = body.dressing.human.parts.body;
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const found = [];
  for (let i = 0; i < position.count; i += 5) {
    const strongest = [0, 1, 2, 3].reduce((a, b) => (skinWeight.getComponent(i, b) > skinWeight.getComponent(i, a) ? b : a));
    if (names.test(mesh.skeleton.bones[skinIndex.getComponent(i, strongest)].name)) found.push(i);
  }
  return found;
}

// Plays one shot and looks at every picture of it.
function watch(model, id, { at, when = 99, kind, press }, look) {
  const court = new Court();
  const [me, other] = [new Player(getCharacter(id)), new Player(getCharacter('kobe'), { team: 1 })];
  court.rules = { ...DEFAULT_RULES, hoopFor: () => HOOPS[0], pickFinish: () => kind ?? null };
  court.setPlayers([me, other]);
  court.quiet = true;
  me.place(...at, RIM);
  other.place(8, 12, RIM);
  const camera = new FollowCamera();
  const lens = new PerspectiveCamera(50, 16 / 9, 0.1, 200);
  camera.setView('eyes');
  camera.hold(true);
  camera.behind(me.position, RIM);
  const controls = new Controls(court, camera);
  controls.enabled = true;
  let clock = null;
  for (let f = 0; f < 400 && (clock ?? 0) < 1.9; f += 1) {
    const away = Math.hypot(RIM.x - me.position.x, RIM.z - me.position.z);
    const runs = kind && clock === null;
    if (runs) camera.yaw = Math.atan2(me.position.x - RIM.x, me.position.z - RIM.z);
    controls.joystick.y = runs ? -1 : 0;
    if (clock !== null) clock += STEP;
    else if (f > 40 && away <= when) {
      clock = 0;
      press(court);
    }
    if (me.isCharging && me.charge.value >= 0.74) court.releaseShoot(me);
    controls.update(STEP);
    court.update(STEP);
    camera.update(STEP, lens, court.focus);
    moveBody(model, me, STEP);
    if (clock !== null) look({ clock, me, ball: court.ball.position, lens });
  }
  assert.ok(clock >= 1.9, 'the shot plays to its end');
}

test('first person: the arms and the ball are never cut open, and your neck is out of the picture', async () => {
  for (const id of ['curry', 'shaq']) {
    const model = await bodyInNode(id);
    const mesh = model.body.dressing.human.parts.body;
    const [arms, neck] = [pointsOf(model, /Arm|Hand/), pointsOf(model, /Neck|Head/)];
    const point = new Vector3();
    for (const [name, shot] of Object.entries(SHOTS)) {
      let pictures = 0;
      watch(model, id, shot, ({ clock, me, ball, lens }) => {
        const what = `${id}, ${name}, ${me.action}, after ${clock.toFixed(2)} s`;
        lens.updateMatrixWorld(true);
        model.actor.updateMatrixWorld(true);
        const up = Math.tan((lens.fov * Math.PI) / 360);
        // Is the point (or a ball around it) in the picture?
        const isSeen = (radius = 0) => {
          const edge = Math.max(-point.z, 0.03) * up;
          return point.z < 0.03 && Math.abs(point.x) < edge * lens.aspect + radius && Math.abs(point.y) < edge + radius;
        };
        // How far in front of the eyes a point of the skin is, or Infinity if you don't see it.
        const depthOf = (i) => {
          mesh.applyBoneTransform(i, point.fromBufferAttribute(mesh.geometry.attributes.position, i));
          point.applyMatrix4(mesh.matrixWorld).applyMatrix4(lens.matrixWorldInverse);
          return isSeen() ? -point.z : Infinity;
        };
        for (const i of arms) assert.ok(depthOf(i) > lens.near + 0.01, `${what}: an arm is ${(depthOf(i) * 100).toFixed(1)} cm from the eyes`);
        for (const i of neck) assert.equal(depthOf(i), Infinity, `${what}: you see your own neck`);
        point.copy(ball).applyMatrix4(lens.matrixWorldInverse);
        assert.ok(!isSeen(BALL) || point.length() - BALL > lens.near, `${what}: the ball is ${((point.length() - BALL) * 100).toFixed(1)} cm from the eyes`);
        if (me.action !== 'free') pictures += 1;
      });
      assert.ok(pictures > 20, `${id}, ${name}: ${pictures} pictures of the shot`);
    }
    model.body.dispose();
  }
});
