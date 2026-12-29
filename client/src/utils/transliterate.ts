declare global {
  interface Window {
    Sanscript?: {
      t: (text: string, from: string, to: string) => string;
    };
  }
}

const ENABLE_ONLINE =
  ((import.meta.env.VITE_ENABLE_ONLINE_TRANSLITERATION as string | undefined) ?? 'true') !==
  'false';

const GOOGLE_URL =
  (import.meta.env.VITE_GOOGLE_TRANSLITERATION_URL as string | undefined) ??
  'https://inputtools.google.com/request';

export function offlineTransliterateWord(word: string): string {
  try {
    if (window.Sanscript && typeof window.Sanscript.t === 'function') {
      return window.Sanscript.t(word, 'itrans', 'devanagari');
    }
  } catch {
    // Fall through gracefully
  }
  return word;
}

export async function transliterateWord(word: string): Promise<string> {
  if (!ENABLE_ONLINE) {
    return offlineTransliterateWord(word);
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);

  try {
    const url =
      `${GOOGLE_URL}?text=${encodeURIComponent(word)}` +
      '&itc=hi-t-i0-und&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8';
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Online transliteration unavailable');
    const data = (await res.json()) as unknown[];
    if (
      Array.isArray(data) &&
      data[0] === 'SUCCESS' &&
      Array.isArray(data[1]) &&
      Array.isArray((data[1] as unknown[])[0]) &&
      Array.isArray(((data[1] as unknown[])[0] as unknown[])[1]) &&
      (((data[1] as unknown[])[0] as unknown[])[1] as string[]).length > 0
    ) {
      return (((data[1] as unknown[])[0] as unknown[])[1] as string[])[0];
    }
    throw new Error('Unexpected transliteration response');
  } catch {
    return offlineTransliterateWord(word);
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function transliterateTextToHindi(text: string): Promise<string> {
  const tokens = text.split(/(\s+)/);
  const out: string[] = [];

  for (const token of tokens) {
    if (/^[a-zA-Z]+$/.test(token)) {
      out.push(await transliterateWord(token));
    } else {
      out.push(token);
    }
  }

  return out.join('');
}

export function transliterateOfflineToHindi(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\s+/)
    .map((word) => (/^[a-zA-Z]+$/.test(word) ? offlineTransliterateWord(word) : word))
    .join(' ');
}
