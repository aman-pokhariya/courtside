// Loads the human bodies made by scripts/humans (public/models/humans):
//   base.bin       shared by everyone: faces, UVs, skin weights
//   <legend>.bin   that player's shape (16-bit positions) and joint positions
//   <legend>-head/-body/-hair.webp   their painted skin and hair map
// File layout of .bin: [u32 header length][JSON header][raw arrays], see pack.mjs.
import * as THREE from 'three';
import { publicUrl } from '../../publicUrl.js';

const FOLDER = publicUrl('models/humans/');
const VIEWS = { i16: Int16Array, u8: Uint8Array, u16: Uint16Array, u32: Uint32Array, f32: Float32Array };

export function parsePack(buffer) {
  const headerLength = new DataView(buffer).getUint32(0, true);
  const { arrays: listing, ...meta } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)));
  const arrays = {};
  for (const [name, { type, length, offset }] of Object.entries(listing)) {
    arrays[name] = new VIEWS[type](buffer, 4 + headerLength + offset, length);
  }
  return { meta, arrays };
}

async function fetchPack(name) {
  const response = await fetch(`${FOLDER}${name}.bin`);
  if (!response.ok || (response.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`${name}.bin is missing`);
  return parsePack(await response.arrayBuffer());
}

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
const pack = (name) => once(name, () => fetchPack(name));
const shared = (name, options) => once(name, () => fetchTexture(name, options));

// One promise per legend (React's use() needs the same promise every render).
const humans = new Map();
const users = new Map(); // legend -> how many models on screen use the pictures
const KEEP = 2; // legends kept ready after they leave the screen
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
    while (idle.length > KEEP) {
      const old = idle.shift();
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
  if (!humans.has(id)) {
    const human = (async () => {
      const [base, shape, head, body, hair, pores, curls, strands, braid] = await Promise.all([
        pack('base'), pack(id),
        fetchTexture(`${id}-head`, { colour: true }), fetchTexture(`${id}-body`, { colour: true }), fetchTexture(`${id}-hair`),
        shared('pores', { repeat: true }), shared('hair-curls', { repeat: true }), shared('hair-strands', { repeat: true }), shared('hair-braid', { repeat: true }),
      ]);
      const eye = await shared(`eye-${shape.meta.look.eyes}`, { colour: true });
      return { id, base, shape, textures: { head, body, hair, eye, pores, curls, strands, braid } };
    })();
    human.catch(() => humans.delete(id));
    humans.set(id, human);
  }
  return humans.get(id);
}
