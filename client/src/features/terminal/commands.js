// Every command the terminal understands (Part 14).
//
// The "files" are made up from your portfolio data, so `ls projects` lists your
// real projects and `cat about.md` prints your real bio. A command returns the
// lines to print. A line is a string, or a list of pieces like
// { text: 'React', tone: 'accent' } or { text: 'GitHub', href: 'https://...' }.
import { askChat, fetchGithub } from '../../api/public.js';
import { getErrorMessage } from '../../api/client.js';
import { getTheme, setTheme } from '../../lib/theme.js';
import { ui } from '../../lib/uiStore.js';
import { launchConfetti } from '../fx/confetti.js';
import { fx } from '../fx/fxStore.js';
import { getLiveCount } from '../live/liveSocket.js';

const SECTIONS = ['about', 'skills', 'projects', 'github', 'writing', 'journey', 'certificates', 'contact'];
const SOCIAL_NAMES = ['github', 'linkedin', 'leetcode', 'x', 'instagram', 'website'];

const tone = (text, kind) => ({ text, tone: kind });
const link = (text, href) => ({ text, href });
const plain = (markdown = '') =>
  markdown
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') // [text](url) becomes text
    .replace(/[*_`#>]/g, '')
    .split('\n')
    .map((line) => line.trimEnd());

// ---------- the pretend file system ----------

function tree(portfolio) {
  const { profile, projects = [], posts = [] } = portfolio ?? {};
  const files = {
    '~': ['about.md', 'skills.txt', 'contact.txt', ...(profile?.resume?.url ? ['resume.pdf'] : []), 'projects/', ...(posts.length ? ['blog/'] : [])],
    '~/projects': projects.map((project) => `${project.slug}.md`),
    '~/blog': posts.map((post) => `${post.slug}.md`),
  };
  return files;
}

function resolvePath(cwd, input = '') {
  const parts = (input.startsWith('~') ? input : `${cwd}/${input}`).split('/').filter(Boolean);
  const stack = [];
  for (const part of parts) {
    if (part === '.' || part === '~') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return ['~', ...stack].join('/');
}

// ---------- what each file contains ----------

function fileContents(path, portfolio) {
  const { profile, projects = [], skills = [], posts = [] } = portfolio ?? {};
  const name = path.split('/').at(-1);

  if (path === '~/about.md') {
    return [
      [tone(profile?.name ?? 'Unknown', 'accent'), profile?.pronouns ? tone(` (${profile.pronouns})`, 'muted') : ''],
      profile?.headline ?? '',
      '',
      ...plain(profile?.bio),
    ];
  }
  if (path === '~/skills.txt') {
    const byCategory = {};
    for (const skill of skills) (byCategory[skill.category] ??= []).push(skill.name);
    return Object.entries(byCategory).map(([category, names]) => [tone(`${category.padEnd(10)} `, 'accent'), names.join(', ')]);
  }
  if (path === '~/contact.txt') {
    const lines = [];
    if (profile?.email) lines.push([tone('email     ', 'accent'), link(profile.email, `mailto:${profile.email}`)]);
    for (const site of SOCIAL_NAMES) {
      if (profile?.socials?.[site]) lines.push([tone(site.padEnd(10), 'accent'), link(profile.socials[site], profile.socials[site])]);
    }
    lines.push('', tone("Or type 'sudo hire me' ;)", 'muted'));
    return lines;
  }
  if (path === '~/resume.pdf') return [tone("resume.pdf is a PDF, not text. Type 'open resume.pdf' to view it.", 'muted')];

  const project = path.startsWith('~/projects/') && projects.find((item) => `${item.slug}.md` === name);
  if (project) {
    return [
      tone(project.title, 'accent'),
      project.summary,
      project.techStack?.length ? [tone('tech  ', 'muted'), project.techStack.join(', ')] : '',
      project.liveUrl ? [tone('live  ', 'muted'), link(project.liveUrl, project.liveUrl)] : '',
      project.githubUrl ? [tone('code  ', 'muted'), link(project.githubUrl, project.githubUrl)] : '',
      tone(`Type 'open ${project.slug}' for the full write-up.`, 'muted'),
    ].filter((line) => line !== '');
  }
  const post = path.startsWith('~/blog/') && posts.find((item) => `${item.slug}.md` === name);
  if (post) return [tone(post.title, 'accent'), post.summary, tone(`Type 'open ${post.slug}' to read it.`, 'muted')];
  return null;
}

// ---------- open: pages, links and files ----------

function openTarget(target = '', ctx) {
  const { profile, projects = [], posts = [] } = ctx.portfolio ?? {};
  const key = target.replace(/^(\.\/|~\/)/, '').replace(/\/$/, '').replace(/\.md$/, '').toLowerCase();
  const slug = key.split('/').at(-1);

  if (key === 'resume' || key === 'resume.pdf') {
    if (!profile?.resume?.url) return ['No resume has been uploaded yet.'];
    window.open(profile.resume.url, '_blank', 'noopener');
    return ['Opening the resume in a new tab…'];
  }
  if (SOCIAL_NAMES.includes(key)) {
    const url = profile?.socials?.[key];
    if (!url) return [`No ${key} link on this profile.`];
    window.open(url, '_blank', 'noopener');
    return [`Opening ${key}…`];
  }
  const project = projects.find((item) => item.slug === slug);
  if (project) return ctx.go(`/projects/${project.slug}`, `Opening ${project.title}…`);
  const post = posts.find((item) => item.slug === slug);
  if (post) return ctx.go(`/blog/${post.slug}`, `Opening "${post.title}"…`);
  if (SECTIONS.includes(key)) return ctx.go(`/#${key}`, `Going to ${key}…`);
  if (key === 'blog') return ctx.go('/blog', 'Opening the blog…');
  if (['home', '', '~'].includes(key)) return ctx.go('/', 'Going home…');
  if (key === 'os' || key === 'amanos') return ctx.go('/os', 'Booting AmanOS…');
  return [tone(`open: nothing called "${target}". Try 'ls' to see what's here.`, 'error')];
}

// ---------- the commands ----------

export const COMMANDS = {
  help: {
    description: 'list every command',
    run: () => [
      tone('Things you can type:', 'muted'),
      ...Object.entries(COMMANDS)
        .filter(([, command]) => !command.hidden)
        .map(([name, command]) => [tone(name.padEnd(10), 'accent'), command.description]),
      '',
      tone('Tip: Tab completes names, ↑ and ↓ bring back earlier commands.', 'muted'),
    ],
  },
  ls: {
    description: 'list files (try: ls projects)',
    run: (args, ctx) => {
      const path = resolvePath(ctx.cwd, args[0] ?? '');
      const entries = tree(ctx.portfolio)[path];
      if (!entries) return [tone(`ls: ${args[0]}: no such folder`, 'error')];
      if (entries.length === 0) return [tone('(empty)', 'muted')];
      return [entries.map((entry, index) => [tone(entry, entry.endsWith('/') ? 'sea' : undefined), index < entries.length - 1 ? '   ' : '']).flat()];
    },
  },
  cd: {
    description: 'change folder',
    run: (args, ctx) => {
      const path = resolvePath(ctx.cwd, args[0] ?? '~');
      if (!tree(ctx.portfolio)[path]) return [tone(`cd: ${args[0]}: no such folder`, 'error')];
      ctx.setCwd(path);
      return [];
    },
  },
  pwd: { description: 'show the current folder', run: (args, ctx) => [ctx.cwd] },
  cat: {
    description: 'print a file (try: cat about.md)',
    run: (args, ctx) => {
      if (!args[0]) return [tone('cat: which file? Try: cat about.md', 'error')];
      return fileContents(resolvePath(ctx.cwd, args[0]), ctx.portfolio) ?? [tone(`cat: ${args[0]}: no such file`, 'error')];
    },
  },
  open: {
    description: 'open a project, post, section or link',
    run: (args, ctx) => (args[0] ? openTarget(args[0], ctx) : [tone('open: what should I open? Try: open github', 'error')]),
  },
  about: { description: 'who I am', run: (args, ctx) => fileContents('~/about.md', ctx.portfolio) },
  projects: {
    description: 'my projects',
    run: (args, ctx) =>
      (ctx.portfolio?.projects ?? []).map((project) => [tone(project.slug.padEnd(22), 'accent'), project.techStack?.slice(0, 4).join(', ') ?? '']),
  },
  skills: { description: 'tools I use', run: (args, ctx) => fileContents('~/skills.txt', ctx.portfolio) },
  blog: {
    description: 'my latest posts',
    run: (args, ctx) => {
      const posts = ctx.portfolio?.posts ?? [];
      if (posts.length === 0) return [tone('No posts yet.', 'muted')];
      return posts.map((post) => [tone(post.slug.padEnd(28), 'accent'), post.title]);
    },
  },
  contact: { description: 'how to reach me', run: (args, ctx) => fileContents('~/contact.txt', ctx.portfolio) },
  resume: { description: 'open my resume', run: (args, ctx) => openTarget('resume', ctx) },
  github: {
    description: 'my GitHub stats',
    run: async () => {
      const stats = await fetchGithub();
      if (!stats) return [tone('No GitHub link on this profile yet.', 'muted')];
      return [
        [tone('user      ', 'accent'), link(stats.username, stats.profileUrl)],
        [tone('repos     ', 'accent'), String(stats.publicRepos)],
        [tone('stars     ', 'accent'), String(stats.totalStars)],
        [tone('followers ', 'accent'), String(stats.followers)],
        [tone('languages ', 'accent'), stats.languages.map((language) => `${language.name} ${language.percent}%`).join(', ')],
      ];
    },
  },
  ask: {
    description: 'ask the AI about me (try: ask what do you build?)',
    run: async (args, ctx) => {
      if (!ctx.portfolio?.features?.chat) return [tone("The AI chat isn't switched on for this site yet.", 'muted')];
      const question = args.join(' ').trim();
      if (!question) return [tone('ask: type a question after "ask".', 'error')];
      try {
        return plain(await askChat([{ role: 'user', content: question }]));
      } catch (error) {
        return [tone(getErrorMessage(error), 'error')];
      }
    },
  },
  visitors: {
    description: 'how many people are here right now',
    run: () => {
      const count = getLiveCount();
      if (count === null) return [tone("The live counter isn't connected right now.", 'muted')];
      return [[tone(String(count), 'sea'), count === 1 ? ' person is here right now: just you!' : ' people are here right now, including you.']];
    },
  },
  theme: {
    description: 'switch theme (theme day, theme night)',
    run: (args) => {
      const wanted = args[0] ?? (getTheme() === 'day' ? 'night' : 'day');
      if (!['day', 'night'].includes(wanted)) return [tone('theme: choose day or night', 'error')];
      setTheme(wanted);
      return [`Switched to the ${wanted} theme.`];
    },
  },
  neofetch: {
    description: 'system info, with a sunset',
    run: (args, ctx) => {
      const { profile, projects = [], skills = [], posts = [] } = ctx.portfolio ?? {};
      const art = ['      \\   |   /    ', "    '-.;;;;;.-'    ", '  -==;;;;;;;;;==-  ', '  ~~~~~~~~~~~~~~~  ', '   ~~~~~~~~~~~~~   ', '     ~~~~~~~~~     ', '                   '];
      const info = [
        [tone(`visitor@${(profile?.name ?? 'portfolio').split(' ')[0].toLowerCase()}`, 'accent')],
        ['-----------------'],
        [tone('OS:       ', 'accent'), 'AmanOS, web edition'],
        [tone('Stack:    ', 'accent'), 'MongoDB, Express, React, Node.js'],
        [tone('Projects: ', 'accent'), String(projects.length)],
        [tone('Skills:   ', 'accent'), String(skills.length)],
        [tone('Posts:    ', 'accent'), String(posts.length)],
        [tone('Theme:    ', 'accent'), getTheme()],
      ];
      return info.map((line, index) => [tone(art[index] ?? ' '.repeat(19), 'coral'), ...line]);
    },
  },
  whoami: { description: 'who are you?', run: () => ['visitor. No account, no cookies, nothing about you is stored.'] },
  date: { description: 'the date and time', run: () => [new Date().toString()] },
  echo: { description: 'print some text', run: (args) => [args.join(' ')] },
  history: { description: 'commands you typed', run: (args, ctx) => ctx.history.map((line, index) => `${String(index + 1).padStart(3)}  ${line}`) },
  clear: { description: 'clear the screen', run: (args, ctx) => (ctx.clear(), []) },
  moon: { description: 'something fun', run: () => (ui.launchMoon(), ['🌙 Up it goes!']) },
  fx: {
    description: 'effects: fx crazy, fx calm, or just fx',
    run: (args) => {
      if (args[0] === 'crazy' || args[0] === 'calm') fx.set({ motion: args[0] });
      else if (args[0]) return [tone('fx: choose crazy or calm', 'error')];
      const settings = fx.get();
      const onOff = (value) => tone(value ? 'on' : 'off', value ? 'success' : 'muted');
      return [
        [tone('animations  ', 'accent'), tone(settings.calm ? 'calm' : 'crazy', settings.calm ? 'muted' : 'success'), settings.systemReduced ? tone('  (your device asks for reduced motion)', 'muted') : ''],
        [tone('smooth      ', 'accent'), onOff(settings.smooth && settings.crazy)],
        [tone('cursor      ', 'accent'), onOff(settings.cursor && settings.crazy)],
        [tone('sound       ', 'accent'), onOff(settings.sound)],
        [tone('ambience    ', 'accent'), onOff(settings.sound && settings.ambient)],
        tone("Change them with 'fx crazy', 'fx calm', 'sound on', 'sound off', or the ⚡ button.", 'muted'),
      ];
    },
  },
  sound: {
    description: 'sound effects (sound on, sound off)',
    run: (args) => {
      const on = args[0] !== 'off';
      fx.set({ sound: on });
      return [on ? 'Sound effects on. Try the ⚡ button for the sunset ambience.' : 'Sound effects off.'];
    },
  },
  party: {
    description: 'celebrate!',
    run: () => {
      if (fx.get().calm) return [tone("Animations are calm right now. Type 'fx crazy' first.", 'muted')];
      launchConfetti();
      return [tone('🎉 Party time!', 'success')];
    },
  },
  matrix: {
    description: 'enter the matrix',
    run: () => {
      if (fx.get().calm) return [tone("Animations are calm right now. Type 'fx crazy' first.", 'muted')];
      ui.startMatrix();
      return ['Wake up, visitor…'];
    },
  },
  os: { description: 'start AmanOS, the desktop version', run: (args, ctx) => openTarget('os', ctx) },
  exit: { description: 'close the terminal', run: (args, ctx) => (ctx.close(), []) },

  // Hidden extras, for people who explore.
  startx: { hidden: true, run: (args, ctx) => openTarget('os', ctx) },
  sudo: {
    hidden: true,
    run: (args, ctx) => {
      if (/^hire\b/.test(args.join(' '))) {
        return [tone('[sudo] Permission granted ✓', 'success'), ...ctx.go('/#contact', 'Opening the contact form…')];
      }
      return [tone('Nice try. This incident will not be reported (nothing here is stored).', 'muted')];
    },
  },
  rm: { hidden: true, run: () => [tone('rm: this portfolio is read-only for visitors. Your files are safe, and so are mine.', 'muted')] },
  vim: { hidden: true, run: () => [tone("You're stuck in vim now. Just kidding: type 'exit' to leave the terminal.", 'muted')] },
};

// Words Tab can complete for the word being typed.
export function completions(input, ctx) {
  const words = input.split(' ');
  if (words.length === 1) return Object.keys(COMMANDS).filter((name) => !COMMANDS[name].hidden);
  const files = Object.values(tree(ctx.portfolio)).flat();
  const slugs = [...(ctx.portfolio?.projects ?? []), ...(ctx.portfolio?.posts ?? [])].map((item) => item.slug);
  return [...new Set([...files, ...slugs, ...SECTIONS, ...SOCIAL_NAMES, 'resume', 'projects', 'blog'])];
}
