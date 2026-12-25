// A material that treats light the way skin does. It starts from three.js's
// MeshPhysicalMaterial and changes five things in its shader:
//   1. Light under the skin: red light travels further than green and blue
//      before it comes out again, so shadows on skin have a soft red edge and
//      small bumps look softer in red. (The "wrap" and the blended normals.)
//   2. Two highlights: a wide dull one (skin) plus a tight one (its oil film).
//   3. Pores: a tiny bump tile, strongest on the nose, cheeks and forehead.
//   4. Relief from the skin photo: lip creases, wrinkles and stubble catch
//      the light, because darker spots are treated as lying a little deeper.
//   5. Occlusion: nostrils, ears, eye corners and the lip line stay dark.
// The per-point numbers come from scripts/humans (attribute "surface":
// x open air, y oiliness, z pore size, w how much light shines through).
import * as THREE from 'three';

const PARS = /* glsl */ `
varying vec4 vSurface;
vec4 skinSurface; // the same, but never outside of 0..1 (see below)
uniform vec3 uScatter;
uniform float uRelief;
vec3 skinSoftNormal;
float skinShadow = 1.0;

void RE_Direct_Skin( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float fine = dot( geometryNormal, directLight.direction );
	float soft = dot( skinSoftNormal, directLight.direction );
	// red sees the smooth shape of the face, blue sees every pore
	vec3 facing = mix( vec3( fine ), vec3( soft ), vec3( 0.8, 0.42, 0.2 ) );
	vec3 wrap = uScatter * skinSurface.w;
	vec3 lit = saturate( ( facing + wrap ) / ( ( 1.0 + wrap ) * ( 1.0 + wrap ) ) );
	// The shadow map cuts off hard where the face turns away from the light:
	// fade it out there and let the wrap do that edge; elsewhere tint the
	// soft border of the shadow red.
	float shadow = mix( 1.0, skinShadow, smoothstep( - 0.05, 0.3, soft ) );
	vec3 shade = pow( vec3( shadow ), vec3( 0.72, 1.0, 1.12 ) );
	float open = smoothstep( 0.02, 0.42, skinSurface.x );

	PhysicalMaterial oil = material;
	oil.roughness = max( 0.16, material.roughness * 0.52 );
	vec3 shine = mix( BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material ), BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, oil ), 0.16 );
	// fine down and flakes keep skin from acting like a mirror at its outline
	shine *= mix( 0.4, 0.8, smoothstep( 0.0, 0.5, dot( geometryNormal, geometryViewDir ) ) );
	reflectedLight.directSpecular += saturate( fine ) * skinShadow * open * directLight.color * shine;

	vec3 halfDir = normalize( directLight.direction + geometryViewDir );
	vec3 F = F_Schlick( material.specularColor, material.specularF90, saturate( dot( geometryViewDir, halfDir ) ) );
	reflectedLight.directDiffuse += lit * shade * open * directLight.color * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );
	skinShadow = 1.0;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin
`;

// relief: how deep (mm) a completely dark spot would lie; 0 switches it off
export function createSkinMaterial({ map, pores, poreTiles = [12, 24], relief = 0, ...options }) {
  const bumps = pores.clone();
  bumps.wrapS = THREE.RepeatWrapping;
  bumps.wrapT = THREE.RepeatWrapping;
  bumps.repeat.set(...poreTiles);
  const material = new THREE.MeshPhysicalMaterial({
    map,
    normalMap: bumps,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 1,
    metalness: 0,
    ior: 1.42,
    ...options,
  });
  const scatter = { value: new THREE.Vector3(0.46, 0.15, 0.07) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uScatter = scatter;
    shader.uniforms.uRelief = { value: relief / 1000 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surface;\nvarying vec4 vSurface;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = surface;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${PARS}`)
      // Behind glass, three.js draws with several samples per pixel. At the edge of a
      // triangle the numbers of its corners are then continued past the edge, so a 0
      // can turn into -0.1. A power of that is not a number, and one such pixel
      // became a big black box in the glow (PostFx) and in the shiny floor.
      .replace('#include <roughnessmap_fragment>', 'skinSurface = saturate( vSurface );\n\tfloat roughnessFactor = roughness * skinSurface.y;')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
	skinSoftNormal = normal;
	vec3 stepX = dFdx( - vViewPosition );
	vec3 stepY = dFdy( - vViewPosition );
	vec2 uvX = dFdx( vMapUv );
	vec2 uvY = dFdy( vMapUv );
	// only close up: from further away these details are smaller than a pixel
	float deep = uRelief * ( 1.0 - smoothstep( 0.0006, 0.0018, max( length( stepX ), length( stepY ) ) ) );
	if ( deep > 0.0 ) {
		const vec3 GREY = vec3( 0.35, 0.5, 0.15 );
		float here = dot( textureGrad( map, vMapUv, uvX, uvY ).rgb, GREY ) + 0.004;
		vec2 rise = vec2( dot( textureGrad( map, vMapUv + uvX, uvX, uvY ).rgb, GREY ), dot( textureGrad( map, vMapUv + uvY, uvX, uvY ).rgb, GREY ) ) + 0.004;
		rise = clamp( rise / here - 1.0, - 0.3, 0.3 ) * deep;
		vec3 acrossX = cross( stepY, normal );
		vec3 acrossY = cross( normal, stepX );
		float det = dot( stepX, acrossX );
		normal = normalize( abs( det ) * normal - sign( det ) * ( rise.x * acrossX + rise.y * acrossY ) );
	}
	vec3 bump = texture2D( normalMap, vNormalMapUv ).xyz;
	vec3 mapN = bump * 2.0 - 1.0;
	mapN.xy *= normalScale * skinSurface.z;
	mapN.z = 1.0;
	normal = normalize( tbn * mapN );
	roughnessFactor += ( 0.92 - bump.z ) * 0.22 * skinSurface.z;
	diffuseColor.rgb *= mix( 1.0, 0.72 + 0.32 * bump.z, skinSurface.z * 0.8 );`)
      // keep the shadow separate from the light's colour (see RE_Direct_Skin)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? get\w*Shadow)/g, 'skinShadow = $1'))
      .replace('#include <aomap_fragment>', /* glsl */ `
	float openAir = skinSurface.x;
	// light that does reach a crease has bounced off skin: it is redder
	reflectedLight.indirectDiffuse *= pow( vec3( openAir ), vec3( 0.75, 1.05, 1.15 ) );
	reflectedLight.indirectSpecular *= computeSpecularOcclusion( saturate( dot( geometryNormal, geometryViewDir ) ), openAir, material.roughness ) * openAir;`);
  };
  material.customProgramCacheKey = () => 'legend-skin';
  material.addEventListener('dispose', () => bumps.dispose());
  return material;
}
