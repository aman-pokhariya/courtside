// Every route in this file is already behind requireAdmin (see app.js),
// so none of them has to remember to check the login itself.
import { Router } from 'express';
import { getStats } from '../controllers/dashboard.controller.js';
import { getProfile, updateProfile } from '../controllers/profile.controller.js';
import {
  certificateController,
  educationController,
  experienceController,
  postController,
  projectController,
  skillController,
} from '../controllers/resources.controller.js';
import {
  disableTwoFactor,
  enableTwoFactor,
  getSecurity,
  regenerateRecoveryCodes,
  startTwoFactorSetup,
} from '../controllers/security.controller.js';
import { uploadFile } from '../controllers/upload.controller.js';
import { noStore } from '../middleware/noStore.js';
import { passwordCheckLimiter, twoFactorLimiter } from '../middleware/rateLimit.js';
import { requireCloudinary, uploadSingleFile } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  certificateSchema,
  educationSchema,
  experienceSchema,
  passwordConfirmSchema,
  postSchema,
  profileSchema,
  projectSchema,
  reorderSchema,
  skillSchema,
  twoFactorCodeSchema,
} from '../validators/schemas.js';

const router = Router();

router.use(noStore);

router.get('/stats', getStats);

router.get('/profile', getProfile);
router.put('/profile', validate(profileSchema), updateProfile);

router.post('/upload', requireCloudinary, uploadSingleFile, uploadFile);

// Part 18: two-factor login settings.
router.get('/security', getSecurity);
router.post('/security/2fa/setup', startTwoFactorSetup);
router.post('/security/2fa/enable', twoFactorLimiter, validate(twoFactorCodeSchema), enableTwoFactor);
router.post('/security/2fa/disable', passwordCheckLimiter, validate(passwordConfirmSchema), disableTwoFactor);
router.post('/security/recovery-codes', passwordCheckLimiter, validate(passwordConfirmSchema), regenerateRecoveryCodes);

// The same routes for every collection: [URL name, controller, Zod schema, can be dragged into order].
const collections = [
  ['projects', projectController, projectSchema, true],
  ['skills', skillController, skillSchema, true],
  ['experiences', experienceController, experienceSchema, false],
  ['educations', educationController, educationSchema, false],
  ['certificates', certificateController, certificateSchema, false],
  ['posts', postController, postSchema, false],
];

for (const [name, controller, schema, reorderable] of collections) {
  router.get(`/${name}`, controller.list);
  router.post(`/${name}`, validate(schema), controller.create);
  // Must come before "/:id", or Express would treat "reorder" as an id.
  if (reorderable) router.put(`/${name}/reorder`, validate(reorderSchema), controller.reorder);
  router.get(`/${name}/:id`, controller.getOne);
  router.put(`/${name}/:id`, validate(schema), controller.update);
  router.delete(`/${name}/:id`, controller.remove);
}

export default router;
