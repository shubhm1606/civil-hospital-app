import { Router } from 'express';
import { QueryTypes } from 'sequelize';
import {
  COUNTER_NAMES,
  formatRelationDisplay,
  formatTimeTo12h,
  getKolkataDate,
  getKolkataTime12h,
  getKolkataTime24h,
  ipdCreateSchema,
  ipdListQuerySchema,
  normalizeWardType,
  type IpdListItemDTO,
  type IpdLookupDTO,
  type IpdPreview,
  type IpdRecordDTO,
} from '@hospital/shared';
import { getSequelize } from '../db/connection.js';
import { IpdDetail, PatientDetail } from '../db/models.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../middleware/errorHandler.js';
import {
  allocateNextCounter,
  previewNextCounter,
  runWithConcurrencyRetry,
} from '../services/counterService.js';
import { resolveIpdExportColumns, streamIpdCsvByDate } from '../services/csvService.js';
import { realtimeHub } from '../services/realtimeService.js';
import { toOpdRecordDTO } from '../services/patientMapper.js';
import { renderHtmlToPdfBuffer } from '../services/pdfService.js';
import { getPricingPolicy } from '../services/pricingService.js';
import { getHospitalBranding } from '../services/brandingService.js';
import { logAudit } from '../services/auditService.js';
import { renderIpdSlipHtml } from '../templates/ipdSlipTemplate.js';

const router = Router();

router.use(requireAuth);

function toIpdDTO(row: IpdDetail): IpdRecordDTO {
  const t = row.ipd ? String(row.ipd) : null;
  return {
    sno: Number(row.sno),
    srNo: Number(row.sr_no ?? 0),
    ipdNo: Number(row.ipdno ?? 0),
    opdNumber: Number(row.opdnumber ?? 0),
    referedDr: row.refered_dr ?? '',
    wardNo: row.wordno !== null && row.wordno !== undefined ? Number(row.wordno) : null,
    wardType: normalizeWardType(row.wordtype),
    ipdAmount: Number(row.ipdamount ?? 0),
    ipdAmountType: (row.ipdamount_type ?? '').toUpperCase(),
    ipdDate: row.ipd_date ? String(row.ipd_date) : '',
    ipdTime: t,
    ipdTime12: t ? formatTimeTo12h(t, true) : '',
  };
}

// Preview next IPD counter without reserving
router.get(
  '/preview',
  requirePermission('ipd'),
  asyncHandler(async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    const [serialnumber, ipdnumber, pricing] = await Promise.all([
      previewNextCounter(COUNTER_NAMES.IPD_SERIAL),
      previewNextCounter(COUNTER_NAMES.IPD),
      getPricingPolicy(),
    ]);
    const now = new Date();
    const data: IpdPreview = {
      serialnumber,
      ipdnumber,
      date: getKolkataDate(now),
      time: getKolkataTime12h(now),
      time24: getKolkataTime24h(now),
      ipdPaidAmount: pricing.ipdPaidAmount,
    };
    res.json({ status: true, data });
  })
);

// Server-side paginated/searchable/sortable IPD list joined with patient details
router.get(
  '/list',
  requirePermission('ipd_list'),
  asyncHandler(async (req, res) => {
    const query = ipdListQuerySchema.parse({
      draw: req.query.draw,
      start: req.query.start,
      length: req.query.length,
      search: typeof req.query.search === 'string' ? req.query.search : '',
      date: typeof req.query.date === 'string' ? req.query.date : '',
      sortBy: req.query.sortBy,
      sortDir: req.query.sortDir,
    });

    const sortColumnMap: Record<string, string> = {
      ipdno: 'i.ipdno',
      opdnumber: 'i.opdnumber',
      pesientname: 'p.pesientname',
      refered_dr: 'i.refered_dr',
      wordtype: 'i.wordtype',
      ipd_date: 'i.ipd_date',
    };
    const orderByCol = sortColumnMap[query.sortBy] ?? 'i.ipdno';
    const orderDir = query.sortDir === 'asc' ? 'ASC' : 'DESC';

    const sequelize = getSequelize();
    const baseConditions: string[] = [];
    const replacements: Record<string, unknown> = {
      limit: query.length,
      offset: query.start,
    };

    if (query.date) {
      baseConditions.push('i.ipd_date = :date');
      replacements.date = query.date;
    }

    const filterConditions = [...baseConditions];
    if (query.search) {
      const numericId = /^\d+$/.test(query.search) ? Number(query.search) : null;
      replacements.searchLike = `%${query.search}%`;
      const orParts = [
        'p.pesientname LIKE :searchLike',
        'p.fatherhusband LIKE :searchLike',
        'p.relation_name LIKE :searchLike',
        'p.mobileno LIKE :searchLike',
        'p.free_document_no LIKE :searchLike',
        'i.refered_dr LIKE :searchLike',
        'i.wordtype LIKE :searchLike',
      ];
      if (numericId !== null && Number.isSafeInteger(numericId)) {
        replacements.numericId = numericId;
        orParts.unshift('i.ipdno = :numericId', 'i.opdnumber = :numericId');
      }
      filterConditions.push(`(${orParts.join(' OR ')})`);
    }

    const baseWhereSql = baseConditions.length ? `WHERE ${baseConditions.join(' AND ')}` : '';
    const filterWhereSql = filterConditions.length ? `WHERE ${filterConditions.join(' AND ')}` : '';

    const totalRows = await sequelize.query<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM ipd_details i ${baseWhereSql}`,
      { replacements, type: QueryTypes.SELECT }
    );
    const recordsTotal = Number(totalRows[0]?.cnt ?? 0);

    let recordsFiltered = recordsTotal;
    if (query.search) {
      const filteredRows = await sequelize.query<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM ipd_details i LEFT JOIN pasient_details p ON p.opdId = i.opdnumber ${filterWhereSql}`,
        { replacements, type: QueryTypes.SELECT }
      );
      recordsFiltered = Number(filteredRows[0]?.cnt ?? 0);
    }

    interface JoinRow {
      sno: number;
      sr_no: number | null;
      ipdno: number | null;
      opdnumber: number | null;
      refered_dr: string | null;
      wordno: number | null;
      wordtype: string | null;
      ipdamount: number | null;
      ipdamount_type: string | null;
      ipd_date: string | null;
      pesientname: string | null;
      relation: string | null;
      relation_name: string | null;
      fatherhusband: string | null;
      mobileno: string | null;
      free_option: string | null;
      free_document_no: string | null;
    }

    const rows = await sequelize.query<JoinRow>(
      `
      SELECT
        i.sno, i.sr_no, i.ipdno, i.opdnumber, i.refered_dr, i.wordno, i.wordtype,
        i.ipdamount, i.ipdamount_type, i.ipd_date,
        p.pesientname, p.relation, p.relation_name, p.fatherhusband, p.mobileno,
        p.free_option, p.free_document_no
      FROM ipd_details i
      LEFT JOIN pasient_details p ON p.opdId = i.opdnumber
      ${filterWhereSql}
      ORDER BY ${orderByCol} ${orderDir}
      LIMIT :limit OFFSET :offset
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    const data: IpdListItemDTO[] = rows.map((item, idx) => ({
      rowNumber: query.start + idx + 1,
      sno: Number(item.sno),
      srNo: Number(item.sr_no ?? 0),
      ipdNo: Number(item.ipdno ?? 0),
      opdNumber: Number(item.opdnumber ?? 0),
      patientName: item.pesientname ?? '—',
      fatherHusband:
        formatRelationDisplay(item.relation, item.relation_name, item.fatherhusband) || '—',
      mobileNo: item.mobileno ?? '—',
      referedDr: item.refered_dr ?? '—',
      wardType: normalizeWardType(item.wordtype) || '—',
      wardNo: item.wordno !== null && item.wordno !== undefined ? Number(item.wordno) : null,
      ipdAmountType: (item.ipdamount_type ?? '').toUpperCase(),
      ipdAmount: Number(item.ipdamount ?? 0),
      freeOption: item.free_option ?? null,
      freeDocumentNo: item.free_document_no ?? null,
      ipdDate: item.ipd_date ? String(item.ipd_date).slice(0, 10) : '—',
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

// Streamed date-wise IPD CSV export with selectable columns
router.get(
  '/export',
  requirePermission('ipd_list'),
  asyncHandler(async (req, res) => {
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new HttpError(400, 'Please select a valid date (YYYY-MM-DD).');
    }

    const rawColumns = typeof req.query.columns === 'string' ? req.query.columns : undefined;
    const selectedColumns = resolveIpdExportColumns(rawColumns);
    if (selectedColumns.length === 0) {
      throw new HttpError(400, 'Please select at least one valid column to export.');
    }

    const exported = await streamIpdCsvByDate(res, date, selectedColumns);
    if (exported === 0) {
      res.status(404).json({ status: false, message: 'No IPD data found for this date' });
    }
  })
);

// Lookup existing OPD patient for IPD admission
router.get(
  '/lookup/:opdId',
  requirePermission('ipd'),
  asyncHandler(async (req, res) => {
    const opdId = Number(req.params.opdId);
    if (!Number.isInteger(opdId) || opdId <= 0) {
      throw new HttpError(400, 'Please enter a valid OPD ID.');
    }

    const patient = await PatientDetail.findOne({ where: { opdId } });
    if (!patient) {
      res.status(404).json({ status: false, message: 'OPD details not found.' });
      return;
    }

    const [existingIpd, pricing] = await Promise.all([
      IpdDetail.findOne({ where: { opdnumber: opdId } }),
      getPricingPolicy(),
    ]);

    const chargesUpper = (patient.charges ?? '').trim().toUpperCase();
    const opdAmt = Number(patient.chargesamount ?? 0);
    const suggestedIpdAmount = chargesUpper === 'FREE' ? 0 : pricing.ipdPaidAmount;

    const data: IpdLookupDTO = {
      opdId: Number(patient.opdId ?? 0),
      sr: Number(patient.sr),
      patientName: patient.pesientname ?? '',
      gender: patient.gender ?? '',
      age: patient.age !== null && patient.age !== undefined ? Number(patient.age) : null,
      ageUnit: patient.ymd ?? 'Year',
      fatherHusband: formatRelationDisplay(
        patient.relation,
        patient.relation_name,
        patient.fatherhusband
      ),
      pdate: patient.pdate ? String(patient.pdate) : '',
      address: patient.address ?? '',
      mlcPmlc: patient.mlc_pmlc ?? 'NONE',
      charges: chargesUpper,
      freeOption: chargesUpper === 'FREE' ? patient.free_option ?? null : null,
      freeDocumentNo: chargesUpper === 'FREE' ? patient.free_document_no ?? null : null,
      opdAmount: Number.isFinite(opdAmt) ? opdAmt : 0,
      suggestedIpdAmount,
      existingIpdNo: existingIpd ? Number(existingIpd.ipdno) : null,
    };

    res.json({ status: true, data });
  })
);

// Create IPD admission atomically with duplicate OPD protection
router.post(
  '/',
  requirePermission('ipd'),
  asyncHandler(async (req, res) => {
    const parsed = ipdCreateSchema.parse(req.body);
    const patient = await PatientDetail.findOne({ where: { opdId: parsed.opdId } });
    if (!patient) {
      throw new HttpError(404, 'OPD details not found for the given OPD number.');
    }

    const duplicate = await IpdDetail.findOne({ where: { opdnumber: parsed.opdId } });
    if (duplicate) {
      throw new HttpError(
        409,
        `IPD is already created for OPD number ${parsed.opdId} (IPD #${duplicate.ipdno}).`
      );
    }

    const pricing = await getPricingPolicy();
    const chargesUpper = (patient.charges ?? '').trim().toUpperCase() === 'FREE' ? 'FREE' : 'PAID';
    const ipdAmount = chargesUpper === 'FREE' ? 0 : pricing.ipdPaidAmount;

    const now = new Date();
    const ipdDate = getKolkataDate(now);
    const ipdTime = getKolkataTime24h(now);
    const sequelize = getSequelize();

    const created = await runWithConcurrencyRetry(() =>
      sequelize.transaction(async (transaction) => {
        const ipdno = await allocateNextCounter(COUNTER_NAMES.IPD, transaction);
        const srNo = await allocateNextCounter(COUNTER_NAMES.IPD_SERIAL, transaction);

        return IpdDetail.create(
          {
            sr_no: srNo,
            ipdno,
            opdnumber: parsed.opdId,
            refered_dr: parsed.referedDr,
            wordno: parsed.wardNumber,
            wordtype: normalizeWardType(parsed.wardType),
            ipdamount: ipdAmount,
            ipdamount_type: chargesUpper,
            ipd_date: ipdDate,
            ipd: ipdTime,
          },
          { transaction }
        );
      })
    );

    const dto = toIpdDTO(created);
    realtimeHub.broadcast('ipd:created', {
      ipdNo: dto.ipdNo,
      srNo: dto.srNo,
      opdNumber: dto.opdNumber,
      createdBy: req.user?.name ?? 'Staff',
    });
    logAudit(req, {
      action: 'IPD_CREATE',
      entityType: 'ipd',
      entityId: dto.ipdNo,
      summary: `Created IPD #${dto.ipdNo} for OPD #${dto.opdNumber} (${dto.wardType}, ${dto.ipdAmountType} ₹${dto.ipdAmount})`,
    });

    res.status(201).json({
      status: true,
      message: 'IPD details saved successfully',
      data: {
        ...dto,
        patient: toOpdRecordDTO(patient),
      },
    });
  })
);

router.get(
  '/:ipdId/print-html',
  requirePermission('ipd', 'ipd_list_print'),
  asyncHandler(async (req, res) => {
    const ipdId = Number(req.params.ipdId);
    if (!Number.isInteger(ipdId) || ipdId <= 0) {
      throw new HttpError(400, 'Invalid IPD ID.');
    }
    const ipd = await IpdDetail.findOne({ where: { ipdno: ipdId } });
    if (!ipd) {
      throw new HttpError(404, 'IPD record not found.');
    }
    const patient = await PatientDetail.findOne({ where: { opdId: ipd.opdnumber ?? 0 } });
    if (!patient) {
      throw new HttpError(404, 'Patient data not found for this IPD.');
    }
    const [pricing, branding] = await Promise.all([getPricingPolicy(), getHospitalBranding()]);
    const html = renderIpdSlipHtml(toIpdDTO(ipd), toOpdRecordDTO(patient), pricing, branding);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  })
);

router.get(
  '/:ipdId/pdf',
  requirePermission('ipd', 'ipd_list_print'),
  asyncHandler(async (req, res) => {
    const ipdId = Number(req.params.ipdId);
    if (!Number.isInteger(ipdId) || ipdId <= 0) {
      throw new HttpError(400, 'Invalid IPD ID.');
    }
    const ipd = await IpdDetail.findOne({ where: { ipdno: ipdId } });
    if (!ipd) {
      throw new HttpError(404, 'IPD record not found.');
    }
    const patient = await PatientDetail.findOne({ where: { opdId: ipd.opdnumber ?? 0 } });
    if (!patient) {
      throw new HttpError(404, 'Patient data not found for this IPD.');
    }
    const [pricing, branding] = await Promise.all([getPricingPolicy(), getHospitalBranding()]);
    const html = renderIpdSlipHtml(toIpdDTO(ipd), toOpdRecordDTO(patient), pricing, branding);
    const pdfBuffer = await renderHtmlToPdfBuffer(html, { landscape: false });

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="IPD-${ipdId}.pdf"`);
    res.send(pdfBuffer);
  })
);

export default router;
