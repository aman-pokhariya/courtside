// The easter egg (Part 14). Type the Konami code (↑ ↑ ↓ ↓ ← → ← → B A),
// run "moon" in the terminal, or search "moon" in the palette, and a moon
// flies across the screen: a nod to your first HTML and CSS project.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ui, useUi } from '../../lib/uiStore.js';
import { sound } from '../fx/sound.js';

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

// Listens for the Konami code anywhere on the page.
export function useKonamiCode(onUnlock) {
  useEffect(() => {
    let position = 0;
    const onKey = (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      position = key === KONAMI[position] ? position + 1 : key === KONAMI[0] ? 1 : 0;
      if (position === KONAMI.length) {
        position = 0;
        onUnlock();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onUnlock]);
}

const STARS = Array.from({ length: 14 }, (_, index) => index);

export default function FlyingMoon() {
  const launches = useUi((state) => state.moonLaunches);
  const [flight, setFlight] = useState(null);

  useKonamiCode(ui.launchMoon);

  useEffect(() => {
    if (launches === 0) return undefined;
    // Each flight starts low on one side and arcs up and across the screen.
    const fromLeft = launches % 2 === 1;
    setFlight({ id: launches, fromLeft });
    sound.whoosh();
    if (launches === 1) toast('You found the secret moon. 🌙', { icon: '✨' });
    const timer = setTimeout(() => setFlight(null), 3200);
    return () => clearTimeout(timer);
  }, [launches]);

  if (!flight) return null;

  const width = window.innerWidth;
  const height = window.innerHeight;
  const sideways = {
    '--fly-x': `${(flight.fromLeft ? 1 : -1) * (width + 260)}px`,
    left: flight.fromLeft ? -180 : width + 20,
    top: height * 0.75,
    animation: 'fly-x 3s linear forwards',
  };
  const upwards = { '--fly-y': `${-height * 0.7}px`, animation: 'fly-y 3s cubic-bezier(0.2, 0.7, 0.3, 1) forwards' };

  return (
    <div key={flight.id} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[10001] overflow-hidden">
      <div className="absolute size-40" style={sideways}>
        <div className="absolute inset-0" style={upwards}>
          {/* a little trail of stars behind the moon */}
          {STARS.map((index) => (
            <span
              key={index}
              className="absolute size-1.5 rounded-full bg-accent-soft"
              style={{
                left: `${(flight.fromLeft ? -1 : 1) * (18 + index * 13)}px`,
                top: `${80 + Math.sin(index) * 14 + index * 6}px`,
                opacity: 1 - index / STARS.length,
                boxShadow: '0 0 10px currentColor',
                animation: `twinkle ${0.6 + (index % 3) * 0.3}s ease-in-out infinite`,
              }}
            />
          ))}
          <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_35%,#fffdf5,#e9e4d4_45%,#b9b29c)] shadow-[0_0_60px_20px_rgb(255_240_200/0.35)]">
            <span className="absolute top-[22%] left-[28%] size-7 rounded-full bg-[#cfc8b2]/70" />
            <span className="absolute top-[52%] left-[55%] size-10 rounded-full bg-[#cfc8b2]/60" />
            <span className="absolute top-[65%] left-[25%] size-5 rounded-full bg-[#cfc8b2]/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
