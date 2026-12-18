import { Router } from 'express';
import { isDbConnected } from '../config/db.js';

const router = Router();

// GET /api/health: tells you (and Render) whether the API is awake.
// yourIp shows the address Express sees, which helps set TRUST_PROXY (guide Part 10).
router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    status: 'ok',
    database: isDbConnected() ? 'connected' : 'not connected',
    uptimeSeconds: Math.round(process.uptime()),
    yourIp: req.ip,
  });
});

export default router;
