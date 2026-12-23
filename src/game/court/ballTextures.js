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

// Text bent along a circle (used for the centre-court emblem).
function arcText(ctx, value, cx, cy, radius, centerAngle, bottom = false) {
  ctx.save();
  ctx.translate(cx, cy);
  const chars = [...value];
  const widths = chars.map((char) => ctx.measureText(char).width + 3);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let angle = centerAngle - (bottom ? -1 : 1) * (total / radius) / 2;
  chars.forEach((char, index) => {
    const step = widths[index] / radius;
    const middle = angle + (bottom ? -1 : 1) * step / 2;
    ctx.save();
    ctx.rotate(middle);
    ctx.translate(0, bottom ? radius : -radius);
    if (bottom) ctx.rotate(Math.PI);
    ctx.fillText(char, 0, 0);
    ctx.restore();
    angle += (bottom ? -1 : 1) * step;
  });
  ctx.restore();
}

// Centre-court logo: a gold ring, a basketball and the game's name.
function drawCourtEmblem(ctx, cx, cy) {
  ctx.save();
  // Ball
  const ball = ctx.createRadialGradient(cx - 18, cy - 20, 6, cx, cy, 56);
  ball.addColorStop(0, '#ffa552');
  ball.addColorStop(1, '#d4570f');
  ctx.fillStyle = ball;
  ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1a0d06'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 52, cy); ctx.lineTo(cx + 52, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - 52); ctx.lineTo(cx, cy + 52); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx - 52, cy, 30, 46, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx + 52, cy, 30, 46, 0, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
  // Name around the ball
  ctx.fillStyle = '#fff6e6';
  ctx.font = '900 25px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  arcText(ctx, 'COURTSIDE', cx, cy, 84, 0, false);
  arcText(ctx, 'LEGENDS', cx, cy, 84, Math.PI, true);
  ctx.fillStyle = '#ffb703';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(cx + side * 84, cy, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// res: canvas scale (1 = 1024 x 2048). Higher is crisper but uses more GPU memory.
export function getFullCourtTexture(isDay, res = 1) {
  const key = `legends-court-${isDay ? 'day' : 'night'}-${res}`;
  if (textureCache.has(key)) return textureCache.get(key);

  // The layout is drawn in a 1024 x 2048 coordinate space (22 x 42 m), which
  // game scoring relies on. The canvas itself is 2x for crisp lines up close.
  const W = 1024;
  const H = 2048;
  const RES = res;
  const canvas = document.createElement('canvas');
  canvas.width = W * RES;
  canvas.height = H * RES;
  const ctx = canvas.getContext('2d');
  ctx.scale(RES, RES);
  const rand = seededRandom(42);

  // Maple floor: narrow strips (about 7 cm) running lengthwise, each made of
  // boards of random length with staggered joints, tone variation and grain.
  const strips = 300;
  const stripW = W / strips;
  for (let col = 0; col < strips; col += 1) {
    let y = -rand() * 120;
    while (y < H) {
      const length = 70 + rand() * 150;
      const tone = (isDay ? 200 : 186) + (rand() - 0.5) * 34;
      const warm = 0.98 + rand() * 0.06;
      ctx.fillStyle = `rgb(${Math.round(tone * 1.07 * warm)}, ${Math.round(tone * 0.77)}, ${Math.round(tone * 0.47)})`;
      ctx.fillRect(col * stripW, y, stripW, length);
      // board joint
      ctx.fillStyle = 'rgba(90, 48, 16, 0.28)';
      ctx.fillRect(col * stripW, y, stripW, 0.7);
      // a few grain streaks inside the board
      for (let grain = 0; grain < 3; grain += 1) {
        ctx.fillStyle = `rgba(107,65,24,${0.03 + rand() * 0.08})`;
        ctx.fillRect(col * stripW + rand() * stripW, y + rand() * length * 0.3, 0.45, length * (0.4 + rand() * 0.6));
      }
      if (rand() < 0.08) {
        // occasional darker mineral streak, typical of maple
        ctx.fillStyle = 'rgba(70,40,15,0.12)';
        ctx.fillRect(col * stripW, y + rand() * length, stripW, 6 + rand() * 14);
      }
      y += length;
    }
    // strip edge line
    ctx.fillStyle = 'rgba(110, 60, 20, 0.16)';
    ctx.fillRect(col * stripW, 0, 0.5, H);
  }

  const cx = W / 2;
  const cy = H / 2;
  const keyW = 240;
  const keyH = 390;
  const pad = 18;

  // Painted lanes at North and South ends
  const paintFill = isDay ? 'rgba(176, 38, 34, 0.93)' : 'rgba(16, 52, 138, 0.95)';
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

  drawCourtEmblem(ctx, cx, cy);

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
  const key = 'legends-led-banner';
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#060d1c');
  bg.addColorStop(1, '#0b1630');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 2048, 128);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(0, 0, 2048, 7);
  ctx.fillRect(0, 121, 2048, 7);

  // Four panels of messages, so the scrolling ribbon always has something new.
  const panels = [
    ['COURTSIDE LEGENDS', '#ffffff', '#ffb703'],
    ['SHOOT FOR THE RECORD', '#ffb703', '#ffffff'],
    ['LEGENDS NEVER DIE', '#ffffff', '#38bdf8'],
    ['FROM DOWNTOWN', '#ff7a1a', '#ffffff'],
  ];
  panels.forEach(([label, color, dot], index) => {
    const x = 256 + index * 512;
    ctx.fillStyle = color;
    // Shrink long messages so each one fits its 512 px panel.
    let size = 58;
    ctx.font = `italic 900 ${size}px Arial`;
    while (ctx.measureText(label).width > 440 && size > 30) {
      size -= 2;
      ctx.font = `italic 900 ${size}px Arial`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, 66);
    ctx.fillStyle = dot;
    ctx.beginPath(); ctx.arc(index * 512 + 6, 64, 7, 0, Math.PI * 2); ctx.fill();
  });
  // LED pixel grid
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 2048, 1);
  for (let x = 0; x < 2048; x += 4) ctx.fillRect(x, 0, 1, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  textureCache.set(key, texture);
  return texture;
}

// The out-of-bounds apron around the court, with big baseline wordmarks.
// Plane size 32.5 x 52.5 m; the court (22 x 42 m) sits in the middle.
export function getApronTexture(isDay) {
  const key = `legends-apron-${isDay ? 'day' : 'night'}`;
  if (textureCache.has(key)) return textureCache.get(key);
  const W = 1024;
  const H = Math.round(W * 52.5 / 32.5);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = isDay ? '#7a1d1d' : '#0b1a3a';
  ctx.fillRect(0, 0, W, H);
  // subtle sheen bands
  for (let y = 0; y < H; y += 6) {
    ctx.fillStyle = `rgba(255,255,255,${0.012 + (y % 24 === 0 ? 0.01 : 0)})`;
    ctx.fillRect(0, y, W, 2);
  }
  const pxPerM = W / 32.5;
  const baselineGap = (52.5 - 42) / 2 * pxPerM; // apron depth behind each baseline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `italic 900 ${Math.round(baselineGap * 0.42)}px Arial`;
  for (const end of [-1, 1]) {
    ctx.save();
    const y = end === -1 ? baselineGap * 0.5 : H - baselineGap * 0.5;
    ctx.translate(W / 2, y);
    if (end === 1) ctx.rotate(Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('COURTSIDE  LEGENDS', 0, 0);
    ctx.restore();
  }
  // sideline wordmarks
  ctx.font = `900 ${Math.round(pxPerM * 1.6)}px Arial`;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(W / 2 + side * (11 + 2.6) * pxPerM, H / 2);
    ctx.rotate(side * Math.PI / 2);
    ctx.fillStyle = 'rgba(255,183,3,0.9)';
    ctx.fillText('LEGENDS NEVER DIE', 0, 0);
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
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
