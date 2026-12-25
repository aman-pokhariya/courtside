// Runs every sound once against a fake Web Audio API, so a typo or a bad
// value (like an exponential ramp to 0, which real browsers reject) is caught
// without opening a browser. The fake throws the same errors a browser would.
import assert from 'node:assert/strict';
import test from 'node:test';

let nodeCount = 0;

class FakeParam {
  constructor(value = 0) {
    this.value = value;
  }
  check(value, time) {
    if (!Number.isFinite(value)) throw new TypeError(`non-finite param value ${value}`);
    if (time !== undefined && (!Number.isFinite(time) || time < 0)) throw new RangeError(`bad time ${time}`);
  }
  setValueAtTime(value, time) { this.check(value, time); this.value = value; return this; }
  linearRampToValueAtTime(value, time) { this.check(value, time); this.value = value; return this; }
  exponentialRampToValueAtTime(value, time) {
    this.check(value, time);
    if (value === 0) throw new RangeError('exponentialRampToValueAtTime target must not be 0');
    this.value = value;
    return this;
  }
  setTargetAtTime(value, time, constant) {
    this.check(value, time);
    if (!(constant > 0)) throw new RangeError('timeConstant must be > 0');
    this.value = value;
    return this;
  }
  cancelScheduledValues(time) { this.check(0, time); return this; }
}

class FakeNode {
  constructor(params = {}) {
    nodeCount += 1;
    Object.assign(this, params);
  }
  connect(target) {
    if (!target) throw new TypeError('connect() needs a target');
    return target;
  }
  disconnect() {}
}

class FakeSource extends FakeNode {
  start(time = 0, offset = 0) {
    if (this.started) throw new Error('start() called twice');
    if (!Number.isFinite(time) || !Number.isFinite(offset) || offset < 0) throw new RangeError('bad start');
    this.started = true;
  }
  stop(time = 0) {
    if (!this.started) throw new Error('stop() before start()');
    if (!Number.isFinite(time)) throw new RangeError('bad stop');
  }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 8000; // small buffers keep the test fast
    this.state = 'suspended';
    this.destination = new FakeNode();
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { return new FakeNode({ gain: new FakeParam(1) }); }
  createOscillator() {
    return new FakeSource({ type: 'sine', frequency: new FakeParam(440), detune: new FakeParam(0) });
  }
  createBufferSource() {
    return new FakeSource({ buffer: null, loop: false, playbackRate: new FakeParam(1) });
  }
  createBiquadFilter() {
    return new FakeNode({ type: 'lowpass', frequency: new FakeParam(350), Q: new FakeParam(1), gain: new FakeParam(0) });
  }
  createDynamicsCompressor() {
    return new FakeNode({
      threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam(),
    });
  }
  createConvolver() { return new FakeNode({ buffer: null }); }
  createWaveShaper() { return new FakeNode({ curve: null }); }
  createStereoPanner() { return new FakeNode({ pan: new FakeParam(0) }); }
  createBuffer(channels, length, sampleRate) {
    if (!(length > 0)) throw new RangeError('buffer length must be > 0');
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { duration: length / sampleRate, numberOfChannels: channels, getChannelData: (channel) => data[channel] };
  }
}

const spoken = [];
globalThis.window = {
  AudioContext: FakeAudioContext,
  speechSynthesis: { cancel() {}, speak(line) { spoken.push(line.text); }, getVoices: () => [] },
  SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
};

const { sfx } = await import('../src/game/audio/sfx.js');
const { installAudioEventBridge } = await import('../src/game/audio/eventBridge.js');
const { gameEvents } = await import('../src/game/state/events.js');

const SOUND_METHODS = [
  ['dribble', 1], ['bounce', 0.7], ['shoeSqueak'], ['release'], ['swish'], ['rim', 0.8], ['backboard', 0.6],
  ['dunk', 1], ['glassShatter'], ['perfectRelease'], ['onFire'], ['buzzer'], ['countdown', 3], ['countdown', 0],
  ['tick', true], ['whistle'], ['cheer', 1], ['cheer', 0], ['groan'], ['setHype', 0.9], ['announce', 'Bang!'],
  ['uiHover'], ['uiSelect'], ['uiBack'],
];

function advance(seconds) {
  // Moving the fake clock forward lets throttled sounds play again.
  const ctx = sfx.__context?.();
  if (ctx) ctx.currentTime += seconds;
}

test('every sound is a safe no-op before the first click unlocks audio', () => {
  for (const [name, ...args] of SOUND_METHODS) {
    assert.equal(typeof sfx[name], 'function', `sfx.${name} exists`);
    assert.doesNotThrow(() => sfx[name](...args), name);
  }
  sfx.startCrowd();
  sfx.startMusic('menu');
  assert.equal(nodeCount, 0, 'no audio nodes are created before unlock()');
  assert.deepEqual(sfx.__errors, []);
});

test('after unlock every sound builds a valid audio graph', () => {
  sfx.unlock();
  assert.ok(nodeCount > 0, 'unlock builds the mixer');
  for (const [name, ...args] of SOUND_METHODS) {
    sfx[name](...args);
    advance(0.5);
  }
  sfx.setVolume(0.3);
  sfx.setEnabled(false);
  sfx.swish();
  sfx.setEnabled(true);
  sfx.setMusicEnabled(false);
  sfx.startMusic('game');
  sfx.setMusicEnabled(true);
  sfx.stopMusic();
  sfx.stopCrowd();
  assert.deepEqual(sfx.__errors.map(String), []);
});

test('game events are turned into sounds without errors', () => {
  const uninstall = installAudioEventBridge();
  assert.equal(installAudioEventBridge(), uninstall, 'installing twice is harmless');
  const position = { x: 0, y: 3.05, z: -18.8 };
  gameEvents.emit('shot:release', { grade: 'perfect', power: 0.6, position });
  gameEvents.emit('shot:result', { made: true, points: 3, swish: true, perfect: true, deep: true, zone: 'deep', streak: 3, onFire: true, position });
  gameEvents.emit('shot:result', { made: false, points: 0, zone: 'mid', streak: 0, position });
  gameEvents.emit('rim:hit', { position, strength: 0.9 });
  gameEvents.emit('backboard:hit', { position, strength: 0.5 });
  gameEvents.emit('ball:bounce', { position, strength: 0.4 });
  gameEvents.emit('net:swish', { position });
  gameEvents.emit('dunk', { position, power: 1, shatter: true, characterId: 'shaq' });
  gameEvents.emit('fire:start', { characterId: 'curry' });
  gameEvents.emit('fire:end', {});
  gameEvents.emit('celebrate', { characterId: 'iverson', celebration: 'ear-cup' });
  [3, 2, 1, 0].forEach((value) => gameEvents.emit('game:countdown', { value }));
  gameEvents.emit('game:start', { modeId: 'blitz', characterId: 'curry' });
  gameEvents.emit('game:tick', { secondsLeft: 3 });
  gameEvents.emit('game:buzzer', {});
  gameEvents.emit('game:over', { modeId: 'blitz', score: 40, best: 40, newRecord: true });
  gameEvents.emit('crowd:hype', { level: 0.8 });
  ['ui:hover', 'ui:select', 'ui:back'].forEach((type) => gameEvents.emit(type, {}));
  assert.ok(spoken.includes('Glass shattered!'), 'the announcer calls the shattered backboard');
  uninstall();
  sfx.__reset();
  assert.deepEqual(sfx.__errors.map(String), []);
});

test('the home fans groan about your misses, not about those of the others', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heard = [];
  t.mock.method(sfx, 'cheer', (level) => heard.push(level));
  t.mock.method(sfx, 'groan', () => heard.push('groan'));
  const uninstall = installAudioEventBridge();
  const hear = (type, payload) => {
    heard.length = 0;
    gameEvents.emit(type, payload);
    t.mock.timers.tick(1000);
    return [...heard];
  };
  const miss = { made: false, points: 0, zone: 'mid' };
  assert.deepEqual(hear('shot:result', miss), ['groan'], 'practice');
  assert.deepEqual(hear('shot:result', { ...miss, yours: true }), ['groan'], 'your miss');
  assert.ok(hear('shot:result', { ...miss, yours: false }).every((sound) => sound !== 'groan'), 'their miss');
  const [yours, theirs] = [true, false].map((mine) => hear('dunk', { power: 1, shatter: false, yours: mine })[0]);
  assert.ok(yours > theirs, 'your dunk is louder');
  uninstall();
});
