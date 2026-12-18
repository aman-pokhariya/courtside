// AmanOS's start-up screen (Part 20). Purely for fun: the "boot log" is made
// from your real data. Click or press any key to skip it.
import { useEffect, useState } from 'react';

export default function BootScreen({ portfolio, onDone }) {
  const [shown, setShown] = useState(0);
  const lines = [
    'Starting AmanOS…',
    `Mounting /projects (${portfolio.projects.length} found)`,
    `Loading skills (${portfolio.skills.length})`,
    'Connecting the live visitor service',
    'Painting the sunset wallpaper',
    'Starting the window manager',
  ];

  useEffect(() => {
    if (shown >= lines.length) {
      const timer = setTimeout(onDone, 450);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setShown((count) => count + 1), shown === 0 ? 350 : 260);
    return () => clearTimeout(timer);
  }, [shown, lines.length, onDone]);

  useEffect(() => {
    window.addEventListener('keydown', onDone);
    return () => window.removeEventListener('keydown', onDone);
  }, [onDone]);

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className="fixed inset-0 z-[100] grid place-items-center bg-[#05090d] text-[#e9eff5]" onClick={onDone} role="status" aria-label="AmanOS is starting">
      <div className="w-72">
        <div className="flex items-center justify-center gap-3">
          <img src="/favicon.svg" alt="" className="size-12" />
          <p className="font-display text-3xl font-bold">
            AmanOS<span className="text-[#f0a500]">.</span>
          </p>
        </div>
        <div className="mt-8 h-1 overflow-hidden rounded-full bg-[#ffffff]/10">
          <div className="h-full rounded-full bg-[#f0a500] transition-all duration-300" style={{ width: `${(shown / lines.length) * 100}%` }} />
        </div>
        <ul className="mt-6 space-y-1 font-mono text-[11px] text-[#8393a3]">
          {lines.slice(0, shown).map((line) => (
            <li key={line}>
              <span className="text-[#3fb8af]">[ ok ]</span> {line}
            </li>
          ))}
        </ul>
        <p className="mt-6 text-center text-[11px] text-[#3b4b5b]">Click or press any key to skip</p>
      </div>
    </div>
  );
}
