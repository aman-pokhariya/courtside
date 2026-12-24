import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

// Batches hundreds of fixed architectural parts into one draw call per material.
export function StaticInstances({ parts, geometry, color = '#52606b', metalness = 0.65, roughness = 0.5, castShadow = false, ...material }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    parts.forEach((part, index) => {
      dummy.position.fromArray(part.position);
      dummy.scale.fromArray(part.scale ?? [1, 1, 1]);
      dummy.rotation.set(...(part.rotation ?? [0, 0, 0]));
      if (part.quaternion) dummy.quaternion.fromArray(part.quaternion);
      dummy.updateMatrix();
      ref.current.setMatrixAt(index, dummy.matrix);
      ref.current.setColorAt(index, tint.set(part.color ?? color));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [parts, color]);
  return (
    <instancedMesh ref={ref} args={[geometry, null, parts.length]} castShadow={castShadow} receiveShadow>
      <meshStandardMaterial color="white" metalness={metalness} roughness={roughness} {...material} />
    </instancedMesh>
  );
}

export function tubeBetween(start, end, radius = 0.04) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
  const delta = b.clone().sub(a);
  return {
    position: a.add(b).multiplyScalar(0.5).toArray(),
    quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize()).toArray(),
    scale: [radius, delta.length(), radius],
  };
}

const geometries = new Map();
export function getArchitectureGeometry(kind) {
  if (geometries.has(kind)) return geometries.get(kind);
  let geometry;
  if (kind === 'box') geometry = new THREE.BoxGeometry(1, 1, 1);
  else if (kind === 'tube') geometry = new THREE.CylinderGeometry(1, 1, 1, 8);
  else if (kind === 'lens') geometry = new THREE.CylinderGeometry(1, 1, 1, 12);
  else if (kind === 'ring') geometry = new THREE.TorusGeometry(1, 0.035, 6, 20);
  else {
    // Extruded, softly radiused molded shells rather than cuboid seats.
    const width = kind === 'seat' ? 0.58 : 0.56;
    const height = kind === 'seat' ? 0.48 : 0.58;
    const radius = 0.08, x = -width / 2, y = -height / 2;
    const shape = new THREE.Shape();
    shape.moveTo(x + radius, y);
    shape.lineTo(x + width - radius, y); shape.quadraticCurveTo(x + width, y, x + width, y + radius);
    shape.lineTo(x + width, y + height - radius); shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    shape.lineTo(x + radius, y + height); shape.quadraticCurveTo(x, y + height, x, y + height - radius);
    shape.lineTo(x, y + radius); shape.quadraticCurveTo(x, y, x + radius, y);
    geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.035, steps: 1, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 5 });
    geometry.translate(0, 0, -0.0175);
    const positions = geometry.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      const px = positions.getX(index), py = positions.getY(index);
      positions.setZ(index, positions.getZ(index) + 0.05 * (px / (width / 2)) ** 2 + (kind === 'back' ? 0.025 * Math.cos(py * 7) : 0));
    }
    geometry.computeVertexNormals();
  }
  geometries.set(kind, geometry);
  return geometry;
}

const textureCache = new Map();
export function getArchitecturalTexture(kind) {
  if (textureCache.has(kind)) return textureCache.get(kind);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (kind === 'grating') {
    ctx.fillStyle = '#9b9fa2';
    for (let offset = 0; offset < 256; offset += 32) {
      ctx.fillRect(offset, 0, 5, 256); ctx.fillRect(0, offset, 256, 3);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 90); texture.anisotropy = 8;
    textureCache.set(kind, texture);
    return texture;
  }
  let seed = kind === 'concrete' ? 341 : 819;
  const random = () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const value = Math.floor(95 + random() * 88);
    ctx.fillStyle = `rgb(${value},${value},${value})`;
    ctx.fillRect(random() * 256, random() * 256, kind === 'concrete' ? 1.6 : 0.8, 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(kind === 'concrete' ? 6 : 2, 2);
  texture.anisotropy = 4;
  textureCache.set(kind, texture);
  return texture;
}

export function ArchitectureBatch({ parts, kind = 'box', ...props }) {
  const geometry = useMemo(() => getArchitectureGeometry(kind), [kind]);
  return <StaticInstances parts={parts} geometry={geometry} {...props} />;
}
