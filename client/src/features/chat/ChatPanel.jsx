// The conversation view, used by the floating chat and by AmanOS's chat window (Part 16).
import { useEffect, useRef, useState } from 'react';
import { BsStars } from 'react-icons/bs';
import { FiArrowUp, FiLock, FiRotateCcw } from 'react-icons/fi';
import Markdown from '../../components/LazyMarkdown.jsx';
import { ui } from '../../lib/uiStore.js';
import { ask, clearChat, useChat } from './chatStore.js';

function suggestionsFor(firstName) {
  return [
    `What has ${firstName} built?`,
    `Which technologies does ${firstName} use?`,
    `Is ${firstName} open to internships?`,
    `How can I contact ${firstName}?`,
  ];
}

function TypingDots() {
  return (
    <span className="flex gap-1 py-1" aria-label="The AI is typing">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-1.5 animate-bounce rounded-full bg-ink-400" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

export default function ChatPanel({ firstName = 'me', autoFocus = true }) {
  const { messages, pending, error } = useChat();
  const [draft, setDraft] = useState('');
  const listRef = useRef(null);
  const inputRef = useRef(null);

  const send = async (text) => {
    setDraft('');
    try {
      await ask(text);
    } catch {
      setDraft(text); // put the question back so it can be sent again
    }
    inputRef.current?.focus();
  };

  // A question passed in from elsewhere, like the "Ask the AI" tile, is asked straight away.
  useEffect(() => {
    const question = ui.takeChatQuestion();
    if (question) send(question);
    else if (autoFocus) inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the newest message in view.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, pending]);

  const handleSubmit = (event) => {
    event.preventDefault();
    if (draft.trim()) send(draft);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={listRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite" data-lenis-prevent>
        {messages.length === 0 && (
          <div className="pt-2 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-accent/15 text-accent">
              <BsStars className="size-5" />
            </span>
            <p className="mt-3 font-display font-semibold text-ink-100">Ask me anything about {firstName}</p>
            <p className="mt-1 text-sm text-ink-400">I answer from this portfolio: projects, skills, experience and more.</p>
            <ul className="mt-5 flex flex-col gap-2">
              {suggestionsFor(firstName).map((suggestion) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    onClick={() => send(suggestion)}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm text-ink-200 transition hover:border-accent/50 hover:text-ink-100"
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((message, index) =>
          message.role === 'user' ? (
            <div key={index} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-sm text-ink-950">
              {message.content}
            </div>
          ) : (
            <div key={index} className="max-w-[92%] rounded-2xl rounded-bl-md border border-white/10 bg-white/5 px-3.5 py-2.5">
              <Markdown className="text-sm [&>*+*]:mt-2">{message.content}</Markdown>
            </div>
          ),
        )}

        {pending && (
          <div className="w-fit rounded-2xl rounded-bl-md border border-white/10 bg-white/5 px-3.5 py-2">
            <TypingDots />
          </div>
        )}
        {error && (
          <p className="rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200" role="alert">
            {error}
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-white/10 p-3">
        <div className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">
            Your question
          </label>
          <input
            id="chat-input"
            ref={inputRef}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={500}
            placeholder="Type a question…"
            autoComplete="off"
            className="input flex-1"
          />
          <button type="submit" className="btn btn-primary size-11 shrink-0 p-0" disabled={pending || !draft.trim()} aria-label="Send">
            <FiArrowUp className="size-5" />
          </button>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-ink-400">
          <span className="inline-flex items-center gap-1.5">
            <FiLock className="shrink-0" /> AI answers can be wrong. Chats aren&apos;t saved.
          </span>
          {messages.length > 0 && (
            <button type="button" onClick={clearChat} className="inline-flex items-center gap-1 hover:text-accent">
              <FiRotateCcw /> New chat
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
