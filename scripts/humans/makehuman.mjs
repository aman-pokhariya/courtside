// Reads the MakeHuman source files (all CC0): the base body, its shape
// targets ("wider jaw", "longer nose"...), the skeleton landmarks and the
// skin weights. No code from MakeHuman is used, only its data files.
// Everything is returned in metres, y up, the body facing +z.
import fs from 'node:fs';
import path from 'node:path';

const DM = 0.1; // MakeHuman works in decimetres

export function loadBase(dir) {
  const lines = fs.readFileSync(path.join(dir, '3dobjs/base.obj'), 'utf8').split('\n');
  const positions = [];
  const uvs = [];
  const groups = {};
  let group = null;
  for (const line of lines) {
    if (line.startsWith('v ')) {
      const [x, y, z] = line.slice(2).trim().split(/\s+/).map(Number);
      positions.push(x * DM, y * DM, z * DM);
    } else if (line.startsWith('vt ')) {
      const [u, v] = line.slice(3).trim().split(/\s+/).map(Number);
      uvs.push(u, 1 - v); // v from the top, like the picture files
    } else if (line.startsWith('g ')) {
      group = (groups[line.slice(2).trim()] ??= []);
    } else if (line.startsWith('f ')) {
      group.push(line.slice(2).trim().split(/\s+/).map((corner) => corner.split('/').slice(0, 2).map((n) => Number(n) - 1)));
    }
  }
  return { positions: Float64Array.from(positions), uvs: Float64Array.from(uvs), groups };
}

const targetCache = new Map();
export function loadTarget(dir, name) {
  const file = path.join(dir, 'targets', `${name}.target`);
  if (!targetCache.has(file)) {
    const index = [];
    const delta = [];
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line || line.startsWith('#')) continue;
      const [i, x, y, z] = line.trim().split(/\s+/).map(Number);
      index.push(i);
      delta.push(x * DM, y * DM, z * DM);
    }
    targetCache.set(file, { index, delta });
  }
  return targetCache.get(file);
}

// base + sum(weight * target). recipe: { 'nose/nose-hump-incr': 0.4, ... }
// "l-" targets are applied to both sides unless "r-" is listed too.
export function morph(base, dir, recipe) {
  const out = Float64Array.from(base.positions);
  const add = (name, weight) => {
    const { index, delta } = loadTarget(dir, name);
    for (let k = 0; k < index.length; k += 1) {
      const o = index[k] * 3;
      out[o] += delta[k * 3] * weight;
      out[o + 1] += delta[k * 3 + 1] * weight;
      out[o + 2] += delta[k * 3 + 2] * weight;
    }
  };
  for (const [name, weight] of Object.entries(recipe)) {
    if (!weight) continue;
    add(name, weight);
    if (/\/l-/.test(name) && recipe[name.replace('/l-', '/r-')] === undefined) add(name.replace('/l-', '/r-'), weight);
  }
  return out;
}

// Joint positions of the Mixamo-style rig on a (morphed) body.
export function loadRig(dir, base) {
  const rig = JSON.parse(fs.readFileSync(path.join(dir, 'rigs/standard/rig.mixamo.json'), 'utf8'));
  const cube = (name) => [...new Set(base.groups[name].flat().map((c) => c[0]))];
  const spot = (end) => (end.strategy === 'CUBE' ? cube(end.cube_name) : end.vertex_indices ?? [end.vertex_index]);
  const bones = {};
  for (const [name, bone] of Object.entries(rig.bones)) {
    bones[name.replace('mixamorig:', '')] = { head: spot(bone.head), tail: spot(bone.tail), parent: bone.parent?.replace('mixamorig:', '') ?? null };
  }
  const at = (positions, ids) => {
    const p = [0, 0, 0];
    for (const i of ids) for (let k = 0; k < 3; k += 1) p[k] += positions[i * 3 + k] / ids.length;
    return p;
  };
  return {
    bones,
    cube: (positions, name) => at(positions, cube(name)),
    joints: (positions) => Object.fromEntries(Object.entries(bones).map(([name, b]) => [name, { head: at(positions, b.head), tail: at(positions, b.tail) }])),
  };
}

export function loadWeights(dir) {
  const { weights } = JSON.parse(fs.readFileSync(path.join(dir, 'rigs/standard/weights.mixamo.json'), 'utf8'));
  const perVertex = new Map();
  for (const [bone, list] of Object.entries(weights)) {
    const name = bone.replace('mixamorig:', '');
    for (const [i, w] of list) {
      if (w <= 0) continue;
      if (!perVertex.has(i)) perVertex.set(i, []);
      perVertex.get(i).push([name, w]);
    }
  }
  // Some points (the wrists) don't add up to 1 in the file: make them.
  for (const list of perVertex.values()) {
    const total = list.reduce((sum, [, w]) => sum + w, 0);
    for (const pair of list) pair[1] /= total;
  }
  return perVertex;
}

// The game's own skeleton: bind-pose joint positions + the mesh, from a GLB.
export function loadAvatar(file) {
  const buffer = fs.readFileSync(file);
  const jsonLength = buffer.readUInt32LE(12);
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength));
  const bin = buffer.subarray(20 + jsonLength + 8);
  const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = (id) => {
    const a = json.accessors[id];
    const view = json.bufferViews[a.bufferView];
    const Type = TYPES[a.componentType];
    const size = SIZES[a.type];
    const start = bin.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = view.byteStride ?? size * Type.BYTES_PER_ELEMENT;
    const out = new Type(a.count * size);
    for (let i = 0; i < a.count; i += 1) {
      out.set(new Type(bin.buffer.slice(start + i * stride, start + i * stride + size * Type.BYTES_PER_ELEMENT)), i * size);
    }
    return out;
  };
  const skin = json.skins[0];
  const inverse = read(skin.inverseBindMatrices);
  const joints = {};
  const names = skin.joints.map((node, i) => {
    const m = inverse.subarray(i * 16, i * 16 + 16);
    const s2 = m[0] ** 2 + m[1] ** 2 + m[2] ** 2;
    const t = [m[12], m[13], m[14]];
    const { name } = json.nodes[node];
    joints[name] = [0, 1, 2].map((r) => -(m[r * 4] * t[0] + m[r * 4 + 1] * t[1] + m[r * 4 + 2] * t[2]) / s2);
    return name;
  });
  const primitive = json.meshes[0].primitives[0];
  return { names, joints, positions: read(primitive.attributes.POSITION), uvs: read(primitive.attributes.TEXCOORD_0), index: read(primitive.indices) };
}
