// The jersey: cut and flattened by scripts/humans/jersey.mjs, printed by
// jerseyPrint.js. The shoulders and chest are sewn to the body (skinned like
// the skin); from the chest down it is a cloth garment (clothRig.js), or for
// players you don't control fabric on hem bones (hemBones.js).
import * as THREE from 'three';
import { createFabricMaterial, getFabricNormal } from '../bodyTextures.js';
import { sampleSurface } from '../bodyLimbs.js';
import { createClothGarment } from '../clothRig.js';
import { hang } from '../hemBones.js';
import { humanGeometry, pointNormals, scaled } from './humanBody.js';
import { createJerseyPrint } from './jerseyPrint.js';

// add(name, geometry, material): adds a SkinnedMesh bound to `skeleton`.
export function* jerseySteps({ assets, character, skeleton, parent, add, bones, hems = null }) {
  const { base, shape } = assets;
  const k = base.meta.range / 32767;
  const points = scaled(shape.arrays.fabric, k);
  const normals = pointNormals(points, base, ['yoke', 'cloth']);
  yield;
  const print = createJerseyPrint(character, base.meta.jersey);
  yield;
  const knit = getFabricNormal('mesh')?.clone() ?? null;
  if (knit) knit.repeat.set(36, 18); // 3.5 cm of mesh knit per tile
  const { kit } = character;
  const material = createFabricMaterial({
    name: `${character.id}-jersey`, colour: kit.jersey, map: print?.map, roughnessMap: print?.roughnessMap, normal: knit, normalScale: 0.34, roughness: 0.86, inside: 0.5,
  });
  // The sewn-on part reaches a little under the loose part: draw it just behind.
  const under = material.clone();
  under.onBeforeCompile = material.onBeforeCompile; // clone() leaves these two out
  under.customProgramCacheKey = material.customProgramCacheKey;
  under.polygonOffset = true;
  under.polygonOffsetFactor = 1;
  under.polygonOffsetUnits = 2;
  const yoke = add('jersey-top', humanGeometry(base, points, normals, 'yoke'), under);

  // the ribbed edges
  const ribs = getFabricNormal('rib')?.clone() ?? null;
  if (ribs) ribs.repeat.set(0.5, 1);
  const trimGeometry = new THREE.BufferGeometry();
  trimGeometry.setAttribute('position', new THREE.BufferAttribute(scaled(shape.arrays.trim, k), 3));
  trimGeometry.setAttribute('uv', new THREE.BufferAttribute(base.arrays['trim.uv'].slice(), 2));
  trimGeometry.setAttribute('skinIndex', new THREE.BufferAttribute(base.arrays['trim.bones'], 4));
  trimGeometry.setAttribute('skinWeight', new THREE.BufferAttribute(base.arrays['trim.weights'], 4, true));
  trimGeometry.setIndex(new THREE.BufferAttribute(base.arrays['trim.index'], 1));
  trimGeometry.computeVertexNormals();
  const trim = add('jersey-trim', trimGeometry, createFabricMaterial({
    name: `${character.id}-trim`, colour: kit.trim, normal: ribs, normalScale: 0.5, roughness: 0.84,
  }));

  // the loose part
  yield;
  const geometry = humanGeometry(base, points, normals, 'cloth');
  const point = base.arrays['cloth.point'];
  const free = Float32Array.from(point, (p) => base.arrays['fabric.free'][p] / 255);
  yield;
  let garment = null;
  let restPoints; // the loose part on today's skeleton, for fitting the shorts
  if (hems) {
    hang(geometry, bones, hems, 'Spine', free.map((f) => 0.6 * f));
    restPoints = sampleSurface(add('jersey', geometry, material));
  } else garment = createClothGarment({
    name: 'legend-jersey',
    geometry,
    material,
    skeleton,
    bindMatrix: parent.matrixWorld.clone(),
    parent,
    maxDistance: free.map((f) => (f <= 0.02 ? 0 : 0.05 * f)),
    drive: free.map((f) => 0.03 + 0.4 * (1 - f) ** 2),
    backstop: free.map((f) => 0.002 + 0.012 * f),
    sim: { slack: 1.04, compress: 0.12, bend: 0.12, damping: 0.03, substeps: 3 },
  });
  if (garment) {
    const { restLocal } = garment;
    restPoints = Array.from({ length: restLocal.length / 3 }, (_, i) => ({ index: i, p: new THREE.Vector3().fromArray(restLocal, i * 3) }));
  }
  return {
    yoke,
    trim,
    garment,
    points,
    restPoints,
    dispose() {
      garment?.dispose();
      material.dispose();
      geometry.dispose();
      print?.dispose();
      knit?.dispose();
      ribs?.dispose();
    },
  };
}
