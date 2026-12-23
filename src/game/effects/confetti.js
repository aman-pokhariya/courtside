// DOM confetti: a full-screen 2D canvas that throws paper pieces.
//
// Each piece has a position, a velocity and a spin. Every frame, gravity pulls
// the velocity down, air drag slows it a little, and the piece moves by its
// velocity. Pieces that fall off the screen are removed, and when none are
// left the canvas removes itself (so it costs nothing when idle).

const DEFAULT_COLORS = ['#ffb703', '#ff6b1a', '#ffffff', '#22e57a', '#38bdf8', '#f472b6'];
const GRAVITY = 0.32;
const DRAG = 0.985;
const MAX_PIECES = 600;

let canvas = null;
let context = null;
let pieces = [];
let frame = 0;

function prefersCalm() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function ensureCanvas() {
  if (canvas) return;
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:60';
  document.body.appendChild(canvas);
  context = canvas.getContext('2d');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = window.innerWidth * ratio;
  canvas.height = window.innerHeight * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function draw() {
  context.clearRect(0, 0, window.innerWidth, window.innerHeight);
  pieces = pieces.filter((piece) => piece.y < window.innerHeight + 40);
  for (const piece of pieces) {
    piece.vy += GRAVITY;
    piece.vx *= DRAG;
    piece.vy *= DRAG;
    piece.x += piece.vx;
    piece.y += piece.vy;
    piece.rotation += piece.spin;
    // A paper piece looks like it flips because its height shrinks and grows (cos of its tilt).
    piece.tilt += 0.08;
    context.save();
    context.translate(piece.x, piece.y);
    context.rotate(piece.rotation);
    context.fillStyle = piece.color;
    if (piece.round) {
      context.beginPath();
      context.arc(0, 0, piece.size / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, (piece.size / 2) * Math.cos(piece.tilt));
    }
    context.restore();
  }
  if (pieces.length) {
    frame = requestAnimationFrame(draw);
  } else {
    canvas.remove();
    canvas = null;
    frame = 0;
  }
}

// Throws confetti from a point, by default the bottom middle of the screen.
// options: { x, y, count, colors, spread (radians), power, direction (radians, -PI/2 = straight up) }
export function launchConfetti({
  x = window.innerWidth / 2,
  y = window.innerHeight,
  count = 140,
  colors = DEFAULT_COLORS,
  spread = 1.6,
  power = 1,
  direction = -Math.PI / 2,
} = {}) {
  if (typeof document === 'undefined' || prefersCalm()) return;
  ensureCanvas();
  const room = Math.max(0, MAX_PIECES - pieces.length);
  for (let i = 0; i < Math.min(count, room); i += 1) {
    const angle = direction + (Math.random() - 0.5) * spread; // mostly upward, in a cone
    const speed = (9 + Math.random() * 12) * power;
    pieces.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 7,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 0.3,
      tilt: Math.random() * Math.PI,
      round: Math.random() < 0.25,
      color: colors[i % colors.length],
    });
  }
  if (!frame) frame = requestAnimationFrame(draw);
}

// Two cannons from the bottom corners: for new records and big wins.
export function launchConfettiCannons(colors) {
  if (typeof window === 'undefined') return;
  launchConfetti({ x: 0, y: window.innerHeight, count: 120, colors, spread: 0.7, power: 1.2, direction: -Math.PI / 2 + 0.45 });
  launchConfetti({ x: window.innerWidth, y: window.innerHeight, count: 120, colors, spread: 0.7, power: 1.2, direction: -Math.PI / 2 - 0.45 });
}
