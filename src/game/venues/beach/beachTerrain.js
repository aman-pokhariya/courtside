// Shape of the beach: the court slab sits on flat sand; to the north (-z) the
// sand slopes gently under the sea. The SAME function exists in GLSL so the
// water shader knows how deep the water is (shallow = clear turquoise + foam).
import * as THREE from 'three';

export const WATER_LEVEL = -0.9;

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

// Where the beach starts sloping (a gently curving line).
export function slopeStartZ(x) {
  return -30 + 6 * Math.sin(x / 37) + 3 * Math.sin(x / 13 + 1);
}

export function sandHeight(x, z) {
  const t = Math.max(0, slopeStartZ(x) - z);
  let h = -0.06 - 0.028 * Math.min(t, 60) - 0.09 * Math.max(0, t - 60);
  h = Math.max(h, -14);
  // low dunes behind the beach and along the sides (never near the court or the water)
  const side = smoothstep(26, 60, Math.abs(x));
  const back = smoothstep(40, 90, z);
  const dryMask = smoothstep(slopeStartZ(x) - 2, slopeStartZ(x) + 14, z);
  const dunes = (Math.sin(x * 0.11 + z * 0.07) * 0.5 + 0.5) * 0.9 + (Math.sin(x * 0.031 - z * 0.05 + 2) * 0.5 + 0.5) * 1.6;
  h += dunes * Math.max(side, back) * dryMask;
  // distant hills close the horizon on the land side
  const r = Math.hypot(x, z);
  h += smoothstep(700, 1500, r) * 55 * (0.6 + 0.4 * Math.sin(Math.atan2(z, x) * 5 + 1)) * smoothstep(-200, 200, z + Math.abs(x) * 0.5);
  return h;
}

// GLSL twin of sandHeight (only the part near the water matters there).
export const SAND_HEIGHT_GLSL = /* glsl */ `
float beachSlopeStartZ( float x ) {
  return -30.0 + 6.0 * sin( x / 37.0 ) + 3.0 * sin( x / 13.0 + 1.0 );
}
float beachSandHeight( vec2 p ) {
  float t = max( 0.0, beachSlopeStartZ( p.x ) - p.y );
  float h = -0.06 - 0.028 * min( t, 60.0 ) - 0.09 * max( 0.0, t - 60.0 );
  return max( h, -14.0 );
}
`;

// A grid whose vertices are dense near the court and sparse far away.
//   along(s) maps -1..1 to metres; segments per axis.
export function expandingGrid({ segmentsX, segmentsZ, mapX, mapZ, height, uvScale = 1 / 3 }) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz <= segmentsZ; iz += 1) {
    const z = mapZ(iz / segmentsZ);
    for (let ix = 0; ix <= segmentsX; ix += 1) {
      const x = mapX(ix / segmentsX);
      positions.push(x, height ? height(x, z) : 0, z);
      uvs.push(x * uvScale, -z * uvScale);
    }
  }
  const row = segmentsX + 1;
  for (let iz = 0; iz < segmentsZ; iz += 1) {
    for (let ix = 0; ix < segmentsX; ix += 1) {
      const a = iz * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

// symmetric expanding mapping: t in 0..1 -> metres in [-max, max]
export function symmetricMap(linear, max) {
  const k = max - linear;
  return (t) => {
    const s = t * 2 - 1;
    const a = Math.abs(s);
    return Math.sign(s) * (linear * a + k * Math.pow(a, 5));
  };
}
