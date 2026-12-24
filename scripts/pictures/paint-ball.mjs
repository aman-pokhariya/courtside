// Paints the leather of the basketball: colours, bumps and shine.
//   node scripts/pictures/paint-ball.mjs <folder>
// writes ball_diff.png, ball_nor.png and ball_rough.png; shrink.py makes the
// small files for the game from them. It needs the drawing tools of a web
// page, so it opens the browser of the tests (see TESTING.md).
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { withBrowser } from '../e2e/lib/browser.mjs';

// Runs inside the page.
function paintBall() {
  const [W, H] = [1024, 512]; // the ball unrolled, twice as wide as high
  let seed = 1033;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const [colour, height, rough, normal] = Array.from({ length: 4 }, () => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    return canvas.getContext('2d', { willReadFrequently: true });
  });
  for (const [target, paint] of [[colour, '#b4561f'], [height, '#929292'], [rough, 'rgb(178,178,178)']]) {
    target.fillStyle = paint;
    target.fillRect(0, 0, W, H);
  }

  // The pebbles.
  for (let y = 0; y < H; y += 5) for (let x = 0; x < W; x += 5) {
    const [px, py, radius] = [x + rand() * 3, y + rand() * 3, 1.1 + rand() * 0.9];
    colour.fillStyle = `rgba(38,17,5,${0.04 + rand() * 0.13})`;
    colour.beginPath(); colour.ellipse(px, py, radius * 1.3, radius, rand(), 0, Math.PI * 2); colour.fill();
    const up = 160 + Math.floor(rand() * 65);
    height.fillStyle = `rgb(${up},${up},${up})`;
    height.beginPath(); height.arc(px, py, radius, 0, Math.PI * 2); height.fill();
    rough.fillStyle = `rgba(255,255,255,${rand() * 0.2})`;
    rough.fillRect(px, py, 2, 2);
  }
  // Darker spots from many games.
  for (let i = 0; i < 220; i += 1) {
    colour.fillStyle = `rgba(45,20,7,${rand() * 0.035})`;
    colour.beginPath(); colour.ellipse(rand() * W, rand() * H, 8 + rand() * 40, 2 + rand() * 10, rand() * 3, 0, Math.PI * 2); colour.fill();
  }

  // The black lines.
  const seams = new Path2D();
  seams.moveTo(0, H / 2); seams.lineTo(W, H / 2);
  for (const x of [0, W / 2, W]) { seams.moveTo(x, 0); seams.lineTo(x, H); }
  for (const centre of [0.25, 0.75]) for (let y = 0; y <= H; y += 2) {
    const x = W * (centre + 0.115 * Math.cos((y / H) * Math.PI));
    if (y === 0) seams.moveTo(x, y); else seams.lineTo(x, y);
  }
  for (const [target, paint, width] of [[colour, '#5c351e', 10], [colour, '#14120f', 6], [height, '#181818', 8], [rough, '#ededed', 8]]) {
    target.strokeStyle = paint;
    target.lineWidth = width;
    target.stroke(seams);
  }
  // The stamp, on both sides, and the hole for the pump.
  for (const x of [W * 0.125, W * 0.625]) {
    colour.save();
    colour.translate(x, H * 0.355);
    colour.textAlign = 'center'; colour.textBaseline = 'middle'; colour.fillStyle = '#1c150e';
    colour.font = 'italic 900 40px Arial'; colour.fillText('LEGENDS', 0, -16);
    colour.fillRect(-70, 9, 140, 2);
    colour.font = 'bold 16px Arial'; colour.fillText('OFFICIAL GAME BALL', 0, 27);
    colour.font = 'bold 11px Arial'; colour.fillText('INDOOR  •  SIZE 7', 0, 48);
    colour.restore();
  }
  for (const target of [colour, height]) {
    target.fillStyle = '#181512';
    target.beginPath(); target.arc(W * 0.43, H * 0.62, 5, 0, Math.PI * 2); target.fill();
  }

  // From heights to slopes: which way every spot of the surface faces.
  const src = height.getImageData(0, 0, W, H).data;
  const image = normal.createImageData(W, H);
  const at = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  const strength = 5.5;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const way = [-(at(x + 1, y) - at(x - 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength, 1];
    const length = Math.hypot(...way);
    way.forEach((v, c) => { image.data[(y * W + x) * 4 + c] = Math.round(((v / length) * 0.5 + 0.5) * 255); });
    image.data[(y * W + x) * 4 + 3] = 255;
  }
  normal.putImageData(image, 0, 0);
  return Object.fromEntries(Object.entries({ ball_diff: colour, ball_nor: normal, ball_rough: rough }).map(([name, { canvas }]) => [name, canvas.toDataURL('image/png')]));
}

const [folder] = process.argv.slice(2);
if (!folder) throw new Error('Where should the pictures go? node scripts/pictures/paint-ball.mjs <folder>');
await withBrowser(async (browser) => {
  const page = await browser.newPage();
  for (const [name, url] of Object.entries(await page.evaluate(paintBall))) {
    await writeFile(path.join(folder, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
  }
});
