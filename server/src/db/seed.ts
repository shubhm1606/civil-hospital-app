import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import { getKolkataDate, getKolkataTime24h } from '@hospital/shared';
import { getSequelize } from './connection.js';
import { runMigrations } from './migrate.js';
import { Doctor, DocumentCounter, Emergency, IpdDetail, PatientDetail, User } from './models.js';

export async function runSeed(options?: { includeSamplePatients?: boolean }): Promise<void> {
  const sequelize = getSequelize();
  await runMigrations(sequelize);

  const adminName = process.env.SEED_ADMIN_NAME ?? 'Administrator';
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@civilhospital.local';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345';

  const staffName = process.env.SEED_STAFF_NAME ?? 'OPD Operator';
  const staffEmail = process.env.SEED_STAFF_EMAIL ?? 'staff@civilhospital.local';
  const staffPassword = process.env.SEED_STAFF_PASSWORD ?? 'Staff@12345';

  const existingAdmin = await User.findOne({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    await User.create({
      name: adminName,
      email: adminEmail,
      password: passwordHash,
      role: 'admin',
    });
    console.log(`[seed] Created admin user: ${adminEmail}`);
  } else {
    console.log(`[seed] Admin user already exists: ${adminEmail}`);
  }

  const existingStaff = await User.findOne({ where: { email: staffEmail } });
  if (!existingStaff) {
    const passwordHash = await bcrypt.hash(staffPassword, 10);
    await User.create({
      name: staffName,
      email: staffEmail,
      password: passwordHash,
      role: 'user',
    });
    console.log(`[seed] Created staff user: ${staffEmail}`);
  } else {
    console.log(`[seed] Staff user already exists: ${staffEmail}`);
  }

  // Ensure emergency row exists
  if ((await Emergency.count()) === 0) {
    await Emergency.create({ emergency: 'no' });
  }

  // Seed default doctors only if doctors table is empty
  if ((await Doctor.count()) === 0) {
    await Doctor.bulkCreate([
      { name_en: 'Dr. Kanti Batham', name_hi: 'डॉ. कांति बाथम', mobile: '9826000001', is_active: 1 },
      { name_en: 'Dr. Shekhar Raghuvanshi', name_hi: 'डॉ. शेखर रघुवंशी', mobile: '9826000002', is_active: 1 },
      { name_en: 'Dr. Rishi Chaubey', name_hi: 'डॉ. ऋषि चौबे', mobile: '9826000003', is_active: 1 },
      { name_en: 'Dr. Brajesh Rajput', name_hi: 'डॉ. ब्रजेश राजपूत', mobile: '9826000004', is_active: 1 },
      { name_en: 'Dr. Kamakshi Gehlot', name_hi: 'डॉ. कामाक्षी गहलोत', mobile: '9826000005', is_active: 1 },
      { name_en: 'Dr. Ayushi Agrawal', name_hi: 'डॉ. आयुषी अग्रवाल', mobile: '9826000006', is_active: 1 },
    ]);
    console.log('[seed] Seeded default doctors.');
  }

  // Optional sample patient records for fresh SQLite dev/demo environments ONLY
  if (options?.includeSamplePatients && (await PatientDetail.count()) === 0) {
    const today = getKolkataDate();
    const nowTime = getKolkataTime24h();

    const samples = [
      {
        sr: 1,
        opdId: 1001,
        pdate: today,
        ptime: nowTime,
        pesientname: 'राजेश शर्मा',
        gender: 'Male',
        age: 38,
        ymd: 'Year',
        relation: 'S/O',
        relation_name: 'रामेश्वर शर्मा',
        fatherhusband: 'S/O रामेश्वर शर्मा',
        mobileno: '9876543210',
        address: 'सिवनी मालवा वार्ड नंबर 5',
        area: 'URBAN',
        caste: '',
        desease: 'General Medicine',
        mlc_pmlc: 'NONE',
        charges: 'PAID',
        chargesamount: '10',
        free_option: null,
        tags: 'general',
      },
      {
        sr: 2,
        opdId: 1002,
        pdate: today,
        ptime: nowTime,
        pesientname: 'सुनीता वर्मा',
        gender: 'Female',
        age: 27,
        ymd: 'Year',
        relation: 'W/O',
        relation_name: 'मनोज वर्मा',
        fatherhusband: 'W/O मनोज वर्मा',
        mobileno: '9876543211',
        address: 'ग्राम बानापुरा',
        area: 'RURAL',
        caste: '',
        desease: 'ANC Checkup',
        mlc_pmlc: 'NONE',
        charges: 'FREE',
        chargesamount: '0',
        free_option: 'anc_check-up',
        tags: 'general',
      },
      {
        sr: 3,
        opdId: 1003,
        pdate: today,
        ptime: nowTime,
        pesientname: 'Anil Kumar',
        gender: 'Male',
        age: 45,
        ymd: 'Year',
        relation: null,
        relation_name: null,
        fatherhusband: 'S/O Mahesh Kumar', // intentionally legacy un-normalized sample
        mobileno: '9876543212',
        address: 'Narmadapuram Road',
        area: 'URBAN',
        caste: '',
        desease: 'Orthopedics',
        mlc_pmlc: 'MLC',
        charges: 'PAID',
        chargesamount: '30',
        free_option: null,
        tags: 'emergency',
      },
    ];

    await PatientDetail.bulkCreate(samples);
    await IpdDetail.create({
      sr_no: 1,
      ipdno: 501,
      opdnumber: 1001,
      refered_dr: 'Dr. Kanti Batham',
      wordno: 2,
      wordtype: 'MALE WARD',
      ipdamount: 30,
      ipdamount_type: 'PAID',
      ipd_date: today,
      ipd: nowTime,
    });
    await DocumentCounter.upsert({ name: 'opd', current_value: 1003 });
    await DocumentCounter.upsert({ name: 'opd_serial', current_value: 3 });
    await DocumentCounter.upsert({ name: 'ipd', current_value: 501 });
    await DocumentCounter.upsert({ name: 'ipd_serial', current_value: 1 });
    console.log('[seed] Seeded sample OPD/IPD records for dev environment.');
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const includeSample = process.argv.includes('--with-sample');
  runSeed({ includeSamplePatients: includeSample })
    .then(() => {
      console.log('[seed] Completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[seed] Failed:', err);
      process.exit(1);
    });
}
