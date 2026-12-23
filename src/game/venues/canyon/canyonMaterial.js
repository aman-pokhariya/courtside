// One material for the whole canyon: red sand on flat ground, layered red
// sandstone on steep faces (triplanar-mapped photo rock texture tinted by
// height bands, like real sedimentary strata). Works on the terrain, the
// buttes and instanced boulders.
import * as THREE from 'three';

export function createCanyonMaterial({ ground, rock, rockScale = 1 / 9, sandOnTop = true }) {
  const material = new THREE.MeshStandardMaterial({
    ...ground,
    color: new THREE.Color(1.12, 0.98, 0.9),
    roughness: 1,
  });
  const uniforms = {
    uRock: { value: rock.map },
    uRockNormal: { value: rock.normalMap },
    uRockScale: { value: rockScale },
    uSandOnTop: { value: sandOnTop ? 1 : 0 },
  };
  material.userData.uniforms = uniforms;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCanyonPos;\nvarying vec3 vCanyonNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec4 cwp = vec4( transformed, 1.0 );
    vec3 cwn = objectNormal;
    #ifdef USE_INSTANCING
      cwp = instanceMatrix * cwp;
      cwn = mat3( instanceMatrix ) * cwn;
    #endif
    cwp = modelMatrix * cwp;
    vCanyonPos = cwp.xyz;
    vCanyonNormal = normalize( mat3( modelMatrix ) * cwn );
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uRock;
uniform sampler2D uRockNormal;
uniform float uRockScale;
uniform float uSandOnTop;
varying vec3 vCanyonPos;
varying vec3 vCanyonNormal;
float cHash( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 45758.5453 ); }
float cNoise( vec2 p ) {
  vec2 i = floor( p ); vec2 f = fract( p ); vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( cHash( i ), cHash( i + vec2( 1, 0 ) ), u.x ), mix( cHash( i + vec2( 0, 1 ) ), cHash( i + vec2( 1, 1 ) ), u.x ), u.y );
}
vec3 strataColor( float y, vec2 xz ) {
  float warp = cNoise( xz * 0.004 ) * 9.0 + cNoise( xz * 0.03 ) * 1.5;
  float b = ( y + warp ) * 0.16;
  float s = fract( b * 0.25 );
  vec3 deep = vec3( 0.40, 0.12, 0.055 );
  vec3 rust = vec3( 0.62, 0.25, 0.11 );
  vec3 pale = vec3( 0.78, 0.55, 0.36 );
  vec3 maroon = vec3( 0.30, 0.10, 0.06 );
  vec3 c = mix( deep, rust, smoothstep( 0.12, 0.2, s ) );
  c = mix( c, pale, smoothstep( 0.46, 0.5, s ) * ( 1.0 - smoothstep( 0.58, 0.62, s ) ) * 0.75 );
  c = mix( c, maroon, smoothstep( 0.8, 0.86, s ) * 0.8 );
  c *= 0.85 + 0.3 * cNoise( vec2( b * 3.0, xz.x * 0.01 ) );
  return c;
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 cn = normalize( vCanyonNormal );
  float slope = 1.0 - clamp( cn.y, 0.0, 1.0 );
  float breakup = cNoise( vCanyonPos.xz * 0.15 ) - 0.5;
  float rockMask = smoothstep( 0.2, 0.42, slope + breakup * 0.12 );
  rockMask = max( rockMask, 1.0 - uSandOnTop );
  vec3 bw = pow( abs( cn ), vec3( 4.0 ) );
  bw /= ( bw.x + bw.y + bw.z );
  vec3 rp = vCanyonPos * uRockScale;
  vec3 rx = texture2D( uRock, rp.zy ).rgb;
  vec3 ry = texture2D( uRock, rp.xz ).rgb;
  vec3 rz = texture2D( uRock, rp.xy ).rgb;
  vec3 rockTex = rx * bw.x + ry * bw.y + rz * bw.z;
  float rockLum = dot( rockTex, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 rockCol = strataColor( vCanyonPos.y, vCanyonPos.xz ) * ( 0.35 + rockLum * 1.9 );
  // sand dusting on ledges
  rockCol = mix( rockCol, diffuseColor.rgb, smoothstep( 0.55, 0.85, cn.y ) * 0.6 );
  diffuseColor.rgb = mix( diffuseColor.rgb, rockCol, rockMask );`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    vec3 nx = texture2D( uRockNormal, rp.zy ).xyz * 2.0 - 1.0;
    vec3 ny = texture2D( uRockNormal, rp.xz ).xyz * 2.0 - 1.0;
    vec3 nz = texture2D( uRockNormal, rp.xy ).xyz * 2.0 - 1.0;
    // whiteout-style blend into a world-space normal
    vec3 wx = vec3( 0.0, nx.y, nx.x ) * 0.9;
    vec3 wy = vec3( ny.x, 0.0, ny.y ) * 0.9;
    vec3 wz = vec3( nz.x, nz.y, 0.0 ) * 0.9;
    vec3 rockWorldN = normalize( cn + wx * bw.x + wy * bw.y + wz * bw.z );
    vec3 rockViewN = normalize( ( viewMatrix * vec4( rockWorldN, 0.0 ) ).xyz );
    normal = normalize( mix( normal, rockViewN, rockMask ) );
  }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix( roughnessFactor, 0.88, rockMask );`);
  };
  material.customProgramCacheKey = () => `canyon-terrain-${sandOnTop ? 1 : 0}`;
  return material;
}
