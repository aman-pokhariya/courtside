import { Router } from 'express';
import { login, logout, me, verifyTwoFactorLogin } from '../controllers/auth.controller.js';
import { noStore } from '../middleware/noStore.js';
import { loginLimiter, twoFactorLimiter } from '../middleware/rateLimit.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, twoFactorCodeSchema } from '../validators/schemas.js';

const router = Router();

router.use(noStore);

router.post('/login', loginLimiter, validate(loginSchema), login);
router.post('/2fa', twoFactorLimiter, validate(twoFactorCodeSchema), verifyTwoFactorLogin);
router.post('/logout', logout);
router.get('/me', requireAdmin, me);

// Notice what is missing: there is no /register route, so nobody can create an account.

export default router;
