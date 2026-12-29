import {
  formatTimeTo12h,
  getFreeOptionLabel,
  HOSPITAL_INFO,
  type OpdRecordDTO,
  type PricingPolicy,
} from '@hospital/shared';
import { escapeHtml, getDevanagariFontFaceCss, getPdfAssets } from './assets.js';

export function renderOpdSlipHtml(record: OpdRecordDTO, pricing: PricingPolicy): string {
  const { logo1, logo2, rxImg } = getPdfAssets();
  const formattedTime = record.ptime ? formatTimeTo12h(record.ptime, false) : '';
  const freeLabel = getFreeOptionLabel(record.freeOption);

  // Fix Laravel defect: derive fee label cleanly from charges & tags (never label FREE as EMERGENCY)
  const isFree = record.charges.toUpperCase() === 'FREE';
  const isEmergency = record.tags.toLowerCase() === 'emergency';
  const feeContext = isFree ? 'FREE' : isEmergency ? 'EMERGENCY' : 'GENERAL';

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
    body {
      font-family: 'NotoSansDevanagariLocal', 'Mangal', 'DejaVu Sans', sans-serif;
      font-size: 11px;
      color: #000;
      margin: 0;
      padding: 0;
      background: #fff;
    }
    .slip-container {
      width: 100%;
      border: 1.5px solid #000;
      padding: 6px 8px;
    }
    table { width: 100%; border-collapse: collapse; }
    td { vertical-align: top; padding: 1px 3px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .header-table { border-bottom: 1.5px solid #000; margin-bottom: 4px; }
    .header-table img { width: 72px; height: 72px; object-fit: contain; }
    .charges-line { font-size: 12.5px; color: #c62828; font-weight: bold; }
    .header-title { font-size: 17px; font-weight: bold; margin-top: 2px; }
    .header-sub { font-size: 13.5px; font-weight: bold; line-height: 1.3; }
    .reg-no { font-size: 11.5px; font-weight: bold; text-align: right; margin: 3px 0; }
    .black-title {
      text-align: center;
      font-weight: bold;
      padding: 3px 0;
      font-size: 12.5px;
      margin: 2px 0 4px 0;
      letter-spacing: 0.4px;
    }
    .patient-box {
      border: 1.5px solid #000;
      padding: 5px 7px;
      margin-bottom: 5px;
    }
    .patient-box td { font-size: 12px; line-height: 1.5; padding: 1px 4px; }
    .label { font-weight: bold; min-width: 105px; display: inline-block; }
    .fee-tag {
      background: #eee;
      border: 1px solid #999;
      padding: 0 4px;
      font-weight: bold;
      font-size: 10px;
      margin-left: 4px;
    }
    .main-table { border: 1.5px solid #000; margin-bottom: 4px; }
    .test-box {
      width: 27%;
      border-right: 1.5px solid #000;
      padding: 5px 6px;
    }
    .inv-title {
      font-weight: bold;
      font-size: 13px;
      border-bottom: 1px solid #000;
      margin-bottom: 6px;
      padding-bottom: 4px;
    }
    .inv-item { font-size: 10.5px; line-height: 1.65; }
    .rx-box {
      width: 73%;
      padding: 6px 10px;
      height: 510px;
    }
    .field-label { font-weight: bold; font-size: 11px; margin-top: 6px; margin-bottom: 2px; }
    .write-line { border-bottom: 1px solid #bbb; height: 22px; width: 100%; }
    .treatment-title { font-weight: bold; font-size: 13px; margin: 12px 0 6px 0; }
    .treatment-title img { width: 24px; height: 24px; vertical-align: middle; margin-right: 5px; }
    .timing-bar {
      text-align: center;
      font-size: 9.5px;
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      padding: 3px 0;
      margin: 4px 0;
      font-weight: 600;
    }
    .footer-head {
      background: #111;
      color: #fff;
      text-align: center;
      padding: 4px 4px;
      font-weight: bold;
      font-size: 10.5px;
      line-height: 1.35;
    }
    .footer-box { border: 1.5px solid #000; border-top: none; padding: 4px 6px; }
    .footer-box td { font-size: 11.5px; line-height: 1.5; padding: 2px 4px; }
    .f-label { font-weight: bold; min-width: 105px; display: inline-block; }
    .footer-right { border-left: 1.5px solid #000; padding-left: 8px; }
    .med-title img { width: 22px; height: 22px; vertical-align: middle; }
    .doctor-sig {
      text-align: right;
      margin-top: 18px;
      font-size: 10.5px;
      font-weight: bold;
    }
    .sig-line {
      display: inline-block;
      border-bottom: 1px solid #000;
      width: 160px;
      margin-right: 6px;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="slip-container">
    <table class="header-table">
      <tr>
        <td width="13%" class="text-left">
          ${logo1 ? `<img src="${logo1}" alt="Hospital Logo">` : ''}
        </td>
        <td width="74%" class="text-center">
          <div class="charges-line">(जनरल चार्जेज :- ${escapeHtml(pricing.opdGeneralPaidAmount)} / इमरजेंसी चार्जेज :- ${escapeHtml(pricing.opdEmergencyPaidAmount)}) (IPD Amount :- ${escapeHtml(pricing.ipdPaidAmount)})</div>
          <div class="header-title">${escapeHtml(HOSPITAL_INFO.committeeHindi)}</div>
          <div class="header-sub">${escapeHtml(HOSPITAL_INFO.nameHindi)}</div>
          <div class="header-sub">${escapeHtml(HOSPITAL_INFO.addressHindi)}</div>
        </td>
        <td width="13%" class="text-right">
          ${logo2 ? `<img src="${logo2}" alt="Emblem Logo">` : ''}
        </td>
      </tr>
    </table>

    <div class="reg-no">
      Registration No : <strong>${escapeHtml(record.opdId)}/${escapeHtml(HOSPITAL_INFO.registrationSuffix)}</strong>
      &nbsp;|&nbsp; Sr.# : <strong>${escapeHtml(record.sr)}</strong>
    </div>

    <div class="black-title">PATIENT REGISTRATION</div>

    <div class="patient-box">
      <table>
        <tr>
          <td width="49%">
            <div><span class="label">Patient Name</span> : ${escapeHtml(record.patientName || 'N/A')}</div>
            <div><span class="label">Age</span> : ${escapeHtml(record.age ?? 'N/A')} ${escapeHtml(record.ageUnit || '')}</div>
            <div><span class="label">Address</span> : ${escapeHtml(record.address || 'N/A')}</div>
            <div><span class="label">Disease</span> : ${escapeHtml(record.disease || 'N/A')}</div>
            <div><span class="label">MLC / PMLC</span> : ${escapeHtml(record.mlcPmlc || 'NONE')}</div>
          </td>
          <td width="51%">
            <div><span class="label">Father/Husband</span> : ${escapeHtml(record.fatherHusbandDisplay || 'N/A')}</div>
            <div><span class="label">Gender</span> : ${escapeHtml(record.gender || 'N/A')}</div>
            <div><span class="label">Contact No</span> : ${escapeHtml(record.mobileNo || 'N/A')}</div>
            <div><span class="label">Registration Date</span> : ${escapeHtml(record.pdate || 'N/A')} ${escapeHtml(formattedTime)}</div>
            <div>
              <span class="label">Fee / Free</span> : ₹${escapeHtml(record.chargesAmount)} (${escapeHtml(feeContext)})
              ${freeLabel ? `<span class="fee-tag">${escapeHtml(freeLabel)}</span>` : ''}
            </div>
            <div><span class="label">Charges</span> : ${escapeHtml(record.charges || 'N/A')}</div>
          </td>
        </tr>
      </table>
    </div>

    <table class="main-table">
      <tr>
        <td class="test-box">
          <div class="inv-title">Investigation</div>
          ${investigations.map((item) => `<div class="inv-item">&#9744; ${escapeHtml(item)}</div>`).join('\n          ')}
        </td>
        <td class="rx-box">
          <div class="field-label">Brief History :</div>
          <div class="write-line"></div>
          <div class="write-line"></div>
          <div class="field-label">G / E :</div>
          <div class="write-line"></div>
          <div class="field-label">Presumptive / Definite Diagnosis :</div>
          <div class="write-line"></div>
          <div class="write-line"></div>
          <div class="treatment-title">
            ${rxImg ? `<img src="${rxImg}" alt="Rx">` : '<strong>Rx</strong>'}
          </div>
          ${Array.from({ length: 12 }, () => '<div class="write-line"></div>').join('\n          ')}
        </td>
      </tr>
    </table>

    <div class="timing-bar">
      ${escapeHtml(HOSPITAL_INFO.validityNote)} || ${escapeHtml(HOSPITAL_INFO.opdTimings)}
    </div>

    <div class="footer-head">
      ${escapeHtml(HOSPITAL_INFO.nameHindi)} - ${escapeHtml(HOSPITAL_INFO.addressHindi)}
      <br>निःशुल्क औषधि वितरण केंद्र
    </div>

    <div class="footer-box">
      <table>
        <tr>
          <td width="44%">
            <div><span class="f-label">Registration No</span> : ${escapeHtml(record.opdId)}</div>
            <div><span class="f-label">Registration Date</span> : ${escapeHtml(record.pdate || 'N/A')} ${escapeHtml(formattedTime)}</div>
            <div><span class="f-label">Patient Name</span> : ${escapeHtml(record.patientName || 'N/A')}</div>
            <div><span class="f-label">Father / Husband</span> : ${escapeHtml(record.fatherHusbandDisplay || 'N/A')}</div>
            <div><span class="f-label">Mobile</span> : ${escapeHtml(record.mobileNo || 'N/A')}</div>
            <div><span class="f-label">Age / Gender</span> : ${escapeHtml(record.age ?? 'N/A')} ${escapeHtml(record.ageUnit || '')} / ${escapeHtml(record.gender || 'N/A')}</div>
            <div><span class="f-label">Address</span> : ${escapeHtml(record.address || 'N/A')}</div>
            <div><span class="f-label">Disease</span> : ${escapeHtml(record.disease || 'N/A')}</div>
          </td>
          <td width="56%" class="footer-right">
            <div class="med-title">
              ${rxImg ? `<img src="${rxImg}" alt="Rx">` : '<strong>Rx</strong>'}
            </div>
            ${Array.from({ length: 7 }, () => '<div class="write-line"></div>').join('\n            ')}
            <div class="doctor-sig">
              <span class="sig-line"></span> Doctor Signature
            </div>
          </td>
        </tr>
      </table>
    </div>
  </div>
</body>
</html>`;
}
