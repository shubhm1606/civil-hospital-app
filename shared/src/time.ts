import { APP_TIMEZONE } from './constants.js';

/**
 * Returns YYYY-MM-DD in Asia/Kolkata timezone.
 */
export function getKolkataDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

/**
 * Returns HH:mm:ss (24-hour) in Asia/Kolkata timezone.
 */
export function getKolkataTime24h(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const second = parts.find((p) => p.type === 'second')?.value ?? '00';
  return `${hour === '24' ? '00' : hour}:${minute}:${second}`;
}

/**
 * Returns h:mm:ss AM/PM (12-hour) in Asia/Kolkata timezone.
 */
export function getKolkataTime12h(date: Date = new Date()): string {
  return formatTimeTo12h(getKolkataTime24h(date), true);
}

/**
 * Converts a 24-hour time string (HH:mm or HH:mm:ss) or existing 12-hour string into 24-hour HH:mm:ss.
 */
export function normalizeTimeTo24h(timeValue: string | null | undefined): string | null {
  if (!timeValue) return null;
  const trimmed = timeValue.trim();
  if (!trimmed) return null;

  // Match 12-hour format e.g. 9:05:12 AM / 09:05 PM
  const m12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (m12) {
    let hours = Number(m12[1]);
    const minutes = Number(m12[2]);
    const seconds = Number(m12[3] ?? '0');
    const meridiem = m12[4].toUpperCase();
    if (hours < 1 || hours > 12 || minutes > 59 || seconds > 59) return null;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    if (meridiem === 'PM' && hours !== 12) hours += 12;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  // Match 24-hour format e.g. 09:05 or 14:30:22
  const m24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m24) {
    const hours = Number(m24[1]);
    const minutes = Number(m24[2]);
    const seconds = Number(m24[3] ?? '0');
    if (hours > 23 || minutes > 59 || seconds > 59) return null;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return null;
}

/**
 * Formats a 24-hour time string into 12-hour display (e.g. "02:15 PM" or "2:15:09 PM").
 */
export function formatTimeTo12h(
  timeValue: string | null | undefined,
  includeSeconds = true
): string {
  const t24 = normalizeTimeTo24h(timeValue);
  if (!t24) return timeValue ? String(timeValue) : '';
  const [hStr, mStr, sStr] = t24.split(':');
  const hNum = Number(hStr);
  const ampm = hNum >= 12 ? 'PM' : 'AM';
  const h12 = hNum % 12 || 12;
  if (includeSeconds) {
    return `${String(h12).padStart(2, '0')}:${mStr}:${sStr} ${ampm}`;
  }
  return `${String(h12).padStart(2, '0')}:${mStr} ${ampm}`;
}
