import crypto from 'node:crypto';
import type { SmtpSettingsDTO, SmtpSettingsInput } from '@hospital/shared';
import { env } from '../config/env.js';
import { HospitalSetting } from '../db/models.js';

const KEY_HOST = 'smtp_host';
const KEY_PORT = 'smtp_port';
const KEY_SECURE = 'smtp_secure';
const KEY_USER = 'smtp_user';
const KEY_PASS = 'smtp_pass';
const KEY_FROM = 'smtp_from';
const KEY_LOGIN_URL = 'app_login_url';

const ALL_KEYS = [KEY_HOST, KEY_PORT, KEY_SECURE, KEY_USER, KEY_PASS, KEY_FROM, KEY_LOGIN_URL];

function deriveKey(): Buffer {
  return crypto.createHash('sha256').update(env.jwtSecret).digest();
}

function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith('enc:')) return stored;
  try {
    const [, ivHex, tagHex, dataHex] = stored.split(':');
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      deriveKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export interface EffectiveSmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  appLoginUrl: string;
  configured: boolean;
  source: 'database' | 'env' | 'none';
}

export async function getEffectiveSmtpConfig(): Promise<EffectiveSmtpConfig> {
  const rows = await HospitalSetting.findAll({
    where: { setting_key: ALL_KEYS },
  });
  const map = new Map(rows.map((r) => [r.setting_key, r.setting_value]));

  const dbHost = (map.get(KEY_HOST) ?? '').trim();
  const dbUser = (map.get(KEY_USER) ?? '').trim();
  const dbPassEncrypted = map.get(KEY_PASS) ?? '';

  if (dbHost || dbUser || dbPassEncrypted) {
    const pass = decryptSecret(dbPassEncrypted);
    const portNum = Number(map.get(KEY_PORT) ?? '587');
    const configured = Boolean(dbHost && dbUser && pass);
    return {
      host: dbHost,
      port: Number.isFinite(portNum) && portNum > 0 ? portNum : 587,
      secure: (map.get(KEY_SECURE) ?? 'false') === 'true',
      user: dbUser,
      pass,
      from: (map.get(KEY_FROM) ?? '').trim() || env.smtpFrom,
      appLoginUrl: (map.get(KEY_LOGIN_URL) ?? '').trim() || env.appBaseUrl,
      configured,
      source: 'database',
    };
  }

  const envConfigured = Boolean(
    env.smtpHost.trim() && env.smtpUser.trim() && env.smtpPass.trim()
  );

  return {
    host: env.smtpHost.trim(),
    port: env.smtpPort,
    secure: env.smtpSecure,
    user: env.smtpUser.trim(),
    pass: env.smtpPass,
    from: env.smtpFrom,
    appLoginUrl: env.appBaseUrl,
    configured: envConfigured,
    source: envConfigured ? 'env' : 'none',
  };
}

export async function getSmtpSettingsDTO(): Promise<SmtpSettingsDTO> {
  const eff = await getEffectiveSmtpConfig();
  return {
    host: eff.host,
    port: eff.port,
    secure: eff.secure,
    user: eff.user,
    hasPassword: Boolean(eff.pass),
    from: eff.from,
    appLoginUrl: eff.appLoginUrl,
    configured: eff.configured,
    source: eff.source,
  };
}

export async function saveSmtpSettings(input: SmtpSettingsInput): Promise<SmtpSettingsDTO> {
  const existing = await HospitalSetting.findByPk(KEY_PASS);
  const newPassPlain = (input.password ?? '').trim();

  await HospitalSetting.upsert({ setting_key: KEY_HOST, setting_value: input.host });
  await HospitalSetting.upsert({ setting_key: KEY_PORT, setting_value: String(input.port) });
  await HospitalSetting.upsert({
    setting_key: KEY_SECURE,
    setting_value: input.secure ? 'true' : 'false',
  });
  await HospitalSetting.upsert({ setting_key: KEY_USER, setting_value: input.user });
  await HospitalSetting.upsert({ setting_key: KEY_FROM, setting_value: input.from });
  await HospitalSetting.upsert({
    setting_key: KEY_LOGIN_URL,
    setting_value: (input.appLoginUrl ?? '').trim(),
  });

  if (newPassPlain.length > 0) {
    await HospitalSetting.upsert({
      setting_key: KEY_PASS,
      setting_value: encryptSecret(newPassPlain),
    });
  } else if (!existing && env.smtpPass) {
    // Preserve env password into DB if user saves other fields before replacing password
    await HospitalSetting.upsert({
      setting_key: KEY_PASS,
      setting_value: encryptSecret(env.smtpPass),
    });
  }

  return getSmtpSettingsDTO();
}
