import { useEffect, useState } from 'react';
import { FiMenu, FiMonitor, FiSearch, FiTerminal, FiX } from 'react-icons/fi';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import Logo from '../../../components/Logo.jsx';
import ThemeToggle from '../../../components/ThemeToggle.jsx';
import TransitionLink from '../../../components/TransitionLink.jsx';
import FxPanel, { FxSettings } from '../../../features/fx/FxPanel.jsx';
import { useActiveSection } from '../../../hooks/useActiveSection.js';
import { navigateWithTransition } from '../../../lib/pageTransition.js';
import { onScrollFrame } from '../../../lib/scrollFrame.js';
import { ui } from '../../../lib/uiStore.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

// Only link to sections that actually have content.
function getNavLinks(portfolio) {
  if (!portfolio?.profile) return [];
  const { skills, projects, experiences, educations, certificates } = portfolio;
  return [
    { id: 'about', label: 'About', show: true },
    { id: 'skills', label: 'Skills', show: skills.length > 0 },
    { id: 'projects', label: 'Projects', show: projects.length > 0 },
    { id: 'journey', label: 'Journey', show: experiences.length + educations.length > 0 },
    { id: 'certificates', label: 'Certificates', show: certificates.length > 0 },
    { id: 'contact', label: 'Contact', show: true },
  ].filter((link) => link.show);
}

export default function Navbar({ portfolio }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { pathname } = useLocation();
  const onHome = pathname === '/';

  const links = getNavLinks(portfolio);
  const hasBlog = portfolio?.postCount > 0;
  const active = useActiveSection(onHome ? links.map((link) => link.id) : []);
  const firstName = portfolio?.profile?.name?.split(' ')[0] ?? 'Portfolio';

  // Give the bar a background once the page is scrolled. It measures along with
  // the other scroll effects (lib/scrollFrame.js); React skips the update when nothing changed.
  useEffect(() => onScrollFrame(() => window.scrollY > 16, setScrolled), []);

  const closeMenu = () => setMenuOpen(false);

  // On the home page a plain #anchor scrolls. On other pages we go home first.
  const renderLink = (link, extraClass = '') => {
    const className = `rounded-lg px-3 py-2 text-sm font-medium transition hover:text-accent ${
      onHome && active === link.id ? 'text-accent' : 'text-ink-200'
    } ${extraClass}`;
    return onHome ? (
      <a href={`#${link.id}`} className={className} onClick={closeMenu}>
        {link.label}
      </a>
    ) : (
      <Link to={`/#${link.id}`} className={className} onClick={closeMenu}>
        {link.label}
      </Link>
    );
  };

  const navigate = useNavigate();
  const blogLink = (extraClass = '') => (
    <NavLink
      to="/blog"
      onClick={(event) => {
        closeMenu();
        event.preventDefault();
        navigateWithTransition(navigate, '/blog');
      }}
      className={({ isActive }) =>
        `rounded-lg px-3 py-2 text-sm font-medium transition hover:text-accent ${isActive || pathname.startsWith('/blog/') ? 'text-accent' : 'text-ink-200'} ${extraClass}`
      }
    >
      Blog
    </NavLink>
  );

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-300 ${
        scrolled || menuOpen ? 'border-white/10 bg-ink-950/80 backdrop-blur-lg' : 'border-transparent'
      }`}
    >
      <nav className="container-page flex h-16 items-center justify-between gap-3" aria-label="Main">
        <TransitionLink to="/" aria-label="Home" onClick={closeMenu}>
          <Logo name={firstName} />
        </TransitionLink>

        {links.length > 0 && (
          <ul className="hidden items-center gap-0.5 lg:flex">
            {links.map((link) => (
              <li key={link.id}>{renderLink(link)}</li>
            ))}
            {hasBlog && <li>{blogLink()}</li>}
          </ul>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={ui.openPalette}
            data-magnetic="0.25"
            className="icon-btn md:flex md:w-auto md:items-center md:gap-2 md:px-3"
            aria-label="Search (Ctrl K)"
            title="Search everything"
          >
            <FiSearch className="size-[18px]" />
            <span className="hidden items-center gap-1 md:flex" aria-hidden="true">
              <kbd className="kbd">{IS_MAC ? '⌘' : 'Ctrl'}</kbd>
              <kbd className="kbd">K</kbd>
            </span>
          </button>
          <button type="button" onClick={ui.openTerminal} data-magnetic="0.25" className="icon-btn hidden sm:grid" aria-label="Open the terminal" title="Terminal ( ` )">
            <FiTerminal className="size-[18px]" />
          </button>
          <Link to="/os" data-magnetic="0.25" className="icon-btn hidden md:grid" aria-label="Boot AmanOS" title="AmanOS: the desktop version">
            <FiMonitor className="size-[18px]" />
          </Link>
          <FxPanel />
          <span data-magnetic="0.25" className="inline-grid">
            <ThemeToggle />
          </span>
          {links.length > 0 && (
            <button
              type="button"
              className="icon-btn lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <FiX className="size-5" /> : <FiMenu className="size-5" />}
            </button>
          )}
        </div>
      </nav>

      {menuOpen && (
        <div id="mobile-menu" className="border-t border-white/10 lg:hidden">
          <ul className="container-page flex flex-col py-2">
            {links.map((link) => (
              <li key={link.id}>{renderLink(link, 'block py-3')}</li>
            ))}
            {hasBlog && <li>{blogLink('block py-3')}</li>}
            <li className="mt-2 flex gap-2 border-t border-white/10 pt-4 pb-2">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  closeMenu();
                  ui.openTerminal();
                }}
              >
                <FiTerminal /> Terminal
              </button>
              <Link to="/os" onClick={closeMenu} className="btn btn-ghost btn-sm">
                <FiMonitor /> AmanOS
              </Link>
            </li>
            {/* Phones don't have room for the FX button, so its settings live here. */}
            <li className="border-t border-white/10 py-4 sm:hidden">
              <FxSettings />
            </li>
          </ul>
        </div>
      )}
    </header>
  );
}
