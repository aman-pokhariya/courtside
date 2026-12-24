// Dev-only: a contact sheet of legends, poses and angles, drawn in ONE page
// load with the same model code the game uses, stepped at a fixed 60 fps so
// every run gives the same picture (also for the cloth).
//   ?cells=id:view:angle:clip:seconds,...   views: face eyes head full body legs torso
//      clip: idle walk run sprint stop jump spin (the actor really moves/turns)
//   &cols=4   &light=studio|sun|flat   &nocloth=1
// window.__stageReady is true when everything is drawn.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { PLAYER_ANIMATIONS, preparePlayerClip } from '../../court/playerAnimations.js';
import { publicUrl } from '../../publicUrl.js';
import { applyBodyBuild } from '../bodyBuild.js';
import { dressLegendBody } from '../bodyDress.js';
import { getCharacter, getHeightScale } from '../roster.js';
import { loadHuman } from '../human/humanAssets.js';
import { createHuman } from '../human/human.js';

const params = new URLSearchParams(window.location.search);
const cells = (params.get('cells') ?? 'curry:face,curry:legs').split(',').filter(Boolean).map((cell) => {
  const [id, view = 'full', angle = '0', clip = 'idle', seconds = '1'] = cell.split(':');
  return { id, view, angle: Number(angle), clip, seconds: Number(seconds) };
});
const cols = Number(params.get('cols') ?? Math.ceil(Math.sqrt(cells.length)));
const rows = Math.ceil(cells.length / cols);
const light = params.get('light') ?? 'studio';
const pause = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms); });

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.setScissorTest(true);
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#2b3038');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = light === 'flat' ? 1 : light === 'sun' ? 0.55 : 0.45;
const key = new THREE.DirectionalLight('#fff1e2', light === 'flat' ? 0.6 : light === 'sun' ? 4.2 : 2.7);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0003;
key.shadow.normalBias = 0.008;
Object.assign(key.shadow.camera, { left: -1.3, right: 1.3, top: 1.4, bottom: -1.3, near: 0.5, far: 12 });
const rim = new THREE.DirectionalLight('#bcd4ff', light === 'flat' ? 0 : 1.3);
scene.add(key, key.target, rim, rim.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(400, 40), new THREE.MeshStandardMaterial({ color: '#59534b', roughness: 0.85 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const loader = new GLTFLoader();
const [avatar, ...clips] = await Promise.all([publicUrl('models/player.glb'), ...PLAYER_ANIMATIONS.map(([, url]) => url)].map((url) => loader.loadAsync(url)));
const normalMap = await avatar.parser.getDependency('texture', 0).catch(() => null);
await document.fonts.load('40px Anton').catch(() => {});

// camera: [distance, height on a 1.88 m body, fov, how much higher the camera is]
const VIEWS = {
  face: [0.74, 1.715, 24], eyes: [0.36, 1.735, 17], head: [1.0, 1.7, 26], full: [4.6, 0.98, 26], body: [3.3, 1.05, 32], legs: [2.4, 0.78, 28], torso: [1.9, 1.28, 28], chest: [1.1, 1.5, 28], feet: [1.4, 0.3, 28], hands: [1.6, 0.95, 28], collar: [0.7, 1.55, 28, 0.55], crown: [0.6, 1.82, 20, 0.06],
};
const SPEED = { idle: 0, walk: 1.7, run: 4.2, sprint: 7.4, stop: 7.4, jump: 2.5, spin: 0 };
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
const w = Math.floor(window.innerWidth / cols);
const h = Math.floor(window.innerHeight / rows);
const cache = new Map();

// ?raw=1: the bare human body with an untouched photo skin (to judge shapes).
const raw = params.has('raw');
function dressRaw(model, profile, assets) {
  let mesh = null;
  model.traverse((o) => { if (!mesh && o.isSkinnedMesh) mesh = o; });
  mesh.visible = params.has('ghost');
  const human = createHuman({ mesh, profile, assets });
  return { human, update() {}, cloth: [] };
}

async function build(id) {
  const character = getCharacter(id);
  const model = cloneSkeleton(avatar.scene);
  const profile = applyBodyBuild(model, character);
  const box = new THREE.Box3().setFromObject(model);
  const assets = await loadHuman(id);
  const dressing = raw ? dressRaw(model, profile, assets) : dressLegendBody({ scene: model, character, profile, assets, normalMap });
  if (params.has('mood')) dressing.human.setMood(params.get('mood'), 1);
  const [bottom, top] = [dressing.bottom ?? box.min.y, dressing.top ?? box.max.y];
  const fit = 1.88 / (top - bottom);
  model.scale.setScalar(fit);
  model.position.y = -bottom * fit;
  const actor = new THREE.Group();
  actor.add(model);
  actor.scale.setScalar(getHeightScale(character));
  const actions = Object.fromEntries(PLAYER_ANIMATIONS.map(([name], i) => [name, preparePlayerClip(clips[i].animations[0], name, model, clips[i].scene)]));
  return { character, model, actor, dressing, actions, head: model.getObjectByName('Head') };
}

window.__stageTimes = [];
for (let c = 0; c < cells.length; c += 1) {
  const cell = cells[c];
  const legend = cache.get(cell.id) ?? await build(cell.id);
  cache.set(cell.id, legend);
  const { actor, model, dressing, actions } = legend;
  scene.add(actor);
  actor.position.set(0, 0, 0);
  actor.rotation.set(0, 0, 0);
  const mixer = new THREE.AnimationMixer(model);
  const clipName = cell.clip === 'stop' ? 'sprint' : cell.clip === 'spin' ? 'idle' : cell.clip;
  const action = mixer.clipAction(actions[clipName]);
  action.play();
  const steps = Math.round(cell.seconds * 60);
  const t0 = performance.now();
  let speed = 0;
  for (let f = 0; f <= steps; f += 1) {
    const t = f / 60;
    const stopping = cell.clip === 'stop' && t > cell.seconds - 0.12;
    const target = stopping ? 0 : SPEED[cell.clip] ?? 0;
    speed += (target - speed) * (stopping ? 0.45 : 0.12);
    actor.position.z += speed / 60;
    if (cell.clip === 'jump') actor.position.y = Math.max(0, 3.1 * (t % 1.1) - 4.9 * (t % 1.1) ** 2);
    if (cell.clip === 'spin') actor.rotation.y += 5 / 60;
    mixer.update(1 / 60);
    dressing.update(1 / 60);
  }
  const cloth = (performance.now() - t0) / (steps + 1);
  const spun = actor.rotation.y;

  const [distance, height, fov, raise] = VIEWS[cell.view] ?? VIEWS.full;
  const k = getHeightScale(legend.character);
  const look = new THREE.Vector3();
  if (['face', 'eyes', 'head', 'crown'].includes(cell.view)) {
    legend.head.getWorldPosition(look);
    look.y += (cell.view === 'eyes' ? 0.092 : cell.view === 'crown' ? 0.17 : 0.075) * k;
  } else look.set(actor.position.x, height * k + actor.position.y, actor.position.z);
  const angle = cell.angle + spun;
  camera.fov = fov;
  camera.aspect = w / h;
  camera.position.set(look.x + Math.sin(angle) * distance * k, look.y + (raise ?? (cell.view === 'full' ? 0.25 : 0.02)), look.z + Math.cos(angle) * distance * k);
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  // Lights travel with the camera angle, so every cell is lit the same way.
  key.target.position.set(actor.position.x, k, actor.position.z);
  key.position.set(Math.sin(angle + 0.75) * 4, light === 'sun' ? 5.4 : 3.6, Math.cos(angle + 0.75) * 4).add(key.target.position);
  rim.target.position.copy(key.target.position);
  rim.position.set(Math.sin(angle + 3.7) * 4, 3, Math.cos(angle + 3.7) * 4).add(rim.target.position);
  floor.position.set(actor.position.x, 0, actor.position.z);

  const x = (c % cols) * w;
  const y = window.innerHeight - (Math.floor(c / cols) + 1) * h;
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  renderer.render(scene, camera);
  const tag = document.createElement('div');
  tag.className = 'tag';
  tag.style.left = `${x}px`;
  tag.style.top = `${Math.floor(c / cols) * h}px`;
  tag.textContent = `${cell.id} ${cell.view} ${cell.clip} ${cell.seconds}s`;
  document.body.append(tag);
  window.__stageTimes.push(`${cell.id}/${cell.clip}: ${cloth.toFixed(2)} ms/frame, offsets ${(dressing.cloth ?? []).map((g) => (g.largestOffset() * 100).toFixed(1)).join('/')} cm`);
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  scene.remove(actor);
  await pause(30); // let the GPU breathe between cells
}
window.__stageReady = true;
