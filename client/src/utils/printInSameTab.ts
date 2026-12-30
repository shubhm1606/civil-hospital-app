import { getApiUrl } from '../api/client';

async function waitForPrintAssets(win: Window): Promise<void> {
  const doc = win.document;

  // Ensure embedded base64 @font-face (Devanagari / serif) is fully decoded before printing
  try {
    if ('fonts' in doc && doc.fonts?.ready) {
      await Promise.race([
        doc.fonts.ready,
        new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
      ]);
    }
  } catch {
    // ignore font readiness errors
  }

  // Ensure all images (logos / Rx symbol) are loaded and decoded
  const imgs = Array.from(doc.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        window.setTimeout(done, 2000);
      });
    })
  );

  // Give layout engine 2 animation frames to settle flex heights at full A4 width
  await new Promise<void>((resolve) => {
    win.requestAnimationFrame(() => {
      win.requestAnimationFrame(() => resolve());
    });
  });
}

/**
 * Fetches server-rendered printable slip HTML and triggers the browser print dialog
 * inside an offscreen full-A4 iframe on the SAME tab (no new tab or popup window).
 * Runs `onAfterPrint` exactly once after the print dialog closes.
 */
export async function printHtmlInSameTab(options: {
  apiPath: string;
  onAfterPrint: () => void;
}): Promise<void> {
  const response = await fetch(getApiUrl(options.apiPath), {
    method: 'GET',
    credentials: 'include',
  });

  if (!response.ok) {
    throw new Error(
      response.status === 404
        ? 'Record not found for printing.'
        : `Failed to load printable slip (${response.status}).`
    );
  }

  const html = await response.text();

  // Remove any stale print iframe
  const existing = document.getElementById('hospital-same-tab-print-frame');
  if (existing) {
    existing.remove();
  }

  // Offscreen full A4 dimensions ensure exact flex layout & margins (unlike width:0/height:0)
  const iframe = document.createElement('iframe');
  iframe.id = 'hospital-same-tab-print-frame';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '210mm';
  iframe.style.height = '297mm';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  let finalized = false;
  const finalize = () => {
    if (finalized) return;
    finalized = true;
    // Allow browser to finish spooling before removing iframe & resetting form
    window.setTimeout(() => {
      iframe.remove();
      options.onAfterPrint();
    }, 200);
  };

  await new Promise<void>((resolve, reject) => {
    iframe.onload = () => {
      void (async () => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            throw new Error('Unable to access print frame.');
          }
          await waitForPrintAssets(win);
          win.onafterprint = finalize;
          win.focus();
          win.print();
          // Fallback ensures cleanup even if a browser doesn't fire onafterprint reliably
          window.setTimeout(finalize, 800);
          resolve();
        } catch (err) {
          iframe.remove();
          reject(err);
        }
      })();
    };

    iframe.onerror = () => {
      iframe.remove();
      reject(new Error('Failed to render printable slip.'));
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}
