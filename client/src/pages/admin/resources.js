// One description per collection. The dashboard has a single list page and a
// single form page, and both read this config to know what to show.
// Add a field here (and in the server's model and Zod schema) and the form updates itself.
//
// Field types: text, email, url, number, month, textarea, markdown, list (one
// item per line), tags (comma separated), select, checkbox, image, file (PDF), date.
//
// reorderable: true lets you drag items into order (Part 12).
import { FiAward, FiBookOpen, FiBriefcase, FiCode, FiEdit3, FiFolder } from 'react-icons/fi';
import { BALL_TIERS, EXPERIENCE_TYPES, SKILL_CATEGORIES, getBallTierMeta } from '../../lib/constants.js';
import { formatDateRange, formatDay, formatMonthYear, formatYearRange } from '../../lib/format.js';

// "128 views", the private, anonymous count from Part 12.
const viewsBadge = (item) => ({ text: `${item.views ?? 0} ${item.views === 1 ? 'view' : 'views'}`, tone: 'muted' });

export const RESOURCES = {
  projects: {
    label: 'Projects',
    singular: 'project',
    icon: FiFolder,
    description: 'The cards on your home page. Drag them into the order you want. Each project also gets its own detail page.',
    reorderable: true,
    primary: (item) => item.title,
    secondary: (item) => item.summary,
    image: (item) => item.coverImage?.url,
    badges: (item) => {
      const ball = getBallTierMeta(item);
      return [
        !item.published && { text: 'Hidden', tone: 'muted' },
        item.featured && { text: 'Featured', tone: 'accent' },
        { text: `$${ball.price} · ${ball.label}`, tone: ball.tier >= 4 ? 'accent' : 'muted' },
        viewsBadge(item),
      ];
    },
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, placeholder: 'My awesome app' },
      {
        name: 'summary',
        label: 'Short summary',
        type: 'textarea',
        rows: 3,
        required: true,
        hint: 'One or two sentences for the project card (up to 300 characters).',
      },
      { name: 'techStack', label: 'Tech stack', type: 'tags', placeholder: 'React, Node.js, MongoDB', hint: 'Separate with commas.' },
      { name: 'coverImage', label: 'Cover image', type: 'image', hint: 'A screenshot works great. Wide (16:9) images look best.' },
      { name: 'liveUrl', label: 'Live demo link', type: 'url', placeholder: 'https://... or /demos/page.html' },
      { name: 'githubUrl', label: 'GitHub link', type: 'url', placeholder: 'https://github.com/...' },
      {
        name: 'description',
        label: 'Full write-up',
        type: 'markdown',
        rows: 14,
        hint: 'Shown on the project page. Markdown works: **bold**, - lists, ## headings, [links](https://...).',
      },
      { name: 'featured', label: 'Featured project', type: 'checkbox', hint: 'Featured projects get a badge and a bigger card.' },
      {
        name: 'ballTier',
        label: 'Basketball grade (1-5)',
        type: 'select',
        valueType: 'number',
        default: '2',
        options: BALL_TIERS.map((tier) => ({
          value: String(tier.tier),
          label: `Tier ${tier.tier} — ${tier.label} ($${tier.defaultPrice})`,
        })),
        hint: 'Cheaper balls represent starter builds; expensive balls represent flagship projects on the court rack.',
      },
      {
        name: 'ballPrice',
        label: 'Custom ball price ($)',
        type: 'number',
        placeholder: 'Leave empty for tier default',
        hint: 'Optional custom collector value displayed on the basketball rack.',
      },
      {
        name: 'ballLabel',
        label: 'Custom ball label',
        type: 'text',
        placeholder: 'e.g. Championship Edition',
        hint: 'Optional custom label overriding the default tier name.',
      },
      {
        name: 'published',
        label: 'Show on the website',
        type: 'checkbox',
        default: true,
        hint: 'Untick to hide it from visitors without deleting it.',
      },
      { name: 'order', label: 'Order', type: 'number', default: 0, hint: 'Lower numbers show first. Dragging items in the list sets this for you.' },
      {
        name: 'slug',
        label: 'URL name',
        type: 'text',
        placeholder: 'my-awesome-app',
        hint: 'Leave empty to create it from the title. Changing it changes the project link.',
      },
    ],
  },

  skills: {
    label: 'Skills',
    singular: 'skill',
    icon: FiCode,
    description: 'Grouped by category on your home page. Drag them into order. Icons are picked automatically from the name.',
    reorderable: true,
    primary: (item) => item.name,
    secondary: (item) => item.category,
    badges: () => [],
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true, placeholder: 'React' },
      { name: 'category', label: 'Category', type: 'select', options: SKILL_CATEGORIES },
      { name: 'order', label: 'Order', type: 'number', default: 0, hint: 'Lower numbers show first within the category. Dragging items in the list sets this for you.' },
    ],
  },

  experiences: {
    label: 'Experience',
    singular: 'experience',
    icon: FiBriefcase,
    description: 'Internships, jobs, freelance work and volunteering.',
    primary: (item) => `${item.role} · ${item.organization}`,
    secondary: (item) => formatDateRange(item.startDate, item.endDate),
    badges: (item) => [{ text: item.type, tone: 'muted' }],
    fields: [
      { name: 'role', label: 'Role', type: 'text', required: true, placeholder: 'Web Development Intern' },
      { name: 'organization', label: 'Organization', type: 'text', required: true, placeholder: 'Company or club name' },
      { name: 'type', label: 'Type', type: 'select', options: EXPERIENCE_TYPES },
      { name: 'location', label: 'Location', type: 'text', placeholder: 'Remote, or a city' },
      { name: 'startDate', label: 'Start month', type: 'month', required: true },
      { name: 'endDate', label: 'End month', type: 'month', hint: 'Leave empty if you still do this.' },
      { name: 'points', label: 'What you did', type: 'list', rows: 5, hint: 'One point per line. Start with a verb: Built, Designed, Improved...' },
    ],
  },

  educations: {
    label: 'Education',
    singular: 'education entry',
    icon: FiBookOpen,
    description: 'Your college, school and other studies.',
    primary: (item) => item.degree,
    secondary: (item) => `${item.institution} · ${formatYearRange(item.startYear, item.endYear)}`,
    badges: (item) => [item.score && { text: item.score, tone: 'muted' }],
    fields: [
      { name: 'degree', label: 'Degree or course', type: 'text', required: true, placeholder: 'B.Tech in Computer Science' },
      { name: 'institution', label: 'Institution', type: 'text', required: true, placeholder: 'College or school name' },
      { name: 'startYear', label: 'Start year', type: 'number', required: true, placeholder: '2023' },
      { name: 'endYear', label: 'End year', type: 'number', placeholder: '2027', hint: 'Your expected year, or leave empty for "Present".' },
      { name: 'score', label: 'Score', type: 'text', placeholder: '8.6 CGPA' },
      { name: 'description', label: 'Description', type: 'textarea', rows: 3, hint: 'Optional: clubs, achievements, key subjects.' },
    ],
  },

  certificates: {
    label: 'Certificates',
    singular: 'certificate',
    icon: FiAward,
    description: 'Courses, hackathons and other achievements.',
    primary: (item) => item.title,
    secondary: (item) => [item.issuer, formatMonthYear(item.date)].filter(Boolean).join(' · '),
    image: (item) => item.image?.url,
    badges: () => [],
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, placeholder: 'Responsive Web Design' },
      { name: 'issuer', label: 'Issued by', type: 'text', required: true, placeholder: 'freeCodeCamp' },
      { name: 'date', label: 'Month received', type: 'month' },
      { name: 'credentialUrl', label: 'Credential link', type: 'url', placeholder: 'https://...' },
      { name: 'image', label: 'Certificate image', type: 'image' },
    ],
  },

  posts: {
    label: 'Blog posts',
    singular: 'post',
    icon: FiEdit3,
    description: 'Write in Markdown. Drafts stay hidden until you tick "Publish".',
    primary: (item) => item.title,
    secondary: (item) => (item.published ? `Published ${formatDay(item.publishedAt)} · ${item.readingMinutes} min read` : 'Draft'),
    image: (item) => item.coverImage?.url,
    badges: (item) => [!item.published && { text: 'Draft', tone: 'accent' }, item.published && viewsBadge(item)],
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, placeholder: 'How I built my first API' },
      {
        name: 'summary',
        label: 'Short summary',
        type: 'textarea',
        rows: 2,
        required: true,
        hint: 'One or two sentences for the post card (up to 300 characters).',
      },
      {
        name: 'content',
        label: 'Post',
        type: 'markdown',
        rows: 18,
        hint: 'Markdown works: ## headings, **bold**, - lists, `code`, [links](https://...).',
      },
      { name: 'tags', label: 'Tags', type: 'tags', placeholder: 'React, Learning', hint: 'Separate with commas. Visitors can filter posts by tag.' },
      { name: 'coverImage', label: 'Cover image', type: 'image', hint: 'Optional. Wide (16:9) images look best.' },
      { name: 'published', label: 'Publish', type: 'checkbox', hint: 'Tick to show it on your site. Untick to turn it back into a draft.' },
      { name: 'publishedAt', label: 'Publish date', type: 'date', hint: 'Leave empty to use the day you first publish it.' },
      {
        name: 'slug',
        label: 'URL name',
        type: 'text',
        placeholder: 'how-i-built-my-first-api',
        hint: 'Leave empty to create it from the title. Changing it changes the post link.',
      },
    ],
  },
};

export const RESOURCE_KEYS = Object.keys(RESOURCES);
