// The terminal (Part 14): what you typed, what came back, and the prompt.
// It's used in a pop-up on the website and as a window in AmanOS.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { usePortfolio } from '../../hooks/usePortfolio.js';
import { sound } from '../fx/sound.js';
import { COMMANDS, completions } from './commands.js';

const TONES = {
  accent: 'text-accent',
  muted: 'text-ink-400',
  error: 'text-red-300',
  success: 'text-sea',
  sea: 'text-sea',
  coral: 'text-coral',
};

function Piece({ piece }) {
  if (!piece) return null;
  if (typeof piece === 'string') return piece;
  if (piece.href) {
    const linkClass = 'underline decoration-dotted underline-offset-4 hover:text-accent';
    return /^(https?:|mailto:)/.test(piece.href) ? (
      <a href={piece.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {piece.text}
      </a>
    ) : (
      <Link to={piece.href} className={linkClass}>
        {piece.text}
      </Link>
    );
  }
  return <span className={TONES[piece.tone] ?? ''}>{piece.text}</span>;
}

function Line({ line }) {
  const pieces = Array.isArray(line) ? line : [line];
  return (
    <div className="min-h-[1.5em] break-words whitespace-pre-wrap">
      {pieces.map((piece, index) => (
        <Piece key={index} piece={piece} />
      ))}
    </div>
  );
}

function Prompt({ user, cwd }) {
  return (
    <span className="shrink-0">
      <span className="text-sea">visitor@{user}</span>
      <span className="text-ink-400">:</span>
      <span className="text-accent">{cwd}</span>
      {/* A non-breaking space, because a normal one at the end would be squeezed away */}
      <span className="text-ink-400">{'$ '}</span>
    </span>
  );
}

// The longest start that all the words share, used by Tab when several names match.
function sharedStart(words) {
  return words.reduce((prefix, word) => {
    let length = 0;
    while (length < prefix.length && prefix[length] === word[length]) length += 1;
    return prefix.slice(0, length);
  });
}

let nextId = 1;

export default function Terminal({ onClose, onNavigate }) {
  const { data: portfolio } = usePortfolio();
  const user = (portfolio?.profile?.name ?? 'portfolio').split(' ')[0].toLowerCase();
  const [entries, setEntries] = useState(() => [
    { id: nextId++, lines: [[{ text: `Welcome to ${user}'s terminal.`, tone: 'accent' }], "Type 'help' to see what I understand, or try 'neofetch'.", ''] },
  ]);
  const [input, setInput] = useState('');
  const [cwd, setCwd] = useState('~');
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [entries, busy]);

  const print = (lines, typed) => setEntries((current) => [...current, { id: nextId++, typed, cwd, lines }]);

  const context = {
    portfolio,
    cwd,
    setCwd,
    history,
    clear: () => setEntries([]),
    close: () => onClose?.(),
    // Commands call go() to change page. It returns the line to print.
    go: (path, message) => {
      setTimeout(() => onNavigate(path), 350); // a short pause so the message is seen
      return [message];
    },
  };

  async function run(raw) {
    const line = raw.trim();
    setInput('');
    setHistoryIndex(null);
    if (!line) {
      print([], raw);
      return;
    }
    setHistory((current) => [...current, line]);

    const [name, ...args] = line.split(/\s+/);
    const command = COMMANDS[name.toLowerCase()];
    if (!command) {
      print([[{ text: `command not found: ${name}`, tone: 'error' }, ". Type 'help' to see what I understand."]], raw);
      return;
    }

    setBusy(true);
    try {
      const output = await command.run(args, context);
      if (name.toLowerCase() !== 'clear') print(output ?? [], raw);
    } catch (error) {
      print([{ text: `${name}: ${error?.message ?? 'something went wrong'}`, tone: 'error' }], raw);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function complete() {
    const words = input.split(' ');
    const last = words.at(-1);
    const matches = completions(input, context).filter((word) => word.startsWith(last));
    if (matches.length === 0) return;
    const completed = matches.length === 1 ? matches[0] + (words.length === 1 ? ' ' : '') : sharedStart(matches);
    if (matches.length > 1 && completed === last) {
      print([matches.join('   ')], input); // like a real shell, show the choices
    }
    setInput([...words.slice(0, -1), completed].join(' '));
  }

  function handleKeyDown(event) {
    if (event.key.length === 1 || event.key === 'Backspace') sound.key(); // typewriter clicks when sound is on
    if (event.key === 'Enter') {
      event.preventDefault();
      if (!busy) run(input);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      complete();
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (history.length === 0) return;
      const step = event.key === 'ArrowUp' ? -1 : 1;
      const index = Math.min(history.length, Math.max(0, (historyIndex ?? history.length) + step));
      setHistoryIndex(index);
      setInput(history[index] ?? '');
    } else if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      setEntries([]);
    } else if (event.ctrlKey && event.key.toLowerCase() === 'c') {
      event.preventDefault();
      print([], `${input}^C`);
      setInput('');
    }
  }

  return (
    // Clicking anywhere in the terminal puts the cursor back in the prompt.
    // data-lenis-prevent: the mouse wheel scrolls the terminal, not the page behind it (Part 21).
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      data-lenis-prevent
      ref={scrollRef}
      className="h-full overflow-y-auto p-4 font-mono text-[13px] leading-relaxed text-ink-200 sm:text-sm"
      onClick={() => window.getSelection()?.isCollapsed && inputRef.current?.focus()}
    >
      {entries.map((entry) => (
        <div key={entry.id}>
          {entry.typed !== undefined && (
            <div className="flex">
              <Prompt user={user} cwd={entry.cwd} />
              <span className="break-all whitespace-pre-wrap text-ink-100">{entry.typed}</span>
            </div>
          )}
          {entry.lines.map((line, index) => (
            <Line key={index} line={line} />
          ))}
        </div>
      ))}

      {busy && (
        <p className="text-ink-400">
          <span className="caret">working</span>
        </p>
      )}
      {/* The prompt stays on the page even while a command works, so it never loses the cursor. */}
      <label className={`flex items-center ${busy ? 'opacity-40' : ''}`}>
        <Prompt user={user} cwd={cwd} />
        <span className="sr-only">Command</span>
        <input
          ref={inputRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-ink-100 caret-accent outline-none"
          aria-label="Terminal command"
        />
      </label>
    </div>
  );
}
