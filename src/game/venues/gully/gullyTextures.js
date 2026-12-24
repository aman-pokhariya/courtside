// Hand-made canvas textures for the Gully Court: shop sign boards (Hindi +
// English, generic names, no real brands), a chalk cricket wicket on a wall,
// and soft puddle stains for the concrete.
import * as THREE from 'three';
import { seeded } from './streetKit.js';

const cache = new Map();
const DEVANAGARI = '"Nirmala UI", "Noto Sans Devanagari", Mangal, "Kohinoor Devanagari", sans-serif';
const LATIN = 'Anton, Impact, "Arial Black", sans-serif';

// 8 boards in a 2 x 4 atlas (each cell 1024 x 256).
export const SIGNS = [
  { hi: 'शर्मा जनरल स्टोर', en: 'SHARMA GENERAL STORE', bg: '#b3261e', fg: '#fff4d6', accent: '#ffd23f' },
  { hi: 'चाय  ·  नाश्ता', en: 'CHAI  ·  NASHTA  ·  BUN MASKA', bg: '#f2b705', fg: '#7a1010', accent: '#7a1010' },
  { hi: 'किराना स्टोर', en: 'KIRANA STORE', bg: '#1d6b3a', fg: '#ffffff', accent: '#ffd23f' },
  { hi: 'साइकिल रिपेयर', en: 'CYCLE REPAIR  ·  PUNCTURE', bg: '#1f4f9c', fg: '#ffffff', accent: '#ffcc00' },
  { hi: 'मोबाइल रिचार्ज', en: 'MOBILE RECHARGE  ·  XEROX', bg: '#e8661c', fg: '#ffffff', accent: '#1b1b1b' },
  { hi: 'गुप्ता मेडिकल', en: 'GUPTA MEDICAL STORE', bg: '#f4f1e8', fg: '#0f6b39', accent: '#0f6b39', cross: true },
  { hi: 'दूध डेयरी', en: 'MILK  ·  DAIRY  ·  PANEER', bg: '#7ec8e3', fg: '#0d2b45', accent: '#ffffff' },
  { hi: 'पान भंडार', en: 'PAAN BHANDAR', bg: '#6b1530', fg: '#ffe9b0', accent: '#ffd23f' },
];

export function signCellUV(index) {
  const col = index % 2;
  const row = Math.floor(index / 2);
  // flipY texture: v = 1 is the top of the canvas
  return [col / 2, 1 - (row + 1) / 4, (col + 1) / 2, 1 - row / 4];
}

function weather(ctx, x, y, w, h, rand, amount = 1) {
  // fading, dust, rust streaks from the top edge, chipped corners
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = `rgba(255,248,230,${0.08 * amount})`;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 26 * amount; i += 1) {
    const sx = x + rand() * w;
    const len = h * (0.2 + rand() * 0.8);
    const grad = ctx.createLinearGradient(0, y, 0, y + len);
    grad.addColorStop(0, `rgba(92,48,20,${0.25 + rand() * 0.3})`);
    grad.addColorStop(1, 'rgba(92,48,20,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sx, y, 2 + rand() * 7, len);
  }
  for (let i = 0; i < 900 * amount; i += 1) {
    ctx.fillStyle = rand() < 0.5 ? `rgba(40,30,20,${rand() * 0.18})` : `rgba(255,255,240,${rand() * 0.12})`;
    ctx.fillRect(x + rand() * w, y + rand() * h, 1 + rand() * 3, 1 + rand() * 3);
  }
  ctx.restore();
}

export function getSignAtlas() {
  if (cache.has('signs')) return cache.get('signs');
  const W = 2048;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seeded(77);
  SIGNS.forEach((sign, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = col * 1024;
    const y = row * 256;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, 1024, 256);
    ctx.clip();
    ctx.fillStyle = sign.bg;
    ctx.fillRect(x, y, 1024, 256);
    // painted border
    ctx.strokeStyle = sign.accent;
    ctx.lineWidth = 10;
    ctx.strokeRect(x + 14, y + 14, 1024 - 28, 256 - 28);
    ctx.fillStyle = sign.fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 104px ${DEVANAGARI}`;
    ctx.fillText(sign.hi, x + 512, y + 102, 900);
    ctx.font = `400 50px ${LATIN}`;
    ctx.fillText(sign.en, x + 512, y + 196, 920);
    if (sign.cross) {
      ctx.fillStyle = '#d0202a';
      ctx.fillRect(x + 58, y + 98, 90, 30);
      ctx.fillRect(x + 88, y + 68, 30, 90);
      ctx.fillRect(x + 876, y + 98, 90, 30);
      ctx.fillRect(x + 906, y + 68, 30, 90);
    }
    ctx.font = `600 28px ${LATIN}`;
    ctx.fillStyle = sign.fg;
    ctx.globalAlpha = 0.85;
    ctx.fillText('☎ 98XXX-XXXXX', x + 880, y + 234);
    ctx.globalAlpha = 1;
    weather(ctx, x, y, 1024, 256, rand, 1);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set('signs', texture);
  return texture;
}

// Chalk wicket (3 stumps + bails + crease) and some tally marks, on transparent.
export function getChalkWicketTexture() {
  if (cache.has('chalk')) return cache.get('chalk');
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seeded(5);
  const chalkLine = (x0, y0, x1, y1, width = 9) => {
    for (let k = 0; k < 3; k += 1) {
      ctx.strokeStyle = `rgba(245,245,240,${0.35 + rand() * 0.3})`;
      ctx.lineWidth = width * (0.6 + rand() * 0.5);
      ctx.beginPath();
      ctx.moveTo(x0 + (rand() - 0.5) * 4, y0 + (rand() - 0.5) * 4);
      ctx.lineTo(x1 + (rand() - 0.5) * 4, y1 + (rand() - 0.5) * 4);
      ctx.stroke();
    }
  };
  for (const x of [196, 256, 316]) chalkLine(x, 470, x + (rand() - 0.5) * 6, 160, 11);
  chalkLine(186, 158, 258, 154, 7);
  chalkLine(256, 154, 328, 158, 7);
  chalkLine(120, 474, 400, 470, 6);
  // tally marks + "4" + "OUT!"
  for (let i = 0; i < 4; i += 1) chalkLine(60 + i * 16, 80, 64 + i * 16, 130, 5);
  chalkLine(52, 120, 124, 92, 5);
  ctx.fillStyle = 'rgba(245,245,240,0.6)';
  ctx.font = '700 56px "Comic Sans MS", "Segoe Print", cursive';
  ctx.fillText('OUT!', 330, 110);
  // grain: erase random specks so it looks like chalk on rough plaster
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9000; i += 1) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * 0.8})`;
    ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  cache.set('chalk', texture);
  return texture;
}

// Soft, irregular wet-patch alpha.
export function getPuddleTexture(seed = 3) {
  const key = `puddle-${seed}`;
  if (cache.has(key)) return cache.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seeded(seed);
  for (let i = 0; i < 26; i += 1) {
    const x = 128 + (rand() - 0.5) * 120;
    const y = 128 + (rand() - 0.5) * 90;
    const r = 20 + rand() * 50;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  cache.set(key, texture);
  return texture;
}
