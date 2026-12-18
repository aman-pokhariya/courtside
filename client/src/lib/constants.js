// Copies of the lists in server/src/constants.js. Keep both files in sync.

export const SKILL_CATEGORIES = ['Languages', 'Frontend', 'Backend', 'Database', 'AI / ML', 'Tools', 'Other'];

export const EXPERIENCE_TYPES = ['Internship', 'Job', 'Freelance', 'Volunteer', 'Open source', 'Other'];

export const MAX_UPLOAD_MB = 5;

// Used when no photo has been uploaded in the dashboard yet.
export const DEFAULT_AVATAR = '/images/aman.webp';

// Custom 5-tier basketball grading scale: cheaper = starter build, expensive = flagship build.
export const BALL_TIERS = [
  { tier: 1, label: 'Normal Rubber', defaultPrice: 15, grade: 'Starter', color: '#b65d31', accent: '#201b16' },
  { tier: 2, label: 'Nivia Top Grip', defaultPrice: 45, grade: 'Solid', color: '#bf6028', accent: '#21160f' },
  { tier: 3, label: 'Genuine Leather', defaultPrice: 120, grade: 'Advanced', color: '#b87942', accent: '#241a11' },
  { tier: 4, label: 'Wilson Official NBA', defaultPrice: 250, grade: 'All-Star', color: '#874623', accent: '#180f09' },
  { tier: 5, label: 'Championship 24K Gold', defaultPrice: 500, grade: 'Flagship', color: '#eab308', accent: '#17171c' },
];

export function getBallTierMeta(project) {
  const tierNum = Math.min(5, Math.max(1, Math.round(Number(project?.ballTier) || 2)));
  const base = BALL_TIERS[tierNum - 1];
  const price = project?.ballPrice !== null && project?.ballPrice !== undefined && project?.ballPrice !== ''
    ? Number(project.ballPrice)
    : base.defaultPrice;
  const label = project?.ballLabel?.trim() || base.label;
  return { ...base, price, label };
}
