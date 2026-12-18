// The floating "Ask AI" button and its chat window (Part 16).
// It only appears when the server says the chat is switched on.
import { useEffect } from 'react';
import { BsStars } from 'react-icons/bs';
import { FiX } from 'react-icons/fi';
import { ui, useUi } from '../../lib/uiStore.js';
import ChatPanel from './ChatPanel.jsx';

export default function ChatWidget({ firstName }) {
  const open = useUi((state) => state.chat);

  // Escape closes the chat.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => event.key === 'Escape' && ui.closeChat();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {open && (
        <section
          aria-label={`Ask the AI about ${firstName}`}
          className="glass fixed inset-x-2 top-16 bottom-2 z-[60] flex animate-fade-up flex-col overflow-hidden bg-ink-900/95 shadow-2xl sm:inset-x-auto sm:top-auto sm:right-5 sm:bottom-24 sm:h-[min(600px,calc(100svh-8rem))] sm:w-[400px]"
        >
          <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-xl bg-accent/15 text-accent">
                <BsStars />
              </span>
              <div>
                <p className="text-sm font-semibold text-ink-100">Ask about {firstName}</p>
                <p className="text-xs text-ink-400">AI assistant, answers from this site</p>
              </div>
            </div>
            <button type="button" onClick={ui.closeChat} className="grid size-9 place-items-center rounded-lg text-ink-300 hover:bg-white/5 hover:text-ink-100" aria-label="Close the chat">
              <FiX className="size-5" />
            </button>
          </header>
          <ChatPanel firstName={firstName} />
        </section>
      )}

      <button
        type="button"
        onClick={open ? ui.closeChat : () => ui.openChat()}
        aria-expanded={open}
        className="fixed right-5 bottom-5 z-[60] inline-flex items-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-semibold text-ink-950 shadow-[0_12px_40px_-10px_rgb(240_165_0/0.8)] transition hover:-translate-y-0.5 hover:bg-accent-soft max-sm:data-[open=true]:hidden"
        data-open={open}
      >
        {open ? <FiX className="size-4" /> : <BsStars className="size-4" />}
        {open ? 'Close' : 'Ask AI'}
      </button>
    </>
  );
}
