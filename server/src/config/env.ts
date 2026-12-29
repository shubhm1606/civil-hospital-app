import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env if present, then server/.env if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

function parseIntEnv(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

const rawDialect = (process.env.DB_DIALECT ?? 'mysql').toLowerCase();
const dbDialect: 'mysql' | 'mariadb' | 'sqlite' =
  rawDialect === 'sqlite' ? 'sqlite' : rawDialect === 'mariadb' ? 'mariadb' : 'mysql';

const jwtSecret = process.env.JWT_SECRET ?? (isProd ? '' : 'dev-only-change-this-secret-32-chars-minimum');
if (isProd && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
}

export const env = {
  nodeEnv,
  isProd,
  port: parseIntEnv(process.env.PORT, 4000),
  timezone: process.env.APP_TIMEZONE ?? 'Asia/Kolkata',
  appBaseUrl: process.env.APP_BASE_URL ?? 'http://localhost:5173',
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',

  jwtSecret,
  cookieName: process.env.COOKIE_NAME ?? 'hospital_auth_token',
  csrfCookieName: 'hospital_csrf_token',
  cookieSecure: parseBool(process.env.COOKIE_SECURE, isProd),
  cookieSameSite: (process.env.COOKIE_SAME_SITE ?? 'lax') as 'lax' | 'strict' | 'none',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
  jwtRememberExpiresIn: process.env.JWT_REMEMBER_EXPIRES_IN ?? '30d',

  dbDialect,
  dbHost: process.env.DB_HOST ?? '127.0.0.1',
  dbPort: parseIntEnv(process.env.DB_PORT, 3306),
  dbName: process.env.DB_DATABASE ?? 'laravel',
  dbUser: process.env.DB_USERNAME ?? 'root',
  dbPassword: process.env.DB_PASSWORD ?? '',
  dbSsl: parseBool(process.env.DB_SSL, false),
  dbStorage: process.env.DB_STORAGE ?? path.resolve(__dirname, '../../../database/dev.sqlite'),

  defaultOpdGeneralPaidAmount: parseIntEnv(process.env.OPD_GENERAL_PAID_AMOUNT, 10),
  defaultOpdEmergencyPaidAmount: parseIntEnv(process.env.OPD_EMERGENCY_PAID_AMOUNT, 30),
  defaultIpdPaidAmount: parseIntEnv(process.env.IPD_PAID_AMOUNT, 30),

  enableOnlineTransliteration: parseBool(process.env.ENABLE_ONLINE_TRANSLITERATION, true),
  googleTransliterationUrl:
    process.env.GOOGLE_TRANSLITERATION_URL ?? 'https://inputtools.google.com/request',

  pdfChromeExecutablePath: process.env.PDF_CHROME_EXECUTABLE_PATH ?? '',

  assetsDir: path.resolve(__dirname, '../../assets'),
  clientDistDir: path.resolve(__dirname, '../../../client/dist'),

  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: parseIntEnv(process.env.SMTP_PORT, 587),
  smtpSecure: parseBool(process.env.SMTP_SECURE, false),
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  smtpFrom: process.env.SMTP_FROM ?? 'Civil Hospital <no-reply@civilhospital.local>',
};
