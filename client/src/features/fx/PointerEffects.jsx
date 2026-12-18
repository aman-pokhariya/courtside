// Effects that react to the mouse (Part 22), handled by ONE set of listeners
// for the whole page instead of one per element:
//
//   data-magnetic   the element leans toward the pointer
//   data-tilt       the card tilts in 3D toward the pointer, with a glare
//   data-spotlight  a glow follows the pointer along the card's border
//
// Each pointer move only records where the pointer is. The real work happens
// at most once per screen refresh, in requestAnimationFrame.
import { useEffect } from 'react';
import { hasFinePointer, useFx } from './fxStore.js';
import { sound } from './sound.js';

function setVars(element, vars) {
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
}

export default function PointerEffects() {
  const { crazy } = useFx();

  // Click sounds work with any pointer, when sound is on.
  useEffect(() => {
    const onClick = (event) => {
      if (event.target instanceof Element && event.target.closest('a, button, [role="option"]')) sound.click();
    };
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, []);

  useEffect(() => {
    if (!crazy || !hasFinePointer()) return undefined;
    let frame = 0;
    let latest = null;
    let magnet = null;
    let tilted = null;
    let lit = null;

    const releaseMagnet = () => {
      if (magnet) magnet.style.transform = '';
      magnet = null;
    };
    const releaseTilt = () => {
      if (tilted) setVars(tilted, { '--rx': '0deg', '--ry': '0deg' });
      tilted = null;
    };

    const update = () => {
      frame = 0;
      const { clientX: x, clientY: y, target } = latest;
      const element = target instanceof Element ? target : null;
      const nextMagnet = element?.closest('[data-magnetic]') ?? null;
      const nextTilt = element?.closest('[data-tilt]') ?? null;
      const nextLit = element?.closest('[data-spotlight]') ?? null;

      // Measure everything first, then write: a measurement after a write would
      // make the browser lay the page out again (see lib/scrollFrame.js).
      const magnetBox = nextMagnet?.getBoundingClientRect();
      const tiltBox = nextTilt?.getBoundingClientRect();
      const litBox = nextLit?.getBoundingClientRect();

      if (nextMagnet !== magnet) releaseMagnet();
      if (nextMagnet) {
        magnet = nextMagnet;
        const strength = Number(magnet.dataset.magnetic) || 0.35;
        const dx = (x - (magnetBox.left + magnetBox.width / 2)) * strength;
        const dy = (y - (magnetBox.top + magnetBox.height / 2)) * strength;
        magnet.style.transform = `translate(${dx}px, ${dy}px)`;
      }

      if (nextTilt !== tilted) releaseTilt();
      if (nextTilt) {
        tilted = nextTilt;
        const px = (x - tiltBox.left) / tiltBox.width; // 0 at the left edge, 1 at the right
        const py = (y - tiltBox.top) / tiltBox.height;
        setVars(tilted, {
          '--rx': `${((0.5 - py) * 8).toFixed(2)}deg`,
          '--ry': `${((px - 0.5) * 10).toFixed(2)}deg`,
          '--gx': `${(px * 100).toFixed(1)}%`,
          '--gy': `${(py * 100).toFixed(1)}%`,
        });
      }

      lit = nextLit;
      if (lit) setVars(lit, { '--sx': `${x - litBox.left}px`, '--sy': `${y - litBox.top}px` });
    };

    const onMove = (event) => {
      latest = event;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onLeave = () => {
      releaseMagnet();
      releaseTilt();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      cancelAnimationFrame(frame);
      onLeave();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, [crazy]);

  return null;
}
