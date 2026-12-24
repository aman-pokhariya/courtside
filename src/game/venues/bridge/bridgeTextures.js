// Canvas textures for Under the Bridge: original graffiti murals (no real
// crews, artists or brands), chain-link fence and the painted court surface.
import * as THREE from 'three';
import { seeded } from '../gully/streetKit.js';

const cache = new Map();

const MURALS = [
  { word: 'NEXT UP', colors: ['#ff3d7f', '#ffd23f'], bg: ['#1b998b', '#2e294e'], outline: '#111' },
  { word: 'BUCKETS', colors: ['#3fa7ff', '#b8f2ff'], bg: ['#f46036', '#5b2a86'], outline: '#0b0b0b' },
  { word: 'SWISH', colors: ['#c6ff00', '#00e5a0'], bg: ['#3d348b', '#e6007e'], outline: '#141414' },
  { word: 'CITY HOOPS', colors: ['#ffb400', '#ff5e00'], bg: ['#0f4c5c', '#1a1a2e'], outline: '#101010' },
];

function drawMural(ctx, x, y, w, h, mural, rand) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  // background wash with blobs
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, mural.bg[0]);
  bg.addColorStop(1, mural.bg[1]);
  ctx.fillStyle = bg;
  ctx.globalAlpha = 0.92;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = [mural.colors[0], mural.colors[1], '#ffffff', mural.bg[0]][i % 4];
    ctx.globalAlpha = 0.18 + rand() * 0.2;
    ctx.beginPath();
    ctx.arc(x + rand() * w, y + rand() * h, 30 + rand() * 120, 0, Math.PI * 2);
    ctx.fill();
  }
  // stars + arrows
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 9; i += 1) {
    const sx = x + rand() * w;
    const sy = y + rand() * h * 0.9;
    const r = 10 + rand() * 26;
    ctx.fillStyle = i % 2 ? '#ffffff' : mural.colors[1];
    ctx.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = k % 2 ? r * 0.42 : r;
      ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  // big letters: shadow, fat outline, gradient fill, highlights, drips
  ctx.globalAlpha = 1;
  const size = Math.min(h * 0.5, (w * 1.55) / mural.word.length);
  ctx.font = `900 ${size}px Impact, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const cx = x + w / 2;
  const cy = y + h * 0.52;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rand() - 0.5) * 0.12);
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillText(mural.word, 14, 14);
  ctx.strokeStyle = mural.outline;
  ctx.lineWidth = size * 0.2;
  ctx.strokeText(mural.word, 0, 0);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = size * 0.09;
  ctx.strokeText(mural.word, 0, 0);
  const fill = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  fill.addColorStop(0, mural.colors[1]);
  fill.addColorStop(1, mural.colors[0]);
  ctx.fillStyle = fill;
  ctx.fillText(mural.word, 0, 0);
  ctx.restore();
  for (let i = 0; i < 22; i += 1) {
    const dx = x + w * 0.12 + rand() * w * 0.76;
    const dy = cy + size * 0.3 + rand() * 12;
    const len = 20 + rand() * 90;
    ctx.fillStyle = rand() < 0.5 ? mural.colors[0] : mural.colors[1];
    ctx.fillRect(dx, dy, 4 + rand() * 4, len);
    ctx.beginPath();
    ctx.arc(dx + 3.5, dy + len, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // small tags
  ctx.font = 'italic 700 34px "Segoe Script", "Brush Script MT", cursive';
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = ['#ffffff', '#111111', '#ff2d55', '#00d1ff'][i % 4];
    ctx.save();
    ctx.translate(x + 40 + rand() * (w - 120), y + 40 + rand() * (h - 60));
    ctx.rotate((rand() - 0.5) * 0.5);
    ctx.fillText(['zk', 'R3X', 'mo!', 'K2', 'ace'][i], 0, 0);
    ctx.restore();
  }
  // weathering: fade + concrete showing through
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i += 1) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * 0.5})`;
    ctx.fillRect(x + rand() * w, y + rand() * h, 1 + rand() * 4, 1 + rand() * 4);
  }
  const fadeBottom = ctx.createLinearGradient(0, y + h * 0.85, 0, y + h);
  fadeBottom.addColorStop(0, 'rgba(0,0,0,0)');
  fadeBottom.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = fadeBottom;
  ctx.fillRect(x, y + h * 0.85, w, h * 0.15);
  ctx.restore();
}

// 2 x 2 atlas of murals (each 1024 x 512), transparent around the paint.
export function getGraffitiAtlas() {
  if (cache.has('graffiti')) return cache.get('graffiti');
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seeded(9);
  MURALS.forEach((mural, i) => drawMural(ctx, (i % 2) * 1024 + 8, Math.floor(i / 2) * 512 + 8, 1008, 496, mural, rand));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set('graffiti', texture);
  return texture;
}

export function muralCellUV(i) {
  const col = i % 2;
  const row = Math.floor(i / 2);
  return [col / 2, 1 - (row + 1) / 2, (col + 1) / 2, 1 - row / 2];
}

// Galvanised chain-link: 4 x 4 diamonds per tile on transparent.
export function getChainLinkTexture() {
  if (cache.has('chain')) return cache.get('chain');
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.strokeStyle = '#d9dde0';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  const step = S / 4;
  for (let i = -4; i <= 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step + S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * step, S);
    ctx.lineTo(i * step + S, 0);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set('chain', texture);
  return texture;
}

// Painted court on asphalt: green playing area, red keys + border, wear.
// Same 22 x 42 m layout as the lines (drawn 2 m bigger on every side).
export function getCourtPaintTexture() {
  if (cache.has('paint')) return cache.get('paint');
  const W = 1040; // 26 m
  const H = 1840; // 46 m  (40 px per metre)
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const rand = seeded(31);
  const m = (v) => v * 40;
  ctx.fillStyle = '#a3322e'; // red border band
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2f6b4f'; // green court
  ctx.fillRect(m(2 + 0.39), m(2 + 0.39), m(22 - 0.78), m(42 - 0.78));
  // keys (lanes) in red: 240 x 390 px of the 1024 x 2048 court canvas
  const kx = (240 / 1024) * 22;
  const ky = (390 / 2048) * 42;
  const pad = (18 / 2048) * 42;
  ctx.fillStyle = '#a3322e';
  ctx.fillRect(m(2 + 11 - kx / 2), m(2 + pad), m(kx), m(ky));
  ctx.fillRect(m(2 + 11 - kx / 2), m(2 + 42 - pad - ky), m(kx), m(ky));
  ctx.beginPath();
  ctx.arc(m(13), m(23), m((128 / 1024) * 22), 0, Math.PI * 2);
  ctx.fill();
  // aggregate grain + scuffs + bare patches (asphalt shows through)
  for (let i = 0; i < 26000; i += 1) {
    ctx.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${rand() * 0.16})` : `rgba(255,255,255,${rand() * 0.08})`;
    ctx.fillRect(rand() * W, rand() * H, 1 + rand() * 2, 1 + rand() * 2);
  }
  for (let i = 0; i < 60; i += 1) {
    ctx.strokeStyle = `rgba(20,20,20,${0.05 + rand() * 0.08})`;
    ctx.lineWidth = 6 + rand() * 18;
    ctx.beginPath();
    const sx = rand() * W;
    const sy = rand() * H;
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(sx + (rand() - 0.5) * 160, sy + (rand() - 0.5) * 160, sx + (rand() - 0.5) * 260, sy + (rand() - 0.5) * 260);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 140; i += 1) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 6 + rand() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.5 + rand() * 0.45})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set('paint', texture);
  return texture;
}
