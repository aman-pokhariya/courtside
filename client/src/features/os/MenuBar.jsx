// The bar along the top of AmanOS (Part 20): the AmanOS menu, the active app's
// name, and on the right the live visitor count, theme switch and clock.
import { useEffect, useRef, useState } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import { Link } from 'react-router';
import ThemeToggle from '../../components/ThemeToggle.jsx';
import { useLiveVisitors } from '../live/LiveBadge.jsx';
import { MENU_BAR_HEIGHT } from './windowManager.js';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export default function MenuBar({ activeTitle, onOpen, onRestart }) {
  const now = useClock();
  const live = useLiveVisitors();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Clicking anywhere else closes the menu.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointer = (event) => !menuRef.current?.contains(event.target) && setMenuOpen(false);
    window.addEventListener('pointerdown', onPointer);
    return () => window.removeEventListener('pointerdown', onPointer);
  }, [menuOpen]);

  const item = 'block w-full rounded-md px-3 py-1.5 text-left text-sm text-ink-200 hover:bg-accent hover:text-ink-950';
  // Closes the menu, then does what the item says.
  const choose = (action) => () => {
    setMenuOpen(false);
    action();
  };

  return (
    <header className="absolute inset-x-0 top-0 z-[9999] flex items-center justify-between border-b border-white/10 bg-ink-950/70 px-3 text-sm backdrop-blur-xl" style={{ height: MENU_BAR_HEIGHT }}>
      <div className="flex items-center gap-4">
        <div ref={menuRef} className="relative">
          <button type="button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen} className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-semibold text-ink-100 hover:bg-white/10">
            <img src="/favicon.svg" alt="" className="size-4" />
            AmanOS
            <FiChevronDown className="size-3.5 text-ink-400" />
          </button>
          {menuOpen && (
            <div className="absolute top-8 left-0 w-56 rounded-xl border border-white/10 bg-ink-900/95 p-1.5 shadow-2xl backdrop-blur-xl" role="menu">
              <button type="button" role="menuitem" className={item} onClick={choose(() => onOpen('about'))}>
                About me
              </button>
              <button type="button" role="menuitem" className={item} onClick={choose(() => onOpen('settings'))}>
                Settings…
              </button>
              <button type="button" role="menuitem" className={item} onClick={choose(onRestart)}>
                Restart AmanOS
              </button>
              <div className="my-1 border-t border-white/10" />
              <Link to="/" role="menuitem" className={item}>
                Back to the website
              </Link>
            </div>
          )}
        </div>
        <span className="hidden font-medium text-ink-200 sm:inline">{activeTitle ?? 'Desktop'}</span>
      </div>

      <div className="flex items-center gap-3 text-ink-200">
        {live !== null && (
          <span className="hidden items-center gap-1.5 sm:flex" title="People on the site right now">
            <span className="size-2 rounded-full bg-sea" aria-hidden="true" />
            {live} online
          </span>
        )}
        <ThemeToggle className="grid size-6 place-items-center rounded-md text-ink-200 hover:bg-white/10" />
        <time dateTime={now.toISOString()} className="tabular-nums">
          {now.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' })}{' '}
          {now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        </time>
      </div>
    </header>
  );
}
