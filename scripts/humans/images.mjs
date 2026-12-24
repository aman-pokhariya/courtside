// Small picture helpers for the skin baker: read PNG files, resample, blur,
// draw soft lines, and hand finished pictures to encode.py (WebP).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

// 8-bit RGB / RGBA / grey PNG -> { width, height, data: Uint8 RGB }
export function readPng(file) {
  const bytes = fs.readFileSync(file);
  let at = 8;
  let header = null;
  const parts = [];
  while (at < bytes.length) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    if (type === 'IDAT') parts.push(body);
    at += length + 12;
  }
  const { width, height, depth, colour, interlace } = header;
  const channels = { 0: 1, 2: 3, 6: 4 }[colour];
  if (depth !== 8 || !channels || interlace) throw new Error(`${file}: unsupported PNG`);
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const line = new Uint8Array(stride);
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0, up = 0, upLeft = [0, 0, 0, 0]; i < stride; i += 1) {
      const left = i >= channels ? line[i - channels] : 0;
      up = line[i];
      const corner = i >= channels ? upLeft[i % channels] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      upLeft[i % channels] = up;
      line[i] = raw[y * (stride + 1) + 1 + i] + guess;
    }
    for (let x = 0; x < width; x += 1) {
      for (let k = 0; k < 3; k += 1) data[(y * width + x) * 3 + k] = line[x * channels + (channels > 2 ? k : 0)];
    }
  }
  return { width, height, data };
}

export const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);

// Cuts the window [u0,v0,u1,v1] (0..1) out of a picture and resizes it
// (smooth bicubic), as linear-light floats.
export function cut(image, [u0, v0, u1, v1], width, height) {
  const table = Float32Array.from({ length: 256 }, (_, i) => toLinear(i / 255));
  const out = new Float32Array(width * height * 3);
  const w = (t) => { // Catmull-Rom weights
    const t2 = t * t;
    const t3 = t2 * t;
    return [-0.5 * t3 + t2 - 0.5 * t, 1.5 * t3 - 2.5 * t2 + 1, -1.5 * t3 + 2 * t2 + 0.5 * t, 0.5 * t3 - 0.5 * t2];
  };
  const clamp = (v, n) => (v < 0 ? 0 : v >= n ? n - 1 : v);
  for (let y = 0; y < height; y += 1) {
    const sy = (v0 + ((y + 0.5) / height) * (v1 - v0)) * image.height - 0.5;
    const iy = Math.floor(sy);
    const wy = w(sy - iy);
    for (let x = 0; x < width; x += 1) {
      const sx = (u0 + ((x + 0.5) / width) * (u1 - u0)) * image.width - 0.5;
      const ix = Math.floor(sx);
      const wx = w(sx - ix);
      for (let k = 0; k < 3; k += 1) {
        let sum = 0;
        for (let j = 0; j < 4; j += 1) {
          const row = clamp(iy + j - 1, image.height) * image.width;
          for (let i = 0; i < 4; i += 1) sum += wy[j] * wx[i] * table[image.data[(row + clamp(ix + i - 1, image.width)) * 3 + k]];
        }
        out[(y * width + x) * 3 + k] = Math.max(0, sum);
      }
    }
  }
  return out;
}

// Three box blurs = a good Gaussian. mask (optional, 0..1 per pixel) keeps
// unwanted pixels from bleeding in.
export function blur(source, width, height, channels, radius, mask = null) {
  const r = Math.max(1, Math.round(radius * 0.59));
  const size = channels + 1;
  let a = new Float32Array(width * height * size);
  for (let i = 0; i < width * height; i += 1) {
    const m = mask ? mask[i] : 1;
    for (let k = 0; k < channels; k += 1) a[i * size + k] = source[i * channels + k] * m;
    a[i * size + channels] = m;
  }
  let b = new Float32Array(a.length);
  const pass = (from, to, count, length, step, jump) => {
    for (let line = 0; line < count; line += 1) {
      const start = line * jump;
      for (let k = 0; k < size; k += 1) {
        let sum = 0;
        for (let i = -r; i <= r; i += 1) sum += i >= 0 && i < length ? from[(start + i * step) * size + k] : 0;
        for (let i = 0; i < length; i += 1) {
          to[(start + i * step) * size + k] = sum;
          if (i - r >= 0) sum -= from[(start + (i - r) * step) * size + k];
          if (i + r + 1 < length) sum += from[(start + (i + r + 1) * step) * size + k];
        }
      }
    }
  };
  for (let n = 0; n < 3; n += 1) {
    pass(a, b, height, width, 1, width);
    pass(b, a, width, height, width, 1);
  }
  b = null;
  const out = new Float32Array(width * height * channels);
  for (let i = 0; i < width * height; i += 1) {
    const m = a[i * size + channels];
    for (let k = 0; k < channels; k += 1) out[i * channels + k] = m > 1e-9 ? a[i * size + k] / m : source[i * channels + k];
  }
  return out;
}

// Pixels no triangle covers take the colour of their nearest painted
// neighbour, so the texture filter never picks up garbage at UV borders.
export function bleed(data, covered, width, height, channels, rounds = 12) {
  let done = Uint8Array.from(covered);
  for (let n = 0; n < rounds; n += 1) {
    const next = Uint8Array.from(done);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = y * width + x;
        if (done[i]) continue;
        let count = 0;
        const sum = [0, 0, 0, 0];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || ny < 0 || nx >= width || ny >= height || !done[ny * width + nx]) continue;
          count += 1;
          for (let k = 0; k < channels; k += 1) sum[k] += data[(ny * width + nx) * channels + k];
        }
        if (!count) continue;
        for (let k = 0; k < channels; k += 1) data[i * channels + k] = sum[k] / count;
        next[i] = 1;
      }
    }
    done = next;
  }
}

// jobs: [{ file, width, height, data: Uint8 RGB, quality }], or RGBA with
// channels: 4. Needs Python with Pillow.
export function writePictures(jobs) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'humans-'));
  const list = jobs.map((job, i) => {
    const raw = path.join(folder, `${i}.rgb`);
    fs.writeFileSync(raw, job.data);
    return { raw, file: job.file, width: job.width, height: job.height, quality: job.quality ?? 86, lossless: Boolean(job.lossless), channels: job.channels ?? 3 };
  });
  const listFile = path.join(folder, 'jobs.json');
  fs.writeFileSync(listFile, JSON.stringify(list));
  const encoder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'encode.py');
  const run = spawnSync('python', ['-I', encoder, listFile], { encoding: 'utf8' });
  fs.rmSync(folder, { recursive: true });
  if (run.status !== 0) throw new Error(run.stderr || 'encode.py failed');
  return run.stdout.trim();
}
