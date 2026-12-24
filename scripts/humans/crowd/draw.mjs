// Draws triangles into a picture, like a graphics card would (nearest wins).
// Used for the small face pictures and to look at bodies without a browser.
export function createCanvas(width, height, background = [0, 0, 0]) {
  const data = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) data.set(background, i * 3);
  return { width, height, data, depth: new Float32Array(width * height).fill(-Infinity) };
}

// place(point) -> [x in pixels, y in pixels, nearness]
// colour(a, b, c, wa, wb, wc) -> [r, g, b], or null for "nothing here"
export function drawTriangles(canvas, triangles, place, colour) {
  const { width, height, data, depth } = canvas;
  for (const [a, b, c] of triangles) {
    const [ax, ay, az] = place(a);
    const [bx, by, bz] = place(b);
    const [cx, cy, cz] = place(c);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (area >= -1e-9) continue; // seen from behind (y goes down in a picture)
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
    const y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const [px, py] = [x + 0.5, y + 0.5];
        const wa = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
        const wb = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
        const wc = 1 - wa - wb;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const z = wa * az + wb * bz + wc * cz;
        const i = y * width + x;
        if (z <= depth[i]) continue;
        const paint = colour(a, b, c, wa, wb, wc);
        if (!paint) continue;
        depth[i] = z;
        data.set(paint, i * 3);
      }
    }
  }
  return canvas;
}
