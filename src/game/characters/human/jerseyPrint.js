// Paints a legend's jersey: team colour, side stripes, pinstripes, wordmark,
// name and numbers. The picture is a sewing pattern: the flattened front panel
// on the left half, the back panel on the right (scripts/humans/jersey.mjs
// works out the shapes), so letters come out unstretched on the body.
import * as THREE from 'three';

const FONT = '"Anton", "Oswald", "Bebas Neue", Impact, "Arial Narrow Bold", "Arial Black", sans-serif';
const HEIGHT = 1024; // pixels per panel height; the picture is twice as wide

// Side stripes per legend, in mm from the side seam: [from, to, colour].
// They line up with the stripes on the shorts.
const STRIPE = [[0, 6, 'trim'], [6, 15, 'jersey'], [15, 36, 'trim']];
const SIDES = {
  curry: STRIPE,
  jordan: STRIPE,
  kobe: STRIPE,
  lebron: [[0, 30, 'trim'], [30, 36, 'jersey'], [36, 41, 'trim']],
  iverson: STRIPE,
  durant: [[0, 26, 'trim'], [26, 32, 'jersey'], [32, 38, 'trim']],
};

const isLight = (hex) => {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.6;
};

// Layered "tackle twill": outline, fill, and a fine stitch line inside.
function twill(ctx, draw, { fill, outline, outer, size }) {
  ctx.lineJoin = 'round';
  if (outer) {
    ctx.strokeStyle = outer;
    ctx.lineWidth = size * 0.2;
    draw('stroke');
  }
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = size * 0.11;
    draw('stroke');
  }
  ctx.fillStyle = fill;
  draw('fill');
  ctx.strokeStyle = isLight(fill) ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.14)';
  ctx.lineWidth = Math.max(1, size * 0.012);
  draw('stroke');
}

// Letters along a gentle arc.
function arched(ctx, text, x, y, size, radius, style) {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const letters = [...text];
  const gap = size * 0.07;
  const widths = letters.map((letter) => ctx.measureText(letter).width + gap);
  const total = widths.reduce((sum, w) => sum + w, 0) - gap;
  const spots = [];
  let at = -total / 2;
  for (const [i, letter] of letters.entries()) {
    const angle = (at + (widths[i] - gap) / 2) / radius;
    spots.push([letter, angle]);
    at += widths[i];
  }
  twill(ctx, (kind) => {
    for (const [letter, angle] of spots) {
      ctx.save();
      ctx.translate(x + Math.sin(angle) * radius, y + radius - Math.cos(angle) * radius);
      ctx.rotate(angle);
      if (kind === 'fill') ctx.fillText(letter, 0, 0);
      else ctx.strokeText(letter, 0, 0);
      ctx.restore();
    }
  }, { ...style, size });
}

function numeral(ctx, text, x, baseline, height, style) {
  ctx.font = `${Math.round(height * 1.28)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  twill(ctx, (kind) => (kind === 'fill' ? ctx.fillText(text, x, baseline) : ctx.strokeText(text, x, baseline)), { ...style, size: height * 0.8 });
}

function paint(ctx, scale, character, layout, colours) {
  const { kit } = character;
  const px = (mm) => mm * scale;
  const Y = (mm) => (layout.top * 1000 - mm) * scale; // mm from the eye line, on the neutral body
  const panelWidth = px(layout.width * 1000);
  const colour = (name) => colours?.[name] ?? kit[name] ?? kit.jersey;
  ctx.fillStyle = colour('jersey');
  ctx.fillRect(0, 0, panelWidth * 2, px(layout.height * 1000));

  for (const [side, left] of [['front', 0], ['back', panelWidth]]) {
    const middle = left + panelWidth / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, panelWidth, px(layout.height * 1000));
    ctx.clip();

    if (kit.pinstripes) {
      ctx.fillStyle = colours ? colour('jersey') : isLight(kit.jersey) ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.62)';
      for (let mm = -300; mm <= 300; mm += 25) ctx.fillRect(middle + px(mm) - px(0.8), 0, px(1.6), px(layout.height * 1000));
    }

    // stripes down the side seams (the seam's outline comes from the pattern)
    const seam = layout.seams[side];
    for (const [from, to, name] of SIDES[kit.stripes ?? character.id] ?? []) {
      ctx.fillStyle = colour(name);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        const line = (offset, list) => list.forEach(([y, half]) => ctx.lineTo(middle + s * px(half * 1000 - offset), Y(y * 1000)));
        const long = [[seam[0][0] + 0.06, seam[0][1]], ...seam, [seam.at(-1)[0] - 0.06, seam.at(-1)[1]]];
        line(from === 0 ? -60 : from, long);
        line(to, [...long].reverse());
        ctx.closePath();
        ctx.fill();
      }
    }

    const fill = colour('number');
    const outline = kit.numberOutline && kit.numberOutline !== kit.jersey && kit.numberOutline !== kit.number ? colour('numberOutline') : null;
    const style = { fill, outline };
    if (side === 'front') {
      const word = String(kit.wordmark ?? '').toUpperCase();
      const size = px(word.length > 8 ? 47 : word.length > 6 ? 56 : word.length > 3 ? 64 : 78);
      if (word) arched(ctx, word, middle, Y(-368), size, px(word.length > 3 ? 420 : 900), style);
      numeral(ctx, String(character.number), middle, Y(-505), px(104), style);
    } else {
      const name = String(character.shortName ?? '').toUpperCase();
      if (name) arched(ctx, name, middle, Y(-288), px(name.length > 7 ? 46 : 52), px(760), style);
      numeral(ctx, String(character.number), middle, Y(-512), px(188), style);
    }
    ctx.restore();
  }
}

function canvas(width, height) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return element;
}

function toTexture(element, srgb) {
  const texture = new THREE.CanvasTexture(element);
  texture.flipY = false;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// layout: base.meta.jersey. Returns { map, roughnessMap, dispose } (null without a DOM).
export function createJerseyPrint(character, layout) {
  if (typeof document === 'undefined') return null;
  const colour = canvas(HEIGHT * 2, HEIGHT);
  const ctx = colour.getContext('2d', { willReadFrequently: true });
  paint(ctx, HEIGHT / (layout.height * 1000), character, layout);
  // the printed parts are smoother than the knit: same drawing in greys
  const rough = canvas(HEIGHT, HEIGHT / 2);
  const flat = { jersey: '#ffffff', trim: '#ffffff', number: '#a8a8a8', numberOutline: '#a8a8a8' };
  paint(rough.getContext('2d', { willReadFrequently: true }), HEIGHT / 2 / (layout.height * 1000), character, layout, flat);
  const map = toTexture(colour, true);
  const roughnessMap = toTexture(rough, false);
  return { map, roughnessMap, dispose() { map.dispose(); roughnessMap.dispose(); } };
}
