// Splits a sky photo (.hdr) into two ordinary 8-bit pictures, for shrink.py:
//   the photo   every colour up to white
//   the glow    how many times brighter than white a spot really is, from 1 to
//               16000 times (the sun). src/game/loading/Sky.jsx undoes this.
// node read-hdr.mjs in.hdr out-folder     -> photo.rgb, glow.grey, size.json
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const GLOW_STOPS = 14; // 2^14 = 16384 times white; also in src/game/loading/Sky.jsx

const [file, out] = process.argv.slice(2);
const bytes = readFileSync(file);
const loader = new HDRLoader();
loader.setDataType(THREE.FloatType);
const { data, width, height } = loader.parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const photo = Buffer.alloc(width * height * 3);
const glow = Buffer.alloc(width * height);
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
for (let i = 0; i < width * height; i += 1) {
  // Divide by the brightest channel, so bright spots keep their colour.
  const times = Math.max(1, data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  for (let c = 0; c < 3; c += 1) photo[i * 3 + c] = Math.round(255 * toSrgb(Math.max(0, data[i * 4 + c]) / times));
  glow[i] = Math.round(255 * Math.sqrt(Math.min(1, Math.log2(times) / GLOW_STOPS))); // the root: finer steps for clouds than for the sun
}
writeFileSync(path.join(out, 'photo.rgb'), photo);
writeFileSync(path.join(out, 'glow.grey'), glow);
writeFileSync(path.join(out, 'size.json'), JSON.stringify({ width, height }));
