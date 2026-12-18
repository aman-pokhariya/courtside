// Routes anyone can call. Reading is open to everyone. The few routes that
// write only add 1 to an anonymous counter, send an email, or ask the AI a
// question, and none of them stores anything about the visitor.
import { Router } from 'express';
import { recordPostView, recordProjectView, recordVisit } from '../controllers/analytics.controller.js';
import { chat } from '../controllers/chat.controller.js';
import { sendContactMessage } from '../controllers/contact.controller.js';
import { getGithub } from '../controllers/github.controller.js';
import { getPortfolio, getPostBySlug, getPosts, getProjectBySlug } from '../controllers/public.controller.js';
import { chatLimiter, contactLimiter, viewLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { chatSchema, contactSchema } from '../validators/schemas.js';

const router = Router();

router.get('/portfolio', getPortfolio);
router.get('/projects/:slug', getProjectBySlug);
router.get('/posts', getPosts);
router.get('/posts/:slug', getPostBySlug);
router.get('/github', getGithub);

router.post('/projects/:slug/view', viewLimiter, recordProjectView);
router.post('/posts/:slug/view', viewLimiter, recordPostView);
router.post('/visit', viewLimiter, recordVisit);

router.post('/contact', contactLimiter, validate(contactSchema), sendContactMessage);
router.post('/chat', chatLimiter, validate(chatSchema), chat);

export default router;
