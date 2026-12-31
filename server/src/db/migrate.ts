import { pathToFileURL } from 'node:url';
import { DataTypes, QueryTypes, type Sequelize } from 'sequelize';
import { COUNTER_NAMES } from '@hospital/shared';
import { env } from '../config/env.js';
import { getSequelize } from './connection.js';
import {
  AuditLog,
  DocumentCounter,
  Doctor,
  Emergency,
  HospitalBranding,
  HospitalSetting,
  initModels,
  IpdDetail,
  PatientDetail,
  User,
} from './models.js';

async function ensureColumn(
  sequelize: Sequelize,
  tableName: string,
  columnName: string,
  definition: Parameters<ReturnType<Sequelize['getQueryInterface']>['addColumn']>[2]
): Promise<void> {
  const qi = sequelize.getQueryInterface();
  const desc = await qi.describeTable(tableName);
  if (!desc[columnName]) {
    await qi.addColumn(tableName, columnName, definition);
    console.log(`[migrate] Added column ${tableName}.${columnName}`);
  }
}

async function ensureIndex(
  sequelize: Sequelize,
  tableName: string,
  indexName: string,
  fields: string[],
  unique = false
): Promise<void> {
  const qi = sequelize.getQueryInterface();
  const existing = (await qi.showIndex(tableName)) as Array<{ name: string }>;
  if (existing.some((idx) => idx.name === indexName)) return;
  try {
    await qi.addIndex(tableName, fields, { name: indexName, unique });
    console.log(`[migrate] Added index ${indexName} on ${tableName}(${fields.join(', ')})`);
  } catch (err) {
    // Existing Laravel DBs may already contain duplicate legacy values for a unique index.
    console.warn(`[migrate] Could not add index ${indexName} on ${tableName}: ${(err as Error).message}`);
  }
}

async function syncCounter(
  sequelize: Sequelize,
  name: string,
  table: string,
  column: string
): Promise<void> {
  const rows = await sequelize.query<{ maxVal: number | null }>(
    `SELECT COALESCE(MAX(\`${column}\`), 0) AS maxVal FROM \`${table}\``,
    { type: QueryTypes.SELECT }
  );
  const maxVal = Number(rows[0]?.maxVal ?? 0);
  const existing = await DocumentCounter.findByPk(name);
  if (!existing) {
    await DocumentCounter.create({ name, current_value: maxVal });
    console.log(`[migrate] Initialized counter "${name}" = ${maxVal}`);
  } else if (existing.current_value < maxVal) {
    await existing.update({ current_value: maxVal });
    console.log(`[migrate] Raised counter "${name}" from ${existing.current_value} to ${maxVal}`);
  }
}

export async function runMigrations(sequelize: Sequelize = getSequelize()): Promise<void> {
  initModels(sequelize);

  // Create tables safely if missing (never drops or alters existing Laravel patient data)
  await User.sync({ alter: false });
  await PatientDetail.sync({ alter: false });
  await IpdDetail.sync({ alter: false });
  await Doctor.sync({ alter: false });
  await Emergency.sync({ alter: false });
  await DocumentCounter.sync({ alter: false });
  await HospitalSetting.sync({ alter: false });
  await HospitalBranding.sync({ alter: false });
  await AuditLog.sync({ alter: false });

  // Backward-compatible additions on existing Laravel tables
  await ensureColumn(sequelize, 'users', 'permissions', {
    type: DataTypes.TEXT,
    allowNull: true,
  });
  await ensureColumn(sequelize, 'pasient_details', 'relation', {
    type: DataTypes.STRING(10),
    allowNull: true,
  });
  await ensureColumn(sequelize, 'pasient_details', 'relation_name', {
    type: DataTypes.STRING(255),
    allowNull: true,
  });
  await ensureColumn(sequelize, 'pasient_details', 'created_by_user_id', {
    type: DataTypes.BIGINT.UNSIGNED,
    allowNull: true,
  });
  await ensureColumn(sequelize, 'pasient_details', 'created_by_name', {
    type: DataTypes.STRING(255),
    allowNull: true,
  });
  await ensureColumn(sequelize, 'pasient_details', 'free_document_no', {
    type: DataTypes.STRING(100),
    allowNull: true,
  });

  // Ensure indexes for fast dashboard, search, filter & 126k+ pagination
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_opdId', ['opdId'], false);
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_sr', ['sr'], false);
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_pdate', ['pdate'], false);
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_pdate_charges', ['pdate', 'charges', 'tags'], false);
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_pdate_desease', ['pdate', 'desease'], false);
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_mobileno', ['mobileno'], false);
  await ensureIndex(sequelize, 'pasient_details', 'idx_pasient_created_by_name', ['created_by_name'], false);

  await ensureIndex(sequelize, 'ipd_details', 'idx_ipd_opdnumber', ['opdnumber'], false);
  await ensureIndex(sequelize, 'ipd_details', 'idx_ipd_ipdno', ['ipdno'], false);
  await ensureIndex(sequelize, 'ipd_details', 'idx_ipd_date', ['ipd_date'], false);

  // Initialize document_counters safely from existing MAX values
  await syncCounter(sequelize, COUNTER_NAMES.OPD, 'pasient_details', 'opdId');
  await syncCounter(sequelize, COUNTER_NAMES.OPD_SERIAL, 'pasient_details', 'sr');
  await syncCounter(sequelize, COUNTER_NAMES.IPD, 'ipd_details', 'ipdno');
  await syncCounter(sequelize, COUNTER_NAMES.IPD_SERIAL, 'ipd_details', 'sr_no');

  // Ensure default emergency row exists
  const emergencyCount = await Emergency.count();
  if (emergencyCount === 0) {
    await Emergency.create({ emergency: 'no' });
    console.log('[migrate] Seeded default emergency status: no');
  }

  // Ensure default pricing settings exist
  const defaults: Array<[string, string]> = [
    ['opd_general_paid_amount', String(env.defaultOpdGeneralPaidAmount)],
    ['opd_emergency_paid_amount', String(env.defaultOpdEmergencyPaidAmount)],
    ['ipd_paid_amount', String(env.defaultIpdPaidAmount)],
  ];
  for (const [key, val] of defaults) {
    const existing = await HospitalSetting.findByPk(key);
    if (!existing) {
      await HospitalSetting.create({ setting_key: key, setting_value: val });
    }
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  runMigrations()
    .then(() => {
      console.log('[migrate] Completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[migrate] Failed:', err);
      process.exit(1);
    });
}
