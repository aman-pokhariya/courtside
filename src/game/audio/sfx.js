// Every sound in Courtside Legends is made in code with the Web Audio API.
// There are no audio files to download: a "swish" is filtered noise, a rim
// "clank" is a handful of out-of-tune sine waves, the crowd is pink noise
// shaped like voices, and the music is a tiny drum machine + synth.
//
// How the pieces connect (the "audio graph"):
//
//   sfx sounds ---> sfxBus ----+--> master (volume) --> compressor --> speakers
//                     |        |
//                     +-> reverb (a fake arena echo) --+
//   crowd sounds -> crowdBus --+
//   music --------> musicBus --+
//   menu clicks --> uiBus -----+
//
// Browsers block audio until the player clicks or presses a key, so nothing
// is created until unlock() runs. Before that, every method quietly does nothing.

const MUSIC_LEVEL = 0.3;   // music volume relative to master
const CROWD_LEVEL = 0.75;
const SFX_LEVEL = 0.9;
const UI_LEVEL = 0.55;

let ctx = null;
let nodes = null;          // the buses, built once in unlock()
let enabled = true;        // settings.sound
let musicEnabled = true;   // settings.music
let volume = 0.8;          // settings.volume
let whiteNoise = null;
let pinkNoise = null;
const errors = [];         // caught errors (read by tests through sfx.__errors)

// ---------- small helpers ----------

const rand = (min, max) => min + Math.random() * (max - min);
const clamp01 = (value) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
const midiToHz = (note) => 440 * 2 ** ((note - 69) / 12);

function ready() {
  return ctx !== null && nodes !== null && ctx.state !== 'closed';
}

function canPlay() {
  return ready() && enabled;
}

// Wraps a method so a sound bug can never crash the game.
function safe(fn) {
  return (...args) => {
    try {
      return fn(...args);
    } catch (error) {
      errors.push(error);
      if (errors.length > 30) errors.shift();
      return undefined;
    }
  };
}

function makeWhiteNoise(seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

// Pink noise has equal energy per octave: it sounds like rain or a crowd,
// softer than the harsh hiss of white noise. (Paul Kellet's filter method.)
function makePinkNoise(seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < data.length; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
  }
  return buffer;
}

// A fake "impulse response": decaying stereo noise. Feeding sounds through it
// (a ConvolverNode) adds the long echo of a big indoor arena.
function makeImpulse(seconds, decay) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
    }
  }
  return buffer;
}

function makeSoftClipCurve(amount = 2.5) {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(amount * x) / Math.tanh(amount);
  }
  return curve;
}

function panner(pan, destination) {
  if (!pan || typeof ctx.createStereoPanner !== 'function') return destination;
  const node = ctx.createStereoPanner();
  node.pan.value = Math.max(-1, Math.min(1, pan));
  node.connect(destination);
  return node;
}

// A gain node that fades in to "peak", optionally holds, then fades out.
function envelope(time, { attack = 0.004, peak = 0.3, hold = 0, decay = 0.2 }, destination) {
  const gain = ctx.createGain();
  const top = Math.max(0.0002, peak);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(top, time + attack);
  if (hold > 0) gain.gain.setValueAtTime(top, time + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + hold + Math.max(0.01, decay));
  gain.connect(destination);
  return gain;
}

// One oscillator note, optionally sliding to another pitch.
function tone(time, {
  type = 'sine', freq = 440, to = null, glide = 0.1, attack = 0.004, hold = 0, decay = 0.2,
  gain = 0.3, detune = 0, pan = 0, destination = nodes.sfx,
}) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freq), time);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), time + Math.max(0.005, glide));
  if (detune) osc.detune.setValueAtTime(detune, time);
  const env = envelope(time, { attack, peak: gain, hold, decay }, panner(pan, destination));
  osc.connect(env);
  osc.start(time);
  osc.stop(time + attack + hold + decay + 0.05);
  return osc;
}

// A burst of filtered noise: the raw material of swishes, claps, crowds and glass.
function noise(time, {
  buffer = whiteNoise, filter = 'bandpass', freq = 1000, to = null, glide = null, q = 1,
  attack = 0.002, hold = 0, decay = 0.2, gain = 0.3, pan = 0, rate = 1, destination = nodes.sfx,
}) {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.playbackRate.value = rate;
  const shape = ctx.createBiquadFilter();
  shape.type = filter;
  shape.frequency.setValueAtTime(Math.max(20, freq), time);
  if (to) shape.frequency.exponentialRampToValueAtTime(Math.max(20, to), time + (glide ?? attack + hold + decay));
  shape.Q.value = q;
  const env = envelope(time, { attack, peak: gain, hold, decay }, panner(pan, destination));
  source.connect(shape).connect(env);
  source.start(time, Math.random() * Math.max(0, buffer.duration - 0.05));
  source.stop(time + attack + hold + decay + 0.08);
  return source;
}

// Plays the same thing at most once per "gap" seconds (stops sound pile-ups).
const lastPlayed = new Map();
function throttle(key, gap) {
  const t = ctx.currentTime;
  if (t - (lastPlayed.get(key) ?? -1) < gap) return false;
  lastPlayed.set(key, t);
  return true;
}

// ---------- building the audio graph ----------

function build() {
  if (ctx) return true;
  const AudioContextClass = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AudioContextClass) return false;
  ctx = new AudioContextClass({ latencyHint: 'interactive' });

  const master = ctx.createGain();
  master.gain.value = enabled ? volume : 0;
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.2;
  master.connect(compressor);
  compressor.connect(ctx.destination);

  const bus = (level) => {
    const gain = ctx.createGain();
    gain.gain.value = level;
    gain.connect(master);
    return gain;
  };
  const sfxBus = bus(SFX_LEVEL);
  const crowdBus = bus(CROWD_LEVEL);
  const musicBus = bus(musicEnabled ? MUSIC_LEVEL : 0.0001);
  const uiBus = bus(UI_LEVEL);
  const dryBus = bus(SFX_LEVEL); // close-up sounds (dribbles) with less echo

  const reverb = ctx.createConvolver();
  reverb.buffer = makeImpulse(2.6, 3);
  const reverbReturn = ctx.createGain();
  reverbReturn.gain.value = 0.3;
  reverb.connect(reverbReturn);
  reverbReturn.connect(master);
  const send = (from, amount) => {
    const gain = ctx.createGain();
    gain.gain.value = amount;
    from.connect(gain);
    gain.connect(reverb);
  };
  send(sfxBus, 0.55);
  send(dryBus, 0.12);
  send(crowdBus, 0.15);

  whiteNoise = makeWhiteNoise(2);
  pinkNoise = makePinkNoise(4);
  nodes = { master, compressor, sfx: sfxBus, dry: dryBus, crowd: crowdBus, music: musicBus, ui: uiBus, reverb };

  // Pause all sound while the tab is hidden, resume when it comes back.
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend?.();
      else ctx.resume?.();
    });
  }
  return true;
}

function rampParam(param, value, seconds = 0.15) {
  const t = ctx.currentTime;
  param.cancelScheduledValues(t);
  param.setValueAtTime(Math.max(0.0001, param.value), t);
  param.linearRampToValueAtTime(Math.max(0.0001, value), t + seconds);
}

// ---------- the ball ----------

// A basketball on hardwood: a deep thump, the hollow "ping" of the ball
// itself, and a tiny click as rubber meets the floor.
function playBounce(strength, destination, level = 1) {
  const s = clamp01(strength) * level;
  if (s < 0.02) return;
  const t = ctx.currentTime + 0.005;
  const pitch = rand(0.94, 1.06);
  tone(t, { freq: 118 * pitch, to: 62 * pitch, glide: 0.08, decay: 0.13, gain: 0.55 * s, destination });
  tone(t, { type: 'triangle', freq: 410 * pitch, to: 330 * pitch, glide: 0.07, decay: 0.07, gain: 0.12 * s, destination });
  tone(t, { freq: 760 * pitch, decay: 0.045, gain: 0.04 * s, destination });
  noise(t, { filter: 'highpass', freq: 2200, decay: 0.012, gain: 0.16 * s, destination });
}

// ---------- the crowd ----------

let crowd = null;           // the running ambience bed
let crowdWanted = false;    // startCrowd() was called (maybe before unlock)
let hype = 0.3;

function crowdBedLevel() {
  return 0.05 + 0.22 * hype;
}

function startCrowdNow() {
  if (crowd || !ready()) return;
  const t = ctx.currentTime;
  // Layer 1: a broad roar of pink noise in the voice range.
  const bed = ctx.createBufferSource();
  bed.buffer = pinkNoise;
  bed.loop = true;
  const bedFilter = ctx.createBiquadFilter();
  bedFilter.type = 'bandpass';
  bedFilter.frequency.value = 650 + 450 * hype;
  bedFilter.Q.value = 0.55;
  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0.0001, t);
  bedGain.gain.linearRampToValueAtTime(crowdBedLevel(), t + 1.6);
  bed.connect(bedFilter).connect(bedGain).connect(nodes.crowd);
  bed.start(t, Math.random() * 3);

  // Layer 2: "babble". Two vowel-like filters that keep moving, so the noise
  // sounds like thousands of people talking instead of a waterfall.
  const babble = ctx.createBufferSource();
  babble.buffer = whiteNoise;
  babble.loop = true;
  const formantA = ctx.createBiquadFilter();
  formantA.type = 'bandpass';
  formantA.frequency.value = 520;
  formantA.Q.value = 2.5;
  const formantB = ctx.createBiquadFilter();
  formantB.type = 'bandpass';
  formantB.frequency.value = 1450;
  formantB.Q.value = 3.5;
  const babbleGain = ctx.createGain();
  babbleGain.gain.setValueAtTime(0.0001, t);
  babbleGain.gain.linearRampToValueAtTime(0.03 + 0.05 * hype, t + 2);
  babble.connect(formantA);
  babble.connect(formantB);
  formantA.connect(babbleGain);
  formantB.connect(babbleGain);
  babbleGain.connect(nodes.crowd);
  babble.start(t, Math.random());

  const wobble = safe(() => {
    if (!crowd || !ready()) return;
    const now = ctx.currentTime;
    formantA.frequency.setTargetAtTime(rand(380, 760), now, 0.18);
    formantB.frequency.setTargetAtTime(rand(1100, 2100), now, 0.22);
    babbleGain.gain.setTargetAtTime((0.025 + 0.055 * hype) * rand(0.6, 1.25), now, 0.25);
    bedGain.gain.setTargetAtTime(crowdBedLevel() * rand(0.85, 1.12), now, 0.4);
    // A hyped crowd claps and whistles on its own now and then.
    if (enabled && hype > 0.55 && Math.random() < hype * 0.35) {
      const claps = Math.round(rand(3, 9) * hype);
      for (let i = 0; i < claps; i += 1) {
        noise(now + rand(0, 0.35), { freq: rand(1300, 2300), q: 1, decay: rand(0.02, 0.04), gain: rand(0.01, 0.03) * hype, pan: rand(-0.8, 0.8), destination: nodes.crowd });
      }
    }
  });
  const timer = setInterval(wobble, 380);
  timer.unref?.(); // (Node tests only: don't keep the process alive)
  crowd = { bed, babble, bedGain, bedFilter, babbleGain, timer };
}

function stopCrowdNow() {
  if (!crowd) return;
  const { bed, babble, bedGain, babbleGain, timer } = crowd;
  crowd = null;
  clearInterval(timer);
  if (!ready()) return;
  const t = ctx.currentTime;
  for (const gain of [bedGain, babbleGain]) {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  }
  bed.stop(t + 1);
  babble.stop(t + 1);
}

// ---------- music: a tiny drum machine and synth ----------

// Patterns are 16 steps per bar (sixteenth notes). 1 = hit.
const TRACKS = {
  // Laid-back hip-hop for the menus.
  menu: {
    bpm: 88,
    swing: 0.16,
    kick: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    clap: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
    openHat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    // Am9 - Fmaj9 - Dm9 - Em7 (one chord per bar)
    chords: [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [52, 55, 59, 62, 64]],
    roots: [45, 41, 38, 40],
    chordSteps: { 0: 1.6, 10: 0.5 },
    bassSteps: { 0: 0, 7: 0, 10: 0, 14: 7 },
    sound: 'keys',
  },
  // Brighter and faster for games.
  game: {
    bpm: 112,
    swing: 0.04,
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    clap: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hat: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    openHat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
    // Em7 - Cmaj7 - D - Bm7
    chords: [[52, 55, 59, 62], [48, 52, 55, 59], [50, 54, 57, 62], [47, 50, 54, 57]],
    roots: [40, 36, 38, 35],
    chordSteps: { 3: 0.22, 11: 0.22 },
    bassSteps: { 0: 0, 3: 12, 6: 0, 8: 0, 11: 12, 14: 7 },
    sound: 'stab',
  },
};

let music = null;           // the track that is playing now
let wantedTrack = null;     // the track the game asked for (kept while music is off)
const fadingTracks = new Set();

function drumKick(t, out, level) {
  tone(t, { freq: 150, to: 44, glide: 0.11, decay: 0.32, gain: 0.85 * level, destination: out });
  noise(t, { filter: 'highpass', freq: 3200, decay: 0.006, gain: 0.08 * level, destination: out });
}
function drumSnare(t, out, level) {
  noise(t, { filter: 'highpass', freq: 1300, decay: 0.16, gain: 0.26 * level, destination: out });
  tone(t, { type: 'triangle', freq: 190, to: 160, glide: 0.08, decay: 0.09, gain: 0.2 * level, destination: out });
}
function drumClap(t, out, level) {
  [0, 0.011, 0.023].forEach((offset, index) => {
    noise(t + offset, { freq: 1150, q: 0.9, decay: index === 2 ? 0.14 : 0.025, gain: 0.2 * level, destination: out });
  });
}
function drumHat(t, out, level, open) {
  noise(t, { filter: 'highpass', freq: 7600, decay: open ? 0.2 : 0.04, gain: (open ? 0.09 : 0.06) * level, destination: out });
}
function playBass(t, note, length, out) {
  const freq = midiToHz(note);
  tone(t, { freq, attack: 0.008, hold: length * 0.5, decay: length * 0.6, gain: 0.34, destination: out });
  tone(t, { type: 'triangle', freq: freq * 2, attack: 0.008, decay: length * 0.35, gain: 0.05, destination: out });
}
function playChord(t, notes, length, sound, out) {
  for (const note of notes) {
    const freq = midiToHz(note);
    if (sound === 'keys') {
      // Electric-piano-ish: a sine, a slightly detuned triangle and a quick bell "tine".
      tone(t, { freq, attack: 0.012, hold: 0.04, decay: length, gain: 0.05, destination: out });
      tone(t, { type: 'triangle', freq, detune: 6, attack: 0.012, decay: length * 0.8, gain: 0.025, destination: out });
      tone(t, { freq: freq * 4, attack: 0.002, decay: 0.12, gain: 0.006, destination: out });
    } else {
      // Brassy stab: two detuned saws, short.
      tone(t, { type: 'sawtooth', freq, detune: -8, attack: 0.006, decay: length, gain: 0.022, destination: out });
      tone(t, { type: 'sawtooth', freq, detune: 8, attack: 0.006, decay: length, gain: 0.022, destination: out });
    }
  }
}

function playStep(player, step, bar, time, stepLength) {
  const track = TRACKS[player.trackId];
  const out = player.input;
  const swing = step % 2 === 1 ? track.swing * stepLength : 0;
  const t = time + swing;
  if (track.kick[step]) drumKick(t, out, 1);
  if (track.snare[step]) drumSnare(t, out, 0.9);
  if (track.clap[step]) drumClap(t, out, 0.7);
  if (track.hat[step]) drumHat(t, out, step % 4 === 0 ? 1 : 0.65, false);
  if (track.openHat[step]) drumHat(t, out, 0.8, true);
  const chordLength = track.chordSteps[step];
  if (chordLength) playChord(t, track.chords[bar], chordLength, track.sound, out);
  const bassInterval = track.bassSteps[step];
  if (bassInterval !== undefined) playBass(t, track.roots[bar] + bassInterval, stepLength * 2.2, out);
}

function startTrack(trackId) {
  const input = ctx.createGain();
  // A soft low-pass keeps the music behind the game sounds.
  const musicFilter = ctx.createBiquadFilter();
  musicFilter.type = 'lowpass';
  musicFilter.frequency.value = trackId === 'menu' ? 5200 : 7000;
  const fader = ctx.createGain();
  const t = ctx.currentTime;
  fader.gain.setValueAtTime(0.0001, t);
  fader.gain.exponentialRampToValueAtTime(1, t + 1.2);
  input.connect(musicFilter).connect(fader).connect(nodes.music);

  const player = { trackId, input, fader, step: 0, bar: 0, nextTime: t + 0.1, timer: 0 };
  const stepLength = 60 / TRACKS[trackId].bpm / 4;
  // The "lookahead" scheduler: every 25 ms, book every note due in the next
  // 120 ms on the audio clock. Timers are jittery; the audio clock is exact.
  const schedule = safe(() => {
    if (!ready()) return;
    const now = ctx.currentTime;
    if (player.nextTime < now - 0.05) player.nextTime = now + 0.05; // tab was asleep: skip ahead
    while (player.nextTime < now + 0.12) {
      playStep(player, player.step, player.bar, player.nextTime, stepLength);
      player.step += 1;
      if (player.step === 16) {
        player.step = 0;
        player.bar = (player.bar + 1) % TRACKS[trackId].chords.length;
      }
      player.nextTime += stepLength;
    }
  });
  player.timer = setInterval(schedule, 25);
  player.timer.unref?.();
  schedule();
  return player;
}

function fadeOutTrack(player) {
  if (!player) return;
  clearInterval(player.timer);
  fadingTracks.add(player);
  if (ready()) {
    const t = ctx.currentTime;
    player.fader.gain.cancelScheduledValues(t);
    player.fader.gain.setValueAtTime(Math.max(0.0001, player.fader.gain.value), t);
    player.fader.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
  }
  setTimeout(() => {
    try { player.fader.disconnect(); } catch { /* already gone */ }
    fadingTracks.delete(player);
  }, 1100);
}

function syncMusic() {
  if (!ready()) return;
  const shouldPlay = musicEnabled && wantedTrack && TRACKS[wantedTrack];
  if (!shouldPlay) {
    if (music) fadeOutTrack(music);
    music = null;
    return;
  }
  if (music?.trackId === wantedTrack) return;
  if (music) fadeOutTrack(music);
  music = startTrack(wantedTrack);
}

// ---------- the announcer (the browser's built-in text-to-speech) ----------

let lastAnnouncement = 0;
let announcerVoice;
function pickVoice() {
  if (announcerVoice !== undefined) return announcerVoice;
  const voices = window.speechSynthesis.getVoices?.() ?? [];
  if (!voices.length) return null; // voices load late in some browsers; try again next time
  const english = voices.filter((voice) => /^en/i.test(voice.lang));
  announcerVoice = english.find((voice) => /david|guy|mark|daniel|alex|fred|male|google us english/i.test(voice.name))
    ?? english[0] ?? null;
  return announcerVoice;
}

// ---------- the public API ----------

export const sfx = {
  __errors: errors,
  __context: () => ctx,

  unlock: safe(() => {
    if (!build()) return;
    if (ctx.state === 'suspended') ctx.resume?.();
    if (crowdWanted) startCrowdNow();
    syncMusic();
  }),

  setEnabled: safe((on) => {
    enabled = Boolean(on);
    if (!ready()) return;
    rampParam(nodes.master.gain, enabled ? volume : 0.0001, 0.2);
    if (!enabled && typeof window !== 'undefined') window.speechSynthesis?.cancel?.();
  }),

  setMusicEnabled: safe((on) => {
    musicEnabled = Boolean(on);
    if (!ready()) return;
    rampParam(nodes.music.gain, musicEnabled ? MUSIC_LEVEL : 0.0001, 0.3);
    syncMusic();
  }),

  setVolume: safe((value) => {
    volume = clamp01(value);
    if (ready() && enabled) rampParam(nodes.master.gain, Math.max(0.0001, volume), 0.1);
  }),

  // ----- the ball -----
  dribble: safe((strength = 1) => {
    if (!canPlay() || !throttle('dribble', 0.06)) return;
    playBounce(strength, nodes.dry, 0.75);
  }),

  bounce: safe((strength = 1) => {
    if (!canPlay() || !throttle('bounce', 0.04)) return;
    playBounce(strength, nodes.sfx, 1);
  }),

  shoeSqueak: safe(() => {
    if (!canPlay() || !throttle('squeak', 0.18)) return;
    const t = ctx.currentTime;
    const base = rand(850, 1350);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.linearRampToValueAtTime(base * rand(1.15, 1.45), t + 0.05);
    osc.frequency.linearRampToValueAtTime(base * rand(0.9, 1.1), t + 0.13);
    // A fast wobble on the pitch makes it "stick and slip" like rubber.
    const wobble = ctx.createOscillator();
    wobble.frequency.value = rand(35, 60);
    const wobbleDepth = ctx.createGain();
    wobbleDepth.gain.value = base * 0.06;
    wobble.connect(wobbleDepth).connect(osc.frequency);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = rand(2200, 3200);
    band.Q.value = 6;
    const env = envelope(t, { attack: 0.012, hold: 0.04, decay: 0.09, peak: 0.075 }, nodes.sfx);
    osc.connect(band).connect(env);
    osc.start(t);
    wobble.start(t);
    osc.stop(t + 0.2);
    wobble.stop(t + 0.2);
  }),

  release: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    noise(t, { freq: 600, to: 1900, q: 1.2, attack: 0.03, decay: 0.22, gain: 0.07 });
    noise(t, { filter: 'highpass', freq: 3500, decay: 0.015, gain: 0.05 }); // fingertip flick
  }),

  swish: safe(() => {
    if (!canPlay() || !throttle('swish', 0.25)) return;
    const t = ctx.currentTime;
    // The net: an airy "shhk" that sweeps down, plus a soft snap of the strings.
    noise(t, { freq: 5200, to: 2400, q: 0.7, attack: 0.008, decay: 0.32, gain: 0.32 });
    noise(t + 0.02, { filter: 'highpass', freq: 6000, attack: 0.004, decay: 0.16, gain: 0.12, pan: 0.15 });
    noise(t, { freq: 1500, q: 2, decay: 0.05, gain: 0.08 });
  }),

  rim: safe((strength = 1) => {
    if (!canPlay() || !throttle('rim', 0.035)) return;
    const s = Math.max(0.15, clamp01(strength));
    const t = ctx.currentTime;
    // Metal rings at frequencies that aren't simple multiples of each other:
    // that "out of tune" mix is what makes it sound like steel, not a bell.
    const partials = [523, 1187, 1663, 2314, 3170];
    const spread = rand(0.96, 1.04);
    partials.forEach((freq, index) => {
      tone(t, { freq: freq * spread, decay: 0.55 - index * 0.08, gain: (0.12 - index * 0.016) * s });
    });
    tone(t, { freq: 190, to: 120, glide: 0.06, decay: 0.08, gain: 0.25 * s });
    noise(t, { freq: 1700, q: 1.4, decay: 0.03, gain: 0.25 * s });
  }),

  backboard: safe((strength = 1) => {
    if (!canPlay() || !throttle('backboard', 0.05)) return;
    const s = Math.max(0.15, clamp01(strength));
    const t = ctx.currentTime;
    tone(t, { freq: 150, to: 88, glide: 0.1, decay: 0.18, gain: 0.45 * s });
    noise(t, { filter: 'lowpass', freq: 900, decay: 0.06, gain: 0.3 * s });
    tone(t, { freq: 1900 * rand(0.97, 1.03), decay: 0.12, gain: 0.03 * s }); // a hint of glass
    // The board keeps shuddering for a moment.
    const rattle = ctx.createOscillator();
    rattle.frequency.value = 62;
    const env = envelope(t, { attack: 0.01, decay: 0.35, peak: 0.08 * s }, nodes.sfx);
    rattle.connect(env);
    rattle.start(t);
    rattle.stop(t + 0.45);
  }),

  dunk: safe((power = 1) => {
    if (!canPlay()) return;
    const p = Math.max(0.4, clamp01(power));
    const t = ctx.currentTime;
    // The slam: a deep boom and a big clank...
    tone(t, { freq: 95, to: 38, glide: 0.25, decay: 0.5, gain: 0.7 * p });
    noise(t, { filter: 'lowpass', freq: 1400, decay: 0.15, gain: 0.35 * p });
    sfx.rim(1);
    // ...then the rim springs back and rattles.
    for (let i = 1; i <= 5; i += 1) {
      const when = t + i * rand(0.045, 0.065);
      const level = p * (1 - i * 0.16);
      [523, 1187, 1663].forEach((freq, index) => tone(when, { freq: freq * rand(0.97, 1.03), decay: 0.18, gain: (0.06 - index * 0.015) * level }));
    }
    noise(t + 0.03, { freq: 4600, to: 2200, q: 0.7, decay: 0.3, gain: 0.22 }); // the net
  }),

  glassShatter: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    noise(t, { filter: 'highpass', freq: 1800, attack: 0.002, decay: 0.45, gain: 0.5 });
    tone(t, { freq: 70, to: 35, glide: 0.3, decay: 0.45, gain: 0.5 });
    // Hundreds of tiny pieces: short crackles and bright tinkles that scatter.
    for (let i = 0; i < 46; i += 1) {
      const when = t + rand(0, 0.9) ** 1.6;
      noise(when, { filter: 'highpass', freq: rand(3000, 9000), decay: rand(0.01, 0.05), gain: rand(0.04, 0.14), pan: rand(-0.9, 0.9) });
    }
    for (let i = 0; i < 22; i += 1) {
      tone(t + rand(0.05, 1.3), { freq: rand(2600, 6800), decay: rand(0.05, 0.18), gain: rand(0.015, 0.045), pan: rand(-0.9, 0.9) });
    }
  }),

  perfectRelease: safe(() => {
    if (!canPlay() || !throttle('perfect', 0.2)) return;
    const t = ctx.currentTime;
    tone(t, { freq: 1318.5, decay: 0.35, gain: 0.07, destination: nodes.ui });
    tone(t + 0.06, { freq: 1975.5, decay: 0.5, gain: 0.07, destination: nodes.ui });
    tone(t + 0.06, { type: 'triangle', freq: 3951, decay: 0.2, gain: 0.015, destination: nodes.ui });
  }),

  onFire: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    // Ignition: a roar that opens up, plus a rising synth.
    noise(t, { buffer: pinkNoise, filter: 'lowpass', freq: 220, to: 2200, glide: 0.8, attack: 0.15, hold: 0.25, decay: 0.9, gain: 0.5 });
    noise(t + 0.05, { freq: 900, to: 3800, glide: 0.6, q: 0.8, attack: 0.05, decay: 0.6, gain: 0.12 });
    tone(t, { type: 'sawtooth', freq: 110, to: 440, glide: 0.7, attack: 0.05, hold: 0.2, decay: 0.5, gain: 0.06 });
    tone(t, { type: 'sawtooth', freq: 165, to: 660, glide: 0.7, attack: 0.05, hold: 0.2, decay: 0.5, gain: 0.04, detune: 7 });
  }),

  buzzer: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    // The classic arena horn: rough, detuned and slightly distorted.
    const shaper = ctx.createWaveShaper();
    shaper.curve = makeSoftClipCurve(3);
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2600;
    const env = envelope(t, { attack: 0.015, hold: 1.05, decay: 0.12, peak: 0.32 }, nodes.sfx);
    shaper.connect(lowpass).connect(env);
    [[230, 'square'], [232.5, 'sawtooth'], [461, 'sawtooth'], [345, 'square']].forEach(([freq, type], index) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const level = ctx.createGain();
      level.gain.value = [0.5, 0.4, 0.22, 0.12][index];
      osc.connect(level).connect(shaper);
      osc.start(t);
      osc.stop(t + 1.25);
    });
  }),

  countdown: safe((value) => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    if (value > 0) {
      tone(t, { type: 'square', freq: 880, attack: 0.004, hold: 0.09, decay: 0.08, gain: 0.07, destination: nodes.ui });
      tone(t, { freq: 1760, decay: 0.1, gain: 0.03, destination: nodes.ui });
      return;
    }
    // "GO": a short, higher horn plus a whoosh.
    tone(t, { type: 'square', freq: 523, attack: 0.01, hold: 0.32, decay: 0.12, gain: 0.08 });
    tone(t, { type: 'sawtooth', freq: 784, attack: 0.01, hold: 0.32, decay: 0.12, gain: 0.06 });
    noise(t, { freq: 500, to: 3000, glide: 0.35, attack: 0.05, decay: 0.35, gain: 0.08 });
  }),

  // A short clock tick for the final seconds of a timed game.
  tick: safe((urgent = false) => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    tone(t, { freq: urgent ? 1500 : 1200, decay: 0.03, gain: urgent ? 0.1 : 0.06, destination: nodes.ui });
    noise(t, { filter: 'highpass', freq: 4000, decay: 0.006, gain: 0.04, destination: nodes.ui });
  }),

  whistle: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.frequency.value = rand(2850, 3150);
    // The pea inside a referee's whistle makes the pitch flutter.
    const flutter = ctx.createOscillator();
    flutter.frequency.value = rand(38, 48);
    const depth = ctx.createGain();
    depth.gain.value = 140;
    flutter.connect(depth).connect(osc.frequency);
    const env = envelope(t, { attack: 0.015, hold: 0.32, decay: 0.08, peak: 0.08 }, nodes.sfx);
    osc.connect(env);
    osc.start(t);
    flutter.start(t);
    osc.stop(t + 0.5);
    flutter.stop(t + 0.5);
    noise(t, { freq: 3000, q: 2, attack: 0.015, hold: 0.3, decay: 0.08, gain: 0.02 });
  }),

  // ----- crowd -----
  startCrowd: safe(() => {
    crowdWanted = true;
    startCrowdNow();
  }),

  stopCrowd: safe(() => {
    crowdWanted = false;
    stopCrowdNow();
  }),

  setHype: safe((level) => {
    hype = clamp01(level);
    if (!crowd || !ready()) return;
    const t = ctx.currentTime;
    crowd.bedGain.gain.setTargetAtTime(crowdBedLevel(), t, 0.5);
    crowd.bedFilter.frequency.setTargetAtTime(650 + 450 * hype, t, 0.5); // excited crowds sound brighter
  }),

  cheer: safe((level = 1) => {
    if (!canPlay()) return;
    const l = Math.max(0.15, clamp01(level));
    const t = ctx.currentTime;
    const hold = 0.35 + 1.3 * l;
    // The roar of voices...
    noise(t, { buffer: pinkNoise, freq: 1050, q: 0.7, attack: 0.22, hold, decay: 1.6, gain: 0.22 + 0.4 * l, destination: nodes.crowd });
    noise(t + 0.05, { filter: 'highpass', freq: 2400, attack: 0.25, hold: hold * 0.8, decay: 1.2, gain: 0.05 + 0.08 * l, destination: nodes.crowd });
    // ...a vowel "ohh-YEAH" shape on top...
    noise(t, { freq: 650, to: 1400, glide: 0.5, q: 2.2, attack: 0.15, hold: hold * 0.6, decay: 1.1, gain: 0.08 * l, destination: nodes.crowd });
    // ...clapping...
    const claps = Math.round(10 + 45 * l);
    for (let i = 0; i < claps; i += 1) {
      noise(t + rand(0.1, 0.4 + hold), { freq: rand(1300, 2300), q: 1, decay: rand(0.02, 0.04), gain: rand(0.02, 0.06) * (0.5 + l), pan: rand(-0.9, 0.9), destination: nodes.crowd });
    }
    // ...and a few fans whistling through their fingers.
    const whistles = l > 0.45 ? Math.round(1 + 3 * l) : 0;
    for (let i = 0; i < whistles; i += 1) {
      const when = t + rand(0.1, 0.8);
      const base = rand(1700, 2300);
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(base, when);
      osc.frequency.linearRampToValueAtTime(base * 1.35, when + 0.18);
      osc.frequency.linearRampToValueAtTime(base * 1.1, when + 0.5);
      const env = envelope(when, { attack: 0.03, hold: 0.25, decay: 0.25, peak: rand(0.015, 0.035) }, panner(rand(-0.8, 0.8), nodes.crowd));
      osc.connect(env);
      osc.start(when);
      osc.stop(when + 0.6);
    }
    // The background crowd swells with the cheer, then settles back.
    if (crowd) {
      crowd.bedGain.gain.setTargetAtTime(crowdBedLevel() * (1.4 + l), t, 0.15);
      crowd.bedGain.gain.setTargetAtTime(crowdBedLevel(), t + hold + 0.4, 0.8);
    }
  }),

  groan: safe(() => {
    if (!canPlay() || !throttle('groan', 0.8)) return;
    const t = ctx.currentTime;
    // "Awww": a choir of low, out-of-tune voices sliding down together.
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 620;
    formant.Q.value = 1.3;
    const env = envelope(t, { attack: 0.2, hold: 0.3, decay: 1.0, peak: 0.12 }, nodes.crowd);
    formant.connect(env);
    for (let i = 0; i < 10; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const start = rand(140, 260);
      osc.frequency.setValueAtTime(start, t);
      osc.frequency.exponentialRampToValueAtTime(start * rand(0.78, 0.86), t + 1.3);
      const voice = ctx.createGain();
      voice.gain.value = 0.1;
      osc.connect(voice).connect(formant);
      osc.start(t + rand(0, 0.08));
      osc.stop(t + 1.6);
    }
    noise(t, { buffer: pinkNoise, freq: 700, q: 0.8, attack: 0.2, hold: 0.3, decay: 1, gain: 0.08, destination: nodes.crowd });
  }),

  // ----- music -----
  startMusic: safe((track = 'menu') => {
    wantedTrack = TRACKS[track] ? track : 'menu';
    syncMusic();
  }),

  stopMusic: safe(() => {
    wantedTrack = null;
    syncMusic();
  }),

  // priority = true interrupts the throttle (for the biggest moments).
  announce: safe((text, priority = false) => {
    if (!enabled || !text || typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!priority && nowMs - lastAnnouncement < 1400) return;
    lastAnnouncement = nowMs;
    const synth = window.speechSynthesis;
    synth.cancel();
    const line = new window.SpeechSynthesisUtterance(text);
    line.lang = 'en-US';
    line.pitch = 0.55;
    line.rate = 1.05;
    line.volume = Math.max(0.1, Math.min(1, volume));
    const voice = pickVoice();
    if (voice) line.voice = voice;
    synth.speak(line);
  }),

  // ----- menus -----
  uiHover: safe(() => {
    if (!canPlay() || !throttle('hover', 0.04)) return;
    tone(ctx.currentTime, { type: 'triangle', freq: 1650, decay: 0.035, gain: 0.035, destination: nodes.ui });
  }),

  uiSelect: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    tone(t, { type: 'triangle', freq: 660, decay: 0.09, gain: 0.08, destination: nodes.ui });
    tone(t + 0.06, { type: 'triangle', freq: 990, decay: 0.16, gain: 0.08, destination: nodes.ui });
    playBounce(0.5, nodes.ui, 0.6); // a little ball bounce under the click
  }),

  uiBack: safe(() => {
    if (!canPlay()) return;
    const t = ctx.currentTime;
    tone(t, { type: 'triangle', freq: 700, decay: 0.08, gain: 0.07, destination: nodes.ui });
    tone(t + 0.06, { type: 'triangle', freq: 470, decay: 0.14, gain: 0.07, destination: nodes.ui });
  }),

  // For tests: stops timers so Node can exit.
  __reset: safe(() => {
    stopCrowdNow();
    if (music) fadeOutTrack(music);
    music = null;
    wantedTrack = null;
    crowdWanted = false;
  }),
};
