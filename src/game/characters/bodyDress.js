// Turns the cloned avatar into one legend. Only its skeleton and its sneakers
// are kept; on that skeleton go
//   - the legend's own human body, face and hair       (human/human.js)
//   - a jersey, cut and printed for them               (human/jersey.js)
//   - shorts, socks, sleeves and bands fitted to them  (bodyLimbs.js)
// The jersey and the shorts are simulated cloth (clothRig.js, clothSim.js).
//
//   const dressing = dressLegendBody({ scene, character, profile, assets, normalMap });
//   useEffect(() => dressing.retain(), [dressing]);   // dispose after unmount
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildLimbTube, buildShortsGeometry, createChain, fitRing, measureLimb, sampleSurface, smoothstep } from './bodyLimbs.js';
import { createBandTexture, createFabricMaterial, createShortsTexture, createSockTexture, getFabricNormal } from './bodyTextures.js';
import { createClothGarment, createColliderSet } from './clothRig.js';
import { createHuman } from './human/human.js';
import { createJersey } from './human/jersey.js';
import { createShoePrint, takeShoes } from './shoes.js';

const SIDES = ['Left', 'Right'];
const { clamp, lerp } = THREE.MathUtils;

// For every garment vertex: the gap to the closest body point, along the
// garment's inward normal, minus a safety margin (metres).
export function clearanceTo(geometry, bodyPoints, { margin = 0.004, max = 0.05 } = {}) {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const body = new Float32Array(bodyPoints.length * 3);
  bodyPoints.forEach((p, i) => p.toArray(body, i * 3));
  const out = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    let best = Infinity;
    let at = -1;
    for (let k = 0; k < body.length; k += 3) {
      const d = (body[k] - x) ** 2 + (body[k + 1] - y) ** 2 + (body[k + 2] - z) ** 2;
      if (d < best) {
        best = d;
        at = k;
      }
    }
    if (at < 0) {
      out[i] = max;
      continue;
    }
    const gap = (x - body[at]) * normal.getX(i) + (y - body[at + 1]) * normal.getY(i) + (z - body[at + 2]) * normal.getZ(i);
    out[i] = Math.min(max, Math.max(0, gap - margin));
  }
  return out;
}

// How long the shorts are: inseam in metres for a 0.458 m thigh.
export function getShortsInseam(character) {
  const length = character?.kit?.shortsLength ?? 1;
  return clamp(-0.058 + 0.333 * length, 0.09, 0.42);
}

// Where the shorts end: heights in the rest pose, and metres below the hips.
function shortsHem(hipJointY, thighLength, character) {
  const thighScale = thighLength / 0.458;
  const crotchY = hipJointY - 0.14 * thighScale;
  const hemY = crotchY - getShortsInseam(character) * thighScale;
  return { crotchY, hemY, hemDrop: hipJointY - hemY };
}

// Where the socks start: 0 = at the knee, 1 = at the ankle.
export function getSockTop(character) {
  return clamp(1 - (character?.kit?.sockHeight ?? 0.4) * 0.95, 0.2, 0.8);
}

function isLight(hex) {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b > 0.6;
}

export function dressLegendBody({ scene, character, profile, assets, normalMap = null }) {
  scene.updateMatrixWorld(true);
  let mesh = null;
  scene.traverse((object) => {
    if (!mesh && object.isSkinnedMesh) mesh = object;
  });
  if (!mesh) throw new Error('the avatar file has no skinned mesh');
  const { kit } = character;
  const { bones } = mesh.skeleton;
  const parent = mesh.parent;
  const boneIndex = (name) => bones.findIndex((bone) => bone.name === name);
  const bone = (name) => bones[boneIndex(name)] ?? null;
  const joint = (name) => mesh.worldToLocal(bone(name).getWorldPosition(new THREE.Vector3()));
  const disposables = [];
  const parts = [];

  // ---- sneakers -----------------------------------------------------------
  const shoes = takeShoes(mesh.geometry);
  const shoePrint = createShoePrint(shoes, character, mesh.material?.map?.image, normalMap?.image);
  mesh.geometry = shoes;
  mesh.material = createFabricMaterial({ name: `${character.id}-shoes`, colour: kit.shoes, map: shoePrint?.map, normal: shoePrint?.normalMap, normalScale: 1, roughness: 0.55, sheen: 0 });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  disposables.push(shoes, mesh.material, shoePrint?.map, shoePrint?.normalMap);

  // ---- the person, and their jersey ------------------------------------------
  const chains = Object.fromEntries(SIDES.map((side) => [side, {
    leg: [joint(`${side}UpLeg`), joint(`${side}Leg`), joint(`${side}Foot`)],
    arm: [joint(`${side}Arm`), joint(`${side}ForeArm`), joint(`${side}Hand`)],
  }]));
  const thighLength = createChain(chains.Left.leg).lengths[1];
  const { crotchY, hemY, hemDrop } = shortsHem(Math.min(chains.Left.leg[0].y, chains.Right.leg[0].y), thighLength, character);
  const human = createHuman({ mesh, profile, assets, hiddenThigh: (hemDrop - 0.05) / thighLength });
  const jersey = createJersey({ assets, character, skeleton: human.fit.skeleton, parent, add: human.add });
  const garments = [];

  // ---- measure them ------------------------------------------------------------
  const skin = sampleSurface(human.parts.body);
  const skinWeights = human.parts.body.geometry;
  const LIMBS = { leg: /^(Left|Right)(UpLeg|Leg|Foot|Toe)/, arm: /^(Left|Right)(Arm|ForeArm|Hand$)/ };
  const { skinIndex, skinWeight } = skinWeights.attributes;
  const mainBone = skin.map(({ index }) => {
    let best = 0;
    for (let k = 1; k < 4; k += 1) if (skinWeight.getComponent(index, k) > skinWeight.getComponent(index, best)) best = k;
    return bones[skinIndex.getComponent(index, best)].name;
  });
  const faces = skinWeights.index.array;
  const limbOf = (side, kind, options) => {
    const mine = mainBone.map((name) => name.startsWith(side) && LIMBS[kind].test(name));
    const triangles = [];
    for (let t = 0; t < faces.length; t += 3) if (mine[faces[t]] && mine[faces[t + 1]] && mine[faces[t + 2]]) triangles.push([skin[faces[t]].p, skin[faces[t + 1]].p, skin[faces[t + 2]].p]);
    return { points: skin.filter((_, i) => mine[i]), limb: measureLimb({ joints: chains[side][kind], triangles, ...options }) };
  };
  const limbs = Object.fromEntries(SIDES.map((side) => [side, {
    leg: limbOf(side, 'leg', { side: new THREE.Vector3(side === 'Left' ? 1 : -1, 0, 0), fallback: 0.07 }),
    arm: limbOf(side, 'arm', { side: new THREE.Vector3(0, 1, 0), fallback: 0.045, maxRadius: 0.12 }),
  }]));
  const jerseyPoints = [];
  for (let i = 0; i < jersey.garment.restLocal.length; i += 3) jerseyPoints.push({ p: new THREE.Vector3().fromArray(jersey.garment.restLocal, i) });

  const pelvis = [];
  {
    const { pelvis: raw } = assets.shape.arrays;
    const k = assets.base.meta.range / 32767;
    const toGame = human.fit.place.get('Hips');
    for (let i = 0; i < raw.length; i += 3) pelvis.push({ p: new THREE.Vector3(raw[i] * k, raw[i + 1] * k, raw[i + 2] * k).applyMatrix4(toGame) });
  }

  // ---- pieces that are skinned like the body, made in today's rest pose ----------
  const restSkeleton = new THREE.Skeleton(bones, bones.map((b) => b.matrixWorld.clone().invert()));
  disposables.push(restSkeleton);
  const addPart = (name, geometry, material) => {
    const part = new THREE.SkinnedMesh(geometry, material);
    part.name = name;
    part.castShadow = true;
    part.receiveShadow = true;
    part.frustumCulled = false;
    part.userData.legendPart = true;
    parent.add(part);
    part.updateMatrixWorld(true);
    part.bind(restSkeleton, part.matrixWorld);
    parts.push(part);
    disposables.push(geometry, material);
  };
  const tiled = (kind, x, y) => {
    const normal = getFabricNormal(kind)?.clone() ?? null;
    if (normal) {
      normal.repeat.set(x, y);
      disposables.push(normal);
    }
    return normal;
  };
  // Skin that is always covered isn't drawn: it could only poke through the
  // fabric. 1.5 cm stay under every edge.
  const covered = new Uint8Array(skinWeights.attributes.position.count);
  const tube = (side, kind, options) => {
    skin.forEach(({ p, index }, i) => {
      if (!mainBone[i].startsWith(side) || !LIMBS[kind].test(mainBone[i])) return;
      const d = limbs[side][kind].limb.chain.along(p);
      if (d > options.from + 0.015 && d < options.to - 0.015) covered[index] = 1;
    });
    return buildLimbTube({ ...limbs[side][kind], weights: skinWeights, ...options });
  };

  // ---- socks ---------------------------------------------------------------------
  const sockTop = getSockTop(character);
  addPart('legend-socks', mergeGeometries(SIDES.map((side) => {
    const { limb } = limbs[side].leg;
    return tube(side, 'leg', {
      from: limb.shin(sockTop), to: limb.shin(1.1), step: 0.013,
      extra: (f, d) => (d < 0.006 ? 0.0012 : d < 0.032 ? 0.0052 : 0.0034), // a thicker cuff, rolled in at the top
    });
  })), createFabricMaterial({
    name: `${character.id}-socks`, colour: kit.socks, map: createSockTexture(character), normal: tiled('rib', 8, 1), normalScale: 0.45, roughness: 0.88,
  }));

  // ---- sleeves and bands -----------------------------------------------------------
  const accessories = new Set(character.accessories ?? []);
  const sleeveColour = isLight(kit.jersey) ? '#f2f2f0' : '#151517';
  const bandColour = kit.trim && kit.trim.toLowerCase() !== kit.jersey.toLowerCase() ? kit.trim : kit.shortsTrim ?? '#ffffff';
  const band = (colour, key, roughness) => createFabricMaterial({
    name: `${character.id}-${key}`, colour, map: createBandTexture(colour, key), normal: tiled('rib', 6, 1), normalScale: 0.15, roughness,
  });
  for (const side of SIDES) {
    const lower = side.toLowerCase();
    const { arm, leg } = limbs[side];
    const wrist = arm.limb.chain.total;
    if (accessories.has(`arm-sleeve-${lower}`)) {
      addPart(`legend-arm-sleeve-${lower}`, tube(side, 'arm', {
        from: 0.12, to: wrist - 0.012, step: 0.012, extra: (f) => 0.0032 + 0.003 * Math.max(0, 1 - f / 0.08),
      }), band(sleeveColour, 'sleeve', 0.6));
    }
    if (accessories.has(`wristband-${lower}`)) {
      addPart(`legend-wristband-${lower}`, tube(side, 'arm', {
        from: wrist - 0.075, to: wrist - 0.02, step: 0.006, extra: (f) => 0.0022 + 0.0052 * Math.sin(Math.PI * f) ** 0.5,
      }), band(bandColour, 'band', 0.95));
    }
    if (accessories.has(`knee-sleeve-${lower}`)) {
      addPart(`legend-knee-sleeve-${lower}`, tube(side, 'leg', {
        from: leg.limb.thigh(0.78), to: leg.limb.shin(0.22), step: 0.012, extra: (f) => 0.0012 + 0.0032 * Math.min(1, 14 * f, 14 * (1 - f)),
      }), band('#141416', 'knee', 0.7));
    }
  }

  // ---- shorts ------------------------------------------------------------------------
  const hips = joint('Hips');
  const waistY = hips.y + 0.075;
  const hipY = hips.y - 0.035;
  const near = jerseyPoints.filter(({ p }) => Math.abs(p.y - waistY) < 0.03).map(({ p }) => p.z);
  const waistCentreZ = near.length ? (Math.min(...near) + Math.max(...near)) / 2 : hips.z;
  const [X, Y, Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const waistFit = fitRing(jerseyPoints, new THREE.Vector3(0, waistY, waistCentreZ), Y, X, Z, 0.022, { bins: 24, fallback: 0.16 });
  const hipFit = fitRing(pelvis, new THREE.Vector3(0, hipY, waistCentreZ), Y, X, Z, 0.022, { bins: 24, fallback: 0.16 });
  // Snug elastic waistband just over the (tucked-in) jersey; the seat at the
  // back is a little fuller than the front.
  const waistRadius = (phi) => waistFit(phi) + 0.005;
  const hipRadius = (phi) => Math.max(hipFit(phi) + 0.018, waistRadius(phi) + 0.008) + 0.014 * Math.max(0, -Math.sin(phi)) ** 2;
  const shortsLength = kit.shortsLength ?? 1;
  const shortsGeometry = buildShortsGeometry({
    legs: { left: limbs.Left.leg.limb, right: limbs.Right.leg.limb },
    bones: { hips: boneIndex('Hips'), spine: boneIndex('Spine'), leftUpLeg: boneIndex('LeftUpLeg'), rightUpLeg: boneIndex('RightUpLeg') },
    waistY, waistCentreZ, waistRadius, hipRadius, hipY, crotchY, hemY,
    looseness: 0.008 + 0.022 * clamp((shortsLength - 0.55) / 0.8, 0, 1),
  });
  const shortsMaterial = createFabricMaterial({
    name: `${character.id}-shorts`, colour: kit.shorts, map: createShortsTexture(character), normal: tiled('mesh', 30, 10), normalScale: 0.3, roughness: 0.78, inside: 0.5,
  });
  disposables.push(shortsGeometry, shortsMaterial);

  // From the front you can look into a leg of the shorts, but not further than this.
  const LOOK_IN = Math.min(0.14, 0.7 * (crotchY - hemY));
  skin.forEach(({ p, index }) => {
    if (p.y > hemY + LOOK_IN && p.y < waistY && Math.abs(p.x) < 0.4) covered[index] = 1;
  });
  human.parts.body.geometry.setIndex([...faces].filter((_, i) => {
    const t = i - (i % 3);
    return !(covered[faces[t]] && covered[faces[t + 1]] && covered[faces[t + 2]]);
  }));

  // ---- cloth: gravity, inertia, air drag, collisions with arms and legs ------------------
  // Each garment is sewn on where real kit is held (waistband, shoulders).
  // Below that it may swing a few cm away from where the animation puts it.
  const position = shortsGeometry.attributes.position;
  const maxDistance = new Float32Array(position.count);
  const drive = new Float32Array(position.count);
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    const free = smoothstep(waistY - 0.03, crotchY + 0.03, y); // 0 in the band .. 1 at the crotch and below
    const hem = smoothstep(crotchY, hemY, y); // 0 at the crotch .. 1 at the hem
    maxDistance[i] = free <= 0.001 ? 0 : 0.003 + 0.02 * free + 0.06 * hem;
    drive[i] = 0.035 + 0.35 * (1 - free) + 0.05 * (1 - hem);
  }
  const shorts = createClothGarment({
    name: 'legend-shorts',
    geometry: shortsGeometry,
    material: shortsMaterial,
    skeleton: restSkeleton,
    bindMatrix: parent.matrixWorld.clone(),
    parent,
    maxDistance,
    drive,
    // how far each point may sink before it touches skin or the tucked-in jersey
    backstop: clearanceTo(shortsGeometry, [
      ...SIDES.flatMap((side) => limbs[side].leg.points.map(({ p }) => p)),
      ...jerseyPoints.filter(({ p }) => p.y < waistY + 0.05).map(({ p }) => p),
    ], { margin: 0.005, max: 0.05 }),
    panel: shortsGeometry.attributes.leg.array,
    sim: { compress: 0.22, bend: 0.16 },
  });
  const capsule = (from, to, ra, rb) => ({ from: bone(from), to: bone(to), ra, rb });
  const lowerArms = SIDES.flatMap((side) => [
    capsule(`${side}ForeArm`, `${side}Hand`, 0.042, 0.034),
    capsule(`${side}Hand`, `${side}HandMiddle2`, 0.04, 0.034),
  ]);
  const upperArms = SIDES.map((side) => capsule(`${side}Arm`, `${side}ForeArm`, 0.055, 0.046));
  // Thighs, knees and calves push the shorts: per bone the slimmest cone that
  // the leg (and a knee sleeve) fits into, as far as it is drawn. The calf only
  // has to do with the back of its own trouser leg, round the hollow of the knee.
  const wornBy = {
    thigh: (i) => position.getY(i) < hemY + LOOK_IN + 0.03,
    calf: (i, knee) => position.getY(i) < knee.y + 0.12 && position.getZ(i) < knee.z - 0.03,
  };
  const legs = SIDES.flatMap((side, n) => {
    const { limb } = limbs[side].leg;
    const spare = 0.006 + (accessories.has(`knee-sleeve-${side.toLowerCase()}`) ? 0.0045 : 0);
    const cone = (place, first, last) => {
      const rows = Array.from({ length: 9 }, (_, i) => {
        const t = lerp(first, last, i / 8);
        return [t, Math.max(...Array.from({ length: 16 }, (_unused, k) => limb.radiusAt(place(t), (k / 8) * Math.PI)))];
      });
      const mean = (n) => rows.reduce((sum, row) => sum + row[n], 0) / rows.length;
      const slope = rows.reduce((sum, [t, r]) => sum + (t - mean(0)) * (r - mean(1)), 0) / rows.reduce((sum, [t]) => sum + (t - mean(0)) ** 2, 0);
      const start = Math.max(...rows.map(([t, r]) => r - slope * t)) + spare;
      return [start, start + slope];
    };
    const top = clamp((hemDrop - LOOK_IN) / thighLength, 0, 0.6);
    const [hip, knee] = cone(limb.thigh, top, 1);
    const by = (part) => Uint8Array.from(shortsGeometry.attributes.leg.array, (of, i) => (of === 2 * n - 1 ? 0 : wornBy[part](i, chains[side].leg[1]) ? 1 : 2));
    return [
      { ...capsule(`${side}UpLeg`, `${side}Leg`, lerp(hip, knee, top), knee), start: top, by: by('thigh') },
      { ...capsule(`${side}Leg`, `${side}Foot`, ...cone(limb.shin, 0, 0.4)), by: by('calf') },
    ];
  });
  garments.push({ garment: shorts, colliders: createColliderSet([...legs, ...lowerArms], parent) });
  garments.push({ garment: jersey.garment, colliders: createColliderSet([...upperArms, ...lowerArms], parent) });
  parts.push(shorts.mesh, jersey.garment.mesh, ...Object.values(human.parts));

  // ---- lifetime ------------------------------------------------------------------------
  let disposed = false;
  let releaseTimer = null;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    shorts.dispose();
    jersey.dispose();
    human.dispose();
    parts.forEach((part) => part.removeFromParent());
    disposables.forEach((item) => item?.dispose?.());
  };
  shoes.computeBoundingBox();

  return {
    parts,
    human,
    cloth: garments.map(({ garment }) => garment),
    // The barefoot-to-crown height in the rest pose, for scaling to 1.88 m.
    bottom: shoes.boundingBox.min.y,
    top: human.top,
    // Blinks, eye movement and cloth. Call every frame AFTER the animation and
    // the procedural rigs have posed the bones (and the actor has moved).
    update(dt) {
      if (disposed) return;
      human.update(dt);
      scene.updateWorldMatrix(true, true);
      for (const { garment, colliders } of garments) garment.update(dt, colliders);
    },
    // Call from an effect; returns the cleanup. Disposal waits a moment so a
    // React StrictMode remount (cleanup + mount right away) keeps the body.
    retain() {
      clearTimeout(releaseTimer);
      return () => {
        clearTimeout(releaseTimer);
        releaseTimer = setTimeout(dispose, 1500);
      };
    },
    dispose,
  };
}
