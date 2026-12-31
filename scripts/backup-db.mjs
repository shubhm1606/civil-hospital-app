/**
 * Daily automated database backup script (JSON snapshot — safe for TiDB Cloud / MySQL).
 * Usage: node scripts/backup-db.mjs [output-dir]
 * Note: Never logs passwords or secrets; excludes encrypted email secrets from snapshot.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outDir = path.resolve(process.argv[2] ?? './backups');
fs.mkdirSync(outDir, { recursive: true });

const connModulePath = path.resolve('./server/dist/db/connection.js');
const modelsModulePath = path.resolve('./server/dist/db/models.js');

const { getSequelize } = await import(pathToFileURL(connModulePath).href);
const {
  AuditLog,
  Doctor,
  DocumentCounter,
  Emergency,
  HospitalBranding,
  HospitalSetting,
  initModels,
  IpdDetail,
  PatientDetail,
  User,
} = await import(pathToFileURL(modelsModulePath).href);

const sq = getSequelize();
await sq.authenticate();
initModels(sq);

const SECRET_KEYS = new Set(['smtp_pass', 'gmail_script_secret']);
const [users, patients, ipds, doctors, counters, emergency, settings, branding, audits] =
  await Promise.all([
    User.findAll({ attributes: ['id', 'name', 'email', 'role', 'permissions', 'created_at', 'updated_at'] }),
    PatientDetail.findAll({ order: [['opdId', 'ASC']] }),
    IpdDetail.findAll({ order: [['ipdno', 'ASC']] }),
    Doctor.findAll({ order: [['id', 'ASC']] }),
    DocumentCounter.findAll({ order: [['name', 'ASC']] }),
    Emergency.findAll({ order: [['id', 'ASC']] }),
    HospitalSetting.findAll({ order: [['setting_key', 'ASC']] }),
    HospitalBranding.findAll({ order: [['id', 'ASC']] }),
    AuditLog.findAll({ order: [['id', 'DESC']], limit: 2000 }),
  ]);

const stamp = new Date().toISOString().replaceAll(':', '-').slice(0, 19);
const outFile = path.join(outDir, `hospital-backup-${stamp}.json`);

const snapshot = {
  exportedAt: new Date().toISOString(),
  counts: {
    users: users.length,
    pasient_details: patients.length,
    ipd_details: ipds.length,
    doctors: doctors.length,
  },
  data: {
    users: users.map((u) => u.toJSON()),
    pasient_details: patients.map((p) => p.toJSON()),
    ipd_details: ipds.map((i) => i.toJSON()),
    doctors: doctors.map((d) => d.toJSON()),
    document_counters: counters.map((c) => c.toJSON()),
    emergency: emergency.map((e) => e.toJSON()),
    hospital_settings: settings.filter((s) => !SECRET_KEYS.has(s.setting_key)).map((s) => s.toJSON()),
    hospital_branding: branding.map((b) => b.toJSON()),
    audit_logs_recent: audits.map((a) => a.toJSON()),
  },
};

fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
console.log(`[backup] Saved ${outFile} (${patients.length} OPD, ${ipds.length} IPD)`);
await sq.close();
