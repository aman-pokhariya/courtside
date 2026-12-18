import { Project } from '../models/Project.js';
import { slugify } from '../utils/slugify.js';

function githubRepositoryKey(link) {
  if (!link) return null;
  try {
    const url = new URL(link);
    if (!['http:', 'https:'].includes(url.protocol) || url.hostname.replace(/^www\./, '') !== 'github.com') return null;
    const [, owner, repository] = url.pathname.split('/');
    return owner && repository ? `${owner}/${repository.replace(/\.git$/i, '')}`.toLowerCase() : null;
  } catch {
    return null;
  }
}

export async function addMissingSeedProjects(projects) {
  const existing = await Project.find().select('slug githubUrl order').lean();
  const slugs = new Set(existing.map(({ slug }) => slug));
  const repositories = new Set(existing.map(({ githubUrl }) => githubRepositoryKey(githubUrl)).filter(Boolean));
  const lastOrder = existing.reduce((max, { order }) => Math.max(max, Number.isFinite(order) ? order : 0), 0);
  const now = new Date();
  const operations = [];

  for (const project of projects) {
    const slug = slugify(project.title);
    const repository = githubRepositoryKey(project.githubUrl);
    if (slugs.has(slug) || (repository && repositories.has(repository))) continue;

    const order = existing.length ? lastOrder + operations.length + 1 : project.order;
    operations.push({
      updateOne: {
        filter: { slug },
        update: { $setOnInsert: { ...project, slug, order, createdAt: now, updatedAt: now } },
        upsert: true,
        // A matching project can appear between the read and upsert. Keep its timestamps intact.
        timestamps: false,
      },
    });
    slugs.add(slug);
    if (repository) repositories.add(repository);
  }

  if (!operations.length) return 0;
  await Project.init(); // The unique slug index also protects simultaneous seed runs.
  const { upsertedCount } = await Project.bulkWrite(operations);
  return upsertedCount;
}
