// The sea: rolling swell towards the shore, ripples that sparkle in the low
// sun, clear turquoise shallows over the sand, foam lines running up the
// beach, and the sky mirrored at grazing angles (from the HDR environment).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { makeRippleNormalTexture } from './outdoorKit.js';
import { expandingGrid, SAND_HEIGHT_GLSL, WATER_LEVEL } from './beachTerrain.js';

const WAVES_GLSL = /* glsl */ `
uniform float uTime;
varying vec3 vWorldPos;
varying float vWaveH;
const vec4 W0 = vec4( 0.10, 1.0, 34.0, 0.22 ); // dir.x, dir.z(toward shore), wavelength, amplitude
const vec4 W1 = vec4( -0.32, 1.0, 19.0, 0.11 );
const vec4 W2 = vec4( 0.45, 1.0, 10.5, 0.055 );
const vec4 W3 = vec4( -0.6, 0.8, 6.3, 0.03 );
void addWave( vec4 w, vec2 p, inout float h, inout vec2 d ) {
  vec2 dir = normalize( w.xy );
  float k = 6.2831853 / w.z;
  float omega = sqrt( 9.81 * k );
  float ph = k * dot( dir, p ) - omega * uTime;
  h += w.w * sin( ph );
  d += w.w * k * cos( ph ) * dir;
}
`;

function createOceanMaterial(normalTexture) {
  const material = new THREE.MeshStandardMaterial({
    color: '#0d3340',
    roughness: 0.06,
    metalness: 0,
    transparent: true,
    normalMap: normalTexture,
    normalScale: new THREE.Vector2(0.55, 0.55),
    envMapIntensity: 1.0,
  });
  const uniforms = {
    uTime: { value: 0 },
    uWaterLevel: { value: WATER_LEVEL },
    uDeep: { value: new THREE.Color('#06222c') },
    uShallow: { value: new THREE.Color('#2a7f80') },
    uFoam: { value: new THREE.Color('#f1ece2') },
  };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WAVES_GLSL}`)
      .replace('#include <beginnormal_vertex>', `
  vec2 wp2 = position.xz;
  float shore = clamp( ( -54.0 - wp2.y ) / 40.0, 0.0, 1.0 );
  float farFade = 1.0 - smoothstep( 250.0, 700.0, length( wp2 ) );
  float waveH = 0.0;
  vec2 waveD = vec2( 0.0 );
  addWave( W0, wp2, waveH, waveD );
  addWave( W1, wp2, waveH, waveD );
  addWave( W2, wp2, waveH, waveD );
  addWave( W3, wp2, waveH, waveD );
  float amp = mix( 0.35, 1.0, shore ) * farFade;
  waveH *= amp;
  waveD *= amp;
  vec3 objectNormal = normalize( vec3( -waveD.x, 1.0, -waveD.y ) );
  #ifdef USE_TANGENT
    vec3 objectTangent = vec3( tangent.xyz );
  #endif`)
      .replace('#include <begin_vertex>', `
  vec3 transformed = vec3( position );
  transformed.y += waveH;
  vWaveH = waveH;
  vWorldPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
uniform float uWaterLevel;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFoam;
varying vec3 vWorldPos;
varying float vWaveH;
${SAND_HEIGHT_GLSL}
float oHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float oNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( oHash( i ), oHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( oHash( i + vec2( 0.0, 1.0 ) ), oHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float sandH = beachSandHeight( vWorldPos.xz );
  float depth = uWaterLevel + vWaveH - sandH;
  float dist = distance( cameraPosition, vWorldPos );
  float shallow = 1.0 - smoothstep( 0.0, 3.2, depth );
  vec3 water = mix( uDeep, uShallow, shallow * 0.9 );
  // foam: a ragged band at the waterline + lines rolling up the beach
  float n1 = oNoise( vWorldPos.xz * 0.9 + vec2( uTime * 0.15, uTime * 0.4 ) );
  float n2 = oNoise( vWorldPos.xz * 3.1 - vec2( uTime * 0.3, uTime * 0.2 ) );
  float shoreDist = beachSlopeStartZ( vWorldPos.x ) - 30.0 - vWorldPos.z;
  float edgeFoam = ( 1.0 - smoothstep( 0.0, 0.28 + n1 * 0.25, depth ) ) * smoothstep( 0.25, 0.65, n2 + 0.25 );
  float lines = sin( shoreDist * 0.55 + uTime * 1.25 + n1 * 2.5 );
  float lineFoam = smoothstep( 0.82, 0.98, lines ) * ( 1.0 - smoothstep( 0.6, 2.4, depth ) ) * smoothstep( 0.35, 0.75, n2 );
  float crestFoam = smoothstep( 0.17, 0.3, vWaveH ) * smoothstep( 0.55, 0.9, n2 ) * ( 1.0 - smoothstep( 60.0, 160.0, dist ) );
  float foam = clamp( edgeFoam + lineFoam * 0.85 + crestFoam * 0.5, 0.0, 1.0 );
  diffuseColor.rgb = mix( water, uFoam, foam );
  float clarity = smoothstep( 0.0, 1.8, depth );
  diffuseColor.a = clamp( mix( 0.12, 0.97, clarity ) + foam * 0.85, 0.0, 1.0 ) * smoothstep( -0.05, 0.03, depth + 0.05 );`)
      .replace('#include <normal_fragment_maps>', `
  vec3 mapN = texture2D( normalMap, vNormalMapUv + vec2( uTime * 0.018, uTime * 0.031 ) ).xyz * 2.0 - 1.0;
  vec3 mapN2 = texture2D( normalMap, vNormalMapUv * 0.27 + vec2( -uTime * 0.007, uTime * 0.011 ) ).xyz * 2.0 - 1.0;
  mapN = vec3( mapN.xy + mapN2.xy * 0.9, mapN.z );
  float nFade = 1.0 - smoothstep( 40.0, 600.0, distance( cameraPosition, vWorldPos ) );
  mapN.xy *= normalScale * ( 0.3 + 0.7 * nFade );
  normal = normalize( tbn * mapN );`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix( roughness, 0.8, foam );`);
  };
  material.customProgramCacheKey = () => 'courtside-ocean-v1';
  return material;
}

export default function Ocean({ quality }) {
  const detail = quality?.level === 'low' ? 0.6 : 1;
  const geometry = useMemo(() => {
    const segX = Math.round(200 * detail);
    const segZ = Math.round(220 * detail);
    const mapX = (t) => {
      const s = t * 2 - 1;
      const a = Math.abs(s);
      return Math.sign(s) * (110 * a + 2900 * Math.pow(a, 4));
    };
    const mapZ = (t) => -38 - (70 * t + 2900 * Math.pow(t, 4));
    const grid = expandingGrid({ segmentsX: segX, segmentsZ: segZ, mapX, mapZ, uvScale: 1 / 9 });
    for (let i = 0; i < grid.attributes.position.count; i += 1) grid.attributes.position.setY(i, WATER_LEVEL);
    grid.computeVertexNormals();
    return grid;
  }, [detail]);
  const normalTexture = useMemo(() => makeRippleNormalTexture(quality?.level === 'low' ? 256 : 512, 7), [quality?.level]);
  const material = useMemo(() => createOceanMaterial(normalTexture), [normalTexture]);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
    normalTexture.dispose();
  }, [geometry, material, normalTexture]);

  useFrame((state) => {
    material.userData.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return <mesh geometry={geometry} material={material} receiveShadow frustumCulled={false} renderOrder={2} />;
}
