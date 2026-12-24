// Loads the pictures in public/venues. They are downloaded together and
// unpacked in the background, so the page doesn't stutter.
//   const { map, normalMap } = usePictures({ map: 'beach/sand_diff', normalMap: 'beach/sand_nor' });
// The end of a name says what it is: _nor = bumps, _rough and _alpha = plain
// numbers, everything else = colours. A sky ("beach/sky") is used through Sky.jsx.
import { use } from 'react';
import { LinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { publicUrl } from '../publicUrl.js';

const isSky = (name) => name.endsWith('/sky');

async function fetchImage(file) {
  const response = await fetch(publicUrl(`venues/${file}`));
  if (!response.ok || (response.headers.get('content-type') ?? '').includes('text/html')) throw new Error(`${file} is missing`);
  // Upside down, because that's how the graphics card wants it.
  return createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

// A few old browsers can't open .avif: they get a flat surface instead of bumps.
async function flatImage() {
  return createImageBitmap(new ImageData(new Uint8ClampedArray([128, 128, 255, 255]), 1, 1), { colorSpaceConversion: 'none' });
}

async function fetchPicture(name) {
  const bumps = name.endsWith('_nor');
  const image = bumps
    ? await fetchImage(`${name}.avif`).catch((error) => { if (error.name === 'InvalidStateError') return flatImage(); throw error; })
    : await fetchImage(`${name}.webp`);
  const texture = new Texture(image);
  texture.name = name;
  texture.flipY = false;
  texture.colorSpace = /_(nor|rough|alpha)$|-glow$/.test(name) ? NoColorSpace : SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  if (/\/sky(-glow)?$/.test(name)) {
    // No smaller copies: they would show a line where the photo's ends meet.
    texture.generateMipmaps = false;
    texture.minFilter = LinearFilter;
  } else {
    texture.wrapT = RepeatWrapping;
    texture.anisotropy = 8;
  }
  texture.needsUpdate = true;
  return texture;
}

const pictures = new Map(); // name -> promise of its texture
function loadPicture(name) {
  if (!pictures.has(name)) {
    const request = fetchPicture(name);
    pictures.set(name, request);
    request.catch(() => pictures.delete(name)); // so the next try downloads it again
  }
  return pictures.get(name);
}

const filesOf = (name) => (isSky(name) ? [name, `${name}-glow`] : [name]);

// React needs the same promise and the same result every time it asks.
const groups = new Map();
function loadGroup(names) {
  const key = JSON.stringify(names);
  if (!groups.has(key)) {
    const request = Promise.all(Object.values(names).map(loadPicture))
      .then((textures) => (Array.isArray(names) ? textures : Object.fromEntries(Object.keys(names).map((prop, i) => [prop, textures[i]]))));
    groups.set(key, { names: Object.values(names), request });
    request.catch(() => groups.delete(key));
  }
  return groups.get(key).request;
}

// names: a list, or an object like { map: 'beach/sand_diff' }. Same shape comes back.
export const usePictures = (names) => use(loadGroup(names));
export const useSkyPictures = (name) => use(loadGroup(filesOf(name)));

// Downloads pictures before anything shows them.
export function preloadPictures(names) {
  names.flatMap(filesOf).forEach((name) => loadPicture(name).catch(() => {}));
}

// Frees the memory of every picture that isn't in `keep`.
export function forgetPictures(keep) {
  const kept = new Set(keep.flatMap(filesOf));
  for (const [key, { names }] of groups) if (!names.every((name) => kept.has(name))) groups.delete(key);
  for (const [name, request] of pictures) {
    if (kept.has(name)) continue;
    pictures.delete(name);
    request.then((texture) => {
      texture.dispose();
      texture.image.close();
    }, () => {});
  }
}

// The picture the right way up, for code that draws with it.
export function pictureCanvas(texture) {
  const { image } = texture;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(1, -1);
  ctx.drawImage(image, 0, -image.height);
  return canvas;
}
