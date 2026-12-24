// A small real-time cloth solver for the legends' shorts and jersey.
//
// Method: Position Based Dynamics (Müller et al. 2007) with substeps ("Small
// Steps in Physics Simulation", Macklin et al. 2019), the approach most game
// cloth uses (PhysX / Chaos / Havok cloth):
//
//   1. every frame the animation gives each cloth particle a TARGET: where the
//      skinned (animated) garment would put it;
//   2. each substep the particles move by Verlet integration (Newton: they
//      keep their velocity, gravity pulls them down, air drag pushes on every
//      triangle), so when the body speeds up, stops or turns, the fabric lags
//      behind, swings past and settles, like real cloth;
//   3. constraints are then solved by moving positions directly:
//        - stretch: a mesh edge can't get longer than its rest length (fabric
//          doesn't stretch), but it gives way when pushed shorter (it folds)
//        - bend: points across each shared edge keep their distance (stiffness)
//        - welds: seam points that sit on top of each other stay together
//        - collisions: tapered capsules on the bones (legs, arms) push
//          particles out, with friction. A leg pushes each bit of its trouser
//          leg to the side where that bit belongs (see collide)
//        - backstop: a particle may not sink inside the body under its target
//        - max distance: a particle may drift at most N cm from its target
//          (0 cm = sewn to the body, e.g. the waistband)
//        - drive: a soft spring back toward the target keeps the designed shape.
//
// Everything is in world space and in plain typed arrays (no three.js), so it
// is cheap (about 3 ms a frame for shorts + jersey) and testable in Node.
//
//   const sim = createClothSim({ rest, triangles, maxDistance, drive });
//   sim.reset(targets);                         // targets: Float32Array(3n), world
//   sim.step(dt, targets, { colliders, normals, wind });
//   sim.positions                               // Float32Array(3n), world

const DEFAULTS = {
  gravity: -9.81, // m/s², along world y
  damping: 0.035, // share of velocity lost per 1/60 s (air resistance of the weave)
  stretch: 1, // 0..1 edge stiffness per substep when pulled longer than its rest length
  compress: 0.3, // 0..1 the same when pushed shorter: low, because fabric folds instead
  slack: 1, // extra fabric: rest lengths between free points are this much longer
  bend: 0.28, // 0..1 bend-link stiffness per substep
  drag: 2.2, // ρ_air · C_d / (2 · fabric mass per m²), in 1/m
  maxAccel: 70, // m/s², clamp on the air-drag acceleration
  friction: 0.35, // 0..1, tangential speed lost on contact with a collider
  reach: 0.2, // m: how far beyond a limb inside it still finds its own fabric
  substeps: 4,
  maxStep: 1 / 30, // longest frame simulated in one go (s)
  teleport: 0.6, // m: a pinned target jumping further than this resets the cloth
  weldTolerance: 0.0005, // m: rest points closer than this are one seam point
};

// Unique undirected edges of a triangle list, plus "bend" links: for every edge
// shared by two triangles, the two vertices opposite to it.
export function buildLinks(triangles) {
  const edges = new Map();
  const key = (a, b) => (a < b ? a * 4194304 + b : b * 4194304 + a);
  for (let t = 0; t < triangles.length; t += 3) {
    const tri = [triangles[t], triangles[t + 1], triangles[t + 2]];
    for (let e = 0; e < 3; e += 1) {
      const a = tri[e];
      const b = tri[(e + 1) % 3];
      const opposite = tri[(e + 2) % 3];
      if (a === b) continue;
      const k = key(a, b);
      const entry = edges.get(k);
      if (entry) entry.opposite.push(opposite);
      else edges.set(k, { a: Math.min(a, b), b: Math.max(a, b), opposite: [opposite] });
    }
  }
  const stretch = [];
  const bend = [];
  for (const { a, b, opposite } of edges.values()) {
    stretch.push(a, b);
    if (opposite.length === 2 && opposite[0] !== opposite[1]) bend.push(opposite[0], opposite[1]);
  }
  return { stretch: Uint32Array.from(stretch), bend: Uint32Array.from(bend) };
}

// Groups of particles whose rest positions coincide (UV / panel seams). panel:
// per point the piece it belongs to; two pieces that only touch aren't sewn.
export function findWeldGroups(rest, tolerance = DEFAULTS.weldTolerance, panel = null) {
  const n = rest.length / 3;
  const cells = new Map();
  const cell = (v) => Math.floor(v / tolerance);
  // One number for each little cube of space, counted from the lowest corner.
  const low = [0, 1, 2].map((axis) => {
    let min = Infinity;
    for (let i = axis; i < rest.length; i += 3) if (rest[i] < min) min = rest[i];
    return cell(min) - 1;
  });
  const PER_SIDE = 131072;
  const keyOf = (cx, cy, cz) => ((cx - low[0]) * PER_SIDE + cy - low[1]) * PER_SIDE + cz - low[2];
  const groups = [];
  const groupOf = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i += 1) {
    const x = rest[i * 3];
    const y = rest[i * 3 + 1];
    const z = rest[i * 3 + 2];
    const cx = cell(x);
    const cy = cell(y);
    const cz = cell(z);
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx += 1) {
      for (let dy = -1; dy <= 1 && found < 0; dy += 1) {
        for (let dz = -1; dz <= 1 && found < 0; dz += 1) {
          const list = cells.get(keyOf(cx + dx, cy + dy, cz + dz));
          if (!list) continue;
          for (const j of list) {
            if (panel && panel[j] !== panel[i]) continue;
            if (Math.hypot(rest[j * 3] - x, rest[j * 3 + 1] - y, rest[j * 3 + 2] - z) <= tolerance) {
              found = j;
              break;
            }
          }
        }
      }
    }
    const k = keyOf(cx, cy, cz);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
    if (found >= 0) {
      let g = groupOf[found];
      if (g < 0) {
        g = groups.length;
        groups.push([found]);
        groupOf[found] = g;
      }
      groups[g].push(i);
      groupOf[i] = g;
    }
  }
  return groups;
}

// Converts a "per 1/60 s" fraction into the fraction for a step of h seconds.
const perStep = (fraction, h) => 1 - (1 - Math.min(Math.max(fraction, 0), 1)) ** (h * 60);

export function createClothSim({ rest, triangles, maxDistance, drive, backstop = null, facing = null, panel = null, welds = null, ...options }) {
  const o = { ...DEFAULTS, ...options };
  const n = rest.length / 3;
  const x = new Float32Array(rest); // current positions
  const prev = new Float32Array(rest); // positions one substep ago (Verlet)
  const accel = new Float32Array(n * 3); // air-drag acceleration for this frame
  const area = new Float32Array(n); // fabric area around each particle (drag weights)
  const target = new Float32Array(n * 3); // interpolated target for the substep
  const hold = new Float32Array(n);
  const lastTargets = new Float32Array(rest);
  let lastColliders = null;
  const weldGroups = welds ?? findWeldGroups(rest, o.weldTolerance, panel);
  const weldPairs = [];
  for (const group of weldGroups) for (let k = 1; k < group.length; k += 1) weldPairs.push(group[0], group[k]);
  const weld = Uint32Array.from(weldPairs);
  const pinned = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) pinned[i] = maxDistance[i] <= 1e-6 ? 1 : 0;
  // A weld between a pinned and a free particle pins both.
  for (let k = 0; k < weld.length; k += 2) {
    if (pinned[weld[k]] || pinned[weld[k + 1]]) {
      pinned[weld[k]] = 1;
      pinned[weld[k + 1]] = 1;
    }
  }
  // Fabric that is sewn on completely needs no solving: only links and
  // triangles with at least one free point are kept.
  const looseLinks = (list) => {
    const out = [];
    for (let k = 0; k < list.length; k += 2) if (!pinned[list[k]] || !pinned[list[k + 1]]) out.push(list[k], list[k + 1]);
    return Uint32Array.from(out);
  };
  const looseTriangles = [];
  for (let t = 0; t < triangles.length; t += 3) if (!pinned[triangles[t]] || !pinned[triangles[t + 1]] || !pinned[triangles[t + 2]]) looseTriangles.push(triangles[t], triangles[t + 1], triangles[t + 2]);
  const tris = Uint32Array.from(looseTriangles);
  const links = buildLinks(Uint32Array.from(triangles));
  const stretch = looseLinks(links.stretch);
  const bend = looseLinks(links.bend);
  const restLength = (list) => {
    const out = new Float32Array(list.length / 2);
    for (let k = 0; k < out.length; k += 1) {
      const a = list[k * 2] * 3;
      const b = list[k * 2 + 1] * 3;
      out[k] = Math.hypot(rest[a] - rest[b], rest[a + 1] - rest[b + 1], rest[a + 2] - rest[b + 2]);
    }
    return out;
  };
  const stretchBase = restLength(stretch);
  const bendBase = restLength(bend);
  // Loose fit: more fabric than body between the places it is sewn on.
  const loosen = (list, lengths) => {
    for (let k = 0; k < lengths.length; k += 1) {
      const free = (maxDistance[list[k * 2]] > 1e-6 ? 0.5 : 0) + (maxDistance[list[k * 2 + 1]] > 1e-6 ? 0.5 : 0);
      lengths[k] *= 1 + (o.slack - 1) * free;
    }
  };
  if (o.slack !== 1) {
    loosen(stretch, stretchBase);
    loosen(bend, bendBase);
  }
  const stretchLength = Float32Array.from(stretchBase);
  const bendLength = Float32Array.from(bendBase);
  const maxBase = Float32Array.from(maxDistance);
  const maxDist = Float32Array.from(maxDistance);
  const stopBase = backstop ? Float32Array.from(backstop) : null;
  const stop = backstop ? Float32Array.from(backstop) : null;
  let started = false;

  function reset(targets, colliders = null) {
    x.set(targets);
    prev.set(targets);
    lastTargets.set(targets);
    lastColliders = colliders ? Float32Array.from(colliders) : null;
    started = true;
  }

  // Air drag per triangle: a = -k (v·n)|v·n| n (v relative to the air). A
  // corner's acceleration is the area-weighted mean of its triangles' (its
  // mass is a share of the same area, so the area cancels out).
  function computeDrag(h, wind) {
    accel.fill(0);
    if (!(o.drag > 0)) return;
    area.fill(0);
    const wx = wind?.[0] ?? 0;
    const wy = wind?.[1] ?? 0;
    const wz = wind?.[2] ?? 0;
    const inv = 1 / h;
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t] * 3;
      const b = tris[t + 1] * 3;
      const c = tris[t + 2] * 3;
      const e1x = x[b] - x[a];
      const e1y = x[b + 1] - x[a + 1];
      const e1z = x[b + 2] - x[a + 2];
      const e2x = x[c] - x[a];
      const e2y = x[c + 1] - x[a + 1];
      const e2z = x[c + 2] - x[a + 2];
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len < 1e-12) continue;
      nx /= len;
      ny /= len;
      nz /= len;
      const vx = ((x[a] - prev[a]) + (x[b] - prev[b]) + (x[c] - prev[c])) * inv / 3 - wx;
      const vy = ((x[a + 1] - prev[a + 1]) + (x[b + 1] - prev[b + 1]) + (x[c + 1] - prev[c + 1])) * inv / 3 - wy;
      const vz = ((x[a + 2] - prev[a + 2]) + (x[b + 2] - prev[b + 2]) + (x[c + 2] - prev[c + 2])) * inv / 3 - wz;
      const vn = vx * nx + vy * ny + vz * nz;
      let f = -o.drag * vn * Math.abs(vn);
      if (f > o.maxAccel) f = o.maxAccel;
      else if (f < -o.maxAccel) f = -o.maxAccel;
      f *= len; // weight by (twice) the triangle's area
      const fx = f * nx;
      const fy = f * ny;
      const fz = f * nz;
      accel[a] += fx;
      accel[a + 1] += fy;
      accel[a + 2] += fz;
      accel[b] += fx;
      accel[b + 1] += fy;
      accel[b + 2] += fz;
      accel[c] += fx;
      accel[c + 1] += fy;
      accel[c + 2] += fz;
      area[tris[t]] += len;
      area[tris[t + 1]] += len;
      area[tris[t + 2]] += len;
    }
    for (let i = 0; i < n; i += 1) {
      if (area[i] <= 0) continue;
      const inv2 = 1 / area[i];
      accel[i * 3] *= inv2;
      accel[i * 3 + 1] *= inv2;
      accel[i * 3 + 2] *= inv2;
    }
  }

  function solveLinks(list, lengths, stiffness, compression = stiffness) {
    for (let k = 0; k < lengths.length; k += 1) {
      const i = list[k * 2];
      const j = list[k * 2 + 1];
      const wi = pinned[i] ? 0 : 1;
      const wj = pinned[j] ? 0 : 1;
      const w = wi + wj;
      if (w === 0) continue;
      const a = i * 3;
      const b = j * 3;
      const dx = x[a] - x[b];
      const dy = x[a + 1] - x[b + 1];
      const dz = x[a + 2] - x[b + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const s = ((d > lengths[k] ? stiffness : compression) * (d - lengths[k])) / (d * w);
      x[a] -= wi * s * dx;
      x[a + 1] -= wi * s * dy;
      x[a + 2] -= wi * s * dz;
      x[b] += wj * s * dx;
      x[b + 1] += wj * s * dy;
      x[b + 2] += wj * s * dz;
    }
  }

  function solveWelds() {
    for (let k = 0; k < weld.length; k += 2) {
      const a = weld[k] * 3;
      const b = weld[k + 1] * 3;
      for (let c = 0; c < 3; c += 1) {
        const m = (x[a + c] + x[b + c]) * 0.5;
        x[a + c] = m;
        x[b + c] = m;
      }
    }
  }

  // Pushes the points out of the limbs. colliders: tapered capsules, 8 numbers
  // each: [ax, ay, az, ra, bx, by, bz, rb].
  //
  // A plain limb pushes the shortest way out. Trousers would be torn apart by
  // that when a knee folds, so there every limb knows what it is to a point:
  //   worn.by[capsule][point]: 1 = the limb is inside this bit of fabric,
  //                            0 = outside it, 2 = never touches it
  //   worn.turns: 9 numbers per capsule, the limb's rotation since the rest pose
  // A limb outside pushes the fabric inward. The limb inside comes last
  // (inside = true) and pushes to the side of the limb where the fabric lies
  // while standing, even from beyond it: what is behind the leg stays behind it.
  function collide(colliders, previous, alpha, normals, worn, inside) {
    const count = colliders.length / 8;
    for (let c = 0; c < count; c += 1) {
      const by = worn?.by[c] ?? null;
      if (inside && !by) continue;
      const lerp = (k) => (previous ? previous[c * 8 + k] + (colliders[c * 8 + k] - previous[c * 8 + k]) * alpha : colliders[c * 8 + k]);
      const ax = lerp(0);
      const ay = lerp(1);
      const az = lerp(2);
      const ra = lerp(3);
      const abx = lerp(4) - ax;
      const aby = lerp(5) - ay;
      const abz = lerp(6) - az;
      const rb = lerp(7);
      const ab2 = abx * abx + aby * aby + abz * abz || 1e-12;
      const beyond = inside ? o.reach : 0;
      const wide = Math.max(ra, rb) + beyond;
      const minX = Math.min(0, abx) - wide;
      const maxX = Math.max(0, abx) + wide;
      const minY = Math.min(0, aby) - wide;
      const maxY = Math.max(0, aby) + wide;
      const minZ = Math.min(0, abz) - wide;
      const maxZ = Math.max(0, abz) + wide;
      for (let i = 0; i < n; i += 1) {
        if (pinned[i] || (by && by[i] !== (inside ? 1 : 0))) continue;
        const p = i * 3;
        const px = x[p] - ax;
        const py = x[p + 1] - ay;
        const pz = x[p + 2] - az;
        if (px < minX || px > maxX || py < minY || py > maxY || pz < minZ || pz > maxZ) continue;
        let t = (px * abx + py * aby + pz * abz) / ab2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const r = ra + (rb - ra) * t;
        const dx = px - abx * t;
        const dy = py - aby * t;
        const dz = pz - abz * t;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= (r + beyond) * (r + beyond)) continue;

        // Which way out?
        let nx = dx;
        let ny = dy;
        let nz = dz;
        let l = Math.sqrt(d2);
        if (by) {
          let fx = -normals[p];
          let fy = -normals[p + 1];
          let fz = -normals[p + 2];
          if (inside) {
            const m = worn.turns;
            const k = c * 9;
            fx = m[k] * facing[p] + m[k + 3] * facing[p + 1] + m[k + 6] * facing[p + 2];
            fy = m[k + 1] * facing[p] + m[k + 4] * facing[p + 1] + m[k + 7] * facing[p + 2];
            fz = m[k + 2] * facing[p] + m[k + 5] * facing[p + 1] + m[k + 8] * facing[p + 2];
          }
          const k = (fx * abx + fy * aby + fz * abz) / ab2; // at right angles to the limb
          fx -= abx * k;
          fy -= aby * k;
          fz -= abz * k;
          const fl = Math.sqrt(fx * fx + fy * fy + fz * fz);
          if (fl > 0.2) {
            nx = fx;
            ny = fy;
            nz = fz;
            l = fl;
          } else if (inside) continue;
        }
        if (l < 1e-7) {
          nx = 0;
          ny = 1;
          nz = 0;
          l = 1;
        }
        nx /= l;
        ny /= l;
        nz /= l;
        const out = dx * nx + dy * ny + dz * nz;
        const beside2 = d2 - out * out;
        if (beside2 >= r * r) continue;
        const push = Math.sqrt(r * r - beside2) - out;
        if (push <= 0) continue;
        x[p] += nx * push;
        x[p + 1] += ny * push;
        x[p + 2] += nz * push;
        // Friction: lose part of the sliding (tangential) velocity.
        const vx = x[p] - prev[p];
        const vy = x[p + 1] - prev[p + 1];
        const vz = x[p + 2] - prev[p + 2];
        const vn = vx * nx + vy * ny + vz * nz;
        prev[p] += (vx - vn * nx) * o.friction;
        prev[p + 1] += (vy - vn * ny) * o.friction;
        prev[p + 2] += (vz - vn * nz) * o.friction;
      }
    }
  }

  // dt: seconds since the last call. targets: Float32Array(3n) world positions
  // of the animated garment. env: { colliders, normals (Float32Array(3n) target
  // normals, for the backstop), worn (see collide), wind: [x, y, z] m/s }.
  function step(dt, targets, env = {}) {
    const colliders = env.colliders ?? null;
    if (!started) {
      reset(targets, colliders);
      return;
    }
    // Teleport (new spot, restart): don't fling the cloth across the court.
    for (let i = 0; i < n; i += 1) {
      if (!pinned[i]) continue;
      const p = i * 3;
      if (Math.abs(targets[p] - lastTargets[p]) + Math.abs(targets[p + 1] - lastTargets[p + 1]) + Math.abs(targets[p + 2] - lastTargets[p + 2]) > o.teleport) {
        reset(targets, colliders);
        return;
      }
      break;
    }
    const frame = Math.min(Math.max(dt, 0), o.maxStep);
    if (frame <= 0) return;
    const substeps = Math.max(1, Math.round(o.substeps));
    const h = frame / substeps;
    const h2 = h * h;
    const keep = 1 - perStep(o.damping, h);
    const previousColliders = colliders && lastColliders && lastColliders.length === colliders.length ? lastColliders : null;
    const normals = env.normals ?? null;
    const worn = facing && normals && colliders ? env.worn ?? null : null;
    // Share of the offset each particle keeps per substep (see "drive").
    for (let i = 0; i < n; i += 1) hold[i] = 1 - perStep(drive[i], h);
    computeDrag(h, env.wind);

    for (let s = 1; s <= substeps; s += 1) {
      const alpha = s / substeps;
      for (let k = 0; k < target.length; k += 1) target[k] = lastTargets[k] + (targets[k] - lastTargets[k]) * alpha;

      // Integrate (Verlet): x' = x + (x - prev)·keep + a·h²
      for (let i = 0; i < n; i += 1) {
        const p = i * 3;
        if (pinned[i]) {
          prev[p] = x[p] = target[p];
          prev[p + 1] = x[p + 1] = target[p + 1];
          prev[p + 2] = x[p + 2] = target[p + 2];
          continue;
        }
        const vx = (x[p] - prev[p]) * keep;
        const vy = (x[p + 1] - prev[p + 1]) * keep;
        const vz = (x[p + 2] - prev[p + 2]) * keep;
        prev[p] = x[p];
        prev[p + 1] = x[p + 1];
        prev[p + 2] = x[p + 2];
        x[p] += vx + accel[p] * h2;
        x[p + 1] += vy + (accel[p + 1] + o.gravity) * h2;
        x[p + 2] += vz + accel[p + 2] * h2;
      }

      solveLinks(stretch, stretchLength, o.stretch, o.compress);
      solveLinks(bend, bendLength, o.bend);
      solveWelds();

      for (let i = 0; i < n; i += 1) {
        if (pinned[i]) continue;
        const p = i * 3;
        let dx = x[p] - target[p];
        let dy = x[p + 1] - target[p + 1];
        let dz = x[p + 2] - target[p + 2];
        // Backstop: never sink inside the body under the target.
        if (normals && stop && stop[i] >= 0) {
          const nx = normals[p];
          const ny = normals[p + 1];
          const nz = normals[p + 2];
          const depth = dx * nx + dy * ny + dz * nz;
          if (depth < -stop[i]) {
            const push = -stop[i] - depth;
            dx += nx * push;
            dy += ny * push;
            dz += nz * push;
          }
        }
        // Max distance from the animated garment.
        const limit = maxDist[i];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > limit) {
          const k = limit / d;
          dx *= k;
          dy *= k;
          dz *= k;
        }
        // Drive: a soft pull back toward the designed shape.
        const pull = hold[i];
        x[p] = target[p] + dx * pull;
        x[p + 1] = target[p + 1] + dy * pull;
        x[p + 2] = target[p + 2] + dz * pull;
      }
      // Collisions last: cloth must never end up inside a limb.
      if (colliders) collide(colliders, previousColliders, alpha, normals, worn, false);
      if (worn) collide(colliders, previousColliders, alpha, normals, worn, true);
      solveWelds();
    }
    lastTargets.set(targets);
    if (!colliders) lastColliders = null;
    else if (lastColliders && lastColliders.length === colliders.length) lastColliders.set(colliders);
    else lastColliders = Float32Array.from(colliders);
  }

  // The body was built at one size and is drawn at another (each legend's
  // height): lengths scale with it, gravity and time don't.
  function setScale(ratio) {
    for (let k = 0; k < stretchBase.length; k += 1) stretchLength[k] = stretchBase[k] * ratio;
    for (let k = 0; k < bendBase.length; k += 1) bendLength[k] = bendBase[k] * ratio;
    for (let i = 0; i < n; i += 1) maxDist[i] = maxBase[i] * ratio;
    if (stop) for (let i = 0; i < n; i += 1) stop[i] = stopBase[i] < 0 ? stopBase[i] : stopBase[i] * ratio;
  }

  return {
    count: n,
    positions: x,
    welds: weldGroups,
    links: { stretch: stretch.length / 2, bend: bend.length / 2 },
    pinned,
    reset,
    step,
    setScale,
  };
}
