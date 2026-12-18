import { FiHome } from 'react-icons/fi';
import { Link } from 'react-router';
import OrbitLoader from '../../components/OrbitLoader.jsx';
import { usePageTitle } from '../../hooks/usePageTitle.js';

export function NotFoundContent({
  title = 'Page not found',
  message = "The page you're looking for has drifted off into space.",
}) {
  return (
    <div className="container-page grid min-h-[80vh] place-items-center pt-16 text-center">
      <div>
        <OrbitLoader size={110} decorative />
        <p className="mt-8 font-mono text-sm text-accent">404</p>
        <h1 className="glitch glitch-always mt-2 font-display text-3xl font-bold text-ink-100" data-text={title}>
          {title}
        </h1>
        <p className="mt-3 text-ink-300">{message}</p>
        <Link to="/" className="btn btn-primary mt-8">
          <FiHome /> Back home
        </Link>
      </div>
    </div>
  );
}

export default function NotFound() {
  usePageTitle('Page not found');
  return <NotFoundContent />;
}
