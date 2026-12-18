// Dialogs shown while exploring the court, inspecting balls, and opening projects.
import { useId, useLayoutEffect, useRef } from 'react';
import {
  FiArrowLeft,
  FiArrowRight,
  FiAward,
  FiBookOpen,
  FiBriefcase,
  FiExternalLink,
  FiFileText,
  FiGithub,
  FiMonitor,
  FiMoon,
  FiSun,
  FiTerminal,
  FiVolume2,
  FiVolumeX,
  FiX,
} from 'react-icons/fi';
import Markdown from '../../components/Markdown.jsx';
import SocialLinks from '../../components/SocialLinks.jsx';
import TechIcon from '../../components/TechIcon.jsx';
import TransitionLink from '../../components/TransitionLink.jsx';
import { useCountView } from '../../hooks/useCountOnce.js';
import { useTheme } from '../../hooks/useTheme.js';
import { DEFAULT_AVATAR, getBallTierMeta } from '../../lib/constants.js';
import { formatDateRange, formatDay, formatYearRange } from '../../lib/format.js';
import { avatarImage } from '../../lib/images.js';
import { toggleTheme } from '../../lib/theme.js';
import { ui } from '../../lib/uiStore.js';
import ContactForm from '../../pages/public/components/ContactForm.jsx';
import { fx, useFx } from '../fx/fxStore.js';
import GitHubStats from '../github/GitHubStats.jsx';
import LiveBadge from '../live/LiveBadge.jsx';
import { BallPreview, ProjectScreenshots, ProjectTechStack, useCourtProjectDetails } from './CourtProjectMedia.jsx';

export function ModalFrame({ title, subtitle, badge, onClose, wide = false, children }) {
  const headingId = useId();
  const panel = useRef(null);
  const closeButton = useRef(null);

  useLayoutEffect(() => {
    const previous = document.activeElement;
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const controls = [...panel.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]')]
      .filter((control) => control.tabIndex >= 0 && control.getClientRects().length > 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-3 backdrop-blur-sm sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onKeyDown={handleKeyDown}
        data-lenis-prevent
        className={`glass relative max-h-[88dvh] w-full ${wide ? 'max-w-4xl' : 'max-w-2xl'} overflow-y-auto overscroll-contain border border-white/15 bg-ink-950/95 p-4 shadow-2xl sm:p-6`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            {badge && (
              <span className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
                {badge}
              </span>
            )}
            <h2 id={headingId} className="font-display text-2xl font-bold text-ink-100">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-ink-300">{subtitle}</p>}
          </div>
          <button ref={closeButton} type="button" onClick={onClose} className="icon-btn shrink-0" aria-label="Close dialog">
            <FiX className="size-5" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

export function ScoredProjectModal({ project, scored = false, onClose, onPickAnother }) {
  const details = useCourtProjectDetails(project);
  useCountView('projects', project?.slug, Boolean(details.data));
  if (!project) return null;
  const current = details.data ?? project;

  return (
    <ModalFrame
      title={current.title}
      subtitle={scored ? 'Swish! You opened this project with a basket.' : undefined}
      badge="Project Film Room"
      onClose={onClose}
      wide
    >
      <div className="space-y-4">
        <p className="text-base leading-relaxed text-ink-200">{current.summary}</p>
        <ProjectTechStack techStack={current.techStack} />
      </div>

      <div className="my-5 flex flex-wrap items-center gap-2">
        {current.liveUrl && (
          <a href={current.liveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
            <FiExternalLink /> Live Demo
          </a>
        )}
        {current.githubUrl && (
          <a href={current.githubUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
            <FiGithub /> Source Code
          </a>
        )}
        {current.slug && (
          <TransitionLink to={`/projects/${current.slug}`} className="btn btn-ghost btn-sm">
            Project Page <FiArrowRight />
          </TransitionLink>
        )}
      </div>

      <ProjectScreenshots project={current} />

      {current.description && (
        <section className="mt-5 border-t border-white/10 pt-5" aria-label="Project case study">
          <h3 className="mb-3 font-display text-lg font-semibold text-ink-100">Case Study</h3>
          <Markdown className="[&_a:has(>img:only-child)]:hidden [&_img]:hidden [&_p:has(>img:only-child)]:hidden">{current.description}</Markdown>
        </section>
      )}
      {current.slug && details.isPending && !current.description && (
        <p className="text-sm text-ink-300" role="status">Loading the case study…</p>
      )}
      {details.isError && !current.description && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-200">
          Couldn’t load the case study.
          <button type="button" onClick={() => details.refetch()} className="btn btn-ghost btn-sm">Try again</button>
        </div>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4">
        <button type="button" onClick={onClose} className="btn btn-ghost btn-sm">Back to Court</button>
        <button type="button" onClick={onPickAnother} className="btn btn-ghost btn-sm">
          Back to Ball Rack
        </button>
      </div>
    </ModalFrame>
  );
}

export function RackPickerModal({ open, projects, heldProjectId, onInspect, onClose }) {
  if (!open) return null;
  const sorted = [...projects].sort((a, b) => {
    const ta = getBallTierMeta(a);
    const tb = getBallTierMeta(b);
    return tb.price - ta.price || a.order - b.order;
  });

  return (
    <ModalFrame
      title="Courtside Project Ball Rack"
      subtitle="Choose a ball to inspect it and see the project it represents."
      onClose={onClose}
    >
      {sorted.length === 0 && <p className="text-sm text-ink-300">There are no project balls on the rack yet.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {sorted.map((project) => {
          const ball = getBallTierMeta(project);
          const isHeld = heldProjectId === (project._id ?? project.slug);
          return (
            <button
              key={project._id || project.slug}
              type="button"
              onClick={() => onInspect(project)}
              className={`glass flex flex-col items-start gap-2 p-4 text-left transition hover:border-accent/60 ${
                isHeld ? 'border-amber-400 bg-amber-500/10' : ''
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2 py-0.5 text-xs font-bold text-amber-300">
                  <span className="size-2.5 rounded-full" style={{ background: ball.color }} />${ball.price} · {ball.label}
                </span>
                {isHeld && <span className="text-[11px] font-semibold text-amber-300">In Hand</span>}
              </div>
              <p className="font-display text-base font-semibold text-ink-100">{project.title}</p>
              <p className="line-clamp-2 text-xs text-ink-300">{project.summary}</p>
            </button>
          );
        })}
      </div>
    </ModalFrame>
  );
}

export function BallInspectionModal({ project, onClose, onBack, onViewProject, onTakeShot }) {
  const details = useCourtProjectDetails(project);
  if (!project) return null;
  const current = details.data ?? project;
  const ball = getBallTierMeta(current);

  return (
    <ModalFrame title={current.title} badge="Ball Inspection" onClose={onClose} wide>
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <BallPreview key={ball.tier} ball={ball} />
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="size-3 rounded-full border border-white/20" style={{ background: ball.color }} />
            <h3 className="font-display text-lg font-semibold text-ink-100">{ball.label}</h3>
            <span className="text-sm font-semibold text-accent">${ball.price}</span>
          </div>
          <p className="text-xs text-ink-300">Tier {ball.tier} of 5 · {ball.grade}</p>
          <p className="text-sm leading-relaxed text-ink-200">{current.summary}</p>
          <ProjectTechStack techStack={current.techStack} />
          <ProjectScreenshots project={current} compact />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
        <button type="button" onClick={onBack} className="btn btn-ghost btn-sm mr-auto">
          <FiArrowLeft /> Ball Rack
        </button>
        <button type="button" onClick={() => onViewProject(current)} className="btn btn-ghost btn-sm">
          View Project <FiArrowRight />
        </button>
        <button type="button" onClick={() => onTakeShot(project)} className="btn btn-primary btn-sm">
          Take a Shot
        </button>
      </div>
    </ModalFrame>
  );
}

export function HotspotModal({ hotspot, portfolio, discoveredSecrets, shotsMade, onClose }) {
  const theme = useTheme();
  const { sound: soundEnabled } = useFx();

  if (!hotspot) return null;
  const { profile, skills = [], experiences = [], educations = [], certificates = [], posts = [] } = portfolio;

  const groupedSkills = skills.reduce((acc, skill) => {
    const cat = skill.category || 'Other';
    acc[cat] = acc[cat] || [];
    acc[cat].push(skill);
    return acc;
  }, {});

  return (
    <ModalFrame
      title={hotspot.title}
      subtitle={hotspot.subtitle}
      badge={hotspot.secret ? 'Hidden Court Detail Discovered' : 'Court Zone'}
      onClose={onClose}
    >
      {hotspot.id === 'about' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <img
              src={profile.avatar?.url ? avatarImage(profile.avatar.url) : DEFAULT_AVATAR}
              alt={profile.name}
              className="size-20 rounded-2xl border border-white/15 object-cover"
            />
            <div>
              <h3 className="font-display text-xl font-bold text-ink-100">{profile.name}</h3>
              <p className="text-sm text-accent">{profile.headline}</p>
              {profile.openToWork && (
                <span className="mt-1.5 inline-block rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                  Open to opportunities
                </span>
              )}
            </div>
          </div>
          {profile.bio && (
            <div className="prose prose-invert max-w-none text-sm text-ink-200">
              <Markdown text={profile.bio} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            {profile.resume?.url && (
              <a href={profile.resume.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
                <FiFileText /> View Resume
              </a>
            )}
            <SocialLinks socials={profile.socials} email={profile.email} />
          </div>
        </div>
      )}

      {hotspot.id === 'skills' && (
        <div className="space-y-4">
          {Object.entries(groupedSkills).map(([category, items]) => (
            <div key={category}>
              <h3 className="mb-2 text-xs font-semibold tracking-wider text-ink-400 uppercase">{category}</h3>
              <ul className="flex flex-wrap gap-2">
                {items.map((skill) => (
                  <li key={skill._id || skill.name} className="chip">
                    <TechIcon name={skill.name} className="size-4 text-accent" />
                    {skill.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {hotspot.id === 'journey' && (
        <div className="space-y-6">
          {experiences.length > 0 && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-accent">
                <FiBriefcase /> Experience
              </h3>
              {experiences.map((exp) => (
                <div key={exp._id || exp.role} className="glass p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink-100">{exp.role}</p>
                    <span className="text-xs text-ink-400">{formatDateRange(exp.startDate, exp.endDate)}</span>
                  </div>
                  <p className="text-xs text-accent">
                    {exp.organization} · {exp.type}
                  </p>
                  {exp.points?.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-ink-300">
                      {exp.points.map((pt, i) => (
                        <li key={i}>{pt}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}

          {educations.length > 0 && (
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-accent">
                <FiBookOpen /> Education
              </h3>
              {educations.map((edu) => (
                <div key={edu._id || edu.institution} className="glass p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-semibold text-ink-100">{edu.degree}</p>
                    <span className="text-xs text-ink-400">{formatYearRange(edu.startYear, edu.endYear)}</span>
                  </div>
                  <p className="text-xs text-ink-300">{edu.institution}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {hotspot.id === 'certificates' && (
        <div className="space-y-3">
          {certificates.length > 0 ? (
            certificates.map((cert) => (
              <div key={cert._id || cert.title} className="glass flex items-center justify-between gap-3 p-4">
                <div>
                  <p className="flex items-center gap-2 font-semibold text-ink-100">
                    <FiAward className="text-accent" /> {cert.title}
                  </p>
                  <p className="text-xs text-ink-300">
                    {cert.issuer} {cert.date ? `· ${formatDay(cert.date)}` : ''}
                  </p>
                </div>
                {cert.credentialUrl && (
                  <a href={cert.credentialUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                    Verify <FiExternalLink />
                  </a>
                )}
              </div>
            ))
          ) : (
            <p className="text-sm text-ink-300">
              No certificates added yet—you can add certifications anytime in the <code className="text-accent">/admin</code> dashboard and they will appear in this Trophy Case!
            </p>
          )}
        </div>
      )}

      {hotspot.id === 'jumbotron' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="glass p-3">
              <p className="text-xs text-ink-400">Court Buckets</p>
              <p className="mt-1 font-display text-2xl font-bold text-amber-400">{shotsMade}</p>
            </div>
            <div className="glass p-3">
              <p className="text-xs text-ink-400">Secrets Found</p>
              <p className="mt-1 font-display text-2xl font-bold text-sea">{discoveredSecrets.length} / 4</p>
            </div>
            <div className="glass col-span-2 flex items-center p-3 sm:col-span-1">
              <LiveBadge />
            </div>
          </div>
          {profile.socials?.github && <GitHubStats />}
        </div>
      )}

      {hotspot.id === 'press' && (
        <div className="space-y-6">
          {posts.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-accent">Latest Writing</h3>
                <TransitionLink to="/blog" className="text-xs font-medium text-ink-300 hover:text-accent">
                  All posts →
                </TransitionLink>
              </div>
              {posts.map((post) => (
                <TransitionLink key={post._id || post.slug} to={`/blog/${post.slug}`} className="glass block p-3.5 transition hover:border-accent/50">
                  <p className="font-semibold text-ink-100">{post.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-ink-300">{post.summary}</p>
                </TransitionLink>
              ))}
            </div>
          )}
          <div>
            <h3 className="mb-3 text-sm font-semibold text-accent">Send a Direct Message</h3>
            <ContactForm />
          </div>
        </div>
      )}

      {hotspot.id === 'secret-stanchion' && (
        <div className="space-y-3 text-sm leading-relaxed text-ink-200">
          <p>
            Behind the stanchion sits Aman&apos;s engineering philosophy: <strong>build end-to-end systems you can actually ship</strong>.
          </p>
          <p>
            Every project in this arena—whether a Java POSIX shell, a Python MDP trading environment, or a MERN campus marketplace—focuses on clean data validation, modular APIs, and responsive user experience.
          </p>
        </div>
      )}

      {hotspot.id === 'secret-corner-3' && (
        <div className="space-y-3 text-sm leading-relaxed text-ink-200">
          <p>
            From the deep corner three: Aman works across <strong>Java + Spring Boot</strong>, <strong>MERN Stack</strong>, and <strong>Python + Flask</strong>.
          </p>
          <p>
            Building <code className="text-accent">java_unix_shell</code> taught low-level process control and command parsing, while <code className="text-accent">CampusSwap</code> &amp; <code className="text-accent">ShopKart</code> sharpened full-stack auth, payments, and database design.
          </p>
        </div>
      )}

      {hotspot.id === 'secret-dj-booth' && (
        <div className="space-y-4">
          <p className="text-sm text-ink-200">Customize the arena atmosphere right from the courtside DJ booth:</p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => fx.set({ sound: !soundEnabled })}
              className="btn btn-primary"
            >
              {soundEnabled ? <FiVolume2 /> : <FiVolumeX />}
              {soundEnabled ? 'Court Sound FX: ON' : 'Turn On Court Sound FX'}
            </button>
            <button
              type="button"
              onClick={(event) => {
                const box = event.currentTarget.getBoundingClientRect();
                toggleTheme({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
              }}
              className="btn btn-ghost"
            >
              {theme === 'day' ? <FiMoon /> : <FiSun />}
              Switch to {theme === 'day' ? 'Midnight Arena' : 'Daylight Court'}
            </button>
          </div>
        </div>
      )}

      {hotspot.id === 'secret-locker' && (
        <div className="space-y-4">
          <p className="text-sm text-ink-200">
            You found the secret locker! Launch the retro terminal or boot straight into <strong>AmanOS</strong> (the full desktop operating system version of this portfolio):
          </p>
          <div className="flex flex-wrap gap-3">
            <TransitionLink to="/os" className="btn btn-primary">
              <FiMonitor /> Boot AmanOS
            </TransitionLink>
            <button
              type="button"
              onClick={() => {
                onClose();
                ui.openTerminal();
              }}
              className="btn btn-ghost"
            >
              <FiTerminal /> Open Terminal (`)
            </button>
          </div>
        </div>
      )}
    </ModalFrame>
  );
}
