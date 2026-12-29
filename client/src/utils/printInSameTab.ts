import { getApiUrl } from '../api/client';

/**
 * Fetches server-rendered printable slip HTML and triggers the browser print dialog
 * inside a hidden iframe on the SAME tab (no new tab or popup window).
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

  const iframe = document.createElement('iframe');
  iframe.id = 'hospital-same-tab-print-frame';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  let finalized = false;
  const finalize = () => {
    if (finalized) return;
    finalized = true;
    // Allow browser to finish spooling before removing iframe & resetting form
    window.setTimeout(() => {
      iframe.remove();
      options.onAfterPrint();
    }, 150);
  };

  await new Promise<void>((resolve, reject) => {
    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          throw new Error('Unable to access print frame.');
        }
        // Attach onafterprint handler (fires on Print or Cancel in modern browsers)
        win.onafterprint = finalize;
        win.focus();
        // Trigger print dialog on the same tab
        win.print();
        // In Chromium, win.print() blocks until dialog closes; fallback ensures cleanup
        window.setTimeout(finalize, 300);
        resolve();
      } catch (err) {
        iframe.remove();
        reject(err);
      }
    };

    iframe.onerror = () => {
      iframe.remove();
      reject(new Error('Failed to render printable slip.'));
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  });
}
