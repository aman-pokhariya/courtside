import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CHALLENGES, getChallengeProgress } from './courtChallenges.js';

const cache = new Map();
function canvasTexture(width, height, draw, color = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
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

export function getNetTexture() {
  return cached('braided-net', () => {
    const texture = canvasTexture(256, 256, (ctx) => {
      const rope = new Path2D();
      // Repeating diamonds meet exactly at tile edges; no cylinder diagonals.
      rope.moveTo(128, 0); rope.lineTo(256, 128); rope.lineTo(128, 256); rope.lineTo(0, 128); rope.closePath();
      ctx.lineJoin = 'round';
      for (const [width, color] of [[12, '#827e73'], [9, '#dedbd0'], [3, '#fffdf3']]) {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(rope);
      }
      ctx.setLineDash([2, 5]); ctx.strokeStyle = '#a59f90'; ctx.lineWidth = 6; ctx.stroke(rope);
      ctx.setLineDash([]);
      for (const [x, y] of [[128, 0], [0, 128], [256, 128], [128, 256]]) {
        ctx.fillStyle = '#e2dfd3'; ctx.beginPath(); ctx.ellipse(x, y, 8, 6, -0.5, 0, Math.PI * 2); ctx.fill();
      }
    });
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(12, 3);
    return texture;
  });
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

function drawScoreboard(ctx, shotsMade, challenge) {
  const w = 1024, h = 512;
  ctx.fillStyle = '#091521'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#e3aa48'; ctx.fillRect(0, 0, w, 8); ctx.fillRect(0, h - 8, w, 8);
  text(ctx, 'A M A N   A R E N A', 512, 58, 34);
  ctx.fillStyle = '#142a3d'; ctx.fillRect(34, 105, 956, 269);
  text(ctx, 'POINTS', 195, 142, 22, '#9cb1c3');
  text(ctx, String(shotsMade * 2).padStart(2, '0'), 195, 258, 126);
  text(ctx, 'BUCKETS', 829, 142, 22, '#9cb1c3');
  text(ctx, String(shotsMade).padStart(2, '0'), 829, 258, 126);
  text(ctx, 'AP', 512, 222, 104, '#e3aa48');
  if (challenge) {
    const { count, goal, complete } = getChallengeProgress(challenge);
    text(ctx, 'SHOT CHALLENGE', 512, 319, 23, '#b7cbdc');
    text(ctx, CHALLENGES[challenge.kind].name.toUpperCase(), 512, 410, 33, '#99f6e4');
    const status = challenge.kind === 'streak' ? `${count}/${goal} STREAK` : `${count}/${goal} SHOTS  •  ${challenge.makes} MADE`;
    text(ctx, complete ? `FINAL  •  ${status}` : status, 512, 467, 24);
  } else {
    text(ctx, 'OPEN COURT', 512, 319, 23, '#b7cbdc');
    text(ctx, 'BUILD.  PLAY.  EXPLORE.', 512, 419, 29);
    text(ctx, 'PORTFOLIO SHOWCASE  /  JAVA  •  MERN  •  PYTHON', 512, 466, 16, '#90a5b7');
  }
  ledGrid(ctx, w, h);
}

export function useScoreboardTexture(shotsMade, challenge) {
  const texture = useMemo(() => canvasTexture(1024, 512, (ctx) => drawScoreboard(ctx, 0)), []);
  useEffect(() => {
    drawScoreboard(texture.image.getContext('2d'), shotsMade, challenge);
    texture.needsUpdate = true;
  }, [texture, shotsMade, challenge]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function getScorerTexture() {
  return cached('scorer-table', () => canvasTexture(1536, 256, (ctx) => {
    ctx.fillStyle = '#0b1725'; ctx.fillRect(0, 0, 1536, 256);
    ctx.fillStyle = '#dfab52'; ctx.fillRect(0, 0, 18, 256); ctx.fillRect(1518, 0, 18, 256);
    ctx.fillStyle = '#172d42'; ctx.fillRect(30, 24, 270, 208);
    text(ctx, 'AP', 164, 124, 105, '#f1c16e');
    text(ctx, 'AMAN POKHARIYA', 900, 95, 65);
    text(ctx, 'ENGINEER  /  BUILDER  /  TEAM PLAYER', 900, 175, 24, '#a9bfd2');
    ledGrid(ctx, 1536, 256);
  }));
}

export function getStrategyTexture() {
  return cached('strategy-board', () => canvasTexture(1024, 576, (ctx) => {
    ctx.fillStyle = '#ecefe6'; ctx.fillRect(0, 0, 1024, 576);
    text(ctx, 'THE GAME PLAN', 512, 43, 30, '#263844');
    ctx.strokeStyle = '#94a6ac'; ctx.lineWidth = 3;
    ctx.strokeRect(44, 80, 654, 450); ctx.strokeRect(253, 80, 236, 180);
    ctx.beginPath(); ctx.arc(371, 260, 118, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(371, 105, 300, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.beginPath(); ctx.arc(371, 115, 15, 0, Math.PI * 2); ctx.stroke();
    const players = [[371, 455], [150, 340], [602, 340], [280, 220], [465, 170]];
    players.forEach(([x, y], i) => {
      ctx.strokeStyle = '#1e5f98'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.stroke();
      text(ctx, String(i + 1), x, y, 23, '#1e5f98');
      text(ctx, '×', x + 40, y - 35, 40, '#b63c35');
    });
    const arrow = (x, y, tx, ty, dash = false) => {
      ctx.strokeStyle = '#1e5f98'; ctx.lineWidth = 4; ctx.setLineDash(dash ? [10, 8] : []);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      const angle = Math.atan2(ty - y, tx - x);
      ctx.beginPath(); ctx.moveTo(tx - 16 * Math.cos(angle - 0.45), ty - 16 * Math.sin(angle - 0.45));
      ctx.lineTo(tx, ty); ctx.lineTo(tx - 16 * Math.cos(angle + 0.45), ty - 16 * Math.sin(angle + 0.45)); ctx.stroke();
    };
    arrow(347, 443, 174, 350, true); arrow(172, 317, 304, 150); arrow(486, 189, 582, 299);
    text(ctx, '01  DESIGN', 852, 160, 25, '#263844');
    text(ctx, '02  BUILD', 852, 225, 25, '#263844');
    text(ctx, '03  SHIP', 852, 290, 25, '#263844');
    text(ctx, 'MOVE WITH PURPOSE.', 852, 430, 14, '#536975');
    text(ctx, 'PLAY AS A TEAM.', 852, 463, 14, '#536975');
  }));
}

export function getWoodSurface() {
  return cached('wood-surface', () => {
    const bumpMap = canvasTexture(256, 512, (ctx) => {
      ctx.fillStyle = '#888'; ctx.fillRect(0, 0, 256, 512);
      for (let x = 0; x < 256; x += 2) {
        ctx.strokeStyle = `rgba(255,255,255,${0.12 + Math.sin(x * 17) * 0.08})`; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 3, 160, x - 4, 350, x, 512); ctx.stroke();
      }
      ctx.fillStyle = '#333'; ctx.fillRect(0, 0, 1, 512);
    }, false);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping; bumpMap.repeat.set(28, 10);
    return { bumpMap };
  });
}
