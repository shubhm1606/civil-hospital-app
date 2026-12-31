import { HOSPITAL_INFO, type ReportSummaryResponse } from '@hospital/shared';
import { escapeHtml, getDevanagariFontFaceCss, getPdfAssets } from './assets.js';
import type { ResolvedHospitalBranding } from '../services/brandingService.js';

export function renderReportPdfHtml(
  report: ReportSummaryResponse,
  branding?: ResolvedHospitalBranding
): string {
  const assets = getPdfAssets();
  const logo1 = branding?.leftLogo ?? assets.logo1;
  const b = branding ?? HOSPITAL_INFO;
  const t = report.totals;
  const totalOpdCount = t.opdFreeCount + t.opdPaidCount + t.emOpdFreeCount + t.emOpdPaidCount;
  const totalOpdAmount = t.opdTotalAmount + t.emOpdTotalAmount;
  const totalIpdCount = t.ipdFreeCount + t.ipdPaidCount;

  const bodyRows = report.rows
    .map((data) => {
      const opdCount = data.opdFreeCount + data.opdPaidCount + data.emOpdFreeCount + data.emOpdPaidCount;
      const opdAmount = data.opdTotalAmount + data.emOpdTotalAmount;
      const ipdCount = data.ipdFreeCount + data.ipdPaidCount;
      const grandCount = opdCount + ipdCount;
      const grandAmount = opdAmount + data.ipdTotalAmount;

      return `
        <tr>
          <td class="date-col">${escapeHtml(data.date)}</td>
          <td>${escapeHtml(data.opdFreeCount)}</td>
          <td>${escapeHtml(data.opdPaidCount)}</td>
          <td>${escapeHtml(data.opdTotalAmount)}</td>
          <td>${escapeHtml(data.emOpdFreeCount)}</td>
          <td>${escapeHtml(data.emOpdPaidCount)}</td>
          <td>${escapeHtml(data.emOpdTotalAmount)}</td>
          <td>${escapeHtml(opdCount)}</td>
          <td>${escapeHtml(opdAmount)}</td>
          <td>${escapeHtml(data.ipdFreeCount)}</td>
          <td>${escapeHtml(data.ipdPaidCount)}</td>
          <td>${escapeHtml(ipdCount)}</td>
          <td>${escapeHtml(data.ipdTotalAmount)}</td>
          <td>-</td><td>-</td><td>-</td><td>-</td>
          <td>-</td><td>-</td><td>-</td><td>-</td>
          <td>${escapeHtml(grandCount)}</td>
          <td>${escapeHtml(grandAmount)}</td>
        </tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8">
  <title>OPD IPD Report (${escapeHtml(report.startDate)} to ${escapeHtml(report.endDate)})</title>
  <style>
    ${getDevanagariFontFaceCss()}
    @page { size: A4 landscape; margin: 8mm; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'NotoSansDevanagariLocal', 'Mangal', 'Arial', sans-serif;
      color: #000;
      background: #fff;
    }
    .pdf-header { text-align: center; position: relative; margin-bottom: 10px; min-height: 82px; }
    .pdf-header .logo { position: absolute; top: 0; left: 10px; }
    .pdf-header .logo img { width: 75px; height: 75px; object-fit: contain; }
    .pdf-header p { margin: 2px 0; font-size: 11px; }
    .pdf-header .title { font-size: 14px; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 9px; }
    th, td { border: 1px solid #000; padding: 3px 2px; text-align: center; word-wrap: break-word; }
    th { background: #f3f4f6; font-weight: bold; }
    th.date-col, td.date-col { width: 64px; white-space: nowrap; font-size: 8.5px; }
    tfoot td { font-weight: bold; background: #e9ecef; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
  </style>
</head>
<body>
  <div class="pdf-header">
    ${logo1 ? `<div class="logo"><img src="${logo1}" alt="Logo"></div>` : ''}
    <p class="title">Patient Welfare Committee (${escapeHtml(b.committeeHindi)})</p>
    <p>${escapeHtml(b.englishName)}</p>
    <p>${escapeHtml(b.englishDistrict)}</p>
    <p>Emergency Call No : ${escapeHtml(b.emergencyCallNo)} | Report Period : ${escapeHtml(report.startDate)} to ${escapeHtml(report.endDate)}</p>
  </div>
  <table>
    <thead>
      <tr>
        <th rowspan="3" class="date-col">Date</th>
        <th colspan="8">OPD Patients (Number of Patients and Income)</th>
        <th colspan="4">IPD Patients (Number of Patients and Income)</th>
        <th colspan="8">Income Received Through Receipts</th>
        <th colspan="2">Grand Total</th>
      </tr>
      <tr>
        <th colspan="3">General OPD (Rs.10.00)</th>
        <th colspan="3">Special OPD (Rs.30.00)</th>
        <th colspan="2">Total</th>
        <th colspan="2">IPD (Rs.30.00)</th>
        <th colspan="2">Total</th>
        <th colspan="2">Private Ward</th>
        <th colspan="2">X-Ray</th>
        <th colspan="2">Anti Rabies</th>
        <th colspan="2">Total</th>
        <th colspan="2">&nbsp;</th>
      </tr>
      <tr>
        <th>Free</th><th>Paid</th><th>Income</th>
        <th>Free</th><th>Paid</th><th>Income</th>
        <th>Number</th><th>Income</th>
        <th>Free</th><th>Paid</th>
        <th>Number</th><th>Income</th>
        <th>Number</th><th>Income</th>
        <th>Number</th><th>Income</th>
        <th>Number</th><th>Income</th>
        <th>Number</th><th>Income</th>
        <th>Number</th><th>Income</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows || '<tr><td colspan="23">No records found for selected date range.</td></tr>'}
    </tbody>
    <tfoot>
      <tr>
        <td>Total</td>
        <td>${escapeHtml(t.opdFreeCount)}</td>
        <td>${escapeHtml(t.opdPaidCount)}</td>
        <td>${escapeHtml(t.opdTotalAmount)}</td>
        <td>${escapeHtml(t.emOpdFreeCount)}</td>
        <td>${escapeHtml(t.emOpdPaidCount)}</td>
        <td>${escapeHtml(t.emOpdTotalAmount)}</td>
        <td>${escapeHtml(totalOpdCount)}</td>
        <td>${escapeHtml(totalOpdAmount)}</td>
        <td>${escapeHtml(t.ipdFreeCount)}</td>
        <td>${escapeHtml(t.ipdPaidCount)}</td>
        <td>${escapeHtml(totalIpdCount)}</td>
        <td>${escapeHtml(t.ipdTotalAmount)}</td>
        <td>-</td><td>-</td><td>-</td><td>-</td>
        <td>-</td><td>-</td><td>-</td><td>-</td>
        <td>${escapeHtml(t.grandTotalPatients)}</td>
        <td>${escapeHtml(t.grandTotalAmount)}</td>
      </tr>
    </tfoot>
  </table>
</body>
</html>`;
}
