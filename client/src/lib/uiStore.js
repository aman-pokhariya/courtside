// Which pop-up is open: the command palette, the terminal or the AI chat.
//
// It's a tiny shared store instead of React state in one component, because
// many places open them: navbar buttons, keyboard shortcuts, the palette
// itself, terminal commands and AmanOS.
import { useSyncExternalStore } from 'react';

let state = { palette: false, terminal: false, chat: false, chatQuestion: null, moonLaunches: 0, matrix: false };
const listeners = new Set();

function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const ui = {
  openPalette: () => update({ palette: true, terminal: false }),
  closePalette: () => update({ palette: false }),
  openTerminal: () => update({ terminal: true, palette: false }),
  closeTerminal: () => update({ terminal: false }),
  // A question can be passed in, like from the "Ask the AI" tile.
  openChat: (question = null) => update({ chat: true, palette: false, terminal: false, chatQuestion: question }),
  closeChat: () => update({ chat: false, chatQuestion: null }),
  // AmanOS answers a chat request by opening a window. The question stays for the window to ask.
  hideChat: () => update({ chat: false }),
  takeChatQuestion: () => {
    const question = state.chatQuestion;
    if (question) update({ chatQuestion: null });
    return question;
  },
  // Part 14's easter egg. A counter, so each launch is a new flight.
  launchMoon: () => update({ moonLaunches: state.moonLaunches + 1 }),
  // Part 25: the digital rain.
  startMatrix: () => update({ matrix: true, palette: false }),
  stopMatrix: () => update({ matrix: false }),
};

// const isOpen = useUi((s) => s.palette)
export function useUi(selector) {
  return useSyncExternalStore(subscribe, () => selector(state));
}
