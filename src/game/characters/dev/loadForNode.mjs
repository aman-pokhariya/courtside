// Dev and test helper: loads the avatar and a legend's body files from disk,
// so the whole dressing pipeline can run in Node (without pictures).
import { readFile } from 'node:fs/promises';
import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { applyBodyBuild } from '../bodyBuild.js';
import { finish } from '../../steps.js';
import { dressingSteps } from '../bodyDress.js';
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
  const textures = Object.fromEntries(['head', 'body', 'hair', 'eye', 'pores', 'curls', 'strands', 'braid'].map((name) => [name, new Texture()]));
  return { id, base, moves, shape: parsePack(await read(`humans/${id}.bin`)), textures };
}

// { scene, profile, assets, dressing } for one roster entry. simple: without cloth physics
export async function dressInNode(character, { simple = false } = {}) {
  const scene = clone((await loadModel('player.glb')).scene);
  const profile = applyBodyBuild(scene, character);
  const assets = await loadHumanFiles(character.id);
  const dressing = finish(dressingSteps({ scene, character, profile, assets, simple }));
  return { scene, profile, assets, dressing };
}
