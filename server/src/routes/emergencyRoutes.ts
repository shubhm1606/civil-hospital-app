import { Router } from 'express';
import { emergencyUpdateSchema } from '@hospital/shared';
import { Emergency } from '../db/models.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditService.js';
import { realtimeHub } from '../services/realtimeService.js';

const router = Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const row = await Emergency.findOne({ order: [['id', 'ASC']] });
    const emergency = row?.emergency === 'yes' ? 'yes' : 'no';
    res.json({
      status: true,
      emergency,
      data: {
        emergency,
        updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null,
      },
    });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const parsed = emergencyUpdateSchema.parse(req.body);
    let row = await Emergency.findOne({ order: [['id', 'ASC']] });
    if (row) {
      await row.update({ emergency: parsed.emergency });
    } else {
      row = await Emergency.create({ emergency: parsed.emergency });
    }
    realtimeHub.broadcast('emergency:changed', {
      emergency: row.emergency,
      updatedBy: req.user?.name ?? 'Staff',
    });
    logAudit(req, {
      action: 'MODE_CHANGE',
      entityType: 'emergency',
      entityId: row.id,
      summary: `Switched OPD working mode to ${row.emergency === 'yes' ? 'Emergency' : 'General'}`,
    });

    res.json({
      status: true,
      message: 'Emergency status updated successfully',
      emergency: row.emergency,
      data: {
        emergency: row.emergency,
        updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
      },
    });
  })
);

export default router;
