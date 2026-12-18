import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import SectionDots from '../../features/fx/SectionDots.jsx';
import VelocityMarquee from '../../features/fx/VelocityMarquee.jsx';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { usePortfolio } from '../../hooks/usePortfolio.js';
import EmptyPortfolio from './components/EmptyPortfolio.jsx';
import LoadError from './components/LoadError.jsx';
import PageLoader from './components/PageLoader.jsx';
import About from './sections/About.jsx';
import Certificates from './sections/Certificates.jsx';
import Contact from './sections/Contact.jsx';
import GitHub from './sections/GitHub.jsx';
import Hero from './sections/Hero.jsx';
import Journey from './sections/Journey.jsx';
import Projects from './sections/Projects.jsx';
import Skills from './sections/Skills.jsx';
import Statement from './sections/Statement.jsx';
import Writing from './sections/Writing.jsx';

const BasketballCourt = lazy(() => import('../../features/court/BasketballCourt.jsx'));

export default function Home() {
  const { hash } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [classicMode, setClassicMode] = useState(() => searchParams.get('view') === 'classic' || Boolean(hash));
  const { data, isPending, isError, error, refetch } = usePortfolio();
  const profile = data?.profile;
  usePageTitle(profile ? `${profile.name} | ${profile.headline || 'Portfolio'}` : 'Portfolio');

  useEffect(() => {
    if (hash) setClassicMode(true);
    const onHashChange = () => {
      if (window.location.hash) setClassicMode(true);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [hash]);

  const switchView = (mode) => {
    const isClassic = mode === 'classic';
    setClassicMode(isClassic);
    setSearchParams(isClassic ? { view: 'classic' } : {}, { replace: true });
    if (!isClassic && window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isPending) return <PageLoader />;
  if (isError) return <LoadError error={error} onRetry={refetch} />;
  if (!profile) return <EmptyPortfolio />;

  if (!classicMode) {
    return (
      <Suspense fallback={<PageLoader />}>
        <BasketballCourt portfolio={data} onSwitchClassic={() => switchView('classic')} />
      </Suspense>
    );
  }

  const { projects, skills, experiences, educations, certificates, posts = [], postCount = 0 } = data;
  const show = {
    skills: skills.length > 0,
    projects: projects.length > 0,
    github: Boolean(profile.socials?.github),
    writing: posts.length > 0,
    journey: experiences.length > 0 || educations.length > 0,
    certificates: certificates.length > 0,
  };

  // The dots on the right edge (Part 23), one per section that's showing.
  const sections = [
    { id: 'top', label: 'Home' },
    { id: 'about', label: 'About' },
    show.skills && { id: 'skills', label: 'Skills' },
    show.projects && { id: 'projects', label: 'Projects' },
    show.github && { id: 'github', label: 'GitHub' },
    show.writing && { id: 'writing', label: 'Writing' },
    show.journey && { id: 'journey', label: 'Journey' },
    show.certificates && { id: 'certificates', label: 'Certificates' },
    { id: 'contact', label: 'Contact' },
  ].filter(Boolean);

  // The giant marquee (Part 23): your roles on top, your skills below.
  const marqueeTop = profile.roles?.length ? profile.roles : [profile.headline || profile.name];
  const marqueeBottom = skills.slice(0, 10).map((skill) => skill.name);

  // A section only appears when it has something to show.
  return (
    <>
      <div className="fixed right-6 bottom-6 z-40">
        <button
          type="button"
          onClick={() => switchView('court')}
          className="btn btn-primary btn-sm shadow-2xl"
        >
          🏀 Enter 3D Court
        </button>
      </div>
      <Hero profile={profile} hasProjects={projects.length > 0} />
      <About portfolio={data} />
      <Statement profile={profile} skills={skills} />
      {show.skills && <Skills skills={skills} />}
      {marqueeBottom.length > 0 && <VelocityMarquee top={marqueeTop} bottom={marqueeBottom} />}
      {show.projects && <Projects projects={projects} />}
      {show.github && <GitHub />}
      {show.writing && <Writing posts={posts} postCount={postCount} />}
      {show.journey && <Journey experiences={experiences} educations={educations} />}
      {show.certificates && <Certificates certificates={certificates} />}
      <Contact profile={profile} />
      <SectionDots sections={sections} />
    </>
  );
}
