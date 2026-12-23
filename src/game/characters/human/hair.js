// Short hair and beards as "shells": the same patch of skin is drawn many
// times, each copy a little further out, and every copy only keeps the dots
// where a hair (or curl) is that tall. Stacked up, the dots become hairs with
// real thickness, a soft outline and dark roots.
//
// The legend's hair map (from scripts/humans) says how long the hair is at
// each spot, so fades, hairlines and beard shapes are painted, not modelled.
import * as THREE from 'three';

// headGeometry: the head part (its points are shared, not copied).
// spec: { tile, height (mm), layers, size (mm one tile covers) }
export function createShells({ name, headGeometry, index, map, channel, tile, spec, colour, root = 0.3, shine = 0.62 }) {
  if (!index?.length) return null;
  const geometry = new THREE.InstancedBufferGeometry();
  for (const [key, attribute] of Object.entries(headGeometry.attributes)) geometry.setAttribute(key, attribute);
  if (headGeometry.morphAttributes.position) {
    geometry.morphAttributes.position = headGeometry.morphAttributes.position;
    geometry.morphTargetsRelative = headGeometry.morphTargetsRelative;
  }
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  // Outermost first: it hides most of the layers below, which saves work.
  // "Soft" hair (what the legends use) is see-through instead, so it goes inside out.
  const { layers, soft = false } = spec;
  geometry.setAttribute('layer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: layers }, (_, i) => (soft ? i + 1 : layers - i) / layers), 1));
  geometry.instanceCount = layers;
  geometry.boundingSphere = headGeometry.boundingSphere;

  const material = new THREE.MeshPhysicalMaterial({ name, color: colour, roughness: shine, ior: 1.5, side: soft ? THREE.FrontSide : THREE.DoubleSide, transparent: soft, depthWrite: !soft });
  const uniforms = {
    uHairMap: { value: map },
    uTile: { value: tile },
    uHeight: { value: spec.height / 1000 },
    // the head texture covers about 287 x 540 mm of skin
    uTiles: { value: new THREE.Vector2(287 / spec.size, 540 / spec.size) },
    uRoot: { value: root },
    uShare: { value: 1 / layers },
  };
  material.defines = { USE_UV: '' };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
attribute float layer;
attribute vec4 surface;
uniform sampler2D uHairMap;
uniform float uHeight;
varying float vLayer;
varying float vOpen;`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
	vLayer = layer;
	vOpen = surface.x;
	float reach = texture2D( uHairMap, uv ).${channel};
	// lies down a little: gravity pulls the outer layers
	transformed += ( normal * reach + vec3( 0.0, - 0.16, 0.0 ) * layer * reach ) * uHeight * layer;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
uniform sampler2D uHairMap;
uniform sampler2D uTile;
uniform vec2 uTiles;
uniform float uRoot;
uniform float uShare;
varying float vLayer;
varying float vOpen;`)
      .replace('#include <map_fragment>', /* glsl */ `
	vec4 grow = texture2D( uHairMap, vUv );
	float dense = grow.b;
	// single fine hairs at the edge of the hairline or beard, full curls inside
	vec3 curl = texture2D( uTile, vUv * uTiles ).rgb;
	vec3 fine = texture2D( uTile, vUv * uTiles * 2.7 + 0.31 ).rgb;
	curl = mix( fine, curl, smoothstep( 0.55, 1.0, dense ) * smoothstep( 0.12, 0.5, grow.${channel} ) );
	float tall = curl.r;
	float above = tall * ( 0.35 + 0.65 * dense ) - vLayer * 0.8 - ( 1.0 - dense ) * 0.42;
	${soft ? `if ( grow.${channel} < 0.03 || above < - 0.12 ) discard;
	// all layers together cover the skin as much as the hair map asks for
	float cover = 0.9995 * smoothstep( 0.02, 0.5, grow.${channel} );
	diffuseColor.a = smoothstep( - 0.12, 0.12, above ) * ( 1.0 - pow( 1.0 - cover, uShare ) );` : `if ( grow.${channel} < 0.03 || above < 0.0 ) discard;`}
	// dark between the roots, but only where the hair is long enough to shade itself
	diffuseColor.rgb *= mix( uRoot, 1.12, max( vLayer, 1.0 - smoothstep( 0.05, 0.6, grow.${channel} ) ) ) * ( 0.72 + 0.5 * tall );`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
	normal = faceDirection * normal;
	mat3 frame = getTangentFrame( - vViewPosition, normal, vUv );
	normal = normalize( frame * vec3( ( curl.gb * 2.0 - 1.0 ) * 1.1, 1.0 ) );`)
      .replace('#include <aomap_fragment>', /* glsl */ `
	float air = mix( 0.35, 1.0, max( vLayer, 1.0 - smoothstep( 0.05, 0.6, texture2D( uHairMap, vUv ).${channel} ) ) ) * vOpen;
	reflectedLight.indirectDiffuse *= air;
	reflectedLight.indirectSpecular *= air * air;
	reflectedLight.directSpecular *= air;`);
    if (!shader.fragmentShader.includes('mat3 getTangentFrame')) {
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${TANGENT_FRAME}\nvoid main() {`);
    }
  };
  material.customProgramCacheKey = () => `legend-shells-${channel}-${soft}`;
  return { geometry, material, uniforms };
}

// three.js only includes this when a normal map is set.
const TANGENT_FRAME = /* glsl */ `
mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
	vec3 q0 = dFdx( eye_pos.xyz );
	vec3 q1 = dFdy( eye_pos.xyz );
	vec2 st0 = dFdx( uv.st );
	vec2 st1 = dFdy( uv.st );
	vec3 N = surf_norm;
	vec3 q1perp = cross( q1, N );
	vec3 q0perp = cross( N, q0 );
	vec3 T = q1perp * st0.x + q0perp * st1.x;
	vec3 B = q1perp * st0.y + q0perp * st1.y;
	float det = max( dot( T, T ), dot( B, B ) );
	float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
	return mat3( T * scale, B * scale, N );
}`;
