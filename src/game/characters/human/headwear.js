// Headbands and cornrows. Their geometry comes ready-made from
// scripts/humans/headwear.mjs; here they get their materials and are attached
// to the head bone, so they follow every move of the head.
import * as THREE from 'three';

function pieceGeometry(arrays, name, range, toHead) {
  const read = (key) => Float32Array.from(arrays[`${name}.${key}`], (v) => (v * range) / 32767);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(read('position'), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(arrays[`${name}.uv`], 2));
  geometry.setIndex(new THREE.BufferAttribute(arrays[`${name}.index`], 1));
  geometry.applyMatrix4(toHead);
  geometry.computeVertexNormals();
  return geometry;
}

// Closed rings have their first and last column in the same place: share the normal.
function closeSeam(geometry, width) {
  const n = geometry.attributes.normal;
  for (let i = 0; i < n.count; i += width) {
    const j = i + width - 1;
    const sum = new THREE.Vector3().fromBufferAttribute(n, i).add(new THREE.Vector3().fromBufferAttribute(n, j)).normalize();
    n.setXYZ(i, sum.x, sum.y, sum.z);
    n.setXYZ(j, sum.x, sum.y, sum.z);
  }
}

// Looped cotton: thousands of tiny loops, a darker stitch at both edges.
function terryTexture() {
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const image = ctx.createImageData(size, size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const row = Math.floor(y / 4);
    const loop = Math.abs(Math.sin(((x + (row % 2) * 2.5) / 5) * Math.PI)) * Math.abs(Math.sin((y / 4) * Math.PI));
    h[y * size + x] = loop * (0.75 + 0.25 * Math.random());
  }
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const at = (i, j) => h[((y + j + size) % size) * size + ((x + i + size) % size)];
    const nx = (at(-1, 0) - at(1, 0)) * 0.8;
    const ny = (at(0, -1) - at(0, 1)) * 0.8;
    const l = Math.hypot(nx, ny, 1);
    image.data.set([(nx / l / 2 + 0.5) * 255, (ny / l / 2 + 0.5) * 255, (1 / l / 2 + 0.5) * 255, 255], (y * size + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 1.6);
  texture.anisotropy = 4;
  return texture;
}

function braidMaterial(colour, tile) {
  const material = new THREE.MeshPhysicalMaterial({ name: 'legend-braids', color: colour, roughness: 0.6, normalMap: tile });
  material.onBeforeCompile = (shader) => {
    // the tile keeps its height in red and the slope in green and blue
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_maps>', 'vec3 relief = texture2D( normalMap, vNormalMapUv ).rgb;\nnormal = normalize( tbn * vec3( ( relief.gb * 2.0 - 1.0 ) * 1.5, 1.0 ) );\ndiffuseColor.rgb *= 0.35 + 0.95 * relief.r;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.3 + 0.7 * relief.r;\nreflectedLight.indirectSpecular *= relief.r * 0.7;');
  };
  material.customProgramCacheKey = () => 'legend-braids';
  return material;
}

export function createHeadwear({ shape, range, look, toHead, headBone, textures }) {
  const { arrays } = shape;
  const group = new THREE.Group();
  group.name = 'legend-headwear';
  const disposables = [];
  const add = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `legend-${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    disposables.push(geometry, material);
    return mesh;
  };
  if (arrays['band.position']) {
    const geometry = pieceGeometry(arrays, 'band', range, toHead);
    closeSeam(geometry, 97);
    const terry = terryTexture();
    if (terry) disposables.push(terry);
    const colour = new THREE.Color(look.headband.colour);
    add('headband', geometry, new THREE.MeshPhysicalMaterial({
      name: 'legend-headband', color: colour, normalMap: terry, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.95,
      sheen: 0.8, sheenRoughness: 0.55, sheenColor: colour.clone().multiplyScalar(0.35), side: THREE.DoubleSide,
    }));
  }
  if (arrays['braids.position']) add('braids', pieceGeometry(arrays, 'braids', range, toHead), braidMaterial(look.hair.color, textures.braid));
  headBone.add(group);
  return {
    meshes: group.children,
    dispose() {
      group.removeFromParent();
      disposables.forEach((item) => item.dispose());
    },
  };
}
