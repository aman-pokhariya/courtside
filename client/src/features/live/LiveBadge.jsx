import { useSyncExternalStore } from 'react';
import { getLiveCount, subscribeLive } from './liveSocket.js';

// How many people have the site open right now, or null while not connected.
export function useLiveVisitors() {
  return useSyncExternalStore(subscribeLive, getLiveCount, () => null);
}

export const peopleText = (count) => (count === 1 ? '1 person here now' : `${count} people here now`);

// A small green "● 3 people here now" pill. It hides itself until the server answers.
export default function LiveBadge({ className = '' }) {
  const count = useLiveVisitors();
  if (count === null) return null;

  return (
    <span className={`inline-flex items-center gap-2 text-sm text-ink-300 ${className}`} role="status" aria-live="polite">
      <span className="relative flex size-2" aria-hidden="true">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-sea opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-sea" />
      </span>
      {peopleText(count)}
    </span>
  );
}
