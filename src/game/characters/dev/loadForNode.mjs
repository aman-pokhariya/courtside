// Dev and test helper: loads the avatar and a legend's body files from disk,
// so the whole dressing pipeline can run in Node (without pictures).
import { readFile } from 'node:fs/promises';
import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { applyBodyBuild } from '../bodyBuild.js';
import { dressLegendBody } from '../bodyDress.js';
import { parsePack } from '../human/humanAssets.js';

const MODELS = new URL('../../../../public/models/', import.meta.url);
const read = async (name) => {
  const bytes = await readFile(new URL(name, MODELS));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};
const loader = new GLTFLoader();
loader.register(() => ({ name: 'NO_IMAGES', loadTexture: () => Promise.resolve(new Texture()) }));
let avatar = null;
let base = null;

export async function loadAvatar() {
  avatar ??= await loader.parseAsync(await read('player.glb'), '');
  return avatar;
}

export async function loadHumanFiles(id) {
  base ??= parsePack(await read('humans/base.bin'));
  const textures = Object.fromEntries(['head', 'body', 'hair', 'eye', 'pores', 'curls', 'strands', 'braid'].map((name) => [name, new Texture()]));
  return { id, base, shape: parsePack(await read(`humans/${id}.bin`)), textures };
}

// { scene, profile, assets, dressing } for one roster entry.
export async function dressInNode(character) {
  const scene = clone((await loadAvatar()).scene);
  const profile = applyBodyBuild(scene, character);
  const assets = await loadHumanFiles(character.id);
  const dressing = dressLegendBody({ scene, character, profile, assets });
  return { scene, profile, assets, dressing };
}
