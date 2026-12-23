// Procedural geometry for the Gully Court: a chowk (small square) in an old
// Indian neighbourhood, with lanes running off both ends. Everything is built
// from simple parts and merged per material (see streetKit.js).
//
// Layout (metres): the court is 22 x 42 in the middle. Building fronts stand
// at x = ±21 (sides) and z = ±34 (ends, with a 10 m lane opening in the
// middle that continues as a narrow gully). Each side/end building is its own
// "block" so it can dissolve when it gets between the camera and the player.
import * as THREE from 'three';
import { boxGeo, cableGeo, catenary, PartBucket, placed, remapUV, rodGeo, seeded } from './streetKit.js';
import { SIGNS, signCellUV } from './gullyTextures.js';

const PALETTE = ['#e8d9a8', '#e7b7a0', '#bcd8c1', '#a9c7de', '#d9c2dd', '#efe6d2', '#d9a07a', '#c9d6a3', '#f0c9b5', '#b7c4cf', '#e3a857', '#6fa3b8'];
const RAILINGS = ['#2f5d50', '#1f2a44', '#6b2a1f', '#3b3b3b', '#28465f'];
const CLOTHES = ['#d7263d', '#f49d37', '#ffd23f', '#3f88c5', '#1b998b', '#e83f6f', '#7b2cbf', '#ffffff', '#2e294e', '#f2f2f2', '#ff7f11', '#0ead69'];
const GOODS = ['#e63946', '#f1c40f', '#2a9d8f', '#e76f51', '#457b9d', '#f4a261', '#8ab17d', '#ffffff', '#264653', '#d62828', '#fcbf49', '#6a4c93'];

const GROUND_H = 3.4;
const FLOOR_H = 3.05;

const tmpM = new THREE.Matrix4();

function makeMatrix(x, z, rotY) {
  return new THREE.Matrix4().makeRotationY(rotY).premultiply(tmpM.makeTranslation(x, 0, z));
}

function shade(hex, k) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(k);
  return c;
}

// One building. Local frame: front face at z = 0 facing +z, x from 0 to w.
function addBuilding(bucket, spec) {
  const { m, w, floors, depth = 10, color, block, rand, signs, lights } = spec;
  const B = (key, x0, y0, z0, x1, y1, z1, c, opts = {}) => bucket.add(key, boxGeo(x0, y0, z0, x1, y1, z1, m), { color: c, block, ...opts });
  const H = GROUND_H + (floors - 1) * FLOOR_H;
  const base = color;
  const darker = shade(base, 0.86);
  const lighter = shade(base, 1.1);

  // Upper floors overhang the shops by 0.6 m (very common in old bazaars).
  B('plaster', 0, GROUND_H, -depth, w, H, 0, base);
  B('plaster', 0, 0, -depth, w, GROUND_H, -1.6, darker);
  // floor bands
  for (let f = 1; f < floors; f += 1) {
    const y = GROUND_H + (f - 1) * FLOOR_H;
    B('plaster', -0.02, y - 0.08, -0.02, w + 0.02, y + 0.06, 0.09, lighter);
  }

  // ---- ground floor shops ----
  const shopCount = w > 6.4 ? 2 : 1;
  const pillar = 0.32;
  const span = (w - pillar * (shopCount + 1)) / shopCount;
  for (let p = 0; p <= shopCount; p += 1) {
    const px = p * (span + pillar);
    B('plaster', px, 0, -1.6, px + pillar, GROUND_H, -0.6, darker);
  }
  B('plaster', 0, 2.78, -1.6, w, GROUND_H, -0.6, darker); // lintel
  B('ground', -0.1, 0, -0.6, w + 0.1, 0.24, 1.25, '#9a9184', { tile: 4 }); // otla (raised step)
  for (let s = 0; s < shopCount; s += 1) {
    const s0 = pillar + s * (span + pillar);
    const s1 = s0 + span;
    const state = rand() < 0.3 ? 'closed' : rand() < 0.55 ? 'half' : 'open';
    const bottom = state === 'closed' ? 0.24 : state === 'half' ? 1.25 + rand() * 0.35 : 2.55;
    const shutterTint = shade(['#8fa3b5', '#b9a88f', '#9bb59a', '#c7c7c7', '#b58f7a'][Math.floor(rand() * 5)], 1.25);
    B('shutter', s0, bottom, -0.64, s1, 2.78, -0.6, shutterTint, { tile: 1.6 });
    B('metal', s0 - 0.04, 2.62, -0.7, s1 + 0.04, 2.8, -0.56, '#4a4f52');
    if (state !== 'closed') {
      // shallow shop room: back wall, floor, shelves full of goods, a tube light
      B('interior', s0, 0.24, -1.62, s1, 2.78, -1.58, ['#e9e4d6', '#d7e3e6', '#f0e2c7'][Math.floor(rand() * 3)]);
      B('interior', s0, 0.2, -1.6, s1, 0.25, -0.62, '#b8b2a6');
      for (const sy of [0.75, 1.3, 1.85, 2.35]) {
        B('metal', s0 + 0.08, sy, -1.58, s1 - 0.08, sy + 0.03, -1.22, '#6d6a63');
        for (let gx = s0 + 0.16; gx < s1 - 0.2; gx += 0.16 + rand() * 0.1) {
          const gh = 0.12 + rand() * 0.28;
          const gw = 0.08 + rand() * 0.12;
          B('plastic', gx, sy + 0.03, -1.5 + rand() * 0.06, gx + gw, sy + 0.03 + gh, -1.3, GOODS[Math.floor(rand() * GOODS.length)], { uv: 'none' });
        }
      }
      // hanging strip of snack packets
      for (let k = 0; k < 6; k += 1) {
        const hx = s0 + 0.2 + rand() * (span - 0.4);
        for (let j = 0; j < 5; j += 1) B('plastic', hx, 2.4 - j * 0.2, -0.75, hx + 0.16, 2.58 - j * 0.2, -0.73, GOODS[Math.floor(rand() * GOODS.length)], { uv: 'none' });
      }
      if (state === 'open') B('plastic', s0 + 0.15, 0.24, -1.05, s1 - 0.15, 1.0, -0.75, '#7a5a3a', { uv: 'none' }); // counter
      const mid = (s0 + s1) / 2;
      B('emissive', mid - 0.55, 2.5, -1.5, mid + 0.55, 2.55, -1.46, new THREE.Color(2.4, 2.6, 2.8), { uv: 'none' });
      lights.push(new THREE.Vector3(mid, 2.2, -1.0).applyMatrix4(m));
    }
    // sign board above the shutter (atlas cell)
    const sign = signs.next();
    const board = new THREE.PlaneGeometry(span + 0.1, 0.56);
    const [u0, v0, u1, v1] = signCellUV(sign);
    remapUV(board, u0, v0, u1, v1);
    board.translate((s0 + s1) / 2, 3.08, -0.555);
    board.applyMatrix4(m);
    bucket.add('sign', board, { block, uv: 'keep' });
    B('metal', s0 - 0.05, 2.78, -0.6, s1 + 0.05, 2.8, -0.54, '#3a3a3a');
  }

  // ---- upper floors: windows with chajjas + grills, balconies ----
  for (let f = 1; f < floors; f += 1) {
    const y0 = GROUND_H + (f - 1) * FLOOR_H;
    const bays = Math.max(1, Math.round(w / 2.9));
    const bw = w / bays;
    for (let b = 0; b < bays; b += 1) {
      const cx = (b + 0.5) * bw;
      if (rand() < 0.33 && bw > 2.2) {
        // balcony
        const bx0 = cx - bw / 2 + 0.18;
        const bx1 = cx + bw / 2 - 0.18;
        B('plaster', bx0, y0 - 0.02, 0, bx1, y0 + 0.15, 1.05, darker);
        B(rand() < 0.5 ? 'glass' : 'plastic', cx - 0.5, y0 + 0.15, 0, cx + 0.5, y0 + 2.2, 0.03, rand() < 0.5 ? '#1c2024' : '#5b3a22', { uv: 'none' });
        if (rand() < 0.5) {
          B('plaster', bx0, y0 + 0.15, 0.96, bx1, y0 + 1.05, 1.05, lighter);
          B('plaster', bx0, y0 + 0.15, 0, bx0 + 0.08, y0 + 1.05, 1.05, lighter);
          B('plaster', bx1 - 0.08, y0 + 0.15, 0, bx1, y0 + 1.05, 1.05, lighter);
        } else {
          const rail = RAILINGS[Math.floor(rand() * RAILINGS.length)];
          B('metal', bx0, y0 + 1.0, 0.98, bx1, y0 + 1.05, 1.03, rail);
          for (let rx = bx0 + 0.02; rx < bx1; rx += 0.13) B('metal', rx, y0 + 0.15, 0.99, rx + 0.022, y0 + 1.0, 1.012, rail, { uv: 'none' });
          for (const side of [bx0, bx1 - 0.03]) B('metal', side, y0 + 0.15, 0, side + 0.03, y0 + 1.05, 1.03, rail);
        }
        if (rand() < 0.55) {
          // potted tulsi / money plant on the ledge
          for (let k = 0; k < 1 + Math.floor(rand() * 3); k += 1) {
            const px = bx0 + 0.25 + rand() * (bx1 - bx0 - 0.5);
            const pot = new THREE.CylinderGeometry(0.13, 0.09, 0.22, 8);
            bucket.add('plastic', placed(pot, { position: [px, y0 + 0.26, 0.78] }, m), { color: '#a0522d', block, uv: 'none' });
            const leaves = new THREE.IcosahedronGeometry(0.2, 0);
            bucket.add('plastic', placed(leaves, { position: [px, y0 + 0.5, 0.78], scale: [1, 1.2 + rand() * 0.6, 1] }, m), { color: rand() < 0.5 ? '#3f7d3a' : '#557a2e', block, uv: 'none' });
          }
        }
        if (rand() < 0.45) {
          // clothes drying over the railing
          for (let k = 0; k < 2 + Math.floor(rand() * 3); k += 1) {
            const cx0 = bx0 + 0.1 + rand() * (bx1 - bx0 - 0.6);
            const ch = 0.45 + rand() * 0.5;
            B('fabric', cx0, y0 + 1.05 - ch, 1.06, cx0 + 0.35 + rand() * 0.25, y0 + 1.08, 1.085, CLOTHES[Math.floor(rand() * CLOTHES.length)], { uv: 'none' });
          }
        }
      } else {
        // window with frame, sunshade (chajja), grill and maybe an AC box
        const lit = rand() < 0.28;
        B(lit ? 'glassLit' : 'glass', cx - 0.6, y0 + 0.9, 0, cx + 0.6, y0 + 2.25, 0.025, lit ? '#ffd9a0' : '#1a1e22', { uv: 'none' });
        const frame = rand() < 0.5 ? '#efe9dc' : '#6b4b2e';
        B('plaster', cx - 0.68, y0 + 0.84, 0, cx + 0.68, y0 + 0.92, 0.12, frame);
        B('plaster', cx - 0.68, y0 + 2.23, 0, cx + 0.68, y0 + 2.31, 0.08, frame);
        B('plaster', cx - 0.68, y0 + 0.9, 0, cx - 0.6, y0 + 2.25, 0.08, frame);
        B('plaster', cx + 0.6, y0 + 0.9, 0, cx + 0.68, y0 + 2.25, 0.08, frame);
        B('plaster', cx - 0.88, y0 + 2.4, 0, cx + 0.88, y0 + 2.48, 0.52, darker);
        if (rand() < 0.65) {
          const rail = RAILINGS[Math.floor(rand() * RAILINGS.length)];
          for (let gx = cx - 0.55; gx <= cx + 0.56; gx += 0.183) B('metal', gx - 0.012, y0 + 0.9, 0.1, gx + 0.012, y0 + 2.25, 0.125, rail, { uv: 'none' });
          for (const gy of [y0 + 1.35, y0 + 1.8]) B('metal', cx - 0.6, gy, 0.1, cx + 0.6, gy + 0.025, 0.125, rail, { uv: 'none' });
        }
        if (rand() < 0.16) B('plastic', cx + 0.15, y0 + 0.42, 0, cx + 0.8, y0 + 0.88, 0.58, '#d9dbd6', { uv: 'none' });
      }
    }
  }

  // ---- roof: parapet, water tanks, stair room, rebar, dish ----
  B('plaster', 0, H, -0.18, w, H + 0.95, 0, lighter);
  B('plaster', 0, H, -depth, 0.18, H + 0.95, 0, lighter);
  B('plaster', w - 0.18, H, -depth, w, H + 0.95, 0, lighter);
  const tanks = 1 + Math.floor(rand() * 2);
  for (let t = 0; t < tanks; t += 1) {
    const tx = 0.9 + rand() * (w - 1.8);
    const tz = -2.2 - rand() * 4;
    const r = 0.55 + rand() * 0.2;
    const h = 1.1 + rand() * 0.4;
    const tankColor = ['#1b1c1e', '#2a5ea8', '#1b1c1e', '#e8e8e0'][Math.floor(rand() * 4)];
    B('metal', tx - r, H, tz - r, tx + r, H + 0.35, tz + r, '#5a5a58');
    const body = new THREE.CylinderGeometry(r, r * 1.02, h, 14);
    bucket.add('plastic', placed(body, { position: [tx, H + 0.35 + h / 2, tz] }, m), { color: tankColor, block, uv: 'none' });
    for (const k of [0.3, 0.66]) {
      const rib = new THREE.CylinderGeometry(r + 0.025, r + 0.025, 0.05, 14);
      bucket.add('plastic', placed(rib, { position: [tx, H + 0.35 + h * k, tz] }, m), { color: shade(tankColor, 0.8), block, uv: 'none' });
    }
    const lid = new THREE.CylinderGeometry(r * 0.35, r * 0.35, 0.1, 10);
    bucket.add('plastic', placed(lid, { position: [tx, H + 0.4 + h, tz] }, m), { color: shade(tankColor, 0.9), block, uv: 'none' });
  }
  if (rand() < 0.35) {
    const sx = rand() * (w - 2.8);
    B('plaster', sx, H, -depth + 0.5, sx + 2.6, H + 2.6, -depth + 3.2, lighter);
    B('plastic', sx + 0.8, H, -depth + 3.2, sx + 1.7, H + 2.1, -depth + 3.24, '#4b3727', { uv: 'none' });
  }
  if (rand() < 0.4) {
    for (const rx of [0.15, w - 0.15]) for (let k = 0; k < 4; k += 1) {
      const ox = rx + (k % 2) * 0.12 - 0.06;
      const oz = -0.3 - Math.floor(k / 2) * 0.12;
      bucket.add('metal', rodGeo([ox, H + 0.9, oz], [ox + (rand() - 0.5) * 0.15, H + 2.0 + rand() * 0.4, oz], 0.012, 4).applyMatrix4(m), { color: '#6e4a32', block, uv: 'none' });
    }
  }
  if (rand() < 0.3) {
    const dish = new THREE.CylinderGeometry(0.34, 0.05, 0.12, 14, 1, true);
    bucket.add('plastic', placed(dish, { position: [w * 0.7, H + 1.5, -1.2], rotation: [1.1, 0.3, 0] }, m), { color: '#d8d8d0', block, uv: 'none' });
    bucket.add('metal', rodGeo([w * 0.7, H + 0.9, -1.3], [w * 0.7, H + 1.45, -1.25], 0.02, 5).applyMatrix4(m), { color: '#777', block, uv: 'none' });
  }
  // drain pipe down the front
  const pipeX = rand() < 0.5 ? 0.28 : w - 0.28;
  bucket.add('metal', rodGeo([pipeX, 0.25, 0.14], [pipeX, H + 0.6, 0.14], 0.055, 8).applyMatrix4(m), { color: '#4f5457', block, uv: 'none' });
  return H;
}

// Fills a facade line [0, length] with buildings of random width.
function addRow(bucket, { originM, length, rand, blockStart, signs, lights, boxes, floorsRange = [3, 5], fade = true, depth = 10 }) {
  let x = 0;
  let block = blockStart;
  while (x < length - 0.5) {
    let w = 5.6 + rand() * 3.8;
    if (length - x - w < 4.2) w = length - x;
    const floors = floorsRange[0] + Math.floor(rand() * (floorsRange[1] - floorsRange[0] + 1));
    const local = new THREE.Matrix4().makeTranslation(x, 0, 0);
    const m = originM.clone().multiply(local);
    const color = PALETTE[Math.floor(rand() * PALETTE.length)];
    const id = fade ? block : 0;
    const H = addBuilding(bucket, { m, w, floors, depth, color, block: id, rand, signs, lights });
    if (fade) {
      const box = new THREE.Box3();
      for (const corner of [[0, 0, -depth], [w, H + 3.2, 1.3]]) box.expandByPoint(new THREE.Vector3(...corner).applyMatrix4(m));
      boxes.push({ block: id, box: box.expandByScalar(0.35) });
      block += 1;
    }
    x += w;
  }
  return block;
}

// ---------- props ----------

function addPole(bucket, x, z, { transformer = false, lampDir = 1 } = {}, lights) {
  const pole = new THREE.CylinderGeometry(0.11, 0.17, 9.4, 8);
  bucket.add('concrete', placed(pole, { position: [x, 4.7, z] }), { color: '#a9a397', tile: 3 });
  for (const y of [8.4, 7.7]) bucket.add('metal', boxGeo(x - 0.9, y, z - 0.05, x + 0.9, y + 0.1, z + 0.05), { color: '#3c3f41' });
  for (const ox of [-0.8, -0.3, 0.3, 0.8]) {
    const ins = new THREE.CylinderGeometry(0.035, 0.05, 0.16, 6);
    bucket.add('plastic', placed(ins, { position: [x + ox, 8.58, z] }), { color: '#d9d4c7', uv: 'none' });
  }
  if (transformer) {
    bucket.add('metal', boxGeo(x - 0.55, 5.2, z - 0.45, x + 0.55, 6.5, z + 0.45), { color: '#6f7a71' });
    for (let k = 0; k < 6; k += 1) bucket.add('metal', boxGeo(x - 0.6, 5.3 + k * 0.2, z - 0.47, x + 0.6, 5.36 + k * 0.2, z + 0.47), { color: '#5d665f' });
    bucket.add('metal', boxGeo(x - 0.7, 5.05, z - 0.5, x + 0.7, 5.2, z + 0.5), { color: '#3c3f41' });
  }
  // wire tangle (the famous Indian "jungle" of cables)
  for (let k = 0; k < 7; k += 1) {
    const ring = new THREE.TorusGeometry(0.22 + k * 0.05, 0.012, 4, 18);
    bucket.add('cable', placed(ring, { position: [x + (k % 3) * 0.08 - 0.08, 6.9 + k * 0.08, z], rotation: [Math.PI / 2 + k * 0.4, k * 0.7, k * 0.3] }), { color: '#141517', uv: 'none' });
  }
  // street lamp arm + head
  bucket.add('metal', rodGeo([x, 7.2, z], [x - lampDir * 1.6, 7.55, z], 0.04, 6), { color: '#3c3f41', uv: 'none' });
  bucket.add('metal', boxGeo(x - lampDir * 1.85, 7.42, z - 0.16, x - lampDir * 1.35, 7.58, z + 0.16), { color: '#2c2f31' });
  bucket.add('emissive', boxGeo(x - lampDir * 1.8, 7.38, z - 0.12, x - lampDir * 1.4, 7.42, z + 0.12), { color: new THREE.Color(3.2, 2.1, 1.1), uv: 'none' });
  lights.push({ position: new THREE.Vector3(x - lampDir * 1.6, 7.1, z), color: '#ffb25e', intensity: 38, distance: 22 });
}

// Auto-rickshaw: green body, yellow canopy, three wheels. Built along +x (front).
function addAutoRickshaw(bucket, matrix) {
  const narrowFront = (geo, from = 0.25) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const x = p.getX(i);
      if (x > from) p.setZ(i, p.getZ(i) * THREE.MathUtils.lerp(1, 0.62, Math.min(1, (x - from) / 0.8)));
    }
    p.needsUpdate = true;
    return geo;
  };
  const extrude = (pts, depth, bevel = 0.04) => {
    const shape = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
    const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, 0, -depth / 2);
    return g;
  };
  const body = narrowFront(extrude([[-1.05, 0.34], [0.78, 0.34], [1.0, 0.52], [0.98, 0.98], [0.72, 1.04], [0.56, 0.9], [-1.05, 0.9]], 1.16));
  bucket.add('paint', body.applyMatrix4(matrix), { color: '#1f7a3a', uv: 'none' });
  const canopy = narrowFront(extrude([[0.6, 1.0], [0.68, 1.6], [0.46, 1.77], [-0.86, 1.76], [-1.12, 1.6], [-1.14, 0.94], [-1.04, 0.92], [-1.03, 1.56], [-0.82, 1.68], [0.42, 1.68], [0.56, 1.57], [0.5, 1.0]], 1.24, 0.03), 0.3);
  bucket.add('fabric', canopy.applyMatrix4(matrix), { color: '#f0c419', uv: 'none' });
  bucket.add('paint', boxGeo(-1.02, 0.86, -0.6, 0.55, 0.92, 0.6, matrix), { color: '#151515', uv: 'none' });
  const glass = boxGeo(0.6, 1.05, -0.38, 0.64, 1.56, 0.38, matrix);
  bucket.add('glass', glass, { color: '#2a3238', uv: 'none' });
  bucket.add('plastic', boxGeo(-0.95, 0.9, -0.55, -0.35, 1.25, 0.55, matrix), { color: '#202020', uv: 'none' }); // rear seat
  bucket.add('plastic', boxGeo(0.98, 0.58, -0.12, 1.02, 0.66, 0.12, matrix), { color: '#e8e2b0', uv: 'none' }); // number plate
  const headlight = new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12);
  bucket.add('metal', placed(headlight, { position: [1.0, 0.82, 0], rotation: [0, 0, Math.PI / 2] }, matrix), { color: '#d8d8d8', uv: 'none' });
  for (const [wx, wz] of [[0.86, 0], [-0.72, -0.56], [-0.72, 0.56]]) {
    const tyre = new THREE.TorusGeometry(0.19, 0.075, 8, 18);
    bucket.add('cable', placed(tyre, { position: [wx, 0.27, wz] }, matrix), { color: '#141414', uv: 'none' });
    const hub = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12);
    bucket.add('metal', placed(hub, { position: [wx, 0.27, wz], rotation: [Math.PI / 2, 0, 0] }, matrix), { color: '#9a9a9a', uv: 'none' });
  }
  bucket.add('metal', rodGeo([0.62, 1.1, -0.3], [0.62, 1.1, 0.3], 0.018, 6).applyMatrix4(matrix), { color: '#222', uv: 'none' });
}

function addScooter(bucket, matrix, color = '#7d1d22') {
  const shape = new THREE.Shape([[-0.75, 0.32], [0.1, 0.32], [0.12, 0.42], [-0.15, 0.45], [-0.25, 0.75], [-0.78, 0.78], [-0.88, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  const cowl = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 });
  cowl.translate(0, 0, -0.25);
  bucket.add('paint', cowl.applyMatrix4(matrix), { color, uv: 'none' });
  bucket.add('paint', boxGeo(0.25, 0.32, -0.22, 0.38, 1.0, 0.22, matrix), { color, uv: 'none' }); // apron
  bucket.add('paint', boxGeo(-0.15, 0.3, -0.2, 0.28, 0.36, 0.2, matrix), { color: '#2a2a2a', uv: 'none' }); // floorboard
  bucket.add('plastic', boxGeo(-0.8, 0.8, -0.17, -0.2, 0.9, 0.17, matrix), { color: '#151515', uv: 'none' }); // seat
  bucket.add('metal', rodGeo([0.36, 0.95, 0], [0.32, 1.12, 0], 0.03, 6).applyMatrix4(matrix), { color: '#333', uv: 'none' });
  bucket.add('metal', rodGeo([0.32, 1.12, -0.33], [0.32, 1.12, 0.33], 0.02, 6).applyMatrix4(matrix), { color: '#222', uv: 'none' });
  bucket.add('paint', boxGeo(0.26, 1.06, -0.12, 0.4, 1.18, 0.12, matrix), { color, uv: 'none' });
  for (const wx of [0.45, -0.62]) {
    const tyre = new THREE.TorusGeometry(0.17, 0.06, 8, 16);
    bucket.add('cable', placed(tyre, { position: [wx, 0.23, 0] }, matrix), { color: '#141414', uv: 'none' });
  }
}

function addBicycle(bucket, matrix) {
  const c = '#18191b';
  const rear = [-0.52, 0.36, 0];
  const front = [0.52, 0.36, 0];
  const crank = [-0.02, 0.32, 0];
  const seat = [-0.18, 0.86, 0];
  const head = [0.38, 0.9, 0];
  for (const [a, b] of [[rear, crank], [crank, seat], [seat, rear], [seat, head], [crank, head], [head, front]]) {
    bucket.add('metal', rodGeo(a, b, 0.018, 5).applyMatrix4(matrix), { color: c, uv: 'none' });
  }
  for (const p of [rear, front]) {
    const wheel = new THREE.TorusGeometry(0.34, 0.016, 5, 28);
    bucket.add('cable', placed(wheel, { position: p }, matrix), { color: '#111', uv: 'none' });
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2;
      bucket.add('metal', rodGeo(p, [p[0] + Math.cos(a) * 0.33, p[1] + Math.sin(a) * 0.33, 0], 0.004, 3).applyMatrix4(matrix), { color: '#8a8a8a', uv: 'none' });
    }
  }
  bucket.add('plastic', boxGeo(-0.28, 0.86, -0.07, -0.08, 0.92, 0.07, matrix), { color: '#2b1a12', uv: 'none' });
  bucket.add('metal', rodGeo([0.38, 1.0, -0.28], [0.38, 1.0, 0.28], 0.015, 5).applyMatrix4(matrix), { color: c, uv: 'none' });
  bucket.add('metal', boxGeo(-0.7, 0.62, -0.12, -0.3, 0.64, 0.12, matrix), { color: c, uv: 'none' }); // carrier
}

function addChaiStall(bucket, matrix, lights) {
  bucket.add('wood', boxGeo(-0.9, 0.55, -0.55, 0.9, 1.0, 0.55, matrix), { color: '#7a4f2c', tile: 1 });
  bucket.add('wood', boxGeo(-0.92, 0.98, -0.57, 0.92, 1.03, 0.57, matrix), { color: '#5c3a1f', tile: 1 });
  for (const [x, z] of [[-0.8, -0.45], [0.8, -0.45], [-0.8, 0.45], [0.8, 0.45]]) bucket.add('metal', boxGeo(x - 0.03, 0, z - 0.03, x + 0.03, 0.55, z + 0.03, matrix), { color: '#333' });
  const stove = new THREE.CylinderGeometry(0.16, 0.18, 0.12, 12);
  bucket.add('metal', placed(stove, { position: [0.35, 1.09, 0] }, matrix), { color: '#2b2b2b', uv: 'none' });
  const kettle = new THREE.CylinderGeometry(0.15, 0.19, 0.28, 14);
  bucket.add('metal', placed(kettle, { position: [0.35, 1.29, 0] }, matrix), { color: '#b9bcbf', uv: 'none' });
  bucket.add('metal', rodGeo([0.48, 1.3, 0], [0.62, 1.42, 0], 0.025, 6).applyMatrix4(matrix), { color: '#b9bcbf', uv: 'none' });
  for (let k = 0; k < 7; k += 1) {
    const glass = new THREE.CylinderGeometry(0.03, 0.025, 0.08, 8);
    bucket.add('glass', placed(glass, { position: [-0.6 + k * 0.09, 1.07, 0.3] }, matrix), { color: '#c58a4a', uv: 'none' });
  }
  for (let k = 0; k < 3; k += 1) {
    const jar = new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10);
    bucket.add('glass', placed(jar, { position: [-0.55 + k * 0.22, 1.14, -0.25] }, matrix), { color: '#d9c38a', uv: 'none' });
  }
  // blue tarp awning on bamboo poles
  for (const [x, z] of [[-1.0, -0.8], [1.0, -0.8], [-1.0, 0.9], [1.0, 0.9]]) bucket.add('wood', rodGeo([x, 0, z], [x, z > 0 ? 2.25 : 2.5, z], 0.03, 6).applyMatrix4(matrix), { color: '#b08850', uv: 'none' });
  const tarp = new THREE.PlaneGeometry(2.3, 2.0, 4, 4);
  const p = tarp.attributes.position;
  for (let i = 0; i < p.count; i += 1) p.setZ(i, -0.06 * Math.cos(p.getX(i) * 1.4) * Math.cos(p.getY(i) * 1.5));
  tarp.computeVertexNormals();
  bucket.add('fabric', placed(tarp, { position: [0, 2.4, 0.05], rotation: [-Math.PI / 2 + 0.12, 0, 0] }, matrix), { color: '#1f5fa8', uv: 'none' });
  // bulb
  bucket.add('emissive', placed(new THREE.SphereGeometry(0.06, 8, 6), { position: [0, 2.2, 0] }, matrix), { color: new THREE.Color(4, 3, 1.6), uv: 'none' });
  lights.push({ position: new THREE.Vector3(0, 2.1, 0).applyMatrix4(matrix), color: '#ffc477', intensity: 9, distance: 9 });
  // bench
  bucket.add('wood', boxGeo(-1.0, 0.42, 1.25, 1.0, 0.48, 1.6, matrix), { color: '#6a4426', tile: 1 });
  for (const x of [-0.85, 0.85]) bucket.add('wood', boxGeo(x - 0.04, 0, 1.3, x + 0.04, 0.42, 1.55, matrix), { color: '#4e311b', tile: 1 });
}

function addPlasticChair(bucket, matrix, color) {
  bucket.add('plastic', boxGeo(-0.22, 0.42, -0.22, 0.22, 0.46, 0.22, matrix), { color, uv: 'none' });
  bucket.add('plastic', boxGeo(-0.22, 0.46, -0.24, 0.22, 0.88, -0.2, matrix), { color, uv: 'none' });
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) bucket.add('plastic', rodGeo([x * 1.15, 0, z * 1.15], [x, 0.43, z], 0.022, 5).applyMatrix4(matrix), { color, uv: 'none' });
}

function addShrine(bucket, matrix) {
  bucket.add('plaster', boxGeo(-0.6, 0, -0.45, 0.6, 1.5, 0.45, matrix), { color: '#f3efe6' });
  bucket.add('plaster', boxGeo(-0.7, 1.5, -0.55, 0.7, 1.62, 0.55, matrix), { color: '#e07a1f' });
  const dome = new THREE.ConeGeometry(0.5, 0.7, 8);
  bucket.add('plaster', placed(dome, { position: [0, 1.97, 0] }, matrix), { color: '#e98b2a' });
  bucket.add('interior', boxGeo(-0.35, 0.45, 0.44, 0.35, 1.2, 0.46, matrix), { color: '#5a1d10' });
  bucket.add('metal', rodGeo([0.45, 1.6, 0], [0.45, 3.6, 0], 0.02, 5).applyMatrix4(matrix), { color: '#8b6b3d', uv: 'none' });
  const flag = new THREE.BufferGeometry();
  flag.setAttribute('position', new THREE.Float32BufferAttribute([0.45, 3.6, 0, 1.25, 3.35, 0.05, 0.45, 3.1, 0], 3));
  flag.computeVertexNormals();
  bucket.add('fabric', flag.applyMatrix4(matrix), { color: '#ff7b00', uv: 'none' });
  // marigold garland on the front
  for (let k = 0; k <= 14; k += 1) {
    const t = k / 14;
    const ball = new THREE.IcosahedronGeometry(0.05, 0);
    bucket.add('plastic', placed(ball, { position: [-0.45 + t * 0.9, 1.42 - Math.sin(t * Math.PI) * 0.25, 0.48] }, matrix), { color: k % 2 ? '#ff9f1c' : '#ffcf1c', uv: 'none' });
  }
}

// String of festive bulbs ("jhalar") along a hanging cable.
function addBulbString(bucket, a, b, sag, spacing, palette, rand) {
  const pts = catenary(a, b, sag, 24);
  bucket.add('cable', cableGeo(pts, 0.008, 3), { color: '#101010', uv: 'none' });
  const curve = new THREE.CatmullRomCurve3(pts);
  const count = Math.floor(curve.getLength() / spacing);
  for (let i = 0; i < count; i += 1) {
    const p = curve.getPointAt((i + 0.5) / count);
    const c = palette[Math.floor(rand() * palette.length)];
    bucket.add('emissive', placed(new THREE.SphereGeometry(0.032, 6, 4), { position: [p.x, p.y - 0.03, p.z] }), { color: c, uv: 'none' });
  }
}

function addMarigoldSwag(bucket, a, b, sag) {
  const pts = catenary(a, b, sag, 30);
  const curve = new THREE.CatmullRomCurve3(pts);
  const count = Math.floor(curve.getLength() / 0.07);
  for (let i = 0; i < count; i += 1) {
    const p = curve.getPointAt(i / count);
    bucket.add('plastic', placed(new THREE.IcosahedronGeometry(0.045, 0), { position: [p.x, p.y, p.z] }), { color: i % 6 < 3 ? '#ff8c00' : '#ffc300', uv: 'none' });
  }
}

function addLaundryLine(bucket, a, b, sag, rand) {
  const pts = catenary(a, b, sag, 20);
  bucket.add('cable', cableGeo(pts, 0.007, 3), { color: '#2a2a2a', uv: 'none' });
  const curve = new THREE.CatmullRomCurve3(pts);
  const len = curve.getLength();
  let s = 0.4 + rand() * 0.5;
  while (s < len - 0.5) {
    const t = s / len;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const sari = rand() < 0.2;
    const w = sari ? 0.9 : 0.35 + rand() * 0.4;
    const h = sari ? 1.6 + rand() * 0.8 : 0.4 + rand() * 0.45;
    const cloth = new THREE.PlaneGeometry(w, h);
    cloth.translate(0, -h / 2, 0);
    const yaw = Math.atan2(tan.x, tan.z) + Math.PI / 2;
    bucket.add('fabric', placed(cloth, { position: [p.x, p.y, p.z], rotation: [0, yaw, (rand() - 0.5) * 0.08] }), { color: CLOTHES[Math.floor(rand() * CLOTHES.length)], uv: 'none' });
    s += w + 0.08 + rand() * 0.3;
  }
}

export function buildGully() {
  const rand = seeded(2025);
  const bucket = new PartBucket();
  const boxes = [];
  const shopLights = [];
  const lights = [];
  let signIndex = 0;
  const signs = { next: () => (signIndex++) % SIGNS.length };

  // Sides of the chowk (fade when in the way). West faces +x, east faces -x.
  let block = 1;
  block = addRow(bucket, { originM: makeMatrix(-21, 34, Math.PI / 2), length: 68, rand, blockStart: block, signs, lights: shopLights, boxes });
  block = addRow(bucket, { originM: makeMatrix(21, -34, -Math.PI / 2), length: 68, rand, blockStart: block, signs, lights: shopLights, boxes });
  // Ends of the chowk, each with a 10 m gully opening in the middle.
  block = addRow(bucket, { originM: makeMatrix(-21, -34, 0), length: 16, rand, blockStart: block, signs, lights: shopLights, boxes });
  block = addRow(bucket, { originM: makeMatrix(5, -34, 0), length: 16, rand, blockStart: block, signs, lights: shopLights, boxes });
  block = addRow(bucket, { originM: makeMatrix(21, 34, Math.PI), length: 16, rand, blockStart: block, signs, lights: shopLights, boxes });
  block = addRow(bucket, { originM: makeMatrix(-5, 34, Math.PI), length: 16, rand, blockStart: block, signs, lights: shopLights, boxes });
  // The gullies beyond (never in the camera's way).
  const lane = { rand, blockStart: 0, signs, lights: shopLights, boxes, fade: false, floorsRange: [3, 5], depth: 8 };
  addRow(bucket, { ...lane, originM: makeMatrix(-5, -44, Math.PI / 2), length: 70 });
  addRow(bucket, { ...lane, originM: makeMatrix(5, -114, -Math.PI / 2), length: 70 });
  addRow(bucket, { ...lane, originM: makeMatrix(-5, 114, Math.PI / 2), length: 70 });
  addRow(bucket, { ...lane, originM: makeMatrix(5, 44, -Math.PI / 2), length: 70 });
  // lane ends (a wall of buildings far away closes the view)
  addRow(bucket, { ...lane, originM: makeMatrix(-8, -114, 0), length: 16 });
  addRow(bucket, { ...lane, originM: makeMatrix(8, 114, Math.PI), length: 16 });

  // Electric poles, wires, lamps.
  addPole(bucket, 16.8, -12, { transformer: true, lampDir: 1 }, lights);
  addPole(bucket, -16.8, 11, { lampDir: -1 }, lights);
  const wires = [
    [[16.8, 8.5, -12], [-21, 8.9, -15.5], 0.9], [[16.8, 8.5, -12], [-21, 9.6, -9], 1.1], [[16.8, 8.4, -12], [21, 8.8, -22], 0.3],
    [[16.8, 8.4, -12], [21, 9.4, 2], 0.5], [[-16.8, 8.5, 11], [21, 9.0, 8], 1.0], [[-16.8, 8.5, 11], [21, 10.2, 17], 1.2],
    [[-16.8, 8.4, 11], [-21, 9.1, 24], 0.35], [[-16.8, 8.4, 11], [16.8, 8.4, -12], 1.4], [[-21, 10.5, -27], [21, 11.2, -25], 1.5],
    [[-21, 7.6, 28], [21, 8.2, 30], 1.3], [[-21, 9.8, 2], [21, 9.2, -4], 1.6], [[-21, 7.4, -30], [-5, 8.2, -34], 0.4],
    [[5, 7.9, -34], [21, 7.2, -31], 0.5], [[-5, 8.4, 34], [-21, 8.8, 30], 0.4], [[21, 8.6, 31], [5, 8.0, 34], 0.45],
  ];
  for (const [a, b, sag] of wires) bucket.add('cable', cableGeo(catenary(a, b, sag)), { color: '#111214', uv: 'none' });
  for (let k = 0; k < 10; k += 1) {
    // cables hugging the facades
    const side = k % 2 ? 1 : -1;
    const z0 = -32 + rand() * 30;
    bucket.add('cable', cableGeo(catenary([side * 20.85, 3.6 + rand() * 0.8, z0], [side * 20.85, 3.5 + rand() * 0.8, z0 + 8 + rand() * 20], 0.35)), { color: '#151617', uv: 'none' });
  }

  // Festive bulb strings across the square and along the shop fronts.
  const warm = [new THREE.Color(4, 2.4, 0.8), new THREE.Color(4, 1.1, 0.6), new THREE.Color(0.9, 3.2, 1.2), new THREE.Color(1.0, 1.6, 4), new THREE.Color(4, 3.4, 1.6)];
  addBulbString(bucket, [-21, 7.2, -24], [21, 7.6, -22], 1.6, 0.32, warm, rand);
  addBulbString(bucket, [-21, 7.8, 20], [21, 7.4, 23], 1.7, 0.32, warm, rand);
  for (const side of [-1, 1]) {
    for (let z = -32; z < 32; z += 8) addBulbString(bucket, [side * 20.6, 3.3, z], [side * 20.6, 3.3, z + 8], 0.35, 0.22, warm, rand);
  }
  // Marigold garlands over a few shop fronts.
  for (const z of [-26, -10, 6, 22]) addMarigoldSwag(bucket, [-20.55, 2.95, z], [-20.55, 2.95, z + 4.5], 0.4);
  for (const z of [-20, -4, 14]) addMarigoldSwag(bucket, [20.55, 2.95, z], [20.55, 2.95, z + 4.5], 0.4);

  // Laundry lines across the gullies.
  for (let k = 0; k < 9; k += 1) {
    const z = -40 - k * 7 - rand() * 3;
    addLaundryLine(bucket, [-5.2, 4.5 + rand() * 5, z], [5.2, 4.5 + rand() * 5, z + (rand() - 0.5) * 3], 0.5, rand);
    addLaundryLine(bucket, [-5.2, 4.5 + rand() * 5, -z], [5.2, 4.5 + rand() * 5, -z + (rand() - 0.5) * 3], 0.5, rand);
  }

  // Street life.
  addAutoRickshaw(bucket, makeMatrix(18.2, -3.5, -Math.PI / 2 + 0.12));
  addScooter(bucket, makeMatrix(-18.2, -6.5, Math.PI / 2 - 0.4), '#7d1d22');
  addScooter(bucket, makeMatrix(-18.6, -4.9, Math.PI / 2 - 0.35), '#c9ced3');
  addBicycle(bucket, makeMatrix(-20.15, -17.5, -Math.PI / 2 + 0.05).multiply(new THREE.Matrix4().makeRotationX(-0.18)));
  addChaiStall(bucket, makeMatrix(18.0, 12.5, -Math.PI / 2), lights);
  addPlasticChair(bucket, makeMatrix(16.6, 10.2, 0.6), '#c8102e');
  addPlasticChair(bucket, makeMatrix(16.9, 15.4, 2.4), '#1f5fa8');
  addShrine(bucket, makeMatrix(19.6, -30.5, -Math.PI / 2 - 0.3));
  // sand + brick pile (someone is building a floor)
  const sand = new THREE.SphereGeometry(1.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  bucket.add('ground', placed(sand, { position: [-18.4, 0, 23.5], scale: [1, 0.45, 0.8] }), { color: '#c9a878', tile: 2 });
  for (let k = 0; k < 40; k += 1) {
    const bx = -16.8 + (k % 5) * 0.24;
    const by = Math.floor(k / 10) * 0.09;
    const bz = 21.2 + (Math.floor(k / 5) % 2) * 0.12;
    bucket.add('plastic', boxGeo(bx, by, bz, bx + 0.22, by + 0.075, bz + 0.11), { color: k % 3 ? '#a0452e' : '#8d3b27', uv: 'none' });
  }
  // municipal dustbin
  bucket.add('paint', boxGeo(16.4, 0, -22.6, 17.4, 1.0, -21.8), { color: '#2b6e3f', uv: 'none' });
  // low compound wall (chalk wicket is drawn on it)
  bucket.add('plaster', boxGeo(-15.2, 0, 32.4, -6.8, 1.7, 32.7), { color: '#e2d6bf', block: 0 });

  const geometries = bucket.build();
  return { geometries, boxes, lights, shopLights };
}
