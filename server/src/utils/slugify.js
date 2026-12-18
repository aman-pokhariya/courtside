// Turns "My Cool Project!" into "my-cool-project" so it can be used in a URL.
export function slugify(text = '') {
  return String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // remove accents: "café" becomes "cafe"
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-') // anything that isn't a letter or digit becomes "-"
    .replace(/^-+|-+$/g, '') // no "-" at the start or end
    .slice(0, 80);
}
