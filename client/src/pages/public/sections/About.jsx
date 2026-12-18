// The About section as a "bento grid" (Part 11): tiles of different sizes that
// fit together like the compartments of a bento lunch box.
import { BsStars } from 'react-icons/bs';
import { FiArrowUpRight, FiBookOpen, FiCopy, FiMapPin, FiMonitor, FiTerminal } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { Link } from 'react-router';
import Markdown from '../../../components/LazyMarkdown.jsx';
import Reveal from '../../../components/Reveal.jsx';
import { CountUp } from '../../../features/fx/TextFx.jsx';
import TechIcon from '../../../components/TechIcon.jsx';
import { useLiveVisitors } from '../../../features/live/LiveBadge.jsx';
import { DEFAULT_AVATAR } from '../../../lib/constants.js';
import { avatarImage } from '../../../lib/images.js';
import { ui } from '../../../lib/uiStore.js';
import SectionHeading from '../components/SectionHeading.jsx';

const tile = 'glass relative overflow-hidden p-5 sm:p-6';
const tileLabel = 'text-xs font-medium tracking-wider text-ink-400 uppercase';

function PhotoTile({ profile }) {
  const src = profile.avatar?.url ? avatarImage(profile.avatar.url) : DEFAULT_AVATAR;
  return (
    <Reveal variant="zoom" className={`${tile} min-h-80 p-0 sm:p-0 lg:row-span-2`} data-spotlight>
      <img src={src} alt={`Portrait of ${profile.name}`} loading="lazy" className="absolute inset-0 size-full object-cover object-[50%_20%]" />
      <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-5">
        <p className="font-display text-xl font-semibold text-[#f5f1ea]">{profile.name}</p>
        {profile.pronouns && <p className="text-sm text-[#d9d2c7]">{profile.pronouns}</p>}
        {profile.location && (
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-[#d9d2c7]">
            <FiMapPin className="text-[#ffc94d]" /> {profile.location}
          </p>
        )}
      </div>
    </Reveal>
  );
}

function StatusTile({ openToWork }) {
  return (
    <Reveal variant="zoom" delay={80} className={tile} data-spotlight>
      <p className={tileLabel}>Status</p>
      <p className="mt-3 flex items-center gap-2.5 font-display text-lg font-semibold text-ink-100">
        <span className="relative flex size-2.5" aria-hidden="true">
          <span className={`absolute inline-flex size-full animate-ping rounded-full opacity-75 ${openToWork ? 'bg-sea' : 'bg-accent'}`} />
          <span className={`relative inline-flex size-2.5 rounded-full ${openToWork ? 'bg-sea' : 'bg-accent'}`} />
        </span>
        {openToWork ? 'Open to work' : 'Learning and building'}
      </p>
      <p className="mt-1.5 text-sm text-ink-300">{openToWork ? 'Internships and projects welcome.' : 'Always up for a good project.'}</p>
    </Reveal>
  );
}

function LiveTile() {
  const count = useLiveVisitors();
  return (
    <Reveal variant="zoom" delay={120} className={tile} data-spotlight>
      <p className={tileLabel}>Right now</p>
      {count === null ? (
        <p className="mt-3 text-sm text-ink-300">Counting visitors… the server may be waking up.</p>
      ) : (
        <>
          <p className="mt-2 text-4xl font-semibold text-ink-100">{count}</p>
          <p className="text-sm text-ink-300">{count === 1 ? 'person on this site now' : 'people on this site now'}</p>
        </>
      )}
      <p className="mt-2 text-xs text-ink-400">No cookies, nothing stored.</p>
    </Reveal>
  );
}

function StatsTile({ portfolio, className }) {
  const stats = [
    ['Projects', portfolio.projects.length],
    ['Skills', portfolio.skills.length],
    ['Certificates', portfolio.certificates.length],
    ['Blog posts', portfolio.postCount ?? 0],
  ].filter(([, value]) => value > 0);
  return (
    <Reveal variant="blur" delay={80} className={`${tile} ${className}`} data-spotlight>
      <p className={tileLabel}>In numbers</p>
      <dl className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-ink-300">{label}</dt>
            <dd className="text-3xl font-semibold text-ink-100">
              <CountUp value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </Reveal>
  );
}

function EducationTile({ education }) {
  return (
    <Reveal variant="blur" className={`${tile} sm:col-span-2`} data-spotlight>
      <p className={tileLabel}>Studying</p>
      <div className="mt-3 flex gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <FiBookOpen aria-hidden="true" />
        </span>
        <div>
          <p className="font-display text-lg font-semibold text-ink-100">{education.degree}</p>
          <p className="text-sm text-ink-300">
            {education.institution} · {education.startYear} – {education.endYear ?? 'Present'}
          </p>
        </div>
      </div>
    </Reveal>
  );
}

function ActionTile({ icon: Icon, title, text, onClick, to, delay = 0, span = '' }) {
  const inner = (
    <>
      <span className="grid size-10 place-items-center rounded-xl bg-accent/10 text-accent">
        <Icon aria-hidden="true" />
      </span>
      <p className="mt-4 font-display font-semibold text-ink-100">{title}</p>
      <p className="mt-1 text-sm text-ink-300">{text}</p>
      <FiArrowUpRight className="absolute top-5 right-5 text-ink-500 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent" />
    </>
  );
  const className = `${tile} group block h-full w-full text-left transition hover:border-accent/50`;
  return (
    <Reveal variant="zoom" delay={delay} className={span}>
      {to ? (
        <Link to={to} className={className} data-tilt data-spotlight>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={className} data-tilt data-spotlight>
          {inner}
        </button>
      )}
    </Reveal>
  );
}

function SkillStrip({ skills }) {
  // The list is drawn twice side by side, and the strip slides left by exactly
  // one copy, so the loop has no visible jump.
  const items = skills.slice(0, 16);
  return (
    <Reveal className={`${tile} p-0 sm:col-span-2 sm:p-0 lg:col-span-4`}>
      <div className="group flex overflow-hidden py-4 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
        {[0, 1].map((copy) => (
          <ul
            key={copy}
            aria-hidden={copy === 1}
            className="flex shrink-0 animate-[marquee_40s_linear_infinite] gap-3 pr-3 group-hover:[animation-play-state:paused]"
          >
            {items.map((skill) => (
              <li key={skill._id} className="chip px-3.5 py-1.5 text-sm whitespace-nowrap">
                <TechIcon name={skill.name} className="size-4 text-accent" />
                {skill.name}
              </li>
            ))}
          </ul>
        ))}
      </div>
    </Reveal>
  );
}

export default function About({ portfolio }) {
  const { profile, educations, skills, features } = portfolio;
  const firstName = profile.name.split(' ')[0];

  const copyEmail = () =>
    navigator.clipboard
      ?.writeText(profile.email)
      .then(() => toast.success('Email copied'))
      .catch(() => toast.error('Could not copy. The address is ' + profile.email));

  const actions = [
    features?.chat && { icon: BsStars, title: 'Ask the AI', text: `Questions about ${firstName}'s work, answered instantly.`, onClick: () => ui.openChat() },
    { icon: FiTerminal, title: 'Use the terminal', text: 'Explore this site by typing commands.', onClick: ui.openTerminal },
    { icon: FiMonitor, title: 'Boot AmanOS', text: 'This portfolio as a desktop, with windows.', to: '/os' },
    profile.email && { icon: FiCopy, title: 'Copy my email', text: profile.email, onClick: copyEmail },
  ].filter(Boolean);
  // The action tiles share one row of 4 on large screens (2 on small ones). With
  // fewer than 4, the first tiles get wider, so the row never has a hole.
  const actionSpans = {
    1: ['sm:col-span-2 lg:col-span-4'],
    2: ['lg:col-span-2', 'lg:col-span-2'],
    3: ['sm:col-span-2', '', ''],
    4: ['', '', '', ''],
  }[actions.length];

  return (
    <section id="about" className="container-page py-20 sm:py-24">
      <SectionHeading eyebrow="About" title="A little about me" />
      {/* dense packing lets small tiles fill holes left by big ones */}
      <div className="grid grid-flow-dense gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <PhotoTile profile={profile} />

        <Reveal variant="blur" delay={60} className={`${tile} sm:col-span-2 lg:row-span-2`} data-spotlight>
          <p className={tileLabel}>Hello</p>
          <div className="mt-3">{profile.bio ? <Markdown>{profile.bio}</Markdown> : <p className="text-ink-400">No bio yet.</p>}</div>
        </Reveal>

        <StatusTile openToWork={profile.openToWork} />
        <LiveTile />

        {educations[0] && <EducationTile education={educations[0]} />}
        <StatsTile portfolio={portfolio} className={educations[0] ? 'sm:col-span-2' : 'sm:col-span-2 lg:col-span-4'} />

        {actions.map((action, index) => (
          <ActionTile key={action.title} {...action} delay={index * 60} span={actionSpans[index]} />
        ))}

        {skills.length > 0 && <SkillStrip skills={skills} />}
      </div>
    </section>
  );
}
