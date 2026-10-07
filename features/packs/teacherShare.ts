import QRCode from 'qrcode';

// A QR code for the teacher's link, as an image address, drawn in the browser.
export const makeQrDataUrl = (text: string, width = 320): Promise<string> =>
  QRCode.toDataURL(text, { width, margin: 1, errorCorrectionLevel: 'M' });

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// A one-page handout for the classroom board: the teacher's name, a big QR code, the link and the code.
export type PrintLabels = { heading: string; subtitle: string; scan: string; codeIntro: string; alt: string; credit?: string };

export const buildPrintSheetHtml = ({ name, link, code, qr, labels, lang = 'en' }: {
  name: string;
  link: string;
  code: string;
  qr: string;
  labels: PrintLabels;
  lang?: string;
}) => `<!doctype html>
<html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><title>Ellie - ${escapeHtml(name || 'Ellie')}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center; margin: 0; padding: 48px 32px; color: #111; }
  h1 { font-size: 44px; margin: 0 0 8px; }
  p { font-size: 22px; margin: 6px 0; }
  img { width: 420px; height: 420px; margin: 24px auto; display: block; }
  .link { font-size: 20px; word-break: break-all; }
  .code { font-size: 36px; font-weight: 700; letter-spacing: 6px; margin-top: 18px; }
  .credit { font-size: 15px; color: #777; margin-top: 56px; }
</style></head>
<body>
  <h1>${escapeHtml(labels.heading)}</h1>
  <p>${escapeHtml(labels.subtitle)}</p>
  <img src="${escapeHtml(qr)}" alt="${escapeHtml(labels.alt)}">
  <p>${escapeHtml(labels.scan)}</p>
  <p class="link">${escapeHtml(link)}</p>
  <p>${escapeHtml(labels.codeIntro)}</p>
  <p class="code">${escapeHtml(code)}</p>${labels.credit ? `
  <p class="credit">${escapeHtml(labels.credit)}</p>` : ''}
</body></html>`;

export const openPrintSheet = (html: string) => {
  if (typeof window === 'undefined') return;
  const sheet = window.open('', '_blank');
  if (!sheet) return;
  sheet.document.open();
  sheet.document.write(html);
  sheet.document.close();
  // Wait for the QR image before the print dialog opens.
  sheet.onload = () => sheet.print();
  setTimeout(() => sheet.print(), 600);
};
