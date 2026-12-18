// Tells browsers and Vercel's CDN never to keep a copy of the response.
// Used for login and admin routes, which must always be fresh and private.
export function noStore(req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}
