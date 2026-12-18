// High-resolution procedural CanvasTextures for a full NBA maple hardwood court, realistic pebbled basketballs (+ bump maps), and player jersey.
import * as THREE from 'three';

const textureCache = new Map();

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function getFullCourtTexture(isDay) {
  const key = `nba-full-court-${isDay ? 'day' : 'night'}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const W = 1024;
  const H = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rand = seededRandom(42);

  // Realistic multi-tone maple hardwood planks running lengthwise
  const cols = 28;
  const plankW = W / cols;
  const plankH = 56;

  for (let col = 0; col < cols; col += 1) {
    const offset = (col % 2) * (plankH * 0.5);
    for (let y = -plankH; y < H + plankH; y += plankH) {
      const tone = isDay ? 196 + rand() * 28 : 178 + rand() * 32;
      const r = Math.round(tone * 1.07);
      const g = Math.round(tone * 0.78);
      const b = Math.round(tone * 0.48);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(col * plankW, y + offset, plankW - 0.8, plankH - 0.8);

      ctx.strokeStyle = 'rgba(110, 60, 20, 0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(col * plankW, y + offset, plankW, plankH);
      // Long, fine grain follows each plank, with small variations in the maple.
      ctx.save();
      ctx.beginPath(); ctx.rect(col * plankW + 1, y + offset + 1, plankW - 2, plankH - 2); ctx.clip();
      for (let grain = 0; grain < 12; grain++) {
        const gx = col * plankW + rand() * plankW;
        ctx.strokeStyle = `rgba(107,65,24,${0.025 + rand() * 0.07})`;
        ctx.lineWidth = 0.4 + rand() * 0.5;
        ctx.beginPath(); ctx.moveTo(gx, y + offset);
        ctx.bezierCurveTo(gx + rand() * 3, y + offset + 18, gx - rand() * 3, y + offset + 40, gx, y + offset + plankH);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  const cx = W / 2;
  const cy = H / 2;
  const keyW = 240;
  const keyH = 390;
  const pad = 18;

  // Painted lanes at North and South ends
  const paintFill = isDay ? 'rgba(180, 72, 22, 0.92)' : 'rgba(20, 38, 66, 0.94)';
  ctx.fillStyle = paintFill;
  ctx.fillRect(cx - keyW / 2, pad, keyW, keyH);
  ctx.fillRect(cx - keyW / 2, H - pad - keyH, keyW, keyH);

  // Crisp regulation court lines
  ctx.strokeStyle = '#fff9f0';
  ctx.lineWidth = 7;
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

  // Half-court division line
  ctx.beginPath();
  ctx.moveTo(pad, cy);
  ctx.lineTo(W - pad, cy);
  ctx.stroke();

  // Center jump circle + outer restraining circle + AP NBA-style emblem
  ctx.fillStyle = paintFill;
  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#f0a500';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#fff9f0';
  ctx.font = 'bold 88px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AP', cx, cy - 6);
  ctx.fillStyle = '#f0a500';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('AMAN ARENA', cx, cy + 58);

  // Draw both ends identically (North top & South bottom)
  ctx.strokeStyle = '#fff9f0';
  ctx.lineWidth = 6;
  for (const end of [-1, 1]) {
    const baseY = end === -1 ? pad : H - pad;
    const dir = end === -1 ? 1 : -1;

    // Key box + Free-throw circle
    const ftY = baseY + dir * keyH;
    ctx.strokeRect(cx - keyW / 2, end === -1 ? baseY : ftY, keyW, keyH);
    ctx.beginPath();
    ctx.arc(cx, ftY, keyW / 2, 0, Math.PI * 2);
    ctx.stroke();

    // Restricted area arc under hoop
    const hoopY = baseY + dir * 108;
    ctx.beginPath();
    ctx.arc(cx, hoopY, 74, dir === 1 ? 0 : Math.PI, dir === 1 ? Math.PI : Math.PI * 2, false);
    ctx.stroke();

    // Lane hash ticks
    for (const tick of [150, 210, 275, 340]) {
      const ty = baseY + dir * tick;
      ctx.beginPath();
      ctx.moveTo(cx - keyW / 2 - 14, ty);
      ctx.lineTo(cx - keyW / 2, ty);
      ctx.moveTo(cx + keyW / 2, ty);
      ctx.lineTo(cx + keyW / 2 + 14, ty);
      ctx.stroke();
    }

    // Three-point arc + corner lines
    const cornerX = 96;
    const cornerStraight = 265;
    const arcRadius = Math.hypot(cx - cornerX, cornerStraight - 108);
    const arcAngle = Math.acos((cx - cornerX) / arcRadius);

    ctx.beginPath();
    ctx.moveTo(cornerX, baseY);
    ctx.lineTo(cornerX, baseY + dir * cornerStraight);
    if (dir === 1) {
      ctx.arc(cx, hoopY, arcRadius, Math.PI - arcAngle, arcAngle, true);
    } else {
      ctx.arc(cx, hoopY, arcRadius, Math.PI + arcAngle, -arcAngle, false);
    }
    ctx.lineTo(W - cornerX, baseY);
    ctx.stroke();

    // Coaches box sideline marks
    for (const bx of [pad, W - pad]) {
      const sign = bx === pad ? 1 : -1;
      const coachY = baseY + dir * 480;
      ctx.beginPath();
      ctx.moveTo(bx, coachY);
      ctx.lineTo(bx + sign * 22, coachY);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  textureCache.set(key, texture);
  return texture;
}

export function getLedBannerTexture() {
  const key = 'nba-led-banner';
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#07101f';
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 118, 1024, 10);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 36px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AMAN POKHARIYA  /  COURTSIDE', 512, 49);
  ctx.fillStyle = '#b2c1ce';
  ctx.font = '20px sans-serif';
  ctx.fillText('JAVA + SPRING BOOT   •   MERN   •   PYTHON', 512, 91);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  textureCache.set(key, texture);
  return texture;
}

export { getBasketballTextures, normalizeBallTier } from './basketballSurface.js';

export function getJerseyTexture() {
  const key = 'player-jersey-24';
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 32, 512);
  ctx.fillRect(480, 0, 32, 512);
  ctx.fillRect(0, 0, 512, 24);

  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 150px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('24', 256, 260);
  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 5;
  ctx.strokeText('24', 256, 260);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText('AMAN', 256, 132);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, texture);
  return texture;
}
