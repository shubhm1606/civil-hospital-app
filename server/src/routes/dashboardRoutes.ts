import { Router } from 'express';
import { Op } from 'sequelize';
import { getKolkataDate, type DashboardStatsDTO } from '@hospital/shared';
import { IpdDetail, PatientDetail } from '../db/models.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { getEmergencyMode } from '../services/pricingService.js';

const router = Router();

router.use(requireAuth, requirePermission('dashboard'));

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const today = getKolkataDate();

    const [
      opdFreeCount,
      opdPaidCount,
      ipdFreeCount,
      ipdPaidCount,
      generalMedicineCount,
      ancCheckupCount,
      rtaAccidentCount,
      poisoningCount,
      orthopedicsCount,
      antiRabiesCount,
      opdPaidRows,
      ipdPaidRows,
      emergency,
    ] = await Promise.all([
      PatientDetail.count({ where: { pdate: today, charges: 'FREE' } }),
      PatientDetail.count({ where: { pdate: today, charges: 'PAID' } }),
      IpdDetail.count({ where: { ipd_date: today, ipdamount_type: 'FREE' } }),
      IpdDetail.count({ where: { ipd_date: today, ipdamount_type: 'PAID' } }),
      PatientDetail.count({ where: { pdate: today, desease: 'General Medicine' } }),
      PatientDetail.count({ where: { pdate: today, desease: 'ANC Checkup' } }),
      // Fix Laravel mismatch: match both 'RTA & Accident' (form) and legacy 'RTA Accident' (dashboard)
      PatientDetail.count({
        where: { pdate: today, desease: { [Op.in]: ['RTA & Accident', 'RTA Accident'] } },
      }),
      PatientDetail.count({ where: { pdate: today, desease: 'Poisoning' } }),
      // Fix Laravel mismatch: match both 'Orthopedics' (form) and legacy 'Orthopedic' (dashboard)
      PatientDetail.count({
        where: { pdate: today, desease: { [Op.in]: ['Orthopedics', 'Orthopedic'] } },
      }),
      PatientDetail.count({ where: { pdate: today, desease: 'Anti Rabies' } }),
      PatientDetail.findAll({
        where: { pdate: today, charges: 'PAID' },
        attributes: ['chargesamount'],
      }),
      IpdDetail.findAll({
        where: { ipd_date: today, ipdamount_type: 'PAID' },
        attributes: ['ipdamount'],
      }),
      getEmergencyMode(),
    ]);

    const opdAmount = opdPaidRows.reduce((sum, r) => sum + (Number(r.chargesamount) || 0), 0);
    const ipdAmount = ipdPaidRows.reduce((sum, r) => sum + (Number(r.ipdamount) || 0), 0);

    const data: DashboardStatsDTO = {
      date: today,
      opdFreeCount,
      opdPaidCount,
      ipdFreeCount,
      ipdPaidCount,
      generalMedicineCount,
      ancCheckupCount,
      rtaAccidentCount,
      poisoningCount,
      orthopedicsCount,
      antiRabiesCount,
      opdAmount,
      ipdAmount,
      totalAmount: opdAmount + ipdAmount,
      emergency,
    };

    res.json({ status: true, data });
  })
);

export default router;
