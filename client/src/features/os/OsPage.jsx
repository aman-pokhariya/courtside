// AmanOS (Part 20): your portfolio as a desktop operating system, at /os.
// A wallpaper, desktop icons, a dock and windows you can drag, resize,
// minimise and maximise, all showing the same data as the website.
import { createElement, useCallback, useEffect, useReducer, useState } from 'react';
import { FiMonitor } from 'react-icons/fi';
import { Link, useNavigate } from 'react-router';
import SiteOverlays from '../../components/SiteOverlays.jsx';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { usePortfolio } from '../../hooks/usePortfolio.js';
import { ui, useUi } from '../../lib/uiStore.js';
import { sound } from '../fx/sound.js';
import EmptyPortfolio from '../../pages/public/components/EmptyPortfolio.jsx';
import LoadError from '../../pages/public/components/LoadError.jsx';
import PageLoader from '../../pages/public/components/PageLoader.jsx';
import * as Apps from './apps.jsx';
import BootScreen from './BootScreen.jsx';
import Dock from './Dock.jsx';
import MenuBar from './MenuBar.jsx';
import OsWindow from './OsWindow.jsx';
import { APPS, initialWindows, windowReducer } from './windowManager.js';

const BOOTED_KEY = 'portfolio:os-booted';
const WALLPAPER_KEY = 'portfolio:os-wallpaper';

const readStorage = (storage, key) => {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};
const writeStorage = (storage, key, value) => {
  try {
    storage.setItem(key, value);
  } catch {
    // Storage blocked: the setting just isn't remembered.
  }
};

function Wallpaper({ kind }) {
  if (kind === 'dusk') return <div className="absolute inset-0 bg-linear-to-b from-[#2b1a3d] via-[#b8507a] to-[#ff9a5c]" />;
  if (kind === 'night') {
    return (
      <div className="absolute inset-0 bg-[radial-gradient(1px_1px_at_20%_30%,#fff,transparent),radial-gradient(1px_1px_at_70%_20%,#fff,transparent),radial-gradient(1.5px_1.5px_at_40%_70%,#fff,transparent),radial-gradient(1px_1px_at_85%_60%,#fff,transparent),radial-gradient(ellipse_at_bottom,#1c2a52,#050817_70%)] bg-[length:240px_240px,320px_320px,280px_280px,360px_360px,100%_100%]" />
    );
  }
  return (
    <img
      src="/images/hero-1600.webp"
      srcSet="/images/hero-960.webp 960w, /images/hero-1600.webp 1600w, /images/hero-2560.webp 2560w"
      sizes="100vw"
      alt=""
      className="absolute inset-0 size-full object-cover object-[62%_center]"
    />
  );
}

function DesktopIcon({ app, label, onOpen }) {
  return (
    <button
      type="button"
      onDoubleClick={onOpen}
      onKeyDown={(event) => event.key === 'Enter' && onOpen()}
      // On touch screens there's no double-click, so one tap opens.
      onClick={(event) => event.nativeEvent.pointerType === 'touch' && onOpen()}
      className="group flex w-20 flex-col items-center gap-1 rounded-lg p-1.5 text-center focus:bg-[#ffffff]/15 focus:outline-none"
    >
      <span className="grid size-12 place-items-center rounded-2xl border border-[#ffffff]/20 bg-black/30 text-[#fffaf2] shadow-lg backdrop-blur-md transition group-hover:bg-black/45">
        {createElement(APPS[app].icon, { className: 'size-6', 'aria-hidden': true })}
      </span>
      <span className="rounded px-1 text-xs leading-tight font-medium text-[#fffaf2] [text-shadow:0_1px_3px_rgb(0_0_0/0.9)] group-focus:bg-accent group-focus:text-black group-focus:[text-shadow:none]">
        {label}
      </span>
    </button>
  );
}

// Small screens get a choice instead of a cramped desktop.
function SmallScreenNotice({ onContinue }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-ink-950 p-6">
      <div className="glass max-w-sm p-8 text-center">
        <FiMonitor className="mx-auto size-10 text-accent" />
        <h1 className="mt-4 font-display text-2xl font-bold text-ink-100">AmanOS likes big screens</h1>
        <p className="mt-2 text-sm text-ink-300">It&apos;s a desktop with windows to drag around, which works best on a laptop or tablet.</p>
        <div className="mt-6 flex flex-col gap-2">
          <Link to="/" className="btn btn-primary">
            Back to the website
          </Link>
          <button type="button" className="btn btn-ghost" onClick={onContinue}>
            Open it anyway
          </button>
        </div>
      </div>
    </div>
  );
}

export default function OsPage() {
  const { data: portfolio, isPending, isError, error, refetch } = usePortfolio();
  const navigate = useNavigate();
  const [state, dispatchWindows] = useReducer(windowReducer, initialWindows);
  // Every window action goes through here, so opening and closing can play a sound (Part 25).
  const dispatch = useCallback((action) => {
    if (action.type === 'open') sound.open();
    if (action.type === 'close') sound.close();
    dispatchWindows(action);
  }, []);
  const [booted, setBooted] = useState(() => readStorage(sessionStorage, BOOTED_KEY) === 'yes');
  const [wallpaper, setWallpaperState] = useState(() => readStorage(localStorage, WALLPAPER_KEY) ?? 'sunset');
  const [smallScreen] = useState(() => window.innerWidth < 768);
  const [continueAnyway, setContinueAnyway] = useState(false);
  usePageTitle(`AmanOS${portfolio?.profile ? ` | ${portfolio.profile.name}` : ''}`);

  const open = useCallback((app, props) => dispatch({ type: 'open', app, props, maximized: smallScreen }), [dispatch, smallScreen]);

  const finishBoot = useCallback(() => {
    writeStorage(sessionStorage, BOOTED_KEY, 'yes');
    setBooted(true);
  }, []);

  // Say hello with the About window once the desktop appears.
  useEffect(() => {
    if (booted && portfolio?.profile && state.windows.length === 0) open('about');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booted, portfolio?.profile]);

  // The palette and the ` key ask for "the terminal" or "the chat". Here they open as windows.
  const terminalRequested = useUi((s) => s.terminal);
  const chatRequested = useUi((s) => s.chat);
  useEffect(() => {
    if (!terminalRequested) return;
    ui.closeTerminal();
    open('terminal');
  }, [terminalRequested, open]);
  useEffect(() => {
    if (!chatRequested) return;
    ui.hideChat();
    open('chat');
  }, [chatRequested, open]);

  if (isPending) return <PageLoader />;
  if (isError) return <LoadError error={error} onRetry={refetch} />;
  if (!portfolio.profile) return <EmptyPortfolio />;
  if (smallScreen && !continueAnyway) return <SmallScreenNotice onContinue={() => setContinueAnyway(true)} />;
  if (!booted) return <BootScreen portfolio={portfolio} onDone={finishBoot} />;

  const titleOf = (list, slug) => list?.find((item) => item.slug === slug)?.title;

  // Terminal commands like "open moon-animation" open windows here instead of leaving AmanOS.
  const navigateInOs = (path) => {
    const project = path.match(/^\/projects\/(.+)$/);
    if (project) return open('project', { slug: project[1], title: titleOf(portfolio.projects, project[1]) });
    const post = path.match(/^\/blog\/(.+)$/);
    if (post) return open('post', { slug: post[1], title: titleOf(portfolio.posts, post[1]) });
    if (path === '/blog') return open('blog');
    if (path === '/os') return undefined;
    const section = path.match(/^\/#(\w+)$/)?.[1];
    const sectionApps = { about: 'about', skills: 'skills', projects: 'projects', github: 'github', writing: 'blog', journey: 'journey', certificates: 'journey', contact: 'contact' };
    if (section && sectionApps[section]) return open(sectionApps[section]);
    return navigate(path);
  };

  const setWallpaper = (kind) => {
    writeStorage(localStorage, WALLPAPER_KEY, kind);
    setWallpaperState(kind);
  };

  const restart = () => {
    dispatch({ type: 'closeAll' });
    writeStorage(sessionStorage, BOOTED_KEY, 'no');
    setBooted(false);
  };

  const { profile, features, postCount } = portfolio;
  const desktopIcons = [
    ['about', 'About.txt'],
    ['projects', 'Projects'],
    profile.resume?.url && ['resume', 'resume.pdf'],
    ['terminal', 'Terminal'],
    features?.chat && ['chat', 'Ask AI'],
    postCount > 0 && ['blog', 'Blog'],
    profile.socials?.github && ['github', 'GitHub'],
    ['contact', 'Contact'],
    ['trash', 'Trash'],
  ].filter(Boolean);
  const dockApps = ['about', 'projects', 'skills', 'journey', 'terminal', features?.chat && 'chat', postCount > 0 && 'blog', profile.socials?.github && 'github', 'contact', 'settings'].filter(Boolean);

  const appContent = (win) => {
    const common = { portfolio, open, close: () => dispatch({ type: 'close', id: win.id }) };
    switch (win.app) {
      case 'about':
        return <Apps.AboutApp {...common} />;
      case 'projects':
        return <Apps.ProjectsApp {...common} />;
      case 'project':
        return <Apps.ProjectApp slug={win.props.slug} />;
      case 'skills':
        return <Apps.SkillsApp {...common} />;
      case 'journey':
        return <Apps.JourneyApp {...common} />;
      case 'resume':
        return <Apps.ResumeApp {...common} />;
      case 'terminal':
        return <Apps.TerminalApp {...common} navigateInOs={navigateInOs} />;
      case 'chat':
        return <Apps.ChatApp {...common} />;
      case 'blog':
        return <Apps.BlogApp {...common} />;
      case 'post':
        return <Apps.PostApp slug={win.props.slug} />;
      case 'github':
        return <Apps.GithubApp />;
      case 'contact':
        return <Apps.ContactApp {...common} />;
      case 'settings':
        return <Apps.SettingsApp wallpaper={wallpaper} setWallpaper={setWallpaper} />;
      default:
        return <Apps.TrashApp />;
    }
  };

  const active = state.windows.find((win) => win.id === state.activeId);

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink-950">
      <Wallpaper kind={wallpaper} />
      <div aria-hidden="true" className="absolute inset-0 bg-linear-to-b from-black/30 via-transparent to-black/30" />

      <MenuBar activeTitle={active?.title} onOpen={open} onRestart={restart} />

      {/* Desktop icons, top to bottom then into a second column */}
      <div className="absolute top-12 left-3 z-[1] flex max-h-[calc(100%-8rem)] flex-col flex-wrap gap-1 select-none">
        {desktopIcons.map(([app, label]) => (
          <DesktopIcon key={app} app={app} label={label} onOpen={() => open(app)} />
        ))}
      </div>

      {state.windows.map((win) => (
        <OsWindow key={win.id} win={win} active={win.id === state.activeId} dispatch={dispatch} forceMaximized={smallScreen}>
          {appContent(win)}
        </OsWindow>
      ))}

      <Dock apps={dockApps} windows={state.windows} onOpen={open} />

      {/* Ctrl+K, the ` key and the moon work here too. The terminal and chat open as windows (above). */}
      <SiteOverlays showChatWidget={false} showTerminalOverlay={false} website={false} />
    </div>
  );
}
