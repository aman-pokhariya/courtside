// Geometry and textures for the hoops (see Hoop.jsx): a real knotted net
// (diamond mesh), chain links, and painted / rusty backboard faces.
// Everything is generated in code and cached, so more venues cost nothing extra.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const cache = new Map();
function cached(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}

function seededRandom(seed) {
  let state = Math.max(1, Math.floor(seed) % 2147483647);
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

// ---------- Net ----------

// Knots of a basketball net: N loops hang from the rim hooks, each row
// offset by half a step, so the strands form diamonds as in a real net.
// Units are metres, origin at the rim centre (the net hangs down from y=0).
export const NET_SHAPE = { top: 0.4, bottom: 0.215, depth: 0.52, cols: 12, rows: 6 };

function netKnots({ top, bottom, depth, cols, rows }) {
  const knots = [];
  for (let k = 0; k <= rows; k += 1) {
    const t = k / rows;
    // Narrows quickly at first, then hangs almost straight, like a real net.
    const radius = top + (bottom - top) * (1 - (1 - t) ** 1.7);
    const y = -depth * (t * 0.92 + t * t * 0.08);
    const row = [];
    for (let j = 0; j < cols; j += 1) {
      const angle = ((j + (k % 2) * 0.5) / cols) * Math.PI * 2;
      row.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    knots.push(row);
  }
  return knots;
}

// All strand segments [a, b]. `torn` removes some (mostly low ones) and adds dangling ends.
export function getNetSegments(style = 'nylon', seed = 1) {
  return cached(`segments:${style}:${seed}`, () => {
    const shape = NET_SHAPE;
    const knots = netKnots(shape);
    const segments = [];
    const rand = seededRandom(seed * 7919 + 13);
    for (let k = 0; k < shape.rows; k += 1) {
      for (let j = 0; j < shape.cols; j += 1) {
        const a = knots[k][j];
        const next = k % 2 === 0 ? (j - 1 + shape.cols) % shape.cols : (j + 1) % shape.cols;
        for (const b of [knots[k + 1][j], knots[k + 1][next]]) {
          if (style === 'torn') {
            // Lower rows are the most worn.
            const breakChance = 0.08 + (k / shape.rows) * 0.55;
            if (rand() < breakChance) {
              if (rand() < 0.45) {
                // A broken strand still hangs from its knot.
                const end = a.clone().lerp(b, 0.35 + rand() * 0.3);
                end.y -= 0.06 + rand() * 0.14;
                end.x *= 0.92;
                end.z *= 0.92;
                segments.push([a, end]);
              }
              continue;
            }
          }
          segments.push([a, b]);
        }
      }
    }
    return segments;
  });
}

const UP = new THREE.Vector3(0, 1, 0);

// One merged mesh of thin rope cylinders for a nylon (or torn) net.
export function getRopeNetGeometry(style = 'nylon', seed = 1, thickness = 0.0075) {
  return cached(`rope:${style}:${seed}:${thickness}`, () => {
    const parts = [];
    const dir = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    for (const [a, b] of getNetSegments(style, seed)) {
      dir.subVectors(b, a);
      const length = dir.length();
      const piece = new THREE.CylinderGeometry(thickness, thickness, length + thickness * 1.5, 5, 1, true);
      quat.setFromUnitVectors(UP, dir.normalize());
      mid.addVectors(a, b).multiplyScalar(0.5);
      piece.applyMatrix4(new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1)));
      parts.push(piece);
    }
    // Knots: tiny lumps where strands cross.
    const knots = netKnots(NET_SHAPE);
    for (let k = 1; k < knots.length; k += 1) {
      for (const knot of knots[k]) {
        const lump = new THREE.SphereGeometry(thickness * 1.7, 5, 3);
        lump.translate(knot.x, knot.y, knot.z);
        parts.push(lump);
      }
    }
    const merged = mergeGeometries(parts.map((part) => part.toNonIndexed()), false);
    parts.forEach((part) => part.dispose());
    merged.computeVertexNormals();
    merged.computeBoundingSphere();
    return merged;
  });
}

// Chain net: transforms for many small steel links along each strand,
// alternating 90 degrees like real chain.
export function getChainLinkMatrices(seed = 1, linkLength = 0.042) {
  return cached(`chain:${seed}:${linkLength}`, () => {
    const matrices = [];
    const dir = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const twist = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    for (const [a, b] of getNetSegments('chain', seed)) {
      dir.subVectors(b, a);
      const length = dir.length();
      dir.normalize();
      const count = Math.max(2, Math.round(length / linkLength));
      // Link torus lies in its XY plane; align its long (Y) axis with the strand.
      quat.setFromUnitVectors(UP, dir);
      for (let i = 0; i < count; i += 1) {
        pos.copy(a).addScaledVector(dir, (i + 0.5) * (length / count));
        twist.setFromAxisAngle(UP, i % 2 ? Math.PI / 2 : 0);
        const q = quat.clone().multiply(twist);
        matrices.push(new THREE.Matrix4().compose(pos, q, scale));
      }
    }
    return matrices;
  });
}

export function getChainLinkGeometry(linkLength = 0.042) {
  return cached(`link:${linkLength}`, () => {
    // An oval link: a torus stretched along Y.
    const geometry = new THREE.TorusGeometry(linkLength * 0.32, linkLength * 0.075, 5, 10);
    geometry.scale(0.75, 1.55, 1);
    return geometry;
  });
}

// ---------- Backboard faces ----------
// The board is 2.3 x 1.38 m, centred 3.48 m up; the rim top is at 3.05 m.
// Texture space: 1024 x 614 px over the board face (445 px per metre).
const BOARD_PX = { w: 1024, h: 614, perM: 1024 / 2.3 };

function boardCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = BOARD_PX.w;
  canvas.height = BOARD_PX.h;
  return canvas;
}

function drawBoardLines(ctx, color, inset = 18, width = 26) {
  const { w, h, perM } = BOARD_PX;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(inset + width / 2, inset + width / 2, w - inset * 2 - width, h - inset * 2 - width);
  // Shooter's square: bottom edge level with the rim (3.05 m), 0.77 x 0.58 m.
  const boardTop = 3.48 + 1.38 / 2;
  const sqW = 0.77 * perM;
  const sqTop = (boardTop - (3.05 + 0.58)) * perM;
  const sqBottom = (boardTop - 3.05) * perM;
  ctx.lineWidth = width * 0.8;
  ctx.strokeRect(w / 2 - sqW / 2, sqTop, sqW, sqBottom - sqTop);
}

function toTexture(canvas, srgb = true) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Painted steel (outdoor). lineColor: border + square paint.
export function getSteelBoardTextures(paint = '#f1efe9', lineColor = '#d6461f') {
  return cached(`steel:${paint}:${lineColor}`, () => {
    const color = boardCanvas();
    const rough = boardCanvas();
    const ctx = color.getContext('2d', { willReadFrequently: true });
    const rctx = rough.getContext('2d', { willReadFrequently: true });
    const { w, h } = BOARD_PX;
    const rand = seededRandom(91);
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = 'rgb(120,120,120)';
    rctx.fillRect(0, 0, w, h);
    // Weathering: faint grime streaks running down from the top, ball marks.
    for (let i = 0; i < 70; i += 1) {
      const x = rand() * w;
      const grad = ctx.createLinearGradient(x, 0, x, h * (0.3 + rand() * 0.7));
      grad.addColorStop(0, `rgba(70,62,50,${0.05 + rand() * 0.07})`);
      grad.addColorStop(1, 'rgba(70,62,50,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, 2 + rand() * 7, h);
    }
    for (let i = 0; i < 26; i += 1) {
      const x = w / 2 + (rand() - 0.5) * w * 0.55;
      const y = h * 0.25 + rand() * h * 0.5;
      ctx.fillStyle = `rgba(110,70,40,${0.05 + rand() * 0.08})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + rand() * 12, 15 + rand() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBoardLines(ctx, lineColor);
    drawBoardLines(rctx, 'rgb(95,95,95)');
    // Bolt heads in the corners.
    for (const [x, y] of [[60, 60], [w - 60, 60], [60, h - 60], [w - 60, h - 60], [w / 2, 48]]) {
      ctx.fillStyle = '#8b8f94';
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    return { map: toTexture(color), roughnessMap: toTexture(rough, false) };
  });
}

// Battered street board: chipped paint over rusty metal.
export function getRustyBoardTextures(paint = '#dcd6c8', lineColor = '#2b2b2b') {
  return cached(`rusty:${paint}:${lineColor}`, () => {
    const color = boardCanvas();
    const rough = boardCanvas();
    const ctx = color.getContext('2d', { willReadFrequently: true });
    const rctx = rough.getContext('2d', { willReadFrequently: true });
    const { w, h } = BOARD_PX;
    const rand = seededRandom(47);
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, h);
    rctx.fillStyle = 'rgb(140,140,140)';
    rctx.fillRect(0, 0, w, h);
    drawBoardLines(ctx, lineColor, 22, 22);
    // Rust patches and chipped paint.
    const rustColors = ['#7a3b1d', '#93471f', '#5c2c16', '#a65a2a', '#6e4a2f'];
    for (let i = 0; i < 260; i += 1) {
      const edge = rand() < 0.55;
      const x = edge ? (rand() < 0.5 ? rand() * 120 : w - rand() * 120) : rand() * w;
      const y = edge ? rand() * h : (rand() < 0.5 ? rand() * 90 : h - rand() * 110);
      const r = 3 + rand() * (edge ? 26 : 18);
      ctx.fillStyle = rustColors[Math.floor(rand() * rustColors.length)];
      ctx.globalAlpha = 0.35 + rand() * 0.6;
      ctx.beginPath();
      ctx.ellipse(x, y, r * (0.6 + rand()), r, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      rctx.fillStyle = 'rgb(235,235,235)';
      rctx.beginPath();
      rctx.ellipse(x, y, r * 0.9, r * 0.8, 0, 0, Math.PI * 2);
      rctx.fill();
    }
    ctx.globalAlpha = 1;
    // Rust drips from the bolt holes.
    for (const [x, y] of [[54, 54], [w - 54, 54], [54, h - 64], [w - 54, h - 64], [w / 2 - 90, 40], [w / 2 + 90, 40]]) {
      const grad = ctx.createLinearGradient(x, y, x, y + 120 + rand() * 120);
      grad.addColorStop(0, 'rgba(120,55,22,0.75)');
      grad.addColorStop(1, 'rgba(120,55,22,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - 3, y, 6 + rand() * 4, 240);
      ctx.fillStyle = '#3d2a1e';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Scuffs where the ball hits around the square.
    for (let i = 0; i < 40; i += 1) {
      const x = w / 2 + (rand() - 0.5) * 420;
      const y = 140 + rand() * 330;
      ctx.fillStyle = `rgba(60,40,25,${0.05 + rand() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(x, y, 14 + rand() * 10, 13 + rand() * 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return { map: toTexture(color), roughnessMap: toTexture(rough, false) };
  });
}

// White lines for clear boards (acrylic / glass), with transparency.
export function getClearBoardMarkings(lineColor = '#f8faf8') {
  return cached(`clear:${lineColor}`, () => {
    const canvas = boardCanvas();
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    drawBoardLines(ctx, lineColor, 16, 22);
    return toTexture(canvas);
  });
}

// Small tileable rust/grime texture for poles and arms.
export function getRustTexture() {
  return cached('rust-tile', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rand = seededRandom(5);
    ctx.fillStyle = '#5d4a3b';
    ctx.fillRect(0, 0, 256, 256);
    const colors = ['#7a3b1d', '#93471f', '#4b3a2e', '#a0582a', '#6b6258', '#3a302a'];
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
      ctx.globalAlpha = 0.25 + rand() * 0.5;
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 256, 2 + rand() * 9, 2 + rand() * 9, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const texture = toTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(1, 4);
    return texture;
  });
}
