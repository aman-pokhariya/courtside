// The AI chat conversation (Part 16).
//
// It lives in this tab's memory only: not in localStorage, not on the server.
// Close the tab and it's gone. The floating chat and AmanOS's chat window
// share it, so you can switch between them mid-conversation.
import { useSyncExternalStore } from 'react';
import { askChat } from '../../api/public.js';
import { getErrorMessage } from '../../api/client.js';
import { sound } from '../fx/sound.js';

const MAX_SENT = 12; // the server accepts the last 12 messages, plenty for a short chat

let state = { messages: [], pending: false, error: '' };
const listeners = new Set();

function update(patch) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export async function ask(question) {
  const text = question.trim();
  if (!text || state.pending) return;

  const messages = [...state.messages, { role: 'user', content: text }];
  update({ messages, pending: true, error: '' });
  try {
    // The conversation must start with a question, so trim from the front in pairs.
    let recent = messages.slice(-MAX_SENT);
    if (recent[0]?.role !== 'user') recent = recent.slice(1);
    const reply = await askChat(recent);
    update({ messages: [...messages, { role: 'assistant', content: reply }], pending: false });
    sound.chime();
  } catch (error) {
    // Take the question back out, so it can be sent again.
    update({ messages: state.messages.slice(0, -1), pending: false, error: getErrorMessage(error, 'The AI could not answer. Please try again.') });
    throw error;
  }
}

export function clearChat() {
  update({ messages: [], error: '' });
}

export function useChat() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}
