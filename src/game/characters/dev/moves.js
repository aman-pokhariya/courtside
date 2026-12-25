// Dev-only: shows moves as film strips. It plays the real game (play/Court.js)
// with the real bodies, at a fixed 60 pictures per second.
//   ?rows=move:legend:view,...   moves: see SCRIPTS below; views: side back front
//   &n=10        pictures per row        &from=0 &to=1.3   seconds after the button
//   &simple=1    clothes without the cloth physics
// window.__stageReady is true when everything is drawn, __log has the details.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { PLAY_BALL_RADIUS } from '../../court/dribbleMotion.js';
import { LegendBody, LOCOMOTION_CLIPS } from '../../court/legendBody.js';
import { Court } from '../../play/Court.js';
import { Player } from '../../play/Player.js';
import { publicUrl } from '../../publicUrl.js';
import { finish } from '../../steps.js';
import { loadHuman } from '../human/humanAssets.js';
import { getCharacter } from '../roster.js';

const RIM = { x: 0, z: -18.8 };
// at: where they start, go: where they run to, gear, when: distance to the rim at which `press` happens
const SCRIPTS = {
  finger: { at: [1.6, -12], gear: 'run', when: 2.6, press: 'shoot' },
  sprint: { at: [2.5, -9.5], gear: 'sprint', when: 4, press: 'shoot' },
  reverse: { at: [6.5, -18.2], gear: 'run', when: 2.7, press: 'shoot' },
  reverse2: { at: [-6.5, -18.2], gear: 'run', when: 2.7, press: 'shoot' },
  euro: { at: [-3.2, -10], go: [1.6, -17], gear: 'sprint', when: 3.9, press: 'shoot' },
  euro2: { at: [3.2, -10], go: [-1.6, -17], gear: 'sprint', when: 3.9, press: 'shoot' },
  floater: { at: [1, -11], gear: 'run', when: 3.9, press: 'shoot' },
  power: { at: [1, -17.4], gear: 'run', when: 99, press: 'shoot', still: true },
  shot: { at: [0, -12.5], gear: 'run', when: 99, press: 'shoot', still: true },
  fake: { at: [0, -12.5], gear: 'run', when: 99, press: 'fake', still: true },
  back: { at: [0, -12.5], gear: 'run', when: 99, press: 'stepBack', still: true },
  backshot: { at: [0, -12.5], gear: 'run', when: 99, press: 'stepBack', hold: true, still: true },
  dunk: { at: [1, -10], gear: 'sprint', when: 3, press: 'shoot' },
  run: { at: [-3, -9], go: [6, -9.2], gear: 'run', when: 99 },
  dash: { at: [-4, -9], go: [7, -9.2], gear: 'sprint', when: 99 },
  dunkstand: { at: [0.8, -17.4], gear: 'run', when: 99, press: 'shoot', still: true },
  // Changing hands. hand: 1 = the ball starts in the left one, after: pictures
  // until the button (where the ball is then: 43 in the hand, 28 rising, 14 falling)
  cross: { at: [0, -12.5], gear: 'run', when: 99, press: 'changeHand', still: true, after: 43 },
  crossback: { at: [0, -12.5], gear: 'run', when: 99, press: 'changeHand', still: true, hand: 1, after: 43 },
  crossrise: { at: [0, -12.5], gear: 'run', when: 99, press: 'changeHand', still: true, after: 28 },
  crossfall: { at: [0, -12.5], gear: 'run', when: 99, press: 'changeHand', still: true, after: 14 },
  crossrun: { at: [0, -5], gear: 'run', when: 9, press: 'changeHand' },
  leftrun: { at: [0, -5], gear: 'run', when: 9, hand: 1 },
  leftstand: { at: [0, -12.5], gear: 'run', when: 99, still: true, hand: 1 },
  leftshot: { at: [0, -12.5], gear: 'run', when: 99, press: 'shoot', still: true, hand: 1 },
  leftfake: { at: [0, -12.5], gear: 'run', when: 99, press: 'fake', still: true, hand: 1 },
  leftfinger: { at: [1.6, -12], gear: 'run', when: 2.6, press: 'shoot', hand: 1 },
  lefteuro: { at: [3.2, -10], go: [-1.6, -17], gear: 'sprint', when: 3.9, press: 'shoot', hand: 1 },
  leftfloater: { at: [1, -11], gear: 'run', when: 3.9, press: 'shoot', hand: 1 },
  leftpower: { at: [1, -17.4], gear: 'run', when: 99, press: 'shoot', still: true, hand: 1 },
  // Defence, against somebody (a grey post) with the ball. go: which way they slide.
  guard: { at: [0, -12], foe: [0, -10.8] },
  left: { at: [0, -12], foe: [0, -10.8], slide: [1, 0] },
  right: { at: [0, -12], foe: [0, -10.8], slide: [-1, 0] },
  backward: { at: [0, -12], foe: [0, -10.8], slide: [0.2, -1] },
  jump: { at: [0, -12], foe: [0, -11], press: 'jump' },
  reach: { at: [0, -12], foe: [0, -10.9], press: 'reach' },
};

const params = new URLSearchParams(window.location.search);
const rows = (params.get('rows') ?? 'finger:curry:side').split(',').map((row) => {
  const [move, legend = 'curry', view = 'side'] = row.split(':');
  return { move, legend, view };
});
const count = Number(params.get('n') ?? 10);
const from = Number(params.get('from') ?? 0);
const to = Number(params.get('to') ?? 1.3);
const near = Number(params.get('near') ?? 1);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.setScissorTest(true);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#39404b');
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight('#fff1e2', 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3.5, bottom: -3, near: 0.5, far: 20 });
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60, 60, 60), new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 0.7 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
const grid = new THREE.GridHelper(60, 120, '#5a4630', '#6d5437');
grid.position.y = 0.002;
const metal = new THREE.MeshStandardMaterial({ color: '#d9541e', roughness: 0.5 });
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2286, 0.012, 8, 32).rotateX(Math.PI / 2), metal);
ring.position.set(RIM.x, 3.05, RIM.z);
const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.04), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
board.position.set(0, 3.4, -19.43);
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(PLAY_BALL_RADIUS, 24, 16), new THREE.MeshStandardMaterial({ color: '#c8591d', roughness: 0.75 }));
ballMesh.castShadow = true;
const post = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.45, 4, 12), new THREE.MeshStandardMaterial({ color: '#9aa3ad', transparent: true, opacity: 0.4 }));
post.visible = false;
scene.add(floor, grid, ring, board, ballMesh, post);

const loader = new GLTFLoader();
const [avatar, ...clipFiles] = await Promise.all([publicUrl('models/player.glb'), ...LOCOMOTION_CLIPS.map(([, url]) => url)].map((url) => loader.loadAsync(url)));
await document.fonts.load('40px Anton').catch(() => {});
const bodies = new Map();
async function bodyOf(id) {
  if (!bodies.has(id)) {
    const character = getCharacter(id);
    const body = finish(LegendBody.steps({ scene: cloneSkeleton(avatar.scene), character, assets: await loadHuman(id), clipFiles, simple: params.has('simple') }));
    body.scene.scale.setScalar(body.scale);
    body.scene.position.y = body.offsetY;
    const actor = new THREE.Group();
    actor.add(body.scene);
    bodies.set(id, { body, actor });
  }
  return bodies.get(id);
}

// Height of the lowest point of the shoes above the floor, in metres.
const point = new THREE.Vector3();
function lowestOfShoes(actor) {
  let lowest = Infinity;
  actor.updateMatrixWorld(true);
  actor.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.material.name?.endsWith('-shoes')) return;
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i += 1) {
      mesh.applyBoneTransform(i, point.fromBufferAttribute(position, i));
      lowest = Math.min(lowest, point.applyMatrix4(mesh.matrixWorld).y);
    }
  });
  return lowest;
}

const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);
const w = Math.floor(window.innerWidth / count);
const h = Math.floor(window.innerHeight / rows.length);
const DT = 1 / 60;
window.__log = [];

for (let r = 0; r < rows.length; r += 1) {
  const { move, legend, view } = rows[r];
  const script = SCRIPTS[move];
  const { body, actor } = await bodyOf(legend);
  scene.add(actor);
  const court = new Court();
  const player = new Player(getCharacter(legend));
  court.setPlayers([player]);
  court.quiet = true;
  player.place(...script.at, RIM);
  if (script.hand) player.takeIn(script.hand);
  const foe = script.foe && new Player(getCharacter('curry'), { team: 1 });
  post.visible = Boolean(foe);
  if (foe) {
    court.setPlayers([player, foe]);
    court.rules = { ...court.rules, live: true };
    foe.place(...script.foe, RIM);
    player.place(...script.at, foe.position);
    player.guarding = foe.position;
    court.ball.setState('held', foe);
  }
  const goal = script.go ? { x: script.go[0], z: script.go[1] } : RIM;
  let clock = null; // seconds since the button
  let next = 0;
  let released = false;
  const path = [];
  const soles = []; // [seconds, height of the shoes, on the floor?]
  const side = new THREE.Vector3();
  for (let f = 0; f < 60 * 8 && next < count; f += 1) {
    const [dx, dz] = [goal.x - player.position.x, goal.z - player.position.z];
    const length = Math.hypot(dx, dz) || 1;
    const run = !script.still && !foe && player.action === 'free' && clock === null;
    player.wish.x = run ? dx / length : clock !== null && script.slide ? script.slide[0] : 0;
    player.wish.z = run ? dz / length : clock !== null && script.slide ? script.slide[1] : 0;
    player.wish.gear = script.gear ?? 'run';
    if (foe && script.slide) foe.place(player.position.x + 0.1, player.position.z + 1.2, RIM);
    if (foe) post.position.set(foe.position.x, 0.95, foe.position.z);
    const distance = Math.hypot(RIM.x - player.position.x, RIM.z - player.position.z);
    if (clock === null && distance <= (script.when ?? 99) && f > (script.after ?? 30)) {
      clock = 0;
      if (script.press === 'shoot') court.pressShoot(player);
      else if (script.press) court[script.press](player);
      if (script.hold) player.holdsShoot = true;
      const { x, z } = player.position;
      side.set(RIM.x - x, 0, RIM.z - z).normalize();
      window.__log.push(`${move} ${legend}: ${player.action} from ${distance.toFixed(2)} m at ${player.speed.toFixed(1)} m/s`);
    } else if (clock !== null) clock += DT;
    if (!released && player.isCharging && player.charge.value >= 0.74) {
      released = true;
      court.releaseShoot(player);
      window.__log.push(`   let go after ${clock.toFixed(2)} s: ${court.ball.shot?.grade}, ${court.ball.shot?.outcome}`);
    }
    court.update(DT);
    actor.position.set(player.position.x, player.lift, player.position.z);
    actor.rotation.set(0, player.yaw, player.lean, 'YXZ');
    actor.scale.setScalar(player.heightScale);
    body.update(DT, player.motion, actor);
    ballMesh.position.copy(court.ball.position);
    if (clock === null) continue;
    path.push([clock, player.position.x, player.position.z, player.lift, court.ball.position.y, court.ball.state]);
    soles.push([clock, lowestOfShoes(actor), player.lift < 0.005]);
    if (clock + 1e-6 < from + ((to - from) * next) / Math.max(1, count - 1)) continue;

    const look = new THREE.Vector3(player.position.x, 1.35 + player.lift * 0.5, player.position.z);
    const angle = Math.atan2(side.x, side.z) + { side: -Math.PI / 2, back: Math.PI, front: 0, right: Math.PI / 2, quarter: Math.PI * 0.75 }[view];
    camera.fov = 34;
    camera.aspect = w / h;
    camera.position.set(look.x + Math.sin(angle) * 5.6 * near, look.y + 0.35, look.z + Math.cos(angle) * 5.6 * near);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    sun.target.position.copy(look);
    sun.position.set(look.x + Math.sin(angle + 0.7) * 5, 7, look.z + Math.cos(angle + 0.7) * 5);
    const [x, y] = [next * w, window.innerHeight - (r + 1) * h];
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, camera);
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.style.left = `${x}px`;
    tag.style.top = `${r * h}px`;
    tag.textContent = next === 0 ? `${move} ${legend} ${clock.toFixed(2)}` : clock.toFixed(2);
    document.body.append(tag);
    next += 1;
    if (next % 4 === 0) await new Promise((resolve) => { setTimeout(resolve, 20); }); // let the GPU breathe
  }
  const steps = path.slice(1).map((p, i) => Math.hypot(p[1] - path[i][1], p[2] - path[i][2]) / DT);
  window.__log.push(`   fastest ${Math.max(...steps).toFixed(1)} m/s, highest ${Math.max(...path.map((p) => p[3])).toFixed(2)} m, ends at ${player.position.x.toFixed(2)} ${player.position.z.toFixed(2)}`);
  const deepest = soles.reduce((a, b) => (b[1] < a[1] ? b : a));
  const standing = soles.filter(([, , down]) => down);
  const highest = standing.length ? standing.reduce((a, b) => (b[1] > a[1] ? b : a)) : [0, 0];
  window.__log.push(`   shoes: deepest ${(deepest[1] * 100).toFixed(1)} cm at ${deepest[0].toFixed(2)} s, highest while on the floor ${(highest[1] * 100).toFixed(1)} cm at ${highest[0].toFixed(2)} s`);
  window.__soles = { ...window.__soles, [`${move}:${legend}`]: soles };
  scene.remove(actor);
}
window.__stageReady = true;
