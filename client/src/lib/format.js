// Date helpers. Dates are stored as the 1st of a month at midnight UTC, so
// we always format in UTC. Otherwise someone in the USA would see "April"
// for a date that is "May" in India.

export function formatMonthYear(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatDateRange(start, end) {
  return `${formatMonthYear(start)} – ${end ? formatMonthYear(end) : 'Present'}`;
}

export function formatYearRange(startYear, endYear) {
  return `${startYear} – ${endYear ?? 'Present'}`;
}

// True for links that leave this site, so they can open in a new tab.
export function isExternalLink(href = '') {
  return /^https?:\/\//i.test(href);
}

// "3 days ago", "2 hours ago": how long ago a date was (used for GitHub and blog dates).
const RELATIVE_STEPS = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];
const relativeFormat = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function timeAgo(value) {
  if (!value) return '';
  const seconds = (new Date(value).getTime() - Date.now()) / 1000;
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(seconds) >= size) return relativeFormat.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

// "Mar 4, 2026", in UTC like the other date helpers.
export function formatDay(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

// 1234 becomes "1,234" and 12900 becomes "12.9K", the way charts label big numbers.
export function compactNumber(value) {
  return new Intl.NumberFormat('en', { notation: value >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value);
}
