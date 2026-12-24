// Court markings as a TRANSPARENT texture, so any venue can lay regulation
// lines over its own ground (hardwood, concrete, asphalt, sport tiles...).
//
// The layout is drawn in the same 1024 x 2048 space (22 x 42 m) that the
// scoring rules use (modes/scoring.js), so the painted 3-point arc always
// matches where the game counts threes. Never change the geometry here.
import * as THREE from 'three';

export const COURT_CANVAS = {
  W: 1024,
  H: 2048,
  pad: 18,
  keyW: 240,
  keyH: 390,
  hoopFromBaseline: 108,
  cornerX: 96,
  cornerStraight: 265,
  sizeM: [22, 42],
};

const cache = new Map();

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

// style:
//   lines      line colour                       default '#fffaf0'
//   lineWidth  px in the 1024-wide space         default 6.5
//   paint      key (lane) fill colour or null    default null
//   center     centre-circle fill or null        default null (uses paint if centerUsesPaint)
//   arcColor   3-point line colour (defaults to lines)
//   accent     inner centre ring colour or null
//   logo       short text in the centre circle or null
//   logoColor  default '#ffffff'
//   wear       0..1 chipped / faded lines (street courts)
//   grain      0..1 fine speckle in the paint so lines look painted, not printed (default 0.12)
//   halfOnly   draw only the north half (south half left blank)
//   seed       random seed for the wear pattern
export function drawCourtLines(ctx, style = {}) {
  const {
    lines = '#fffaf0',
    lineWidth = 6.5,
    paint = null,
    center = null,
    arcColor = null,
    accent = null,
    logo = null,
    logoColor = '#ffffff',
  } = style;
  const { W, H, pad, keyW, keyH, hoopFromBaseline, cornerX, cornerStraight } = COURT_CANVAS;
  const cx = W / 2;
  const cy = H / 2;

  if (paint) {
    ctx.fillStyle = paint;
    ctx.fillRect(cx - keyW / 2, pad, keyW, keyH);
    if (!style.halfOnly) ctx.fillRect(cx - keyW / 2, H - pad - keyH, keyW, keyH);
  }
  if (center) {
    ctx.fillStyle = center;
    ctx.beginPath();
    ctx.arc(cx, cy, 128, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = lines;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'butt';
  ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);

  ctx.beginPath();
  ctx.moveTo(pad, cy);
  ctx.lineTo(W - pad, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 128, 0, Math.PI * 2);
  ctx.stroke();
  if (accent) {
    ctx.strokeStyle = accent;
    ctx.lineWidth = lineWidth * 0.6;
    ctx.beginPath();
    ctx.arc(cx, cy, 114, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (logo) {
    ctx.save();
    ctx.fillStyle = logoColor;
    ctx.font = '900 46px Anton, Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(logo, 0, 0);
    ctx.restore();
  }

  ctx.strokeStyle = lines;
  ctx.lineWidth = lineWidth;
  for (const end of style.halfOnly ? [-1] : [-1, 1]) {
    const baseY = end === -1 ? pad : H - pad;
    const dir = end === -1 ? 1 : -1;
    const ftY = baseY + dir * keyH;
    ctx.strokeRect(cx - keyW / 2, end === -1 ? baseY : ftY, keyW, keyH);
    ctx.beginPath();
    ctx.arc(cx, ftY, keyW / 2, 0, Math.PI * 2);
    ctx.stroke();

    const hoopY = baseY + dir * hoopFromBaseline;
    ctx.beginPath();
    ctx.arc(cx, hoopY, 74, dir === 1 ? 0 : Math.PI, dir === 1 ? Math.PI : Math.PI * 2, false);
    ctx.stroke();

    for (const tick of [150, 210, 275, 340]) {
      const ty = baseY + dir * tick;
      ctx.beginPath();
      ctx.moveTo(cx - keyW / 2 - 14, ty);
      ctx.lineTo(cx - keyW / 2, ty);
      ctx.moveTo(cx + keyW / 2, ty);
      ctx.lineTo(cx + keyW / 2 + 14, ty);
      ctx.stroke();
    }

    const arcRadius = Math.hypot(cx - cornerX, cornerStraight - hoopFromBaseline);
    const arcAngle = Math.acos((cx - cornerX) / arcRadius);
    ctx.save();
    if (arcColor) ctx.strokeStyle = arcColor;
    ctx.beginPath();
    ctx.moveTo(cornerX, baseY);
    ctx.lineTo(cornerX, baseY + dir * cornerStraight);
    if (dir === 1) ctx.arc(cx, hoopY, arcRadius, Math.PI - arcAngle, arcAngle, true);
    else ctx.arc(cx, hoopY, arcRadius, Math.PI + arcAngle, -arcAngle, false);
    ctx.lineTo(W - cornerX, baseY);
    ctx.stroke();
    ctx.restore();

    for (const bx of [pad, W - pad]) {
      const sign = bx === pad ? 1 : -1;
      const coachY = baseY + dir * 480;
      ctx.beginPath();
      ctx.moveTo(bx, coachY);
      ctx.lineTo(bx + sign * 22, coachY);
      ctx.stroke();
    }
  }

  // Grain: tiny pinholes and thin spots, as in real rolled-on paint.
  const grain = Math.max(0, Math.min(1, style.grain ?? 0.12));
  if (grain > 0) {
    const rand = seededRandom((style.seed ?? 7) + 101);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const specks = Math.round(16000 * grain);
    for (let i = 0; i < specks; i += 1) {
      ctx.fillStyle = `rgba(0,0,0,${0.15 + rand() * 0.45})`;
      ctx.fillRect(rand() * W, rand() * H, 0.6 + rand() * 1.2, 0.6 + rand() * 1.2);
    }
    ctx.restore();
  }

  // Wear: chip and fade the paint like an old outdoor court.
  const wear = Math.max(0, Math.min(1, style.wear ?? 0));
  if (wear > 0) {
    const rand = seededRandom(style.seed ?? 7);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const blobs = Math.round(2500 * wear);
    for (let i = 0; i < blobs; i += 1) {
      const x = rand() * W;
      const y = rand() * H;
      const r = 1 + rand() * (2 + wear * 7);
      ctx.fillStyle = `rgba(0,0,0,${0.25 + rand() * 0.75})`;
      ctx.beginPath();
      ctx.ellipse(x, y, r * (0.6 + rand()), r, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = `rgba(0,0,0,${wear * 0.25})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}

// A transparent CanvasTexture of the markings (cached by style + resolution).
export function getCourtLinesTexture(style = {}, res = 1) {
  const key = `${JSON.stringify(style)}@${res}`;
  if (cache.has(key)) return cache.get(key);
  const { W, H } = COURT_CANVAS;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * res);
  canvas.height = Math.round(H * res);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.scale(res, res);
  drawCourtLines(ctx, style);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set(key, texture);
  return texture;
}
