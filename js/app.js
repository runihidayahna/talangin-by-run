/**
 * Main UI controller for Patungan ShopeeFood web app.
 */
(function () {
  'use strict';

  const {
    formatRupiah,
    formatRupiahExact,
    formatPercent,
    calculateGroup,
    formatPersonPortionBadge,
    generateWhatsAppText,
    generateAllGroupsWhatsAppText,
  } = window.BillingEngine;
  const { AVAILABLE_MODELS, scanScreenshots } = window.GeminiScanner;
  const Storage = window.AppStorage;
  const Receipt = window.ReceiptGenerator;
  const Themes = window.ThemeEngine;

  const POCKET_GROUPS = [
    { label: 'Bank', items: ['Mandiri', 'SeaBank'] },
    { label: 'E-Wallet', items: ['GoPay', 'SPay'] },
    { label: 'Tunai', items: ['Cash'] },
  ];

  const POCKET_META = {
    Mandiri: {
      cls: 'pocket-mandiri',
      bg: '#1e3a8a',
      svg: '<svg viewBox="0 0 16 16" fill="none"><path d="M2 10.5C5 7 9.5 6.5 14 4.5" stroke="#facc15" stroke-width="2.4" stroke-linecap="round"/><path d="M2 12.5C5.5 9.8 9.5 9.2 14 7.5" stroke="#fde047" stroke-width="1.4" stroke-linecap="round"/></svg>',
    },
    SeaBank: {
      cls: 'pocket-seabank',
      bg: '#f97316',
      svg: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 10c1.5-2.5 3.5-2.5 5 0s3.5 2.5 5 0" stroke="#fff" stroke-width="2" stroke-linecap="round"/><path d="M3 6.5c1.5-2 3.5-2 5 0s3.5 2 5 0" stroke="#ffedd5" stroke-width="1.5" stroke-linecap="round"/></svg>',
    },
    GoPay: {
      cls: 'pocket-gopay',
      bg: '#00aed6',
      svg: '<svg viewBox="0 0 16 16" fill="none"><rect x="2.5" y="4" width="11" height="8" rx="2.5" stroke="#fff" stroke-width="1.8"/><circle cx="10.5" cy="8" r="1.4" fill="#fff"/></svg>',
    },
    SPay: {
      cls: 'pocket-spay',
      bg: '#ee4d2d',
      svg: '<svg viewBox="0 0 16 16" fill="none"><path d="M5.5 5.5a2.5 2.5 0 0 1 5 0" stroke="#fff" stroke-width="1.5"/><rect x="3" y="5.5" width="10" height="8" rx="2" stroke="#fff" stroke-width="1.6"/><path d="M6.5 9.5h3" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>',
    },
    Cash: {
      cls: 'pocket-cash',
      bg: '#16a34a',
      svg: '<svg viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="12" height="8" rx="1.8" stroke="#fff" stroke-width="1.6"/><circle cx="8" cy="8" r="1.8" fill="#fff"/></svg>',
    },
  };

  function buildPocketOptionsHtml(placeholder, selectedValue) {
    const groupsHtml = POCKET_GROUPS.map((grp) => {
      const opts = grp.items
        .map(
          (m) => `<option value="${m}"${selectedValue === m ? ' selected' : ''}>${m}</option>`
        )
        .join('');
      return `<optgroup label="${grp.label}">${opts}</optgroup>`;
    }).join('');
    return `<option value="">${placeholder}</option>${groupsHtml}`;
  }

  function renderPocketIconHtml(pocketName) {
    const meta = POCKET_META[pocketName];
    if (!meta) return '';
    return `<span class="pocket-dot-ico" style="background:${meta.bg}" aria-hidden="true">${meta.svg}</span>`;
  }

  // App state
  let sessions = [];
  let activeSessionId = '';
  let activeGroupIndex = 0;
  let pendingFiles = []; // Array<{ id, file, url }>
  let activeOutputTab = 'wa';
  let editingItemId = null;
  let qaIsExtra = false;
  let activeSummaryPeriod = 'all';

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function getActiveSession() {
    let s = sessions.find((x) => x.id === activeSessionId);
    if (!s && sessions.length > 0) {
      s = sessions[0];
      activeSessionId = s.id;
    }
    if (!s) {
      s = Storage.createSampleSession();
      sessions = [s];
      activeSessionId = s.id;
      persistAll();
    }
    return s;
  }

  function getActiveGroup() {
    const s = getActiveSession();
    if (!s.groups || s.groups.length === 0) {
      s.groups = [Storage.createEmptyGroup(1)];
    }
    if (activeGroupIndex >= s.groups.length) {
      activeGroupIndex = 0;
    }
    return s.groups[activeGroupIndex];
  }

  function persistAll() {
    const s = getActiveSession();
    s.updatedAt = new Date().toISOString();
    Storage.saveSessions(sessions);
    Storage.saveActiveSessionId(activeSessionId);
    $('historyCountBadge').textContent = String(sessions.length);
    renderDebtBadge();
  }

  /**
   * Aggregate all unpaid bills across all sessions & all groups, grouped per person.
   */
  function computeAllDebts() {
    const personMap = new Map();
    let totalMoney = 0;
    let totalEntries = 0;

    sessions.forEach((s) => {
      (s.groups || []).forEach((g) => {
        const calc = calculateGroup(g);
        const payMap = g.paymentStatus || {};
        calc.personSummary.forEach((p) => {
          if (p.isHost) return; // host doesn't owe themselves
          if (payMap[p.buyer]) return; // already paid
          if (p.totalRounded <= 0) return;

          const key = p.buyer.toLowerCase();
          if (!personMap.has(key)) {
            personMap.set(key, {
              buyer: p.buyer,
              totalOwed: 0,
              entries: [],
            });
          }
          const rec = personMap.get(key);
          rec.totalOwed += p.totalRounded;
          rec.entries.push({
            sessionId: s.id,
            groupId: g.id,
            buyer: p.buyer,
            restaurant: (g.restaurant || s.title || 'Pesanan').trim(),
            groupName: (g.name || 'Group 1').trim(),
            dateStr: Receipt.formatReceiptDate(s.createdAt),
            amount: p.totalRounded,
            badge: formatPersonPortionBadge(p),
          });
          totalMoney += p.totalRounded;
          totalEntries += 1;
        });
      });
    });

    const people = Array.from(personMap.values()).sort(
      (a, b) => b.totalOwed - a.totalOwed || a.buyer.localeCompare(b.buyer)
    );

    return { people, totalMoney, totalEntries };
  }

  function renderDebtBadge() {
    const { people } = computeAllDebts();
    const badge = $('debtCountBadge');
    if (!badge) return;
    if (people.length > 0) {
      badge.textContent = String(people.length);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  function markDebtPaid(sessionId, groupId, buyer, method) {
    const s = sessions.find((x) => x.id === sessionId);
    if (!s) return;
    const g = (s.groups || []).find((x) => x.id === groupId);
    if (!g) return;
    if (!g.paymentStatus) g.paymentStatus = {};
    if (!g.paymentMethod) g.paymentMethod = {};
    g.paymentStatus[buyer] = true;
    if (method) g.paymentMethod[buyer] = method;
    persistAll();
    renderOutputs();
    renderDebtDrawer();
  }

  function renderDebtDrawer() {
    const { people, totalMoney, totalEntries } = computeAllDebts();
    $('debtTotalMoney').textContent = formatRupiah(totalMoney);
    $('debtSummarySub').textContent =
      people.length > 0
        ? `${people.length} orang belum lunas • ${totalEntries} tagihan`
        : 'Semua tagihan di seluruh histori sudah lunas!';

    const listEl = $('debtList');
    listEl.innerHTML = '';

    if (people.length === 0) {
      listEl.innerHTML =
        '<div class="empty-state">🎉 Mantap! Tidak ada yang punya utang makan siang saat ini.</div>';
      return;
    }

    people.forEach((person) => {
      const card = document.createElement('div');
      card.className = 'debt-person-card';

      const head = document.createElement('div');
      head.className = 'debt-person-head';
      head.innerHTML = `
        <span class="debt-person-name">${escapeHtml(person.buyer)}</span>
        <span class="debt-person-total mono">${formatRupiah(person.totalOwed)}</span>
      `;

      const actions = document.createElement('div');
      actions.className = 'debt-person-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-xs btn-outline';
      copyBtn.textContent = 'Copy Pengingat';
      copyBtn.addEventListener('click', () => {
        const lines = [
          `Halo ${person.buyer}, izin ingetin tagihan makan siang yang belum transfer ya:`,
          ...person.entries.map(
            (e) => `• ${e.restaurant} (${e.dateStr}): ${formatRupiah(e.amount)}`
          ),
          '',
          `Total: *${formatRupiah(person.totalOwed)}*`,
          'Kalo sudah transfer, kabarin ya. Makasih! 🙏',
        ];
        copyText(lines.join('\n'), `✅ Pengingat untuk ${person.buyer} tersalin!`);
      });

      const paidAllBtn = document.createElement('button');
      paidAllBtn.type = 'button';
      paidAllBtn.className = 'btn btn-xs btn-whatsapp';
      paidAllBtn.textContent = '✓ Lunas Semua';
      paidAllBtn.addEventListener('click', () => {
        person.entries.forEach((e) => {
          const s = sessions.find((x) => x.id === e.sessionId);
          const g = s && (s.groups || []).find((x) => x.id === e.groupId);
          if (g) {
            if (!g.paymentStatus) g.paymentStatus = {};
            g.paymentStatus[e.buyer] = true;
          }
        });
        persistAll();
        renderOutputs();
        renderDebtDrawer();
        showToast(`${person.buyer} ditandai lunas semua!`);
      });

      actions.append(copyBtn, paidAllBtn);

      const entryList = document.createElement('div');
      entryList.className = 'debt-entry-list';

      person.entries.forEach((e) => {
        const row = document.createElement('div');
        row.className = 'debt-entry-row';

        const info = document.createElement('div');
        info.className = 'debt-entry-info';
        info.innerHTML = `
          <div class="debt-entry-title">${escapeHtml(e.restaurant)} (${escapeHtml(e.groupName)})</div>
          <div class="debt-entry-date">${escapeHtml(e.dateStr)} • ${escapeHtml(e.badge)}</div>
        `;

        const right = document.createElement('div');
        right.className = 'debt-entry-right';

        const amt = document.createElement('span');
        amt.className = 'mono';
        amt.style.fontWeight = '700';
        amt.textContent = formatRupiah(e.amount);

        const pocketWrap = document.createElement('span');
        pocketWrap.className = 'pocket-select-wrap';

        const methodSel = document.createElement('select');
        methodSel.className = 'method-select';
        methodSel.title = 'Pilih pocket lalu otomatis lunas';
        methodSel.innerHTML = buildPocketOptionsHtml('Masuk pocket...', '');
        methodSel.addEventListener('change', () => {
          if (!methodSel.value) return;
          markDebtPaid(e.sessionId, e.groupId, e.buyer, methodSel.value);
          showToast(`${e.buyer} masuk pocket ${methodSel.value}!`);
        });

        pocketWrap.appendChild(methodSel);
        right.append(amt, pocketWrap);
        row.append(info, right);
        entryList.appendChild(row);
      });

      card.append(head, actions, entryList);
      listEl.appendChild(card);
    });
  }

  function openDebtDrawer() {
    renderDebtDrawer();
    $('debtDrawerBackdrop').classList.remove('hidden');
  }

  function closeDebtDrawer() {
    $('debtDrawerBackdrop').classList.add('hidden');
  }

  // Ringkasan (Summary Nalangin) across sessions
  function computeSummary(period) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfWeek = new Date(now);
    const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
    startOfWeek.setDate(now.getDate() - dayOfWeek);
    startOfWeek.setHours(0, 0, 0, 0);

    const filteredSessions = sessions.filter((s) => {
      if (period === 'all') return true;
      const d = new Date(s.createdAt || s.updatedAt || 0);
      if (isNaN(d.getTime())) return true;
      if (period === 'month') return d >= startOfMonth;
      if (period === 'week') return d >= startOfWeek;
      return true;
    });

    let totalNalangin = 0; // actual paid to ShopeeFood (exactGrandTotal)
    let totalHostShare = 0; // own portion
    let totalFriendsTarget = 0; // owed by friends
    let totalFriendsPaid = 0; // already returned by friends
    let totalFriendsUnpaid = 0; // still owed by friends
    let totalDiscountSaved = 0;
    let totalGroups = 0;
    let totalPortions = 0;
    const pocketTotals = {};
    const restoCount = {};

    filteredSessions.forEach((s) => {
      (s.groups || []).forEach((g) => {
        const calc = calculateGroup(g);
        if (calc.totalItemQty === 0) return;

        totalGroups += 1;
        totalNalangin += calc.exactGrandTotal;
        totalDiscountSaved += calc.totalDiscount;
        totalPortions += calc.totalItemQty;

        const resto = (g.restaurant || s.title || '').trim();
        if (resto && !resto.startsWith('Makan Siang')) {
          restoCount[resto] = (restoCount[resto] || 0) + 1;
        }

        const payMap = g.paymentStatus || {};
        const methodMap = g.paymentMethod || {};

        calc.personSummary.forEach((p) => {
          if (p.isHost) {
            totalHostShare += p.totalRounded;
            return;
          }
          totalFriendsTarget += p.totalRounded;
          if (payMap[p.buyer]) {
            totalFriendsPaid += p.totalRounded;
            const pk = methodMap[p.buyer] || 'Lainnya';
            pocketTotals[pk] = (pocketTotals[pk] || 0) + p.totalRounded;
          } else {
            totalFriendsUnpaid += p.totalRounded;
          }
        });
      });
    });

    const topRestos = Object.entries(restoCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return {
      sessionCount: filteredSessions.length,
      totalGroups,
      totalPortions,
      totalNalangin,
      totalHostShare,
      totalFriendsTarget,
      totalFriendsPaid,
      totalFriendsUnpaid,
      totalDiscountSaved,
      pocketTotals,
      topRestos,
    };
  }

  function renderSummaryDrawer() {
    const sum = computeSummary(activeSummaryPeriod);
    const periodLabel =
      activeSummaryPeriod === 'week'
        ? 'Minggu ini'
        : activeSummaryPeriod === 'month'
        ? 'Bulan ini'
        : 'Seluruh histori';
    $('summaryPeriodSub').textContent = `${periodLabel} • ${sum.sessionCount} sesi • ${sum.totalPortions} item`;

    const pctReturned =
      sum.totalFriendsTarget > 0
        ? Math.round((sum.totalFriendsPaid / sum.totalFriendsTarget) * 100)
        : 100;

    const pocketEntries = Object.entries(sum.pocketTotals).sort((a, b) => b[1] - a[1]);
    const pocketHtml =
      pocketEntries.length > 0
        ? `<div class="method-breakdown" style="margin-top:0;">${pocketEntries
            .map(([m, amt]) => {
              const meta = POCKET_META[m];
              const cls = meta ? ' ' + meta.cls : '';
              return `<span class="method-chip${cls}">${renderPocketIconHtml(m)}<span>${escapeHtml(m)}</span><strong class="mono">${formatRupiah(amt)}</strong></span>`;
            })
            .join('')}</div>`
        : '<div style="font-size:12px;color:var(--ink-3);">Belum ada pembayaran masuk yang tercatat di periode ini.</div>';

    const restoHtml =
      sum.topRestos.length > 0
        ? sum.topRestos
            .map(
              ([name, count]) =>
                `<div class="sum-row"><span>${escapeHtml(name)}</span><strong class="mono">${count}x</strong></div>`
            )
            .join('')
        : '<div style="font-size:12px;color:var(--ink-3);">Belum ada data restoran.</div>';

    $('summaryBody').innerHTML = `
      <div class="sum-hero-card">
        <div class="sum-hero-label">Total Uang Ditalangin (${periodLabel})</div>
        <div class="sum-hero-value mono">${formatRupiah(sum.totalNalangin)}</div>
        <div class="sum-hero-meta">${sum.totalGroups} group order • Total hemat diskon ${formatRupiah(sum.totalDiscountSaved)}</div>
      </div>

      <div class="sum-grid-2">
        <div class="sum-stat-card">
          <div class="sum-stat-label">Sudah Balik (Lunas)</div>
          <div class="sum-stat-val is-green mono">${formatRupiah(sum.totalFriendsPaid)}</div>
        </div>
        <div class="sum-stat-card">
          <div class="sum-stat-label">Masih Belum Lunas</div>
          <div class="sum-stat-val ${sum.totalFriendsUnpaid > 0 ? 'is-danger' : ''} mono">${formatRupiah(sum.totalFriendsUnpaid)}</div>
        </div>
        <div class="sum-stat-card">
          <div class="sum-stat-label">Porsi Sendiri (Host)</div>
          <div class="sum-stat-val mono">${formatRupiah(sum.totalHostShare)}</div>
        </div>
        <div class="sum-stat-card">
          <div class="sum-stat-label">Total Hemat Diskon</div>
          <div class="sum-stat-val is-green mono">${formatRupiah(sum.totalDiscountSaved)}</div>
        </div>
      </div>

      <div class="sum-section-box">
        <div class="sum-section-title">Progress Uang Teman Kembali (${pctReturned}%)</div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pctReturned}%"></div>
        </div>
        <div class="tracker-progress-head" style="margin-top:6px;margin-bottom:0;">
          <span>Target dari teman</span>
          <strong class="mono">${formatRupiah(sum.totalFriendsPaid)} / ${formatRupiah(sum.totalFriendsTarget)}</strong>
        </div>
      </div>

      <div class="sum-section-box">
        <div class="sum-section-title">Uang Masuk per Pocket</div>
        ${pocketHtml}
      </div>

      <div class="sum-section-box">
        <div class="sum-section-title">Restoran Paling Sering Dipesan</div>
        ${restoHtml}
      </div>
    `;
  }

  function openSummaryDrawer() {
    renderSummaryDrawer();
    $('summaryDrawerBackdrop').classList.remove('hidden');
  }

  function closeSummaryDrawer() {
    $('summaryDrawerBackdrop').classList.add('hidden');
  }

  // Renderers
  function renderApiStatus() {
    const state = Storage.getApiKeyState();
    const dot = $('apiStatusDot');
    if (state.key) {
      dot.classList.add('active');
    } else {
      dot.classList.remove('active');
    }
  }

  function renderSessionAndTabs() {
    const s = getActiveSession();
    $('sessionTitleInput').value = s.title || '';

    const tabsEl = $('groupTabs');
    tabsEl.innerHTML = '';
    s.groups.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'group-tab' + (idx === activeGroupIndex ? ' active' : '');
      btn.textContent = g.name || `Group ${idx + 1}`;
      btn.addEventListener('click', () => {
        activeGroupIndex = idx;
        renderAll();
      });
      tabsEl.appendChild(btn);
    });

    const btnDeleteGroup = $('btnDeleteGroup');
    if (s.groups.length > 1) {
      btnDeleteGroup.classList.remove('hidden');
    } else {
      btnDeleteGroup.classList.add('hidden');
    }

    const btnCopyAll = $('btnCopyAllGroups');
    if (s.groups.length > 1) {
      btnCopyAll.classList.remove('hidden');
    } else {
      btnCopyAll.classList.add('hidden');
    }
  }

  function renderGroupForm() {
    const g = getActiveGroup();
    $('inputRestaurant').value = g.restaurant || '';
    $('inputGroupName').value = g.name || '';
    $('inputHost').value = g.host || '';

    $('inputDiscountGroup').value = g.discountGroup || '';
    $('inputDiscountVoucher').value = g.discountVoucher || '';
    $('inputDiscountOther').value = g.discountOther || '';
    $('inputDeliveryFee').value = g.deliveryFee || '';
    $('inputServiceFee').value = g.serviceFee || '';
    $('inputOtherFee').value = g.otherFee || '';

    $('selectFeeSplit').value = g.feeSplitMode || 'main_portion';
    $('selectRounding').value = String(g.roundingStep ?? 100);
  }

  function renderItemsList() {
    const g = getActiveGroup();
    const calc = calculateGroup(g);
    const listEl = $('itemsList');
    const tableWrap = $('itemsTableWrap');
    const emptyEl = $('itemsEmpty');
    const summaryDesc = $('itemsSummaryDesc');

    summaryDesc.textContent = `${calc.totalItemQty} item • ${calc.personSummary.length} orang • Subtotal ${formatRupiah(calc.totalOriginal)}`;
    listEl.innerHTML = '';

    if (!g.items || g.items.length === 0) {
      tableWrap.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      return;
    }
    tableWrap.classList.remove('hidden');
    emptyEl.classList.add('hidden');

    calc.enrichedItems.forEach((enriched, idx) => {
      const rawItem = g.items[idx];
      if (!rawItem) return;

      // Inline Edit Mode for this single item
      if (editingItemId && rawItem.id === editingItemId) {
        const editBox = document.createElement('div');
        editBox.className = 'compact-edit-row';

        const top = document.createElement('div');
        top.className = 'quick-add-grid-top';

        const buyerIn = document.createElement('input');
        buyerIn.className = 'item-input';
        buyerIn.placeholder = 'Nama pemesan';
        buyerIn.value = rawItem.buyer || '';

        const menuIn = document.createElement('input');
        menuIn.className = 'item-input';
        menuIn.placeholder = 'Nama menu';
        menuIn.value = rawItem.menu || '';

        top.append(buyerIn, menuIn);

        const bottom = document.createElement('div');
        bottom.className = 'item-row-bottom';

        const labelIn = document.createElement('input');
        labelIn.className = 'item-input';
        labelIn.placeholder = 'Label (opsional)';
        labelIn.value = rawItem.label || '';

        const qtyIn = document.createElement('input');
        qtyIn.className = 'item-input mono';
        qtyIn.type = 'number';
        qtyIn.min = '1';
        qtyIn.value = rawItem.qty || 1;

        const priceIn = document.createElement('input');
        priceIn.className = 'item-input mono';
        priceIn.type = 'number';
        priceIn.min = '0';
        priceIn.value = rawItem.price || 0;

        let tempExtra = Boolean(rawItem.isExtra);
        const extraBtn = document.createElement('button');
        extraBtn.type = 'button';
        extraBtn.className = 'extra-toggle' + (tempExtra ? ' active' : '');
        extraBtn.textContent = tempExtra ? '★ Ekstra' : 'Ekstra';
        extraBtn.addEventListener('click', () => {
          tempExtra = !tempExtra;
          extraBtn.className = 'extra-toggle' + (tempExtra ? ' active' : '');
          extraBtn.textContent = tempExtra ? '★ Ekstra' : 'Ekstra';
        });

        bottom.append(labelIn, qtyIn, priceIn, extraBtn);

        const actions = document.createElement('div');
        actions.className = 'compact-edit-actions';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-xs btn-ghost';
        cancelBtn.textContent = 'Batal';
        cancelBtn.addEventListener('click', () => {
          editingItemId = null;
          renderItemsList();
        });

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-xs btn-primary';
        saveBtn.textContent = 'Simpan Perubahan';
        const commitEdit = () => {
          rawItem.buyer = buyerIn.value.trim() || 'Tanpa Nama';
          rawItem.menu = menuIn.value.trim() || 'Menu';
          rawItem.label = labelIn.value.trim();
          rawItem.qty = Math.max(1, parseInt(qtyIn.value, 10) || 1);
          rawItem.price = Math.max(0, parseInt(priceIn.value, 10) || 0);
          rawItem.isExtra = tempExtra;
          editingItemId = null;
          persistAll();
          renderItemsList();
          renderOutputs();
        };
        saveBtn.addEventListener('click', commitEdit);

        [buyerIn, menuIn, labelIn, qtyIn, priceIn].forEach((inp) => {
          inp.addEventListener('keydown', (ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              commitEdit();
            } else if (ev.key === 'Escape') {
              editingItemId = null;
              renderItemsList();
            }
          });
        });

        actions.append(cancelBtn, saveBtn);
        editBox.append(top, bottom, actions);
        listEl.appendChild(editBox);
        return;
      }

      // Compact Scannable Row
      const row = document.createElement('div');
      row.className = 'compact-item-row' + (rawItem.isExtra ? ' is-extra' : '');

      const main = document.createElement('div');
      main.className = 'compact-main';

      const buyerLine = document.createElement('div');
      buyerLine.className = 'compact-buyer-line';

      const buyerSpan = document.createElement('span');
      buyerSpan.className = 'compact-buyer';
      buyerSpan.textContent = enriched.buyer;
      buyerLine.appendChild(buyerSpan);

      if (g.host && enriched.buyer.toLowerCase() === g.host.trim().toLowerCase()) {
        const hostTag = document.createElement('span');
        hostTag.className = 'host-tag';
        hostTag.textContent = 'Host';
        buyerLine.appendChild(hostTag);
      }

      if (rawItem.label && rawItem.label.trim()) {
        const lbl = document.createElement('span');
        lbl.className = 'compact-label-pill';
        lbl.textContent = rawItem.label.trim();
        buyerLine.appendChild(lbl);
      }

      const extraPill = document.createElement('button');
      extraPill.type = 'button';
      extraPill.className = 'compact-extra-btn' + (rawItem.isExtra ? ' active' : '');
      extraPill.textContent = rawItem.isExtra ? '★ Ekstra' : '+ Ekstra';
      extraPill.title = 'Klik untuk toggle status Ekstra (bebas biaya layanan)';
      extraPill.addEventListener('click', () => {
        rawItem.isExtra = !rawItem.isExtra;
        persistAll();
        renderItemsList();
        renderOutputs();
      });
      buyerLine.appendChild(extraPill);

      const menuDiv = document.createElement('div');
      menuDiv.className = 'compact-menu';
      menuDiv.title = rawItem.menu || '';
      menuDiv.textContent = rawItem.menu || 'Menu';

      main.append(buyerLine, menuDiv);

      const qtyCell = document.createElement('div');
      qtyCell.className = 'num';
      qtyCell.textContent = `${enriched.qty}x`;

      const origCell = document.createElement('div');
      origCell.className = 'num compact-orig';
      origCell.textContent = formatRupiah(enriched.unitOriginal * enriched.qty);

      const netCell = document.createElement('div');
      netCell.className = 'num compact-net';
      netCell.textContent = formatRupiah(enriched.lineRounded);

      const actionsCell = document.createElement('div');
      actionsCell.className = 'compact-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-mini-icon';
      editBtn.title = 'Edit item';
      editBtn.innerHTML =
        '<svg class="ico ico-sm" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>';
      editBtn.addEventListener('click', () => {
        editingItemId = rawItem.id;
        renderItemsList();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-mini-icon danger';
      delBtn.title = 'Hapus item';
      delBtn.innerHTML = '&times;';
      delBtn.addEventListener('click', () => {
        g.items.splice(idx, 1);
        if (editingItemId === rawItem.id) editingItemId = null;
        persistAll();
        renderItemsList();
        renderOutputs();
      });

      actionsCell.append(editBtn, delBtn);
      row.append(main, qtyCell, origCell, netCell, actionsCell);
      listEl.appendChild(row);
    });
  }

  function renderReceiptPreview(g, calc) {
    const el = $('receiptPreview');
    const showPaid = $('optReceiptPaid').checked;
    const payMap = g.paymentStatus || {};

    if (calc.personSummary.length === 0) {
      el.innerHTML = '<div class="rcpt-center" style="padding:20px 0;color:#78716c;">Belum ada item untuk dibuat struk.</div>';
      return;
    }

    const s = getActiveSession();
    const resto = (g.restaurant || s.title || 'Makan Siang Bareng').trim();
    const grpName = (g.name || 'group 1').trim().toLowerCase();
    const hostName = (g.host || '').trim();
    const hostText = hostName ? `host: ${hostName}` : '';
    const dateStr = Receipt.formatReceiptDate(s.createdAt);

    const peopleHtml = calc.personSummary
      .map((p) => {
        const isPaid = Boolean(payMap[p.buyer]);
        const paidTag = showPaid && isPaid ? ' [LUNAS]' : '';
        const hostTag = p.isHost ? ' (Host)' : '';
        const headCls = showPaid && isPaid ? 'rcpt-row bold green' : 'rcpt-row bold';

        const itemsHtml = p.items
          .map((it) => {
            const extraTag = it.isExtra ? ' • Ekstra' : '';
            const origTotal = it.unitOriginal * it.qty;
            const origHtml =
              origTotal > it.lineRounded
                ? `<span class="rcpt-item-orig">${formatRupiah(origTotal)}</span>`
                : '';
            return `
              <div class="rcpt-item-row">
                <span>${it.qty}x ${escapeHtml(it.displayName)}${extraTag}</span>
                <span class="mono">${origHtml}${formatRupiah(it.lineRounded)}</span>
              </div>
            `;
          })
          .join('');

        return `
          <div class="rcpt-person-block">
            <div class="${headCls}">
              <span>${escapeHtml(p.buyer)}${hostTag}${paidTag}</span>
              <span class="mono">${formatRupiah(p.totalRounded)}</span>
            </div>
            ${itemsHtml}
          </div>
        `;
      })
      .join('');

    const discLines = [];
    if (calc.discountGroup > 0) {
      discLines.push(`<div class="rcpt-row green"><span>Diskon Group Order</span><span class="mono">-${formatRupiah(calc.discountGroup)}</span></div>`);
    }
    if (calc.discountVoucher > 0) {
      discLines.push(`<div class="rcpt-row green"><span>Voucher Diskon</span><span class="mono">-${formatRupiah(calc.discountVoucher)}</span></div>`);
    }
    if (calc.discountOther > 0) {
      discLines.push(`<div class="rcpt-row green"><span>Diskon Lainnya</span><span class="mono">-${formatRupiah(calc.discountOther)}</span></div>`);
    }
    if (calc.totalDiscount > 0) {
      discLines.push(`<div class="rcpt-row bold green"><span>Total Hemat (${formatPercent(calc.discountRatio)})</span><span class="mono">-${formatRupiah(calc.totalDiscount)}</span></div>`);
    }

    const feeLines = [
      `<div class="rcpt-row"><span>Ongkir</span><span class="mono">${formatRupiah(calc.deliveryFee)}</span></div>`,
    ];
    if (calc.serviceFee > 0) {
      feeLines.push(`<div class="rcpt-row"><span>Biaya Layanan</span><span class="mono">+${formatRupiah(calc.serviceFee)}</span></div>`);
    }
    if (calc.otherFee > 0) {
      feeLines.push(`<div class="rcpt-row"><span>Biaya Lain</span><span class="mono">+${formatRupiah(calc.otherFee)}</span></div>`);
    }

    const footerMain = hostName
      ? `Yuk transfer ke ${escapeHtml(hostName)} (yang nalangin) 🙌`
      : 'Yuk transfer ke yang nalangin 🙌';

    el.innerHTML = `
      <div class="rcpt-center">
        <div class="rcpt-kicker">Talangin by run!</div>
        <div class="rcpt-resto">${escapeHtml(resto)}</div>
        <div class="rcpt-meta">${escapeHtml([grpName, hostText, dateStr].filter(Boolean).join(' | '))}</div>
      </div>
      <hr class="rcpt-dash" />
      <div class="rcpt-section-title"><span>RINCIAN PER ORANG</span><span>BAYAR</span></div>
      ${peopleHtml}
      <hr class="rcpt-dash" />
      <div class="rcpt-row"><span>Subtotal Asli (${calc.totalItemQty} item)</span><span class="mono">${formatRupiah(calc.totalOriginal)}</span></div>
      ${discLines.join('')}
      ${feeLines.join('')}
      <hr class="rcpt-dash" />
      <div class="rcpt-row grand"><span>TOTAL BAYAR</span><span class="mono">${formatRupiah(calc.exactGrandTotal)}</span></div>
      <hr class="rcpt-dash" />
      <div class="rcpt-footer">${footerMain}</div>
      <div class="rcpt-footer-sub">Info rekening dikirim terpisah di WA • Sudah transfer, kabarin ya!</div>
    `;
  }

  function getWaOptions() {
    const g = getActiveGroup();
    return {
      includeMenuBreakdown: $('optIncludeMenu').checked,
      includeNotes: $('optIncludeNotes').checked,
      includePaymentStatus: $('optIncludePaidStatus').checked,
      paymentMap: g.paymentStatus || {},
    };
  }

  function renderOutputs() {
    const g = getActiveGroup();
    const calc = calculateGroup(g);

    // KPIs
    $('kpiGrandTotal').textContent = formatRupiah(calc.exactGrandTotal);
    $('kpiSubtotalMeta').textContent = `Subtotal ${formatRupiah(calc.totalOriginal)} (${calc.totalItemQty} item)`;
    $('kpiCollected').textContent = formatRupiah(calc.totalCollected);
    const surplusPrefix = calc.roundingSurplus >= 0 ? '+' : '';
    $('kpiSurplusMeta').textContent = `Pembulatan ${surplusPrefix}${formatRupiah(calc.roundingSurplus)}`;
    $('kpiDiscountPct').textContent = formatPercent(calc.discountRatio);
    $('kpiDiscountRp').textContent = `-${formatRupiah(calc.totalDiscount)}`;
    $('mobileTotal').textContent = formatRupiah(calc.totalCollected);

    // WhatsApp preview
    const waText = generateWhatsAppText(g, calc, getWaOptions());
    $('waPreview').textContent = waText;
    $('btnOpenWa').href = 'https://wa.me/?text=' + encodeURIComponent(waText);

    // Thermal Receipt preview
    renderReceiptPreview(g, calc);

    // Payment Tracker (exclude Host from unpaid/owed progress; host is the one paying)
    const payMap = g.paymentStatus || {};
    const methodMap = g.paymentMethod || {};
    let paidCount = 0;
    let paidMoney = 0;
    let targetPeople = 0;
    let targetMoney = 0;
    const methodTotals = {};
    const totalPeople = calc.personSummary.length;

    const trackerList = $('trackerList');
    trackerList.innerHTML = '';

    if (totalPeople === 0) {
      trackerList.innerHTML = '<div class="empty-state">Belum ada pemesan di group ini.</div>';
    } else {
      calc.personSummary.forEach((p) => {
        if (p.isHost) {
          const hostEl = document.createElement('div');
          hostEl.className = 'tracker-item';
          hostEl.style.background = 'var(--surface-hover)';
          hostEl.style.cursor = 'default';
          hostEl.innerHTML = `
            <div class="tracker-left">
              <div>
                <div class="tracker-name">${escapeHtml(p.buyer)} <span class="host-tag">Yang Nalangin</span></div>
                <div class="tracker-sub">${escapeHtml(formatPersonPortionBadge(p))} • Porsi sendiri</div>
              </div>
            </div>
            <div class="tracker-right">
              <div class="tracker-amount mono">${formatRupiah(p.totalRounded)}</div>
              <span class="tracker-pill unpaid">Host</span>
            </div>
          `;
          trackerList.appendChild(hostEl);
          return;
        }

        targetPeople += 1;
        targetMoney += p.totalRounded;
        const isPaid = Boolean(payMap[p.buyer]);
        const chosenMethod = methodMap[p.buyer] || '';
        if (isPaid) {
          paidCount += 1;
          paidMoney += p.totalRounded;
          if (chosenMethod) {
            methodTotals[chosenMethod] = (methodTotals[chosenMethod] || 0) + p.totalRounded;
          }
        }

        const itemEl = document.createElement('div');
        itemEl.className = 'tracker-item' + (isPaid ? ' paid' : '');

        const left = document.createElement('label');
        left.className = 'tracker-left';
        left.style.cursor = 'pointer';
        left.style.flex = '1';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'tracker-check';
        cb.checked = isPaid;
        cb.addEventListener('change', () => {
          if (!g.paymentStatus) g.paymentStatus = {};
          g.paymentStatus[p.buyer] = cb.checked;
          if (!cb.checked && g.paymentMethod) {
            delete g.paymentMethod[p.buyer];
          }
          persistAll();
          renderOutputs();
        });

        const info = document.createElement('div');
        const nameRow = document.createElement('div');
        nameRow.className = 'tracker-name';
        nameRow.textContent = p.buyer;

        const sub = document.createElement('div');
        sub.className = 'tracker-sub';
        sub.textContent = formatPersonPortionBadge(p);

        info.append(nameRow, sub);
        left.append(cb, info);

        const right = document.createElement('div');
        right.className = 'tracker-right';

        const amtDiv = document.createElement('div');
        amtDiv.className = 'tracker-amount mono';
        amtDiv.textContent = formatRupiah(p.totalRounded);

        const controls = document.createElement('div');
        controls.className = 'tracker-right-controls';

        const pocketMeta = POCKET_META[chosenMethod];
        const pocketWrap = document.createElement('span');
        pocketWrap.className = 'pocket-select-wrap' + (pocketMeta ? ' ' + pocketMeta.cls : '');
        if (pocketMeta) {
          pocketWrap.innerHTML = renderPocketIconHtml(chosenMethod);
        }

        const methodSel = document.createElement('select');
        methodSel.className = 'method-select';
        methodSel.title = 'Masuk ke pocket mana';
        methodSel.innerHTML = buildPocketOptionsHtml('Pocket...', chosenMethod);
        methodSel.addEventListener('change', () => {
          if (!g.paymentStatus) g.paymentStatus = {};
          if (!g.paymentMethod) g.paymentMethod = {};
          g.paymentMethod[p.buyer] = methodSel.value;
          if (methodSel.value) {
            g.paymentStatus[p.buyer] = true;
          }
          persistAll();
          renderOutputs();
        });

        pocketWrap.appendChild(methodSel);

        const pill = document.createElement('span');
        pill.className = `tracker-pill ${isPaid ? 'paid' : 'unpaid'}`;
        pill.textContent = isPaid ? 'Lunas' : 'Belum';

        controls.append(pocketWrap, pill);
        right.append(amtDiv, controls);

        itemEl.append(left, right);
        trackerList.appendChild(itemEl);
      });
    }

    const pct = targetPeople > 0 ? Math.round((paidCount / targetPeople) * 100) : 100;
    $('trackerTabBadge').textContent = `${paidCount}/${targetPeople}`;
    $('trackerProgressLabel').textContent = `${paidCount} / ${targetPeople} teman lunas (${pct}%)`;
    $('trackerMoneyLabel').textContent = `${formatRupiah(paidMoney)} / ${formatRupiah(targetMoney)}`;
    $('trackerProgressBar').style.width = `${pct}%`;

    // Render per-method summary chips inside trackerSummary
    const summaryBox = $('trackerProgressBar').closest('.tracker-summary');
    let methodRow = summaryBox.querySelector('.method-breakdown');
    const activeMethods = Object.entries(methodTotals);
    if (activeMethods.length > 0) {
      if (!methodRow) {
        methodRow = document.createElement('div');
        methodRow.className = 'method-breakdown';
        summaryBox.insertBefore(methodRow, summaryBox.querySelector('.tracker-quick-actions'));
      }
      methodRow.innerHTML = activeMethods
        .map(([m, total]) => {
          const meta = POCKET_META[m];
          const cls = meta ? ' ' + meta.cls : '';
          return `<span class="method-chip${cls}">${renderPocketIconHtml(m)}<span>${escapeHtml(m)}</span><strong class="mono">${formatRupiah(total)}</strong></span>`;
        })
        .join('');
    } else if (methodRow) {
      methodRow.remove();
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderPendingFiles() {
    const strip = $('previewStrip');
    const scanBtn = $('btnScanNow');
    strip.innerHTML = '';

    if (pendingFiles.length === 0) {
      strip.classList.add('hidden');
      scanBtn.disabled = true;
      return;
    }

    strip.classList.remove('hidden');
    scanBtn.disabled = false;

    pendingFiles.forEach((pf, idx) => {
      const wrap = document.createElement('div');
      wrap.className = 'preview-thumb';
      const img = document.createElement('img');
      img.src = pf.url;
      img.alt = pf.file.name;
      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'preview-remove';
      rm.innerHTML = '&times;';
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        URL.revokeObjectURL(pf.url);
        pendingFiles.splice(idx, 1);
        renderPendingFiles();
      });
      wrap.append(img, rm);
      strip.appendChild(wrap);
    });
  }

  function renderHistoryDrawer() {
    const list = $('historyList');
    list.innerHTML = '';

    sessions.forEach((s, idx) => {
      const totalCollected = (s.groups || []).reduce(
        (sum, g) => sum + calculateGroup(g).totalCollected,
        0
      );
      const totalPeople = (s.groups || []).reduce(
        (sum, g) => sum + calculateGroup(g).personSummary.filter((p) => !p.isHost).length,
        0
      );
      const totalPaid = (s.groups || []).reduce((sum, g) => {
        const calc = calculateGroup(g);
        const pm = g.paymentStatus || {};
        return sum + calc.personSummary.filter((p) => !p.isHost && pm[p.buyer]).length;
      }, 0);

      const card = document.createElement('div');
      card.className = 'history-card' + (s.id === activeSessionId ? ' active' : '');
      card.innerHTML = `
        <div class="history-card-top">
          <div>
            <div class="history-title">${escapeHtml(s.title || 'Tanpa Judul')}</div>
            <div class="history-meta">
              ${s.groups.length} group &bull; ${formatRupiah(totalCollected)} &bull; ${totalPaid}/${totalPeople} lunas
            </div>
          </div>
          ${
            sessions.length > 1
              ? `<button class="btn-icon history-del" data-idx="${idx}" title="Hapus histori">&times;</button>`
              : ''
          }
        </div>
      `;

      card.addEventListener('click', (e) => {
        if (e.target.closest('.history-del')) {
          e.stopPropagation();
          sessions.splice(idx, 1);
          if (activeSessionId === s.id) {
            activeSessionId = sessions[0]?.id || '';
            activeGroupIndex = 0;
          }
          persistAll();
          renderAll();
          renderHistoryDrawer();
          return;
        }
        activeSessionId = s.id;
        activeGroupIndex = 0;
        persistAll();
        renderAll();
        closeHistoryDrawer();
      });

      list.appendChild(card);
    });
  }

  function renderAll() {
    renderApiStatus();
    renderDebtBadge();
    renderSessionAndTabs();
    renderGroupForm();
    renderItemsList();
    renderOutputs();
  }

  // Scanner logic
  function addFiles(fileList) {
    const imgs = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (imgs.length === 0) return;
    imgs.forEach((file) => {
      pendingFiles.push({
        id: Storage.uid('img'),
        file,
        url: URL.createObjectURL(file),
      });
    });
    renderPendingFiles();
  }

  function setScanStatus(type, msg) {
    const el = $('scanStatus');
    if (!msg) {
      el.classList.add('hidden');
      return;
    }
    el.className = `scan-status ${type}`;
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  async function handleScan() {
    const apiState = Storage.getApiKeyState();
    if (!apiState.key) {
      openApiModal();
      showToast('Masukkan Gemini API Key dulu ya!');
      return;
    }
    if (pendingFiles.length === 0) return;

    const btn = $('btnScanNow');
    btn.disabled = true;
    btn.textContent = 'Membaca screenshot...';
    setScanStatus('info', `Mengirim ${pendingFiles.length} screenshot ke Gemini...`);

    try {
      const modelId = Storage.getSelectedModel();
      const result = await scanScreenshots(
        pendingFiles.map((p) => p.file),
        apiState.key,
        modelId,
        (progressMsg) => setScanStatus('info', progressMsg)
      );

      const g = getActiveGroup();
      if (result.restaurant) g.restaurant = result.restaurant;
      if (result.host) g.host = result.host;
      if (result.items.length > 0) g.items = result.items;
      g.discountGroup = result.discountGroup;
      g.discountVoucher = result.discountVoucher;
      g.discountOther = result.discountOther;
      g.deliveryFee = result.deliveryFee;
      g.serviceFee = result.serviceFee;
      g.otherFee = result.otherFee;

      // Update session title if still generic
      const s = getActiveSession();
      if (result.restaurant && s.title.startsWith('Makan Siang')) {
        s.title = result.restaurant;
      }

      persistAll();
      renderAll();

      Storage.recordScanUsage(result.usedModel, result.usage);

      const calc = calculateGroup(g);
      const tokenNote =
        result.usage && result.usage.totalTokens > 0
          ? ` • ${result.usage.totalTokens.toLocaleString('id-ID')} token`
          : '';
      const diffNote =
        result.reportedTotal && Math.abs(calc.exactGrandTotal - result.reportedTotal) > 5
          ? ` (Periksa kembali: total terhitung ${formatRupiah(calc.exactGrandTotal)} vs struk ${formatRupiah(result.reportedTotal)})`
          : ` — Total cocok: ${formatRupiah(calc.exactGrandTotal)}!`;

      setScanStatus(
        'success',
        `Berhasil membaca ${result.items.length} item via ${result.usedModel}${tokenNote}${diffNote}`
      );
      showToast('Screenshot berhasil di-scan!');
    } catch (err) {
      setScanStatus('error', err.message || 'Gagal membaca screenshot.');
    } finally {
      btn.disabled = pendingFiles.length === 0;
      btn.textContent = 'Scan Otomatis dengan Gemini';
    }
  }

  // Clipboard helper
  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      showToast(successMsg || 'Chat WhatsApp tersalin! Tinggal paste di WA.');
    } catch (_) {
      showToast('Gagal menyalin otomatis. Blok teks & tekan Ctrl+C.');
    }
  }

  // Modals
  function openHistoryDrawer() {
    renderHistoryDrawer();
    $('historyDrawerBackdrop').classList.remove('hidden');
  }

  function closeHistoryDrawer() {
    $('historyDrawerBackdrop').classList.add('hidden');
  }

  function openApiModal() {
    const state = Storage.getApiKeyState();
    $('inputApiKey').value = state.key || '';
    $('checkPersistApiKey').checked = Boolean(state.persist);
    $('selectGeminiModel').value = Storage.getSelectedModel();
    const u = Storage.getTodayUsage();
    const modelSuffix = u.lastModel ? ` • ${u.lastModel}` : '';
    $('apiUsageText').textContent = `${u.scans} scan • ${u.totalTokens.toLocaleString('id-ID')} token${modelSuffix}`;
    $('apiModalBackdrop').classList.remove('hidden');
  }

  function closeApiModal() {
    $('apiModalBackdrop').classList.add('hidden');
  }

  function openClearModal(groupName) {
    $('clearModalMessage').textContent = `Kosongkan semua item, diskon, biaya & screenshot di ${groupName || 'group ini'}?`;
    $('clearModalBackdrop').classList.remove('hidden');
  }

  function closeClearModal() {
    $('clearModalBackdrop').classList.add('hidden');
  }

  function openTutorialModal() {
    $('tutorialModalBackdrop').classList.remove('hidden');
  }

  function closeTutorialModal() {
    $('tutorialModalBackdrop').classList.add('hidden');
  }

  // Wire events
  function bindEvents() {
    // Session title (syncs with empty/matching restaurant name & persists on input + change)
    const syncSessionTitle = (e) => {
      const s = getActiveSession();
      const g = getActiveGroup();
      const prevTitle = s.title || '';
      const nextVal = e.target.value;
      s.title = nextVal;
      if (!g.restaurant || g.restaurant === prevTitle) {
        g.restaurant = nextVal;
        $('inputRestaurant').value = nextVal;
      }
      persistAll();
      renderOutputs();
    };
    $('sessionTitleInput').addEventListener('input', syncSessionTitle);
    $('sessionTitleInput').addEventListener('change', syncSessionTitle);

    // New Session
    const createNewSession = () => {
      const s = Storage.createEmptySession();
      sessions.unshift(s);
      activeSessionId = s.id;
      activeGroupIndex = 0;
      pendingFiles.forEach((p) => URL.revokeObjectURL(p.url));
      pendingFiles = [];
      setScanStatus('', '');
      persistAll();
      renderPendingFiles();
      renderAll();
      closeHistoryDrawer();
      showToast('Pesanan baru dibuat');
    };
    $('btnNewSession').addEventListener('click', createNewSession);
    $('btnDrawerNew').addEventListener('click', createNewSession);

    // Clear active group calculations & uploaded screenshots (uses custom modal instead of window.confirm)
    const executeClearGroup = () => {
      const s = getActiveSession();
      const g = getActiveGroup();
      const prevResto = (g.restaurant || '').trim();

      g.restaurant = '';
      g.host = '';
      g.items = [];
      g.discountGroup = 0;
      g.discountVoucher = 0;
      g.discountOther = 0;
      g.deliveryFee = 0;
      g.serviceFee = 0;
      g.otherFee = 0;
      g.paymentStatus = {};
      g.paymentMethod = {};
      editingItemId = null;

      if (
        s.groups.length === 1 &&
        (!s.title || s.title.includes('(Contoh)') || (prevResto && s.title === prevResto))
      ) {
        const dateStr = new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        s.title = `Makan Siang — ${dateStr}`;
      }

      pendingFiles.forEach((p) => URL.revokeObjectURL(p.url));
      pendingFiles = [];
      setScanStatus('', '');
      closeClearModal();
      persistAll();
      renderPendingFiles();
      renderAll();
      showToast('Perhitungan dikosongkan');
    };

    $('btnClearGroup').addEventListener('click', () => {
      const g = getActiveGroup();
      const hasData =
        (g.items && g.items.length > 0) ||
        Boolean((g.restaurant || '').trim()) ||
        Boolean((g.host || '').trim()) ||
        g.discountGroup ||
        g.discountVoucher ||
        g.discountOther ||
        g.deliveryFee ||
        g.serviceFee ||
        g.otherFee ||
        pendingFiles.length > 0;

      if (!hasData) {
        showToast('Perhitungan sudah kosong');
        return;
      }

      openClearModal(g.name || 'group ini');
    });

    $('btnConfirmClear').addEventListener('click', executeClearGroup);
    $('btnCancelClear').addEventListener('click', closeClearModal);
    $('btnCloseClearModal').addEventListener('click', closeClearModal);
    $('clearModalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('clearModalBackdrop')) closeClearModal();
    });

    // Tutorial modal
    $('btnTutorial').addEventListener('click', openTutorialModal);
    $('btnCloseTutorial').addEventListener('click', closeTutorialModal);
    $('btnTutorialDone').addEventListener('click', closeTutorialModal);
    $('tutorialModalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('tutorialModalBackdrop')) closeTutorialModal();
    });
    $('btnTutorialApi').addEventListener('click', () => {
      closeTutorialModal();
      openApiModal();
    });

    // Close modals with Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!$('clearModalBackdrop').classList.contains('hidden')) closeClearModal();
      if (!$('tutorialModalBackdrop').classList.contains('hidden')) closeTutorialModal();
      if (!$('apiModalBackdrop').classList.contains('hidden')) closeApiModal();
    });

    // Load Sample
    const loadSample = () => {
      const sample = Storage.createSampleSession();
      sessions.unshift(sample);
      activeSessionId = sample.id;
      activeGroupIndex = 0;
      persistAll();
      renderAll();
      closeHistoryDrawer();
      showToast('Contoh pesanan dimuat');
    };
    $('btnLoadSample').addEventListener('click', loadSample);
    $('btnDrawerSample').addEventListener('click', loadSample);

    // Groups
    $('btnAddGroup').addEventListener('click', () => {
      const s = getActiveSession();
      const newGroup = Storage.createEmptyGroup(s.groups.length + 1);
      newGroup.restaurant = getActiveGroup().restaurant || '';
      newGroup.host = getActiveGroup().host || '';
      s.groups.push(newGroup);
      activeGroupIndex = s.groups.length - 1;
      persistAll();
      renderAll();
      showToast(`${newGroup.name} ditambahkan`);
    });

    $('btnDeleteGroup').addEventListener('click', () => {
      const s = getActiveSession();
      if (s.groups.length <= 1) return;
      s.groups.splice(activeGroupIndex, 1);
      activeGroupIndex = Math.max(0, activeGroupIndex - 1);
      persistAll();
      renderAll();
      showToast('Group dihapus');
    });

    // Group metadata & fees inputs (listen to both input & change for autofill safety)
    const bindField = (id, key, isNumber) => {
      const handler = (e) => {
        const s = getActiveSession();
        const g = getActiveGroup();
        const prevResto = g.restaurant || '';
        g[key] = isNumber ? Math.max(0, parseInt(e.target.value, 10) || 0) : e.target.value;
        if (key === 'restaurant') {
          if (!s.title || s.title.startsWith('Makan Siang') || s.title === prevResto) {
            s.title = g.restaurant || s.title;
            $('sessionTitleInput').value = s.title;
          }
        }
        persistAll();
        if (key === 'name') renderSessionAndTabs();
        renderOutputs();
      };
      $(id).addEventListener('input', handler);
      $(id).addEventListener('change', handler);
    };

    bindField('inputRestaurant', 'restaurant', false);
    bindField('inputGroupName', 'name', false);
    bindField('inputHost', 'host', false);
    bindField('inputDiscountGroup', 'discountGroup', true);
    bindField('inputDiscountVoucher', 'discountVoucher', true);
    bindField('inputDiscountOther', 'discountOther', true);
    bindField('inputDeliveryFee', 'deliveryFee', true);
    bindField('inputServiceFee', 'serviceFee', true);
    bindField('inputOtherFee', 'otherFee', true);

    // Keep compact list net totals in sync when discounts/fees/rules change
    [
      'inputHost',
      'inputDiscountGroup',
      'inputDiscountVoucher',
      'inputDiscountOther',
      'inputDeliveryFee',
      'inputServiceFee',
      'inputOtherFee',
    ].forEach((id) => {
      $(id).addEventListener('input', () => renderItemsList());
    });

    $('selectFeeSplit').addEventListener('change', (e) => {
      const g = getActiveGroup();
      g.feeSplitMode = e.target.value;
      persistAll();
      renderItemsList();
      renderOutputs();
    });

    $('selectRounding').addEventListener('change', (e) => {
      const g = getActiveGroup();
      g.roundingStep = parseInt(e.target.value, 10) || 0;
      persistAll();
      renderItemsList();
      renderOutputs();
    });

    // Quick Add Item Form at top of Daftar Pesanan
    const qaExtraBtn = $('qaExtraBtn');
    qaExtraBtn.addEventListener('click', () => {
      qaIsExtra = !qaIsExtra;
      qaExtraBtn.className = 'extra-toggle' + (qaIsExtra ? ' active' : '');
      qaExtraBtn.textContent = qaIsExtra ? '★ Ekstra' : 'Ekstra';
    });

    $('quickAddForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const buyer = $('qaBuyer').value.trim();
      const menu = $('qaMenu').value.trim();
      const label = $('qaLabel').value.trim();
      const qty = Math.max(1, parseInt($('qaQty').value, 10) || 1);
      const price = Math.max(0, parseInt($('qaPrice').value, 10) || 0);

      if (!buyer || !menu) {
        showToast('Isi nama pemesan & nama menu dulu ya');
        return;
      }

      const g = getActiveGroup();
      g.items.unshift({
        id: Storage.uid('it'),
        buyer,
        menu,
        label,
        qty,
        price,
        isExtra: qaIsExtra,
      });

      // Reset quick add form
      $('qaBuyer').value = '';
      $('qaMenu').value = '';
      $('qaLabel').value = '';
      $('qaQty').value = '1';
      $('qaPrice').value = '';
      qaIsExtra = false;
      qaExtraBtn.className = 'extra-toggle';
      qaExtraBtn.textContent = 'Ekstra';
      $('qaBuyer').focus();

      persistAll();
      renderItemsList();
      renderOutputs();
      showToast(`Item "${menu}" ditambahkan`);
    });

    // Dropzone & File Input
    const dz = $('dropZone');
    const fi = $('fileInput');
    dz.addEventListener('click', () => fi.click());
    dz.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fi.click();
      }
    });
    fi.addEventListener('change', (e) => {
      addFiles(e.target.files);
      fi.value = '';
    });
    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('dragover');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      addFiles(e.dataTransfer.files);
    });

    // Paste screenshot directly with Ctrl+V
    document.addEventListener('paste', (e) => {
      if (e.clipboardData && e.clipboardData.files && e.clipboardData.files.length > 0) {
        addFiles(e.clipboardData.files);
        showToast('Screenshot dari clipboard ditambahkan');
      }
    });

    $('btnScanNow').addEventListener('click', handleScan);

    // Output tabs
    document.querySelectorAll('.seg-tab').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        activeOutputTab = tabBtn.dataset.tab;
        document.querySelectorAll('.seg-tab').forEach((b) => b.classList.remove('active'));
        tabBtn.classList.add('active');
        $('tabPanelWa').classList.toggle('active', activeOutputTab === 'wa');
        $('tabPanelReceipt').classList.toggle('active', activeOutputTab === 'receipt');
        $('tabPanelTracker').classList.toggle('active', activeOutputTab === 'tracker');
      });
    });

    // Receipt options & export
    $('optReceiptPaid').addEventListener('change', renderOutputs);

    $('btnDownloadReceipt').addEventListener('click', () => {
      const s = getActiveSession();
      const g = getActiveGroup();
      const calc = calculateGroup(g);
      if (calc.menuSummary.length === 0) {
        showToast('Belum ada item untuk dibuat struk');
        return;
      }
      Receipt.downloadReceiptPng(g, calc, {
        showPaidStatus: $('optReceiptPaid').checked,
        date: s.createdAt,
        fallbackTitle: s.title,
      });
      showToast('Gambar struk PNG diunduh!');
    });

    $('btnCopyReceipt').addEventListener('click', async () => {
      const s = getActiveSession();
      const g = getActiveGroup();
      const calc = calculateGroup(g);
      if (calc.menuSummary.length === 0) {
        showToast('Belum ada item untuk dibuat struk');
        return;
      }
      try {
        await Receipt.copyReceiptImage(g, calc, {
          showPaidStatus: $('optReceiptPaid').checked,
          date: s.createdAt,
          fallbackTitle: s.title,
        });
        showToast('✅ Gambar struk tersalin! Tinggal Ctrl+V di WhatsApp.');
      } catch (err) {
        showToast(err.message || 'Gagal copy gambar. Pakai tombol PNG ya.');
      }
    });

    // WA options & copy buttons
    ['optIncludeMenu', 'optIncludeNotes', 'optIncludePaidStatus'].forEach((id) => {
      $(id).addEventListener('change', renderOutputs);
    });

    const copyCurrentGroup = () => {
      const g = getActiveGroup();
      const calc = calculateGroup(g);
      const txt = generateWhatsAppText(g, calc, getWaOptions());
      copyText(txt, '✅ Chat WhatsApp tersalin! Tinggal paste.');
    };
    $('btnCopyWa').addEventListener('click', copyCurrentGroup);
    $('btnMobileCopy').addEventListener('click', copyCurrentGroup);

    $('btnCopyAllGroups').addEventListener('click', () => {
      const s = getActiveSession();
      const txt = generateAllGroupsWhatsAppText(s.groups, getWaOptions());
      copyText(txt, '✅ Chat semua group tersalin!');
    });

    // Tracker bulk buttons
    $('btnMarkAllPaid').addEventListener('click', () => {
      const g = getActiveGroup();
      const calc = calculateGroup(g);
      if (!g.paymentStatus) g.paymentStatus = {};
      calc.personSummary.forEach((p) => {
        g.paymentStatus[p.buyer] = true;
      });
      persistAll();
      renderOutputs();
      showToast('Semua ditandai lunas');
    });

    $('btnResetPaid').addEventListener('click', () => {
      const g = getActiveGroup();
      g.paymentStatus = {};
      g.paymentMethod = {};
      persistAll();
      renderOutputs();
      showToast('Status bayar direset');
    });

    // Ringkasan (Summary) drawer
    $('btnSummary').addEventListener('click', openSummaryDrawer);
    $('btnCloseSummary').addEventListener('click', closeSummaryDrawer);
    $('summaryDrawerBackdrop').addEventListener('click', (e) => {
      if (e.target === $('summaryDrawerBackdrop')) closeSummaryDrawer();
    });
    document.querySelectorAll('.sum-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSummaryPeriod = btn.dataset.period || 'all';
        document.querySelectorAll('.sum-filter-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderSummaryDrawer();
      });
    });

    // Buku Utang drawer
    $('btnDebtBook').addEventListener('click', openDebtDrawer);
    $('btnCloseDebt').addEventListener('click', closeDebtDrawer);
    $('debtDrawerBackdrop').addEventListener('click', (e) => {
      if (e.target === $('debtDrawerBackdrop')) closeDebtDrawer();
    });

    $('btnCopyAllDebts').addEventListener('click', () => {
      const { people, totalMoney } = computeAllDebts();
      if (people.length === 0) {
        showToast('Semua sudah lunas!');
        return;
      }
      const lines = [
        '📒 *Rekap Tagihan Makan Siang (Belum Lunas):*',
        '',
        ...people.map((p) => {
          const detail = p.entries
            .map((e) => `${e.restaurant} ${formatRupiah(e.amount)}`)
            .join(', ');
          return `• ${p.buyer}: *${formatRupiah(p.totalOwed)}* (${detail})`;
        }),
        '',
        `Total belum masuk: *${formatRupiah(totalMoney)}*`,
        'Kalo sudah transfer, kabarin ya. Makasih! 🙏',
      ];
      copyText(lines.join('\n'), '✅ Rekap Buku Utang tersalin!');
    });

    // History drawer
    $('btnHistory').addEventListener('click', openHistoryDrawer);
    $('btnCloseHistory').addEventListener('click', closeHistoryDrawer);
    $('historyDrawerBackdrop').addEventListener('click', (e) => {
      if (e.target === $('historyDrawerBackdrop')) closeHistoryDrawer();
    });

    // Export / Import Backup (sessions only, never API key)
    $('btnExportBackup').addEventListener('click', () => {
      const payload = {
        app: 'patungan-shopee',
        version: 1,
        exportedAt: new Date().toISOString(),
        sessions,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `patungan-shopee-backup-${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(`Backup ${sessions.length} pesanan diunduh`);
    });

    const importInput = $('importBackupInput');
    $('btnImportBackup').addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      importInput.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const importedSessions = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.sessions)
          ? parsed.sessions
          : null;

        if (!importedSessions || importedSessions.length === 0) {
          throw new Error('Format file backup tidak valid atau kosong.');
        }

        // Validate basic shape and merge by session id
        const valid = importedSessions.filter(
          (s) => s && typeof s === 'object' && Array.isArray(s.groups)
        );
        if (valid.length === 0) {
          throw new Error('Tidak ada data pesanan yang valid di file ini.');
        }

        const existingMap = new Map(sessions.map((s) => [s.id, s]));
        let added = 0;
        let updated = 0;

        valid.forEach((s) => {
          const id = s.id || Storage.uid('ses');
          s.id = id;
          if (existingMap.has(id)) {
            existingMap.set(id, s);
            updated += 1;
          } else {
            existingMap.set(id, s);
            added += 1;
          }
        });

        sessions = Array.from(existingMap.values()).sort(
          (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
        );
        activeSessionId = sessions[0]?.id || '';
        activeGroupIndex = 0;
        persistAll();
        renderAll();
        renderHistoryDrawer();
        showToast(`Import berhasil: ${added} baru, ${updated} diperbarui`);
      } catch (err) {
        showToast(err.message || 'Gagal membaca file backup');
      }
    });

    // API Key modal
    const modelSel = $('selectGeminiModel');
    AVAILABLE_MODELS.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label;
      modelSel.appendChild(opt);
    });

    $('btnApiSettings').addEventListener('click', openApiModal);
    $('btnCloseApi').addEventListener('click', closeApiModal);
    $('apiModalBackdrop').addEventListener('click', (e) => {
      if (e.target === $('apiModalBackdrop')) closeApiModal();
    });

    $('btnSaveApiKey').addEventListener('click', () => {
      const key = $('inputApiKey').value.trim();
      const persist = $('checkPersistApiKey').checked;
      Storage.saveApiKey(key, persist);
      Storage.saveSelectedModel($('selectGeminiModel').value);
      renderApiStatus();
      closeApiModal();
      showToast(key ? 'API Key tersimpan' : 'API Key dikosongkan');
    });

    $('btnClearApiKey').addEventListener('click', () => {
      Storage.saveApiKey('', false);
      $('inputApiKey').value = '';
      renderApiStatus();
      showToast('API Key dihapus');
    });
  }

  // Theme switcher UI
  function renderThemeMenu() {
    if (!Themes) return;
    const saved = Themes.getSavedTheme();
    const resolved = saved === 'auto' ? Themes.detectAutoTheme() : saved;
    const container = $('themeGroupsContainer');
    const autoHint = $('themeAutoHint');
    const activeLabel = $('themeActiveLabel');

    if (activeLabel) {
      activeLabel.textContent = Themes.THEME_NAMES[resolved] || 'Tema';
    }
    if (autoHint) {
      autoHint.textContent =
        saved === 'auto' ? `Auto: ${Themes.THEME_NAMES[resolved] || resolved}` : '';
    }

    container.innerHTML = '';
    Themes.THEME_GROUPS.forEach((grp) => {
      const lbl = document.createElement('div');
      lbl.className = 'theme-group-label';
      lbl.textContent = grp.label;
      container.appendChild(lbl);

      const grid = document.createElement('div');
      grid.className = 'theme-grid';

      grp.items.forEach((it) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-opt' + (saved === it.id ? ' active' : '');
        btn.innerHTML = `<span class="theme-ico" style="color:${it.color}">${it.icon}</span><span>${escapeHtml(it.name)}</span>`;
        btn.addEventListener('click', () => {
          Themes.saveTheme(it.id);
          const res = Themes.applyTheme(it.id);
          renderThemeMenu();
          $('themePopover').classList.add('hidden');
          const shownName =
            it.id === 'auto'
              ? `Auto (${Themes.THEME_NAMES[res.resolved] || res.resolved})`
              : it.name;
          showToast(`Tema: ${shownName}`);
        });
        grid.appendChild(btn);
      });

      container.appendChild(grid);
    });

    $('checkReducedMotion').checked = Themes.isReducedMotion();
  }

  // Init
  function init() {
    if (Themes) {
      Themes.initThemeSystem();
      renderThemeMenu();

      $('btnThemeMenu').addEventListener('click', (e) => {
        e.stopPropagation();
        renderThemeMenu();
        $('themePopover').classList.toggle('hidden');
      });

      document.addEventListener('click', (e) => {
        const pop = $('themePopover');
        if (!pop.classList.contains('hidden') && !e.target.closest('.theme-menu-wrap')) {
          pop.classList.add('hidden');
        }
      });

      $('checkReducedMotion').addEventListener('change', (e) => {
        Themes.setReducedMotion(e.target.checked);
        showToast(e.target.checked ? 'Animasi dikurangi' : 'Animasi diaktifkan');
      });
    }

    sessions = Storage.loadSessions();
    activeSessionId = Storage.loadActiveSessionId();

    // Auto-remove legacy default sample so previous visitors don't keep old sample usernames
    const cleanedSessions = sessions.filter((s) => s && s.title !== 'Sambelan Jozz (Contoh)');
    const removedLegacySample = cleanedSessions.length !== sessions.length;
    if (removedLegacySample) {
      sessions = cleanedSessions;
      if (!sessions.some((s) => s.id === activeSessionId)) {
        activeSessionId = sessions[0]?.id || '';
      }
    }

    if (sessions.length === 0) {
      const sample = Storage.createSampleSession();
      sessions = [sample];
      activeSessionId = sample.id;
      persistAll();
    } else if (removedLegacySample) {
      persistAll();
    }
    bindEvents();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
