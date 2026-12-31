import {
  formatTimeTo12h,
  getFreeOptionLabel,
  HOSPITAL_INFO,
  type OpdRecordDTO,
  type PricingPolicy,
} from '@hospital/shared';
import { escapeHtml, getDevanagariFontFaceCss, getPdfAssets } from './assets.js';
import type { ResolvedHospitalBranding } from '../services/brandingService.js';

export function renderOpdSlipHtml(
  record: OpdRecordDTO,
  pricing: PricingPolicy,
  branding?: ResolvedHospitalBranding
): string {
  const assets = getPdfAssets();
  const logo1 = branding?.leftLogo ?? assets.logo1;
  const logo2 = branding?.rightLogo ?? assets.logo2;
  const rxImg = assets.rxImg;
  const b = branding ?? HOSPITAL_INFO;
  const formattedTime = record.ptime ? formatTimeTo12h(record.ptime, false) : '';
  const freeLabel = getFreeOptionLabel(record.freeOption);
  const amountNum = Number(record.chargesAmount ?? 0);
  const formattedAmount = Number.isFinite(amountNum) ? amountNum.toFixed(2) : String(record.chargesAmount ?? '0.00');
  const isFree = (record.charges || '').toUpperCase() === 'FREE';
  const feeContext = isFree ? 'FREE' : (record.tags || '').toLowerCase() === 'emergency' ? 'EMERGENCY' : 'GENERAL';

  const investigations = [
    'ECG',
    'USG',
    'BMP',
    'X-RAY',
    'Acid-fast Bacillus (AFB)',
    'CBC',
    'Hb',
    'T & D',
    'Platelets Count',
    'Blood Pressure (BP)',
    'Blood Group / Rh Factor',
    'BT / CT',
    'Blood Sugar Fasting',
    'Blood Sugar PP',
    'Blood Sugar Random',
    'Serum Creatinine',
    'Blood Urea',
    'Serum Bilirubin',
    'Uric Acid',
    'WIDAL',
    'HBsAg',
    'Urine Pregnancy Test',
    'Urine R/M',
    'ESR',
  ];

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8">
  <title>OPD Slip #${escapeHtml(record.opdId)}</title>
  <style>
    ${getDevanagariFontFaceCss()}
    @page { size: A4 portrait; margin: 5mm 6mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #fff;
      color: #000;
    }
    body {
      font-family: 'Times New Roman', Georgia, 'NotoSansDevanagariLocal', 'Mangal', serif;
      font-size: 11px;
      line-height: 1.35;
    }
    .slip-page {
      width: 100%;
      height: 277mm;
      max-height: 277mm;
      border: 1.5px solid #000;
      padding: 5px 8px 6px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td {
      vertical-align: top;
      padding: 1px 2px;
    }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }

    /* Header */
    .header-table {
      border-bottom: 1.8px solid #000;
      margin-bottom: 4px;
      flex-shrink: 0;
    }
    .header-table td {
      padding-bottom: 4px;
      vertical-align: middle;
    }
    .header-logo {
      width: 78px;
      height: 78px;
      object-fit: contain;
      display: block;
    }
    .header-logo-right {
      margin-left: auto;
    }
    .charges-line {
      font-family: 'NotoSansDevanagariLocal', 'Times New Roman', serif;
      font-size: 12px;
      font-weight: 700;
      color: #b91c1c;
      line-height: 1.25;
      margin-bottom: 1px;
    }
    .header-title {
      font-family: 'NotoSansDevanagariLocal', 'Times New Roman', serif;
      font-size: 15px;
      font-weight: 700;
      color: #000;
      line-height: 1.25;
    }
    .header-sub {
      font-family: 'NotoSansDevanagariLocal', 'Times New Roman', serif;
      font-size: 12.2px;
      font-weight: 700;
      color: #000;
      line-height: 1.28;
    }

    /* Registration & Title */
    .reg-no {
      text-align: right;
      font-size: 11px;
      font-weight: 700;
      margin: 1px 2px 2px;
    }
    .slip-title {
      text-align: center;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.3px;
      margin: 0 0 5px;
    }

    /* Patient Details Box */
    .patient-box {
      border: 1.5px solid #000;
      padding: 6px 10px 7px;
      margin-bottom: 6px;
      flex-shrink: 0;
    }
    .patient-box td {
      font-family: 'Times New Roman', 'NotoSansDevanagariLocal', serif;
      font-size: 12px;
      line-height: 1.55;
      padding: 1px 4px;
    }
    .p-label {
      font-weight: 700;
    }
    .free-cat {
      font-size: 10px;
      font-weight: 700;
      margin-left: 4px;
      padding: 0 4px;
      border: 1px solid #555;
      background: #f3f4f6;
    }

    /* Main Investigation + Rx Box */
    .main-box {
      border: 1.5px solid #000;
      flex: 1;
      display: flex;
      min-height: 130mm;
    }
    .inv-col {
      width: 27%;
      border-right: 1.5px solid #000;
      padding: 6px 8px 8px 7px;
    }
    .inv-title {
      font-size: 14.5px;
      font-weight: 700;
      text-decoration: underline;
      margin-bottom: 5px;
    }
    .inv-item {
      font-family: 'Times New Roman', Georgia, serif;
      font-size: 12.8px;
      line-height: 1.48;
      white-space: normal;
      word-break: break-word;
    }
    .rx-col {
      width: 73%;
      padding: 6px 12px;
      background: #fff;
    }
    .clinical-label {
      font-size: 10px;
      font-weight: 700;
      line-height: 1.5;
      margin-bottom: 1px;
    }
    .rx-symbol-main {
      margin-top: 2px;
    }
    .rx-symbol-main img {
      height: 30px;
      width: auto;
      display: block;
    }
    .rx-glyph-main {
      font-family: 'Times New Roman', Georgia, serif;
      font-size: 28px;
      font-weight: 400;
      line-height: 1;
    }

    /* Validity / Timing Bar */
    .timing-bar {
      text-align: center;
      font-size: 9px;
      font-weight: 700;
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      padding: 4px 4px;
      margin-top: 5px;
      margin-bottom: 10px;
      letter-spacing: 0.1px;
    }

    /* Bottom Tear-off Slip */
    .tear-off {
      width: 100%;
      margin-top: auto;
      padding-bottom: 2px;
      flex-shrink: 0;
    }
    .tear-left {
      width: 30%;
      border-right: 1px solid #000;
      padding: 4px 8px 4px 3px;
      font-family: 'Times New Roman', 'NotoSansDevanagariLocal', serif;
      font-size: 10.8px;
      line-height: 1.62;
    }
    .tear-left .t-label {
      font-weight: 700;
    }
    .tear-right {
      width: 70%;
      padding: 2px 4px 0 8px;
      vertical-align: top;
    }
    .rx-symbol-small img {
      height: 22px;
      width: auto;
      display: block;
    }
    .rx-glyph-small {
      font-family: 'Times New Roman', Georgia, serif;
      font-size: 21px;
      line-height: 1;
    }
    .rx-line {
      border-bottom: 1px solid #222;
      height: 17px;
      width: 100%;
    }
    .sig-row {
      display: flex;
      justify-content: flex-end;
      align-items: flex-end;
      margin-top: 4px;
      padding-top: 3px;
      border-bottom: 1px solid #000;
      padding-bottom: 2px;
      font-size: 8.5px;
      font-weight: 700;
    }
    .sig-gap {
      display: inline-block;
      width: 115px;
    }

    @media print {
      html, body {
        width: 100%;
        margin: 0 !important;
        padding: 0 !important;
        background: #fff !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .slip-page {
        width: 100%;
        height: 277mm;
        max-height: 277mm;
      }
    }
  </style>
</head>
<body>
  <div class="slip-page" data-fee-context="${escapeHtml(feeContext)}">
    <!-- Header -->
    <table class="header-table">
      <tr>
        <td width="13%" class="text-left">
          ${logo1 ? `<img class="header-logo" src="${logo1}" alt="MP Government Logo">` : ''}
        </td>
        <td width="74%" class="text-center">
          <div class="charges-line">(जनरल चार्जेज :- ${escapeHtml(pricing.opdGeneralPaidAmount)} / इमरजेंसी चार्जेज :- ${escapeHtml(pricing.opdEmergencyPaidAmount)}) (IPD Amount :- ${escapeHtml(pricing.ipdPaidAmount)})</div>
          <div class="header-title">${escapeHtml(b.committeeHindi)}</div>
          <div class="header-sub">${escapeHtml(b.nameHindi)}</div>
          <div class="header-sub">${escapeHtml(b.addressHindi)}</div>
          <div class="header-sub">${escapeHtml(b.nameHindi)}</div>
          <div class="header-sub">${escapeHtml(b.addressHindi)}</div>
        </td>
        <td width="13%" class="text-right">
          ${logo2 ? `<img class="header-logo header-logo-right" src="${logo2}" alt="NQAS Logo">` : ''}
        </td>
      </tr>
    </table>

    <div class="reg-no">
      Registration No : ${escapeHtml(record.opdId)}/${escapeHtml(b.registrationSuffix)}
    </div>

    <div class="slip-title">PATIENT REGISTRATION</div>

    <!-- Patient Box -->
    <div class="patient-box">
      <table>
        <tr>
          <td width="50%">
            <div><span class="p-label">Patient Name :</span> ${escapeHtml(record.patientName || 'N/A')}</div>
            <div><span class="p-label">Age :</span> ${escapeHtml(record.age ?? 'N/A')} ${escapeHtml(record.ageUnit || '')}</div>
            <div><span class="p-label">Address :</span> ${escapeHtml(record.address || 'N/A')}</div>
            <div><span class="p-label">Disease :</span> ${escapeHtml(record.disease || 'N/A')}</div>
            <div><span class="p-label">MLC / PMLC :</span> ${escapeHtml(record.mlcPmlc || 'NONE')}</div>
          </td>
          <td width="50%">
            <div><span class="p-label">Father/Husband :</span> ${escapeHtml(record.fatherHusbandDisplay || 'N/A')}</div>
            <div><span class="p-label">Gender :</span> ${escapeHtml(record.gender || 'N/A')}</div>
            <div><span class="p-label">Contact No :</span> ${escapeHtml(record.mobileNo || 'N/A')}</div>
            <div><span class="p-label">Registration Date :</span> ${escapeHtml(record.pdate || 'N/A')} ${escapeHtml(formattedTime)}</div>
            <div>
              <span class="p-label">Fee / Free :</span> ₹${escapeHtml(formattedAmount)}
              ${
                isFree && (freeLabel || record.freeDocumentNo)
                  ? `<span class="free-cat">${escapeHtml(freeLabel || 'FREE')}${
                      record.freeDocumentNo ? ` : ${escapeHtml(record.freeDocumentNo)}` : ''
                    }</span>`
                  : ''
              }
            </div>
            <div><span class="p-label">Charges :</span> ${escapeHtml(record.charges || 'N/A')}</div>
          </td>
        </tr>
      </table>
    </div>

    <!-- Main Investigation & Rx Area -->
    <div class="main-box">
      <div class="inv-col">
        <div class="inv-title">Investigation</div>
        ${investigations.map((item) => `<div class="inv-item">[ ] ${escapeHtml(item)}</div>`).join('\n        ')}
      </div>
      <div class="rx-col">
        <div class="clinical-label">Brief History :</div>
        <div class="clinical-label">G / E :</div>
        <div class="clinical-label">Presumptive / Definite Diagnosis :</div>
        <div class="rx-symbol-main">
          ${rxImg ? `<img src="${rxImg}" alt="Rx">` : '<span class="rx-glyph-main">&#8478;</span>'}
        </div>
      </div>
    </div>

    <!-- Timing Bar -->
    <div class="timing-bar">
      ${escapeHtml(b.validityNote)} || ${escapeHtml(b.opdTimings)}
    </div>

    <!-- Bottom Tear-Off Slip -->
    <table class="tear-off">
      <tr>
        <td class="tear-left">
          <div><span class="t-label">Registration No :</span> ${escapeHtml(record.opdId)}</div>
          <div><span class="t-label">Registration Date :</span> ${escapeHtml(record.pdate || 'N/A')} ${escapeHtml(formattedTime)}</div>
          <div><span class="t-label">Patient Name :</span> ${escapeHtml(record.patientName || 'N/A')}</div>
          <div><span class="t-label">Father / Husband :</span> ${escapeHtml(record.fatherHusbandDisplay || 'N/A')}</div>
          <div><span class="t-label">Mobile :</span> ${escapeHtml(record.mobileNo || 'N/A')}</div>
          <div><span class="t-label">Age / Gender :</span> ${escapeHtml(record.age ?? 'N/A')} ${escapeHtml(record.ageUnit || '')} / ${escapeHtml(record.gender || 'N/A')}</div>
          <div><span class="t-label">Address :</span> ${escapeHtml(record.address || 'N/A')}</div>
          <div><span class="t-label">Disease :</span> ${escapeHtml(record.disease || 'N/A')}</div>
        </td>
        <td class="tear-right">
          <div class="rx-symbol-small">
            ${rxImg ? `<img src="${rxImg}" alt="Rx">` : '<span class="rx-glyph-small">&#8478;</span>'}
          </div>
          ${Array.from({ length: 7 }, () => '<div class="rx-line"></div>').join('\n          ')}
          <div class="sig-row">
            <span class="sig-gap"></span><span>Doctor Signature</span>
          </div>
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}
