import { Router } from 'express';
import {
  doctorCreateSchema,
  doctorUpdateSchema,
  type DoctorDTO,
} from '@hospital/shared';
import { Doctor } from '../db/models.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import { realtimeHub } from '../services/realtimeService.js';
import { logAudit } from '../services/auditService.js';

const router = Router();

function toDoctorDTO(row: Doctor): DoctorDTO {
  return {
    id: Number(row.id),
    nameEn: row.name_en,
    nameHi: row.name_hi ?? '',
    mobile: row.mobile ?? '',
    isActive: Number(row.is_active) === 1 || row.is_active === true,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

router.use(requireAuth);

// Available to all authenticated users (used by IPD referring doctor dropdown)
router.get(
  '/active',
  asyncHandler(async (_req, res) => {
    const rows = await Doctor.findAll({
      where: { is_active: 1 },
      order: [['name_en', 'ASC']],
    });
    res.json({ status: true, data: rows.map(toDoctorDTO) });
  })
);

// Admin-only doctor management endpoints
router.get(
  '/',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const rows = await Doctor.findAll({ order: [['id', 'DESC']] });
    res.json({ status: true, data: rows.map(toDoctorDTO) });
  })
);

router.get(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid doctor ID.');
    }
    const doctor = await Doctor.findByPk(id);
    if (!doctor) {
      throw new HttpError(404, 'Doctor not found.');
    }
    res.json({ status: true, data: toDoctorDTO(doctor) });
  })
);

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = doctorCreateSchema.parse(req.body);
    const created = await Doctor.create({
      name_en: parsed.nameEn,
      name_hi: parsed.nameHi || null,
      mobile: parsed.mobile,
      is_active: parsed.isActive ? 1 : 0,
    });
    const dto = toDoctorDTO(created);
    realtimeHub.broadcast('doctor:changed', { action: 'created', id: dto.id });
    logAudit(req, {
      action: 'DOCTOR_CREATE',
      entityType: 'doctor',
      entityId: dto.id,
      summary: `Added doctor ${dto.nameEn}`,
    });
    res.status(201).json({
      status: true,
      message: 'Doctor added successfully!',
      data: dto,
    });
  })
);

router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid doctor ID.');
    }
    const parsed = doctorUpdateSchema.parse(req.body);
    const doctor = await Doctor.findByPk(id);
    if (!doctor) {
      throw new HttpError(404, 'Doctor not found.');
    }
    await doctor.update({
      name_en: parsed.nameEn,
      name_hi: parsed.nameHi || null,
      mobile: parsed.mobile,
      is_active: parsed.isActive ? 1 : 0,
    });
    const dto = toDoctorDTO(doctor);
    realtimeHub.broadcast('doctor:changed', { action: 'updated', id: dto.id });
    logAudit(req, {
      action: 'DOCTOR_UPDATE',
      entityType: 'doctor',
      entityId: dto.id,
      summary: `Updated doctor ${dto.nameEn}`,
    });
    res.json({
      status: true,
      message: 'Doctor updated successfully!',
      data: dto,
    });
  })
);

router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new HttpError(400, 'Invalid doctor ID.');
    }
    const doctor = await Doctor.findByPk(id);
    if (!doctor) {
      throw new HttpError(404, 'Doctor not found.');
    }
    await doctor.destroy();
    realtimeHub.broadcast('doctor:changed', { action: 'deleted', id });
    logAudit(req, {
      action: 'DOCTOR_DELETE',
      entityType: 'doctor',
      entityId: id,
      summary: `Deleted doctor #${id}`,
    });
    res.json({ status: true, message: 'Doctor deleted successfully!' });
  })
);

export default router;
