import type { AppPermission, ChargeType, EmergencyTag, UserRole } from './constants.js';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  permissions: AppPermission[];
}

export interface PricingPolicy {
  opdGeneralPaidAmount: number;
  opdEmergencyPaidAmount: number;
  ipdPaidAmount: number;
}

export type MailProvider = 'smtp' | 'gmail_script';

export interface SmtpSettingsDTO {
  provider: MailProvider;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  hasPassword: boolean;
  gmailScriptUrl: string;
  hasGmailScriptSecret: boolean;
  from: string;
  appLoginUrl: string;
  configured: boolean;
  source: 'database' | 'env' | 'none';
}

export interface HospitalBrandingDTO {
  brandTitle: string;
  committeeHindi: string;
  nameHindi: string;
  addressHindi: string;
  englishName: string;
  englishDistrict: string;
  registrationSuffix: string;
  validityNote: string;
  opdTimings: string;
  ipdFooterHindi: string;
  emergencyCallNo: string;
  leftLogo: string | null;
  rightLogo: string | null;
  hasCustomLeftLogo: boolean;
  hasCustomRightLogo: boolean;
}

export interface AuditLogDTO {
  id: number;
  userId: number | null;
  userName: string;
  userRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditLogListResponse {
  status: true;
  total: number;
  page: number;
  pageSize: number;
  data: AuditLogDTO[];
}

export interface EmergencyStatus {
  emergency: 'yes' | 'no';
  updatedAt?: string | null;
}

export interface OpdPreview {
  serialnumber: number;
  opdnumber: number;
  date: string;
  time: string;
  time24: string;
  emergency: 'yes' | 'no';
  pricing: PricingPolicy;
}

export interface OpdRecordDTO {
  sno: number;
  sr: number;
  opdId: number;
  pdate: string;
  ptime: string | null;
  ptime12: string;
  patientName: string;
  gender: string;
  age: number | null;
  ageUnit: string;
  relation: string;
  relationName: string;
  fatherHusbandDisplay: string;
  mobileNo: string;
  address: string;
  area: string;
  caste: string;
  disease: string;
  mlcPmlc: string;
  charges: ChargeType | string;
  chargesAmount: number;
  freeOption: string | null;
  freeDocumentNo: string | null;
  tags: EmergencyTag | string;
  createdByUserId?: number | null;
  createdByName?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface OpdListItemDTO {
  rowNumber: number;
  sno: number;
  sr: number;
  opdId: number;
  patientName: string;
  fatherHusband: string;
  mobileNo: string;
  disease: string;
  pdate: string;
  charges: string;
  tags: string;
  createdByName: string;
}

export interface OpdListResponse {
  status: true;
  draw: number;
  recordsTotal: number;
  recordsFiltered: number;
  data: OpdListItemDTO[];
}

export interface IpdPreview {
  serialnumber: number;
  ipdnumber: number;
  date: string;
  time: string;
  time24: string;
  ipdPaidAmount: number;
}

export interface IpdLookupDTO {
  opdId: number;
  sr: number;
  patientName: string;
  gender: string;
  age: number | null;
  ageUnit: string;
  fatherHusband: string;
  pdate: string;
  address: string;
  mlcPmlc: string;
  charges: string;
  freeOption: string | null;
  freeDocumentNo: string | null;
  opdAmount: number;
  suggestedIpdAmount: number;
  existingIpdNo: number | null;
}

export interface IpdRecordDTO {
  sno: number;
  srNo: number;
  ipdNo: number;
  opdNumber: number;
  referedDr: string;
  wardNo: number | null;
  wardType: string;
  ipdAmount: number;
  ipdAmountType: string;
  ipdDate: string;
  ipdTime: string | null;
  ipdTime12: string;
  patient?: OpdRecordDTO;
}

export interface IpdListItemDTO {
  rowNumber: number;
  sno: number;
  srNo: number;
  ipdNo: number;
  opdNumber: number;
  patientName: string;
  fatherHusband: string;
  mobileNo: string;
  referedDr: string;
  wardType: string;
  wardNo: number | null;
  ipdAmountType: string;
  ipdAmount: number;
  freeOption: string | null;
  freeDocumentNo: string | null;
  ipdDate: string;
}

export interface IpdListResponse {
  status: true;
  draw: number;
  recordsTotal: number;
  recordsFiltered: number;
  data: IpdListItemDTO[];
}

export interface DoctorDTO {
  id: number;
  nameEn: string;
  nameHi: string;
  mobile: string;
  isActive: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface StaffDTO {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  permissions: AppPermission[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface DashboardStatsDTO {
  date: string;
  opdFreeCount: number;
  opdPaidCount: number;
  ipdFreeCount: number;
  ipdPaidCount: number;
  generalMedicineCount: number;
  ancCheckupCount: number;
  rtaAccidentCount: number;
  poisoningCount: number;
  orthopedicsCount: number;
  antiRabiesCount: number;
  opdAmount: number;
  ipdAmount: number;
  totalAmount: number;
  emergency: 'yes' | 'no';
}

export interface ReportDayRowDTO {
  date: string;
  opdFreeCount: number;
  opdPaidCount: number;
  opdTotalAmount: number;
  emOpdFreeCount: number;
  emOpdPaidCount: number;
  emOpdTotalAmount: number;
  ipdFreeCount: number;
  ipdPaidCount: number;
  ipdTotalAmount: number;
}

export interface ReportSummaryResponse {
  status: true;
  startDate: string;
  endDate: string;
  rows: ReportDayRowDTO[];
  totals: {
    opdFreeCount: number;
    opdPaidCount: number;
    opdTotalAmount: number;
    emOpdFreeCount: number;
    emOpdPaidCount: number;
    emOpdTotalAmount: number;
    ipdFreeCount: number;
    ipdPaidCount: number;
    ipdTotalAmount: number;
    grandTotalPatients: number;
    grandTotalAmount: number;
  };
}

export interface ApiErrorResponse {
  status: false;
  message: string;
  errors?: Record<string, string>;
}
