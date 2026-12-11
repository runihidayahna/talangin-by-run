/**
 * Pure HTML5 Canvas thermal receipt generator (2x Retina PNG)
 * for Talangin. Groups items cleanly per user -> per menu with strict text wrapping.
 */
(function (global) {
  'use strict';

  const { formatRupiah, formatPercent } = window.BillingEngine;

  const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatReceiptDate(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (isNaN(d.getTime())) return '';
    return `${DAYS_ID[d.getDay()]}, ${d.getDate()}-${MONTHS_EN[d.getMonth()]}-${d.getFullYear()}`;
  }

  function wrapText(ctx, text, maxWidth) {
    const rawWords = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';

    for (const w of rawWords) {
      const test = current ? current + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.length > 0 ? lines : [''];
  }

  function renderReceiptCanvas(group, calc, options) {
    const opts = Object.assign({ showPaidStatus: false }, options || {});
    const scale = 2;
    const width = 440;
    const padX = 24;
    const contentW = width - padX * 2;

    const fontMonoBold = '700 12.5px "JetBrains Mono", Consolas, "Courier New", monospace';
    const fontMonoReg = '400 11.5px "JetBrains Mono", Consolas, "Courier New", monospace';
    const fontPerson = '700 13px "Plus Jakarta Sans", -apple-system, "Segoe UI", sans-serif';
    const fontItem = '400 11.5px "Plus Jakarta Sans", -apple-system, "Segoe UI", sans-serif';
    const fontSummary = '400 12px "Plus Jakarta Sans", -apple-system, "Segoe UI", sans-serif';
    const fontSummaryBold = '700 12px "Plus Jakarta Sans", -apple-system, "Segoe UI", sans-serif';

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');

    const rows = [];
    const pushSpace = (h) => rows.push({ type: 'space', h });
    const pushDash = () => rows.push({ type: 'dash', h: 16 });
    const pushCenterWrapped = (text, font, color, lineH) => {
      mctx.font = font;
      const lines = wrapText(mctx, text, contentW);
      lines.forEach((line) => {
        rows.push({ type: 'center', text: line, font, color: color || '#1c1917', h: lineH || 18 });
      });
    };
    const pushPairWrapped = (left, right, cfg) => {
      const c = cfg || {};
      const indent = c.indent || 0;
      const lFont = c.leftFont || fontSummary;
      const rFont = c.rightFont || fontMonoReg;
      const strikeText = c.strikeRight || '';
      const strikeFont = '400 10px "JetBrains Mono", Consolas, "Courier New", monospace';
      const lineH = c.h || 18;

      mctx.font = rFont;
      const rightW = right ? mctx.measureText(right).width : 0;
      mctx.font = strikeFont;
      const strikeW = strikeText ? mctx.measureText(strikeText).width + 6 : 0;
      const totalRightW = rightW + strikeW;
      const maxLeftW = Math.max(80, contentW - indent - totalRightW - (totalRightW > 0 ? 12 : 0));

      mctx.font = lFont;
      const leftLines = wrapText(mctx, left, maxLeftW);
      leftLines.forEach((line, idx) => {
        rows.push({
          type: 'pair',
          left: line,
          right: idx === 0 ? right : '',
          strikeRight: idx === 0 ? strikeText : '',
          strikeFont,
          leftFont: lFont,
          rightFont: rFont,
          leftColor: c.leftColor || '#1c1917',
          rightColor: c.rightColor || '#1c1917',
          indent,
          h: lineH,
        });
      });
    };

    const resto = (group.restaurant || opts.fallbackTitle || 'Makan Siang Bareng').trim();
    const grpName = (group.name || 'group 1').trim().toLowerCase();
    const hostName = (group.host || '').trim();
    const hostText = hostName ? `host: ${hostName}` : '';
    const dateStr = formatReceiptDate(opts.date);

    pushSpace(22);
    pushCenterWrapped('Talangin by run!', '800 12px "Plus Jakarta Sans", sans-serif', '#ee4d2d', 17);
    pushCenterWrapped(resto, '800 17px "Plus Jakarta Sans", sans-serif', '#1c1917', 23);
    pushCenterWrapped(
      [grpName, hostText, dateStr].filter(Boolean).join(' | '),
      '500 11px "Plus Jakarta Sans", sans-serif',
      '#67615a',
      16
    );
    pushDash();

    // Per-User -> Per-Menu section
    pushPairWrapped('RINCIAN PER ORANG', 'BAYAR', {
      leftFont: '700 10.5px "Plus Jakarta Sans", sans-serif',
      rightFont: '700 10.5px "Plus Jakarta Sans", sans-serif',
      leftColor: '#67615a',
      rightColor: '#67615a',
      h: 18,
    });
    pushSpace(4);

    const payMap = group.paymentStatus || {};
    calc.personSummary.forEach((p, pIdx) => {
      const isPaid = Boolean(payMap[p.buyer]);
      const paidTag = opts.showPaidStatus && isPaid ? ' [LUNAS]' : '';
      const hostTag = p.isHost ? ' (Host)' : '';

      pushPairWrapped(`${p.buyer}${hostTag}${paidTag}`, formatRupiah(p.totalRounded), {
        leftFont: fontPerson,
        rightFont: fontMonoBold,
        leftColor: opts.showPaidStatus && isPaid ? '#15803d' : '#1c1917',
        rightColor: opts.showPaidStatus && isPaid ? '#15803d' : '#1c1917',
        h: 19,
      });

      p.items.forEach((it) => {
        const extraTag = it.isExtra ? ' • Ekstra' : '';
        const itemLabel = `${it.qty}x ${it.displayName}${extraTag}`;
        const origTotal = it.unitOriginal * it.qty;
        pushPairWrapped(itemLabel, formatRupiah(it.lineRounded), {
          strikeRight: origTotal > it.lineRounded ? formatRupiah(origTotal) : '',
          leftFont: fontItem,
          rightFont: fontMonoReg,
          leftColor: '#57534e',
          rightColor: '#57534e',
          indent: 12,
          h: 16,
        });
      });

      if (pIdx < calc.personSummary.length - 1) {
        pushSpace(8);
      }
    });

    pushDash();

    // Discount & Fee Summary
    pushPairWrapped(`Subtotal Asli (${calc.totalItemQty} item)`, formatRupiah(calc.totalOriginal), {
      leftFont: fontSummary,
      rightFont: fontMonoReg,
    });
    if (calc.discountGroup > 0) {
      pushPairWrapped('Diskon Group Order', '-' + formatRupiah(calc.discountGroup), {
        leftFont: fontSummary,
        rightFont: fontMonoReg,
        leftColor: '#15803d',
        rightColor: '#15803d',
      });
    }
    if (calc.discountVoucher > 0) {
      pushPairWrapped('Voucher Diskon', '-' + formatRupiah(calc.discountVoucher), {
        leftFont: fontSummary,
        rightFont: fontMonoReg,
        leftColor: '#15803d',
        rightColor: '#15803d',
      });
    }
    if (calc.discountOther > 0) {
      pushPairWrapped('Diskon Lainnya', '-' + formatRupiah(calc.discountOther), {
        leftFont: fontSummary,
        rightFont: fontMonoReg,
        leftColor: '#15803d',
        rightColor: '#15803d',
      });
    }
    if (calc.totalDiscount > 0) {
      pushPairWrapped(
        `Total Hemat (${formatPercent(calc.discountRatio)})`,
        '-' + formatRupiah(calc.totalDiscount),
        {
          leftFont: fontSummaryBold,
          rightFont: fontMonoBold,
          leftColor: '#15803d',
          rightColor: '#15803d',
        }
      );
    }

    pushPairWrapped('Ongkir', formatRupiah(calc.deliveryFee), {
      leftFont: fontSummary,
      rightFont: fontMonoReg,
    });
    if (calc.serviceFee > 0) {
      pushPairWrapped('Biaya Layanan', '+' + formatRupiah(calc.serviceFee), {
        leftFont: fontSummary,
        rightFont: fontMonoReg,
      });
    }
    if (calc.otherFee > 0) {
      pushPairWrapped('Biaya Lain', '+' + formatRupiah(calc.otherFee), {
        leftFont: fontSummary,
        rightFont: fontMonoReg,
      });
    }

    pushDash();
    pushPairWrapped('TOTAL BAYAR', formatRupiah(calc.exactGrandTotal), {
      leftFont: '800 13.5px "Plus Jakarta Sans", sans-serif',
      rightFont: '700 14.5px "JetBrains Mono", Consolas, monospace',
      h: 22,
    });

    pushDash();
    const footerMain = hostName
      ? `Yuk transfer ke ${hostName} (yang nalangin) 🙌`
      : 'Yuk transfer ke yang nalangin 🙌';
    pushCenterWrapped(footerMain, '700 11.5px "Plus Jakarta Sans", sans-serif', '#1c1917', 18);
    pushCenterWrapped(
      'Info rekening dikirim terpisah di WA • Sudah transfer, kabarin ya!',
      '400 10px "Plus Jakarta Sans", sans-serif',
      '#78716c',
      15
    );
    pushSpace(22);

    const totalHeight = rows.reduce((sum, r) => sum + r.h, 0);

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = totalHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalHeight);

    ctx.fillStyle = '#ee4d2d';
    ctx.fillRect(0, 0, width, 5);

    let y = 0;
    for (const r of rows) {
      if (r.type === 'space') {
        y += r.h;
        continue;
      }
      if (r.type === 'dash') {
        const lineY = y + r.h / 2;
        ctx.save();
        ctx.strokeStyle = '#d6d3d1';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(padX, lineY);
        ctx.lineTo(width - padX, lineY);
        ctx.stroke();
        ctx.restore();
        y += r.h;
        continue;
      }
      if (r.type === 'center') {
        ctx.font = r.font;
        ctx.fillStyle = r.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.text, width / 2, y + r.h / 2);
        y += r.h;
        continue;
      }
      if (r.type === 'pair') {
        const midY = y + r.h / 2;
        ctx.textBaseline = 'middle';
        if (r.left) {
          ctx.font = r.leftFont;
          ctx.fillStyle = r.leftColor;
          ctx.textAlign = 'left';
          ctx.fillText(r.left, padX + (r.indent || 0), midY);
        }
        let rightW = 0;
        if (r.right) {
          ctx.font = r.rightFont;
          ctx.fillStyle = r.rightColor;
          ctx.textAlign = 'right';
          ctx.fillText(r.right, width - padX, midY);
          rightW = ctx.measureText(r.right).width;
        }
        if (r.strikeRight) {
          ctx.font = r.strikeFont;
          ctx.fillStyle = '#a8a29e';
          ctx.textAlign = 'right';
          const strikeEndX = width - padX - rightW - 6;
          ctx.fillText(r.strikeRight, strikeEndX, midY);
          const sw = ctx.measureText(r.strikeRight).width;
          ctx.save();
          ctx.strokeStyle = '#a8a29e';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(strikeEndX - sw, midY);
          ctx.lineTo(strikeEndX, midY);
          ctx.stroke();
          ctx.restore();
        }
        y += r.h;
      }
    }

    const zigW = 12;
    const zigH = 6;
    ctx.fillStyle = '#efeae4';
    ctx.beginPath();
    ctx.moveTo(0, totalHeight);
    for (let x = 0; x < width; x += zigW) {
      ctx.lineTo(x + zigW / 2, totalHeight - zigH);
      ctx.lineTo(x + zigW, totalHeight);
    }
    ctx.closePath();
    ctx.fill();

    return canvas;
  }

  function downloadReceiptPng(group, calc, options) {
    const canvas = renderReceiptCanvas(group, calc, options);
    const slug = (group.restaurant || 'struk-talangin')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `talangin-${slug || 'struk'}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  async function copyReceiptImage(group, calc, options) {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      throw new Error('Browser tidak mendukung copy gambar langsung. Gunakan tombol PNG.');
    }
    const canvas = renderReceiptCanvas(group, calc, options);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Gagal membuat gambar struk.');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  }

  global.ReceiptGenerator = {
    formatReceiptDate,
    renderReceiptCanvas,
    downloadReceiptPng,
    copyReceiptImage,
  };
})(window);
