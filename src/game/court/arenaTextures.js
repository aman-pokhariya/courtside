import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

const cache = new Map();
function canvasTexture(width, height, draw, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d', { willReadFrequently: true }), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
function cached(key, factory) {
  if (!cache.has(key)) cache.set(key, factory());
  return cache.get(key);
}
function text(ctx, value, x, y, size, color = '#e9eef4', weight = 'bold') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px Arial`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(value, x, y);
}
function ledGrid(ctx, w, h) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
}

export function getBackboardMarkings() {
  return cached('backboard', () => canvasTexture(1024, 640, (ctx) => {
    ctx.strokeStyle = '#f8faf8'; ctx.lineWidth = 13;
    ctx.strokeRect(22, 22, 980, 596);
    ctx.strokeRect(348, 298, 328, 250);
    ctx.fillStyle = '#e63935'; ctx.fillRect(34, 10, 956, 6);
  }));
}

function digit(ctx, value, x, y, scale) {
  const segments = { 2: [0, 1, 3, 4, 6], 4: [1, 2, 3, 5] };
  const bars = [[8, 0, 44, 8], [52, 8, 8, 46], [0, 8, 8, 46], [8, 54, 44, 8], [0, 62, 8, 46], [52, 62, 8, 46], [8, 108, 44, 8]];
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  bars.forEach(([bx, by, w, h], index) => {
    ctx.fillStyle = segments[value].includes(index) ? '#ff4b24' : '#2c120e';
    ctx.fillRect(bx, by, w, h);
  });
  ctx.restore();
}

export function getShotClockTexture() {
  return cached('shot-clock', () => canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#080908'; ctx.fillRect(0, 0, 512, 256);
    digit(ctx, 2, 112, 18, 1.8); digit(ctx, 4, 284, 18, 1.8);
    text(ctx, 'SHOT CLOCK', 256, 240, 14, '#9ba3a8'); ledGrid(ctx, 512, 256);
  }));
}

// The centre-hung jumbotron. "board" is plain data from the game screen:
// { title, leftLabel, leftValue, rightLabel, rightValue, center, centerColor, line1, line2 }
function drawScoreboard(ctx, board = {}) {
  const w = 1024, h = 512;
  const accent = board.accent || "#ffb703";
  ctx.fillStyle = "#07121d"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accent; ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8);
  text(ctx, board.title || "C O U R T S I D E   L E G E N D S", 512, 58, 34);
  ctx.fillStyle = "#11263a"; ctx.fillRect(34, 105, 956, 269);
  text(ctx, board.leftLabel || "SCORE", 195, 142, 22, "#9cb1c3");
  text(ctx, String(board.leftValue ?? 0).padStart(2, "0"), 195, 258, 126);
  text(ctx, board.rightLabel || "STREAK", 829, 142, 22, "#9cb1c3");
  text(ctx, String(board.rightValue ?? 0).padStart(2, "0"), 829, 258, 126);
  text(ctx, board.center ?? "CL", 512, 222, board.center && String(board.center).length > 3 ? 64 : 104, board.centerColor || accent);
  text(ctx, board.line1 || "SHOOTAROUND", 512, 330, 26, "#b7cbdc");
  text(ctx, board.line2 || "PICK A LEGEND. SHOOT FOR THE RECORD.", 512, 430, 30);
  ledGrid(ctx, w, h);
}

export function useScoreboardTexture(board) {
  const texture = useMemo(() => canvasTexture(1024, 512, (ctx) => drawScoreboard(ctx, {})), []);
  const key = JSON.stringify(board ?? {});
  useEffect(() => {
    drawScoreboard(texture.image.getContext("2d", { willReadFrequently: true }), board ?? {});
    texture.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture, key]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function getScorerTexture() {
  return cached('scorer-table', () => canvasTexture(1536, 256, (ctx) => {
    ctx.fillStyle = '#0b1725'; ctx.fillRect(0, 0, 1536, 256);
    ctx.fillStyle = '#dfab52'; ctx.fillRect(0, 0, 18, 256); ctx.fillRect(1518, 0, 18, 256);
    ctx.fillStyle = '#172d42'; ctx.fillRect(30, 24, 270, 208);
    text(ctx, 'CL', 164, 124, 105, '#ffb703');
    text(ctx, 'COURTSIDE LEGENDS', 900, 95, 62);
    text(ctx, 'OFFICIAL SCORER  /  SHOOT FOR THE RECORD', 900, 175, 24, '#a9bfd2');
    ledGrid(ctx, 1536, 256);
  }));
}
