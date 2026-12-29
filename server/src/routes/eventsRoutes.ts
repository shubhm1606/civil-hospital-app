import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { realtimeHub } from '../services/realtimeService.js';

const router = Router();

router.use(requireAuth);

// Live Server-Sent Events stream for multi-PC real-time hospital sync
router.get('/', (req, res) => {
  if (!req.user) {
    res.status(401).json({ status: false, message: 'Authentication required' });
    return;
  }
  realtimeHub.register(req, res, req.user);
});

// Optional REST snapshot of online staff
router.get('/presence', (_req, res) => {
  res.json({
    status: true,
    onlineCount: realtimeHub.getConnectionCount(),
    staff: realtimeHub.getOnlineStaff(),
  });
});

export default router;
