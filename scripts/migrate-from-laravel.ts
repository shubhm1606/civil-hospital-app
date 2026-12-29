/**
 * Migration / Verification helper for migrating an existing Laravel MySQL/MariaDB database
 * into the Express + React Civil Hospital schema.
 *
 * Usage:
 *   Dry-run (safe read-only check):
 *     npx tsx scripts/migrate-from-laravel.ts --dry-run
 *   Execute (adds relation/relation_name columns, indexes, syncs counters, normalizes prefixes):
 *     npx tsx scripts/migrate-from-laravel.ts --execute
 *
 * Always run `mysqldump` backup BEFORE running with --execute!
 */
import { QueryTypes } from 'sequelize';
import { getSequelize } from '../server/src/db/connection.js';
import { runMigrations } from '../server/src/db/migrate.js';
import { normalizeLegacyRelations } from '../server/src/db/normalizeRelations.js';
import { initModels, DocumentCounter, IpdDetail, PatientDetail, Doctor, User } from '../server/src/db/models.js';

async function main() {
  const isExecute = process.argv.includes('--execute');
  const dryRun = !isExecute;

  const sequelize = getSequelize();
  await sequelize.authenticate();
  initModels(sequelize);

  console.log(`\n=== Laravel -> Node/React Migration (${dryRun ? 'DRY RUN' : 'EXECUTE'}) ===\n`);

  const beforeCounts = {
    users: await User.count(),
    doctors: await Doctor.count(),
    pasient_details: await PatientDetail.count(),
    ipd_details: await IpdDetail.count(),
  };
  console.log('Table row counts (before):', beforeCounts);

  const [opdMaxRow] = await sequelize.query<{ maxOpd: number | null; maxSr: number | null }>(
    'SELECT COALESCE(MAX(opdId), 0) AS maxOpd, COALESCE(MAX(sr), 0) AS maxSr FROM pasient_details',
    { type: QueryTypes.SELECT }
  );
  const [ipdMaxRow] = await sequelize.query<{ maxIpd: number | null; maxSr: number | null }>(
    'SELECT COALESCE(MAX(ipdno), 0) AS maxIpd, COALESCE(MAX(sr_no), 0) AS maxSr FROM ipd_details',
    { type: QueryTypes.SELECT }
  );

  console.log('Existing MAX values:', {
    opdId: Number(opdMaxRow?.maxOpd ?? 0),
    opdSr: Number(opdMaxRow?.maxSr ?? 0),
    ipdNo: Number(ipdMaxRow?.maxIpd ?? 0),
    ipdSr: Number(ipdMaxRow?.maxSr ?? 0),
  });

  if (dryRun) {
    console.log('\nSkipping schema/counter writes in dry-run mode.');
    try {
      const preview = await normalizeLegacyRelations({ dryRun: true });
      console.log('Relation normalization preview:', preview);
    } catch (err) {
      console.log('Relation columns not present yet (expected prior to migration):', (err as Error).message);
    }
    console.log('\nRun with --execute after taking a mysqldump backup.');
  } else {
    await runMigrations(sequelize);
    const normResult = await normalizeLegacyRelations({ dryRun: false });
    console.log('Relation normalization result:', normResult);

    const counters = await DocumentCounter.findAll();
    console.log(
      'Synced document_counters:',
      counters.map((c) => ({ name: c.name, current_value: c.current_value }))
    );

    const afterCounts = {
      users: await User.count(),
      doctors: await Doctor.count(),
      pasient_details: await PatientDetail.count(),
      ipd_details: await IpdDetail.count(),
    };
    console.log('Table row counts (after):', afterCounts);
    if (
      beforeCounts.pasient_details !== afterCounts.pasient_details ||
      beforeCounts.ipd_details !== afterCounts.ipd_details
    ) {
      throw new Error('Row count mismatch detected! Investigate immediately.');
    }
  }

  await sequelize.close();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
