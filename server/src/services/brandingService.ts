import {
  HOSPITAL_INFO,
  type HospitalBrandingDTO,
  type HospitalBrandingInput,
} from '@hospital/shared';
import { HospitalBranding } from '../db/models.js';
import { getPdfAssets } from '../templates/assets.js';

export interface ResolvedHospitalBranding {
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
  leftLogo: string;
  rightLogo: string;
  hasCustomLeftLogo: boolean;
  hasCustomRightLogo: boolean;
}

const BRANDING_ROW_ID = 1;
let cachedBranding: ResolvedHospitalBranding | null = null;

export function invalidateBrandingCache(): void {
  cachedBranding = null;
}

export async function getHospitalBranding(): Promise<ResolvedHospitalBranding> {
  if (cachedBranding) return cachedBranding;

  const assets = getPdfAssets();
  const row = await HospitalBranding.findByPk(BRANDING_ROW_ID);

  const customLeft = row?.left_logo?.trim() || '';
  const customRight = row?.right_logo?.trim() || '';

  cachedBranding = {
    brandTitle: row?.brand_title?.trim() || HOSPITAL_INFO.brandTitle,
    committeeHindi: row?.committee_hindi?.trim() || HOSPITAL_INFO.committeeHindi,
    nameHindi: row?.name_hindi?.trim() || HOSPITAL_INFO.nameHindi,
    addressHindi: row?.address_hindi?.trim() || HOSPITAL_INFO.addressHindi,
    englishName: row?.english_name?.trim() || HOSPITAL_INFO.englishName,
    englishDistrict: row?.english_district?.trim() || HOSPITAL_INFO.englishDistrict,
    registrationSuffix: row?.registration_suffix?.trim() || HOSPITAL_INFO.registrationSuffix,
    validityNote: row?.validity_note?.trim() || HOSPITAL_INFO.validityNote,
    opdTimings: row?.opd_timings?.trim() || HOSPITAL_INFO.opdTimings,
    ipdFooterHindi: row?.ipd_footer_hindi?.trim() || HOSPITAL_INFO.ipdFooterHindi,
    emergencyCallNo: row?.emergency_call_no?.trim() || HOSPITAL_INFO.emergencyCallNo,
    leftLogo: customLeft || assets.logo1,
    rightLogo: customRight || assets.logo2,
    hasCustomLeftLogo: Boolean(customLeft),
    hasCustomRightLogo: Boolean(customRight),
  };

  return cachedBranding;
}

export async function getHospitalBrandingDTO(): Promise<HospitalBrandingDTO> {
  const b = await getHospitalBranding();
  return {
    brandTitle: b.brandTitle,
    committeeHindi: b.committeeHindi,
    nameHindi: b.nameHindi,
    addressHindi: b.addressHindi,
    englishName: b.englishName,
    englishDistrict: b.englishDistrict,
    registrationSuffix: b.registrationSuffix,
    validityNote: b.validityNote,
    opdTimings: b.opdTimings,
    ipdFooterHindi: b.ipdFooterHindi,
    emergencyCallNo: b.emergencyCallNo,
    leftLogo: b.leftLogo || null,
    rightLogo: b.rightLogo || null,
    hasCustomLeftLogo: b.hasCustomLeftLogo,
    hasCustomRightLogo: b.hasCustomRightLogo,
  };
}

export async function saveHospitalBranding(
  input: HospitalBrandingInput
): Promise<HospitalBrandingDTO> {
  const existing = await HospitalBranding.findByPk(BRANDING_ROW_ID);

  let leftLogo = existing?.left_logo ?? null;
  if (input.resetLeftLogo) {
    leftLogo = null;
  } else if (input.leftLogo && input.leftLogo.trim().length > 0) {
    leftLogo = input.leftLogo.trim();
  }

  let rightLogo = existing?.right_logo ?? null;
  if (input.resetRightLogo) {
    rightLogo = null;
  } else if (input.rightLogo && input.rightLogo.trim().length > 0) {
    rightLogo = input.rightLogo.trim();
  }

  await HospitalBranding.upsert({
    id: BRANDING_ROW_ID,
    brand_title: input.brandTitle,
    committee_hindi: input.committeeHindi,
    name_hindi: input.nameHindi,
    address_hindi: input.addressHindi,
    english_name: input.englishName,
    english_district: input.englishDistrict,
    registration_suffix: input.registrationSuffix,
    validity_note: input.validityNote,
    opd_timings: input.opdTimings,
    ipd_footer_hindi: input.ipdFooterHindi,
    emergency_call_no: input.emergencyCallNo,
    left_logo: leftLogo,
    right_logo: rightLogo,
  });

  invalidateBrandingCache();
  return getHospitalBrandingDTO();
}

export async function resetHospitalBranding(): Promise<HospitalBrandingDTO> {
  await HospitalBranding.destroy({ where: { id: BRANDING_ROW_ID } });
  invalidateBrandingCache();
  return getHospitalBrandingDTO();
}
