// Sound design made in code with the Web Audio API (Part 25). There are no
// audio files: every click, chime and wave is synthesised from oscillators and
// noise, so nothing extra downloads and there's nothing to license.
//
// Sound is OFF until the visitor turns it on in the FX panel. Browsers also
// refuse to play audio before the visitor has clicked or pressed a key.
import { fx } from './fxStore.js';

let context = null;
let master = null;

function audio() {
  if (!context) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    master = context.createGain();
    master.gain.value = 0.6;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

const soundOn = () => fx.get().sound;

// One short note. An oscillator makes the wave; a gain node shapes its volume:
// a fast rise, then an exponential fade, which sounds like a soft pluck.
function tone({ frequency, type = 'sine', duration = 0.15, volume = 0.06, delay = 0, slideTo }) {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(master);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.05);
}

// A short burst of noise through a filter whose pitch sweeps: a "whoosh".
function noiseSweep({ from = 400, to = 2400, duration = 0.35, volume = 0.05 }) {
  const ctx = audio();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(from, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + duration * 0.4);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  source.connect(filter).connect(gain).connect(master);
  source.start();
}

// The notes of a major pentatonic scale: they always sound pleasant together.
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

export const sound = {
  click: () => soundOn() && tone({ frequency: 920, type: 'triangle', duration: 0.07, volume: 0.04, slideTo: 640 }),
  key: () => soundOn() && tone({ frequency: 1400 + Math.random() * 400, type: 'square', duration: 0.022, volume: 0.012 }),
  open() {
    if (!soundOn()) return;
    tone({ frequency: 523.25, duration: 0.2, volume: 0.05 });
    tone({ frequency: 783.99, duration: 0.28, volume: 0.045, delay: 0.07 });
  },
  close() {
    if (!soundOn()) return;
    tone({ frequency: 659.25, duration: 0.16, volume: 0.045 });
    tone({ frequency: 440, duration: 0.24, volume: 0.04, delay: 0.06 });
  },
  chime() {
    if (!soundOn()) return;
    [0, 2, 4].forEach((note, index) => tone({ frequency: PENTATONIC[note], duration: 0.6, volume: 0.04, delay: index * 0.09 }));
  },
  sunrise: () => soundOn() && tone({ frequency: 392, duration: 0.5, volume: 0.05, slideTo: 784 }),
  sunset: () => soundOn() && tone({ frequency: 784, duration: 0.5, volume: 0.05, slideTo: 392 }),
  whoosh: () => soundOn() && noiseSweep({}),
  pop() {
    if (!soundOn()) return;
    tone({ frequency: 180, duration: 0.12, volume: 0.09, slideTo: 60 });
    noiseSweep({ from: 3000, to: 600, duration: 0.25, volume: 0.04 });
  },
  dribble() {
    if (!soundOn()) return;
    tone({ frequency: 135, type: 'triangle', duration: 0.11, volume: 0.08, slideTo: 58 });
  },
  swish() {
    if (!soundOn()) return;
    noiseSweep({ from: 2600, to: 900, duration: 0.24, volume: 0.06 });
    tone({ frequency: 659.25, duration: 0.18, volume: 0.05, delay: 0.05 });
    tone({ frequency: 987.77, duration: 0.25, volume: 0.055, delay: 0.12 });
  },
  discover() {
    if (!soundOn()) return;
    tone({ frequency: 587.33, duration: 0.18, volume: 0.05 });
    tone({ frequency: 880, duration: 0.26, volume: 0.05, delay: 0.08 });
  },
};

// ---------- the ambient sunset: waves and wind chimes ----------

let ambient = null;

// Brown noise: each sample is the last one plus a tiny random step. That
// wandering gives a deep, soft rumble, like distant surf.
function brownNoiseBuffer(ctx, seconds = 6) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i += 1) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  // Fade both ends to silence, so the loop has no click where it starts again.
  const fade = Math.floor(ctx.sampleRate * 0.05);
  for (let i = 0; i < fade; i += 1) {
    data[i] *= i / fade;
    data[data.length - 1 - i] *= i / fade;
  }
  return buffer;
}

export function startAmbient() {
  const ctx = audio();
  if (!ctx || ambient) return;
  const source = ctx.createBufferSource();
  source.buffer = brownNoiseBuffer(ctx);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 520;

  // A very slow oscillator (an LFO) moves the volume up and down: each swell is a wave.
  const swell = ctx.createGain();
  swell.gain.value = 0.3;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.085; // one wave about every 12 seconds
  const depth = ctx.createGain();
  depth.gain.value = 0.22;
  lfo.connect(depth).connect(swell.gain);

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, ctx.currentTime);
  out.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 3); // fade in over 3 seconds

  source.connect(filter).connect(swell).connect(out).connect(master);
  source.start();
  lfo.start();

  // Now and then, a soft wind chime.
  const chimes = setInterval(() => {
    const note = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
    tone({ frequency: note, duration: 2.4, volume: 0.018 });
  }, 6500);

  ambient = { source, lfo, out, chimes };
}

export function stopAmbient() {
  if (!ambient || !context) return;
  const { source, lfo, out, chimes } = ambient;
  ambient = null;
  clearInterval(chimes);
  out.gain.cancelScheduledValues(context.currentTime);
  out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), context.currentTime);
  out.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 1);
  source.stop(context.currentTime + 1.1);
  lfo.stop(context.currentTime + 1.1);
}
