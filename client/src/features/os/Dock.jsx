// The dock along the bottom of AmanOS (Part 20). Icons grow as the pointer
// passes over them: each icon's size depends on how far it is from the pointer.
import { createElement, useRef, useState } from 'react';
import { APPS } from './windowManager.js';

const BASE = 48;
const REACH = 110; // how far, in pixels, the growing effect reaches
const GROWTH = 0.5; // the icon under the pointer grows by 50%

export default function Dock({ apps, windows, onOpen }) {
  const [pointerX, setPointerX] = useState(null);
  const itemRefs = useRef([]);

  const scaleFor = (index) => {
    const element = itemRefs.current[index];
    if (pointerX === null || !element) return 1;
    const box = element.getBoundingClientRect();
    const distance = Math.abs(pointerX - (box.left + box.width / 2));
    return 1 + Math.max(0, 1 - distance / REACH) * GROWTH;
  };

  return (
    <nav aria-label="Dock" className="absolute bottom-3 left-1/2 z-[9998] -translate-x-1/2">
      <ul
        className="flex items-end gap-2 rounded-2xl border border-white/15 bg-ink-950/55 px-3 pt-2 pb-2.5 shadow-2xl backdrop-blur-xl"
        onPointerMove={(event) => event.pointerType === 'mouse' && setPointerX(event.clientX)}
        onPointerLeave={() => setPointerX(null)}
      >
        {apps.map((app, index) => {
          const running = windows.some((win) => win.app === app);
          const scale = scaleFor(index);
          return (
            <li key={app} ref={(element) => (itemRefs.current[index] = element)} className="group relative flex flex-col items-center">
              <span className="pointer-events-none absolute -top-9 rounded-md bg-ink-800 px-2 py-0.5 text-xs whitespace-nowrap text-ink-100 opacity-0 shadow transition group-hover:opacity-100">
                {APPS[app].title}
              </span>
              <button
                type="button"
                onClick={() => onOpen(app)}
                aria-label={`Open ${APPS[app].title}`}
                className="grid origin-bottom place-items-center rounded-[14px] border border-white/15 bg-linear-to-b from-ink-700 to-ink-850 text-ink-100 shadow-lg transition-[width,height] duration-150 hover:text-accent"
                style={{ width: BASE * scale, height: BASE * scale }}
              >
                {createElement(APPS[app].icon, { style: { width: 22 * scale, height: 22 * scale }, 'aria-hidden': true })}
              </button>
              <span className={`mt-1 size-1 rounded-full ${running ? 'bg-ink-200' : 'bg-transparent'}`} aria-hidden="true" />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
