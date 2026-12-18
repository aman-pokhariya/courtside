// The terminal as a pop-up window over the website (Part 14).
// Open it with the >_ button, the ` key, or the command palette.
import { useEffect } from 'react';
import { FiX } from 'react-icons/fi';
import { useNavigate } from 'react-router';
import { ui, useUi } from '../../lib/uiStore.js';
import Terminal from './Terminal.jsx';

export default function TerminalOverlay() {
  const open = useUi((state) => state.terminal);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && ui.closeTerminal();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[10000] grid place-items-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Terminal">
      <button type="button" aria-label="Close the terminal" className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={ui.closeTerminal} />
      <div className="relative flex h-[min(560px,calc(100svh-3rem))] w-full max-w-3xl animate-fade-up flex-col overflow-hidden rounded-2xl border border-white/15 bg-ink-950/95 shadow-2xl">
        <div className="flex items-center gap-3 border-b border-white/10 bg-white/5 px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="size-3 rounded-full bg-coral" />
            <span className="size-3 rounded-full bg-accent" />
            <span className="size-3 rounded-full bg-sea" />
          </span>
          <p className="flex-1 text-center font-mono text-xs text-ink-400">terminal</p>
          <button type="button" onClick={ui.closeTerminal} className="grid size-7 place-items-center rounded-md text-ink-400 hover:bg-white/10 hover:text-ink-100" aria-label="Close the terminal">
            <FiX />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <Terminal
            onClose={ui.closeTerminal}
            onNavigate={(path) => {
              ui.closeTerminal();
              navigate(path);
            }}
          />
        </div>
      </div>
    </div>
  );
}
