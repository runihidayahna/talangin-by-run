/**
 * Local storage persistence for order history, multi-group sessions,
 * and optional Gemini API key handling (session-only by default for safety).
 */
(function (global) {
  'use strict';

  const SESSIONS_KEY = 'patungan_shopee_sessions_v1';
  const ACTIVE_SESSION_KEY = 'patungan_shopee_active_v1';
  const API_KEY_LOCAL = 'patungan_shopee_gemini_key_local';
  const API_KEY_SESSION = 'patungan_shopee_gemini_key_session';
  const MODEL_KEY = 'patungan_shopee_gemini_model_v2';
  const USAGE_KEY = 'patungan_shopee_usage_v1';

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getTodayUsage() {
    const today = getTodayKey();
    try {
      const raw = localStorage.getItem(USAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date === today) {
          return parsed;
        }
      }
    } catch (_) {}
    return { date: today, scans: 0, totalTokens: 0, lastModel: '' };
  }

  function recordScanUsage(usedModel, usage) {
    const cur = getTodayUsage();
    cur.scans += 1;
    cur.totalTokens += Number(usage?.totalTokens || 0);
    cur.lastModel = usedModel || cur.lastModel;
    try {
      localStorage.setItem(USAGE_KEY, JSON.stringify(cur));
    } catch (_) {}
    return cur;
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function createEmptyGroup(index) {
    return {
      id: uid('grp'),
      name: `Group ${index || 1}`,
      restaurant: '',
      host: '',
      items: [],
      discountGroup: 0,
      discountVoucher: 0,
      discountOther: 0,
      deliveryFee: 0,
      serviceFee: 0,
      otherFee: 0,
      feeSplitMode: 'main_portion',
      roundingStep: 100,
      paymentStatus: {}, // { [buyerName]: true/false }
    };
  }

  function createEmptySession() {
    const now = new Date();
    const dateStr = now.toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return {
      id: uid('ses'),
      title: `Makan Siang — ${dateStr}`,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      groups: [createEmptyGroup(1)],
    };
  }

  /**
   * Sample order matching the user's real Sambelan Jozz screenshots
   * so they can immediately test calculations & WhatsApp output.
   */
  function createSampleSession() {
    const now = new Date();
    return {
      id: uid('ses'),
      title: 'Sambelan Jozz (Contoh)',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      groups: [
        {
          id: uid('grp'),
          name: 'Group 1',
          restaurant: 'Sambelan Jozz',
          host: 'runilagi',
          discountGroup: 30096,
          discountVoucher: 188100,
          discountOther: 0,
          deliveryFee: 0,
          serviceFee: 1000,
          otherFee: 0,
          feeSplitMode: 'main_portion',
          roundingStep: 100,
          paymentStatus: {
            runilagi: true,
          },
          items: [
            {
              id: uid('it'),
              buyer: 'runilagi',
              menu: 'Paket Combo Ayam Goreng Negeri',
              label: 'Flash Sale',
              qty: 1,
              price: 39800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'indinailma',
              menu: 'Paket Combo Ayam Goreng Negeri',
              label: '',
              qty: 1,
              price: 42800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'dhiyah1453',
              menu: 'Paket Combo Ayam Goreng Negeri',
              label: '',
              qty: 1,
              price: 42800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'danishermalia',
              menu: 'Paket Combo Ayam Goreng Negeri',
              label: '',
              qty: 1,
              price: 42800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'yusupyuliadi',
              menu: 'Paket Combo Ayam Goreng Negeri',
              label: '',
              qty: 1,
              price: 42800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'ammarimam527',
              menu: 'Paket Combo Lele Goreng',
              label: '',
              qty: 1,
              price: 38800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'ammarimam527',
              menu: 'Telur Goreng',
              label: 'Ceplok',
              qty: 1,
              price: 8900,
              isExtra: true,
            },
            {
              id: uid('it'),
              buyer: 'riyanaaf',
              menu: 'Ayam Goreng Negeri Lalapan + Tahu Tempe',
              label: '',
              qty: 1,
              price: 35900,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'fiaaisya',
              menu: 'Paket Combo Ayam Goreng Negeri',
              label: '',
              qty: 1,
              price: 42800,
              isExtra: false,
            },
            {
              id: uid('it'),
              buyer: 'fiaaisya',
              menu: 'Paket Combo Lele Goreng',
              label: '',
              qty: 1,
              price: 38800,
              isExtra: false,
            },
          ],
        },
      ],
    };
  }

  function loadSessions() {
    try {
      const raw = localStorage.getItem(SESSIONS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveSessions(sessions) {
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    } catch (_) {}
  }

  function loadActiveSessionId() {
    try {
      return localStorage.getItem(ACTIVE_SESSION_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function saveActiveSessionId(id) {
    try {
      localStorage.setItem(ACTIVE_SESSION_KEY, id || '');
    } catch (_) {}
  }

  function getApiKeyState() {
    try {
      const localKey = localStorage.getItem(API_KEY_LOCAL) || '';
      if (localKey) return { key: localKey, persist: true };
      const sessionKey = sessionStorage.getItem(API_KEY_SESSION) || '';
      return { key: sessionKey, persist: false };
    } catch (_) {
      return { key: '', persist: false };
    }
  }

  function saveApiKey(key, persist) {
    const clean = (key || '').trim();
    try {
      localStorage.removeItem(API_KEY_LOCAL);
      sessionStorage.removeItem(API_KEY_SESSION);
      if (!clean) return;
      if (persist) {
        localStorage.setItem(API_KEY_LOCAL, clean);
      } else {
        sessionStorage.setItem(API_KEY_SESSION, clean);
      }
    } catch (_) {}
  }

  function getSelectedModel() {
    try {
      return localStorage.getItem(MODEL_KEY) || 'gemini-3.5-flash-lite';
    } catch (_) {
      return 'gemini-3.5-flash-lite';
    }
  }

  function saveSelectedModel(modelId) {
    try {
      localStorage.setItem(MODEL_KEY, modelId || 'gemini-3.5-flash-lite');
    } catch (_) {}
  }

  global.AppStorage = {
    uid,
    createEmptyGroup,
    createEmptySession,
    createSampleSession,
    loadSessions,
    saveSessions,
    loadActiveSessionId,
    saveActiveSessionId,
    getApiKeyState,
    saveApiKey,
    getSelectedModel,
    saveSelectedModel,
    getTodayUsage,
    recordScanUsage,
  };
})(window);
