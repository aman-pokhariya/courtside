// The lock in front of every /api/admin route.
// No valid login cookie means a 401 error, and the request never reaches a controller.
import { AUTH_COOKIE, readAdminId } from '../utils/authCookie.js';

export function requireAdmin(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) {
    return res.status(401).json({ message: 'Please log in first' });
  }
  const adminId = readAdminId(token);
  if (!adminId) {
    return res.status(401).json({ message: 'Your session has expired, please log in again' });
  }
  req.adminId = adminId;
  next();
}
