// The digits of the clock above the hoops of the arena, made of seven bars each
// like on a real one. Only drawing on a canvas (512 x 256), so it runs in the
// tests too. What it shows comes from state/live.js.
const [W, H] = [512, 256];
const RED = '#ff4b24';
const YELLOW = '#ffb02e';
const OFF = '#2c120e';

// The bars: top, upper right, upper left, middle, lower left, lower right,
// bottom. [x, y, width, height] in a digit of 60 x 116.
const BARS = [[8, 0, 44, 8], [52, 8, 8, 46], [0, 8, 8, 46], [8, 54, 44, 8], [0, 62, 8, 46], [52, 62, 8, 46], [8, 108, 44, 8]];
export const LIT = {
  0: [0, 1, 2, 4, 5, 6],
  1: [1, 5],
  2: [0, 1, 3, 4, 6],
  3: [0, 1, 3, 5, 6],
  4: [1, 2, 3, 5],
  5: [0, 2, 3, 5, 6],
  6: [0, 2, 3, 4, 5, 6],
  7: [0, 1, 5],
  8: [0, 1, 2, 3, 4, 5, 6],
  9: [0, 1, 2, 3, 5, 6],
  '-': [3],
};
const DIGIT = { width: 60, height: 116, gap: 36 };
const COLON = 16; // wide

// One line of digits in the middle, as big as fits.
function line(ctx, text, y, height, color) {
  const signs = [...text];
  const width = signs.reduce((sum, sign) => sum + (sign === ':' ? COLON : DIGIT.width) + DIGIT.gap, -DIGIT.gap);
  const scale = Math.min(height / DIGIT.height, (W - 50) / width);
  let x = (W - width * scale) / 2;
  const top = y + (height - DIGIT.height * scale) / 2;
  const box = ([bx, by, w, h], on) => {
    ctx.fillStyle = on ? color : OFF;
    ctx.fillRect(x + bx * scale, top + by * scale, w * scale, h * scale);
  };
  for (const sign of signs) {
    if (sign === ':') [30, 74].forEach((by) => box([2, by, 12, 12], true));
    else BARS.forEach((bar, i) => box(bar, LIT[sign]?.includes(i)));
    x += ((sign === ':' ? COLON : DIGIT.width) + DIGIT.gap) * scale;
  }
}

// top and main are made of digits, ':' and '-'.
export function drawHoopClock(ctx, { top = '', main }) {
  ctx.fillStyle = '#080908';
  ctx.fillRect(0, 0, W, H);
  if (top) line(ctx, top, 14, 66, YELLOW);
  if (top) line(ctx, main, 96, 126, RED);
  else line(ctx, main, 18, 206, RED);
}
