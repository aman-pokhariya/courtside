// Puts one legend's real body together on the game's skeleton: skin, eyes,
// lashes, hair and beard. (Clothes are added by bodyDress.js.)
//
//   const human = finish(humanSteps({ mesh, profile, assets }));   // assets: loadHuman(id), hems: see hemBones.js
//   human.update(dt);                                              // blinks and eye movement
//
// hiddenThigh: how much of the thigh (0..1, from the hip) the shorts cover.
// That part is made slimmer, so moving fabric never shows skin poking through.
import * as THREE from 'three';
import { createEyes, createLashMaterial } from './eyes.js';
import { createShells } from './hair.js';
import { createHeadwear } from './headwear.js';
import { fitHumanSkeleton, humanGeometry, humanPoints, pointNormals } from './humanBody.js';
import { createSkinMaterial } from './skinMaterial.js';

function slimThighs(points, joints, hiddenThigh) {
  const v = new THREE.Vector3();
  for (const side of ['Left', 'Right']) {
    const hip = new THREE.Vector3(...joints[`${side}UpLeg`][0]);
    const axis = new THREE.Vector3(...joints[`${side}Leg`][0]).sub(hip);
    const length = axis.length();
    axis.divideScalar(length);
    for (let i = 0; i < points.length; i += 3) {
      v.fromArray(points, i).sub(hip);
      const t = v.dot(axis) / length;
      if (t > hiddenThigh || t < -0.2) continue;
      v.addScaledVector(axis, -t * length);
      if (v.length() > 0.16) continue; // a hand
      const k = 0.7 + 0.3 * THREE.MathUtils.smoothstep(t, hiddenThigh - 0.22, hiddenThigh);
      v.multiplyScalar(k).addScaledVector(axis, t * length).add(hip).toArray(points, i);
    }
  }
}

// The game's hands are turned differently on the forearm than MakeHuman's.
// Real forearms twist evenly from elbow to wrist, so the points are twisted
// by a growing amount instead of all at once at the wrist.
// handShare(point): how much a point already follows the hand (0..1).
function twistForearms(points, joints, place, handShare) {
  const turnOf = (name) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(place.get(name)));
  const v = new THREE.Vector3();
  const twist = new THREE.Quaternion();
  for (const side of ['Left', 'Right']) {
    const elbow = new THREE.Vector3(...joints[`${side}ForeArm`][0]);
    const axis = new THREE.Vector3(...joints[`${side}Hand`][0]).sub(elbow);
    const length = axis.length();
    axis.divideScalar(length);
    const relative = turnOf(`${side}ForeArm`).invert().multiply(turnOf(`${side}Hand`));
    let angle = 2 * Math.atan2(relative.x * axis.x + relative.y * axis.y + relative.z * axis.z, relative.w);
    if (angle > Math.PI) angle -= Math.PI * 2;
    if (angle < -Math.PI) angle += Math.PI * 2;
    for (let i = 0; i < points.length; i += 3) {
      v.fromArray(points, i).sub(elbow);
      const t = v.dot(axis) / length;
      if (t < 0 || t > 1.5 || v.addScaledVector(axis, -t * length).length() > 0.13) continue;
      const missing = Math.min(1, t) - handShare(i / 3);
      v.applyQuaternion(twist.setFromAxisAngle(axis, angle * missing)).addScaledVector(axis, t * length).add(elbow).toArray(points, i);
    }
  }
}

export function* humanSteps({ mesh, profile, assets, hiddenThigh = 0, hems = null }) {
  const { base, shape, textures } = assets;
  const { look } = shape.meta;
  const { bones, boneInverses } = mesh.skeleton;
  const headBone = bones.find((bone) => bone.name === 'Head');
  const fit = fitHumanSkeleton({ bones, boneInverses, shape, profile, hems });
  const points = humanPoints(assets);
  const handShare = new Map();
  const { 'body.point': point, 'body.bones': bone, 'body.weights': weight } = base.arrays;
  const isHand = bones.map(({ name }) => /Hand/.test(name));
  for (let i = 0; i < point.length; i += 1) {
    let share = 0;
    for (let k = 0; k < 4; k += 1) if (isHand[bone[i * 4 + k]]) share += weight[i * 4 + k] / 65535;
    handShare.set(point[i], share);
  }
  twistForearms(points, shape.meta.joints, fit.place, (p) => handShare.get(p) ?? 0);
  if (hiddenThigh > 0) slimThighs(points, shape.meta.joints, hiddenThigh);
  yield;
  const normals = pointNormals(points, base, ['head', 'body', 'lashes']);
  yield;
  const disposables = [fit.skeleton];
  const parts = {};
  const add = (name, geometry, material, { shadow = true } = {}) => {
    const part = new THREE.SkinnedMesh(geometry, material);
    part.name = `legend-${name}`;
    part.castShadow = shadow;
    part.receiveShadow = true;
    part.frustumCulled = false;
    part.userData.legendPart = true;
    mesh.parent.add(part);
    part.updateMatrixWorld(true);
    part.bind(fit.skeleton, part.matrixWorld);
    parts[name] = part;
    disposables.push(geometry, material);
    return part;
  };

  const moods = base.meta.moods;
  const geometryOf = (name, withMoods) => {
    const geometry = humanGeometry(base, points, normals, name);
    const point = base.arrays[`${name}.point`];
    const surface = new Uint8Array(point.length * 4);
    for (let i = 0; i < point.length; i += 1) for (let k = 0; k < 4; k += 1) surface[i * 4 + k] = base.arrays.surface[point[i] * 4 + k];
    geometry.setAttribute('surface', new THREE.BufferAttribute(surface, 4, true));
    if (withMoods) {
      const scale = base.meta.moodRange / 32767;
      geometry.morphTargetsRelative = true;
      geometry.morphAttributes.position = moods.map((mood) => {
        const offsets = new Float32Array(point.length * 3);
        const all = base.arrays[`mood.${mood}`];
        for (let i = 0; i < point.length; i += 1) for (let k = 0; k < 3; k += 1) offsets[i * 3 + k] = all[point[i] * 3 + k] * scale;
        const attribute = new THREE.BufferAttribute(offsets, 3);
        attribute.name = mood;
        return attribute;
      });
    }
    return geometry;
  };

  const headGeometry = geometryOf('head', true);
  const skin = { pores: textures.pores };
  add('head', headGeometry, createSkinMaterial({ ...skin, name: `${assets.id}-face`, map: textures.head, poreTiles: [14, 27], relief: 0.4 }));
  yield;
  add('body', geometryOf('body', false), createSkinMaterial({ ...skin, name: `${assets.id}-skin`, map: textures.body, poreTiles: [36, 36] }));
  const lashes = add('lashes', geometryOf('lashes', true), createLashMaterial('#0b0806'), { shadow: false });
  lashes.renderOrder = 2;

  yield;
  const eyes = createEyes({ eyes: shape.meta.eyes, toHead: fit.headInverse, headBone, map: textures.eye });

  for (const [kind, channel, colour] of [['hair', 'r', look.hair.color], ['beard', 'g', look.facialHair.style === 'none' ? look.brows.color : look.facialHair.color]]) {
    const spec = look.shells?.[kind];
    if (!spec) continue;
    const shells = createShells({
      name: `${assets.id}-${kind}`, headGeometry, index: shape.arrays[`${kind}.index`], map: textures.hair, channel, tile: textures[spec.tile], spec, colour,
    });
    if (shells) add(kind, shells.geometry, shells.material, { shadow: false });
    yield;
  }

  const headwear = createHeadwear({ shape, range: base.meta.range, look, toHead: fit.headInverse, headBone, textures });

  // ---- blinking ----------------------------------------------------------
  const faces = Object.values(parts).filter((part) => part.geometry.morphAttributes.position);
  const setMood = (name, amount) => {
    const i = moods.indexOf(name);
    for (const part of faces) if (part.morphTargetInfluences) part.morphTargetInfluences[i] = amount;
  };
  let untilBlink = 1.5;
  let blink = 1; // 0 = just started .. 1 = done
  let headShown = true;
  return {
    parts,
    // Off while you look through these eyes. The skin of the head and the
    // headband are still there for the shadow, they only leave no trace in the picture.
    showHead(on) {
      if (on === headShown) return;
      headShown = on;
      for (const part of [parts.lashes, parts.hair, parts.beard, ...eyes.balls]) if (part) part.visible = on;
      for (const { material } of [parts.head, ...headwear.meshes]) material.colorWrite = material.depthWrite = on;
    },
    fit,
    add, // (name, geometry, material): one more piece on the same skeleton
    top: new THREE.Vector3(0, shape.meta.top, shape.meta.eyes.left.centre[2]).applyMatrix4(fit.place.get('Head')).y,
    setMood,
    update(dt) {
      eyes.update(dt);
      untilBlink -= dt;
      if (untilBlink <= 0) {
        blink = 0;
        untilBlink = Math.random() < 0.15 ? 0.35 : 2 + Math.random() * 3.5; // sometimes twice in a row
      }
      if (blink < 1) {
        blink = Math.min(1, blink + dt / 0.2);
        setMood('blink', Math.sin(Math.PI * blink ** 0.75)); // shuts faster than it opens
      }
    },
    dispose() {
      Object.values(parts).forEach((part) => part.removeFromParent());
      eyes.dispose();
      headwear.dispose();
      disposables.forEach((item) => item.dispose());
    },
  };
}
