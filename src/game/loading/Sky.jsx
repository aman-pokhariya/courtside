// The sky of a venue: a real photo (Poly Haven, CC0) that is also its light.
// This is what makes a venue look photographic: reflections in the rim, the
// ball and the floor come from the real place in the photo.
//
//   <Sky picture="beach/sky" light={0.5} brightness={0.8} rotationY={1.2} />
//
// picture      public/venues/<picture>.webp and <picture>-glow.webp
// light        strength of the light from the photo
// brightness   brightness of the visible sky; 0 = the photo only gives light
// blur         0..1, softens the visible sky (hides small photos)
// rotationY    turns the photo, so its sun is where VenueSun is
// limit        brightest allowed spot of the visible sky, in times white
// lightLimit   the same for the light. The sun in a photo is thousands of times
//              brighter than the sky; as a light it would bleach skin, leaves
//              and paint. VenueSun already gives the sun's direct light.
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { useSkyPictures } from './pictures.js';

// Every photo is stored as two small pictures: the colours up to white, and the
// "glow", which says how many times brighter than white a spot was
// (scripts/pictures/read-hdr.mjs, same 14).
const SKY_COLOUR = /* glsl */ `
  uniform sampler2D photo;
  uniform sampler2D glow;
  uniform float limit;
  vec3 skyColour(vec2 uv) {
    float g = texture2D(glow, uv).r;
    vec3 colour = texture2D(photo, uv).rgb * exp2(14.0 * g * g);
    return colour * min(1.0, limit / max(dot(colour, vec3(0.2126, 0.7152, 0.0722)), 0.0001));
  }
`;

// Draws the photo, with its real brightness, into a small picture that three.js
// can turn into light.
const LIGHT_WIDTH = 1024;
function renderLight(gl, photo, glow, limit) {
  const target = new THREE.WebGLRenderTarget(LIGHT_WIDTH, LIGHT_WIDTH / 2, {
    type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter,
  });
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  // Big photos are twice as wide: average the four spots that share one pixel.
  const { width, height } = photo.image;
  const offset = width > LIGHT_WIDTH ? new THREE.Vector2(0.5 / width, 0.5 / height) : new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    name: 'sky-light',
    uniforms: { photo: { value: photo }, glow: { value: glow }, limit: { value: limit }, offset: { value: offset } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `${SKY_COLOUR}
      uniform vec2 offset;
      varying vec2 vUv;
      void main() {
        vec2 other = vec2(offset.x, -offset.y);
        gl_FragColor = vec4(0.25 * (skyColour(vUv - offset) + skyColour(vUv + offset) + skyColour(vUv - other) + skyColour(vUv + other)), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const quad = new FullScreenQuad(material);
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  quad.render(gl);
  gl.setRenderTarget(before);
  quad.dispose();
  material.dispose();
  return target;
}

const DOME = new THREE.SphereGeometry(1, 32, 16);

// Always around the camera and behind everything.
function createDomeMaterial(photo, glow, limit, brightness) {
  return new THREE.ShaderMaterial({
    name: 'sky-dome',
    uniforms: { photo: { value: photo }, glow: { value: glow }, limit: { value: limit }, brightness: { value: brightness } },
    vertexShader: /* glsl */ `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = (projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0)).xyww;
      }`,
    fragmentShader: /* glsl */ `${SKY_COLOUR}
      uniform float brightness;
      varying vec3 vDirection;
      void main() {
        vec3 d = normalize(vDirection);
        vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
        gl_FragColor = vec4(skyColour(uv) * brightness, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
  });
}

export default function Sky({ picture, light = 1, brightness = 1, blur = 0, rotationY = 0, limit = 6, lightLimit = 6 }) {
  const [photo, glow] = useSkyPictures(picture);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const showsDome = brightness > 0 && blur === 0;
  const dome = useMemo(() => (showsDome ? createDomeMaterial(photo, glow, limit, brightness) : null), [showsDome, photo, glow, limit, brightness]);
  useEffect(() => () => dome?.dispose(), [dome]);

  useLayoutEffect(() => {
    const target = renderLight(gl, photo, glow, lightLimit);
    scene.environment = target.texture;
    scene.environmentIntensity = light;
    scene.environmentRotation.set(0, rotationY, 0);
    if (brightness > 0 && blur > 0) {
      scene.background = target.texture;
      scene.backgroundIntensity = brightness;
      scene.backgroundBlurriness = blur;
      scene.backgroundRotation.set(0, rotationY, 0);
    }
    return () => {
      if (scene.background === target.texture) scene.background = null;
      scene.environment = null;
      target.dispose();
    };
  }, [gl, scene, photo, glow, light, lightLimit, brightness, blur, rotationY]);

  // Drawn last of all solid things, so the parts behind buildings cost nothing.
  return dome && <mesh geometry={DOME} material={dome} rotation={[0, rotationY, 0]} renderOrder={1000} frustumCulled={false} dispose={null} />;
}
