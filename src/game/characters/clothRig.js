// Connects the cloth solver (clothSim.js) to a legend's animated skeleton.
//
// A garment is built from a skinned geometry (the shorts, the lower jersey).
// Every frame:
//   1. CPU skinning: each vertex's animated position and normal, exactly the
//      formula the GPU uses for skinned meshes (sum of weight x bone matrix);
//   2. the solver moves the cloth particles around those targets (gravity,
//      inertia, air drag, collisions with the bones' capsules);
//   3. the result is written into an ordinary mesh, normals recomputed.
//
//   const garment = createClothGarment({ geometry, material, skeleton, bindMatrix, parent, maxDistance, drive });
//   garment.update(dt, colliderSet)     // after the animation has posed the bones
import * as THREE from 'three';
import { createClothSim } from './clothSim.js';

// Dev switch: ?nocloth=1 keeps the garments rigidly skinned (no simulation).
const NO_CLOTH = typeof window !== 'undefined' && new URLSearchParams(window.location?.search ?? '').has('nocloth');

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();

// geometry: positions in the parent's space at bind time, with skinIndex /
// skinWeight for `skeleton`. bindMatrix: parent's world matrix at bind time.
// maxDistance / drive / backstop / panel: one value per vertex (see clothSim.js).
export function createClothGarment({
  name,
  geometry,
  material,
  skeleton,
  bindMatrix,
  parent,
  maxDistance,
  drive,
  backstop = null,
  panel = null,
  sim: simOptions = {},
}) {
  const count = geometry.attributes.position.count;
  // Copied through getComponent so normalised integer weights work too.
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  for (let i = 0; i < count; i += 1) {
    for (let k = 0; k < 4; k += 1) {
      skinIndex[i * 4 + k] = geometry.attributes.skinIndex.getComponent(i, k);
      skinWeight[i * 4 + k] = geometry.attributes.skinWeight.getComponent(i, k);
    }
  }
  const restPosition = geometry.attributes.position.array;
  const restNormal = geometry.attributes.normal?.array ?? null;
  const index = geometry.index ? geometry.index.array : Uint32Array.from({ length: count }, (_, i) => i);

  // Bind-space points in world units of the bind moment: bindMatrix x position.
  const bindPos = new Float32Array(count * 3);
  const bindNrm = new Float32Array(count * 3);
  const p = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  const normalBind = new THREE.Matrix3().getNormalMatrix(bindMatrix);
  for (let i = 0; i < count; i += 1) {
    p.fromArray(restPosition, i * 3).applyMatrix4(bindMatrix).toArray(bindPos, i * 3);
    if (restNormal) nrm.fromArray(restNormal, i * 3).applyMatrix3(normalBind).normalize().toArray(bindNrm, i * 3);
  }

  // Bones this garment uses, and a slot for each one's skinning matrix.
  const used = [...new Set(Array.from(skinIndex).filter((_, k) => skinWeight[k] > 0))].sort((a, b) => a - b);
  const slot = new Int32Array(skeleton.bones.length).fill(-1);
  used.forEach((bone, k) => { slot[bone] = k; });
  const matrices = new Float32Array(used.length * 16);

  const targets = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);

  function skin() {
    used.forEach((bone, k) => {
      _m.multiplyMatrices(skeleton.bones[bone].matrixWorld, skeleton.boneInverses[bone]);
      matrices.set(_m.elements, k * 16);
    });
    for (let i = 0; i < count; i += 1) {
      const bx = bindPos[i * 3];
      const by = bindPos[i * 3 + 1];
      const bz = bindPos[i * 3 + 2];
      const nx0 = bindNrm[i * 3];
      const ny0 = bindNrm[i * 3 + 1];
      const nz0 = bindNrm[i * 3 + 2];
      let x = 0;
      let y = 0;
      let z = 0;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      for (let k = 0; k < 4; k += 1) {
        const w = skinWeight[i * 4 + k];
        if (w <= 0) continue;
        const e = slot[skinIndex[i * 4 + k]] * 16;
        if (e < 0) continue;
        const m = matrices;
        x += w * (m[e] * bx + m[e + 4] * by + m[e + 8] * bz + m[e + 12]);
        y += w * (m[e + 1] * bx + m[e + 5] * by + m[e + 9] * bz + m[e + 13]);
        z += w * (m[e + 2] * bx + m[e + 6] * by + m[e + 10] * bz + m[e + 14]);
        nx += w * (m[e] * nx0 + m[e + 4] * ny0 + m[e + 8] * nz0);
        ny += w * (m[e + 1] * nx0 + m[e + 5] * ny0 + m[e + 9] * nz0);
        nz += w * (m[e + 2] * nx0 + m[e + 6] * ny0 + m[e + 10] * nz0);
      }
      targets[i * 3] = x;
      targets[i * 3 + 1] = y;
      targets[i * 3 + 2] = z;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      normals[i * 3] = nx / l;
      normals[i * 3 + 1] = ny / l;
      normals[i * 3 + 2] = nz / l;
    }
  }

  // Rest shape = the garment on today's (reshaped) skeleton in its rest pose.
  parent.updateWorldMatrix(true, false);
  skeleton.bones.forEach((bone) => bone.updateWorldMatrix(false, false));
  skin();
  const restScale = parent.matrixWorld.getMaxScaleOnAxis() || 1;
  const sim = createClothSim({ rest: Float32Array.from(targets), triangles: index, maxDistance, drive, backstop, facing: Float32Array.from(normals), panel, ...simOptions });
  // The same rest shape in the parent's space, for fitting other clothes to it.
  const restLocal = Float32Array.from(targets);
  _inv.copy(parent.matrixWorld).invert();
  for (let i = 0; i < count; i += 1) p.fromArray(targets, i * 3).applyMatrix4(_inv).toArray(restLocal, i * 3);

  // The drawn mesh: positions/normals rewritten every frame, in parent space.
  const drawn = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(restPosition), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(restNormal ?? count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  drawn.setAttribute('position', position);
  drawn.setAttribute('normal', normal);
  if (geometry.attributes.uv) drawn.setAttribute('uv', geometry.attributes.uv.clone());
  drawn.setIndex(Array.from(index));
  drawn.computeBoundingSphere();
  const mesh = new THREE.Mesh(drawn, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.legendPart = true;
  mesh.userData.cloth = true;
  parent.add(mesh);

  const welds = sim.welds;
  const faceNormals = new Float32Array(count * 3);
  function writeMesh() {
    _inv.copy(mesh.matrixWorld).invert();
    const e = _inv.elements;
    const src = sim.positions;
    const dst = position.array;
    for (let i = 0; i < count; i += 1) {
      const x = src[i * 3];
      const y = src[i * 3 + 1];
      const z = src[i * 3 + 2];
      dst[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      dst[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      dst[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    // Smooth normals (area weighted), shared across seams.
    faceNormals.fill(0);
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3;
      const b = index[t + 1] * 3;
      const c = index[t + 2] * 3;
      const e1x = dst[b] - dst[a];
      const e1y = dst[b + 1] - dst[a + 1];
      const e1z = dst[b + 2] - dst[a + 2];
      const e2x = dst[c] - dst[a];
      const e2y = dst[c + 1] - dst[a + 1];
      const e2z = dst[c + 2] - dst[a + 2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      faceNormals[a] += nx;
      faceNormals[a + 1] += ny;
      faceNormals[a + 2] += nz;
      faceNormals[b] += nx;
      faceNormals[b + 1] += ny;
      faceNormals[b + 2] += nz;
      faceNormals[c] += nx;
      faceNormals[c + 1] += ny;
      faceNormals[c + 2] += nz;
    }
    for (const group of welds) {
      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (const v of group) {
        sx += faceNormals[v * 3];
        sy += faceNormals[v * 3 + 1];
        sz += faceNormals[v * 3 + 2];
      }
      for (const v of group) {
        faceNormals[v * 3] = sx;
        faceNormals[v * 3 + 1] = sy;
        faceNormals[v * 3 + 2] = sz;
      }
    }
    const out = normal.array;
    for (let i = 0; i < count; i += 1) {
      let x = faceNormals[i * 3];
      let y = faceNormals[i * 3 + 1];
      let z = faceNormals[i * 3 + 2];
      if (restNormal && maxDistance[i] <= 1e-6) {
        // Sewn-on points shade exactly like the skinned mesh they are sewn to.
        const nx = normals[i * 3];
        const ny = normals[i * 3 + 1];
        const nz = normals[i * 3 + 2];
        x = e[0] * nx + e[4] * ny + e[8] * nz;
        y = e[1] * nx + e[5] * ny + e[9] * nz;
        z = e[2] * nx + e[6] * ny + e[10] * nz;
      }
      const l = Math.sqrt(x * x + y * y + z * z);
      if (l > 1e-12) {
        out[i * 3] = x / l;
        out[i * 3 + 1] = y / l;
        out[i * 3 + 2] = z / l;
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  let lastRatio = 1;
  return {
    mesh,
    sim,
    restLocal,
    // Call after the bones (and the mesh's parents) have current world matrices.
    update(dt, colliderSet = null, wind = null) {
      skin();
      const ratio = (parent.matrixWorld.getMaxScaleOnAxis() || 1) / restScale;
      if (Math.abs(ratio - lastRatio) > 1e-4) {
        sim.setScale(ratio);
        lastRatio = ratio;
      }
      if (NO_CLOTH) sim.reset(targets);
      else sim.step(dt, targets, { colliders: colliderSet?.update(), worn: colliderSet?.worn, normals, wind });
      writeMesh();
    },
    // How far (metres) the cloth is from its animated shape right now.
    largestOffset() {
      let max = 0;
      for (let i = 0; i < targets.length; i += 3) {
        max = Math.max(max, Math.hypot(sim.positions[i] - targets[i], sim.positions[i + 1] - targets[i + 1], sim.positions[i + 2] - targets[i + 2]));
      }
      return max;
    },
    dispose() {
      mesh.removeFromParent();
      drawn.dispose();
    },
  };
}

// World-space tapered capsules for the solver, rebuilt every frame from bones.
// specs: [{ from: Bone, to: Bone, ra, rb, start?, extend?, by? }] (radii in
// model metres; start: begin at this share of the bone; extend: also reach this
// share of the bone length past `to`; by: see worn.by in clothSim.js).
export function createColliderSet(specs, scaleSource) {
  const out = new Float32Array(specs.length * 8);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const restScale = scaleSource.matrixWorld.getMaxScaleOnAxis() || 1;
  // How each limb has turned since the rest pose (now).
  const worn = specs.some((spec) => spec.by) ? { by: specs.map((spec) => spec.by ?? null), turns: new Float32Array(specs.length * 9) } : null;
  const unturned = specs.map((spec) => new THREE.Matrix4().extractRotation(spec.from.matrixWorld).invert());
  const turned = new THREE.Matrix3();
  return {
    specs,
    worn,
    update() {
      const ratio = (scaleSource.matrixWorld.getMaxScaleOnAxis() || 1) / restScale;
      specs.forEach((spec, k) => {
        a.setFromMatrixPosition(spec.from.matrixWorld);
        b.setFromMatrixPosition(spec.to.matrixWorld);
        if (spec.extend) b.lerp(a, -spec.extend);
        if (spec.start) a.lerp(b, spec.start);
        out[k * 8] = a.x;
        out[k * 8 + 1] = a.y;
        out[k * 8 + 2] = a.z;
        out[k * 8 + 3] = spec.ra * ratio;
        out[k * 8 + 4] = b.x;
        out[k * 8 + 5] = b.y;
        out[k * 8 + 6] = b.z;
        out[k * 8 + 7] = spec.rb * ratio;
        if (spec.by) turned.setFromMatrix4(_m.extractRotation(spec.from.matrixWorld).multiply(unturned[k])).toArray(worn.turns, k * 9);
      });
      return out;
    },
  };
}
