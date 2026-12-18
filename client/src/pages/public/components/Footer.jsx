import { FiArrowUp } from 'react-icons/fi';
import LiveBadge from '../../../features/live/LiveBadge.jsx';
import { ui } from '../../../lib/uiStore.js';

export default function Footer({ profile }) {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/10">
      <div className="container-page flex flex-col items-center justify-between gap-4 py-8 text-center text-sm text-ink-400 md:flex-row md:text-left">
        <div className="space-y-1.5">
          <p>
            © {year} {profile?.name ?? 'Portfolio'}. Built with MongoDB, Express, React and Node.js.
          </p>
          <p className="text-xs">
            No cookies, no tracking.{' '}
            <button type="button" onClick={ui.openTerminal} className="underline-offset-4 hover:text-accent hover:underline">
              Open the terminal
            </button>{' '}
            or press <kbd className="kbd">`</kbd>
          </p>
        </div>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-6">
          <LiveBadge />
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="inline-flex items-center gap-1.5 transition hover:text-accent"
          >
            Back to top <FiArrowUp />
          </button>
        </div>
      </div>
    </footer>
  );
}
