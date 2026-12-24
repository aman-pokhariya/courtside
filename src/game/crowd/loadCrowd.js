// Everything the crowd is drawn with: made once, used by every stand.
import * as THREE from 'three';
import { fetchPack } from '../loading/pack.js';
import { publicUrl } from '../publicUrl.js';
import { bake } from './bake.js';

const address = (file) => new URL(publicUrl(`models/humans/${file}`), document.baseURI).href;

function inWorker(url) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./bakeWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || 'the crowd worker did not start'));
    };
    worker.postMessage(url);
  });
}

// Without workers (very old browsers) the page does it itself.
async function onThisPage(url) {
  const pack = await fetchPack(url);
  return { ...pack, ...bake(pack) };
}

async function picture(file, colour) {
  const response = await fetch(address(file));
  if (!response.ok) throw new Error(`${file} is missing`);
  const texture = new THREE.Texture(await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  texture.name = file;
  texture.flipY = false;
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

async function start() {
  const url = address('crowd.bin');
  const [{ meta, arrays, texels, width, height }, faces, clothes] = await Promise.all([
    inWorker(url).catch(() => onThisPage(url)),
    picture('crowd-faces.webp', true),
    picture('crowd-clothes.webp', false),
  ]);
  const moves = new THREE.DataTexture(texels, width, height, THREE.RGIntegerFormat, THREE.UnsignedIntType);
  moves.internalFormat = 'RG32UI';
  moves.needsUpdate = true;

  // The body as three shapes with fewer and fewer triangles. A point only
  // knows its number; where it is right now is looked up in `moves`.
  const { points } = meta;
  const numbers = new Float32Array(points * 3);
  for (let i = 0; i < points; i += 1) numbers.set([i, arrays.part[i], arrays.twist[i] / 255], i * 3);
  const position = new THREE.BufferAttribute(numbers, 3);
  const look = new THREE.BufferAttribute(arrays.look, 4, true);
  const bodies = [arrays.index0, arrays.index1, arrays.index2].map((index) => ({ position, look, index: new THREE.BufferAttribute(index, 1) }));
  return { meta, bodies, textures: { moves, faces, clothes } };
}

// React needs the same promise every time it asks.
let request = null;
export function loadCrowd() {
  if (!request) {
    request = start();
    request.catch(() => { request = null; }); // so the next try downloads it again
  }
  return request;
}

// The graphics card forgets the crowd when nobody shows it any more. (three
// sends it again by itself if you come back.)
let stands = 0;
export function keepCrowd({ textures }) {
  stands += 1;
  return () => {
    stands -= 1;
    if (stands === 0) Object.values(textures).forEach((texture) => texture.dispose());
  };
}
