import QRCode from 'qrcode';

/** Generate an inline SVG string for a table's QR URL. */
export async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    margin: 2,
    width: 320,
    color: { dark: '#0B3948', light: '#FFFFFF' },
  });
}

/** Download the raw QR code as an SVG file. */
export async function downloadQrSvg(url: string, filename: string): Promise<void> {
  const svg = await generateQrSvg(url);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(href);
}

/** Render and download a high-resolution printable QR table card (PNG) via HTML5 Canvas. */
export async function downloadPrintableQrCardPng(opts: {
  url: string;
  tableNumber: number;
  label?: string;
  restaurantName?: string;
}): Promise<void> {
  const width = 900;
  const height = 1180;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  // Background
  ctx.fillStyle = '#FBF7F0';
  ctx.fillRect(0, 0, width, height);

  // Outer border
  ctx.strokeStyle = '#0D6E6E';
  ctx.lineWidth = 10;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Inner subtle border
  ctx.strokeStyle = '#D9CBB8';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  // Header band
  ctx.fillStyle = '#0B3948';
  ctx.fillRect(56, 56, width - 112, 165);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FBF7F0';
  ctx.font = '700 38px Georgia, serif';
  ctx.fillText((opts.restaurantName ?? 'MAA HOTEL & RESTAURANT').toUpperCase(), width / 2, 132);

  ctx.fillStyle = '#BFE3DF';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('ODIA SOUL · OCEAN BREEZE', width / 2, 178);

  // Table title
  ctx.fillStyle = '#0B3948';
  ctx.font = '700 72px Georgia, serif';
  ctx.fillText(`TABLE ${opts.tableNumber}`, width / 2, 315);

  if (opts.label?.trim()) {
    ctx.fillStyle = '#0D6E6E';
    ctx.font = '600 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(opts.label.trim().toUpperCase(), width / 2, 368);
  }

  // Generate QR onto offscreen canvas
  const qrSize = 520;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, opts.url, {
    width: qrSize,
    margin: 2,
    color: { dark: '#0B3948', light: '#FFFFFF' },
  });

  // White QR frame
  const qrX = (width - qrSize) / 2;
  const qrY = opts.label?.trim() ? 410 : 385;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
  ctx.strokeStyle = '#E4D8C8';
  ctx.lineWidth = 3;
  ctx.strokeRect(qrX - 24, qrY - 24, qrSize + 48, qrSize + 48);
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  // Call to action
  const ctaY = qrY + qrSize + 100;
  ctx.fillStyle = '#0D6E6E';
  ctx.font = '700 44px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan to Order', width / 2, ctaY);

  ctx.fillStyle = '#4B5E65';
  ctx.font = '500 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('Open camera · Browse menu · Order directly to your table', width / 2, ctaY + 46);

  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `maa-table-${opts.tableNumber}-qr.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
