// Clothes made in code and fitted to the legend's real body: basketball
// shorts, socks, arm sleeves, knee sleeves and wristbands.
//
// Everything is built in the skeleton's (already reshaped) rest pose and is
// bound to the SAME bones as the body, so it bends exactly with the animation.
// Each piece is a "tube": a stack of rings around a centre line. Ring angle
// theta: 0 = outer side, PI/2 = front, PI = inner side, 3PI/2 = back.
import * as THREE from 'three';
import { createFinder } from './nearest.js';

const TAU = Math.PI * 2;
const { lerp } = THREE.MathUtils;

export function smoothstep(edge0, edge1, x) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// A poly-line through joint positions, measured in metres from the first one.
// Positions before the start / past the end are extrapolated along the ends.
export function createChain(points) {
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  const segmentAt = (d) => {
    let i = 1;
    while (i < points.length - 1 && d > lengths[i]) i += 1;
    return i;
  };
  const direction = (i, target) => target.subVectors(points[i], points[i - 1]).normalize();
  const tmp = new THREE.Vector3();
  const dir = new THREE.Vector3();
  return {
    lengths,
    total: lengths.at(-1),
    position(d, target = new THREE.Vector3()) {
      const i = segmentAt(d);
      const k = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
      return target.copy(points[i - 1]).lerp(points[i], k);
    },
    // How far along the chain (metres) a point sits.
    along(p) {
      let best = Infinity;
      let d = 0;
      for (let i = 1; i < points.length; i += 1) {
        const length = lengths[i] - lengths[i - 1];
        let t = tmp.subVectors(p, points[i - 1]).dot(direction(i, dir));
        if (i > 1) t = Math.max(0, t);
        if (i < points.length - 1) t = Math.min(length, t);
        const gap = tmp.addScaledVector(dir, -t).length();
        if (gap >= best) continue;
        best = gap;
        d = lengths[i - 1] + t;
      }
      return d;
    },
    // Tangent blended smoothly across joints (blend = metres either side).
    tangent(d, target = new THREE.Vector3(), blend = 0.06) {
      const i = segmentAt(d);
      direction(i, target);
      if (i > 1 && d < lengths[i - 1] + blend) {
        const w = 0.5 - (0.5 * (d - lengths[i - 1])) / blend;
        target.lerp(direction(i - 1, tmp), Math.max(0, w));
      }
      if (i < points.length - 1 && d > lengths[i] - blend) {
        const w = 0.5 - (0.5 * (lengths[i] - d)) / blend;
        target.lerp(direction(i + 1, tmp), Math.max(0, w));
      }
      return target.normalize();
    },
  };
}

// A frame around a tangent: side points to `outward` (e.g. +X for the left
// leg), front points to +Z (the avatar faces +Z).
export function ringFrame(tangent, outward, sideTarget = new THREE.Vector3(), frontTarget = new THREE.Vector3()) {
  frontTarget.set(0, 0, 1).addScaledVector(tangent, -tangent.z);
  if (frontTarget.lengthSq() < 1e-6) frontTarget.set(0, 1, 0).addScaledVector(tangent, -tangent.y);
  frontTarget.normalize();
  sideTarget.copy(outward).addScaledVector(tangent, -outward.dot(tangent));
  sideTarget.addScaledVector(frontTarget, -sideTarget.dot(frontTarget));
  if (sideTarget.lengthSq() < 1e-6) sideTarget.crossVectors(frontTarget, tangent);
  sideTarget.normalize();
  return { side: sideTarget, front: frontTarget };
}

function normalizeInfluences(list) {
  const merged = new Map();
  for (const [bone, weight] of list) {
    if (bone < 0 || !(weight > 1e-4)) continue;
    merged.set(bone, (merged.get(bone) ?? 0) + weight);
  }
  const sorted = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const total = sorted.reduce((sum, [, w]) => sum + w, 0) || 1;
  while (sorted.length < 4) sorted.push([0, 0]);
  return sorted.map(([bone, w]) => [bone, w / total]);
}

function flipWinding(geometry) {
  const flipped = Array.from(geometry.index.array);
  for (let i = 0; i < flipped.length; i += 3) {
    const t = flipped[i + 1];
    flipped[i + 1] = flipped[i + 2];
    flipped[i + 2] = t;
  }
  geometry.setIndex(flipped);
  geometry.computeVertexNormals();
}

// rings: [{ points: Vector3[] (same count each ring; the first point is NOT
//           repeated at the end), v, influences: [[bone, w], ...] for the whole
//           ring, or one such list per point }]
// options: uv(ringIndex, column, columns) -> [u, v]; closeStart / closeEnd
//          (fan caps); seam (duplicate the first column so u can run 0..1;
//          normals are welded across it).
export function buildRingGeometry(rings, { uv = null, closeStart = false, closeEnd = false, seam = true } = {}) {
  const count = rings[0].points.length;
  const columns = seam ? count + 1 : count;
  const positions = [];
  const uvs = [];
  const skinIndex = [];
  const skinWeight = [];
  rings.forEach((ring, r) => {
    const perPoint = Array.isArray(ring.influences[0]?.[0]);
    for (let c = 0; c < columns; c += 1) {
      const p = ring.points[c % count];
      positions.push(p.x, p.y, p.z);
      const [u, v] = uv ? uv(r, c, columns) : [c / count, ring.v ?? r / (rings.length - 1)];
      uvs.push(u, v);
      for (const [bone, weight] of normalizeInfluences(perPoint ? ring.influences[c % count] : ring.influences)) {
        skinIndex.push(bone);
        skinWeight.push(weight);
      }
    }
  });

  const index = [];
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let c = 0; c < (seam ? columns - 1 : columns); c += 1) {
      const c2 = (c + 1) % columns;
      const a = r * columns + c;
      const b = r * columns + c2;
      const d = (r + 1) * columns + c;
      const e = (r + 1) * columns + c2;
      index.push(a, d, b, b, d, e);
    }
  }

  const addCap = (ringIndex, flip) => {
    const ring = rings[ringIndex];
    const centre = new THREE.Vector3();
    ring.points.forEach((p) => centre.add(p));
    centre.multiplyScalar(1 / count);
    const centreIndex = positions.length / 3;
    positions.push(centre.x, centre.y, centre.z);
    uvs.push(uvs[ringIndex * columns * 2], uvs[ringIndex * columns * 2 + 1]);
    for (let k = 0; k < 4; k += 1) {
      skinIndex.push(skinIndex[ringIndex * columns * 4 + k]);
      skinWeight.push(skinWeight[ringIndex * columns * 4 + k]);
    }
    for (let c = 0; c < count; c += 1) {
      const a = ringIndex * columns + c;
      const b = ringIndex * columns + ((c + 1) % count);
      if (flip) index.push(centreIndex, a, b);
      else index.push(centreIndex, b, a);
    }
  };
  if (closeStart) addCap(0, false);
  if (closeEnd) addCap(rings.length - 1, true);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  // Outside faces must face outward: compare a mid-ring normal with the
  // direction from that ring's centre.
  const midRing = Math.floor(rings.length / 2);
  const centre = new THREE.Vector3();
  rings[midRing].points.forEach((p) => centre.add(p));
  centre.multiplyScalar(1 / count);
  let score = 0;
  const n = new THREE.Vector3();
  const o = new THREE.Vector3();
  for (let c = 0; c < count; c += 1) {
    const probe = midRing * columns + c;
    n.fromBufferAttribute(geometry.attributes.normal, probe);
    o.fromBufferAttribute(geometry.attributes.position, probe).sub(centre);
    score += n.dot(o);
  }
  if (score < 0) flipWinding(geometry);
  if (seam) weldSeamNormals(geometry, rings.length, columns);
  geometry.computeBoundingSphere();
  return geometry;
}

function weldSeamNormals(geometry, ringCount, columns) {
  const normal = geometry.attributes.normal;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  for (let r = 0; r < ringCount; r += 1) {
    const first = r * columns;
    const last = r * columns + columns - 1;
    a.fromBufferAttribute(normal, first);
    b.fromBufferAttribute(normal, last);
    a.add(b).normalize();
    normal.setXYZ(first, a.x, a.y, a.z);
    normal.setXYZ(last, a.x, a.y, a.z);
  }
  normal.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Fitting clothes to the real body.

// A skinned mesh's points in the skeleton's current pose: [{ index, p }].
export function sampleSurface(mesh) {
  const points = [];
  mesh.updateMatrixWorld(true);
  for (let i = 0; i < mesh.geometry.attributes.position.count; i += 1) points.push({ index: i, p: mesh.getVertexPosition(i, new THREE.Vector3()) });
  return points;
}

// For points within `halfWidth` of a ring's plane: the furthest distance from
// the centre line in each of `bins` directions (empty bins are filled from
// their neighbours, then smoothed). Returns radius(theta).
export function fitRing(points, centre, tangent, side, front, halfWidth, { bins = 24, fallback = 0.05, maxRadius = 0.3 } = {}) {
  const radii = new Array(bins).fill(0);
  const rel = new THREE.Vector3();
  for (const { p } of points) {
    rel.subVectors(p, centre);
    if (Math.abs(rel.dot(tangent)) > halfWidth) continue;
    const x = rel.dot(side);
    const z = rel.dot(front);
    const r = Math.hypot(x, z);
    if (r > maxRadius) continue;
    let theta = Math.atan2(z, x);
    if (theta < 0) theta += TAU;
    const bin = Math.floor((theta / TAU) * bins) % bins;
    radii[bin] = Math.max(radii[bin], r);
  }
  return radii.some((r) => r > 0) ? closeRing(radii) : () => fallback;
}

// Fills empty directions from their neighbours, smooths a little, and returns
// radius(theta).
function closeRing(radii) {
  const bins = radii.length;
  for (let pass = 0; pass < bins; pass += 1) {
    let holes = 0;
    for (let i = 0; i < bins; i += 1) {
      if (radii[i] > 0) continue;
      holes += 1;
      const prev = radii[(i + bins - 1) % bins];
      const next = radii[(i + 1) % bins];
      if (prev > 0 || next > 0) radii[i] = prev > 0 && next > 0 ? (prev + next) / 2 : Math.max(prev, next);
    }
    if (!holes) break;
  }
  const smooth = radii.map((r, i) => 0.25 * radii[(i + bins - 1) % bins] + 0.5 * r + 0.25 * radii[(i + 1) % bins]);
  return (theta) => {
    let t = ((theta % TAU) + TAU) % TAU;
    t = (t / TAU) * bins - 0.5;
    const i0 = Math.floor(t);
    const k = t - i0;
    const a = smooth[((i0 % bins) + bins) % bins];
    const b = smooth[(((i0 + 1) % bins) + bins) % bins];
    return a + (b - a) * k;
  };
}

// Finds the bone weights of the nearest body point (weight transfer), so a piece
// of clothing bends exactly like the skin under it. points: sampleSurface()
function createWeightFinder(points, geometry) {
  const closest = createFinder(points.map(({ p }) => p));
  const { skinIndex, skinWeight } = geometry.attributes;
  return ({ x, y, z }) => {
    const best = closest(x, y, z);
    if (best < 0) return [[0, 1]];
    const { index } = points[best];
    const out = [];
    for (let k = 0; k < 4; k += 1) {
      const w = skinWeight.getComponent(index, k);
      if (w > 1e-4) out.push([skinIndex.getComponent(index, k), w]);
    }
    return out.length ? out : [[0, 1]];
  };
}

function distances(start, end, step) {
  const count = Math.max(2, Math.ceil(Math.abs(end - start) / step) + 1);
  return Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1));
}

// ---------------------------------------------------------------------------
// Limbs. The outline of a real arm or leg: the skin is sliced every 2 cm along
// the bones. Sleeves, bands and socks are tubes a few millimetres outside of
// it; the shorts use it to know how much room the thighs need.
// joints: [hip, knee, ankle] or [shoulder, elbow, wrist] (Vector3), side: the
// direction of ring angle 0, corners: x, y, z of all skin points in a row,
// triangles: three point numbers for each triangle of this limb.
export function measureLimb({ joints, side: outward, corners, triangles, step = 0.02, maxRadius = 0.16, fallback = 0.05, bins = 32 }) {
  const chain = createChain(joints);
  const upper = chain.lengths[1];
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const front = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const place = (d) => {
    chain.tangent(d, tangent);
    ringFrame(tangent, outward, side, front);
    chain.position(d, centre);
  };
  const rel = new THREE.Vector3();
  const slice = () => {
    const { x: cx, y: cy, z: cz } = centre;
    const { x: tx, y: ty, z: tz } = tangent;
    const above = (i) => (corners[i * 3] - cx) * tx + (corners[i * 3 + 1] - cy) * ty + (corners[i * 3 + 2] - cz) * tz;
    const radii = new Array(bins).fill(0);
    let hits = 0;
    const add = (x, z) => {
      const r = Math.hypot(x, z);
      if (r > maxRadius) return;
      const bin = Math.floor(((Math.atan2(z, x) + TAU) / TAU) * bins) % bins;
      radii[bin] = Math.max(radii[bin], r);
      hits += 1;
    };
    for (let n = 0; n < triangles.length; n += 3) {
      const a = above(triangles[n]);
      const b = above(triangles[n + 1]);
      const c = above(triangles[n + 2]);
      if (a > 0 === b > 0 && b > 0 === c > 0) continue;
      const at = [a, b, c];
      const triangle = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(corners, triangles[n + k] * 3));
      const cut = [];
      for (let e = 0; e < 3; e += 1) {
        const f = (e + 1) % 3;
        if ((at[e] > 0) === (at[f] > 0)) continue;
        rel.copy(triangle[e]).lerp(triangle[f], at[e] / (at[e] - at[f])).sub(centre);
        cut.push([rel.dot(side), rel.dot(front)]);
      }
      for (let k = 0; k <= 5; k += 1) add(lerp(cut[0][0], cut[1][0], k / 5), lerp(cut[0][1], cut[1][1], k / 5));
    }
    return hits > bins ? closeRing(radii) : null;
  };
  const rings = new Map(); // ring number -> radius(theta), or null where there is no skin
  const ringAt = (n) => {
    if (!rings.has(n)) {
      place(n * step);
      rings.set(n, slice());
    }
    return rings.get(n);
  };
  // The closest ring that has skin on it, looking along the limb first.
  const nearest = (n) => {
    for (let k = 0; k < 40; k += 1) for (const m of [n + k, n - k]) if (m * step > -0.1 && m * step < chain.total + 0.12 && ringAt(m)) return ringAt(m);
    return () => fallback;
  };
  const radiusAt = (d, theta) => {
    const n = d / step;
    const n0 = Math.floor(n);
    return lerp(nearest(n0)(theta), nearest(n0 + 1)(theta), n - n0);
  };
  return {
    chain,
    thighLength: upper,
    shinLength: chain.total - upper,
    profileAt(d) {
      return {
        rx: Math.max(radiusAt(d, 0), radiusAt(d, Math.PI)),
        rz: Math.max(radiusAt(d, Math.PI / 2), radiusAt(d, -Math.PI / 2)),
      };
    },
    radiusAt,
    // Ring of points at distance d along the limb, `extra` metres off the skin.
    ringAt(d, segments, extra) {
      const radii = Array.from({ length: segments }, (_, i) => radiusAt(d, (i / segments) * TAU) + extra);
      place(d);
      return radii.map((r, i) => {
        const theta = (i / segments) * TAU;
        return centre.clone().addScaledVector(side, Math.cos(theta) * r).addScaledVector(front, Math.sin(theta) * r);
      });
    },
    thigh: (t) => t * upper,
    shin: (t) => upper + t * (chain.total - upper),
  };
}

// A tube of fabric around a measured limb, bending with the skin under it.
// from / to: metres along the limb; extra: metres off the skin, or a function
// (0..1 along the tube, metres from its start) -> metres; weights: the body's geometry.
export function buildLimbTube({ limb, points, weights, from, to, extra = 0.003, segments = 24, step = 0.014 }) {
  const list = distances(from, to, step);
  const weightsAt = createWeightFinder(points, weights);
  const rings = list.map((d, r) => {
    const f = list.length > 1 ? r / (list.length - 1) : 0;
    const ring = limb.ringAt(d, segments, typeof extra === 'function' ? extra(f, d - from) : extra);
    return { points: ring, influences: ring.map(weightsAt), v: f };
  });
  return buildRingGeometry(rings, { uv: (r, c, columns) => [c / (columns - 1), rings[r].v], seam: true });
}

// ---------------------------------------------------------------------------
// Shorts: one geometry for both legs. Above the crotch each half is a "D"
// (outer arc + a flat inner wall on the centre plane); below it each half
// opens into its own loose leg tube. u: left leg 0..0.5, right leg 0.5..1
// (0 = back centre, 0.125 = outer side, 0.25 = front centre, 0.25..0.5 inner).
// v: 0 at the waistband top, 1 at the hem.
// Takes about 20 ms, so it is made in steps (steps.js).
export function* shortsSteps({
  legs, // { left: shape, right: shape }
  bones, // { hips, spine, leftUpLeg, rightUpLeg }
  waistY,
  waistCentreZ,
  waistRadius, // phi -> metres; phi around +Y: 0 = +X (left), PI/2 = front
  hipRadius,
  hipY,
  crotchY,
  hemY,
  looseness,
  outerSegments = 20,
  innerSegments = 10,
}) {
  const waistTop = waistY + 0.006;
  // The very top ring is a rolled lip that tucks in against the jersey, so
  // the waistband never shows a flat shelf.
  const lipTop = waistTop + 0.0045;
  const levels = [lipTop];
  const addLevels = (from, to, step) => distances(from, to, step).forEach((y) => {
    if (!levels.length || Math.abs(levels.at(-1) - y) > 0.004) levels.push(y);
  });
  addLevels(waistTop, crotchY + 0.06, 0.02);
  addLevels(crotchY + 0.06, crotchY - 0.08, 0.015);
  addLevels(crotchY - 0.08, hemY, 0.028);

  // How far out (from the waist centre, at angle phi) either thigh reaches at
  // every level, so the shorts always cover the legs.
  const reach = new Map();
  for (const y of levels) {
    const radii = new Array(32).fill(0);
    for (const leg of [legs.left, legs.right]) {
      const hip = leg.chain.position(0, new THREE.Vector3());
      const knee = leg.chain.position(leg.thighLength, new THREE.Vector3());
      const along = THREE.MathUtils.clamp(((hip.y - y) / (hip.y - knee.y)) * leg.thighLength, 0, leg.thighLength);
      for (const p of leg.ringAt(along, 48, 0)) {
        const bin = Math.floor(((Math.atan2(p.z - waistCentreZ, p.x) + TAU) / TAU) * 32) % 32;
        radii[bin] = Math.max(radii[bin], Math.hypot(p.x, p.z - waistCentreZ));
      }
    }
    reach.set(y, closeRing(radii));
    yield;
  }

  const halves = [];
  for (const { sign, shape, upLeg, u0 } of [
    { sign: 1, shape: legs.left, upLeg: bones.leftUpLeg, u0: 0 },
    { sign: -1, shape: legs.right, upLeg: bones.rightUpLeg, u0: 0.5 },
  ]) {
    const hipJoint = shape.chain.position(0, new THREE.Vector3());
    const kneeJoint = shape.chain.position(shape.thighLength, new THREE.Vector3());
    const thighCentreAt = (y) => hipJoint.clone().lerp(kneeJoint, (hipJoint.y - y) / (hipJoint.y - kneeJoint.y));
    const frontR = (blend) => THREE.MathUtils.lerp(waistRadius(Math.PI / 2), hipRadius(Math.PI / 2), blend);
    const backR = (blend) => THREE.MathUtils.lerp(waistRadius(-Math.PI / 2), hipRadius(-Math.PI / 2), blend);

    const rings = levels.map((y) => {
      const open = smoothstep(crotchY + 0.05, crotchY - 0.065, y); // 0 = D shape, 1 = leg tube
      // The elastic band (top ~3 cm) keeps the waist size; below it the
      // shorts flare over the hips, and only under the hip joint do they
      // have to make room for the thighs (whose tops tuck in, see ringAt).
      const hipBlend = smoothstep(waistY - 0.03, hipY, y);
      const cover = smoothstep(waistY - 0.035, hipJoint.y - 0.03, y);
      const lip = smoothstep(waistTop, lipTop, y);
      const legCentre = thighCentreAt(y);
      const along = Math.min(Math.max(0, legCentre.distanceTo(hipJoint)), shape.thighLength);
      const thighReach = reach.get(y);
      const drop = smoothstep(crotchY, hemY, y);
      // Each leg of the shorts: the thigh's own outline, half rounded off, plus
      // the slack. Loose fabric hangs, so it hardly narrows toward the knee.
      const outline = (theta) => shape.radiusAt(along, theta);
      const around = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => outline((k / 8) * TAU));
      const middle = Math.max(around.reduce((sum, r) => sum + r, 0) / 8, 0.074 + 0.012 * drop);
      const slack = looseness + 0.012 * drop;
      const legR = middle + slack;
      const centreX = sign * (Math.max(Math.abs(legCentre.x), legR * 0.94 + 0.003) + 0.006 * drop);
      const centreZ = legCentre.z;
      const foldAmp = 0.01 + 0.03 * drop;
      const atTop = smoothstep(waistY - 0.05, waistTop, y);
      // Bone weights per point. Over the thigh the fabric bends at the hip
      // crease like the leg under it,
      // so a lifted knee can't push through it. The waistband and the centre
      // seams stay with the pelvis; below the crotch it's all leg.
      const underBand = smoothstep(waistY - 0.028, waistY - 0.07, y);
      const overThigh = 1 - 0.55 * (1 - smoothstep(-0.05, 0.07, hipJoint.y - y));
      const belowCrotch = smoothstep(crotchY + 0.02, crotchY - 0.09, y);
      const influencesFor = (p) => {
        const lateral = smoothstep(0.004, 0.05, p.x * sign);
        // The gusset between the legs follows them more gradually, so it
        // stretches like a saddle when one leg goes forward and one back.
        const inseam = smoothstep(crotchY, crotchY - 0.17, y);
        const toLeg = Math.max(underBand * overThigh * lateral, lerp(inseam, belowCrotch, smoothstep(0.012, 0.07, p.x * sign)));
        return [[bones.hips, (1 - toLeg) * (1 - 0.3 * atTop)], [bones.spine, (1 - toLeg) * 0.3 * atTop], [upLeg, toLeg]];
      };

      const point = (theta, inner) => {
        let ux;
        let uz;
        if (inner) {
          const s = Math.sin(theta);
          ux = 0; // both halves share this wall, so the crotch is one closed seam
          uz = waistCentreZ + s * (s >= 0 ? frontR(hipBlend) : backR(hipBlend));
        } else {
          const phi = sign > 0 ? theta : Math.PI - theta;
          const body = THREE.MathUtils.lerp(waistRadius(phi), hipRadius(phi), hipBlend);
          const r = Math.max(body, THREE.MathUtils.lerp(body, thighReach(phi) + 0.012, cover)) - 0.0045 * lip;
          ux = Math.cos(phi) * r;
          uz = waistCentreZ + Math.sin(phi) * r;
        }
        const fold = 1 + foldAmp * (0.6 * Math.sin(5 * theta + 1.3 * sign) + 0.4 * Math.sin(9 * theta + 0.4));
        const r = (0.5 * Math.max(outline(theta), middle * 0.9) + 0.5 * middle + slack) * fold;
        const lx = centreX + sign * Math.cos(theta) * r;
        const lz = centreZ + Math.sin(theta) * r;
        return new THREE.Vector3(THREE.MathUtils.lerp(ux, lx, open), y, THREE.MathUtils.lerp(uz, lz, open));
      };

      const points = [];
      // Outer arc: back centre (-PI/2) -> outer (0) -> front centre (PI/2)
      for (let i = 0; i <= outerSegments; i += 1) points.push(point(-Math.PI / 2 + (Math.PI * i) / outerSegments, false));
      // Inner wall / inner leg: front centre (PI/2) -> inner (PI) -> back (3PI/2)
      for (let i = 0; i <= innerSegments; i += 1) points.push(point(Math.PI / 2 + (Math.PI * i) / innerSegments, i > 0 && i < innerSegments));
      return { points, influences: points.map(influencesFor), y, open, sign };
    });
    yield;
    halves.push(buildShortsHalf(rings, outerSegments, innerSegments, u0, lipTop, hemY));
    yield;
  }

  return mergeHalves(halves);
}

function buildShortsHalf(rings, outerSegments, innerSegments, u0, topY, hemY) {
  const perRing = outerSegments + 1 + innerSegments + 1;
  const positions = [];
  const uvs = [];
  const skinIndex = [];
  const skinWeight = [];
  const leg = []; // 1 = left leg, -1 = right leg, 0 = the seam both share
  const ids = new Map(); // ring * perRing + column -> vertex, made when first used
  const vertex = (r, i) => {
    const key = r * perRing + i;
    if (ids.has(key)) return ids.get(key);
    const ring = rings[r];
    const p = ring.points[i];
    const id = positions.length / 3;
    ids.set(key, id);
    positions.push(p.x, p.y, p.z);
    const u = i <= outerSegments ? (i / outerSegments) * 0.25 : 0.25 + ((i - outerSegments - 1) / innerSegments) * 0.25;
    uvs.push(u0 + u, (topY - p.y) / (topY - hemY));
    leg.push(ring.open <= 0 && Math.abs(p.x) < 0.002 ? 0 : ring.sign);
    for (const [bone, weight] of normalizeInfluences(ring.influences[i])) {
      skinIndex.push(bone);
      skinWeight.push(weight);
    }
    return id;
  };
  const index = [];
  for (let r = 0; r < rings.length - 1; r += 1) {
    for (let c = 0; c < perRing - 1; c += 1) {
      if (c === outerSegments) continue; // front centre: the outer and inner columns coincide
      // The dividing wall inside the pelvis can't be seen: only its lowest
      // strip is kept, where the two legs begin.
      if (c > outerSegments && rings[r + 1].open <= 0) continue;
      const a = vertex(r, c);
      const b = vertex(r, c + 1);
      const d = vertex(r + 1, c);
      const e = vertex(r + 1, c + 1);
      index.push(a, d, b, b, d, e);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  geometry.setAttribute('leg', new THREE.Int8BufferAttribute(leg, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // The outer side (middle of the outer arc) must face away from the body.
  const probe = ids.get(Math.floor(rings.length / 2) * perRing + Math.floor(outerSegments / 2));
  const n = new THREE.Vector3().fromBufferAttribute(geometry.attributes.normal, probe);
  const p = new THREE.Vector3().fromBufferAttribute(geometry.attributes.position, probe);
  if (n.x * Math.sign(p.x || 1) < 0) flipWinding(geometry);
  return geometry;
}

function mergeHalves(halves) {
  const merged = new THREE.BufferGeometry();
  const offsets = [];
  let total = 0;
  halves.forEach((g) => {
    offsets.push(total);
    total += g.attributes.position.count;
  });
  for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight', 'leg']) {
    const source = halves[0].attributes[name];
    const array = new source.array.constructor(total * source.itemSize);
    halves.forEach((g, i) => array.set(g.attributes[name].array, offsets[i] * source.itemSize));
    merged.setAttribute(name, new THREE.BufferAttribute(array, source.itemSize));
  }
  const index = [];
  halves.forEach((g, i) => g.index.array.forEach((v) => index.push(v + offsets[i])));
  merged.setIndex(index);
  halves.forEach((g) => g.dispose());

  // Weld normals where the two halves' outer arcs meet on the front and back
  // centre lines, so there is no dark crease down the middle.
  const pos = merged.attributes.position;
  const nor = merged.attributes.normal;
  const buckets = new Map();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    if (Math.abs(pos.getX(i)) > 0.004) continue;
    n.fromBufferAttribute(nor, i);
    if (Math.abs(n.x) > 0.6) continue; // inner legs
    const key = `${Math.round(pos.getY(i) * 2000)}:${Math.round(pos.getZ(i) * 500)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i);
  }
  const m = new THREE.Vector3();
  buckets.forEach((list) => {
    if (list.length < 2) return;
    n.set(0, 0, 0);
    list.forEach((i) => n.add(m.fromBufferAttribute(nor, i)));
    n.x = 0;
    if (n.lengthSq() < 1e-8) return;
    n.normalize();
    list.forEach((i) => nor.setXYZ(i, n.x, n.y, n.z));
  });
  nor.needsUpdate = true;
  merged.computeBoundingSphere();
  return merged;
}
