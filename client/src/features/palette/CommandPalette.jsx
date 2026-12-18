// The command palette (Part 14): press Ctrl+K (⌘K on a Mac), type a few
// letters, press Enter. It searches sections, projects, posts and actions.
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { BsStars } from 'react-icons/bs';
import { FaGithub, FaLinkedin } from 'react-icons/fa6';
import {
  FiBookOpen,
  FiCopy,
  FiCpu,
  FiCornerDownLeft,
  FiDownload,
  FiFileText,
  FiFolder,
  FiGift,
  FiHash,
  FiHome,
  FiLock,
  FiMonitor,
  FiMoon,
  FiMusic,
  FiSearch,
  FiSun,
  FiTerminal,
  FiVolume2,
  FiZap,
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router';
import { usePortfolio } from '../../hooks/usePortfolio.js';
import { useTheme } from '../../hooks/useTheme.js';
import { toggleTheme } from '../../lib/theme.js';
import { ui, useUi } from '../../lib/uiStore.js';
import { launchConfetti } from '../fx/confetti.js';
import { fx, useFx } from '../fx/fxStore.js';

const SECTIONS = [
  ['about', 'About'],
  ['skills', 'Skills'],
  ['projects', 'Projects'],
  ['github', 'GitHub activity'],
  ['writing', 'Writing'],
  ['journey', 'Experience and education'],
  ['certificates', 'Certificates'],
  ['contact', 'Contact'],
];

// Scores how well a query matches a label. The letters must appear in order
// ("mnan" matches "Moon Animation"), and matches at the start of words or
// in a row score higher. Returns -1 for no match.
export function fuzzyScore(query, label) {
  const text = label.toLowerCase();
  const wanted = query.toLowerCase().replace(/\s+/g, '');
  if (!wanted) return 0;
  let score = 0;
  let position = -1;
  let streak = 0;
  for (const letter of wanted) {
    const found = text.indexOf(letter, position + 1);
    if (found === -1) return -1;
    streak = found === position + 1 ? streak + 1 : 0;
    const wordStart = found === 0 || text[found - 1] === ' ' || text[found - 1] === '-';
    score += 1 + streak * 2 + (wordStart ? 3 : 0);
    position = found;
  }
  return score - text.length * 0.01; // shorter labels win ties
}

function useItems() {
  const { data } = usePortfolio();
  const navigate = useNavigate();
  const theme = useTheme();
  const effects = useFx();

  return useMemo(() => {
    const go = (path) => () => navigate(path);
    const items = [{ group: 'Go to', label: 'Home', icon: FiHome, run: go('/') }];

    if (data?.profile) {
      const has = {
        skills: data.skills.length > 0,
        projects: data.projects.length > 0,
        github: Boolean(data.profile.socials?.github),
        writing: data.postCount > 0,
        journey: data.experiences.length + data.educations.length > 0,
        certificates: data.certificates.length > 0,
      };
      for (const [id, label] of SECTIONS) {
        if (has[id] !== false) items.push({ group: 'Go to', label, icon: FiHash, run: go(`/#${id}`) });
      }
      if (data.postCount > 0) items.push({ group: 'Go to', label: 'Blog', icon: FiBookOpen, run: go('/blog') });
      for (const project of data.projects) {
        items.push({ group: 'Projects', label: project.title, hint: project.techStack?.slice(0, 3).join(', '), icon: FiFolder, run: go(`/projects/${project.slug}`) });
      }
      for (const post of data.posts ?? []) {
        items.push({ group: 'Posts', label: post.title, icon: FiFileText, run: go(`/blog/${post.slug}`) });
      }
    }

    items.push(
      { group: 'Actions', label: theme === 'day' ? 'Switch to the night theme' : 'Switch to the day theme', icon: theme === 'day' ? FiMoon : FiSun, run: () => toggleTheme() },
      { group: 'Actions', label: 'Open the terminal', hint: '`', icon: FiTerminal, run: ui.openTerminal },
      { group: 'Actions', label: 'Boot AmanOS, the desktop version', icon: FiMonitor, run: go('/os') },
      {
        group: 'Effects',
        label: effects.calm ? 'Animations: go crazy' : 'Animations: calm down',
        icon: FiZap,
        run: () => fx.set({ motion: effects.calm ? 'crazy' : 'calm' }),
      },
      { group: 'Effects', label: effects.sound ? 'Sound effects: off' : 'Sound effects: on', icon: FiVolume2, run: () => fx.set({ sound: !effects.sound }) },
      {
        group: 'Effects',
        label: effects.ambient && effects.sound ? 'Sunset ambience: off' : 'Sunset ambience: on',
        icon: FiMusic,
        run: () => fx.set(effects.ambient && effects.sound ? { ambient: false } : { sound: true, ambient: true }),
      },
      { group: 'Effects', label: 'Celebrate 🎉', icon: FiGift, run: () => launchConfetti() },
      { group: 'Effects', label: 'Enter the Matrix', icon: FiCpu, run: ui.startMatrix },
    );
    if (data?.features?.chat) items.push({ group: 'Actions', label: 'Ask the AI a question', icon: BsStars, run: () => ui.openChat() });
    if (data?.profile?.email) {
      const email = data.profile.email;
      items.push({
        group: 'Actions',
        label: 'Copy email address',
        hint: email,
        icon: FiCopy,
        run: () => navigator.clipboard?.writeText(email).then(() => toast.success('Email copied')),
      });
    }
    if (data?.profile?.resume?.url) {
      items.push({ group: 'Actions', label: 'Open resume', icon: FiDownload, run: () => window.open(data.profile.resume.url, '_blank', 'noopener') });
    }
    const socials = data?.profile?.socials ?? {};
    if (socials.github) items.push({ group: 'Links', label: 'GitHub profile', icon: FaGithub, run: () => window.open(socials.github, '_blank', 'noopener') });
    if (socials.linkedin) items.push({ group: 'Links', label: 'LinkedIn profile', icon: FaLinkedin, run: () => window.open(socials.linkedin, '_blank', 'noopener') });
    items.push({ group: 'Links', label: 'Owner login', icon: FiLock, run: go('/admin') });
    items.push({ group: 'Hidden', label: 'Launch the moon', icon: FiMoon, run: ui.launchMoon });

    return items;
  }, [data, navigate, theme, effects]);
}

export default function CommandPalette() {
  const open = useUi((state) => state.palette);
  if (!open) return null;
  return <PaletteDialog />;
}

function PaletteDialog() {
  const items = useItems();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const results = useMemo(() => {
    if (!query.trim()) return items.filter((item) => item.group !== 'Hidden');
    return items
      .map((item) => ({ item, score: fuzzyScore(query, item.label) }))
      .filter((result) => result.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((result) => result.item);
  }, [items, query]);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const choose = (item) => {
    ui.closePalette();
    item.run();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (index + 1) % Math.max(results.length, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (index - 1 + results.length) % Math.max(results.length, 1));
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault();
      choose(results[active]);
    } else if (event.key === 'Escape') {
      ui.closePalette();
    }
  };

  // Show a group heading before the first item of each group.
  let lastGroup = null;

  return (
    <div className="fixed inset-0 z-[10000] flex items-start justify-center p-3 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command palette">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={ui.closePalette} />
      <div className="relative w-full max-w-xl animate-fade-up overflow-hidden rounded-2xl border border-white/15 bg-ink-900/95 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <FiSearch className="size-5 shrink-0 text-ink-400" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search projects, sections, actions…"
            className="h-14 flex-1 bg-transparent text-ink-100 outline-none placeholder:text-ink-500"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={results[active] ? `palette-item-${active}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
          />
          <kbd className="kbd">Esc</kbd>
        </div>

        <ul ref={listRef} id="palette-results" role="listbox" className="max-h-[55vh] overflow-y-auto p-2" data-lenis-prevent>
          {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-ink-400">Nothing matches “{query}”.</li>}
          {results.map((item, index) => {
            const heading = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const isActive = index === active;
            return (
              <li key={`${item.group}-${item.label}`} role="presentation">
                {heading && <p className="px-3 pt-3 pb-1.5 text-[11px] font-semibold tracking-wider text-ink-500 uppercase">{heading}</p>}
                <div
                  id={`palette-item-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={isActive}
                  tabIndex={-1}
                  onPointerMove={() => setActive(index)}
                  onClick={() => choose(item)}
                  onKeyDown={(event) => event.key === 'Enter' && choose(item)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${isActive ? 'bg-accent/15 text-ink-100' : 'text-ink-200'}`}
                >
                  {createElement(item.icon, { className: `size-4 shrink-0 ${isActive ? 'text-accent' : 'text-ink-400'}`, 'aria-hidden': true })}
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.hint && <span className="hidden max-w-[40%] truncate text-xs text-ink-500 sm:block">{item.hint}</span>}
                  {isActive && <FiCornerDownLeft className="size-3.5 shrink-0 text-ink-400" aria-hidden="true" />}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-4 border-t border-white/10 px-4 py-2.5 text-[11px] text-ink-500">
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">↑</kbd>
            <kbd className="kbd">↓</kbd> move
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="kbd">Enter</kbd> open
          </span>
          <span className="ml-auto">Try typing “moon”</span>
        </div>
      </div>
    </div>
  );
}
