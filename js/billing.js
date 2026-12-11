/**
 * Billing calculation engine & WhatsApp message generator
 * for ShopeeFood Group Orders.
 */
(function (global) {
  'use strict';

  function formatRupiah(amount) {
    const num = Math.round(Number(amount) || 0);
    const sign = num < 0 ? '-' : '';
    return sign + 'Rp' + Math.abs(num).toLocaleString('id-ID');
  }

  function formatRupiahExact(amount) {
    const num = Number(amount) || 0;
    const sign = num < 0 ? '-' : '';
    return (
      sign +
      'Rp' +
      Math.abs(num).toLocaleString('id-ID', {
        minimumFractionDigits: num % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2,
      })
    );
  }

  function formatPercent(ratio) {
    const pct = ratio * 100;
    if (Math.abs(pct - Math.round(pct)) < 0.05) {
      return Math.round(pct) + '%';
    }
    return pct.toFixed(1).replace('.', ',') + '%';
  }

  function roundUp(value, step) {
    if (!step || step <= 0) return Math.round(value);
    return Math.ceil((value - 1e-9) / step) * step;
  }

  /**
   * Compute full group breakdown from raw group state.
   */
  function calculateGroup(group) {
    const items = Array.isArray(group.items) ? group.items : [];
    const discountGroup = Math.max(0, Number(group.discountGroup) || 0);
    const discountVoucher = Math.max(0, Number(group.discountVoucher) || 0);
    const discountOther = Math.max(0, Number(group.discountOther) || 0);
    const deliveryFee = Math.max(0, Number(group.deliveryFee) || 0);
    const serviceFee = Math.max(0, Number(group.serviceFee) || 0);
    const otherFee = Math.max(0, Number(group.otherFee) || 0);
    const feeSplitMode = group.feeSplitMode || 'main_portion'; // 'main_portion' | 'per_person' | 'proportional'
    const roundingStep = Number(group.roundingStep ?? 100);

    const totalOriginal = items.reduce(
      (sum, it) => sum + (Number(it.price) || 0) * Math.max(1, Number(it.qty) || 1),
      0
    );
    const totalDiscount = discountGroup + discountVoucher + discountOther;
    const totalFees = deliveryFee + serviceFee + otherFee;
    const foodAfterDiscount = Math.max(0, totalOriginal - totalDiscount);
    const exactGrandTotal = foodAfterDiscount + totalFees;

    const discountRatio = totalOriginal > 0 ? Math.min(1, totalDiscount / totalOriginal) : 0;
    const payRatio = totalOriginal > 0 ? foodAfterDiscount / totalOriginal : 1;

    // Count main portions & distinct buyers
    const mainPortionCount = items.reduce(
      (sum, it) => sum + (it.isExtra ? 0 : Math.max(1, Number(it.qty) || 1)),
      0
    );
    const totalItemQty = items.reduce((sum, it) => sum + Math.max(1, Number(it.qty) || 1), 0);

    const buyerSetMain = new Set();
    const buyerSetAll = new Set();
    items.forEach((it) => {
      const buyer = (it.buyer || 'Tanpa Nama').trim();
      buyerSetAll.add(buyer);
      if (!it.isExtra) buyerSetMain.add(buyer);
    });
    const feeBuyerCount = buyerSetMain.size > 0 ? buyerSetMain.size : buyerSetAll.size;

    const feePerMainPortion =
      mainPortionCount > 0 ? totalFees / mainPortionCount : totalItemQty > 0 ? totalFees / totalItemQty : 0;
    const feePerPerson = feeBuyerCount > 0 ? totalFees / feeBuyerCount : 0;

    // Group items by (menuKey) for menu summary table
    // menuKey distinguishes menu name + label + original unit price + isExtra
    const menuMap = new Map();
    const enrichedItems = items.map((it) => {
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitOriginal = Math.max(0, Number(it.price) || 0);
      const unitAfterDiscount = unitOriginal * payRatio;

      let unitFee = 0;
      if (feeSplitMode === 'main_portion') {
        if (!it.isExtra) {
          unitFee = feePerMainPortion;
        } else if (mainPortionCount === 0) {
          unitFee = feePerMainPortion;
        }
      } else if (feeSplitMode === 'proportional') {
        unitFee = totalOriginal > 0 ? (unitOriginal / totalOriginal) * totalFees : 0;
      }
      // For 'per_person', fee is added at person level (unitFee = 0)

      const unitExact = unitAfterDiscount + unitFee;
      const unitRounded = roundUp(unitExact, roundingStep);

      const displayName = it.label && it.label.trim()
        ? `${it.menu.trim()} (${it.label.trim()})`
        : (it.menu || 'Menu').trim();
      const menuKey = `${displayName}__${unitOriginal}__${it.isExtra ? '1' : '0'}`;

      if (!menuMap.has(menuKey)) {
        menuMap.set(menuKey, {
          key: menuKey,
          displayName,
          menu: (it.menu || 'Menu').trim(),
          label: (it.label || '').trim(),
          isExtra: Boolean(it.isExtra),
          qty: 0,
          unitOriginal,
          unitAfterDiscount,
          unitFee,
          unitExact,
          unitRounded,
        });
      }
      menuMap.get(menuKey).qty += qty;

      return {
        ...it,
        buyer: (it.buyer || 'Tanpa Nama').trim(),
        displayName,
        qty,
        unitOriginal,
        unitAfterDiscount,
        unitFee,
        unitExact,
        unitRounded,
        lineExact: unitExact * qty,
        lineRounded: unitRounded * qty,
      };
    });

    const menuSummary = Array.from(menuMap.values()).sort((a, b) => {
      if (a.isExtra !== b.isExtra) return a.isExtra ? 1 : -1;
      return b.qty - a.qty || b.unitOriginal - a.unitOriginal;
    });

    // Aggregate per person
    const personMap = new Map();
    enrichedItems.forEach((it) => {
      if (!personMap.has(it.buyer)) {
        personMap.set(it.buyer, {
          buyer: it.buyer,
          isHost: Boolean(
            group.host && it.buyer.toLowerCase() === group.host.trim().toLowerCase()
          ),
          items: [],
          mainQty: 0,
          extraQty: 0,
          foodExact: 0,
          feeExact: 0,
          totalExact: 0,
          totalRounded: 0,
        });
      }
      const p = personMap.get(it.buyer);
      p.items.push(it);
      if (it.isExtra) {
        p.extraQty += it.qty;
      } else {
        p.mainQty += it.qty;
      }
      p.foodExact += it.unitAfterDiscount * it.qty;
      if (feeSplitMode !== 'per_person') {
        p.feeExact += it.unitFee * it.qty;
        p.totalExact += it.lineExact;
        p.totalRounded += it.lineRounded;
      }
    });

    if (feeSplitMode === 'per_person') {
      personMap.forEach((p) => {
        const getsFee = p.mainQty > 0 || buyerSetMain.size === 0;
        p.feeExact = getsFee ? feePerPerson : 0;
        p.totalExact = p.foodExact + p.feeExact;
        p.totalRounded = roundUp(p.totalExact, roundingStep);
      });
    }

    const personSummary = Array.from(personMap.values()).sort((a, b) => {
      return b.totalRounded - a.totalRounded || a.buyer.localeCompare(b.buyer);
    });

    const totalCollected = personSummary.reduce((sum, p) => sum + p.totalRounded, 0);
    const roundingSurplus = totalCollected - exactGrandTotal;

    return {
      totalOriginal,
      totalDiscount,
      discountGroup,
      discountVoucher,
      discountOther,
      discountRatio,
      payRatio,
      foodAfterDiscount,
      deliveryFee,
      serviceFee,
      otherFee,
      totalFees,
      exactGrandTotal,
      totalCollected,
      roundingSurplus,
      mainPortionCount,
      totalItemQty,
      feeBuyerCount,
      feePerMainPortion,
      feePerPerson,
      feeSplitMode,
      roundingStep,
      menuSummary,
      personSummary,
      enrichedItems,
    };
  }

  function formatPersonPortionBadge(person) {
    const parts = [];
    if (person.mainQty > 0) {
      parts.push(`${person.mainQty} porsi`);
    }
    if (person.extraQty > 0) {
      if (person.extraQty === 1 && person.items.filter((i) => i.isExtra).length === 1) {
        const extraItem = person.items.find((i) => i.isExtra);
        const shortName = extraItem.menu.split(' ').slice(0, 2).join(' ').toLowerCase();
        parts.push(shortName);
      } else {
        parts.push(`${person.extraQty} ekstra`);
      }
    }
    return parts.join(' + ') || '1 item';
  }

  /**
   * Generate ready-to-paste WhatsApp chat text for a single group.
   * Deliberately omits bank account / e-wallet details per user privacy preference.
   */
  function generateWhatsAppText(group, calc, options) {
    const opts = Object.assign(
      {
        includeMenuBreakdown: true,
        includePaymentStatus: false,
        includeNotes: true,
        paymentMap: {},
      },
      options || {}
    );

    const resto = (group.restaurant || 'Pesanan').trim();
    const groupLabel = (group.name || 'Group 1').trim();
    const lines = [];

    lines.push(`Halo semuanya, ini rincian tagihan *${resto}* (${groupLabel}) per porsi yaa:`);
    lines.push('');

    if (opts.includeMenuBreakdown && calc.menuSummary.length > 0) {
      lines.push('🍽️ *Rincian per Porsi/Menu:*');
      calc.menuSummary.forEach((m) => {
        const suffix = m.qty > 1 ? ' / porsi' : '';
        lines.push(`• ${m.displayName}: ${formatRupiah(m.unitRounded)}${suffix}`);
      });
      lines.push('');
    }

    if (calc.personSummary.length > 0) {
      lines.push('👥 *Tagihan per Orang:*');
      calc.personSummary.forEach((p) => {
        const badge = formatPersonPortionBadge(p);
        const isPaid = Boolean(opts.paymentMap[p.buyer]);
        const statusIcon = opts.includePaymentStatus
          ? p.isHost
            ? ' (Host)'
            : isPaid
            ? ' ✅'
            : ' ⏳'
          : '';
        lines.push(`• ${p.buyer} (${badge}): *${formatRupiah(p.totalRounded)}*${statusIcon}`);
      });
      lines.push('');
    }

    if (opts.includeNotes) {
      lines.push('📝 *Catatan:*');

      // Discount note
      if (calc.totalDiscount > 0) {
        const discParts = [];
        if (calc.discountGroup > 0) discParts.push('Group Order');
        if (calc.discountVoucher > 0) discParts.push('Voucher');
        if (calc.discountOther > 0) discParts.push('Lainnya');
        const discSource = discParts.length > 0 ? ` (${discParts.join(' + ')})` : '';
        lines.push(`• Diskon makanan total ${formatPercent(calc.discountRatio)}${discSource}`);
      }

      // Fee note
      const feeDetails = [];
      feeDetails.push(`Ongkir ${formatRupiah(calc.deliveryFee)}`);
      if (calc.serviceFee > 0) feeDetails.push(`biaya layanan ${formatRupiah(calc.serviceFee)}`);
      if (calc.otherFee > 0) feeDetails.push(`biaya lain ${formatRupiah(calc.otherFee)}`);

      if (calc.totalFees > 0) {
        if (calc.feeSplitMode === 'main_portion') {
          lines.push(
            `• ${feeDetails.join(', ')} dibagi rata ${calc.mainPortionCount} porsi makan utama (+${formatRupiah(calc.feePerMainPortion)}/porsi)`
          );
        } else if (calc.feeSplitMode === 'per_person') {
          lines.push(
            `• ${feeDetails.join(', ')} dibagi rata ${calc.feeBuyerCount} orang (+${formatRupiah(calc.feePerPerson)}/orang)`
          );
        } else {
          lines.push(`• ${feeDetails.join(', ')} dibagi proporsional sesuai harga`);
        }
      } else {
        lines.push(`• ${feeDetails.join(', ')}`);
      }

      // Total note (without mentioning rounding details)
      lines.push(`• Total transaksi: ${formatRupiah(calc.exactGrandTotal)}`);
      lines.push('');
    }

    const hostName = (group.host || '').trim();
    if (hostName) {
      lines.push(`Bisa langsung transfer ke *${hostName}* ya. Kalo sudah transfer, kabarin. Makasih! 🙏`);
    } else {
      lines.push('Kalo sudah transfer, kabarin ya. Makasih! 🙏');
    }

    return lines.join('\n');
  }

  function generateAllGroupsWhatsAppText(groups, options) {
    return groups
      .map((g) => {
        const calc = calculateGroup(g);
        return generateWhatsAppText(g, calc, {
          ...options,
          paymentMap: g.paymentStatus || {},
        });
      })
      .join('\n\n━━━━━━━━━━━━━━━\n\n');
  }

  global.BillingEngine = {
    formatRupiah,
    formatRupiahExact,
    formatPercent,
    roundUp,
    calculateGroup,
    formatPersonPortionBadge,
    generateWhatsAppText,
    generateAllGroupsWhatsAppText,
  };
})(window);
