// Solid things on the floor that the player and a rolling ball must not pass
// through: the hoop stanchions and poles behind the baselines. The hoops
// register them in live.obstacles (venues/shared/Hoop.jsx) and the player
// controller pushes out of them (court/PlayerAndShot.jsx).
//
// Shapes, in world metres on the floor plane, with a height in metres:
//   { kind: 'box', minX, maxX, minZ, maxZ, height }
//   { kind: 'circle', x, z, r, height }
// Plain functions with no three.js, so they are easy to unit test.

// The footprint of each hoop support. The numbers match the meshes in
// venues/shared/Hoop.jsx (ArenaSupport and PoleSupport): keep them in step.
export function hoopObstacles(variant, hoop) {
  const { backboardZ, dirZ } = hoop;
  if (variant === 'arena') {
    // Padded hydraulic base: 1.22 m wide, from 0.4 m in front of the mast
    // to 1.6 m behind it, 1.18 m tall.
    const stanchionZ = backboardZ - dirZ * 2.2;
    const front = stanchionZ + dirZ * 0.4;
    const back = stanchionZ - dirZ * 1.6;
    return [{ kind: 'box', minX: -0.61, maxX: 0.61, minZ: Math.min(front, back), maxZ: Math.max(front, back), height: 1.18 }];
  }
  if (variant === 'outdoor' || variant === 'street') {
    // A single steel pole 1.25 m behind the board.
    return [{ kind: 'circle', x: 0, z: backboardZ - dirZ * 1.25, r: 0.12, height: 3.0 }];
  }
  return []; // the gym's boards hang from the roof
}

// Moves pos ({ x, z }, changed in place) out of every obstacle it overlaps,
// treating it as a circle of `radius`. `bottom` is the height of its lowest
// point: anything higher than an obstacle passes over it.
// Returns the direction of the last push ({ x, z }, unit length) or null.
export function pushOut(pos, radius, obstacles, bottom = 0) {
  let hit = null;
  for (const o of obstacles) {
    if (bottom > (o.height ?? Infinity)) continue;
    if (o.kind === 'circle') {
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const distance = Math.hypot(dx, dz);
      const min = o.r + radius;
      if (distance >= min) continue;
      const nx = distance > 1e-6 ? dx / distance : 0;
      const nz = distance > 1e-6 ? dz / distance : 1;
      pos.x = o.x + nx * min;
      pos.z = o.z + nz * min;
      hit = { x: nx, z: nz };
      continue;
    }
    // Box: push away from the closest point on it.
    const cx = Math.max(o.minX, Math.min(pos.x, o.maxX));
    const cz = Math.max(o.minZ, Math.min(pos.z, o.maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    if (distance > 1e-6) {
      const nx = dx / distance;
      const nz = dz / distance;
      pos.x = cx + nx * radius;
      pos.z = cz + nz * radius;
      hit = { x: nx, z: nz };
      continue;
    }
    // The centre is inside the box: leave by the nearest side.
    const sides = [
      { gap: pos.x - o.minX, x: -1, z: 0 },
      { gap: o.maxX - pos.x, x: 1, z: 0 },
      { gap: pos.z - o.minZ, x: 0, z: -1 },
      { gap: o.maxZ - pos.z, x: 0, z: 1 },
    ];
    const side = sides.reduce((best, s) => (s.gap < best.gap ? s : best));
    if (side.x < 0) pos.x = o.minX - radius;
    else if (side.x > 0) pos.x = o.maxX + radius;
    else if (side.z < 0) pos.z = o.minZ - radius;
    else pos.z = o.maxZ + radius;
    hit = { x: side.x, z: side.z };
  }
  return hit;
}
