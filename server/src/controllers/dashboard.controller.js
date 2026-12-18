// Numbers, anonymous analytics and setup status for the dashboard's overview page.
import { config } from '../config/env.js';
import { Admin } from '../models/Admin.js';
import { Certificate } from '../models/Certificate.js';
import { DailyStat, todayKey } from '../models/DailyStat.js';
import { Education } from '../models/Education.js';
import { Experience } from '../models/Experience.js';
import { Post } from '../models/Post.js';
import { Profile } from '../models/Profile.js';
import { Project } from '../models/Project.js';
import { Skill } from '../models/Skill.js';
import { liveVisitorCount } from '../realtime/liveVisitors.js';
import { resolveGithubUsername } from '../services/github.js';

const CHART_DAYS = 30;

// The last 30 days, oldest first, with 0 for days nobody visited.
function lastDays(stats) {
  const byDay = new Map(stats.map((stat) => [stat.day, stat]));
  return Array.from({ length: CHART_DAYS }, (_, index) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - (CHART_DAYS - 1 - index));
    const day = todayKey(date);
    return { day, visits: byDay.get(day)?.visits ?? 0 };
  });
}

const sumOf = (Model, field) =>
  Model.aggregate([{ $group: { _id: null, total: { $sum: `$${field}` } } }]).then((rows) => rows[0]?.total ?? 0);

const mostViewed = (Model) => Model.find({ views: { $gt: 0 } }).sort({ views: -1 }).limit(5).select('title slug views').lean();

// GET /api/admin/stats
export async function getStats(req, res) {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - CHART_DAYS);

  const [
    projects,
    hiddenProjects,
    skills,
    experiences,
    educations,
    certificates,
    posts,
    draftPosts,
    recentStats,
    totalVisits,
    projectViews,
    postViews,
    topProjects,
    topPosts,
    profile,
    admin,
  ] = await Promise.all([
    Project.countDocuments(),
    Project.countDocuments({ published: false }),
    Skill.countDocuments(),
    Experience.countDocuments(),
    Education.countDocuments(),
    Certificate.countDocuments(),
    Post.countDocuments(),
    Post.countDocuments({ published: false }),
    DailyStat.find({ day: { $gte: todayKey(since) } }).lean(),
    sumOf(DailyStat, 'visits'),
    sumOf(Project, 'views'),
    sumOf(Post, 'views'),
    mostViewed(Project),
    mostViewed(Post),
    Profile.findOne().select('socials.github').lean(),
    Admin.findById(req.adminId).lean(),
  ]);

  const today = recentStats.find((stat) => stat.day === todayKey());

  res.json({
    counts: { projects, hiddenProjects, skills, experiences, educations, certificates, posts, draftPosts },
    analytics: {
      liveVisitors: liveVisitorCount(),
      totalVisits,
      visitsByDay: lastDays(recentStats),
      projectViews,
      postViews,
      topProjects,
      topPosts,
      chatMessagesToday: today?.chatMessages ?? 0,
      chatDailyLimit: config.CHAT_DAILY_LIMIT,
    },
    setup: {
      uploads: config.cloudinaryEnabled,
      contactEmail: config.emailEnabled,
      chat: config.chatEnabled,
      chatModel: config.CHAT_MODEL,
      githubUsername: resolveGithubUsername(profile),
      githubToken: Boolean(config.GITHUB_TOKEN),
      twoFactor: Boolean(admin?.twoFactorEnabled),
    },
  });
}
