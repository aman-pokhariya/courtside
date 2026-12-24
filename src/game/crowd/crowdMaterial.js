// How a person in the crowd is drawn. The graphics card does it all: it looks
// up where every point of the body is at this moment of the move, turns the
// upper body towards the ball, and puts the clothes, skin and hair together
// from the two pictures and the person's own colours.
import * as THREE from 'three';

// The same clock, ball and lights for every stand.
export const shared = {
  uTime: { value: 0 },
  uFocus: { value: new THREE.Vector3() },
  uWatched: { value: new THREE.Vector3(0, -99, 0) },
  uFlash: { value: new THREE.Color(0, 0, 0) },
};

const vertexShader = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform highp usampler2D uMoves;
uniform ivec2 uSize;         // points per body, pictures per kind of person
uniform float uRange;
uniform float uTime;
uniform vec3 uFocus;        // the ball
uniform vec3 uWatched;      // the player the camera follows
uniform vec3 uFlash;
uniform vec3 uFromAbove;
uniform vec3 uFromFront;
uniform vec3 uAround;
uniform vec3 uTones[KINDS];

attribute vec4 look;         // place in the picture (x, y), front or back, open air
attribute vec4 aPlace;       // x, y, z, turn
attribute vec4 aWho;         // kind, outfit, size, light
attribute vec4 aNow;         // first picture, how many (negative: stop at the end), start, per second
attribute vec4 aThen;
attribute vec4 aShirt;
attribute vec4 aTrousers;
attribute vec4 aExtra;
attribute vec4 aHair;
attribute vec4 aTop;         // the hair on top or the hat; the last number is 0 for a hat

varying vec4 vLook;          // place in the picture, front or back, part of the body
varying vec4 vLight;         // light, and how solid (nobody may hide the player)
varying vec4 vWho;           // kind, outfit, skin tint, hair (0 = a hat)
varying vec3 vSkin;
varying vec3 vShirt;
varying vec3 vTrousers;
varying vec3 vExtra;
varying vec3 vHair;

vec3 metres(uvec2 texel) {
  return vec3(unpackSnorm2x16(texel.x), unpackSnorm2x16(texel.y).x) * uRange;
}
vec3 direction(uvec2 texel) {
  vec2 a = vec2(float((texel.y >> 16) & 255u), float(texel.y >> 24)) / 255.0 * 2.0 - 1.0;
  float z = 1.0 - abs(a.x) - abs(a.y);
  float fold = max(0.0, -z);
  return vec3(a.x + (a.x < 0.0 ? fold : -fold), a.y + (a.y < 0.0 ? fold : -fold), z);
}
uvec2 texel(int picture, int point) {
  int i = (int(aWho.x) * uSize.y + picture) * uSize.x + point;
  return texelFetch(uMoves, ivec2(i & (WIDTH - 1), i / WIDTH), 0).xy;
}
// Where a point is during a move, which way it faces, and where the hips are.
void play(vec4 move, int point, out vec3 at, out vec3 facing, out vec3 hips) {
  float count = abs(move.y);
  float t = max(0.0, uTime - move.z) * move.w;
  bool again = move.y > 0.0;
  t = again ? mod(t, count) : min(t, count - 1.001);
  int a = int(t);
  int b = again ? int(mod(float(a) + 1.0, count)) : a + 1;
  float share = fract(t);
  int first = int(move.x);
  uvec2 one = texel(first + a, point);
  uvec2 two = texel(first + b, point);
  at = mix(metres(one), metres(two), share);
  facing = mix(normalize(direction(one)), normalize(direction(two)), share);
  hips = metres(texel(first + a, uSize.x - 1));
}

// 1 = solid. Whoever sits between the camera and the player becomes
// see-through, and so does everybody right in front of the camera.
float solid(vec3 chest) {
  vec3 way = uWatched - cameraPosition;
  float far = length(way);
  way /= far;
  vec3 from = chest - cameraPosition;
  float along = dot(from, way);
  vec3 aside = from - way * along;
  aside.y *= 0.55; // people are taller than wide
  float share = clamp(along / far, 0.0, 1.0);
  float between = step(0.0, along) * (1.0 - smoothstep(0.86, 0.96, share));
  float inTheWay = between * (1.0 - smoothstep(0.0, 0.35, length(aside) - 0.35 - 0.5 * share));
  return min(1.0 - inTheWay, clamp(length(from) - 2.2, 0.0, 1.0));
}

vec3 linear(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }

void main() {
  int point = int(position.x + 0.5);
  vec3 at; vec3 facing; vec3 hips;
  play(aNow, point, at, facing, hips);
  // The last move fades into this one.
  float since = (uTime - aNow.z) / 0.28;
  if (since < 1.0) {
    vec3 at0; vec3 facing0; vec3 hips0;
    play(aThen, point, at0, facing0, hips0);
    float share = smoothstep(0.0, 1.0, since);
    at = mix(at0, at, share);
    facing = mix(facing0, facing, share);
    hips = mix(hips0, hips, share);
  }

  // Everybody follows the ball a little.
  vec3 seat = (modelMatrix * vec4(aPlace.xyz, 1.0)).xyz;
  vec3 front = normalize(mat3(modelMatrix) * vec3(sin(aPlace.w), 0.0, cos(aPlace.w)));
  vec2 way = normalize(uFocus.xz - seat.xz);
  float aside = atan(way.x * front.z - way.y * front.x, dot(way, front.xz));
  float twist = clamp(aside * 0.75, -0.85, 0.85) * position.z;
  vec2 cs = vec2(cos(twist), sin(twist));
  vec3 arm = at - hips;
  at = hips + vec3(cs.x * arm.x + cs.y * arm.z, arm.y, cs.x * arm.z - cs.y * arm.x);
  facing = vec3(cs.x * facing.x + cs.y * facing.z, facing.y, cs.x * facing.z - cs.y * facing.x);

  at *= aWho.z;
  vec2 seatTurn = vec2(cos(aPlace.w), sin(aPlace.w));
  vec3 placed = aPlace.xyz + vec3(seatTurn.x * at.x + seatTurn.y * at.z, at.y, seatTurn.x * at.z - seatTurn.y * at.x);
  vec4 mvPosition = modelViewMatrix * vec4(placed, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  // Light: lamps under the roof, the bright court in front, and a little of
  // everything around. Dark where little air gets, and between the rows.
  vec3 n = normalize(facing);
  float open = look.w * look.w;
  float deep = mix(0.45, 1.0, smoothstep(-0.42, 0.3, at.y));
  vec3 light = uFromAbove * max(0.0, n.y * 0.86 + n.z * 0.32 + 0.22) + uFromFront * max(0.0, n.z * 0.9 - n.y * 0.1 + 0.25) + uAround * (0.7 + 0.3 * n.y);
  light += uFlash * max(0.0, n.z * 0.8 + n.y * 0.4 + 0.2);
  vLight.rgb = light * mix(open, 1.0, 0.25) * deep * aWho.w;
  vLight.a = solid(seat + vec3(0.0, 0.35, 0.0));

  float part = position.y;
  vLook = vec4(look.xyz, part);
  float tint = aShirt.a * 2.0;
  vWho = vec4(aWho.xy, tint, aTop.a);
  vSkin = uTones[int(aWho.x)] * tint;
  vShirt = linear(aShirt.rgb);
  vTrousers = linear(aTrousers.rgb);
  vExtra = linear(aExtra.rgb);
  vHair = linear(part > 2.5 ? aTop.rgb : aHair.rgb);
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uFaces;
uniform sampler2D uClothes;
varying vec4 vLook;
varying vec4 vLight;
varying vec4 vWho;
varying vec3 vSkin;
varying vec3 vShirt;
varying vec3 vTrousers;
varying vec3 vExtra;
varying vec3 vHair;

// One field of a picture that has several next to each other, the fronts in
// the upper half and the backs below.
vec4 field(sampler2D sheet, float number, float count) {
  vec2 size = vec2(1.0 / count, 0.5);
  vec2 at = (clamp(vLook.xy, 0.01, 0.99) + vec2(number, vLook.z < 0.5 ? 1.0 : 0.0)) * size;
  return textureGrad(sheet, at, dFdx(vLook.xy) * size, dFdy(vLook.xy) * size);
}

void main() {
  if (vLight.a < 0.999) {
    float d = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (d > vLight.a) discard;
  }
  vec3 colour = vSkin;
  if (vLook.w > 2.5) {
    // Hair: strands that catch the light in a few places.
    float strand = sin(vLook.x * 113.0) * 0.5 + sin(vLook.x * 47.0 + vLook.y * 9.0) * 0.5;
    colour = vHair * (0.92 + 0.22 * strand * vWho.w);
  } else if (vLook.w > 0.5 && vLook.w < 1.5) {
    vec4 face = field(uFaces, vWho.x, float(KINDS));
    colour = mix(vHair, face.rgb * vWho.z, face.a);
  } else if (vLook.w < 0.5) {
    vec3 cloth = max(vec3(0.0), field(uClothes, vWho.y, float(OUTFITS)).rgb - 0.03) * 1.031;
    float plain = min(cloth.r, min(cloth.g, cloth.b));
    vec3 own = cloth - plain;
    float covered = smoothstep(0.05, 0.3, max(cloth.r, max(cloth.g, cloth.b)));
    vec3 dressed = plain * plain * vec3(0.95) + vShirt * own.r + vTrousers * own.g + vExtra * own.b;
    colour = mix(vSkin, dressed, covered);
  }
  gl_FragColor = vec4(colour * vLight.rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// light: { above, front, around }, colours of the light in this stand
export function createCrowdMaterial({ meta, textures }, light) {
  const colour = (value) => new THREE.Color(...value);
  return new THREE.ShaderMaterial({
    name: 'crowd',
    vertexShader,
    fragmentShader,
    fog: true,
    defines: { KINDS: meta.kinds.length, OUTFITS: meta.outfits, WIDTH: textures.moves.image.width },
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      ...shared,
      uMoves: { value: textures.moves },
      uFaces: { value: textures.faces },
      uClothes: { value: textures.clothes },
      uSize: { value: new THREE.Vector2(meta.points, meta.frames) },
      uRange: { value: meta.reach },
      uFromAbove: { value: colour(light.above) },
      uFromFront: { value: colour(light.front) },
      uAround: { value: colour(light.around) },
      uTones: { value: meta.kinds.map(({ tone }) => new THREE.Color().setRGB(...tone.map((v) => v / 255), THREE.SRGBColorSpace)) },
    },
  });
}
