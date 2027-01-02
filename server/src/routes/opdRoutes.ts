import { Router } from 'express';
import { Op, type WhereOptions } from 'sequelize';
import {
  combineRelationAndName,
  COUNTER_NAMES,
  formatRelationDisplay,
  getKolkataDate,
  getKolkataTime12h,
  getKolkataTime24h,
  normalizeTimeTo24h,
  opdCreateSchema,
  opdListQuerySchema,
  opdUpdateSchema,
  type EmergencyTag,
  type OpdListItemDTO,
  type OpdPreview,
} from '@hospital/shared';
import { getSequelize } from '../db/connection.js';
import { PatientDetail, type PatientAttributes } from '../db/models.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import {
  allocateNextCounter,
  previewNextCounter,
  runWithConcurrencyRetry,
} from '../services/counterService.js';
import { realtimeHub } from '../services/realtimeService.js';
import { resolveExportColumns, streamOpdCsvByDate } from '../services/csvService.js';
import { toOpdRecordDTO } from '../services/patientMapper.js';
import { renderHtmlToPdfBuffer } from '../services/pdfService.js';
import { getEmergencyMode, getPricingPolicy, resolveOpdCharge } from '../services/pricingService.js';
import { getHospitalBranding } from '../services/brandingService.js';
import { logAudit } from '../services/auditService.js';
import { renderOpdSlipHtml } from '../templates/opdSlipTemplate.js';

const router = Router();

router.use(requireAuth);

// Preview next OPD numbers WITHOUT reserving or incrementing counters
router.get(
  '/preview',
  requirePermission('opd_new'),
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    const [serialnumber, opdnumber, emergency, pricing] = await Promise.all([
      previewNextCounter(COUNTER_NAMES.OPD_SERIAL),
      previewNextCounter(COUNTER_NAMES.OPD),
      getEmergencyMode(),
      getPricingPolicy(),
    ]);

    const now = new Date();
    const data: OpdPreview = {
      serialnumber,
      opdnumber,
      date: getKolkataDate(now),
      time: getKolkataTime12h(now),
      time24: getKolkataTime24h(now),
      emergency,
      pricing,
    };

    res.json({ status: true, data });
  })
);

// Server-side paginated/searchable/sortable OPD list (safe for 126k+ rows)
router.get(
  '/list',
  requirePermission('opd_list'),
  asyncHandler(async (req, res) => {
    const query = opdListQuerySchema.parse({
      draw: req.query.draw,
      start: req.query.start,
      length: req.query.length,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      date: typeof req.query.date === 'string' ? req.query.date : '',
      sortBy: req.query.sortBy,
      sortDir: req.query.sortDir,
    });

    const baseWhere: WhereOptions<PatientAttributes> = {};
    if (query.date) {
      baseWhere.pdate = query.date;
    }

    const where: WhereOptions<PatientAttributes> = { ...baseWhere };
    if (query.search) {
      const term = `%${query.search}%`;
      const numericId = /^\d+$/.test(query.search) ? Number(query.search) : null;
      const orClauses: WhereOptions<PatientAttributes>[] = [
        { pesientname: { [Op.like]: term } },
        { fatherhusband: { [Op.like]: term } },
        { relation_name: { [Op.like]: term } },
        { mobileno: { [Op.like]: term } },
        { desease: { [Op.like]: term } },
        { tags: { [Op.like]: term } },
        { created_by_name: { [Op.like]: term } },
      ];
      if (/^\d{4}-\d{2}-\d{2}$/.test(query.search)) {
        orClauses.push({ pdate: query.search });
      }
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        orClauses.unshift({ opdId: numericId });
      }
      Object.assign(where, { [Op.or]: orClauses });
    }

    const recordsTotal = await PatientDetail.count({ where: baseWhere });
    const recordsFiltered = query.search ? await PatientDetail.count({ where }) : recordsTotal;

    const rows = await PatientDetail.findAll({
      where,
      attributes: [
        'sno',
        'sr',
        'opdId',
        'pesientname',
        'fatherhusband',
        'relation',
        'relation_name',
        'mobileno',
        'desease',
        'pdate',
        'charges',
        'tags',
        'created_by_name',
      ],
      order: [[query.sortBy, query.sortDir.toUpperCase()]],
      offset: query.start,
      limit: query.length,
    });

    const data: OpdListItemDTO[] = rows.map((item, idx) => ({
      rowNumber: query.start + idx + 1,
      sno: Number(item.sno),
      sr: Number(item.sr),
      opdId: Number(item.opdId ?? 0),
      patientName: item.pesientname ?? '—',
      fatherHusband:
        formatRelationDisplay(item.relation, item.relation_name, item.fatherhusband) || '—',
      mobileNo: item.mobileno ?? '—',
      disease: item.desease ?? '—',
      pdate: item.pdate ? String(item.pdate) : '—',
      charges: (item.charges ?? '').toUpperCase(),
      tags: item.tags ?? 'general',
      createdByName: item.created_by_name ?? '—',
    }));

    res.json({
      status: true,
      draw: query.draw,
      recordsTotal,
      recordsFiltered,
      data,
    });
  })
);

// Streamed date-wise CSV export (UTF-8 BOM, Patients-YYYY-MM-DD.csv) with selectable columns
router.get(
  '/export',
  requirePermission('opd_list'),
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpError(400, 'Please select a valid date (YYYY-MM-DD).');
    }

    const rawColumns = typeof req.query.columns === 'string' ? req.query.columns : undefined;
    const selectedColumns = resolveExportColumns(rawColumns);
    if (selectedColumns.length === 0) {
      throw new HttpError(400, 'Please select at least one valid column to export.');
    }

    const exported = await streamOpdCsvByDate(res, date, selectedColumns);
    if (exported === 0) {
      res.status(404).json({ status: false, message: 'No data found for this date' });
    }
  })
);

// Search single OPD record by business opdId
router.get(
  '/search',
  requirePermission('opd_search'),
  asyncHandler(async (req, res) => {
    const rawId = String(req.query.opdId ?? '').trim();
    if (!rawId || !/^\d+$/.test(rawId)) {
      throw new HttpError(400, 'Please enter a valid numeric OPD ID.');
    }
    const opdId = Number(rawId);
    const record = await PatientDetail.findOne({ where: { opdId } });
    if (!record) {
      res.status(404).json({ status: false, message: 'No Record Found!' });
      return;
    }
    res.json({ status: true, data: toOpdRecordDTO(record) });
  })
);

// Create new OPD entry — atomically allocates opd & opd_serial counters inside transaction
router.post(
  '/',
  requirePermission('opd_new'),
  asyncHandler(async (req, res) => {
    const parsed = opdCreateSchema.parse(req.body);
    const sequelize = getSequelize();

    const [emergency, pricing] = await Promise.all([getEmergencyMode(), getPricingPolicy()]);
    const chargeInfo = resolveOpdCharge({
      charges: parsed.charges,
      emergency,
      policy: pricing,
      freeOption: parsed.freeOption,
    });

    const rel = combineRelationAndName(parsed.relation, parsed.relationName);
    const now = new Date();
    const pdate = getKolkataDate(now);
    const ptime = getKolkataTime24h(now);

    const created = await runWithConcurrencyRetry(() =>
      sequelize.transaction(async (transaction) => {
        const sr = await allocateNextCounter(COUNTER_NAMES.OPD_SERIAL, transaction);
        const opdId = await allocateNextCounter(COUNTER_NAMES.OPD, transaction);

        return PatientDetail.create(
          {
            sr,
            opdId,
            pdate,
            ptime,
            pesientname: parsed.patientName,
            gender: parsed.gender,
            age: parsed.age,
            ymd: parsed.ageUnit,
            relation: rel.relation,
            relation_name: rel.relationName,
            fatherhusband: rel.fatherhusband,
            mobileno: parsed.mobileNo || null,
            address: parsed.address,
            area: parsed.area || null,
            caste: parsed.caste || null,
            desease: parsed.disease,
            mlc_pmlc: parsed.mlcPmlc || 'NONE',
            charges: chargeInfo.charges,
            chargesamount: String(chargeInfo.chargesAmount),
            free_option: chargeInfo.freeOption,
            free_document_no:
              chargeInfo.charges === 'FREE' && parsed.freeDocumentNo
                ? parsed.freeDocumentNo.trim()
                : null,
            tags: chargeInfo.tags,
            created_by_user_id: req.user?.id ?? null,
            created_by_name: req.user?.name ?? null,
          },
          { transaction }
        );
      })
    );

    const dto = toOpdRecordDTO(created);
    realtimeHub.broadcast('opd:created', {
      opdId: dto.opdId,
      sr: dto.sr,
      pdate: dto.pdate,
      createdBy: req.user?.name ?? 'Staff',
      createdByUserId: req.user?.id ?? null,
    });
    logAudit(req, {
      action: 'OPD_CREATE',
      entityType: 'opd',
      entityId: dto.opdId,
      summary: `Created OPD #${dto.opdId} for ${dto.patientName} (${dto.charges} ₹${dto.chargesAmount}, ${dto.tags})`,
    });

    res.status(201).json({
      status: true,
      message: 'OPD patient saved successfully',
      data: dto,
    });
  })
);

// Update existing OPD record (used by Re-Entry and OPD Search) — NEVER mutates counters
router.put(
  '/:opdId',
  requirePermission('opd_reentry', 'opd_search'),
  asyncHandler(async (req, res) => {
    const opdId = Number(req.params.opdId);
    if (!Number.isInteger(opdId) || opdId <= 0) {
      throw new HttpError(400, 'Invalid OPD ID.');
    }

    const parsed = opdUpdateSchema.parse(req.body);
    const existing = await PatientDetail.findOne({ where: { opdId } });
    if (!existing) {
      throw new HttpError(404, 'No Record Found!');
    }

    const rel = combineRelationAndName(parsed.relation, parsed.relationName);

    let charges = existing.charges ?? parsed.charges;
    let chargesAmount = existing.chargesamount ?? '0';
    let freeOption = existing.free_option ?? null;
    let freeDocumentNo = existing.free_document_no ?? null;
    let tags = (existing.tags ?? 'general') as EmergencyTag;

    if (parsed.chargeChanged || !parsed.preserveExistingCharge) {
      const [emergency, pricing] = await Promise.all([getEmergencyMode(), getPricingPolicy()]);
      const resolved = resolveOpdCharge({
        charges: parsed.charges,
        emergency,
        policy: pricing,
        freeOption: parsed.freeOption,
        tagOverride: parsed.tags ?? (parsed.chargeChanged ? undefined : (existing.tags === 'emergency' ? 'emergency' : 'general')),
      });
      charges = resolved.charges;
      chargesAmount = String(resolved.chargesAmount);
      freeOption = resolved.freeOption;
      freeDocumentNo =
        resolved.charges === 'FREE' && parsed.freeDocumentNo
          ? parsed.freeDocumentNo.trim()
          : null;
      tags = resolved.tags;
    } else if (charges === 'FREE' && parsed.freeDocumentNo !== undefined) {
      freeDocumentNo = parsed.freeDocumentNo ? parsed.freeDocumentNo.trim() : null;
    }

    const normalizedTime = parsed.time ? normalizeTimeTo24h(parsed.time) : null;

    await existing.update({
      pesientname: parsed.patientName,
      gender: parsed.gender,
      age: parsed.age,
      ymd: parsed.ageUnit,
      relation: rel.relation,
      relation_name: rel.relationName,
      fatherhusband: rel.fatherhusband,
      mobileno: parsed.mobileNo || null,
      address: parsed.address,
      area: parsed.area || null,
      caste: parsed.caste || null,
      desease: parsed.disease,
      mlc_pmlc: parsed.mlcPmlc || 'NONE',
      charges,
      chargesamount: chargesAmount,
      free_option: freeOption,
      free_document_no: freeDocumentNo,
      tags,
      pdate: parsed.date || existing.pdate,
      ptime: normalizedTime || existing.ptime,
    });

    const updatedDto = toOpdRecordDTO(existing);
    realtimeHub.broadcast('opd:updated', {
      opdId: updatedDto.opdId,
      sr: updatedDto.sr,
      pdate: updatedDto.pdate,
      updatedBy: req.user?.name ?? 'Staff',
    });
    logAudit(req, {
      action: 'OPD_UPDATE',
      entityType: 'opd',
      entityId: updatedDto.opdId,
      summary: `Updated OPD #${updatedDto.opdId} (${updatedDto.patientName}, ${updatedDto.charges} ₹${updatedDto.chargesAmount})`,
    });

    res.json({
      status: true,
      message: 'OPD record updated successfully',
      data: updatedDto,
    });
  })
);

// Get HTML source template for browser print/preview
router.get(
  '/:opdId/print-html',
  requirePermission('opd_new', 'opd_search', 'opd_reentry', 'opd_list_print'),
  asyncHandler(async (req, res) => {
    const opdId = Number(req.params.opdId);
    if (!Number.isInteger(opdId) || opdId <= 0) {
      throw new HttpError(400, 'Invalid OPD ID.');
    }
    const existing = await PatientDetail.findOne({ where: { opdId } });
    if (!existing) {
      throw new HttpError(404, 'Patient record not found.');
    }
    const [pricing, branding] = await Promise.all([getPricingPolicy(), getHospitalBranding()]);
    const html = renderOpdSlipHtml(toOpdRecordDTO(existing), pricing, branding);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  })
);

// Render exact PDF slip via Puppeteer / Chromium with Devanagari font
router.get(
  '/:opdId/pdf',
  requirePermission('opd_new', 'opd_search', 'opd_reentry', 'opd_list_print'),
  asyncHandler(async (req, res) => {
    const opdId = Number(req.params.opdId);
    if (!Number.isInteger(opdId) || opdId <= 0) {
      throw new HttpError(400, 'Invalid OPD ID.');
    }
    const existing = await PatientDetail.findOne({ where: { opdId } });
    if (!existing) {
      throw new HttpError(404, 'Patient record not found.');
    }
    const [pricing, branding] = await Promise.all([getPricingPolicy(), getHospitalBranding()]);
    const html = renderOpdSlipHtml(toOpdRecordDTO(existing), pricing, branding);
    const pdfBuffer = await renderHtmlToPdfBuffer(html, { landscape: false });

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="OPD-${opdId}.pdf"`);
    res.send(pdfBuffer);
  })
);

// Fetch single OPD record by opdId (for Re-Entry)
router.get(
  '/:opdId',
  requirePermission('opd_reentry', 'opd_search', 'opd_list', 'opd_new'),
  asyncHandler(async (req, res) => {
    const opdId = Number(req.params.opdId);
    if (!Number.isInteger(opdId) || opdId <= 0) {
      throw new HttpError(400, 'Invalid OPD ID.');
    }
    const existing = await PatientDetail.findOne({ where: { opdId } });
    if (!existing) {
      throw new HttpError(404, 'No Record Found!');
    }
    res.json({ status: true, data: toOpdRecordDTO(existing) });
  })
);

export default router;
