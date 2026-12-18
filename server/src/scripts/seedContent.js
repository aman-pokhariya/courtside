// Loads starter content into an empty database and adds missing catalog projects
// to existing portfolios. Edit published content from the dashboard.
//
//   npm run seed         adds starter content or appends missing projects
//   npm run seed:reset   deletes all content (not your admin account) and seeds again
import { connectDB, disconnectDB } from '../config/db.js';
import { Certificate } from '../models/Certificate.js';
import { Education } from '../models/Education.js';
import { Experience } from '../models/Experience.js';
import { Post } from '../models/Post.js';
import { Profile } from '../models/Profile.js';
import { Project } from '../models/Project.js';
import { Skill } from '../models/Skill.js';
import { slugify } from '../utils/slugify.js';
import { addMissingSeedProjects } from './addMissingSeedProjects.js';

const reset = process.argv.includes('--reset');

const profile = {
  name: 'Aman Pokhariya',
  headline: 'Full Stack Developer · Java & Spring Boot · MERN · Python & Flask',
  pronouns: '', // add yours in the dashboard if you like, like "she/her" or "he/him". The AI chat uses them
  roles: ['Full Stack Developer', 'Java & Spring Boot Builder', 'MERN Stack Engineer', 'Python & Flask Developer'],
  bio: [
    'My name is **Aman Pokhariya**, a full stack web developer and software builder experienced with **Java & Spring Boot**, the **MERN stack**, and **Python with Flask**.',
    'From building full-stack marketplaces and e-commerce platforms to POSIX shells in Java and Python simulation environments, I enjoy turning ideas into interactive web applications.',
    'Explore this interactive 3D basketball court to discover my story—or grab a graded basketball from the rack and sink a shot to open each project!',
  ].join('\n\n'),
  location: '',
  email: 'amanpokheriya@gmail.com',
  openToWork: false,
  avatar: null,
  resume: null,
  socials: {
    github: 'https://github.com/aman-pokhariya',
    linkedin: 'https://www.linkedin.com/in/aman-pokhariya-671104309',
    instagram: 'https://www.instagram.com/a.man_pokhariya',
    x: '',
    leetcode: '',
    website: '',
  },
};

const projects = [
  {
    title: 'CampusSwap',
    summary: 'Trusted college marketplace to buy, sell, rent, and swap gear with verified students using real-time chat and QR handover.',
    techStack: ['MongoDB', 'Express', 'React', 'Node.js', 'Tailwind CSS'],
    githubUrl: 'https://github.com/aman-pokhariya/CampusSwap',
    liveUrl: 'https://campus-swap-ivory.vercel.app',
    featured: true,
    ballTier: 5,
    ballPrice: 500,
    ballLabel: 'Championship 24K Gold',
    order: 1,
    description: `**CampusSwap** is a full-stack MERN marketplace built for college students to safely buy, sell, rent, or swap textbooks, cycles, lab gear, and hostel essentials.

## Highlights

- **Verified student community:** Trade within your own campus network with safe meetup spots.
- **Real-time negotiation:** Built-in chat and QR-code handover flow.
- **Full-stack MERN architecture:** React frontend deployed on Vercel backed by Express and MongoDB.`,
  },
  {
    title: 'MERN Portfolio & 3D Court',
    summary: 'Interactive 3D basketball-court portfolio backed by Express, MongoDB, a private 2FA dashboard, AI chat, and live visitor counts.',
    techStack: ['React', 'Three.js', 'Node.js', 'Express', 'MongoDB'],
    githubUrl: 'https://github.com/aman-pokhariya/courtside',
    liveUrl: '',
    featured: true,
    ballTier: 5,
    ballPrice: 500,
    ballLabel: 'Championship 24K Gold',
    order: 2,
    description: `This portfolio combines an interactive 3D basketball court experience with a full-stack MERN CMS.

## What's inside

- **3D Court World:** Free-roaming player, proximity-triggered hidden details, and a graded project basketball rack.
- **Private Dashboard:** Manage projects, ball grades, skills, experience, and blog posts behind JWT + optional TOTP 2FA.
- **Extras:** Live WebSocket visitor counter, AI chat assistant, terminal mode, and AmanOS.`,
  },
  {
    title: 'ShopKart',
    summary: 'Full-stack MERN e-commerce app with authentication, product search, wishlist, cart, Razorpay test checkout, and order history.',
    techStack: ['MongoDB', 'Express', 'React', 'Node.js', 'Razorpay'],
    githubUrl: 'https://github.com/aman-pokhariya/ShopKart',
    liveUrl: '',
    featured: true,
    ballTier: 4,
    ballPrice: 250,
    ballLabel: 'Wilson Official NBA',
    order: 3,
    description: `**ShopKart** is a multi-module MERN e-commerce application covering the full shopping lifecycle.

## Highlights

- **Customer auth & account:** Registration, login, wishlist, and persistent shopping cart.
- **Checkout flow:** Integrated Razorpay test payment gateway with MongoDB order history tracking.`,
  },
  {
    title: 'OpenEnv Market Intelligence',
    summary: 'High-fidelity Python & Docker Markov Decision Process environment simulating market dynamics for autonomous agents.',
    techStack: ['Python', 'Docker', 'RL / MDP'],
    githubUrl: 'https://github.com/aman-pokhariya/open-env-meta-me',
    liveUrl: '',
    featured: false,
    ballTier: 4,
    ballPrice: 250,
    ballLabel: 'Wilson Official NBA',
    order: 4,
    description: `A containerized Python environment (**open-env-meta-me**) modeling market dynamics as a Markov Decision Process (MDP) for autonomous financial agents.

## Highlights

- **Environment specification:** Structured state transitions, scoring tasks, and agent interaction loop.
- **Containerized setup:** Packaged with Docker for reproducible simulation runs.`,
  },
  {
    title: 'Java UNIX Shell',
    summary: 'POSIX-compliant UNIX shell built in Java capable of parsing commands, managing builtins, and running external programs.',
    techStack: ['Java', 'Shell', 'POSIX'],
    githubUrl: 'https://github.com/aman-pokhariya/java_unix_shell',
    liveUrl: '',
    featured: false,
    ballTier: 3,
    ballPrice: 120,
    ballLabel: 'Genuine Leather',
    order: 5,
    description: `A custom POSIX-compliant command-line shell implemented in **Java**.

## Highlights

- **Command execution:** Parses user input, resolves PATH executables, and spawns external OS processes.
- **Built-in commands:** Implements core shell builtins and I/O behavior from scratch.`,
  },
  {
    title: 'CodeBuddy',
    summary: 'Smart React code review and learning platform that helps beginner programmers spot mistakes with structured feedback.',
    techStack: ['React', 'JavaScript', 'CSS'],
    githubUrl: 'https://github.com/aman-pokhariya/CodeBuddy',
    liveUrl: '',
    featured: false,
    ballTier: 3,
    ballPrice: 120,
    ballLabel: 'Genuine Leather',
    order: 6,
    description: `**CodeBuddy** helps newer developers analyze code snippets, understand common pitfalls, and follow personalized improvement guidance.

## Highlights

- **Actionable code analysis:** Structured feedback rather than generic error dumps.
- **Learning workflows:** Built with React for responsive interactive review sessions.`,
  },
  {
    title: 'Smart Job Tracker',
    summary: 'React + Vite application to manage job applications, filter by company or status, and visualize progress analytics.',
    techStack: ['React', 'Vite', 'JavaScript', 'CSS'],
    githubUrl: 'https://github.com/aman-pokhariya/smart-job-tracker',
    liveUrl: '',
    featured: false,
    ballTier: 2,
    ballPrice: 45,
    ballLabel: 'Nivia Top Grip',
    order: 7,
    description: `A clean React + Vite dashboard to track job applications from wishlist to offer.

## Highlights

- **Status pipeline:** Add, edit, and filter applications by company, role, and stage.
- **Insights dashboard:** Key application metrics and progress charts.`,
  },
  {
    title: 'Community Blood Donor Finder',
    summary: 'React web application connecting users with blood donors filtered by blood group, city, and real-time availability.',
    techStack: ['React', 'JavaScript', 'HTML'],
    githubUrl: 'https://github.com/aman-pokhariya/Community-Blood-Donor-Finder',
    liveUrl: '',
    featured: false,
    ballTier: 2,
    ballPrice: 45,
    ballLabel: 'Nivia Top Grip',
    order: 8,
    description: `A React application built to quickly locate and connect with compatible blood donors across cities.

## Highlights

- **Fast filtering:** Filter donors by blood group, search by city, and sort by availability.
- **Core React patterns:** Clean state management, hooks, and conditional rendering.`,
  },
  {
    title: 'StudySphere',
    summary: 'Browser-based personal learning workspace in HTML, CSS, and JavaScript for organizing subject notes and attachments.',
    techStack: ['HTML', 'CSS', 'JavaScript'],
    githubUrl: 'https://github.com/aman-pokhariya/EndTerm-Project',
    liveUrl: '',
    featured: false,
    ballTier: 1,
    ballPrice: 15,
    ballLabel: 'Normal Rubber',
    order: 9,
    description: `**StudySphere** is a lightweight web-based study organizer built with vanilla HTML, CSS, and JavaScript using browser LocalStorage.

## Highlights

- **Subject organization:** Categorized notes for DSA, Maths, Web Dev, and Soft Skills.
- **Attachments:** Store PDFs, images, and profile preferences locally without a backend.`,
  },
  {
    title: 'Moon Animation',
    summary: 'Pure HTML and CSS orbital animation of the Moon revolving around the Earth using keyframe transforms.',
    techStack: ['HTML', 'CSS'],
    liveUrl: '/demos/moon.html',
    githubUrl: '',
    featured: false,
    ballTier: 1,
    ballPrice: 15,
    ballLabel: 'Normal Rubber',
    order: 10,
    description: `A small animation of the Moon revolving around the Earth, made with **only HTML and CSS** and no JavaScript at all.

## How it works

- The Earth and the Moon are \`div\` elements with \`radial-gradient\` backgrounds.
- CSS \`@keyframes\` spins the Moon smoothly in orbit.`,
  },
  {
    title: 'Activities Webpage',
    summary: 'A personal HTML practice page with an About Me section and footer.',
    techStack: ['HTML'],
    githubUrl: 'https://github.com/aman-pokhariya/Activities',
    featured: false,
    ballTier: 1,
    ballPrice: 15,
    ballLabel: 'Normal Rubber',
    order: 11,
    description: 'A small web development exercise from the **Activities** repository. The page in `activity/webpage/index.html` practices structuring a personal introduction and footer in HTML.',
  },
  {
    title: 'NotifyMe (BuildDay)',
    summary: 'A small browser Notifications API demo that requests permission and displays a custom message.',
    techStack: ['HTML', 'CSS', 'JavaScript'],
    githubUrl: 'https://github.com/aman-pokhariya/BuildDay',
    featured: false,
    ballTier: 1,
    ballPrice: 15,
    ballLabel: 'Normal Rubber',
    order: 12,
    description: 'A **BuildDay** prototype that explores local browser notifications. Visitors can enter a message, grant notification permission, and trigger a desktop notification in a supported browser.',
  },
];

const experiences = [
  {
    role: 'Independent Full-Stack Developer',
    organization: 'Personal & Portfolio Projects',
    type: 'Freelance',
    location: 'Remote',
    startDate: new Date('2025-01-01'),
    endDate: null,
    points: [
      'Built end-to-end web applications across the MERN stack (CampusSwap, ShopKart, MERN Portfolio) and Python/Flask backends.',
      'Designed REST APIs with Express, Spring Boot, and Flask featuring JWT/session auth, Zod validation, payment flows, and MongoDB persistence.',
      'Deployed production React + Vite frontends to Vercel and APIs to Render with responsive Tailwind CSS interfaces.',
    ],
  },
  {
    role: 'Java & Systems Builder',
    organization: 'Core Engineering & CLI Projects',
    type: 'Open source',
    location: 'Remote',
    startDate: new Date('2024-08-01'),
    endDate: null,
    points: [
      'Engineered a POSIX-compliant UNIX shell in Java (java_unix_shell) handling command tokenization, PATH lookup, builtins, and child process execution.',
      'Applied Java, Spring Boot, and object-oriented data structures & algorithms to build maintainable backend services.',
    ],
  },
  {
    role: 'Python & Tooling Developer',
    organization: 'Flask & Simulation Environments',
    type: 'Open source',
    location: 'Remote',
    startDate: new Date('2024-06-01'),
    endDate: null,
    points: [
      'Developed Python web backends with Flask and containerized simulation environments using Docker (open-env-meta-me).',
      'Modeled Markov Decision Process (MDP) loops, task scoring, and automated developer workflows.',
    ],
  },
];

// Saved as a draft: read it, change anything you like, then tick "Publish" in the dashboard.
const firstPost = {
  title: 'How I rebuilt my portfolio as a full stack app',
  summary: 'From three static HTML pages to a MERN app with a private dashboard, an AI chat and a live visitor counter. What I built, and what I learned.',
  tags: ['MERN', 'React', 'Node.js', 'Learning'],
  published: false,
  content: `My first portfolio was three static HTML pages on GitHub Pages. It worked, but every change meant editing HTML by hand. So I rebuilt it as a full stack application.

## The idea

- **Anyone can view everything** without signing up, and the site stores nothing about visitors.
- **Only I can edit**, through a private dashboard behind a login.

## What's inside

- **React** for the website and the dashboard, with React Router for pages and TanStack Query for loading data.
- **Express** for the API, with Zod checking every request before it touches the database.
- **MongoDB Atlas** for the content, through Mongoose models.
- **Login** with a bcrypt-hashed password, a JWT in an httpOnly cookie, and optional two-factor codes.
- **Extras:** a terminal you can type commands into, a command palette (press Ctrl+K), an AI chat that answers questions about my projects, a live visitor counter, and an OS-style desktop mode.

## What I learned

1. **Validate on the server.** The browser's checks are for convenience; the server's checks are for safety.
2. **Free hosting has limits.** Render's free server sleeps, so the CDN keeps a copy of the data to hide the wake-up time.
3. **Privacy can be a feature.** Counting views without tracking people was a fun design problem.

Thanks for reading! The [source code is on GitHub](https://github.com/aman-pokhariya/courtside).`,
};

const skills = [
  ['Java', 'Languages'],
  ['Python', 'Languages'],
  ['JavaScript', 'Languages'],
  ['C++', 'Languages'],
  ['React', 'Frontend'],
  ['Tailwind CSS', 'Frontend'],
  ['Three.js', 'Frontend'],
  ['HTML', 'Frontend'],
  ['CSS', 'Frontend'],
  ['Spring Boot', 'Backend'],
  ['Flask', 'Backend'],
  ['Node.js', 'Backend'],
  ['Express', 'Backend'],
  ['MongoDB', 'Database'],
  ['Docker', 'Tools'],
  ['Git', 'Tools'],
  ['GitHub', 'Tools'],
  ['VS Code', 'Tools'],
].map(([name, category], index) => ({ name, category, order: index + 1 }));

async function main() {
  const connected = await connectDB();
  if (!connected) {
    console.error('Add MONGODB_URI to server/.env first (guide Part 2).');
    process.exitCode = 1;
    return;
  }

  if (reset) {
    await Promise.all([Profile, Project, Skill, Experience, Education, Certificate, Post].map((Model) => Model.deleteMany({})));
    console.log('Deleted the existing content. Your admin account was not touched.');
  } else if (await Profile.exists({})) {
    const added = await addMissingSeedProjects(projects);
    console.log(added
      ? `Added ${added} missing ${added === 1 ? 'project' : 'projects'}. Existing content was preserved.`
      : 'All catalog projects already exist. No changes needed.');
    return;
  }

  await Profile.create(profile);
  const added = await addMissingSeedProjects(projects);
  await Skill.insertMany(skills);
  await Experience.insertMany(experiences);
  const words = firstPost.content.split(/\s+/).length;
  await Post.create({ ...firstPost, slug: slugify(firstPost.title), readingMinutes: Math.max(1, Math.round(words / 200)) });

  console.log(`Seeded 1 profile, ${added} projects, ${skills.length} skills, ${experiences.length} experiences and 1 draft blog post.`);
  console.log('Add education and certificates (or adjust ball grades) from the dashboard.');
}

main()
  .catch((error) => {
    console.error(`Seeding failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
