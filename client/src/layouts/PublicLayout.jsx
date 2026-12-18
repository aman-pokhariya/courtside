import { Outlet } from 'react-router';
import SiteOverlays from '../components/SiteOverlays.jsx';
import { usePortfolio } from '../hooks/usePortfolio.js';
import Footer from '../pages/public/components/Footer.jsx';
import Navbar from '../pages/public/components/Navbar.jsx';

// The frame around every public page. <Outlet /> is where the current page appears.
export default function PublicLayout() {
  const { data } = usePortfolio();

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-clip">
      {/* Part 25: an aurora of soft, slowly drifting colours behind the sections
          below the hero. The outer box clips it, so it never makes a page taller. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-x-0 top-[100vh] h-[200vh] [mask-image:linear-gradient(to_bottom,transparent,black_15%,black_85%,transparent)]">
          <span className="aurora-blob top-[5%] left-[-10%] size-[55vw] bg-[radial-gradient(circle,rgb(240_165_0/0.12),transparent_65%)]" />
          <span className="aurora-blob top-[35%] right-[-15%] size-[60vw] bg-[radial-gradient(circle,rgb(63_184_175/0.11),transparent_65%)]" />
          <span className="aurora-blob top-[65%] left-[20%] size-[50vw] bg-[radial-gradient(circle,rgb(255_122_89/0.09),transparent_65%)]" />
        </div>
      </div>
      {/* Part 25: a fine film grain over everything, for texture. */}
      <div aria-hidden="true" className="grain" />

      <Navbar portfolio={data} />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer profile={data?.profile} />
      {/* Part 14: the command palette, terminal, AI chat and easter egg, plus the Part 21-25 effects */}
      <SiteOverlays />
    </div>
  );
}
