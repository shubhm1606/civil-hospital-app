import ExcelJS from 'exceljs';
import type { Response } from 'express';
import { HOSPITAL_INFO, type ReportSummaryResponse } from '@hospital/shared';

export async function streamReportExcel(
  res: Response,
  report: ReportSummaryResponse
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = HOSPITAL_INFO.brandTitle;
  wb.created = new Date();

  const ws = wb.addWorksheet('OPD_IPD_Report');

  ws.mergeCells('A1:O1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `${HOSPITAL_INFO.englishName} (${HOSPITAL_INFO.englishDistrict})`;
  titleCell.font = { bold: true, size: 13 };
  titleCell.alignment = { horizontal: 'center' };

  ws.mergeCells('A2:O2');
  const subCell = ws.getCell('A2');
  subCell.value = `OPD / IPD Summary Report: ${report.startDate} to ${report.endDate}`;
  subCell.font = { italic: true, size: 11 };
  subCell.alignment = { horizontal: 'center' };

  ws.addRow([]);

  const headerRow = ws.addRow([
    'Date',
    'Gen OPD Free',
    'Gen OPD Paid',
    'Gen OPD Amount',
    'Emergency Free',
    'Emergency Paid',
    'Emergency Amount',
    'Total OPD Count',
    'Total OPD Amount',
    'IPD Free',
    'IPD Paid',
    'Total IPD Count',
    'Total IPD Amount',
    'Grand Total Patients',
    'Grand Total Amount',
  ]);
  headerRow.font = { bold: true };
  headerRow.alignment = { horizontal: 'center', wrapText: true };

  for (const r of report.rows) {
    const opdCount = r.opdFreeCount + r.opdPaidCount + r.emOpdFreeCount + r.emOpdPaidCount;
    const opdAmt = r.opdTotalAmount + r.emOpdTotalAmount;
    const ipdCount = r.ipdFreeCount + r.ipdPaidCount;
    const grandCount = opdCount + ipdCount;
    const grandAmt = opdAmt + r.ipdTotalAmount;

    ws.addRow([
      r.date,
      r.opdFreeCount,
      r.opdPaidCount,
      r.opdTotalAmount,
      r.emOpdFreeCount,
      r.emOpdPaidCount,
      r.emOpdTotalAmount,
      opdCount,
      opdAmt,
      r.ipdFreeCount,
      r.ipdPaidCount,
      ipdCount,
      r.ipdTotalAmount,
      grandCount,
      grandAmt,
    ]);
  }

  const t = report.totals;
  const totalOpdCount = t.opdFreeCount + t.opdPaidCount + t.emOpdFreeCount + t.emOpdPaidCount;
  const totalOpdAmt = t.opdTotalAmount + t.emOpdTotalAmount;
  const totalIpdCount = t.ipdFreeCount + t.ipdPaidCount;

  const totalsRow = ws.addRow([
    'Total',
    t.opdFreeCount,
    t.opdPaidCount,
    t.opdTotalAmount,
    t.emOpdFreeCount,
    t.emOpdPaidCount,
    t.emOpdTotalAmount,
    totalOpdCount,
    totalOpdAmt,
    t.ipdFreeCount,
    t.ipdPaidCount,
    totalIpdCount,
    t.ipdTotalAmount,
    t.grandTotalPatients,
    t.grandTotalAmount,
  ]);
  totalsRow.font = { bold: true };

  ws.columns.forEach((col, i) => {
    col.width = i === 0 ? 14 : 15;
  });

  const filename = `OPD-IPD-Report-${report.startDate}-to-${report.endDate}.xlsx`;
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  await wb.xlsx.write(res);
  res.end();
}
