// Finds the closest of many points, again and again. The points are sorted along
// their longest side, so a search starts next to the target and stops as soon as
// everything further on must be too far away.
//
//   const closest = createFinder(points);   // points: Vector3[]
//   closest(x, y, z)                        // its number in `points`, or -1
export function createFinder(points) {
  const count = points.length;
  const spread = (axis) => {
    let low = Infinity;
    let high = -Infinity;
    for (const p of points) {
      if (p[axis] < low) low = p[axis];
      if (p[axis] > high) high = p[axis];
    }
    return high - low;
  };
  const [first, second, third] = ['x', 'y', 'z'].map((axis) => [axis, spread(axis)]).sort((a, b) => b[1] - a[1]).map(([axis]) => axis);
  const order = Uint32Array.from(points, (_, i) => i).sort((i, j) => points[i][first] - points[j][first] || i - j);
  const sorted = new Float64Array(count * 3);
  order.forEach((i, n) => {
    sorted[n * 3] = points[i][first];
    sorted[n * 3 + 1] = points[i][second];
    sorted[n * 3 + 2] = points[i][third];
  });
  return (x, y, z) => {
    const target = { x, y, z };
    const a = target[first];
    const b = target[second];
    const c = target[third];
    let start = 0; // the first point that isn't before the target
    for (let end = count; start < end;) {
      const middle = (start + end) >> 1;
      if (sorted[middle * 3] < a) start = middle + 1;
      else end = middle;
    }
    let best = -1;
    let bestDistance = Infinity;
    for (let step = 1; step >= -1; step -= 2) {
      for (let n = step > 0 ? start : start - 1; n >= 0 && n < count; n += step) {
        const da = sorted[n * 3] - a;
        const along = da * da;
        if (along > bestDistance) break;
        const db = sorted[n * 3 + 1] - b;
        const dc = sorted[n * 3 + 2] - c;
        const d = along + db * db + dc * dc;
        // Two points can be equally close: always the one that came first.
        if (d < bestDistance || (d === bestDistance && order[n] < best)) {
          bestDistance = d;
          best = order[n];
        }
      }
    }
    return best;
  };
}
