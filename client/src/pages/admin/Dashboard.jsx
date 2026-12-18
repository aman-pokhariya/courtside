import { useQuery } from '@tanstack/react-query';
import { createElement } from 'react';
import { FiArrowRight, FiCheckCircle, FiCircle, FiExternalLink, FiInfo, FiUser, FiXCircle } from 'react-icons/fi';
import { Link } from 'react-router';
import { adminApi } from '../../api/admin.js';
import { useMe } from '../../hooks/useAuth.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { compactNumber } from '../../lib/format.js';
import AdminPageHeader from './components/AdminPageHeader.jsx';
import { ErrorBox } from './components/AdminStates.jsx';
import TopViewed from './components/TopViewed.jsx';
import VisitsChart from './components/VisitsChart.jsx';
import { RESOURCE_KEYS, RESOURCES } from './resources.js';

// ok: true (green tick), false (red cross) or 'optional' (an "i", for extras you can skip).
function SetupRow({ ok, label, help }) {
  const icon = ok === true ? <FiCheckCircle className="mt-0.5 shrink-0 text-sea" /> : ok === 'optional' ? <FiInfo className="mt-0.5 shrink-0 text-ink-400" /> : <FiXCircle className="mt-0.5 shrink-0 text-coral" />;
  return (
    <li className="flex items-start gap-3">
      {icon}
      <div>
        <p className="text-sm text-ink-100">{label}</p>
        {ok !== true && help && <p className="text-xs text-ink-400">{help}</p>}
      </div>
    </li>
  );
}

// A stat tile: label first, then the number, in the page's normal font.
function Stat({ label, value, note }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-sm text-ink-300">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink-100">{value}</p>
      {note && <p className="text-xs text-ink-400">{note}</p>}
    </div>
  );
}

function Analytics({ analytics }) {
  const last30 = analytics.visitsByDay.reduce((total, day) => total + day.visits, 0);
  return (
    <section className="glass mt-8 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-ink-100">Visitors</h2>
          <p className="mt-1 text-sm text-ink-400">Anonymous counts only: no IP addresses, no cookies, nothing about who visited.</p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[auto_1fr]">
        {/* The one big number this page leads with */}
        <div>
          <p className="text-sm text-ink-300">Visits, last 30 days</p>
          <p className="text-6xl font-semibold text-ink-100">{compactNumber(last30)}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Stat label="On the site now" value={analytics.liveVisitors} />
            <Stat label="All-time visits" value={compactNumber(analytics.totalVisits)} />
            <Stat label="Project views" value={compactNumber(analytics.projectViews)} />
            <Stat label="Post views" value={compactNumber(analytics.postViews)} />
            <Stat label="AI questions today" value={analytics.chatMessagesToday} note={`limit ${analytics.chatDailyLimit} a day`} />
          </div>
        </div>
        <div className="min-w-0 space-y-8">
          <VisitsChart days={analytics.visitsByDay} />
          <div className="grid gap-6 sm:grid-cols-2">
            <TopViewed title="Most viewed projects" items={analytics.topProjects} linkPrefix="/projects" emptyText="No project views yet." />
            <TopViewed title="Most read posts" items={analytics.topPosts} linkPrefix="/blog" emptyText="No post views yet." />
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Dashboard() {
  usePageTitle('Overview | Dashboard');
  const { data: admin } = useMe();
  // Refreshes every 30 seconds while open, so "on the site now" stays current.
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: adminApi.stats, refetchInterval: 30_000 });
  const profile = useQuery({ queryKey: ['admin', 'profile'], queryFn: adminApi.getProfile });

  const counts = stats.data?.counts;
  const setup = stats.data?.setup;

  // Friendly to-do list for a brand-new portfolio.
  const checklist = [
    { done: Boolean(profile.data), label: 'Fill in your profile', to: '/admin/profile' },
    { done: Boolean(profile.data?.avatar), label: 'Upload a profile photo', to: '/admin/profile' },
    { done: Boolean(profile.data?.resume), label: 'Upload your resume', to: '/admin/profile' },
    { done: counts?.projects > 0, label: 'Add a project', to: '/admin/projects/new' },
    { done: counts?.educations > 0, label: 'Add your education', to: '/admin/educations/new' },
    { done: counts?.skills >= 5, label: 'List at least five skills', to: '/admin/skills' },
    { done: counts?.posts - counts?.draftPosts > 0, label: 'Publish your first blog post', to: '/admin/posts' },
    { done: Boolean(setup?.twoFactor), label: 'Turn on two-factor login', to: '/admin/security' },
  ];
  const doneCount = checklist.filter((item) => item.done).length;

  return (
    <div>
      <AdminPageHeader
        title="Welcome back"
        description={admin?.email ? `Logged in as ${admin.email}. Everything you change here shows up on your public site.` : undefined}
        action={
          <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
            <FiExternalLink /> View live site
          </a>
        }
      />

      {stats.isError ? (
        <ErrorBox error={stats.error} onRetry={stats.refetch} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Link to="/admin/profile" className="glass group col-span-2 p-5 transition hover:border-accent/50">
            <FiUser className="size-5 text-accent" />
            <p className="mt-4 font-display text-lg font-semibold text-ink-100">Profile</p>
            <p className="text-sm text-ink-400">{profile.data ? 'Name, bio, photo, resume and links' : 'Not created yet'}</p>
          </Link>
          {RESOURCE_KEYS.map((key) => (
            <Link key={key} to={`/admin/${key}`} className="glass group p-5 transition hover:border-accent/50">
              <div className="flex items-center justify-between">
                {createElement(RESOURCES[key].icon, { className: 'size-5 text-accent', 'aria-hidden': true })}
                <FiArrowRight className="text-ink-500 transition group-hover:translate-x-1 group-hover:text-accent" />
              </div>
              <p className="mt-4 font-display text-2xl font-bold text-ink-100 sm:text-3xl">{counts ? counts[key] : '–'}</p>
              <p className="text-sm text-ink-400">
                {RESOURCES[key].label}
                {key === 'projects' && counts?.hiddenProjects > 0 && ` (${counts.hiddenProjects} hidden)`}
                {key === 'posts' && counts?.draftPosts > 0 && ` (${counts.draftPosts} drafts)`}
              </p>
            </Link>
          ))}
        </div>
      )}

      {stats.data?.analytics && <Analytics analytics={stats.data.analytics} />}

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <section className="glass p-6">
          <h2 className="font-display text-lg font-semibold text-ink-100">Getting started</h2>
          <p className="mt-1 text-sm text-ink-400">
            {doneCount} of {checklist.length} done
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
          </div>
          <ul className="mt-5 space-y-3">
            {checklist.map((item) => (
              <li key={item.label}>
                <Link to={item.to} className="flex items-center gap-3 text-sm text-ink-200 hover:text-accent">
                  {item.done ? <FiCheckCircle className="shrink-0 text-sea" /> : <FiCircle className="shrink-0 text-ink-500" />}
                  <span className={item.done ? 'text-ink-400 line-through' : ''}>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="glass p-6">
          <h2 className="font-display text-lg font-semibold text-ink-100">Setup status</h2>
          <p className="mt-1 text-sm text-ink-400">Services this site uses, read from the server&apos;s settings.</p>
          <ul className="mt-5 space-y-4">
            <SetupRow ok={stats.isSuccess} label="Database (MongoDB Atlas)" help="The dashboard can't reach the database." />
            <SetupRow ok={Boolean(setup?.uploads)} label="Image and resume uploads (Cloudinary)" help="Add your Cloudinary keys to the server settings. See guide Part 9." />
            <SetupRow ok={Boolean(setup?.contactEmail)} label="Contact form emails (Resend)" help="Add RESEND_API_KEY and CONTACT_TO_EMAIL to the server settings. See guide Part 9." />
            <SetupRow
              ok={Boolean(setup?.chat)}
              label={setup?.chat ? `AI chat (${setup.chatModel})` : 'AI chat (Anthropic)'}
              help="Add ANTHROPIC_API_KEY to the server settings to switch on the chat. See guide Part 16."
            />
            <SetupRow
              ok={setup?.githubUsername ? (setup.githubToken ? true : 'optional') : false}
              label={setup?.githubUsername ? `GitHub stats for @${setup.githubUsername}` : 'GitHub stats'}
              help={setup?.githubUsername ? 'Optional: add GITHUB_TOKEN for the contribution graph. See guide Part 15.' : 'Add your GitHub link in Profile. See guide Part 15.'}
            />
            <SetupRow ok={Boolean(setup?.twoFactor)} label="Two-factor login" help="Strongly recommended. Turn it on in Security. See guide Part 18." />
          </ul>
        </section>
      </div>
    </div>
  );
}
