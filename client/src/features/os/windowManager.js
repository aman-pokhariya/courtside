// AmanOS's window manager (Part 20): the list of open windows and what can
// happen to them. It's a reducer: a function that takes the current windows and
// an action, like { type: 'move', id, x, y }, and returns the new windows.
// Keeping every change in one function makes window behaviour easy to follow.
import { BsStars } from 'react-icons/bs';
import { FaGithub } from 'react-icons/fa6';
import {
  FiBookOpen,
  FiBriefcase,
  FiCode,
  FiFileText,
  FiFolder,
  FiMail,
  FiSettings,
  FiTerminal,
  FiTrash2,
  FiUser,
} from 'react-icons/fi';

// Every app: its window title, icon and starting size.
// single: only one window of it can be open. Opening it again brings that window forward.
export const APPS = {
  about: { title: 'About me', icon: FiUser, size: [580, 560], single: true },
  projects: { title: 'Projects', icon: FiFolder, size: [700, 520], single: true },
  project: { title: 'Project', icon: FiFileText, size: [720, 620] },
  skills: { title: 'Skills', icon: FiCode, size: [560, 480], single: true },
  journey: { title: 'Journey', icon: FiBriefcase, size: [620, 560], single: true },
  resume: { title: 'resume.pdf', icon: FiFileText, size: [760, 780], single: true },
  terminal: { title: 'Terminal', icon: FiTerminal, size: [720, 460], single: true },
  chat: { title: 'Ask AI', icon: BsStars, size: [420, 620], single: true },
  blog: { title: 'Blog', icon: FiBookOpen, size: [640, 540], single: true },
  post: { title: 'Post', icon: FiFileText, size: [720, 660] },
  github: { title: 'GitHub', icon: FaGithub, size: [780, 640], single: true },
  contact: { title: 'Contact', icon: FiMail, size: [580, 640], single: true },
  settings: { title: 'Settings', icon: FiSettings, size: [460, 460], single: true },
  trash: { title: 'Trash', icon: FiTrash2, size: [420, 300], single: true },
};

export const MENU_BAR_HEIGHT = 32;
export const DOCK_SPACE = 84;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 220;

let nextId = 1;

// Windows of the same app with the same "key" are the same window: a project
// window is identified by its project's slug.
const sameWindow = (win, app, props) => win.app === app && (APPS[app].single || (props?.slug !== undefined && win.props?.slug === props.slug));

// The open window nearest the front, or null.
const frontmost = (windows) => windows.filter((win) => !win.minimized).sort((a, b) => b.z - a.z)[0] ?? null;

export function windowReducer(state, action) {
  const topZ = Math.max(0, ...state.windows.map((win) => win.z));
  const update = (id, change) => ({ ...state, windows: state.windows.map((win) => (win.id === id ? { ...win, ...change(win) } : win)) });
  const screenWidth = globalThis.innerWidth;
  const screenHeight = globalThis.innerHeight;

  switch (action.type) {
    case 'open': {
      const { app, props = {} } = action;
      const existing = state.windows.find((win) => sameWindow(win, app, props));
      if (existing) return { ...update(existing.id, () => ({ minimized: false, z: topZ + 1 })), activeId: existing.id };

      // New windows step down and right from each other, so none hides another completely.
      const step = state.windows.length % 7;
      const width = Math.min(APPS[app].size[0], screenWidth - 40);
      const height = Math.min(APPS[app].size[1], screenHeight - MENU_BAR_HEIGHT - DOCK_SPACE - 20);
      const created = {
        id: nextId++,
        app,
        props,
        title: props.title ?? APPS[app].title,
        width,
        height,
        x: Math.max(10, Math.min(140 + step * 34, screenWidth - width - 10)),
        y: MENU_BAR_HEIGHT + 24 + step * 30,
        z: topZ + 1,
        minimized: false,
        maximized: action.maximized ?? false,
      };
      return { windows: [...state.windows, created], activeId: created.id };
    }
    case 'close': {
      const windows = state.windows.filter((win) => win.id !== action.id);
      return { windows, activeId: frontmost(windows)?.id ?? null };
    }
    case 'focus':
      if (state.activeId === action.id) return state;
      return { ...update(action.id, () => ({ z: topZ + 1, minimized: false })), activeId: action.id };
    case 'minimize': {
      const next = update(action.id, () => ({ minimized: true }));
      return { ...next, activeId: frontmost(next.windows)?.id ?? null };
    }
    case 'toggleMaximize':
      return update(action.id, (win) => ({ maximized: !win.maximized }));
    case 'move':
      // Keep part of the title bar on screen, so a window can always be dragged back.
      return update(action.id, (win) => ({
        x: Math.min(screenWidth - 80, Math.max(80 - win.width, action.x)),
        y: Math.min(screenHeight - DOCK_SPACE - 30, Math.max(MENU_BAR_HEIGHT, action.y)),
      }));
    case 'resize':
      return update(action.id, () => ({ width: Math.max(MIN_WIDTH, action.width), height: Math.max(MIN_HEIGHT, action.height) }));
    case 'closeAll':
      return { windows: [], activeId: null };
    default:
      return state;
  }
}

export const initialWindows = { windows: [], activeId: null };
