// Plays the ambient sunset (waves and chimes) while it's switched on (Part 25).
// After a page reload, browsers block sound until the visitor clicks or presses
// a key, so it waits for that first gesture.
import { useEffect } from 'react';
import { useFx } from './fxStore.js';
import { startAmbient, stopAmbient } from './sound.js';

export default function AmbientSound() {
  const { ambient, sound } = useFx();
  const on = ambient && sound;

  useEffect(() => {
    if (!on) {
      stopAmbient();
      return undefined;
    }
    const start = () => {
      startAmbient();
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
    // If the switch itself was just clicked, that click counts and this starts now.
    if (navigator.userActivation?.hasBeenActive) start();
    else {
      window.addEventListener('pointerdown', start);
      window.addEventListener('keydown', start);
    }
    // Be quiet while the tab is hidden.
    const onVisibility = () => (document.hidden ? stopAmbient() : startAmbient());
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
      document.removeEventListener('visibilitychange', onVisibility);
      stopAmbient();
    };
  }, [on]);

  return null;
}
