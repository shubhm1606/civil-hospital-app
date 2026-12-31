import { Router } from 'express';
import {
  hospitalBrandingSchema,
  pricingPolicySchema,
  smtpSettingsSchema,
  smtpTestSchema,
} from '@hospital/shared';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { logAudit } from '../services/auditService.js';
import {
  getHospitalBrandingDTO,
  resetHospitalBranding,
  saveHospitalBranding,
} from '../services/brandingService.js';
import { sendTestEmail } from '../services/mailService.js';
import {
  getEmergencyMode,
  getPricingPolicy,
  updatePricingPolicy,
} from '../services/pricingService.js';
import { realtimeHub } from '../services/realtimeService.js';
import { getSmtpSettingsDTO, saveSmtpSettings } from '../services/smtpSettingsService.js';

const router = Router();

// Public non-sensitive branding endpoint for white-label Login screen & browser title
router.get(
  '/branding/public',
  asyncHandler(async (_req, res) => {
    const data = await getHospitalBrandingDTO();
    res.json({ status: true, data });
  })
);

router.use(requireAuth);

// Public to authenticated staff so OPD/IPD forms can display current pricing policy
router.get(
  '/pricing',
  asyncHandler(async (_req, res) => {
    const pricing = await getPricingPolicy();
    const emergency = await getEmergencyMode();
    res.json({ status: true, data: { pricing, emergency } });
  })
);

// Admin-only full settings update
router.put(
  '/pricing',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = pricingPolicySchema.parse(req.body);
    const updated = await updatePricingPolicy(parsed);
    realtimeHub.broadcast('pricing:changed', {
      pricing: updated,
      updatedBy: req.user?.name ?? 'Admin',
    });
    logAudit(req, {
      action: 'PRICING_UPDATE',
      entityType: 'settings',
      summary: `Updated pricing: General ₹${updated.opdGeneralPaidAmount}, Emergency ₹${updated.opdEmergencyPaidAmount}, IPD ₹${updated.ipdPaidAmount}`,
    });
    res.json({
      status: true,
      message: 'Pricing policy updated successfully',
      data: updated,
    });
  })
);

// Admin-only SMTP email configuration
router.get(
  '/smtp',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const data = await getSmtpSettingsDTO();
    res.json({ status: true, data });
  })
);

router.put(
  '/smtp',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = smtpSettingsSchema.parse(req.body);
    const saved = await saveSmtpSettings(parsed);
    realtimeHub.broadcast('staff:changed', { action: 'smtp-updated' });
    logAudit(req, {
      action: 'EMAIL_SETTINGS_UPDATE',
      entityType: 'settings',
      summary: `Updated email delivery settings (provider: ${saved.provider})`,
    });
    res.json({
      status: true,
      message: 'SMTP email settings saved successfully',
      data: saved,
    });
  })
);

router.post(
  '/smtp/test',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = smtpTestSchema.parse(req.body);
    const result = await sendTestEmail(parsed.toEmail);
    if (!result.sent) {
      res.status(400).json({
        status: false,
        message: result.reason || 'Test email failed',
      });
      return;
    }
    res.json({
      status: true,
      message: `Test email sent successfully to ${parsed.toEmail}!`,
    });
  })
);

// Hospital Branding (print slip name, address, timings, and logos)
router.get(
  '/branding',
  asyncHandler(async (_req, res) => {
    const data = await getHospitalBrandingDTO();
    res.json({ status: true, data });
  })
);

router.put(
  '/branding',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const parsed = hospitalBrandingSchema.parse(req.body);
    const saved = await saveHospitalBranding(parsed);
    realtimeHub.broadcast('pricing:changed', {
      source: 'branding',
      updatedBy: req.user?.name ?? 'Admin',
    });
    logAudit(req, {
      action: 'BRANDING_UPDATE',
      entityType: 'branding',
      summary: `Updated hospital branding (${saved.brandTitle} / ${saved.committeeHindi})`,
    });
    res.json({
      status: true,
      message: 'Hospital branding updated successfully',
      data: saved,
    });
  })
);

router.post(
  '/branding/reset',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = await resetHospitalBranding();
    realtimeHub.broadcast('pricing:changed', {
      source: 'branding-reset',
    });
    logAudit(req, {
      action: 'BRANDING_RESET',
      entityType: 'branding',
      summary: 'Reset hospital branding (name, text & logos) to defaults',
    });
    res.json({
      status: true,
      message: 'Hospital branding reset to defaults',
      data,
    });
  })
);

export default router;
