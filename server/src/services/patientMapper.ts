import {
  formatRelationDisplay,
  formatTimeTo12h,
  parseRelationPrefix,
  type OpdRecordDTO,
} from '@hospital/shared';
import type { PatientDetail } from '../db/models.js';

export function toOpdRecordDTO(row: PatientDetail): OpdRecordDTO {
  const parsed = parseRelationPrefix(row.fatherhusband);
  const relation = (row.relation ?? '').trim() || (parsed.parsed ? parsed.relation : '');
  const relationName =
    (row.relation_name ?? '').trim() || (parsed.parsed ? parsed.relationName : parsed.raw);
  const fatherHusbandDisplay = formatRelationDisplay(relation, relationName, row.fatherhusband);

  const ptime = row.ptime ? String(row.ptime) : null;
  const parsedAmount = Number(row.chargesamount ?? 0);

  return {
    sno: Number(row.sno),
    sr: Number(row.sr),
    opdId: Number(row.opdId ?? 0),
    pdate: row.pdate ? String(row.pdate) : '',
    ptime,
    ptime12: ptime ? formatTimeTo12h(ptime, true) : '',
    patientName: row.pesientname ?? '',
    gender: row.gender ?? '',
    age: row.age !== null && row.age !== undefined ? Number(row.age) : null,
    ageUnit: row.ymd ?? 'Year',
    relation,
    relationName,
    fatherHusbandDisplay,
    mobileNo: row.mobileno ?? '',
    address: row.address ?? '',
    area: row.area ?? '',
    caste: row.caste ?? '',
    disease: row.desease ?? '',
    mlcPmlc: row.mlc_pmlc ?? 'NONE',
    charges: (row.charges ?? '').toUpperCase(),
    chargesAmount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
    freeOption: row.free_option ?? null,
    freeDocumentNo: row.free_document_no ?? null,
    tags: row.tags ?? 'general',
    createdByUserId:
      row.created_by_user_id !== null && row.created_by_user_id !== undefined
        ? Number(row.created_by_user_id)
        : null,
    createdByName: row.created_by_name ?? null,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}
