import { Link } from 'react-router';

// Shown when the database has no profile yet (before you run "npm run seed").
export default function EmptyPortfolio() {
  return (
    <div className="container-page grid min-h-[85vh] place-items-center pt-16">
      <div className="glass max-w-lg p-8 text-center">
        <img src="/favicon.svg" alt="" className="mx-auto size-14" />
        <h1 className="mt-5 font-display text-2xl font-bold text-ink-100">This portfolio is almost ready</h1>
        <p className="mt-3 text-sm text-ink-300">The database is connected, but there is no profile in it yet.</p>
        <p className="mt-4 text-sm text-ink-400">
          Owner: run <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-accent-soft">npm run seed</code> to load
          starter content, or log in to the{' '}
          <Link to="/admin" className="text-accent underline underline-offset-4">
            dashboard
          </Link>{' '}
          and fill in your profile.
        </p>
      </div>
    </div>
  );
}
