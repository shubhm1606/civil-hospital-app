import { QueryTypes } from 'sequelize';
import type { Response } from 'express';
import {
  DEFAULT_IPD_EXPORT_COLUMNS,
  DEFAULT_OPD_EXPORT_COLUMNS,
  formatRelationDisplay,
  formatTimeTo12h,
  getFreeOptionLabel,
  IPD_EXPORT_COLUMNS,
  normalizeWardType,
  OPD_EXPORT_COLUMNS,
  type IpdExportColumnKey,
  type OpdExportColumnKey,
} from '@hospital/shared';
import { getSequelize } from '../db/connection.js';
import { PatientDetail } from '../db/models.js';

const COLUMN_LABEL_MAP = new Map<OpdExportColumnKey, string>(
  OPD_EXPORT_COLUMNS.map((c) => [c.key, c.label])
);

const VALID_KEYS = new Set<string>(OPD_EXPORT_COLUMNS.map((c) => c.key));

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function resolveExportColumns(rawColumns?: string): OpdExportColumnKey[] {
  if (!rawColumns || rawColumns.trim() === '') {
    return [...DEFAULT_OPD_EXPORT_COLUMNS];
  }
  const seen = new Set<OpdExportColumnKey>();
  const resolved: OpdExportColumnKey[] = [];
  for (const part of rawColumns.split(',')) {
    const key = part.trim();
    if (VALID_KEYS.has(key) && !seen.has(key as OpdExportColumnKey)) {
      seen.add(key as OpdExportColumnKey);
      resolved.push(key as OpdExportColumnKey);
    }
  }
  return resolved;
}

function getColumnValue(row: PatientDetail, key: OpdExportColumnKey): string {
  switch (key) {
    case 'opdId':
      return row.opdId !== null && row.opdId !== undefined ? String(row.opdId) : '—';
    case 'sr':
      return row.sr !== null && row.sr !== undefined ? String(row.sr) : '—';
    case 'patientName':
      return row.pesientname ?? '—';
    case 'fatherHusband':
      return formatRelationDisplay(row.relation, row.relation_name, row.fatherhusband) || '—';
    case 'gender':
      return row.gender ?? '—';
    case 'age':
      return row.age !== null && row.age !== undefined
        ? `${row.age} ${row.ymd ?? ''}`.trim()
        : '—';
    case 'mobileNo':
      return row.mobileno ?? '—';
    case 'address':
      return row.address ?? '—';
    case 'disease':
      return row.desease ?? '—';
    case 'mlcPmlc':
      return row.mlc_pmlc ?? 'NONE';
    case 'charges':
      return row.charges ? String(row.charges).toUpperCase() : '—';
    case 'chargesAmount':
      return row.chargesamount ?? '0';
    case 'freeOption':
      return getFreeOptionLabel(row.free_option) || '—';
    case 'freeDocumentNo':
      return row.free_document_no ?? '—';
    case 'tags':
      return row.tags ? String(row.tags).toUpperCase() : 'GENERAL';
    case 'pdate':
      return row.pdate ? String(row.pdate) : '—';
    case 'ptime':
      return row.ptime ? formatTimeTo12h(String(row.ptime), true) : '—';
    case 'createdByName':
      return row.created_by_name ?? '—';
  }
}

/**
 * Streams a UTF-8 BOM CSV file containing only the selected (whitelisted) columns.
 * Reads in chunks so large dates never exhaust memory.
 */
export async function streamOpdCsvByDate(
  res: Response,
  date: string,
  selectedColumns: OpdExportColumnKey[] = DEFAULT_OPD_EXPORT_COLUMNS
): Promise<number> {
  const total = await PatientDetail.count({ where: { pdate: date } });
  if (total === 0) {
    return 0;
  }

  const filename = `Patients-${date}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');

  // UTF-8 BOM for Excel Hindi/Devanagari compatibility
  res.write('\uFEFF');
  res.write(
    selectedColumns.map((k) => escapeCsvCell(COLUMN_LABEL_MAP.get(k) ?? k)).join(',') + '\r\n'
  );

  const batchSize = 500;
  let offset = 0;
  while (offset < total) {
    const rows = await PatientDetail.findAll({
      where: { pdate: date },
      order: [['opdId', 'ASC']],
      limit: batchSize,
      offset,
    });
    if (rows.length === 0) break;

    let chunk = '';
    for (const row of rows) {
      chunk +=
        selectedColumns.map((k) => escapeCsvCell(getColumnValue(row, k))).join(',') + '\r\n';
    }
    res.write(chunk);
    offset += rows.length;
  }

  res.end();
  return total;
}

const IPD_COLUMN_LABEL_MAP = new Map<IpdExportColumnKey, string>(
  IPD_EXPORT_COLUMNS.map((c) => [c.key, c.label])
);

const VALID_IPD_KEYS = new Set<string>(IPD_EXPORT_COLUMNS.map((c) => c.key));

export function resolveIpdExportColumns(rawColumns?: string): IpdExportColumnKey[] {
  if (!rawColumns || rawColumns.trim() === '') {
    return [...DEFAULT_IPD_EXPORT_COLUMNS];
  }
  const seen = new Set<IpdExportColumnKey>();
  const resolved: IpdExportColumnKey[] = [];
  for (const part of rawColumns.split(',')) {
    const key = part.trim();
    if (VALID_IPD_KEYS.has(key) && !seen.has(key as IpdExportColumnKey)) {
      seen.add(key as IpdExportColumnKey);
      resolved.push(key as IpdExportColumnKey);
    }
  }
  return resolved;
}

interface IpdExportJoinRow {
  ipdno: number | null;
  sr_no: number | null;
  opdnumber: number | null;
  refered_dr: string | null;
  wordno: number | null;
  wordtype: string | null;
  ipdamount: number | null;
  ipdamount_type: string | null;
  ipd_date: string | null;
  ipd: string | null;
  pesientname: string | null;
  relation: string | null;
  relation_name: string | null;
  fatherhusband: string | null;
  gender: string | null;
  age: number | null;
  ymd: string | null;
  mobileno: string | null;
  address: string | null;
  desease: string | null;
  mlc_pmlc: string | null;
  free_option: string | null;
  free_document_no: string | null;
}

function getIpdColumnValue(row: IpdExportJoinRow, key: IpdExportColumnKey): string {
  switch (key) {
    case 'ipdNo':
      return row.ipdno !== null && row.ipdno !== undefined ? String(row.ipdno) : '—';
    case 'srNo':
      return row.sr_no !== null && row.sr_no !== undefined ? String(row.sr_no) : '—';
    case 'opdNumber':
      return row.opdnumber !== null && row.opdnumber !== undefined ? String(row.opdnumber) : '—';
    case 'patientName':
      return row.pesientname ?? '—';
    case 'fatherHusband':
      return formatRelationDisplay(row.relation, row.relation_name, row.fatherhusband) || '—';
    case 'gender':
      return row.gender ?? '—';
    case 'age':
      return row.age !== null && row.age !== undefined
        ? `${row.age} ${row.ymd ?? ''}`.trim()
        : '—';
    case 'mobileNo':
      return row.mobileno ?? '—';
    case 'address':
      return row.address ?? '—';
    case 'disease':
      return row.desease ?? '—';
    case 'mlcPmlc':
      return row.mlc_pmlc ?? 'NONE';
    case 'referedDr':
      return row.refered_dr ?? '—';
    case 'wardType':
      return normalizeWardType(row.wordtype) || '—';
    case 'wardNo':
      return row.wordno !== null && row.wordno !== undefined ? String(row.wordno) : '—';
    case 'ipdAmountType':
      return row.ipdamount_type ? String(row.ipdamount_type).toUpperCase() : '—';
    case 'ipdAmount':
      return row.ipdamount !== null && row.ipdamount !== undefined ? String(row.ipdamount) : '0';
    case 'freeOption':
      return getFreeOptionLabel(row.free_option) || '—';
    case 'freeDocumentNo':
      return row.free_document_no ?? '—';
    case 'ipdDate':
      return row.ipd_date ? String(row.ipd_date).slice(0, 10) : '—';
    case 'ipdTime':
      return row.ipd ? formatTimeTo12h(String(row.ipd), true) : '—';
  }
}

/**
 * Streams a UTF-8 BOM CSV file of IPD admissions joined with patient details,
 * including only the selected (whitelisted) columns.
 */
export async function streamIpdCsvByDate(
  res: Response,
  date: string,
  selectedColumns: IpdExportColumnKey[] = DEFAULT_IPD_EXPORT_COLUMNS
): Promise<number> {
  const sequelize = getSequelize();
  const countRows = await sequelize.query<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM ipd_details WHERE ipd_date = :date`,
    { replacements: { date }, type: QueryTypes.SELECT }
  );
  const total = Number(countRows[0]?.cnt ?? 0);
  if (total === 0) {
    return 0;
  }

  const filename = `IPD-Patients-${date}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');

  res.write('\uFEFF');
  res.write(
    selectedColumns.map((k) => escapeCsvCell(IPD_COLUMN_LABEL_MAP.get(k) ?? k)).join(',') + '\r\n'
  );

  const batchSize = 500;
  let offset = 0;
  while (offset < total) {
    const rows = await sequelize.query<IpdExportJoinRow>(
      `
      SELECT
        i.ipdno, i.sr_no, i.opdnumber, i.refered_dr, i.wordno, i.wordtype,
        i.ipdamount, i.ipdamount_type, i.ipd_date, i.ipd,
        p.pesientname, p.relation, p.relation_name, p.fatherhusband,
        p.gender, p.age, p.ymd, p.mobileno, p.address, p.desease, p.mlc_pmlc,
        p.free_option, p.free_document_no
      FROM ipd_details i
      LEFT JOIN pasient_details p ON p.opdId = i.opdnumber
      WHERE i.ipd_date = :date
      ORDER BY i.ipdno ASC
      LIMIT :limit OFFSET :offset
      `,
      {
        replacements: { date, limit: batchSize, offset },
        type: QueryTypes.SELECT,
      }
    );
    if (rows.length === 0) break;

    let chunk = '';
    for (const row of rows) {
      chunk +=
        selectedColumns.map((k) => escapeCsvCell(getIpdColumnValue(row, k))).join(',') + '\r\n';
    }
    res.write(chunk);
    offset += rows.length;
  }

  res.end();
  return total;
}
