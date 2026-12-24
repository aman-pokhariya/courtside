// A legend who joins while the court is already on screen. They stay hidden
// until their shaders and pictures are on the graphics card, so the picture
// doesn't freeze when they appear.
import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { prepareShaders } from './ShaderWarmup.jsx';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const texturesOf = (objects) => new Set(objects.flatMap(({ material }) => [material].flat()).flatMap((material) => Object.values(material).filter((value) => value?.isTexture)));

// onHere: they can be seen now. onGone: they left the court.
export default function Newcomer({ children, composerRef, onHere, onGone }) {
  const group = useRef(null);
  const get = useThree((state) => state.get);

  useEffect(() => {
    let gone = false;
    const { gl, scene, camera } = get();
    const objects = [];
    group.current.traverse((object) => { if (object.material) objects.push(object); });
    let forget = null;
    const prepare = async () => {
      await Promise.resolve(); // the light and the fog of the venue are set first
      forget = await prepareShaders(gl, scene, camera, composerRef?.current, () => gone, { objects, newcomer: group.current });
      for (const texture of texturesOf(objects)) {
        if (gone) return;
        gl.initTexture(texture);
        await nextFrame();
      }
    };
    prepare().catch((error) => console.warn('[shaders]', error)).then(async () => {
      if (!gone) {
        group.current.visible = true;
        onHere();
        await nextFrame();
        await nextFrame();
      }
      forget?.(); // only after the first picture with them
    });
    return () => {
      gone = true;
      onGone();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [get]);

  return <group ref={group} visible={false}>{children}</group>;
}
