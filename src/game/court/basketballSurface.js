import * as THREE from 'three';

const cache = new Map();
const PALETTES = {
  1: { base: '#b65d31', roughness: 232 },
  2: { base: '#b4561f', roughness: 178 },
  3: { base: '#b87942', roughness: 168 },
  4: { base: '#874623', roughness: 180 },
  5: { base: '#d9ae58', roughness: 92 },
};

export function normalizeBallTier(tier) {
  return Math.min(5, Math.max(1, Math.round(Number(tier) || 2)));
}

function leagueBadge(ctx, x, y) {
  // A neutral star badge drawn in code (no real league logo).
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#1c150e'; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e9dcc4'; ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 ? 7 : 16, angle = -Math.PI / 2 + i * Math.PI / 5;
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function stamp(ctx, tier, x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1c150e';
  if (tier === 1) {
    ctx.font = '900 31px Arial'; ctx.fillText('STREET', 0, -8);
    ctx.font = 'bold 12px Arial'; ctx.fillText('ALL SURFACE / RUBBER', 0, 20);
  } else if (tier === 2) {
    ctx.font = 'italic 900 40px Arial'; ctx.fillText('LEGENDS', 0, -16);
    ctx.fillRect(-70, 9, 140, 2);
    ctx.font = 'bold 16px Arial'; ctx.fillText('OFFICIAL GAME BALL', 0, 27);
    ctx.font = 'bold 11px Arial'; ctx.fillText('INDOOR  •  SIZE 7', 0, 48);
  } else if (tier === 3) {
    ctx.font = 'bold 27px Georgia'; ctx.fillText('GENUINE', 0, -17);
    ctx.font = 'bold 25px Georgia'; ctx.fillText('LEATHER', 0, 10);
    ctx.font = '11px Arial'; ctx.fillText('FULL GRAIN  /  INDOOR', 0, 38);
  } else if (tier === 4) {
    ctx.font = 'italic bold 40px Georgia'; ctx.fillText('Courtside', -13, -17);
    ctx.font = 'bold 11px Arial'; ctx.fillText('OFFICIAL GAME BALL', -13, 16);
    ctx.font = 'bold 9px Arial'; ctx.fillText('GENUINE LEATHER  •  SIZE 7', -13, 35);
    leagueBadge(ctx, 93, -9);
  } else {
    ctx.strokeStyle = '#262015'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 96, 46, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.font = 'bold 26px Georgia'; ctx.fillText('MVP ★ 24K', 0, -4);
    ctx.font = 'bold 10px Arial'; ctx.fillText('CHAMPIONSHIP EDITION', 0, 22);
  }
  ctx.restore();
}

// Tangent-space normal map (OpenGL convention) from a greyscale height canvas.
// Wraps horizontally because the ball's texture wraps around the sphere.
function heightToNormal(heightCanvas, strength) {
  const { width: W, height: H } = heightCanvas;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const octx = out.getContext('2d');
  const image = octx.createImageData(W, H);
  const h = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      // Image y runs down, texture v runs up: flip the y slope.
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * W + x) * 4;
      image.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      image.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      image.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      image.data[i + 3] = 255;
    }
  }
  octx.putImageData(image, 0, 0);
  return out;
}

export function getBasketballTextures(tier = 2) {
  const grade = normalizeBallTier(tier);
  if (cache.has(grade)) return cache.get(grade);
  const palette = PALETTES[grade];
  const W = 1024, H = 512;
  let seed = 971 + grade * 31;
  const rand = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;
  const canvases = Array.from({ length: 4 }, () => {
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; return canvas;
  });
  const [ctx, bump, rough, metal] = canvases.map((canvas) => canvas.getContext('2d'));
  const fill = (target, color) => { target.fillStyle = color; target.fillRect(0, 0, W, H); };
  fill(ctx, palette.base); fill(bump, '#929292');
  fill(rough, `rgb(${palette.roughness},${palette.roughness},${palette.roughness})`);
  fill(metal, grade === 5 ? '#f8f8f8' : '#000');

  // Irregular, dense grain in albedo, height and roughness. No baked lighting.
  for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 5) {
    const px = x + rand() * 3, py = y + rand() * 3, radius = 1.1 + rand() * 0.9;
    ctx.fillStyle = `rgba(38,17,5,${0.04 + rand() * 0.13})`;
    ctx.beginPath(); ctx.ellipse(px, py, radius * 1.3, radius, rand(), 0, Math.PI * 2); ctx.fill();
    const height = 160 + Math.floor(rand() * 65);
    bump.fillStyle = `rgb(${height},${height},${height})`;
    bump.beginPath(); bump.arc(px, py, radius, 0, Math.PI * 2); bump.fill();
    rough.fillStyle = `rgba(255,255,255,${rand() * 0.2})`; rough.fillRect(px, py, 2, 2);
  }
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = `rgba(45,20,7,${rand() * 0.035})`;
    ctx.beginPath(); ctx.ellipse(rand() * W, rand() * H, 8 + rand() * 40, 2 + rand() * 10, rand() * 3, 0, Math.PI * 2); ctx.fill();
  }
  if (grade === 5) {
    const carbon = new Path2D();
    for (const center of [W * 0.25, W * 0.75]) {
      carbon.moveTo(center, 0);
      for (let y = 0; y <= H; y += 4) carbon.lineTo(center + Math.sin(y / H * Math.PI) * 65, y);
      for (let y = H; y >= 0; y -= 4) carbon.lineTo(center - Math.sin(y / H * Math.PI) * 65, y);
      carbon.closePath();
    }
    ctx.fillStyle = '#15191e'; ctx.fill(carbon);
    metal.fillStyle = '#0a0a0a'; metal.fill(carbon);
    rough.fillStyle = '#828282'; rough.fill(carbon);
    bump.fillStyle = '#999'; bump.fill(carbon);
    ctx.save(); ctx.clip(carbon);
    for (let y = 0; y < H; y += 6) for (let x = 0; x < W; x += 6) {
      ctx.fillStyle = (Math.floor(x / 6) + Math.floor(y / 6)) % 2 ? '#252b31' : '#0e1115';
      ctx.fillRect(x, y, 5, 3); ctx.fillStyle = '#30353a'; ctx.fillRect(x, y, 1, 3);
    }
    ctx.restore();
    for (let i = 0; i < 1800; i++) {
      const x = rand() * W, y = rand() * H;
      if (!ctx.isPointInPath(carbon, x, y)) {
        ctx.fillStyle = `rgba(255,240,194,${rand() * 0.12})`; ctx.fillRect(x, y, 4 + rand() * 18, 0.5);
      }
    }
  }
  if (grade === 1) for (let i = 0; i < 100; i++) {
    ctx.strokeStyle = `rgba(235,221,192,${0.04 + rand() * 0.2})`; ctx.lineWidth = 0.4 + rand();
    const x = rand() * W, y = rand() * H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rand() * 35, y + rand() * 8); ctx.stroke();
  }

  const seams = new Path2D();
  seams.moveTo(0, H / 2); seams.lineTo(W, H / 2);
  for (const x of [0, W / 2, W]) { seams.moveTo(x, 0); seams.lineTo(x, H); }
  for (const center of [0.25, 0.75]) for (let y = 0; y <= H; y += 2) {
    const x = W * (center + 0.115 * Math.cos(y / H * Math.PI));
    if (y === 0) seams.moveTo(x, y); else seams.lineTo(x, y);
  }
  for (const [target, color, width] of [[ctx, '#5c351e', 10], [ctx, '#14120f', 6], [bump, '#181818', 8], [rough, '#ededed', 8], [metal, '#000', 9]]) {
    target.strokeStyle = color; target.lineWidth = grade === 1 ? width * 1.18 : width; target.stroke(seams);
  }
  for (const x of [W * 0.125, W * 0.625]) stamp(ctx, grade, x, H * 0.355);
  for (const target of [ctx, bump]) {
    target.fillStyle = '#181512'; target.beginPath(); target.arc(W * 0.43, H * 0.62, 5, 0, Math.PI * 2); target.fill();
  }
  // Normal map from the height (bump) canvas: crisper pebbles and grooves
  // than a bump map, and it doesn't shimmer at a distance.
  const normalCanvas = heightToNormal(canvases[1], 5.5);
  const textures = canvases.map((canvas, index) => {
    const texture = new THREE.CanvasTexture(canvas);
    if (index === 0) texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping; texture.anisotropy = 8;
    return texture;
  });
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.anisotropy = 8;
  const result = { map: textures[0], bumpMap: textures[1], roughnessMap: textures[2], metalnessMap: textures[3], normalMap };
  cache.set(grade, result);
  return result;
}
