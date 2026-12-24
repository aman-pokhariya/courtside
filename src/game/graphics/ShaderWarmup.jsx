// Gets the graphics card ready before anything is drawn.
//
// Every material needs a small program for the graphics card, and making one
// takes 30 to 100 ms. Without this file they are made one after the other
// during the first picture, and the page freezes meanwhile (12 s in the canyon,
// once). Put <ShaderWarmup /> after the things it should cover:
//   1. it stops drawing and starts all the programs at once, the browser makes
//      them side by side (KHR_parallel_shader_compile)
//   2. when they are done it draws again, and waits until the card has shown
//      the first picture
//   3. it calls onDone, and a moment later prepares what is still hidden
//      (sparks, confetti, the next ring on the floor)
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';

const GIVE_UP_MS = 30000;  // then draw anyway
const FIRST_PICTURE_MS = 6000;
const LATER_MS = 1500;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// gl.compile() goes through everything below an object, also hidden things.
// This stands for a part of the scene: only the objects in the list.
const only = (objects) => ({ traverse: (visit) => objects.forEach(visit), traverseVisible() {} });

// The shadow map draws every object with a plain "depth" material of its own.
// This lets three go through all of that without drawing, and notes down which
// materials it takes. (It also sends the shapes to the graphics card.)
// newcomer: something hidden that is going to be shown.
function shadowCopies(gl, scene, camera, newcomer) {
  const lights = [];
  scene.traverseVisible((object) => { if (object.isLight && object.castShadow) lights.push(object); });
  const copies = new Map();
  const last = new Map();
  const { renderBufferDirect } = gl;
  if (newcomer) newcomer.visible = true;
  gl.renderBufferDirect = (shadowCamera, none, geometry, material, object) => {
    // One material draws everything. It only looks for another program when the
    // kind of object changes, so that's the moment that counts.
    const kind = [object.isSkinnedMesh, object.isInstancedMesh, Boolean(object.instanceColor), Boolean(geometry.morphAttributes.position)].join();
    if (last.get(material) === kind) return;
    last.set(material, kind);
    const { side, alphaTest, map, alphaMap } = material;
    const own = material === object.customDepthMaterial; // leaves in the wind
    const key = [kind, side, alphaTest, Boolean(map), Boolean(alphaMap), own && material.uuid].join();
    if (!copies.has(key)) copies.set(key, Object.create(object, { material: { value: own ? material : new THREE.MeshDepthMaterial({ side, alphaTest, map, alphaMap }) } }));
  };
  try {
    scene.updateMatrixWorld();
    gl.shadowMap.render(lights, scene, camera);
  } finally {
    gl.renderBufferDirect = renderBufferDirect;
    if (newcomer) newcomer.visible = false;
  }
  return [...copies.values()];
}

// The materials of the post effects (bloom, soft shadows, smooth edges).
function effectMaterials(composer) {
  const [inside, onScreen] = [[], []];
  for (const pass of composer?.passes ?? []) {
    const parts = [pass, ...(pass.effects ?? []).flatMap(({ luminancePass, mipmapBlurPass, edgeDetectionPass, weightsPass }) => [luminancePass, mipmapBlurPass, edgeDetectionPass, weightsPass])];
    for (const part of parts) {
      const list = part?.renderToScreen ? onScreen : inside;
      for (const value of [part?.fullscreenMaterial, ...Object.values(part ?? {}).map((x) => (x?.isMaterial ? x : x?.material))]) if (value?.isShaderMaterial && !list.includes(value)) list.push(value);
    }
  }
  return { inside, onScreen };
}

function visibleObjects(scene) {
  const list = [];
  scene.traverseVisible((object) => { if (object.material && (object.isMesh || object.isPoints || object.isLine || object.isSprite)) list.push(object); });
  return list;
}

const TRIANGLE = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));

// Starts making the programs. Returns the materials that are waiting for one.
//
// A material needs a different program when it is drawn into an off-screen
// picture: the post effects do that with the whole scene, and see-through
// glass (transmission) with everything behind it.
function startPrograms(gl, scene, camera, composer, objects, newcomer) {
  const waiting = new Set();
  const compile = (part, target = scene) => gl.compile(part, camera, target).forEach((material) => waiting.add(material));
  const before = gl.getRenderTarget();
  const offscreen = new THREE.WebGLRenderTarget(1, 1);
  const glass = objects.some((object) => [object.material].flat().some((material) => material.transmission > 0));
  const copies = gl.shadowMap.enabled ? shadowCopies(gl, scene, camera, newcomer) : [];
  const effects = effectMaterials(composer);
  const quads = (materials) => new THREE.Scene().add(...materials.map((material) => new THREE.Mesh(TRIANGLE, material)));
  try {
    gl.setRenderTarget(null);
    if (!composer) compile(only(objects));
    if (effects.onScreen.length) compile(quads(effects.onScreen), null);
    gl.setRenderTarget(offscreen);
    if (composer || glass) compile(only(objects));
    if (copies.length) {
      const { fog } = scene;
      scene.fog = null; // shadows are drawn without it
      compile(only(copies));
      scene.fog = fog;
    }
    if (effects.inside.length) compile(quads(effects.inside), null);
  } finally {
    gl.setRenderTarget(before);
    offscreen.dispose();
  }
  return { waiting, copies };
}

// This is what three's compileAsync does, plus a way to stop: compileAsync
// keeps checking until every program is done, even after the game has closed
// and the programs were deleted (it logged WebGL errors every 10 ms, for good).
async function programsDone(gl, waiting, isCancelled) {
  const programOf = (material) => gl.properties.get(material).currentProgram;
  // First look a moment later: asking about a program straight after creating
  // it made Chrome log "Program object expected" warnings.
  await pause(10);
  const ready = new Set();
  while (waiting.size && !isCancelled()) {
    for (const material of waiting) {
      const program = programOf(material); // none: the material was disposed
      if (program && !program.isReady()) continue;
      waiting.delete(material);
      if (program) ready.add(program);
    }
    if (waiting.size) await pause(10);
  }
  // Asking for the list of inputs now is quick. During the first picture the
  // page would have to wait for the card each time.
  for (const program of ready) {
    if (isCancelled()) return;
    program.getUniforms();
    program.getAttributes();
  }
}

// objects: whose materials, newcomer: the hidden group they belong to
export async function prepareShaders(gl, scene, camera, composer, isCancelled, { objects = visibleObjects(scene), newcomer = null } = {}) {
  const { waiting, copies } = startPrograms(gl, scene, camera, composer, objects, newcomer);
  await programsDone(gl, waiting, isCancelled);
  // three keeps a program as long as one material uses it, so the depth
  // materials stay until the real ones have taken over.
  return () => copies.forEach(({ material, customDepthMaterial }) => { if (material !== customDepthMaterial) material.dispose(); });
}

// Resolves when the graphics card has finished everything it was asked so far.
async function cardDone(gl, isCancelled) {
  const context = gl.getContext();
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  await nextFrame();
  await nextFrame();
  const sync = context.fenceSync?.(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return;
  context.flush();
  const end = performance.now() + FIRST_PICTURE_MS;
  while (!isCancelled() && performance.now() < end && context.getSyncParameter(sync, context.SYNC_STATUS) !== context.SIGNALED) await pause(16);
  context.deleteSync(sync);
}

// Pauses are counted per canvas, so one warm-up finishing does not restart
// drawing while another is still busy.
const pauses = new WeakMap();

function pauseDrawing(get) {
  const state = get();
  const entry = pauses.get(state.gl) ?? { count: 0, previous: 'always' };
  if (entry.count === 0) entry.previous = state.frameloop === 'never' ? 'always' : state.frameloop;
  entry.count += 1;
  pauses.set(state.gl, entry);
  state.setFrameloop('never');
  // Frames already queued would still be drawn (and each would make every
  // new program on the spot), so drop them too.
  state.internal.frames = 0;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.count -= 1;
    if (entry.count === 0 && get().frameloop === 'never') get().setFrameloop(entry.previous);
  };
}

// composerRef: the post effects, if there are any.
export default function ShaderWarmup({ onDone, composerRef }) {
  const get = useThree((state) => state.get);
  const draw = useRef(null);

  // Pause during the commit, before the browser can draw a frame.
  useLayoutEffect(() => {
    const release = pauseDrawing(get);
    draw.current = release;
    return release;
  }, [get]);

  // Start after the other components' effects have run: they set the sky,
  // the light from it and the fog, which change the programs.
  useEffect(() => {
    let stopped = false;
    const cancelled = () => stopped;
    const { gl, scene, camera } = get();
    const run = async () => {
      await Promise.resolve();
      let forget = null;
      try {
        forget = await Promise.race([prepareShaders(gl, scene, camera, composerRef?.current, cancelled), pause(GIVE_UP_MS)]);
      } catch (error) {
        console.warn('[shaders] warm-up failed, making them while drawing instead:', error);
      }
      if (stopped) return;
      draw.current?.();
      await cardDone(gl, cancelled);
      if (stopped) return;
      onDone?.();
      forget?.();
      await pause(LATER_MS);
      if (stopped) return;
      const hidden = [];
      scene.traverse((object) => { if (object.material) hidden.push(object); });
      (await prepareShaders(gl, scene, camera, composerRef?.current, cancelled, { objects: hidden }))();
    };
    run().catch((error) => console.warn('[shaders]', error));
    return () => { stopped = true; };
  }, [get, onDone, composerRef]);

  return null;
}
