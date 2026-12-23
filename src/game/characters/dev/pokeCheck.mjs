// Dev and test helper: plays the real animations and counts the skin points
// that stick out of the clothes.
//   node src/game/characters/dev/pokeCheck.mjs [legend,...] [clip,...]
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { AnimationMixer, Group, Texture, Triangle, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { PLAYER_ANIMATIONS, preparePlayerClip } from '../../court/playerAnimations.js';
import { ROSTER } from '../roster.js';
import { dressInNode } from './loadForNode.mjs';

const PUBLIC = new URL('../../../../public', import.meta.url);
const SPEED = { idle: 0, walk: 1.5, jog: 3, run: 5, sprint: 7.5, jump: 2 };
const REACH = 0.045; // m: how far outside still counts
const TOLERANCE = 0.0015; // m
let clips = null;

export async function loadClips() {
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'NO_IMAGES', loadTexture: () => Promise.resolve(new Texture()) }));
  clips ??= Object.fromEntries(await Promise.all(PLAYER_ANIMATIONS.map(async ([name, url]) => {
    const bytes = await readFile(new URL(`.${url}`, `${PUBLIC}/`));
    return [name, await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')];
  })));
  return clips;
}

// Which triangle edges are the rim of a garment (used by one triangle only)?
function rimsOf(at, index) {
  const name = at.map((p) => p.toArray().map((v) => Math.round(v * 5000)).join());
  const edge = (i, j) => (name[i] < name[j] ? `${name[i]}|${name[j]}` : `${name[j]}|${name[i]}`);
  const uses = new Map();
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e += 1) {
    const k = edge(index[t + e], index[t + ((e + 1) % 3)]);
    uses.set(k, (uses.get(k) ?? 0) + 1);
  }
  const rims = new Uint8Array(index.length); // for the edge opposite each corner
  for (let t = 0; t < index.length; t += 3) for (let e = 0; e < 3; e += 1) rims[t + e] = uses.get(edge(index[t + ((e + 1) % 3)], index[t + ((e + 2) % 3)])) === 1 ? 1 : 0;
  return rims;
}

// Returns outside(point): metres outside (+) or inside (-) the fabric, or null
// when the point isn't near it or lies past its rim (that skin may show).
function surfaceOf({ at, normals }, index, rims, reach) {
  const cell = (v) => Math.floor(v / reach);
  const key = (x, y, z) => x * 73856093 + y * 19349663 + z * 83492791;
  const cells = new Map();
  const middle = new Vector3();
  for (let t = 0; t < index.length; t += 3) {
    const triangle = new Triangle(at[index[t]], at[index[t + 1]], at[index[t + 2]]);
    if (triangle.getArea() < 1e-9) continue;
    triangle.getMidpoint(middle);
    const k = key(cell(middle.x), cell(middle.y), cell(middle.z));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push([t, triangle]);
  }
  const spot = new Vector3();
  const nearest = new Vector3();
  const share = new Vector3();
  const out = new Vector3();
  return (p) => {
    let best = reach;
    let hit = null;
    const [x, y, z] = [cell(p.x), cell(p.y), cell(p.z)];
    for (let a = -1; a < 2; a += 1) for (let b = -1; b < 2; b += 1) for (let c = -1; c < 2; c += 1) {
      for (const item of cells.get(key(x + a, y + b, z + c)) ?? []) {
        item[1].closestPointToPoint(p, spot);
        const distance = spot.distanceTo(p);
        if (distance >= best) continue;
        best = distance;
        hit = item;
        nearest.copy(spot);
      }
    }
    if (!hit) return null;
    const [t, triangle] = hit;
    const weights = triangle.getBarycoord(nearest, share).toArray();
    if (weights.some((w, e) => rims[t + e] && w < 1e-3)) return null;
    out.set(0, 0, 0);
    weights.forEach((w, e) => out.addScaledVector(normals[index[t + e]], w));
    return Math.sign(spot.subVectors(p, nearest).dot(out)) * best;
  };
}

// Where the points of a mesh are right now, and which way they face.
function placed(mesh, only = null) {
  const { position } = mesh.geometry.attributes;
  const index = mesh.geometry.index.array;
  const at = new Array(position.count);
  for (const i of only ?? Array.from({ length: position.count }, (_, n) => n)) {
    at[i] = (mesh.isSkinnedMesh ? mesh.getVertexPosition(i, new Vector3()) : new Vector3().fromBufferAttribute(position, i)).applyMatrix4(mesh.matrixWorld);
  }
  if (only) return { at };
  const normals = at.map(() => new Vector3());
  const [ab, ac] = [new Vector3(), new Vector3()];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    ab.subVectors(at[b], at[a]).cross(ac.subVectors(at[c], at[a]));
    for (const i of [a, b, c]) normals[i].add(ab);
  }
  normals.forEach((n) => n.normalize());
  return { at, normals };
}

// Returns [{ clip, time, part, out, of, deepest }] for one legend.
export async function findPokes(legend, { names = ['idle', 'walk', 'run', 'sprint', 'jump'], seconds = 1.1, every = 6 } = {}) {
  const sources = await loadClips();
  const { scene, dressing } = await dressInNode(legend);
  const actor = new Group();
  actor.add(scene);
  actor.updateMatrixWorld(true);
  const body = dressing.parts.find((p) => p.name === 'legend-body');
  // Only skin that is covered while standing still counts.
  const drawn = [...new Set(body.geometry.index.array)];
  const still = placed(body);
  dressing.update(1 / 60);
  // (Shorts and socks: each leg on its own.)
  const covers = dressing.parts.filter((p) => /shorts|sleeve|socks|wristband/.test(p.name)).flatMap((mesh) => {
    const whole = mesh.geometry.index.array;
    const fabric = placed(mesh);
    const rim = rimsOf(fabric.at, whole);
    return (/shorts|socks/.test(mesh.name) ? [1, -1] : [0]).map((side) => {
      const mine = (x) => !side || x * side > -1e-4;
      const corners = [...whole.keys()].filter((i) => [0, 1, 2].every((k) => mine(fabric.at[whole[i - (i % 3) + k]].x)));
      const index = corners.map((i) => whole[i]);
      const rims = corners.map((i) => rim[i]);
      const outside = surfaceOf(fabric, index, rims, 0.09);
      return { mesh, index, rims, skin: drawn.filter((i) => mine(still.at[i].x) && (outside(still.at[i]) ?? 1) < 0.002) };
    }).map((cover, n, both) => ({ ...cover, other: both[1 - n] }));
  });
  const found = [];
  for (const name of names) {
    const mixer = new AnimationMixer(scene);
    mixer.clipAction(preparePlayerClip(sources[name].animations[0], name, scene, sources[name].scene)).play();
    let speed = 0;
    for (let f = 0; f <= seconds * 60; f += 1) {
      speed += ((SPEED[name] ?? 0) - speed) * 0.12;
      actor.position.z += speed / 60;
      if (name === 'jump') actor.position.y = Math.max(0, 3.1 * ((f / 60) % 1.1) - 4.9 * ((f / 60) % 1.1) ** 2);
      mixer.update(1 / 60);
      actor.updateMatrixWorld(true);
      dressing.update(1 / 60);
      if (f < 12 || f % every) continue;
      for (const { mesh, index, rims, skin, other } of covers) {
        if (!skin.length) continue;
        const fabric = placed(mesh);
        const outside = surfaceOf(fabric, index, rims, REACH);
        const { at } = placed(body, skin);
        let out = skin.map((i) => [i, outside(at[i])]).filter(([, h]) => h > TOLERANCE);
        // Skin that is inside the other leg of the shorts can't be seen.
        if (out.length && other) {
          const inOther = surfaceOf(fabric, other.index, other.rims, REACH);
          out = out.filter(([i]) => (inOther(at[i]) ?? 1) > 0);
        }
        found.push({ clip: name, time: f / 60, part: mesh.name.replace('legend-', ''), out: out.length, of: skin.length, deepest: Math.max(0, ...out.map(([, h]) => h)), points: out.map(([i]) => i) });
      }
    }
    mixer.stopAllAction();
    actor.position.y = 0;
  }
  dressing.dispose();
  return found;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [who, names] = [process.argv[2]?.split(','), process.argv[3]?.split(',')];
  for (const legend of ROSTER.filter((r) => !who || who.includes(r.id))) {
    const found = await findPokes(legend, names ? { names } : {});
    const parts = [...new Set(found.map((f) => f.part))];
    console.log(legend.id.padEnd(8), parts.map((part) => {
      const mine = found.filter((f) => f.part === part);
      const worst = mine.reduce((a, b) => (b.out > a.out ? b : a));
      return `${part}: worst ${worst.out}/${worst.of} points, ${(worst.deepest * 1000).toFixed(0)} mm (${worst.clip} ${worst.time.toFixed(2)} s), in ${mine.filter((f) => f.out).length} of ${mine.length} moments`;
    }).join('\n         '));
  }
}
