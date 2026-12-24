// About 64 neighbours who are drawn together, with one of three bodies.
import * as THREE from 'three';

const TALL = 1.4; // room around a block for people who jump up

// people: from people.js; first: the number of the first one in the stand.
// All three bodies share the numbers of the people.
export function createBlock(people, first, { bodies, meta }, material) {
  const numbers = (size, valueOf) => new THREE.InstancedBufferAttribute(Float32Array.from(people.flatMap((person) => valueOf(person, size))), size);
  const colours = (valueOf) => new THREE.InstancedBufferAttribute(Uint8Array.from(people.flatMap(valueOf)), 4, true);
  const moves = () => new THREE.InstancedBufferAttribute(new Float32Array(people.length * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const attributes = {
    aPlace: numbers(4, ({ position, turn }) => [...position, turn]),
    aWho: numbers(4, ({ kind, outfit, size, light }) => [kind, outfit, size, light]),
    aShirt: colours(({ shirt, tint }) => [...shirt, Math.round(tint * 127.5)]),
    aTrousers: colours(({ trousers }) => [...trousers, 255]),
    aExtra: colours(({ extra }) => [...extra, 255]),
    aHair: colours(({ hair }) => [...hair, 255]),
    aTop: colours(({ top, hat }) => [...top, hat ? 0 : 255]),
    aNow: moves(),
    aThen: moves(),
  };
  const box = new THREE.Box3().setFromPoints(people.map(({ position }) => new THREE.Vector3(...position)));
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  sphere.radius += TALL;
  sphere.center.y += 0.4;
  const geometries = bodies.map(({ position, look, index }) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setIndex(index);
    geometry.setAttribute('position', position);
    geometry.setAttribute('look', look);
    for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
    geometry.instanceCount = people.length;
    geometry.boundingSphere = sphere;
    return geometry;
  });
  const mesh = new THREE.Mesh(geometries[2], material);
  mesh.name = `crowd of ${people.length}, ${meta.kinds.length} kinds`;
  mesh.matrixAutoUpdate = false;
  return { first, people, mesh, geometries, attributes, middle: new THREE.Vector3() };
}
