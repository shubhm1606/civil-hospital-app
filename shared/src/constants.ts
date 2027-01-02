export const APP_TIMEZONE = 'Asia/Kolkata';

export const USER_ROLES = ['admin', 'user'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const APP_PERMISSIONS = [
  { key: 'dashboard', label: 'Dashboard', description: 'View daily hospital counts & totals' },
  { key: 'opd_new', label: 'OPD Entry', description: 'Create new OPD entries & print slips' },
  { key: 'ipd', label: 'IPD Entry', description: 'Create IPD admissions & print slips' },
  { key: 'report', label: 'Report', description: 'View summary reports & export Excel/PDF' },
  { key: 'opd_search', label: 'OPD Search', description: 'Search & update existing OPD records' },
  { key: 'opd_list', label: 'OPD List', description: 'Browse OPD list, filter & export CSV' },
  { key: 'opd_list_print', label: 'OPD List Print', description: 'Print OPD slips & table from OPD list' },
  { key: 'opd_reentry', label: 'OPD Re-Entry', description: 'Edit existing records via Re-Entry' },
  { key: 'ipd_list', label: 'IPD List', description: 'Browse IPD list, filter & export CSV' },
  { key: 'ipd_list_print', label: 'IPD List Print', description: 'Print IPD slips & table from IPD list' },
] as const;

export type AppPermission = (typeof APP_PERMISSIONS)[number]['key'];

export const ALL_PERMISSION_KEYS: AppPermission[] = APP_PERMISSIONS.map((p) => p.key);

export const DEFAULT_STAFF_PERMISSIONS: AppPermission[] = [...ALL_PERMISSION_KEYS];

export function parsePermissionsJson(
  raw: string | null | undefined,
  role: UserRole
): AppPermission[] {
  if (role === 'admin') return [...ALL_PERMISSION_KEYS];
  if (!raw) return [...DEFAULT_STAFF_PERMISSIONS];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_STAFF_PERMISSIONS];
    const validSet = new Set<string>(ALL_PERMISSION_KEYS);
    return parsed.filter((p): p is AppPermission => typeof p === 'string' && validSet.has(p));
  } catch {
    return [...DEFAULT_STAFF_PERMISSIONS];
  }
}

export const OPD_EXPORT_COLUMNS = [
  { key: 'opdId', label: 'OPDID' },
  { key: 'sr', label: 'Sr.#' },
  { key: 'patientName', label: 'Name' },
  { key: 'fatherHusband', label: 'Father/Husband' },
  { key: 'gender', label: 'Gender' },
  { key: 'age', label: 'Age' },
  { key: 'mobileNo', label: 'Mobile' },
  { key: 'address', label: 'Address' },
  { key: 'disease', label: 'Medical' },
  { key: 'mlcPmlc', label: 'MLC/PMLC' },
  { key: 'charges', label: 'Charges' },
  { key: 'chargesAmount', label: 'Amount' },
  { key: 'freeOption', label: 'Free Category' },
  { key: 'freeDocumentNo', label: 'Free Doc No.' },
  { key: 'tags', label: 'Mode/Tag' },
  { key: 'pdate', label: 'Date' },
  { key: 'ptime', label: 'Time' },
  { key: 'createdByName', label: 'Staff' },
] as const;

export type OpdExportColumnKey = (typeof OPD_EXPORT_COLUMNS)[number]['key'];

export const OPD_EXPORT_COLUMN_KEYS: OpdExportColumnKey[] = OPD_EXPORT_COLUMNS.map((c) => c.key);

export const DEFAULT_OPD_EXPORT_COLUMNS: OpdExportColumnKey[] = [
  'opdId',
  'patientName',
  'fatherHusband',
  'mobileNo',
  'disease',
  'pdate',
  'createdByName',
];

export const IPD_EXPORT_COLUMNS = [
  { key: 'ipdNo', label: 'IPD No' },
  { key: 'srNo', label: 'Sr.#' },
  { key: 'opdNumber', label: 'OPDID' },
  { key: 'patientName', label: 'Name' },
  { key: 'fatherHusband', label: 'Father/Husband' },
  { key: 'gender', label: 'Gender' },
  { key: 'age', label: 'Age' },
  { key: 'mobileNo', label: 'Mobile' },
  { key: 'address', label: 'Address' },
  { key: 'disease', label: 'Medical' },
  { key: 'mlcPmlc', label: 'MLC/PMLC' },
  { key: 'referedDr', label: 'Referred Dr' },
  { key: 'wardType', label: 'Ward Type' },
  { key: 'wardNo', label: 'Ward No' },
  { key: 'ipdAmountType', label: 'Charges' },
  { key: 'ipdAmount', label: 'Amount' },
  { key: 'freeOption', label: 'Free Category' },
  { key: 'freeDocumentNo', label: 'Free Doc No.' },
  { key: 'ipdDate', label: 'IPD Date' },
  { key: 'ipdTime', label: 'IPD Time' },
] as const;

export type IpdExportColumnKey = (typeof IPD_EXPORT_COLUMNS)[number]['key'];

export const IPD_EXPORT_COLUMN_KEYS: IpdExportColumnKey[] = IPD_EXPORT_COLUMNS.map((c) => c.key);

export const DEFAULT_IPD_EXPORT_COLUMNS: IpdExportColumnKey[] = [
  'ipdNo',
  'opdNumber',
  'patientName',
  'fatherHusband',
  'mobileNo',
  'referedDr',
  'wardType',
  'ipdAmountType',
  'ipdAmount',
  'ipdDate',
];

export const GENDERS = ['Male', 'Female', 'Other'] as const;
export type Gender = (typeof GENDERS)[number];

export const AGE_UNITS = ['Year', 'Month', 'Day'] as const;
export type AgeUnit = (typeof AGE_UNITS)[number];

export const RELATIONS = [
  { value: 'S/O', label: 'S/O (Son of)' },
  { value: 'W/O', label: 'W/O (Wife of)' },
  { value: 'D/O', label: 'D/O (Daughter of)' },
] as const;
export const RELATION_VALUES = ['S/O', 'W/O', 'D/O'] as const;
export type RelationPrefix = (typeof RELATION_VALUES)[number];

export const AREAS = [
  { value: 'RURAL', label: 'Rural' },
  { value: 'URBAN', label: 'Urban' },
] as const;

export const DISEASES = [
  { value: 'General Medicine', label: 'सामान्य चिकित्सा' },
  { value: 'ANC Checkup', label: 'एएनसी जांच' },
  { value: 'RTA & Accident', label: 'आर.टी. एवं दुर्घटना' },
  { value: 'Poisoning', label: 'जहर' },
  { value: 'Orthopedics', label: 'आर्थोपेडिक्स' },
  { value: 'Anti Rabies', label: 'एंटी रेबीज' },
  { value: 'बुखार', label: 'बुखार' },
  { value: 'पेट एवं उलटी दस्त', label: 'पेट एवं उलटी दस्त' },
  { value: 'टी वी', label: 'टी वी' },
  { value: 'सर्दी खासी', label: 'सर्दी खासी' },
] as const;

export const MLC_OPTIONS = [
  { value: 'NONE', label: 'None' },
  { value: 'MLC', label: 'MLC' },
  { value: 'PMLC', label: 'PMLC' },
] as const;

export const CHARGE_TYPES = ['PAID', 'FREE'] as const;
export type ChargeType = (typeof CHARGE_TYPES)[number];

export const EMERGENCY_TAGS = ['general', 'emergency'] as const;
export type EmergencyTag = (typeof EMERGENCY_TAGS)[number];

export const FREE_OPTIONS = [
  { value: 'ayushman_card', label: 'AYUSHMAN CARD' },
  { value: 'delivery_case', label: 'DELIVERY CASE' },
  { value: 'staff', label: 'STAFF' },
  { value: '108_ambulance', label: '108 AMBULANCE' },
  { value: 'pensionar', label: 'PENSIONAR' },
  { value: 'anc_check-up', label: 'ANC CHECK-UP' },
  { value: 'mlc', label: 'MLC' },
  { value: 'jsy_delivery_case', label: 'JSY DELIVERY CASE' },
  { value: 'ltt_case', label: 'LTT CASE' },
  { value: 'nrc_child', label: 'NRC CHILD' },
  { value: 'old_age_home', label: 'OLD AGE HOME' },
  { value: '100_dial', label: '100 DIAL' },
  { value: 'baby_checkup', label: 'BABY CHECKUP' },
  { value: 'boys_girls_hostel', label: 'BOYS & GIRLS HOSTEL' },
  { value: 't.b._medicine', label: 'T.B. MEDICINE' },
  { value: 'cardless_caseless', label: 'CARDLESS / CASELESS' },
  { value: 'janani_express', label: 'JANANI EXPRESS' },
] as const;

export const FREE_OPTION_LABELS: Record<string, string> = Object.fromEntries(
  FREE_OPTIONS.map((opt) => [opt.value, opt.label])
);

// Legacy aliases stored by older versions of the Laravel app
export const LEGACY_FREE_OPTION_LABELS: Record<string, string> = {
  ...FREE_OPTION_LABELS,
  aayushmaan: 'AYUSHMAN CARD',
};

export function getFreeOptionLabel(value: string | null | undefined): string {
  if (!value) return '';
  return LEGACY_FREE_OPTION_LABELS[value] ?? value;
}

export const WARD_TYPES = [
  { value: 'MALE WARD', label: 'MALE WARD' },
  { value: 'FEMALE WARD', label: 'FEMALE WARD' },
  { value: 'MCH WARD', label: 'MCH WARD' },
] as const;

export function normalizeWardType(value: string | null | undefined): string {
  if (!value) return '';
  const trimmed = value.trim().toUpperCase();
  if (trimmed === 'FMALE WARD') return 'FEMALE WARD';
  return trimmed;
}

export const DEFAULT_PRICING_POLICY = {
  opdGeneralPaidAmount: 10,
  opdEmergencyPaidAmount: 30,
  ipdPaidAmount: 30,
} as const;

export const COUNTER_NAMES = {
  OPD: 'opd',
  OPD_SERIAL: 'opd_serial',
  IPD: 'ipd',
  IPD_SERIAL: 'ipd_serial',
} as const;

export const HOSPITAL_INFO = {
  brandTitle: 'Civil Hospital',
  portalTitle: 'Admin Portal Login',
  committeeHindi: 'रोगी कल्याण समिति',
  nameHindi: 'डॉक्टर भीमराव आंबेडकर सिविल हॉस्पिटल',
  addressHindi: 'सिवनी मालवा, जिला -नर्मदापुरम (म.प्र.)',
  ipdFooterHindi: 'डॉ. भीमराव अंबेडकर सामुदायिक स्वास्थ्य केंद्र, सिवनी मालवा, जिला–नर्मदापुरम (म.प्र.)',
  englishName: 'Dr. Bhimrao Ambedkar Civil Hospital, Seoni Malwa',
  englishDistrict: 'District - Narmadapuram (M.P.)',
  opdTimings: 'OPD Timings : 09:00 AM to 02:00 PM | Evening : 05:00 PM to 06:00 PM',
  validityNote: 'This slip is valid for 7 days. After 7 days, second slip is mandatory.',
  emergencyCallNo: '108/100',
  registrationSuffix: '228390',
} as const;
