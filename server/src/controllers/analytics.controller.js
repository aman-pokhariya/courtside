// Anonymous counting (Part 12). Each call adds 1 to a number and saves nothing
// else: no IP address, no cookie, no browser details. That keeps the promise
// that this site stores no visitor data, while still telling you which projects
// people open.
import { DailyStat, todayKey } from '../models/DailyStat.js';
import { Post } from '../models/Post.js';
import { Project } from '../models/Project.js';

// $inc adds to the number inside MongoDB itself, so two visitors counted at
// the same moment can't overwrite each other.
const addOneView = (Model) => async (req, res) => {
  await Model.updateOne({ slug: req.params.slug, published: true }, { $inc: { views: 1 } });
  res.status(204).end(); // 204 means "done, nothing to send back"
};

// POST /api/public/projects/:slug/view
export const recordProjectView = addOneView(Project);

// POST /api/public/posts/:slug/view
export const recordPostView = addOneView(Post);

// POST /api/public/visit: the website calls this once per browser tab session.
// upsert creates today's document the first time it's needed.
export async function recordVisit(req, res) {
  await DailyStat.updateOne({ day: todayKey() }, { $inc: { visits: 1 } }, { upsert: true });
  res.status(204).end();
}
