// Loads the human bodies made by scripts/humans (public/models/humans):
//   base.bin       shared by everyone: faces, UVs, skin weights
//   <legend>.bin   that player's shape (16-bit positions) and joint positions
//   <legend>-head/-body/-hair.webp   their painted skin and hair map
// See loading/pack.js for the .bin files.
import * as THREE from 'three';
import { fetchPack } from '../../loading/pack.js';
import { publicUrl } from '../../publicUrl.js';

const FOLDER = publicUrl('models/humans/');

// Pictures are decoded in the background, so nothing stutters when they are
// first used.
async function fetchTexture(name, { colour = false, repeat = false } = {}) {
  const response = await fetch(`${FOLDER}${name}.webp`);
  if (!response.ok) throw new Error(`${name}.webp is missing`);
  const image = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const texture = new THREE.Texture(image);
  texture.name = name;
  texture.flipY = false;
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

const requests = new Map();
function once(key, start) {
  if (!requests.has(key)) {
    const request = start();
    request.catch(() => requests.delete(key)); // let a retry download it again
    requests.set(key, request);
  }
  return requests.get(key);
}
const pack = (name) => once(name, () => fetchPack(`${FOLDER}${name}.bin`));
const shared = (name, options) => once(name, () => fetchTexture(name, options));

// One promise per legend (React's use() needs the same promise every render).
const humans = new Map();
const users = new Map(); // legend -> how many models on screen use the pictures
const KEEP = 2; // legends kept ready after they leave the screen
const asked = new Map(); // legend -> when somebody last wanted the files
const idle = [];

// Call while a model uses the files; returns the release function. A legend's
// pictures take about 20 MB of graphics memory, so only the last few are kept.
export function retainHuman(id) {
  users.set(id, (users.get(id) ?? 0) + 1);
  const at = idle.indexOf(id);
  if (at >= 0) idle.splice(at, 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    users.set(id, users.get(id) - 1);
    if (users.get(id) > 0) return;
    idle.push(id);
    for (const old of idle.slice(0, -KEEP)) {
      if (performance.now() - asked.get(old) < 10000) continue; // somebody is about to wear them
      idle.splice(idle.indexOf(old), 1);
      const human = humans.get(old);
      humans.delete(old);
      requests.delete(old);
      human?.then(({ textures }) => {
        for (const name of ['head', 'body', 'hair']) {
          textures[name].dispose();
          textures[name].image?.close?.();
        }
      }, () => {});
    }
  };
}

export function loadHuman(id) {
  asked.set(id, performance.now());
  if (!humans.has(id)) {
    const human = (async () => {
      const [base, moves, shape, head, body, hair, pores, curls, braid] = await Promise.all([
        pack('base'), pack('moves'), pack(id),
        fetchTexture(`${id}-head`, { colour: true }), fetchTexture(`${id}-body`, { colour: true }), fetchTexture(`${id}-hair`),
        shared('pores', { repeat: true }), shared('hair-curls', { repeat: true }), shared('hair-braid', { repeat: true }),
      ]);
      const eye = await shared(`eye-${shape.meta.look.eyes}`, { colour: true });
      return { id, base, moves, shape, textures: { head, body, hair, eye, pores, curls, braid } };
    })();
    human.catch(() => humans.delete(id));
    humans.set(id, human);
  }
  return humans.get(id);
}
