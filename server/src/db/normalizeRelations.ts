import { pathToFileURL } from 'node:url';
import { Op } from 'sequelize';
import { parseRelationPrefix } from '@hospital/shared';
import { getSequelize } from './connection.js';
import { initModels, PatientDetail } from './models.js';

export interface NormalizeResult {
  scanned: number;
  updated: number;
  parsedWithPrefix: number;
  preservedWithoutPrefix: number;
  dryRun: boolean;
}

/**
 * Backward-compatible one-time normalization of legacy fatherhusband strings
 * into separate `relation` (S/O, W/O, D/O) and `relation_name` columns.
 * Never destroys or silently modifies original `fatherhusband` values.
 */
export async function normalizeLegacyRelations(options: {
  dryRun?: boolean;
  batchSize?: number;
} = {}): Promise<NormalizeResult> {
  const dryRun = options.dryRun ?? false;
  const batchSize = options.batchSize ?? 500;

  const sequelize = getSequelize();
  initModels(sequelize);

  let scanned = 0;
  let updated = 0;
  let parsedWithPrefix = 0;
  let preservedWithoutPrefix = 0;
  let lastSno = 0;

  while (true) {
    const batch = await PatientDetail.findAll({
      where: {
        sno: { [Op.gt]: lastSno },
        [Op.or]: [{ relation_name: null }, { relation_name: '' }],
      },
      order: [['sno', 'ASC']],
      limit: batchSize,
    });

    if (batch.length === 0) break;

    for (const row of batch) {
      lastSno = Number(row.sno);
      scanned += 1;

      const raw = (row.fatherhusband ?? '').trim();
      if (!raw) continue;

      const parsed = parseRelationPrefix(raw);
      if (parsed.parsed) {
        parsedWithPrefix += 1;
      } else {
        preservedWithoutPrefix += 1;
      }

      if (!dryRun) {
        await row.update({
          relation: parsed.parsed ? parsed.relation : null,
          relation_name: parsed.relationName || raw,
        });
      }
      updated += 1;
    }
  }

  return { scanned, updated, parsedWithPrefix, preservedWithoutPrefix, dryRun };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const dryRun = process.argv.includes('--dry-run');
  normalizeLegacyRelations({ dryRun })
    .then((result) => {
      console.log('[normalize-relations]', JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('[normalize-relations] Failed:', err);
      process.exit(1);
    });
}
