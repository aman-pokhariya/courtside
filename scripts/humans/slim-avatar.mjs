// Makes public/models/player.glb from the original avatar file:
//   node scripts/humans/slim-avatar.mjs <original player.glb>
// The game only uses its skeleton and its sneakers (the bodies come from
// build-geometry.mjs), so everything else is left out: 2.6 MB becomes 0.1 MB.
// The original is in the git history: git show 9ea547e:public/models/player.glb
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WINDOW = { x: 0.5, y: 0.25, size: 0.5 }; // where the sneakers live in the avatar's pictures
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

if (!process.argv[2]) throw new Error('usage: node scripts/humans/slim-avatar.mjs <original player.glb>');
const file = fs.readFileSync(process.argv[2]);
const jsonLength = file.readUInt32LE(12);
const source = JSON.parse(file.subarray(20, 20 + jsonLength));
const bin = file.subarray(20 + jsonLength + 8);
const viewBytes = (id) => {
  const { byteOffset = 0, byteLength } = source.bufferViews[id];
  return bin.subarray(byteOffset, byteOffset + byteLength);
};
const read = (id) => {
  const { componentType, type, count, bufferView, byteOffset = 0 } = source.accessors[id];
  const Type = TYPES[componentType];
  const size = SIZES[type];
  const bytes = viewBytes(bufferView);
  const stride = source.bufferViews[bufferView].byteStride ?? size * Type.BYTES_PER_ELEMENT;
  const out = new Type(count * size);
  for (let i = 0; i < count; i += 1) {
    const at = bytes.byteOffset + byteOffset + i * stride;
    out.set(new Type(bytes.buffer.slice(at, at + size * Type.BYTES_PER_ELEMENT)), i * size);
  }
  return out;
};

// ---- the triangles of the sneakers ------------------------------------------
const { attributes, indices } = source.meshes[0].primitives[0];
const uv = read(attributes.TEXCOORD_0);
const isShoe = (v) => uv[v * 2] >= WINDOW.x && uv[v * 2 + 1] >= WINDOW.y && uv[v * 2 + 1] < WINDOW.y + WINDOW.size;
const all = read(indices);
const ids = new Map();
const index = [];
for (let t = 0; t < all.length; t += 3) {
  const corners = [all[t], all[t + 1], all[t + 2]];
  if (!corners.every(isShoe)) continue;
  for (const v of corners) {
    if (!ids.has(v)) ids.set(v, ids.size);
    index.push(ids.get(v));
  }
}
const pick = (name, size, Type = Float32Array, change = (x) => x) => {
  const from = read(attributes[name]);
  return Type.from([...ids.keys()].flatMap((v) => Array.from(from.subarray(v * size, v * size + size), change)));
};
const position = pick('POSITION', 3);

// ---- their part of the two pictures, as .webp ---------------------------------
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'avatar-'));
const pictures = source.textures.map((texture, i) => {
  const [from, to] = [path.join(folder, `${i}.png`), path.join(folder, `${i}.webp`)];
  fs.writeFileSync(from, viewBytes(source.images[texture.source].bufferView));
  execFileSync('python', ['-I', '-c', `
import sys
from PIL import Image
image = Image.open(sys.argv[1]).convert('RGB')
w, h = image.size
x, y, size = (float(v) for v in sys.argv[3:6])
image.crop((round(x * w), round(y * h), round((x + size) * w), round((y + size) * h))).resize((512, 512), Image.LANCZOS).save(sys.argv[2], 'WEBP', quality=int(sys.argv[6]), method=6, use_sharp_yuv=True)
`, from, to, ...[WINDOW.x, WINDOW.y, WINDOW.size, i === 0 ? 92 : 88].map(String)]);
  return fs.readFileSync(to);
});
fs.rmSync(folder, { recursive: true });

// ---- write -----------------------------------------------------------------------
const chunks = [];
const bufferViews = [];
const accessors = [];
let length = 0;
const addView = (data) => {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
  const padding = Buffer.alloc((4 - (bytes.length % 4)) % 4);
  chunks.push(bytes, padding);
  length += bytes.length + padding.length;
  return bufferViews.length - 1;
};
const addAccessor = (data, componentType, type, more = {}) => {
  accessors.push({ bufferView: addView(data), componentType, type, count: data.length / SIZES[type], ...more });
  return accessors.length - 1;
};
const corner = (join) => [0, 1, 2].map((k) => position.filter((_, i) => i % 3 === k).reduce((a, b) => join(a, b)));
const primitive = {
  attributes: {
    POSITION: addAccessor(position, 5126, 'VEC3', { min: corner(Math.min), max: corner(Math.max) }),
    NORMAL: addAccessor(pick('NORMAL', 3), 5126, 'VEC3'),
    // the pictures now hold nothing but the sneakers
    TEXCOORD_0: addAccessor(pick('TEXCOORD_0', 2, Float32Array, (v, k) => (v - (k ? WINDOW.y : WINDOW.x)) / WINDOW.size), 5126, 'VEC2'),
    JOINTS_0: addAccessor(pick('JOINTS_0', 4, Uint8Array), 5121, 'VEC4'),
    WEIGHTS_0: addAccessor(pick('WEIGHTS_0', 4), 5126, 'VEC4'),
  },
  indices: addAccessor(Uint16Array.from(index), 5123, 'SCALAR'),
  material: 0,
};
const [skin] = source.skins;
const result = {
  asset: source.asset,
  extensionsUsed: ['EXT_texture_webp'],
  extensionsRequired: ['EXT_texture_webp'],
  scene: source.scene,
  scenes: source.scenes,
  nodes: source.nodes,
  meshes: [{ ...source.meshes[0], primitives: [primitive] }],
  skins: [{ ...skin, inverseBindMatrices: addAccessor(read(skin.inverseBindMatrices), 5126, 'MAT4') }],
  materials: [{ name: 'sneakers', normalTexture: { index: 0 }, pbrMetallicRoughness: { baseColorTexture: { index: 1 }, metallicFactor: 0, roughnessFactor: 1 } }],
  textures: source.textures.map(({ name }, i) => ({ name, sampler: 0, extensions: { EXT_texture_webp: { source: i } } })),
  images: pictures.map((picture) => ({ mimeType: 'image/webp', bufferView: addView(picture) })),
  samplers: [source.samplers?.[0] ?? {}],
  accessors,
  bufferViews,
};
result.buffers = [{ byteLength: length }];
let json = JSON.stringify(result);
json += ' '.repeat((4 - (Buffer.byteLength(json) % 4)) % 4);
const block = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32LE(data.length, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, data]);
};
const body = Buffer.concat([block('JSON', Buffer.from(json)), block('BIN\0', Buffer.concat(chunks))]);
const head = Buffer.alloc(12);
head.write('glTF', 0, 'latin1');
head.writeUInt32LE(2, 4);
head.writeUInt32LE(12 + body.length, 8);
const target = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/models/player.glb');
fs.writeFileSync(target, Buffer.concat([head, body]));

const heights = read(attributes.POSITION).filter((_, i) => i % 3 === 1);
console.log(`${ids.size} points, ${index.length / 3} triangles, pictures ${pictures.map((p) => p.length)} bytes, file ${12 + body.length} bytes`);
console.log('the original body, in its bind pose, stood from', heights.reduce((a, b) => Math.min(a, b)), 'to', heights.reduce((a, b) => Math.max(a, b)));
