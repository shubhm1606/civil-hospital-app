import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  combineRelationAndName,
  formatTimeTo12h,
  getKolkataDate,
  parseRelationPrefix,
} from '@hospital/shared';
import { createApp } from './app.js';
import { createSequelizeInstance, setSequelizeInstance } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { normalizeLegacyRelations } from './db/normalizeRelations.js';
import { Doctor, DocumentCounter, PatientDetail, User } from './db/models.js';
import type { Express } from 'express';

function extractCookieValue(setCookie: string[] | string | undefined, name: string): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const raw of list) {
    const m = raw.match(new RegExp(`^${name}=([^;]+)`));
    if (m) return decodeURIComponent(m[1]);
  }
  return '';
}

describe('Hospital API & Shared Domain Logic', () => {
  let app: Express;
  const sequelize = createSequelizeInstance({ dialect: 'sqlite', storage: ':memory:' });

  const adminAgent = () => request.agent(app);
  let adminSession: ReturnType<typeof request.agent>;
  let adminCsrf = '';
  let staffSession: ReturnType<typeof request.agent>;
  let staffCsrf = '';

  beforeAll(async () => {
    setSequelizeInstance(sequelize);
    await sequelize.authenticate();
    await runMigrations(sequelize);

    const adminHash = await bcrypt.hash('AdminPass123!', 8);
    const staffHash = await bcrypt.hash('StaffPass123!', 8);
    // Test Laravel $2y$ hash compatibility for staff user
    const laravelStaffHash = staffHash.replace(/^\$2[ab]\$/, '$2y$');

    await User.create({
      name: 'Test Admin',
      email: 'admin@test.local',
      password: adminHash,
      role: 'admin',
    });
    await User.create({
      name: 'Test Staff',
      email: 'staff@test.local',
      password: laravelStaffHash,
      role: 'user',
    });
    await Doctor.create({
      name_en: 'Dr. Kanti Batham',
      name_hi: 'डॉ. कांति बाथम',
      mobile: '9826000001',
      is_active: 1,
    });

    // Seed a legacy row with sno != sr AND prefixed fatherhusband (with duplicate prefix test)
    await PatientDetail.create({
      sno: 50, // distinct from sr=5!
      sr: 5,
      opdId: 500,
      pdate: getKolkataDate(),
      ptime: '14:35:09',
      pesientname: 'शुभम शर्मा',
      gender: 'Male',
      age: 30,
      ymd: 'Year',
      fatherhusband: 'S/O S/O Omprakash Sharma',
      relation: null,
      relation_name: null,
      mobileno: '9876500001',
      address: 'सिवनी मालवा',
      desease: 'RTA Accident', // legacy name without &
      mlc_pmlc: 'NONE',
      charges: 'PAID',
      chargesamount: '10',
      free_option: null,
      tags: 'general',
    });

    await DocumentCounter.upsert({ name: 'opd', current_value: 500 });
    await DocumentCounter.upsert({ name: 'opd_serial', current_value: 5 });

    app = createApp();
    adminSession = adminAgent();
    staffSession = request.agent(app);

    const adminLogin = await adminSession
      .post('/api/auth/login')
      .send({ email: 'admin@test.local', password: 'AdminPass123!', remember: false });
    expect(adminLogin.status).toBe(200);
    const setCookieHeader = adminLogin.headers['set-cookie'];
    adminCsrf = extractCookieValue(setCookieHeader, 'hospital_csrf_token');
    expect(String(setCookieHeader)).toContain('HttpOnly');
    expect(adminCsrf.length).toBeGreaterThan(10);

    const staffLogin = await staffSession
      .post('/api/auth/login')
      .send({ email: 'staff@test.local', password: 'StaffPass123!' });
    expect(staffLogin.status).toBe(200);
    staffCsrf = extractCookieValue(staffLogin.headers['set-cookie'], 'hospital_csrf_token');
  });

  afterAll(async () => {
    await sequelize.close();
  });

  it('parses and formats relation prefixes safely without duplication', () => {
    expect(parseRelationPrefix('S/O Paula Trujillo')).toEqual({
      relation: 'S/O',
      relationName: 'Paula Trujillo',
      raw: 'S/O Paula Trujillo',
      parsed: true,
    });
    expect(parseRelationPrefix('W/O W/O Anita')).toEqual({
      relation: 'W/O',
      relationName: 'Anita',
      raw: 'W/O W/O Anita',
      parsed: true,
    });
    expect(parseRelationPrefix('Unprefixed Name')).toEqual({
      relation: '',
      relationName: 'Unprefixed Name',
      raw: 'Unprefixed Name',
      parsed: false,
    });
    expect(combineRelationAndName('S/O', 'S/O Ramesh')).toEqual({
      relation: 'S/O',
      relationName: 'Ramesh',
      fatherhusband: 'S/O Ramesh',
    });
    expect(formatTimeTo12h('14:35:09', true)).toBe('02:35:09 PM');
  });

  it('blocks unauthenticated access and enforces CSRF + role authorization', async () => {
    const unauth = await request(app).get('/api/opd/list');
    expect(unauth.status).toBe(401);

    // CSRF rejection without header
    const noCsrf = await adminSession.post('/api/emergency').send({ emergency: 'yes' });
    expect(noCsrf.status).toBe(403);

    // Regular staff user cannot manage doctors or update pricing
    const staffDoctors = await staffSession.get('/api/doctors');
    expect(staffDoctors.status).toBe(403);

    const staffPricing = await staffSession
      .put('/api/settings/pricing')
      .set('X-CSRF-Token', staffCsrf)
      .send({ opdGeneralPaidAmount: 99, opdEmergencyPaidAmount: 99, ipdPaidAmount: 99 });
    expect(staffPricing.status).toBe(403);

    // Staff user CAN read active doctors for IPD dropdown
    const activeDocs = await staffSession.get('/api/doctors/active');
    expect(activeDocs.status).toBe(200);
    expect(activeDocs.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('does not reserve counters on preview and searches by business sr (not sno)', async () => {
    const p1 = await adminSession.get('/api/opd/preview');
    const p2 = await adminSession.get('/api/opd/preview');
    expect(p1.status).toBe(200);
    expect(p1.body.data.opdnumber).toBe(501);
    expect(p2.body.data.opdnumber).toBe(501);

    const found = await adminSession.get('/api/opd/search?opdId=500');
    expect(found.status).toBe(200);
    expect(found.body.data.sno).toBe(50);
    expect(found.body.data.sr).toBe(5); // MUST be business sr, NOT sno=50
    expect(found.body.data.relation).toBe('S/O');
    expect(found.body.data.relationName).toBe('Omprakash Sharma');
    expect(found.body.data.fatherHusbandDisplay).toBe('S/O Omprakash Sharma');
    expect(found.body.data.ptime12).toBe('02:35:09 PM');

    const missing = await adminSession.get('/api/opd/search?opdId=999999');
    expect(missing.status).toBe(404);
  });

  it('derives OPD charge server-side, handles emergency mode, and clears stale freeOption', async () => {
    // Attempt client-side price manipulation (sending 0/fake amount) on PAID general OPD
    const genRes = await adminSession
      .post('/api/opd')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        patientName: 'रमेश गुप्ता',
        gender: 'Male',
        age: 40,
        ageUnit: 'Year',
        relation: 'S/O',
        relationName: 'मोहन गुप्ता',
        mobileNo: '9876543210',
        address: 'सिवनी मालवा',
        disease: 'General Medicine',
        mlcPmlc: 'NONE',
        charges: 'PAID',
        freeOption: 'staff', // stale value MUST be stripped!
        charge_amount: 1, // ignored server-side!
      });

    expect(genRes.status).toBe(201);
    expect(genRes.body.data.opdId).toBe(501);
    expect(genRes.body.data.sr).toBe(6);
    expect(genRes.body.data.chargesAmount).toBe(10);
    expect(genRes.body.data.freeOption).toBeNull();
    expect(genRes.body.data.tags).toBe('general');
    expect(genRes.body.data.createdByName).toBe('Test Admin');

    // Switch to Emergency OPD
    const emOn = await adminSession
      .post('/api/emergency')
      .set('X-CSRF-Token', adminCsrf)
      .send({ emergency: 'yes' });
    expect(emOn.status).toBe(200);

    const emRes = await adminSession
      .post('/api/opd')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        patientName: 'सीता बाई',
        gender: 'Female',
        age: 35,
        ageUnit: 'Year',
        relation: 'W/O',
        relationName: 'सुरेश',
        address: 'बानापुरा',
        disease: 'RTA & Accident',
        charges: 'PAID',
      });
    expect(emRes.status).toBe(201);
    expect(emRes.body.data.opdId).toBe(502);
    expect(emRes.body.data.chargesAmount).toBe(30);
    expect(emRes.body.data.tags).toBe('emergency');

    // FREE OPD requires freeOption
    const freeMissing = await adminSession
      .post('/api/opd')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        patientName: 'Child Test',
        gender: 'Male',
        age: 4,
        ageUnit: 'Year',
        relation: 'S/O',
        relationName: 'Father Test',
        address: 'Seoni Malwa',
        disease: 'Anti Rabies',
        charges: 'FREE',
      });
    expect(freeMissing.status).toBe(422);

    const freeOk = await adminSession
      .post('/api/opd')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        patientName: 'Child Test',
        gender: 'Male',
        age: 4,
        ageUnit: 'Year',
        relation: 'S/O',
        relationName: 'Father Test',
        address: 'Seoni Malwa',
        disease: 'Anti Rabies',
        charges: 'FREE',
        freeOption: 'ayushman_card',
      });
    expect(freeOk.status).toBe(201);
    expect(freeOk.body.data.chargesAmount).toBe(0);
    expect(freeOk.body.data.freeOption).toBe('ayushman_card');

    // Restore general mode
    await adminSession
      .post('/api/emergency')
      .set('X-CSRF-Token', adminCsrf)
      .send({ emergency: 'no' });
  });

  it('updates on re-entry without incrementing counters', async () => {
    const before = await adminSession.get('/api/opd/preview');
    const updateRes = await adminSession
      .put('/api/opd/501')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        patientName: 'रमेश कुमार गुप्ता',
        gender: 'Male',
        age: 41,
        ageUnit: 'Year',
        relation: 'S/O',
        relationName: 'मोहन गुप्ता',
        mobileNo: '9876543210',
        address: 'सिवनी मालवा',
        disease: 'General Medicine',
        charges: 'PAID',
        preserveExistingCharge: true,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.opdId).toBe(501);
    expect(updateRes.body.data.sr).toBe(6);

    const after = await adminSession.get('/api/opd/preview');
    expect(after.body.data.opdnumber).toBe(before.body.data.opdnumber);
    expect(after.body.data.serialnumber).toBe(before.body.data.serialnumber);
  });

  it('handles server-side OPD list, UTF-8 BOM CSV export, and printable HTML slips', async () => {
    const today = getKolkataDate();
    const listRes = await adminSession.get(`/api/opd/list?start=0&length=10&date=${today}&search=रमेश`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.recordsFiltered).toBe(1);
    expect(listRes.body.data[0].opdId).toBe(501);
    expect(listRes.body.data[0].createdByName).toBe('Test Admin');

    const csvRes = await adminSession.get(`/api/opd/export?date=${today}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-disposition']).toContain(`Patients-${today}.csv`);
    expect(csvRes.text).toContain('OPDID,Name,Father/Husband,Mobile,Medical,Date,Staff');
    expect(csvRes.text).toContain('रमेश कुमार गुप्ता');
    expect(csvRes.text).toContain('Test Admin');

    // Selective column export returns ONLY the chosen columns in requested order
    const customCsvRes = await adminSession.get(
      `/api/opd/export?date=${today}&columns=opdId,patientName,chargesAmount,createdByName`
    );
    expect(customCsvRes.status).toBe(200);
    const firstLine = customCsvRes.text.replace(/^\uFEFF/, '').split(/\r?\n/)[0];
    expect(firstLine).toBe('OPDID,Name,Amount,Staff');

    // Reject completely invalid column keys
    const badColsRes = await adminSession.get(
      `/api/opd/export?date=${today}&columns=password,secret_hack`
    );
    expect(badColsRes.status).toBe(400);

    const slipRes = await adminSession.get('/api/opd/501/print-html');
    expect(slipRes.status).toBe(200);
    expect(slipRes.text).toContain('रोगी कल्याण समिति');
    expect(slipRes.text).toContain('रमेश कुमार गुप्ता');
    expect(slipRes.text).toContain('₹10.00');
    expect(slipRes.text).toContain('data-fee-context="GENERAL"');

    const freeSlip = await adminSession.get('/api/opd/503/print-html');
    expect(freeSlip.status).toBe(200);
    expect(freeSlip.text).toContain('data-fee-context="FREE"');
    expect(freeSlip.text).toContain('₹0.00');
    expect(freeSlip.text).not.toContain('(EMERGENCY)');
  });

  it('handles IPD admission, duplicate guard, dashboard totals, and report summary', async () => {
    const ipdRes = await adminSession
      .post('/api/ipd')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        opdId: 501,
        referedDr: 'Dr. Kanti Batham',
        wardType: 'MALE WARD',
        wardNumber: 1,
      });
    expect(ipdRes.status).toBe(201);
    expect(ipdRes.body.data.ipdNo).toBe(1);
    expect(ipdRes.body.data.ipdAmount).toBe(30);

    // Duplicate IPD for same OPD returns 409
    const dupRes = await adminSession
      .post('/api/ipd')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        opdId: 501,
        referedDr: 'Dr. Kanti Batham',
        wardType: 'MALE WARD',
      });
    expect(dupRes.status).toBe(409);

    const dash = await adminSession.get('/api/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.data.rtaAccidentCount).toBe(2); // counts BOTH 'RTA Accident' + 'RTA & Accident'!
    expect(dash.body.data.opdPaidCount).toBe(3); // 500 (10) + 501 (10) + 502 (30) = 50
    expect(dash.body.data.opdFreeCount).toBe(1); // 503 (0)
    expect(dash.body.data.ipdPaidCount).toBe(1); // 30
    expect(dash.body.data.totalAmount).toBe(80); // 50 + 30

    const today = getKolkataDate();
    const ipdList = await adminSession.get(`/api/ipd/list?start=0&length=10&date=${today}`);
    expect(ipdList.status).toBe(200);
    expect(ipdList.body.recordsFiltered).toBe(1);
    expect(ipdList.body.data[0].ipdNo).toBe(1);
    expect(ipdList.body.data[0].patientName).toBe('रमेश कुमार गुप्ता');

    const ipdCsv = await adminSession.get(
      `/api/ipd/export?date=${today}&columns=ipdNo,opdNumber,patientName,wardType,ipdAmount`
    );
    expect(ipdCsv.status).toBe(200);
    expect(ipdCsv.headers['content-disposition']).toContain(`IPD-Patients-${today}.csv`);
    const ipdHeader = ipdCsv.text.replace(/^\uFEFF/, '').split(/\r?\n/)[0];
    expect(ipdHeader).toBe('IPD No,OPDID,Name,Ward Type,Amount');
    expect(ipdCsv.text).toContain('रमेश कुमार गुप्ता');

    const badIpdCols = await adminSession.get(`/api/ipd/export?date=${today}&columns=invalid`);
    expect(badIpdCols.status).toBe(400);

    const report = await adminSession.get(`/api/reports/summary?startDate=${today}&endDate=${today}`);
    expect(report.status).toBe(200);
    expect(report.body.totals.grandTotalPatients).toBe(5);
    expect(report.body.totals.grandTotalAmount).toBe(80);
  });

  it('normalizes legacy fatherhusband rows safely via normalizeLegacyRelations', async () => {
    const dry = await normalizeLegacyRelations({ dryRun: true });
    expect(dry.parsedWithPrefix).toBe(1);

    const exec = await normalizeLegacyRelations({ dryRun: false });
    expect(exec.parsedWithPrefix).toBe(1);

    const row = await PatientDetail.findOne({ where: { opdId: 500 } });
    expect(row?.relation).toBe('S/O');
    expect(row?.relation_name).toBe('Omprakash Sharma');
    expect(row?.fatherhusband).toBe('S/O S/O Omprakash Sharma'); // original preserved!
  });

  it('allocates unique OPD IDs and serial numbers when two staff save simultaneously', async () => {
    const [r1, r2] = await Promise.all([
      adminSession
        .post('/api/opd')
        .set('X-CSRF-Token', adminCsrf)
        .send({
          patientName: 'Concurrent Staff A',
          gender: 'Male',
          age: 32,
          ageUnit: 'Year',
          relation: 'S/O',
          relationName: 'Father A',
          address: 'Seoni Malwa',
          disease: 'General Medicine',
          charges: 'PAID',
        }),
      staffSession
        .post('/api/opd')
        .set('X-CSRF-Token', staffCsrf)
        .send({
          patientName: 'Concurrent Staff B',
          gender: 'Female',
          age: 28,
          ageUnit: 'Year',
          relation: 'W/O',
          relationName: 'Husband B',
          address: 'Banapura',
          disease: 'ANC Checkup',
          charges: 'FREE',
          freeOption: 'anc_check-up',
        }),
    ]);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r1.body.data.opdId).not.toBe(r2.body.data.opdId);
    expect(r1.body.data.sr).not.toBe(r2.body.data.sr);
    expect(r1.body.data.createdByName).toBe('Test Admin');
    expect(r2.body.data.createdByName).toBe('Test Staff');

    // Search OPD list directly by creator staff name
    const byStaff = await adminSession.get('/api/opd/list?start=0&length=10&search=Test%20Staff');
    expect(byStaff.status).toBe(200);
    expect(byStaff.body.data.some((row: { createdByName: string }) => row.createdByName === 'Test Staff')).toBe(true);

    const presence = await adminSession.get('/api/events/presence');
    expect(presence.status).toBe(200);
    expect(presence.body.status).toBe(true);
  });

  it('allows admin to add, update, and remove staff while blocking non-admins', async () => {
    const forbidden = await staffSession.get('/api/staff');
    expect(forbidden.status).toBe(403);

    const createRes = await adminSession
      .post('/api/staff')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'New Operator',
        email: 'newoperator@test.local',
        role: 'user',
        password: 'NewOpPassword1!',
        sendEmail: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.email).toBe('newoperator@test.local');
    expect(createRes.body.data.password).toBeUndefined();
    expect(createRes.body.emailSent).toBe(false);
    expect(createRes.body.temporaryPassword).toBe('NewOpPassword1!');

    const newId = createRes.body.data.id;

    // Newly created staff can log in immediately
    const newStaffAgent = request.agent(app);
    const loginRes = await newStaffAgent
      .post('/api/auth/login')
      .send({ email: 'newoperator@test.local', password: 'NewOpPassword1!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.name).toBe('New Operator');

    // Admin updates staff name & resets password
    const updateRes = await adminSession
      .put(`/api/staff/${newId}`)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'Updated Operator',
        email: 'newoperator@test.local',
        role: 'user',
        password: 'UpdatedPassword2!',
        sendEmail: false,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Updated Operator');

    const relogin = await newStaffAgent
      .post('/api/auth/login')
      .send({ email: 'newoperator@test.local', password: 'UpdatedPassword2!' });
    expect(relogin.status).toBe(200);

    // Admin cannot delete own account
    const meRes = await adminSession.get('/api/auth/me');
    const selfDelete = await adminSession
      .delete(`/api/staff/${meRes.body.user.id}`)
      .set('X-CSRF-Token', adminCsrf);
    expect(selfDelete.status).toBe(400);

    // Admin deletes the created staff account
    const delRes = await adminSession
      .delete(`/api/staff/${newId}`)
      .set('X-CSRF-Token', adminCsrf);
    expect(delRes.status).toBe(200);
  });

  it('allows admin to configure encrypted SMTP settings without exposing password', async () => {
    const nonAdmin = await staffSession.get('/api/settings/smtp');
    expect(nonAdmin.status).toBe(403);

    const saveRes = await adminSession
      .put('/api/settings/smtp')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        host: 'smtp.gmail.com',
        port: 587,
        secure: false,
        user: 'hospital@gmail.com',
        password: 'super-secret-app-password',
        from: 'Civil Hospital <hospital@gmail.com>',
        appLoginUrl: 'http://192.168.1.10:4000',
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.data.configured).toBe(true);
    expect(saveRes.body.data.hasPassword).toBe(true);
    expect(saveRes.body.data.source).toBe('database');
    expect(saveRes.body.data.password).toBeUndefined();

    // Verify password is encrypted in DB (never plaintext)
    const { HospitalSetting } = await import('./db/models.js');
    const row = await HospitalSetting.findByPk('smtp_pass');
    expect(row?.setting_value).toContain('enc:');
    expect(row?.setting_value).not.toContain('super-secret-app-password');

    // Updating host with blank password preserves saved password
    const updateRes = await adminSession
      .put('/api/settings/smtp')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        host: 'smtp.office365.com',
        port: 587,
        secure: false,
        user: 'hospital@gmail.com',
        password: '',
        from: 'Civil Hospital <hospital@gmail.com>',
        appLoginUrl: 'http://192.168.1.10:4000',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.host).toBe('smtp.office365.com');
    expect(updateRes.body.data.hasPassword).toBe(true);
    expect(updateRes.body.data.configured).toBe(true);

    // /api/staff immediately sees smtpConfigured: true
    const staffList = await adminSession.get('/api/staff');
    expect(staffList.status).toBe(200);
    expect(staffList.body.smtpConfigured).toBe(true);
  });

  it('enforces per-staff tab permissions live without requiring re-login', async () => {
    const createRes = await adminSession
      .post('/api/staff')
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'OPD Only Staff',
        email: 'opdonly@test.local',
        role: 'user',
        permissions: ['opd_new'],
        password: 'OpdOnlyPassword1!',
        sendEmail: false,
      });
    expect(createRes.status).toBe(201);
    const staffId = createRes.body.data.id;
    expect(createRes.body.data.permissions).toEqual(['opd_new']);

    const limitedAgent = request.agent(app);
    const loginRes = await limitedAgent
      .post('/api/auth/login')
      .send({ email: 'opdonly@test.local', password: 'OpdOnlyPassword1!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.permissions).toEqual(['opd_new']);

    // Permitted: OPD preview
    expect((await limitedAgent.get('/api/opd/preview')).status).toBe(200);

    // Denied: Dashboard, Report, IPD, OPD List, OPD Search
    expect((await limitedAgent.get('/api/dashboard')).status).toBe(403);
    expect((await limitedAgent.get('/api/opd/list')).status).toBe(403);
    expect((await limitedAgent.get('/api/ipd/preview')).status).toBe(403);
    expect(
      (await limitedAgent.get('/api/reports/summary?startDate=2026-12-01&endDate=2026-12-28')).status
    ).toBe(403);

    // Admin grants 'dashboard' & 'opd_list' live -> takes effect immediately with NO re-login!
    const grantRes = await adminSession
      .put(`/api/staff/${staffId}`)
      .set('X-CSRF-Token', adminCsrf)
      .send({
        name: 'OPD Only Staff',
        email: 'opdonly@test.local',
        role: 'user',
        permissions: ['opd_new', 'dashboard', 'opd_list'],
      });
    expect(grantRes.status).toBe(200);
    expect((await limitedAgent.get('/api/dashboard')).status).toBe(200);
    expect((await limitedAgent.get('/api/opd/list')).status).toBe(200);
    expect((await limitedAgent.get('/api/ipd/preview')).status).toBe(403);

    // Cleanup
    await adminSession.delete(`/api/staff/${staffId}`).set('X-CSRF-Token', adminCsrf);
  });
});
