// Copies recorded movements onto the skeleton of our players.
//
//   node scripts/motion/retarget.mjs <folder with the .fbx recordings>
//
// It writes public/models/humans/moves.bin. For every clip:
//   1. the turn of each recorded bone, compared with the recording's first
//      picture (a "T" pose), is given to our bone, which starts from a "T" too
//   2. the player's own path and heading are taken out: the game decides
//      where the player goes and how high they jump
//   3. the hips move up or down until the feet stand on the floor
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { loadModel } from '../../src/game/characters/dev/loadForNode.mjs';
import { writePack } from '../humans/pack.mjs';
import { MOVES } from './recordings.mjs';

const FPS = 30;
const OUT = fileURLToPath(new URL('../../public/models/humans/moves.bin', import.meta.url));
// Our bone -> the recorded bone. [a, b]: halfway between the two.
export const BONES = {
  Hips: 'hip', Spine: ['hip', 'abdomen'], Spine1: 'abdomen', Spine2: 'chest', Neck: 'neck', Head: 'head',
  LeftShoulder: 'lCollar', LeftArm: 'lShldr', LeftForeArm: 'lForeArm', LeftHand: 'lHand',
  RightShoulder: 'rCollar', RightArm: 'rShldr', RightForeArm: 'rForeArm', RightHand: 'rHand',
  LeftUpLeg: 'lThigh', LeftLeg: 'lShin', LeftFoot: 'lFoot',
  RightUpLeg: 'rThigh', RightLeg: 'rShin', RightFoot: 'rFoot',
};
const NAMES = Object.keys(BONES);
const FEET = ['LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase'];
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const smoothstep = THREE.MathUtils.smoothstep;
const about = (axis, degrees) => new THREE.Quaternion().setFromAxisAngle(axis, degrees * THREE.MathUtils.DEG2RAD);

async function openRecording(file) {
  const bytes = await readFile(file);
  const { warn } = console;
  console.warn = () => {}; // about the missing skin: these files only have bones
  const scene = new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
  console.warn = warn;
  const mixer = new THREE.AnimationMixer(scene);
  const [clip] = scene.animations;
  mixer.clipAction(clip).play();
  const bones = Object.fromEntries([...new Set([...Object.values(BONES).flat(), 'lThigh', 'rThigh'])].map((name) => [name, scene.getObjectByName(name)]));
  const at = (time) => {
    mixer.setTime(Math.min(clip.duration - 1e-3, time));
    scene.updateMatrixWorld(true);
  };
  const turns = () => Object.fromEntries(Object.entries(bones).map(([name, bone]) => [name, bone.getWorldQuaternion(new THREE.Quaternion())]));
  const place = (name) => bones[name].getWorldPosition(new THREE.Vector3());
  // The heading: which way the hips look (0 = +Z).
  const heading = () => {
    const left = place('lThigh').sub(place('rThigh'));
    return Math.atan2(-left.z, left.x);
  };
  at(0);
  return { at, turns, place, heading, rest: turns(), restHeading: heading(), hipHeight: place('hip').y - Math.min(place('lFoot').y, place('rFoot').y), duration: clip.duration };
}

function unwrap(angles) {
  for (let i = 1; i < angles.length; i += 1) {
    while (angles[i] - angles[i - 1] > Math.PI) angles[i] -= 2 * Math.PI;
    while (angles[i] - angles[i - 1] < -Math.PI) angles[i] += 2 * Math.PI;
  }
  return angles;
}
const average = (list, i, reach) => {
  const part = list.slice(Math.max(0, i - reach), i + reach + 1);
  return part.reduce((sum, value) => sum + value, 0) / part.length;
};

// One recording -> [{ turn: { bone: world turn }, hip }], without heading and path.
function readFrames(recording, from, to) {
  const { at, turns, place, heading, rest, restHeading, hipHeight } = recording;
  const count = Math.round((to - from) * FPS) + 1;
  const raw = Array.from({ length: count }, (_, i) => {
    at(from + i / FPS);
    return { turns: turns(), heading: heading(), hip: place('hip').y / hipHeight };
  });
  const headings = unwrap(raw.map((frame) => frame.heading));
  return raw.map((frame, i) => {
    const straight = about(Y, -THREE.MathUtils.radToDeg(average(headings, i, 5) - restHeading));
    const face = about(Y, -THREE.MathUtils.radToDeg(restHeading)); // so that everybody looks along +Z
    const change = (name) => straight.clone().multiply(frame.turns[name]).multiply(rest[name].clone().invert());
    const turn = {};
    for (const [ours, theirs] of Object.entries(BONES)) {
      const [a, b] = [theirs].flat();
      const q = b ? change(a).slerp(change(b), 0.5) : change(a);
      turn[ours] = face.clone().multiply(q).multiply(face.clone().invert());
    }
    return { turn, hip: frame.hip };
  });
}

// The best seam for a movement that repeats: the two moments that look most
// alike, and the last frames slowly become the first.
function makeLoop(frames) {
  const legs = ['LeftUpLeg', 'LeftLeg', 'RightUpLeg', 'RightLeg'];
  const difference = (a, b) => legs.reduce((sum, name) => sum + a.turn[name].angleTo(b.turn[name]), 0);
  let best = { value: Infinity };
  const blend = 3;
  for (let i = 0; i < frames.length; i += 1) {
    for (let j = i + 11; j < Math.min(frames.length - 1, i + 20); j += 1) {
      const value = difference(frames[i], frames[j]) + difference(frames[i + 1], frames[j + 1]);
      if (value < best.value) best = { value, i, j };
    }
  }
  const { i, j } = best;
  const loop = frames.slice(i, j).map((frame) => ({ turn: { ...frame.turn }, hip: frame.hip }));
  for (let k = 0; k < blend; k += 1) {
    const share = (blend - k) / (blend + 1);
    const before = frames[j + k] ?? frames[j];
    for (const name of NAMES) loop[k].turn[name] = loop[k].turn[name].clone().slerp(before.turn[name], share);
    loop[k].hip += (before.hip - loop[k].hip) * share;
  }
  console.log(`   loop of ${(loop.length / FPS).toFixed(2)} s, seam ${(best.value * 57.3 / 8).toFixed(0)}° per joint`);
  loop.push(loop[0]);
  return loop;
}

// A right knee that goes up, and a shin that hangs down from it.
function raiseKnee(frame, share) {
  if (share <= 0) return;
  frame.turn.RightUpLeg.slerp(about(X, -84).multiply(about(new THREE.Vector3(0, 0, 1), -6)), share);
  frame.turn.RightLeg.slerp(about(X, 16), share);
  frame.turn.RightFoot.slerp(about(X, 34), share);
}

const { scene } = await loadModel('player.glb');
const bone = (name) => scene.getObjectByName(name);
scene.updateMatrixWorld(true);
const restTurn = Object.fromEntries(NAMES.map((name) => [name, bone(name).getWorldQuaternion(new THREE.Quaternion())]));
const height = (name) => bone(name).getWorldPosition(new THREE.Vector3()).y;
const restHeight = Object.fromEntries(FEET.map((name) => [name, height(name)]));
const hipHeight = height('Hips');

// Puts our skeleton in the pose of a frame and returns the turns of its joints.
function pose(frame) {
  const parent = new THREE.Quaternion();
  return NAMES.map((name) => {
    const joint = bone(name);
    joint.parent.getWorldQuaternion(parent).invert();
    joint.quaternion.copy(parent.multiply(frame.turn[name].clone().multiply(restTurn[name])));
    joint.updateWorldMatrix(false, true);
    return joint.quaternion.clone();
  });
}
const lowestFoot = () => Math.min(...FEET.map((name) => height(name) - restHeight[name]));

const folder = process.argv[2];
if (!folder) throw new Error('usage: node scripts/motion/retarget.mjs <folder with the .fbx recordings>');
const arrays = {};
const clips = {};
for (const move of MOVES) {
  console.log(`${move.name}: ${move.recording}, ${move.from} to ${move.to} s`);
  const recording = await openRecording(path.join(folder, `${move.recording}.fbx`));
  let frames = readFrames(recording, move.from, move.to);
  if (move.knee) {
    const [start, up, down, end] = move.knee;
    frames.forEach((frame, i) => {
      const time = move.from + i / FPS;
      raiseKnee(frame, smoothstep(time, start, up) * (1 - smoothstep(time, down, end)));
    });
  }
  if (move.loop) frames = makeLoop(frames);
  if (move.bounce) frames = [...frames, ...frames.slice(0, -1).reverse()];

  const turns = new Int16Array(frames.length * NAMES.length * 4);
  const hips = new Float32Array(frames.length);
  const previous = [];
  frames.forEach((frame, i) => {
    pose(frame).forEach((q, k) => {
      if (previous[k] && previous[k].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); // the short way round
      previous[k] = q;
      q.toArray().forEach((value, c) => { turns[(i * NAMES.length + k) * 4 + c] = Math.round(value * 32767); });
    });
    // The hips of this pose when the feet stand on the floor.
    hips[i] = -lowestFoot() / hipHeight;
  });
  // In the air the feet are pulled up, so the floor says nothing: go smoothly
  // from the last moment on the floor to the first.
  let jump = 0;
  if (move.air) {
    const [a, b] = move.air.map((time) => Math.round((time - move.from) * FPS));
    const [up, down] = [hips[a], hips[b]];
    for (let i = a + 1; i < b; i += 1) {
      const u = (i - a) / (b - a);
      jump = Math.max(jump, frames[i].hip - 1);
      hips[i] = THREE.MathUtils.lerp(THREE.MathUtils.lerp(up, down, smoothstep(u, 0, 1)), -0.02, Math.sin(Math.PI * u));
    }
  }
  const soft = Float32Array.from(hips, (_, i) => average([...hips], i, 1));
  arrays[`${move.name}.turns`] = turns;
  arrays[`${move.name}.hips`] = soft;
  clips[move.name] = { frames: frames.length, from: move.loop || move.bounce ? 0 : move.from, loop: Boolean(move.loop || move.bounce) };
  if (jump) console.log(`   recorded jump: ${(jump * hipHeight * 100).toFixed(0)} cm`);
}
const bytes = writePack(OUT, { fps: FPS, bones: NAMES, clips }, arrays);
console.log(`${path.relative(process.cwd(), OUT)}: ${(bytes / 1024).toFixed(0)} KB`);
