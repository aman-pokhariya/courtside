// Downloads the MakeHuman files the players and the crowd are made from (all
// CC0 = free to use for anything):
//   node scripts/humans/fetch-sources.mjs <new empty folder>
// Afterwards the folder has data/ (base mesh, shape targets, bones, weights)
// and skins/ (skin photos).
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { KINDS, bodyRecipe } from './crowd/kinds.mjs';
import { NEUTRAL } from './headMap.mjs';
import { LEGENDS } from './legends.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: node scripts/humans/fetch-sources.mjs <new empty folder>');
const MAKEHUMAN = 'https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/';
const MPFB = 'https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data/';
const SKINS = 'https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip';
const PHOTOS = new Set(['young_darkskinned_male_diffuse', 'middleage_darkskinned_male_diffuse', 'young_lightskinned_male_diffuse2', 'middleage_lightskinned_male_diffuse', ...KINDS.map(({ photo }) => photo)]);

async function get(url, headers = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'asset-check', ...headers }, signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`${response.status} for ${url}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 3) throw error;
    }
  }
}
function save(name, bytes) {
  const file = path.join(out, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}

// ---- mesh, bones, weights and every shape target the recipes mention --------
const targets = new Set(Object.keys(NEUTRAL));
for (const recipe of [...Object.values(LEGENDS), ...KINDS.map(bodyRecipe)]) for (const name of Object.keys(recipe)) targets.add(name);
for (const name of ['ears/l-ear-trans-up', 'mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-upperlip-volume-incr']) targets.add(name); // used as maps
for (const race of ['african', 'caucasian']) {
  for (const name of ['eye-left-closure', 'eye-right-closure', 'mouth-corner-puller', 'eyebrows-left-down', 'eyebrows-right-down']) targets.add(`expression/units/${race}/${name}`);
}
for (const name of [...targets]) if (name.includes('/l-')) targets.add(name.replace('/l-', '/r-'));
const files = [
  ['data/3dobjs/base.obj', `${MAKEHUMAN}3dobjs/base.obj`],
  ...['rig.mixamo.json', 'weights.mixamo.json'].map((name) => [`data/rigs/standard/${name}`, `${MPFB}rigs/standard/${name}`]),
  ...[...targets].map((name) => [`data/targets/${name}.target`, `${MAKEHUMAN}targets/${name}.target`]),
];
const queue = [...files];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) {
    const [name, url] = queue.shift();
    save(name, await get(url));
  }
}));
console.log(`${files.length} mesh and shape files`);

// ---- the skin photos: only these few files out of the big zip -----------------
const range = (from, to) => get(SKINS, { Range: `bytes=${from}-${to}` });
const size = Number((await fetch(SKINS, { method: 'HEAD', headers: { 'User-Agent': 'asset-check' } })).headers.get('content-length'));
const tail = await range(size - 65558, size - 1);
const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); // the zip's table of contents
const listing = await range(tail.readUInt32LE(end + 16), tail.readUInt32LE(end + 16) + tail.readUInt32LE(end + 12) - 1);
for (let at = 0; at < listing.length && listing.readUInt32LE(at) === 0x02014b50;) {
  const [nameLength, extra, comment] = [28, 30, 32].map((o) => listing.readUInt16LE(at + o));
  const name = path.posix.basename(listing.toString('utf8', at + 46, at + 46 + nameLength), '.png');
  if (PHOTOS.has(name)) {
    const packed = listing.readUInt32LE(at + 20);
    const start = listing.readUInt32LE(at + 42);
    const entry = await range(start, start + 30 + nameLength + 1024 + packed);
    const from = 30 + entry.readUInt16LE(26) + entry.readUInt16LE(28);
    const bytes = entry.subarray(from, from + packed);
    save(`skins/${name}.png`, listing.readUInt16LE(at + 10) === 0 ? bytes : inflateRawSync(bytes));
    console.log(`${name}.png`);
  }
  at += 46 + nameLength + extra + comment;
}
