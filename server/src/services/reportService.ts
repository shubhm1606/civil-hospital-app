import { QueryTypes } from 'sequelize';
import type { ReportDayRowDTO, ReportSummaryResponse } from '@hospital/shared';
import { getSequelize } from '../db/connection.js';

interface OpdAggRow {
  date: string;
  opd_paid_count: number | string;
  opd_free_count: number | string;
  opd_total_amount: number | string;
  em_opd_paid_count: number | string;
  em_opd_free_count: number | string;
  em_opd_total_amount: number | string;
}

interface IpdAggRow {
  date: string;
  ipd_paid_count: number | string;
  ipd_free_count: number | string;
  ipd_total_amount: number | string;
}

export async function getReportSummary(
  startDate: string,
  endDate: string
): Promise<ReportSummaryResponse> {
  const sequelize = getSequelize();

  const opdRows = await sequelize.query<OpdAggRow>(
    `
    SELECT
      pdate AS date,
      SUM(CASE WHEN UPPER(COALESCE(charges, '')) = 'PAID' AND LOWER(COALESCE(tags, 'general')) <> 'emergency' THEN 1 ELSE 0 END) AS opd_paid_count,
      SUM(CASE WHEN UPPER(COALESCE(charges, '')) = 'FREE' AND LOWER(COALESCE(tags, 'general')) <> 'emergency' THEN 1 ELSE 0 END) AS opd_free_count,
      SUM(CASE WHEN UPPER(COALESCE(charges, '')) = 'PAID' AND LOWER(COALESCE(tags, 'general')) <> 'emergency' THEN CAST(COALESCE(chargesamount, 0) AS DECIMAL(12,2)) ELSE 0 END) AS opd_total_amount,
      SUM(CASE WHEN UPPER(COALESCE(charges, '')) = 'PAID' AND LOWER(COALESCE(tags, 'general')) = 'emergency' THEN 1 ELSE 0 END) AS em_opd_paid_count,
      SUM(CASE WHEN UPPER(COALESCE(charges, '')) = 'FREE' AND LOWER(COALESCE(tags, 'general')) = 'emergency' THEN 1 ELSE 0 END) AS em_opd_free_count,
      SUM(CASE WHEN UPPER(COALESCE(charges, '')) = 'PAID' AND LOWER(COALESCE(tags, 'general')) = 'emergency' THEN CAST(COALESCE(chargesamount, 0) AS DECIMAL(12,2)) ELSE 0 END) AS em_opd_total_amount
    FROM pasient_details
    WHERE pdate BETWEEN :startDate AND :endDate
    GROUP BY pdate
    ORDER BY pdate ASC
    `,
    {
      replacements: { startDate, endDate },
      type: QueryTypes.SELECT,
    }
  );

  const ipdRows = await sequelize.query<IpdAggRow>(
    `
    SELECT
      ipd_date AS date,
      SUM(CASE WHEN UPPER(COALESCE(ipdamount_type, '')) = 'PAID' THEN 1 ELSE 0 END) AS ipd_paid_count,
      SUM(CASE WHEN UPPER(COALESCE(ipdamount_type, '')) = 'FREE' THEN 1 ELSE 0 END) AS ipd_free_count,
      SUM(CASE WHEN UPPER(COALESCE(ipdamount_type, '')) = 'PAID' THEN COALESCE(ipdamount, 0) ELSE 0 END) AS ipd_total_amount
    FROM ipd_details
    WHERE ipd_date BETWEEN :startDate AND :endDate
    GROUP BY ipd_date
    ORDER BY ipd_date ASC
    `,
    {
      replacements: { startDate, endDate },
      type: QueryTypes.SELECT,
    }
  );

  const byDate = new Map<string, ReportDayRowDTO>();

  const getOrCreate = (dateKey: string): ReportDayRowDTO => {
    const normalized = String(dateKey).slice(0, 10);
    let existing = byDate.get(normalized);
    if (!existing) {
      existing = {
        date: normalized,
        opdFreeCount: 0,
        opdPaidCount: 0,
        opdTotalAmount: 0,
        emOpdFreeCount: 0,
        emOpdPaidCount: 0,
        emOpdTotalAmount: 0,
        ipdFreeCount: 0,
        ipdPaidCount: 0,
        ipdTotalAmount: 0,
      };
      byDate.set(normalized, existing);
    }
    return existing;
  };

  for (const r of opdRows) {
    if (!r.date) continue;
    const entry = getOrCreate(r.date);
    entry.opdPaidCount = Number(r.opd_paid_count ?? 0);
    entry.opdFreeCount = Number(r.opd_free_count ?? 0);
    entry.opdTotalAmount = Number(r.opd_total_amount ?? 0);
    entry.emOpdPaidCount = Number(r.em_opd_paid_count ?? 0);
    entry.emOpdFreeCount = Number(r.em_opd_free_count ?? 0);
    entry.emOpdTotalAmount = Number(r.em_opd_total_amount ?? 0);
  }

  for (const r of ipdRows) {
    if (!r.date) continue;
    const entry = getOrCreate(r.date);
    entry.ipdPaidCount = Number(r.ipd_paid_count ?? 0);
    entry.ipdFreeCount = Number(r.ipd_free_count ?? 0);
    entry.ipdTotalAmount = Number(r.ipd_total_amount ?? 0);
  }

  const rows = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  const totals = rows.reduce(
    (acc, row) => {
      acc.opdFreeCount += row.opdFreeCount;
      acc.opdPaidCount += row.opdPaidCount;
      acc.opdTotalAmount += row.opdTotalAmount;
      acc.emOpdFreeCount += row.emOpdFreeCount;
      acc.emOpdPaidCount += row.emOpdPaidCount;
      acc.emOpdTotalAmount += row.emOpdTotalAmount;
      acc.ipdFreeCount += row.ipdFreeCount;
      acc.ipdPaidCount += row.ipdPaidCount;
      acc.ipdTotalAmount += row.ipdTotalAmount;
      acc.grandTotalPatients +=
        row.opdFreeCount +
        row.opdPaidCount +
        row.emOpdFreeCount +
        row.emOpdPaidCount +
        row.ipdFreeCount +
        row.ipdPaidCount;
      acc.grandTotalAmount += row.opdTotalAmount + row.emOpdTotalAmount + row.ipdTotalAmount;
      return acc;
    },
    {
      opdFreeCount: 0,
      opdPaidCount: 0,
      opdTotalAmount: 0,
      emOpdFreeCount: 0,
      emOpdPaidCount: 0,
      emOpdTotalAmount: 0,
      ipdFreeCount: 0,
      ipdPaidCount: 0,
      ipdTotalAmount: 0,
      grandTotalPatients: 0,
      grandTotalAmount: 0,
    }
  );

  return {
    status: true,
    startDate,
    endDate,
    rows,
    totals,
  };
}
