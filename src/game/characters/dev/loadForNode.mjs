// Dev and test helper: loads the avatar and a legend's body files from disk,
// so the whole dressing pipeline can run in Node (without pictures).
import { readFile } from 'node:fs/promises';
import { Group, Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { applyBodyBuild } from '../bodyBuild.js';
import { LegendBody, LOCOMOTION_CLIPS } from '../../court/legendBody.js';
import { finish } from '../../steps.js';
import { dressingSteps } from '../bodyDress.js';
import { getCharacter } from '../roster.js';
import { parsePack } from '../../loading/pack.js';

const MODELS = new URL('../../../../public/models/', import.meta.url);
const read = async (name) => {
  const bytes = await readFile(new URL(name, MODELS));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};
const loader = new GLTFLoader();
// Node can't open pictures: this takes the place of the loader's own .webp support.
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new Texture()) }));
let base = null;
let moves = null;

const models = new Map();
// name: a .glb file in public/models
export function loadModel(name) {
  if (!models.has(name)) models.set(name, read(name).then((bytes) => loader.parseAsync(bytes, '')));
  return models.get(name);
}

export async function loadHumanFiles(id) {
  base ??= parsePack(await read('humans/base.bin'));
  moves ??= parsePack(await read('humans/moves.bin'));
  const textures = Object.fromEntries(['head', 'body', 'hair', 'eye', 'pores', 'curls', 'braid'].map((name) => [name, new Texture()]));
  return { id, base, moves, shape: parsePack(await read(`humans/${id}.bin`)), textures };
}

// The moving body of a legend on its actor, as court/HumanPlayer.jsx puts it on the court.
export async function bodyInNode(id) {
  const [avatar, ...clipFiles] = await Promise.all(['player.glb', ...LOCOMOTION_CLIPS.map(([, url]) => url.split('/').at(-1))].map(loadModel));
  const body = finish(LegendBody.steps({ scene: clone(avatar.scene), character: getCharacter(id), assets: await loadHumanFiles(id), clipFiles, simple: true }));
  body.scene.scale.setScalar(body.scale);
  body.scene.position.y = body.offsetY;
  const actor = new Group();
  actor.add(body.scene);
  return { body, actor };
}

// Moves it to where the player is now, and into their pose.
export function moveBody({ body, actor }, player, dt) {
  actor.position.set(player.position.x, player.lift, player.position.z);
  actor.rotation.set(0, player.yaw, player.lean, 'YXZ');
  actor.scale.setScalar(player.heightScale);
  body.update(dt, player.motion, actor);
}

// { scene, profile, assets, dressing } for one roster entry. simple: without cloth physics
export async function dressInNode(character, { simple = false } = {}) {
  const scene = clone((await loadModel('player.glb')).scene);
  const profile = applyBodyBuild(scene, character);
  const assets = await loadHumanFiles(character.id);
  const dressing = finish(dressingSteps({ scene, character, profile, assets, simple }));
  return { scene, profile, assets, dressing };
}
