import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

let cachedAssets: {
  logo1: string;
  logo2: string;
  rxImg: string;
  devanagariFontBase64: string;
} | null = null;

function readBase64DataUri(filePath: string, mime: string): string {
  if (!fs.existsSync(filePath)) return '';
  return `data:${mime};base64,${fs.readFileSync(filePath).toString('base64')}`;
}

export function getPdfAssets() {
  if (cachedAssets) return cachedAssets;

  const imgDir = path.join(env.assetsDir, 'img');
  const fontsDir = path.join(env.assetsDir, 'fonts');

  cachedAssets = {
    logo1: readBase64DataUri(path.join(imgDir, 'opd_ipd_logo.jpg'), 'image/jpeg'),
    logo2: readBase64DataUri(path.join(imgDir, 'second_logo.jpeg'), 'image/jpeg'),
    rxImg: readBase64DataUri(path.join(imgDir, 'aaaa.jpg'), 'image/jpeg'),
    devanagariFontBase64: fs.existsSync(path.join(fontsDir, 'NotoSansDevanagari-Regular.ttf'))
      ? fs.readFileSync(path.join(fontsDir, 'NotoSansDevanagari-Regular.ttf')).toString('base64')
      : '',
  };
  return cachedAssets;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getDevanagariFontFaceCss(): string {
  const { devanagariFontBase64 } = getPdfAssets();
  if (!devanagariFontBase64) return '';
  return `
    @font-face {
      font-family: 'NotoSansDevanagariLocal';
      src: url('data:font/ttf;base64,${devanagariFontBase64}') format('truetype');
      font-weight: 400;
      font-style: normal;
    }
    @font-face {
      font-family: 'NotoSansDevanagariLocal';
      src: url('data:font/ttf;base64,${devanagariFontBase64}') format('truetype');
      font-weight: 700;
      font-style: normal;
    }
  `;
}
