// Materials and painted textures (jersey, shorts, socks) for one legend.
// Textures are drawn on a <canvas> in code, so there are no image files to
// download. Each legend's set is made once and reused (cached by id).
import * as THREE from 'three';

const cache = new Map();

function shade(hex, amount) {
  const color = new THREE.Color(hex);
  const hsl = {};
  color.getHSL(hsl);
  color.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + amount, 0, 1));
  return `#${color.getHexString()}`;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const DISPLAY_FONT = '"Anton", Impact, "Arial Narrow Bold", "Arial Black", sans-serif';

function pinstripes(ctx, w, h, color) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = color;
  for (let x = 6; x < w; x += 22) ctx.fillRect(x, 0, 3, h);
  ctx.restore();
}

// Draws text along a gentle arch, like a real jersey wordmark.
function archText(ctx, text, cx, cy, size, fill, stroke) {
  ctx.save();
  ctx.font = `${size}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const letters = [...text];
  const widths = letters.map((letter) => ctx.measureText(letter).width + size * 0.06);
  const total = widths.reduce((sum, width) => sum + width, 0);
  const maxWidth = 330;
  const squeeze = total > maxWidth ? maxWidth / total : 1;
  const radius = 900;
  let x = -total * squeeze / 2;
  letters.forEach((letter, index) => {
    const mid = x + widths[index] * squeeze / 2;
    const angle = mid / radius;
    ctx.save();
    ctx.translate(cx + Math.sin(angle) * radius, cy - Math.cos(angle) * radius + radius);
    ctx.rotate(angle);
    ctx.scale(squeeze, 1);
    if (stroke) {
      ctx.lineWidth = size * 0.12;
      ctx.strokeStyle = stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(letter, 0, 0);
    }
    ctx.fillStyle = fill;
    ctx.fillText(letter, 0, 0);
    ctx.restore();
    x += widths[index] * squeeze;
  });
  ctx.restore();
}

function number(ctx, value, cx, cy, size, kit) {
  ctx.save();
  ctx.font = `${size}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.13;
  ctx.strokeStyle = kit.numberOutline ?? kit.trim;
  ctx.strokeText(String(value), cx, cy);
  ctx.fillStyle = kit.number;
  ctx.fillText(String(value), cx, cy);
  ctx.restore();
}

// Jersey layout: u = 0.25 is the chest, u = 0.75 the back, u = 0 / 0.5 the sides.
// v = 1 (canvas top) is the neckline, v = 0 is the waist inside the shorts.
function drawJersey(ctx, w, h, character) {
  const { kit } = character;
  ctx.fillStyle = kit.jersey;
  ctx.fillRect(0, 0, w, h);
  // soft fabric shading toward the sides
  const sideShade = ctx.createLinearGradient(0, 0, w, 0);
  for (const [stop, alpha] of [[0, 0.22], [0.25, 0], [0.5, 0.22], [0.75, 0], [1, 0.22]]) sideShade.addColorStop(stop, `rgba(0,0,0,${alpha})`);
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, w, h);
  if (kit.pinstripes) pinstripes(ctx, w, h, kit.trim);

  // side panels
  ctx.fillStyle = kit.trim;
  for (const x of [0, w / 2, w]) ctx.fillRect(x - 9, h * 0.12, 18, h);

  // arm holes: skin-coloured openings at the sides with a trim edge
  ctx.lineWidth = 12;
  ctx.strokeStyle = kit.trim;
  ctx.fillStyle = character.skin;
  for (const x of [0, w / 2, w]) {
    ctx.beginPath();
    ctx.ellipse(x, 0, 92, h * 0.27, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // V-neck at the front, scoop at the back
  ctx.beginPath();
  ctx.moveTo(w * 0.25 - 70, -4);
  ctx.lineTo(w * 0.25, h * 0.15);
  ctx.lineTo(w * 0.25 + 70, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(w * 0.75, 0, 90, h * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // front: city wordmark over the number
  archText(ctx, kit.wordmark ?? '', w * 0.25, h * 0.33, 58, kit.number, kit.numberOutline ?? kit.trim);
  number(ctx, character.number, w * 0.25, h * 0.63, 150, kit);
  // back: name over the number
  archText(ctx, character.shortName ?? '', w * 0.75, h * 0.25, 46, kit.number, null);
  number(ctx, character.number, w * 0.75, h * 0.6, 190, kit);

  // subtle mesh-fabric noise
  ctx.save();
  ctx.globalAlpha = 0.06;
  for (let i = 0; i < 2400; i += 1) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  ctx.restore();
}

// Shorts: same u layout as the jersey (sides at u = 0 and 0.5).
function drawShorts(ctx, w, h, character) {
  const { kit } = character;
  ctx.fillStyle = kit.shorts;
  ctx.fillRect(0, 0, w, h);
  if (kit.pinstripes) pinstripes(ctx, w, h, kit.trim);
  ctx.fillStyle = kit.shortsTrim;
  for (const x of [0, w / 2, w]) ctx.fillRect(x - 16, 0, 32, h);
  ctx.fillStyle = shade(kit.shorts, -0.12);
  ctx.fillRect(0, 0, w, h * 0.1);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const x of [0, w / 2, w]) ctx.fillRect(x - 20, 0, 4, h);
}

function drawSocks(ctx, w, h, character) {
  const { kit } = character;
  ctx.fillStyle = kit.socks;
  ctx.fillRect(0, 0, w, h);
  if (kit.sockStripes) {
    ctx.fillStyle = kit.sockStripes;
    for (const y of [0.06, 0.16, 0.26]) ctx.fillRect(0, h * y, w, h * 0.055);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
}

export function getAvatarMaterials(character) {
  if (cache.has(character.id)) return cache.get(character.id);
  const { kit } = character;
  const hairColor = character.hair?.color ?? '#151515';
  const beardColor = character.facialHair?.color ?? hairColor;
  const skin = new THREE.Color(character.skin);
  const skinHsl = {};
  skin.getHSL(skinHsl);

  const jerseyMap = canvasTexture(1024, 512, (ctx, w, h) => drawJersey(ctx, w, h, character));
  const shortsMap = canvasTexture(512, 256, (ctx, w, h) => drawShorts(ctx, w, h, character));
  const socksMap = canvasTexture(128, 256, (ctx, w, h) => drawSocks(ctx, w, h, character));

  const skinMaterial = new THREE.MeshPhysicalMaterial({
    color: character.skin, roughness: 0.52, metalness: 0,
    sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color().setHSL(skinHsl.h, skinHsl.s * 0.6, Math.min(0.85, skinHsl.l + 0.25)),
    clearcoat: 0.08, clearcoatRoughness: 0.6,
  });
  const fabric = (map, extra = {}) => new THREE.MeshPhysicalMaterial({
    map, roughness: 0.68, metalness: 0, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color('#ffffff'), ...extra,
  });
  const solid = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, ...extra });

  const materials = {
    skin: skinMaterial,
    skinBald: new THREE.MeshPhysicalMaterial({
      color: character.skin, roughness: 0.38, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.35,
      sheen: 0.3, sheenColor: skinMaterial.sheenColor,
    }),
    lips: solid(new THREE.Color().setHSL((skinHsl.h + 0.98) % 1, Math.min(1, skinHsl.s * 1.05), Math.max(0.12, skinHsl.l * 0.72)), 0.45),
    eyeWhite: solid('#f2efe9', 0.25),
    iris: solid('#1a110b', 0.15, { metalness: 0.1 }),
    brow: solid(hairColor, 0.95),
    hair: solid(hairColor, 0.92, { side: THREE.DoubleSide }),
    hairBuzz: solid(hairColor, 1, { side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
    beard: solid(beardColor, 0.95, { side: THREE.DoubleSide }),
    beardLight: solid(beardColor, 0.95, { side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false }),
    beardStubble: solid(beardColor, 1, { side: THREE.DoubleSide, transparent: true, opacity: 0.3, depthWrite: false }),
    jersey: fabric(jerseyMap),
    shorts: fabric(shortsMap, { side: THREE.DoubleSide }),
    shortsTrim: fabric(null, { color: kit.shortsTrim ?? kit.trim, side: THREE.DoubleSide }),
    socks: fabric(socksMap, { roughness: 0.85, side: THREE.DoubleSide }),
    shoe: solid(kit.shoes, 0.42, { side: THREE.DoubleSide }),
    shoeAccent: solid(kit.shoeAccent ?? kit.trim, 0.4),
    sole: solid(kit.sole ?? '#f4f4f0', 0.55),
    sleeve: fabric(null, { color: kit.sleeve ?? '#141414', roughness: 0.5 }),
    wristband: fabric(null, { color: kit.wristband ?? kit.trim, roughness: 0.85, side: THREE.DoubleSide }),
    headband: fabric(null, { color: kit.headband ?? '#f5f5f5', roughness: 0.85, side: THREE.DoubleSide }),
    kneeSleeve: fabric(null, { color: kit.kneeSleeve ?? '#141414', roughness: 0.5, side: THREE.DoubleSide }),
    mouthguard: solid('#eef4ff', 0.25, { transparent: true, opacity: 0.92 }),
  };
  cache.set(character.id, materials);
  return materials;
}
