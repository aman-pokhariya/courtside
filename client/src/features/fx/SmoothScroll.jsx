// Smooth scrolling with Lenis (Part 21). The mouse wheel normally jumps the
// page in steps; Lenis eases it to the new position instead, which is the
// "buttery" scroll many award-winning sites have. Touch scrolling stays native.
import 'lenis/dist/lenis.css';
import { useEffect } from 'react';
import { setLenis } from '../../lib/scroll.js';
import { useFx } from './fxStore.js';

export default function SmoothScroll() {
  const { crazy, smooth } = useFx();
  const enabled = crazy && smooth;

  useEffect(() => {
    if (!enabled) return undefined;
    let instance = null;
    let cancelled = false;
    // Lenis loads only when it's switched on.
    import('lenis').then(({ default: Lenis }) => {
      if (cancelled) return;
      instance = new Lenis({
        autoRaf: true, // Lenis runs its own animation loop
        lerp: 0.1, // how quickly it catches up: lower is floatier
        anchors: true, // #section links glide too (scroll-margin-top keeps them below the navbar)
        allowNestedScroll: true, // the chat, terminal and other boxes keep their own scrolling
        stopInertiaOnNavigate: true,
      });
      setLenis(instance);
    });
    return () => {
      cancelled = true;
      instance?.destroy();
      setLenis(null);
    };
  }, [enabled]);

  return null;
}
