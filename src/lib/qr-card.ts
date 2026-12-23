import QRCode from 'qrcode';

/** Generate an inline SVG string for a table's QR URL. */
export async function generateQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 320,
    color: { dark: '#1C1E21', light: '#FBF6EA' },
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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createGoldGradient(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#B88928');
  g.addColorStop(0.35, '#E9CA70');
  g.addColorStop(0.65, '#C89B35');
  g.addColorStop(1, '#9A6F18');
  return g;
}

function drawChefCrownEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, gold: CanvasGradient) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Chef hat puff outline
  ctx.beginPath();
  ctx.moveTo(-28, 12);
  ctx.lineTo(-32, 0);
  ctx.bezierCurveTo(-48, -6, -48, -32, -22, -32);
  ctx.bezierCurveTo(-16, -48, 16, -48, 22, -32);
  ctx.bezierCurveTo(48, -32, 48, -6, 32, 0);
  ctx.lineTo(28, 12);
  ctx.closePath();
  ctx.stroke();

  // Hat band
  ctx.beginPath();
  ctx.moveTo(-28, 12);
  ctx.quadraticCurveTo(0, 18, 28, 12);
  ctx.stroke();

  // Small crown inside hat
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.lineTo(-17, -13);
  ctx.lineTo(-7, -6);
  ctx.lineTo(0, -17);
  ctx.lineTo(7, -6);
  ctx.lineTo(17, -13);
  ctx.lineTo(14, 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBotanicalLeaf(ctx: CanvasRenderingContext2D, gold: CanvasGradient) {
  ctx.save();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';

  // Stem
  ctx.beginPath();
  ctx.moveTo(820, 62);
  ctx.quadraticCurveTo(790, 130, 745, 200);
  ctx.stroke();

  const leaves: Array<[number, number, number, number]> = [
    [795, 98, -0.9, 28],
    [788, 110, 0.3, 26],
    [776, 138, -0.95, 30],
    [770, 150, 0.25, 28],
    [758, 174, -0.9, 26],
    [752, 184, 0.25, 24],
  ];
  for (const [lx, ly, angle, len] of leaves) {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -len * 0.38, len, 0);
    ctx.quadraticCurveTo(len * 0.5, len * 0.38, 0, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawPhoneQrIcon(ctx: CanvasRenderingContext2D, x: number, y: number, gold: CanvasGradient) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = 3.5;

  drawRoundedRectPath(ctx, 0, 0, 64, 102, 10);
  ctx.stroke();

  // Inner screen
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, 7, 13, 50, 72, 4);
  ctx.stroke();

  // Home dot
  ctx.beginPath();
  ctx.arc(32, 93, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Mini QR blocks inside screen
  const bx = 17;
  const by = 32;
  ctx.fillRect(bx, by, 10, 10);
  ctx.fillRect(bx + 20, by, 10, 10);
  ctx.fillRect(bx, by + 20, 10, 10);
  ctx.fillRect(bx + 13, by + 13, 6, 6);
  ctx.fillRect(bx + 22, by + 22, 8, 8);
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, fill: CanvasGradient) {
  const innerR = outerR * 0.44;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFiligreeOrnament(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  gold: CanvasGradient,
  dir: 1 | -1,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, dir);
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Center fleur-de-lis petal
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.quadraticCurveTo(4, -3, 0, 2);
  ctx.quadraticCurveTo(-4, -3, 0, -10);
  ctx.fill();

  // Left & right symmetric scrolls
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(s * 2, 0);
    ctx.bezierCurveTo(s * 10, -8, s * 16, -2, s * 22, 1);
    ctx.bezierCurveTo(s * 28, 3, s * 32, -2, s * 27, -5);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(s * 6, 2);
    ctx.quadraticCurveTo(s * 14, 6, s * 21, 3);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCurvedBottomText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  radius: number,
  totalAngleRad: number,
) {
  const chars = Array.from(text);
  if (chars.length === 0) return;
  const step = chars.length > 1 ? totalAngleRad / (chars.length - 1) : 0;
  const startAngle = Math.PI / 2 + totalAngleRad / 2;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < chars.length; i++) {
    const angle = startAngle - i * step;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle - Math.PI / 2);
    ctx.fillText(chars[i]!, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, gold: CanvasGradient) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 3.5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.bezierCurveTo(-28, -2, -26, -26, -10, -26);
  ctx.bezierCurveTo(-2, -26, 0, -18, 0, -14);
  ctx.bezierCurveTo(0, -18, 2, -26, 10, -26);
  ctx.bezierCurveTo(26, -26, 28, -2, 0, 16);
  ctx.stroke();
  ctx.restore();
}

/**
 * Render a luxury gold-and-black printable QR table card onto an HTML5 Canvas
 * and return its PNG Data URL.
 */
export async function renderLuxuryQrCardDataUrl(opts: {
  url: string;
  tableNumber: number;
  label?: string;
  restaurantName?: string;
}): Promise<string> {
  const width = 900;
  const height = 1220;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const gold = createGoldGradient(ctx, 80, 40, width - 80, height - 40);

  // Dark matte backdrop
  ctx.fillStyle = '#141416';
  ctx.fillRect(0, 0, width, height);

  // Main rounded cream card clipped
  const pad = 34;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  const radius = 56;

  ctx.save();
  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, radius);
  ctx.clip();

  ctx.fillStyle = '#FBF6EA';
  ctx.fillRect(pad, pad, cardW, cardH);

  // Top-right black swoop
  ctx.fillStyle = '#161618';
  ctx.beginPath();
  ctx.moveTo(430, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width, 320);
  ctx.bezierCurveTo(730, 260, 560, 120, 430, 0);
  ctx.closePath();
  ctx.fill();

  // Top-right gold swoop trim
  ctx.strokeStyle = gold;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(426, 0);
  ctx.bezierCurveTo(558, 124, 730, 264, width, 322);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(490, 0);
  ctx.bezierCurveTo(610, 130, 740, 285, width, 380);
  ctx.stroke();

  drawBotanicalLeaf(ctx, gold);

  // Bottom-left black swoop
  ctx.fillStyle = '#161618';
  ctx.beginPath();
  ctx.moveTo(0, 860);
  ctx.bezierCurveTo(175, 920, 385, 1085, 535, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  // Bottom-left gold swoop trim
  ctx.strokeStyle = gold;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 860);
  ctx.bezierCurveTo(175, 920, 385, 1085, 535, height);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 810);
  ctx.bezierCurveTo(195, 895, 420, 1065, 585, height);
  ctx.stroke();

  ctx.restore();

  // Double gold outer border around rounded card
  ctx.strokeStyle = gold;
  ctx.lineWidth = 7;
  drawRoundedRectPath(ctx, pad, pad, cardW, cardH, radius);
  ctx.stroke();

  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, pad + 11, pad + 11, cardW - 22, cardH - 22, radius - 9);
  ctx.stroke();

  // Header brand: Chef Hat + MAA + HOTEL AND RESTAURANT
  drawChefCrownEmblem(ctx, 355, 134, gold);

  ctx.textAlign = 'center';
  ctx.fillStyle = gold;
  ctx.font = '700 84px Georgia, "Times New Roman", serif';
  ctx.fillText('MAA', 355, 226);

  ctx.fillStyle = '#1F1F24';
  ctx.font = '700 29px system-ui, -apple-system, sans-serif';
  const subName = opts.restaurantName ? opts.restaurantName.toUpperCase() : 'HOTEL AND RESTAURANT';
  ctx.fillText(subName, 378, 274);

  if (opts.label?.trim()) {
    ctx.fillStyle = '#9A6F18';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(opts.label.trim().toUpperCase(), 378, 306);
  }

  // Generate high-error-correction QR onto offscreen canvas
  const qrSize = 530;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, opts.url, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: { dark: '#1C1E21', light: '#FBF6EA' },
  });

  const qrX = (width - qrSize) / 2;
  const qrY = 356;
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  // 4 Gold Corner Brackets framing the QR code
  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const bPad = 18;
  const bLen = 46;
  const bR = 14;
  const left = qrX - bPad;
  const right = qrX + qrSize + bPad;
  const top = qrY - bPad;
  const bottom = qrY + qrSize + bPad;

  // Top-left
  ctx.beginPath();
  ctx.moveTo(left, top + bLen);
  ctx.lineTo(left, top + bR);
  ctx.quadraticCurveTo(left, top, left + bR, top);
  ctx.lineTo(left + bLen, top);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(right - bLen, top);
  ctx.lineTo(right - bR, top);
  ctx.quadraticCurveTo(right, top, right, top + bR);
  ctx.lineTo(right, top + bLen);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(left, bottom - bLen);
  ctx.lineTo(left, bottom - bR);
  ctx.quadraticCurveTo(left, bottom, left + bR, bottom);
  ctx.lineTo(left + bLen, bottom);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(right - bLen, bottom);
  ctx.lineTo(right - bR, bottom);
  ctx.quadraticCurveTo(right, bottom, right, bottom - bR);
  ctx.lineTo(right, bottom - bLen);
  ctx.stroke();

  // Center circular reeded-gold & glossy-black TABLE medallion (fits inside H-level 30% error correction)
  const medCx = width / 2;
  const medCy = qrY + qrSize / 2;
  const medR = 92;

  // Soft drop shadow + gold coin base
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR, 0, Math.PI * 2);
  ctx.fillStyle = gold;
  ctx.fill();
  ctx.restore();

  // Reeded / milled coin edge ridges
  ctx.save();
  ctx.strokeStyle = 'rgba(92, 62, 10, 0.45)';
  ctx.lineWidth = 1.4;
  const ridgeCount = 72;
  for (let i = 0; i < ridgeCount; i++) {
    const a = (i * Math.PI * 2) / ridgeCount;
    ctx.beginPath();
    ctx.moveTo(medCx + Math.cos(a) * (medR - 5.5), medCy + Math.sin(a) * (medR - 5.5));
    ctx.lineTo(medCx + Math.cos(a + 0.03) * medR, medCy + Math.sin(a + 0.03) * medR);
    ctx.stroke();
  }
  ctx.restore();

  // Dark groove + inner gold bezel
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 6, 0, Math.PI * 2);
  ctx.fillStyle = '#1D1810';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 8, 0, Math.PI * 2);
  ctx.fillStyle = gold;
  ctx.fill();

  // Glossy black inner coin face
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 11, 0, Math.PI * 2);
  ctx.fillStyle = '#121214';
  ctx.fill();

  // Subtle diagonal glass/enamel sheen on upper-left half
  ctx.save();
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 11, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.beginPath();
  ctx.moveTo(medCx - medR, medCy - medR);
  ctx.lineTo(medCx + medR * 0.45, medCy - medR);
  ctx.lineTo(medCx - medR * 0.45, medCy + medR);
  ctx.lineTo(medCx - medR, medCy + medR);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Outer track gold ring
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 14, 0, Math.PI * 2);
  ctx.stroke();

  // Inner track gold arcs (left & right framing stars and center)
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 28, -Math.PI * 0.34, Math.PI * 0.24);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(medCx, medCy, medR - 28, Math.PI * 0.76, Math.PI * 1.34);
  ctx.stroke();

  // 5 stars along left arc & 5 stars along right arc in the outer track
  const starTrackR = medR - 21;
  const starAnglesRight = [-0.42, -0.21, 0, 0.21, 0.42];
  for (let i = 0; i < starAnglesRight.length; i++) {
    const aR = starAnglesRight[i]!;
    const size = i === 2 ? 4.2 : i === 1 || i === 3 ? 3.5 : 3.0;
    drawStar(ctx, medCx + Math.cos(aR) * starTrackR, medCy + Math.sin(aR) * starTrackR, size, gold);
    const aL = Math.PI - aR;
    drawStar(ctx, medCx + Math.cos(aL) * starTrackR, medCy + Math.sin(aL) * starTrackR, size, gold);
  }

  // Top & bottom filigree ornaments
  drawFiligreeOrnament(ctx, medCx, medCy - 52, gold, 1);
  drawFiligreeOrnament(ctx, medCx, medCy + 42, gold, -1);

  // Medallion center text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F4DF9D';
  ctx.font = '700 18px Georgia, serif';
  ctx.fillText('TABLE', medCx, medCy - 22);

  const paddedNum = String(opts.tableNumber).padStart(2, '0');
  ctx.fillStyle = gold;
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText(paddedNum, medCx, medCy + 22);

  // Curved "SCAN TO EXPLORE MENU" along bottom outer track
  ctx.fillStyle = '#E6C875';
  ctx.font = '700 8.8px system-ui, -apple-system, sans-serif';
  drawCurvedBottomText(ctx, 'SCAN TO EXPLORE MENU', medCx, medCy, medR - 20.5, Math.PI * 0.68);

  // Bottom-left phone icon + "Scan to View Menu"
  drawPhoneQrIcon(ctx, 96, 1018, gold);
  ctx.textAlign = 'left';
  ctx.fillStyle = gold;
  ctx.font = '700 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('Scan to', 182, 1062);
  ctx.fillText('View Menu', 182, 1102);

  // Bottom-right "Thank You!" + gold heart
  ctx.textAlign = 'center';
  ctx.fillStyle = gold;
  ctx.font = 'italic 600 50px Georgia, "Times New Roman", serif';
  ctx.fillText('Thank', 715, 1045);
  ctx.fillText('You!', 715, 1100);
  drawHeart(ctx, 796, 1126, gold);

  return canvas.toDataURL('image/png');
}

/** Render and download a high-resolution printable QR table card (PNG) via HTML5 Canvas. */
export async function downloadPrintableQrCardPng(opts: {
  url: string;
  tableNumber: number;
  label?: string;
  restaurantName?: string;
}): Promise<void> {
  const dataUrl = await renderLuxuryQrCardDataUrl(opts);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `maa-table-${String(opts.tableNumber).padStart(2, '0')}-qr.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
