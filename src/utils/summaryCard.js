export function downloadSummaryCard({ analytics, customNames, tripTitle, dateRange }) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#020617');
  bg.addColorStop(0.55, '#0f172a');
  bg.addColorStop(1, '#4c0519');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(180, 180, 20, 180, 180, 360);
  glow1.addColorStop(0, 'rgba(225, 29, 72, 0.24)');
  glow1.addColorStop(1, 'rgba(225, 29, 72, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  ctx.fillStyle = '#fb7185';
  ctx.font = '700 30px Cairo, sans-serif';
  ctx.fillText('مسارك ستوديو • ملخص سفراتي', W - 70, 105);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 58px Cairo, sans-serif';
  ctx.fillText(tripTitle || 'سفراتي على الخريطة', W - 70, 185);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 26px Cairo, sans-serif';
  ctx.fillText(dateRange || '', W - 70, 238);

  const cards = [
    { label: 'إجمالي المسافة', value: `${analytics.totalKm.toLocaleString('en-US')} km`, accent: '#ef4444' },
    { label: 'الأيام النشطة', value: `${analytics.activeDays} يوم`, accent: '#38bdf8' },
    { label: 'الزيارات المسجلة', value: `${analytics.totalVisits} زيارة`, accent: '#f59e0b' },
    { label: 'متوسط المسافة اليومية', value: `${analytics.avgDailyKm} km`, accent: '#10b981' },
  ];

  const cardW = 450;
  const cardH = 175;
  cards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = col === 0 ? W - 70 - cardW : 70;
    const y = 290 + row * (cardH + 28);

    drawRoundRect(ctx, x, y, cardW, cardH, 28, 'rgba(15, 23, 42, 0.8)', 'rgba(148, 163, 184, 0.18)');
    ctx.fillStyle = c.accent;
    ctx.fillRect(x + cardW - 10, y + 32, 6, cardH - 64);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 24px Cairo, sans-serif';
    ctx.fillText(c.label, x + cardW - 34, y + 65);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px Cairo, sans-serif';
    ctx.fillText(c.value, x + cardW - 34, y + 135);
  });

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 36px Cairo, sans-serif';
  ctx.fillText('أكثر المناطق التي زرتها', W - 70, 745);

  const top5 = (analytics.topPlaces || []).slice(0, 5);
  top5.forEach((place, idx) => {
    const y = 785 + idx * 88;
    drawRoundRect(ctx, 70, y, W - 140, 72, 20, 'rgba(15, 23, 42, 0.72)', 'rgba(148, 163, 184, 0.16)');

    const label = customNames[place.id] || place.resolvedName || place.defaultName;
    ctx.fillStyle = '#fb7185';
    ctx.font = '900 28px Cairo, sans-serif';
    ctx.fillText(`#${idx + 1}`, W - 98, y + 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 26px Cairo, sans-serif';
    ctx.fillText(label.slice(0, 34), W - 165, y + 46);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 24px Cairo, sans-serif';
    ctx.fillText(`${place.visits} زيارة • ${place.totalHours} س`, 100, y + 46);
    ctx.textAlign = 'right';
  });

  ctx.fillStyle = '#64748b';
  ctx.font = '600 24px Cairo, sans-serif';
  ctx.fillText(
    `أنشط يوم: ${analytics.peakWeekday}  •  ساعة الذروة: ${String(analytics.peakHour).padStart(2, '0')}:00`,
    W - 70,
    H - 70
  );

  const link = document.createElement('a');
  link.download = `masarak-summary-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

function drawRoundRect(ctx, x, y, w, h, r, fill, stroke) {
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
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
