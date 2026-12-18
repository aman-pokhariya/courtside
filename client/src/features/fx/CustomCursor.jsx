// The custom cursor (Part 22): a small dot that follows the mouse exactly,
// and a ring that follows it with a delay. Over links and buttons the ring
// grows; over things with a data-cursor label (like project cards) it shows
// the word, for example "Open".
//
// mix-blend-mode: difference makes them invert whatever is underneath, so
// they're visible on light and dark parts of the page alike. A ring with a
// label turns into a solid sunset disc instead, so the word stays readable.
import { useEffect, useRef } from 'react';
import { hasFinePointer, useFx } from './fxStore.js';

const INTERACTIVE = 'a, button, [role="button"], [role="option"], label, select, summary, [data-cursor]';
const TEXT_INPUT = 'input, textarea, select, [contenteditable="true"]';

export default function CustomCursor() {
  const { crazy, cursor } = useFx();
  const enabled = crazy && cursor && hasFinePointer();
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const labelRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const root = document.documentElement;
    // CSS hides the normal cursor. (Not called data-cursor: that name is for the labels.)
    root.dataset.customCursor = 'on';
    const dot = dotRef.current;
    const ring = ringRef.current;
    const target = { x: -100, y: -100 };
    const position = { x: -100, y: -100 };
    let frame = 0;

    // Each frame the ring moves 18% of the remaining distance: fast when far, gentle when close.
    // This "lerp" (linear interpolation) is what gives it the smooth lag.
    const loop = () => {
      position.x += (target.x - position.x) * 0.18;
      position.y += (target.y - position.y) * 0.18;
      ring.style.transform = `translate3d(${position.x}px, ${position.y}px, 0)`;
      const settled = Math.abs(target.x - position.x) < 0.1 && Math.abs(target.y - position.y) < 0.1;
      frame = settled ? 0 : requestAnimationFrame(loop);
    };

    const onMove = (event) => {
      target.x = event.clientX;
      target.y = event.clientY;
      dot.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      ring.classList.remove('is-hidden');
      dot.classList.remove('is-hidden');
      if (!frame) frame = requestAnimationFrame(loop);
    };

    const onOver = (event) => {
      const element = event.target instanceof Element ? event.target : null;
      const typing = element?.closest(TEXT_INPUT);
      const onCanvas = element?.tagName === 'CANVAS';
      const hide = Boolean(typing || onCanvas);
      const interactive = !hide && element?.closest(INTERACTIVE);
      const label = interactive?.closest('[data-cursor]')?.dataset.cursor ?? '';
      ring.classList.toggle('is-hover', Boolean(interactive));
      ring.classList.toggle('has-label', Boolean(label));
      ring.classList.toggle('is-hidden', hide); // native text/grab cursor shows in inputs & 3D canvas
      dot.classList.toggle('is-hidden', hide);
      labelRef.current.textContent = label;
    };

    const onDown = () => ring.classList.add('is-pressed');
    const onUp = () => ring.classList.remove('is-pressed');
    const onLeave = () => {
      ring.classList.add('is-hidden');
      dot.classList.add('is-hidden');
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerover', onOver, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      delete root.dataset.customCursor;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerover', onOver);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div aria-hidden="true">
      <div ref={ringRef} className="cursor-ring is-hidden">
        <span ref={labelRef} />
      </div>
      <div ref={dotRef} className="cursor-dot is-hidden" />
    </div>
  );
}
