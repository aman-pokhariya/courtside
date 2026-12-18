import OrbitLoader from '../../../components/OrbitLoader.jsx';
import { useDelayedFlag } from '../../../hooks/useDelayedFlag.js';

// Shown while the portfolio loads. If loading is slow, it explains why,
// because a free Render server can take up to a minute to wake up.
export default function PageLoader() {
  const slow = useDelayedFlag(2500);

  return (
    <div className="container-page grid min-h-[85vh] place-items-center pt-16">
      <div className="max-w-sm text-center">
        <OrbitLoader size={72} />
        <p className="mt-6 font-display text-lg text-ink-100">Loading portfolio…</p>
        {slow && (
          <p className="mt-2 animate-fade-up text-sm text-ink-400">
            The server is waking up. The first visit can take up to a minute, and after that everything is fast.
          </p>
        )}
      </div>
    </div>
  );
}
