import {
  formatTimeTo12h,
  getFreeOptionLabel,
  HOSPITAL_INFO,
  type IpdRecordDTO,
  type OpdRecordDTO,
  type PricingPolicy,
} from '@hospital/shared';
import { escapeHtml, getDevanagariFontFaceCss, getPdfAssets } from './assets.js';
import type { ResolvedHospitalBranding } from '../services/brandingService.js';

export function renderIpdSlipHtml(
  ipd: IpdRecordDTO,
  patient: OpdRecordDTO,
  pricing: PricingPolicy,
  branding?: ResolvedHospitalBranding
): string {
  const assets = getPdfAssets();
  const logo1 = branding?.leftLogo ?? assets.logo1;
  const logo2 = branding?.rightLogo ?? assets.logo2;
  const rxImg = assets.rxImg;
  const b = branding ?? HOSPITAL_INFO;
  const formattedTime = ipd.ipdTime ? formatTimeTo12h(ipd.ipdTime, false) : '';
  const freeLabel = getFreeOptionLabel(patient.freeOption);
  const isFree = (ipd.ipdAmountType || '').toUpperCase() === 'FREE';

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8">
  <title>IPD Registration #${escapeHtml(ipd.ipdNo)}</title>
  <style>
    ${getDevanagariFontFaceCss()}
    @page { size: A4 portrait; margin: 7mm 8mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'NotoSansDevanagariLocal', 'Mangal', 'DejaVu Sans', sans-serif;
      font-size: 11px;
      color: #000;
      background: #fff;
    }
    table { width: 100%; border-collapse: collapse; }
    td { vertical-align: top; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .header-table { margin-bottom: 4px; }
    .header-table img { width: 68px; height: 68px; object-fit: contain; }
    .header-center { text-align: center; line-height: 1.3; }
    .charges-line { font-size: 12px; color: #c62828; font-weight: bold; }
    .header-title { font-size: 17px; font-weight: bold; }
    .header-sub { font-size: 13.5px; font-weight: bold; }
    .black-title {
      text-align: center;
      font-weight: bold;
      padding: 4px 0;
      font-size: 13.5px;
      margin: 4px 0;
      border-top: 1.5px solid #000;
      border-bottom: 1.5px solid #000;
    }
    .patient-box {
      border: 1.5px solid #000;
      padding: 6px 8px;
      margin-bottom: 6px;
    }
    .patient-box td { font-size: 12px; line-height: 1.5; padding: 1px 4px; }
    .label { font-weight: bold; }
    .diag-section { margin: 5px 0 7px 0; }
    .diag-row { display: flex; align-items: flex-end; gap: 6px; margin: 6px 0; font-size: 11.5px; font-weight: bold; }
    .diag-line { flex: 1; border-bottom: 1px solid #000; height: 14px; }
    .writing-table { border: 1.5px solid #000; margin-bottom: 8px; }
    .writing-left {
      width: 66%;
      border-right: 1.5px solid #000;
      height: 540px;
      padding: 8px 10px;
    }
    .writing-right {
      width: 34%;
      height: 540px;
      padding: 8px;
      text-align: center;
      position: relative;
    }
    .rx-symbol { width: 28px; height: 28px; }
    .treatment-title { font-size: 13px; font-weight: bold; margin-bottom: 10px; }
    .consent-text {
      position: absolute;
      bottom: 24px;
      left: 10px;
      right: 10px;
      font-size: 10.5px;
      line-height: 1.5;
    }
    .dash-line {
      text-align: center;
      font-size: 11px;
      letter-spacing: 2px;
      margin: 8px 0;
      border-top: 1px dashed #333;
      padding-top: 6px;
    }
    .footer-head { text-align: center; font-weight: bold; font-size: 11.5px; padding: 2px; }
    .ward-title { text-align: center; font-weight: bold; font-size: 13px; margin: 3px 0 5px 0; }
    .footer-box { border: 1.5px solid #000; padding: 6px 8px; }
    .footer-box td { font-size: 11px; line-height: 1.5; padding: 2px 4px; }
    .footer-note { font-size: 10.5px; line-height: 1.45; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <table class="header-table">
    <tr>
      <td width="14%" class="text-left">
        ${logo1 ? `<img src="${logo1}" alt="Hospital Logo">` : ''}
      </td>
      <td width="72%" class="header-center">
        <div class="charges-line">(जनरल चार्जेज :- ${escapeHtml(pricing.opdGeneralPaidAmount)} / इमरजेंसी चार्जेज :- ${escapeHtml(pricing.opdEmergencyPaidAmount)}) (IPD Amount :- ${escapeHtml(pricing.ipdPaidAmount)})</div>
        <div class="header-title">${escapeHtml(b.committeeHindi)}</div>
        <div class="header-sub">${escapeHtml(b.nameHindi)}</div>
        <div class="header-sub">${escapeHtml(b.addressHindi)}</div>
      </td>
      <td width="14%" class="text-right">
        ${logo2 ? `<img src="${logo2}" alt="Emblem Logo">` : ''}
      </td>
    </tr>
  </table>

  <div class="black-title">Inpatient Registration</div>

  <div class="patient-box">
    <table>
      <tr>
        <td width="52%">
          <div><span class="label">Patient Name</span> : ${escapeHtml(patient.patientName || 'N/A')}</div>
          <div><span class="label">Age</span> : ${escapeHtml(patient.age ?? 'N/A')} ${escapeHtml(patient.ageUnit || '')}</div>
          <div><span class="label">Address</span> : ${escapeHtml(patient.address || 'N/A')}</div>
          <div><span class="label">Disease</span> : ${escapeHtml(patient.disease || 'N/A')}</div>
          <div><span class="label">MLC / PMLC</span> : ${escapeHtml(patient.mlcPmlc || 'NONE')}</div>
          <div><span class="label">Ref Dr</span> : ${escapeHtml(ipd.referedDr || 'N/A')}</div>
        </td>
        <td width="48%">
          <div><span class="label">IPD No</span> : ${escapeHtml(ipd.ipdNo)} &nbsp;|&nbsp; <span class="label">OPD No</span> : ${escapeHtml(ipd.opdNumber)}</div>
          <div><span class="label">Father/Husband Name</span> : ${escapeHtml(patient.fatherHusbandDisplay || 'N/A')}</div>
          <div><span class="label">Gender</span> : ${escapeHtml(patient.gender || 'N/A')}</div>
          <div><span class="label">Contact No</span> : ${escapeHtml(patient.mobileNo || 'N/A')}</div>
          <div><span class="label">Registration Date</span> : ${escapeHtml(ipd.ipdDate || 'N/A')} ${escapeHtml(formattedTime)}</div>
          <div><span class="label">Ward</span> : ${escapeHtml(ipd.wardType || 'N/A')}${ipd.wardNo !== null ? ` (#${escapeHtml(ipd.wardNo)})` : ''}</div>
          <div><span class="label">Fee / Free</span> : ₹${escapeHtml(ipd.ipdAmount)} (${escapeHtml(ipd.ipdAmountType || 'PAID')})${
            isFree && (freeLabel || patient.freeDocumentNo)
              ? ` &nbsp;<span style="font-size:10px;border:1px solid #555;padding:0 4px;background:#f3f4f6;font-weight:bold;">${escapeHtml(freeLabel || 'FREE')}${
                  patient.freeDocumentNo ? ` : ${escapeHtml(patient.freeDocumentNo)}` : ''
                }</span>`
              : ''
          }</div>
        </td>
      </tr>
    </table>
  </div>

  <div class="diag-section">
    <div class="diag-row"><span>Diagnosis</span><span class="diag-line"></span></div>
    <div class="diag-row"><span>Complaint of</span><span class="diag-line"></span></div>
    <div class="diag-row"><span>History of</span><span class="diag-line"></span></div>
  </div>

  <table class="writing-table">
    <tr>
      <td class="writing-left">
        ${rxImg ? `<img src="${rxImg}" class="rx-symbol" alt="Rx">` : '<div style="font-size:22px;font-weight:bold;">Rx</div>'}
      </td>
      <td class="writing-right">
        <div class="treatment-title">Treatment Given</div>
        <div class="consent-text">
          मैं स्वयं/अपने मरीज को अस्पताल में भर्ती कराने<br>तथा उपचार प्राप्त करने के लिए सहमत हूँ।
          <br><br>
          <strong>रोगी / परिजन का नाम एवं हस्ताक्षर</strong>
        </div>
      </td>
    </tr>
  </table>

  <div class="dash-line"></div>

  <div class="footer-head">${escapeHtml(b.ipdFooterHindi)}</div>
  <div class="ward-title">वार्ड प्रवेश द्वार पास</div>

  <div class="footer-box">
    <table>
      <tr>
        <td width="44%">
          <div><span class="label">IPD / OPD</span> : ${escapeHtml(ipd.ipdNo)} / ${escapeHtml(ipd.opdNumber)}</div>
          <div><span class="label">Registration Date</span> : ${escapeHtml(ipd.ipdDate || 'N/A')} ${escapeHtml(formattedTime)}</div>
          <div><span class="label">Patient Name</span> : ${escapeHtml(patient.patientName || 'N/A')}</div>
          <div><span class="label">Father/Husband Name</span> : ${escapeHtml(patient.fatherHusbandDisplay || 'N/A')}</div>
        </td>
        <td width="56%" class="footer-note">
          वार्ड में मरीज के साथ केवल एक परिचारक ही उपस्थित रह सकेगा। मरीज से मिलने का समय प्रातः 7:00 बजे से 8:00 बजे तक तथा शाम 6:00 बजे से 8:00 बजे तक रहेगा। बिना कार्ड के प्रवेश करने पर कानूनी कार्रवाई की जाएगी।
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}
