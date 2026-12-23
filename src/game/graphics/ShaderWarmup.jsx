// Compiles every shader the scene needs in one go, before anything is drawn.
//
// Put <ShaderWarmup /> after the things it should cover: it pauses drawing as
// soon as it mounts, asks three.js to create all of the scene's shader
// programs at once (the browser compiles them side by side when it has
// KHR_parallel_shader_compile), waits until they are all done, then starts
// drawing again and calls onDone.
//
// Without it, the first frame compiles each shader one after the other, and
// the page freezes meanwhile: on a laptop GPU the canyon took 12 s of that
// (about 80 shader programs) before the game could start.
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';

// Give up waiting after this long and draw anyway.
const WARMUP_WAIT_MS = 30000;

// Every material needs one shader program per way it gets drawn:
//  - into an off-screen image: post-processing (Medium and up) draws the
//    whole scene that way, and so does the glass backboard's see-through
//    (transmission) pass every frame, at every level;
//  - straight to the screen, when post-processing is off (Low).
// This is three.js compileAsync, plus a way to stop: compileAsync keeps
// checking until every program is done, even after the game screen has
// closed and the programs were deleted (it then logged WebGL errors every
// 10 ms, for good).
export function compileSceneShaders(gl, scene, camera, postfx, isCancelled = () => false) {
  if (typeof gl.compile !== 'function') return Promise.resolve();
  const materials = new Set();
  const add = (set) => set?.forEach?.((material) => materials.add(material));
  if (!postfx) add(gl.compile(scene, camera));
  const target = new THREE.WebGLRenderTarget(1, 1);
  const previous = gl.getRenderTarget();
  try {
    gl.setRenderTarget(target); // compile() reads the current target when it builds programs
    add(gl.compile(scene, camera));
  } finally {
    gl.setRenderTarget(previous);
    target.dispose();
  }
  return new Promise((resolve) => {
    const check = () => {
      if (isCancelled()) {
        resolve();
        return;
      }
      for (const material of materials) {
        // A disposed material has no program any more: nothing to wait for.
        const program = gl.properties.get(material).currentProgram;
        if (!program || program.isReady()) materials.delete(material);
      }
      if (materials.size === 0) resolve();
      else setTimeout(check, 10);
    };
    // First look a moment later: asking about a program straight after
    // creating it made Chrome log "Program object expected" warnings.
    setTimeout(check, 10);
  });
}

// Pauses are counted per canvas, so one warm-up finishing does not restart
// drawing while another is still compiling.
const pauses = new WeakMap();

function pauseDrawing(get) {
  const state = get();
  const entry = pauses.get(state.gl) ?? { count: 0, previous: 'always' };
  if (entry.count === 0) entry.previous = state.frameloop === 'never' ? 'always' : state.frameloop;
  entry.count += 1;
  pauses.set(state.gl, entry);
  state.setFrameloop('never');
  // Frames already queued would still be drawn (and each would compile every
  // new shader on the spot), so drop them too.
  state.internal.frames = 0;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.count -= 1;
    if (entry.count === 0 && get().frameloop === 'never') get().setFrameloop(entry.previous);
  };
}

export default function ShaderWarmup({ onDone, postfx = false }) {
  const get = useThree((state) => state.get);
  const releaseRef = useRef(null);

  // Pause during the commit, before the browser can draw a frame.
  useLayoutEffect(() => {
    const release = pauseDrawing(get);
    releaseRef.current = release;
    return release;
  }, [get]);

  // Compile after the other components' effects have run: they set the sky,
  // environment map and fog, which change the shaders.
  useEffect(() => {
    let done = false;
    let timer = null;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      releaseRef.current?.();
      onDone?.();
    };
    timer = setTimeout(finish, WARMUP_WAIT_MS);
    const { gl, scene, camera } = get();
    Promise.resolve()
      .then(() => compileSceneShaders(gl, scene, camera, postfx, () => done))
      .catch((error) => console.warn('[shaders] warm-up failed, compiling while drawing instead:', error))
      .then(finish);
    return () => {
      done = true;
      clearTimeout(timer);
    };
  }, [get, onDone, postfx]);

  return null;
}
