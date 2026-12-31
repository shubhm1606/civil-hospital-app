import { Router } from 'express';
import { reportQuerySchema } from '@hospital/shared';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { streamReportExcel } from '../services/excelService.js';
import { renderHtmlToPdfBuffer } from '../services/pdfService.js';
import { getReportSummary } from '../services/reportService.js';
import { getHospitalBranding } from '../services/brandingService.js';
import { renderReportPdfHtml } from '../templates/reportPdfTemplate.js';

const router = Router();

router.use(requireAuth, requirePermission('report'));

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const parsed = reportQuerySchema.parse({
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    const report = await getReportSummary(parsed.startDate, parsed.endDate);
    res.json(report);
  })
);

router.get(
  '/export/excel',
  asyncHandler(async (req, res) => {
    const parsed = reportQuerySchema.parse({
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    const report = await getReportSummary(parsed.startDate, parsed.endDate);
    await streamReportExcel(res, report);
  })
);

router.get(
  '/export/pdf',
  asyncHandler(async (req, res) => {
    const parsed = reportQuerySchema.parse({
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    const report = await getReportSummary(parsed.startDate, parsed.endDate);
    if (report.rows.length === 0) {
      res.status(404).json({
        status: false,
        message: 'No data available for the selected date range.',
      });
      return;
    }
    const branding = await getHospitalBranding();
    const html = renderReportPdfHtml(report, branding);
    const pdfBuffer = await renderHtmlToPdfBuffer(html, { landscape: true });

    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="OPD-IPD-Report-${parsed.startDate}-to-${parsed.endDate}.pdf"`
    );
    res.send(pdfBuffer);
  })
);

router.get(
  '/export/print-html',
  asyncHandler(async (req, res) => {
    const parsed = reportQuerySchema.parse({
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });
    const report = await getReportSummary(parsed.startDate, parsed.endDate);
    const branding = await getHospitalBranding();
    const html = renderReportPdfHtml(report, branding);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  })
);

export default router;
