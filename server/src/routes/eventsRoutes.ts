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

// REST snapshot of unique online staff
router.get('/presence', (_req, res) => {
  const staff = realtimeHub.getOnlineStaff();
  res.json({
    status: true,
    onlineCount: staff.length,
    connectionCount: realtimeHub.getConnectionCount(),
    staff,
  });
});

export default router;
