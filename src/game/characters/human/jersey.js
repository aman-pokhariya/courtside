// The jersey: cut and flattened by scripts/humans/jersey.mjs, printed by
// jerseyPrint.js. The shoulders and chest are sewn to the body (skinned like
// the skin); from the chest down it is a cloth garment (clothRig.js).
import * as THREE from 'three';
import { createFabricMaterial, getFabricNormal } from '../bodyTextures.js';
import { createClothGarment } from '../clothRig.js';
import { humanGeometry, pointNormals } from './humanBody.js';
import { createJerseyPrint } from './jerseyPrint.js';

// add(name, geometry, material): adds a SkinnedMesh bound to `skeleton`.
export function createJersey({ assets, character, skeleton, parent, add }) {
  const { base, shape } = assets;
  const k = base.meta.range / 32767;
  const points = Float32Array.from(shape.arrays.fabric, (v) => v * k);
  const normals = pointNormals(points, base, ['yoke', 'cloth']);
  const print = createJerseyPrint(character, base.meta.jersey);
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
  trimGeometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(shape.arrays.trim, (v) => v * k), 3));
  trimGeometry.setAttribute('uv', new THREE.BufferAttribute(base.arrays['trim.uv'].slice(), 2));
  trimGeometry.setAttribute('skinIndex', new THREE.BufferAttribute(base.arrays['trim.bones'], 4));
  trimGeometry.setAttribute('skinWeight', new THREE.BufferAttribute(base.arrays['trim.weights'], 4, true));
  trimGeometry.setIndex(new THREE.BufferAttribute(base.arrays['trim.index'], 1));
  trimGeometry.computeVertexNormals();
  const trim = add('jersey-trim', trimGeometry, createFabricMaterial({
    name: `${character.id}-trim`, colour: kit.trim, normal: ribs, normalScale: 0.5, roughness: 0.84,
  }));

  // the loose part
  const geometry = humanGeometry(base, points, normals, 'cloth');
  const point = base.arrays['cloth.point'];
  const free = Float32Array.from(point, (p) => base.arrays['fabric.free'][p] / 255);
  const garment = createClothGarment({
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
  return {
    yoke,
    trim,
    garment,
    points,
    dispose() {
      garment.dispose();
      material.dispose();
      geometry.dispose();
      print?.dispose();
      knit?.dispose();
      ribs?.dispose();
    },
  };
}
