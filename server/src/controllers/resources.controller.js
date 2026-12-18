// The admin controllers for every list-type collection, all built by the CRUD factory.
import { Certificate, CERTIFICATE_SORT } from '../models/Certificate.js';
import { Education, EDUCATION_SORT } from '../models/Education.js';
import { Experience, EXPERIENCE_SORT } from '../models/Experience.js';
import { Post, POST_SORT } from '../models/Post.js';
import { Project, PROJECT_SORT } from '../models/Project.js';
import { Skill, SKILL_SORT } from '../models/Skill.js';
import { slugify } from '../utils/slugify.js';
import { createCrudController } from './crudFactory.js';

// Finds a slug no other document uses: "my-app", then "my-app-2", "my-app-3"...
async function uniqueSlug(Model, text, currentId, fallback) {
  const base = slugify(text) || fallback;
  let slug = base;
  for (let n = 2; ; n += 1) {
    const filter = currentId ? { slug, _id: { $ne: currentId } } : { slug };
    if (!(await Model.exists(filter))) return slug;
    slug = `${base}-${n}`;
  }
}

// About 200 words a minute, the usual reading speed for online articles.
function readingMinutes(markdown = '') {
  const words = markdown.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export const projectController = createCrudController(Project, {
  label: 'Project',
  sort: PROJECT_SORT,
  fileFields: ['coverImage'],
  // If the slug box is empty, the slug is made from the title.
  prepare: async (data, existing) => ({
    ...data,
    slug: await uniqueSlug(Project, data.slug || data.title, existing?._id, 'project'),
  }),
});

export const skillController = createCrudController(Skill, { label: 'Skill', sort: SKILL_SORT });

export const experienceController = createCrudController(Experience, { label: 'Experience', sort: EXPERIENCE_SORT });

export const educationController = createCrudController(Education, { label: 'Education entry', sort: EDUCATION_SORT });

export const certificateController = createCrudController(Certificate, {
  label: 'Certificate',
  sort: CERTIFICATE_SORT,
  fileFields: ['image'],
});

export const postController = createCrudController(Post, {
  label: 'Post',
  sort: POST_SORT,
  fileFields: ['coverImage'],
  prepare: async (data, existing) => ({
    ...data,
    slug: await uniqueSlug(Post, data.slug || data.title, existing?._id, 'post'),
    readingMinutes: readingMinutes(data.content),
    // The date you picked, or the date it was first published, or now.
    publishedAt: data.publishedAt ?? existing?.publishedAt ?? (data.published ? new Date() : null),
  }),
});
