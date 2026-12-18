// The frame around every dashboard page: sidebar plus content area.
// It also checks the login. Remember: this check only decides what the browser
// SHOWS. The real protection is requireAdmin on the server.
import { createElement, Suspense, useState } from 'react';
import { FiExternalLink, FiGrid, FiLogOut, FiMenu, FiShield, FiUser, FiX } from 'react-icons/fi';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import FullPageSpinner from '../components/FullPageSpinner.jsx';
import Logo from '../components/Logo.jsx';
import { useLogout, useMe } from '../hooks/useAuth.js';
import { ErrorBox } from '../pages/admin/components/AdminStates.jsx';
import { RESOURCE_KEYS, RESOURCES } from '../pages/admin/resources.js';

const NAV_ITEMS = [
  { to: '/admin', label: 'Overview', icon: FiGrid, end: true },
  { to: '/admin/profile', label: 'Profile', icon: FiUser },
  ...RESOURCE_KEYS.map((key) => ({ to: `/admin/${key}`, label: RESOURCES[key].label, icon: RESOURCES[key].icon })),
  { to: '/admin/security', label: 'Security', icon: FiShield },
];

function Sidebar({ email, onNavigate, onLogout, loggingOut }) {
  return (
    <div className="flex h-full flex-col gap-6 p-5">
      <Link to="/admin" onClick={onNavigate} className="px-2">
        <Logo name="Dashboard" />
      </Link>

      <nav aria-label="Dashboard" className="flex-1">
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive ? 'bg-accent/15 text-accent' : 'text-ink-300 hover:bg-white/5 hover:text-ink-100'
                  }`
                }
              >
                {createElement(item.icon, { className: 'size-4', 'aria-hidden': true })}
                {item.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="space-y-1 border-t border-white/10 pt-4">
        <a href="/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-300 hover:bg-white/5 hover:text-ink-100">
          <FiExternalLink className="size-4" /> View site
        </a>
        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-300 hover:bg-white/5 hover:text-ink-100"
        >
          <FiLogOut className="size-4" /> Log out
        </button>
        {email && <p className="truncate px-3 pt-2 text-xs text-ink-500">{email}</p>}
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const location = useLocation();
  const { data: admin, isPending, isError, error, refetch } = useMe();
  const logout = useLogout();
  const [menuOpen, setMenuOpen] = useState(false);

  if (isPending) return <FullPageSpinner label="Checking your login…" />;

  // Anything other than "not logged in" (401) means the server had a problem.
  if (isError && error?.response?.status !== 401) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="w-full max-w-md">
          <ErrorBox error={error} onRetry={refetch} />
        </div>
      </div>
    );
  }

  if (!admin) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;

  const sidebar = (
    <Sidebar email={admin.email} onNavigate={() => setMenuOpen(false)} onLogout={() => logout.mutate()} loggingOut={logout.isPending} />
  );

  return (
    <div className="min-h-screen bg-ink-950 lg:grid lg:grid-cols-[260px_1fr]">
      {/* Desktop: sidebar always visible */}
      <aside className="sticky top-0 hidden h-screen border-r border-white/10 bg-ink-900/60 lg:block">{sidebar}</aside>

      {/* Phone: a top bar with a menu button that opens the sidebar as a drawer */}
      <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-white/10 bg-ink-950/90 px-4 backdrop-blur lg:hidden">
        <Logo name="Dashboard" />
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/5"
        >
          <FiMenu />
        </button>
      </div>
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/60" onClick={() => setMenuOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-white/10 bg-ink-900">
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="absolute top-4 right-4 grid size-9 place-items-center rounded-lg text-ink-300 hover:text-ink-100"
            >
              <FiX />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-10 lg:py-10">
        <Suspense fallback={<FullPageSpinner />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
