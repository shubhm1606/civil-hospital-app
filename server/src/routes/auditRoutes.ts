import { Router } from 'express';
import { Op, type WhereOptions } from 'sequelize';
import type { AuditLogDTO, AuditLogListResponse } from '@hospital/shared';
import {
  AuditLog,
  Doctor,
  DocumentCounter,
  Emergency,
  HospitalBranding,
  HospitalSetting,
  IpdDetail,
  PatientDetail,
  User,
  type AuditLogAttributes,
} from '../db/models.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

router.use(requireAuth, requireAdmin);

// Paginated, searchable & filterable audit activity log (Admin only)
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = Math.max(0, Number(req.query.page) || 0);
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize) || 25));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const action = typeof req.query.action === 'string' ? req.query.action.trim() : '';

    const where: WhereOptions<AuditLogAttributes> = {};
    if (action) {
      where.action = action;
    }
    if (search) {
      const term = `%${search}%`;
      Object.assign(where, {
        [Op.or]: [
          { user_name: { [Op.like]: term } },
          { action: { [Op.like]: term } },
          { entity_id: { [Op.like]: term } },
          { summary: { [Op.like]: term } },
        ],
      });
    }

    const { rows, count } = await AuditLog.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit: pageSize,
      offset: page * pageSize,
    });

    const data: AuditLogDTO[] = rows.map((r) => ({
      id: Number(r.id),
      userId: r.user_id !== null && r.user_id !== undefined ? Number(r.user_id) : null,
      userName: r.user_name,
      userRole: r.user_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id ?? null,
      summary: r.summary,
      ipAddress: r.ip_address ?? null,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : '',
    }));

    const response: AuditLogListResponse = {
      status: true,
      total: count,
      page,
      pageSize,
      data,
    };
    res.json(response);
  })
);

// 1-Click Safe JSON Database Snapshot Backup (Admin only — excludes secrets/password hashes)
const SECRET_SETTING_KEYS = new Set(['smtp_pass', 'gmail_script_secret']);

router.get(
  '/backup',
  asyncHandler(async (req, res) => {
    const [
      users,
      patients,
      ipds,
      doctors,
      counters,
      emergency,
      settings,
      branding,
    ] = await Promise.all([
      User.findAll({ attributes: ['id', 'name', 'email', 'role', 'permissions', 'created_at', 'updated_at'] }),
      PatientDetail.findAll({ order: [['opdId', 'ASC']] }),
      IpdDetail.findAll({ order: [['ipdno', 'ASC']] }),
      Doctor.findAll({ order: [['id', 'ASC']] }),
      DocumentCounter.findAll({ order: [['name', 'ASC']] }),
      Emergency.findAll({ order: [['id', 'ASC']] }),
      HospitalSetting.findAll({ order: [['setting_key', 'ASC']] }),
      HospitalBranding.findAll({ order: [['id', 'ASC']] }),
    ]);

    const safeSettings = settings
      .filter((s) => !SECRET_SETTING_KEYS.has(s.setting_key))
      .map((s) => s.toJSON());

    const stamp = new Date().toISOString().slice(0, 10);
    const payload = {
      meta: {
        exportedAt: new Date().toISOString(),
        exportedBy: req.user?.name ?? 'Admin',
        version: '1.0',
        counts: {
          users: users.length,
          pasient_details: patients.length,
          ipd_details: ipds.length,
          doctors: doctors.length,
          document_counters: counters.length,
          emergency: emergency.length,
          hospital_settings: safeSettings.length,
          hospital_branding: branding.length,
        },
        note: 'Password hashes and encrypted email secrets are excluded for security.',
      },
      data: {
        users: users.map((u) => u.toJSON()),
        pasient_details: patients.map((p) => p.toJSON()),
        ipd_details: ipds.map((i) => i.toJSON()),
        doctors: doctors.map((d) => d.toJSON()),
        document_counters: counters.map((c) => c.toJSON()),
        emergency: emergency.map((e) => e.toJSON()),
        hospital_settings: safeSettings,
        hospital_branding: branding.map((b) => b.toJSON()),
      },
    };

    logAudit(req, {
      action: 'BACKUP_DOWNLOAD',
      entityType: 'database',
      summary: `Downloaded JSON backup (${patients.length} OPD, ${ipds.length} IPD records)`,
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="hospital-backup-${stamp}.json"`
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(JSON.stringify(payload, null, 2));
  })
);

export default router;
