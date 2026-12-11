/**
 * Gemini Interactions API client for parsing ShopeeFood Group Order screenshots.
 * Runs directly from browser with user-supplied API key (never hardcoded).
 * Sets store: false so screenshots are not retained server-side.
 */
(function (global) {
  'use strict';

  const ENDPOINT = 'https://generativelanguage.googleapis.com/v1/interactions';

  const AVAILABLE_MODELS = [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Default — Cepat & Stabil)' },
    { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite (Cadangan Cepat)' },
    { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
    { id: 'gemini-4-argon', label: 'Gemini 4 Argon' },
    { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Paid / Akurasi Tinggi)' },
  ];

  const FALLBACK_ORDER = [
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-4-argon',
    'gemini-4-neon',
  ];

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        resolve({
          data: base64,
          mime_type: file.type || 'image/jpeg',
        });
      };
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.readAsDataURL(file);
    });
  }

  function buildPrompt() {
    return [
      'Kamu adalah asisten ekstraksi data struk / rincian pesanan ShopeeFood Group Order.',
      'Analisis semua screenshot yang diberikan secara berurutan (biasanya hasil scroll dari atas ke bawah).',
      '',
      'ATURAN PENTING:',
      '1. DEDUPLIKASI OVERLAP: Jika nama pemesan & item yang sama muncul di bagian bawah screenshot sebelumnya dan bagian atas screenshot berikutnya, hitung SATU KALI SAJA. Cocokkan jumlah total item dengan angka "Subtotal (N menu)" di bagian bawah jika terlihat.',
      '2. HARGA AKTIF & QTY > 1 (SANGAT PENTING!):',
      '   - Ambil harga warna hitam/aktif (BUKAN harga abu-abu yang dicoret). Semua angka dalam rupiah integer tanpa titik/koma.',
      '   - Di ShopeeFood, jika suatu item memiliki qty > 1 (misal "x 2" atau "x 3"), angka harga di kanan item adalah HARGA TOTAL BARIS untuk seluruh qty tersebut, BUKAN harga satuan!',
      '   - Contoh: jika runi pesan Mi Ayam "x 2" dan harga di kanan tertulis Rp30.000, maka "qty": 2, "lineTotal": 30000, dan "price": 15000 (harga satuan = lineTotal / qty).',
      '   - Pastikan jumlah seluruh (price * qty) sama dengan angka "Subtotal (N menu)" di bagian bawah struk.',
      '3. FLASH SALE / HARGA BEDA: Jika ada menu dengan nama sama tetapi harganya berbeda untuk satu pemesan (mis. Rp39.800 sementara lainnya Rp42.800), isi field "label" dengan "Flash Sale" (atau keterangan singkat lainnya). Jika item punya varian penting seperti "Ceplok" pada "Telur Goreng", boleh masukkan ke "label".',
      '4. ITEM EKSTRA: Tandai "isExtra": true untuk item tambahan/lauk ekstra/minuman kecil seperti Telur Goreng, Kerupuk, Sambal, Nasi Tambah, Tahu/Tempe satuan yang harga aslinya kecil (< Rp15.000) dan bukan paket makan utama.',
      '5. HOST: Deteksi username yang punya badge "Host" di sebelah namanya.',
      '6. RINGKASAN BIAYA: Ekstrak Subtotal (reportedSubtotal), Diskon Group Order, Voucher Diskon, Biaya Pengiriman (ongkir — pakai harga akhir Rp0 jika dicoret), Biaya Layanan, Biaya Lain (mis. biaya kemasan jika ada), dan Total Bayar akhir (reportedTotal). Semua nilai diskon ditulis sebagai angka POSITIF (mis. -Rp30.096 ditulis 30096).',
      '',
      'KEMBALIKAN HANYA JSON VALID TANPA TEKS LAIN, dengan struktur persis seperti ini:',
      '{',
      '  "restaurant": "Nama restoran jika terlihat, atau string kosong",',
      '  "host": "username host jika terlihat, atau string kosong",',
      '  "items": [',
      '    {',
      '      "buyer": "username pemesan",',
      '      "menu": "Nama menu utama",',
      '      "label": "Flash Sale atau Ceplok atau string kosong",',
      '      "qty": 1,',
      '      "lineTotal": 42800,',
      '      "price": 42800,',
      '      "isExtra": false',
      '    }',
      '  ],',
      '  "reportedSubtotal": 0,',
      '  "discountGroup": 0,',
      '  "discountVoucher": 0,',
      '  "discountOther": 0,',
      '  "deliveryFee": 0,',
      '  "serviceFee": 0,',
      '  "otherFee": 0,',
      '  "reportedTotal": 0',
      '}',
    ].join('\n');
  }

  function extractTextFromInteraction(payload) {
    if (!payload) return '';
    if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
      return payload.output_text;
    }
    // Parse steps schema (Interactions API v1)
    if (Array.isArray(payload.steps)) {
      const texts = [];
      for (const step of payload.steps) {
        if (step && step.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content) {
            if (block && block.type === 'text' && typeof block.text === 'string') {
              texts.push(block.text);
            }
          }
        }
      }
      if (texts.length > 0) return texts.join('\n');
    }
    // Fallback for outputs array if returned
    if (Array.isArray(payload.outputs)) {
      const texts = [];
      for (const out of payload.outputs) {
        if (out && out.type === 'text' && typeof out.text === 'string') {
          texts.push(out.text);
        }
      }
      if (texts.length > 0) return texts.join('\n');
    }
    return '';
  }

  function parseJsonResponse(rawText) {
    let cleaned = String(rawText || '').trim();
    // Strip markdown code fences if present
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      cleaned = cleaned.slice(firstBrace, lastBrace + 1);
    }
    return JSON.parse(cleaned);
  }

  function isTransientError(status, message) {
    if (status === 429 || status === 500 || status === 503 || status === 504) return true;
    const lower = String(message || '').toLowerCase();
    return (
      lower.includes('high demand') ||
      lower.includes('overloaded') ||
      lower.includes('temporarily') ||
      lower.includes('unavailable') ||
      lower.includes('quota') ||
      lower.includes('resource exhausted')
    );
  }

  async function callModel(modelId, inputContent, apiKey) {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model: modelId,
        input: [
          {
            type: 'user_input',
            content: inputContent,
          },
        ],
        store: false,
      }),
    });

    if (!response.ok) {
      let errMsg = `HTTP ${response.status}`;
      try {
        const errJson = await response.json();
        errMsg = errJson?.error?.message || errMsg;
      } catch (_) {}
      const err = new Error(errMsg);
      err.status = response.status;
      throw err;
    }

    return response.json();
  }

  async function scanScreenshots(files, apiKey, modelId, onProgress) {
    const trimmedKey = (apiKey || '').trim();
    if (!trimmedKey) {
      throw new Error('Masukkan Gemini API Key terlebih dahulu di pengaturan Scan.');
    }
    if (!files || files.length === 0) {
      throw new Error('Pilih minimal 1 screenshot ShopeeFood.');
    }

    const encodedImages = await Promise.all(Array.from(files).map(fileToBase64));

    const inputContent = [
      { type: 'text', text: buildPrompt() },
      ...encodedImages.map((img) => ({
        type: 'image',
        data: img.data,
        mime_type: img.mime_type,
      })),
    ];

    const primary = modelId || 'gemini-3.5-flash-lite';
    const tryModels = [primary, ...FALLBACK_ORDER.filter((m) => m !== primary)];

    let data = null;
    let usedModel = primary;
    const failureLog = [];

    for (let i = 0; i < tryModels.length; i++) {
      const candidate = tryModels[i];
      if (typeof onProgress === 'function') {
        if (i === 0) {
          onProgress(`Mengirim ${files.length} screenshot ke ${candidate}...`);
        } else {
          onProgress(`${tryModels[i - 1]} tidak tersedia, otomatis pindah ke ${candidate}...`);
        }
      }

      try {
        data = await callModel(candidate, inputContent, trimmedKey);
        usedModel = candidate;
        break;
      } catch (err) {
        failureLog.push(`${candidate}: ${err.message}`);
        // Stop immediately on auth/invalid key errors; fallback on transient/quota/model-not-found errors
        if (err.status === 401 || err.status === 403) {
          throw new Error(`Gemini API gagal (cek API Key): ${err.message}`);
        }
        if (err.status === 400 && !String(err.message || '').toLowerCase().includes('model')) {
          throw new Error(`Gemini API gagal: ${err.message}`);
        }
        if (!isTransientError(err.status, err.message) && err.status !== 404 && err.status !== 400) {
          throw new Error(`Gemini API gagal: ${err.message}`);
        }
      }
    }

    if (!data) {
      throw new Error(`Semua model gagal dicoba:\n• ${failureLog.join('\n• ')}`);
    }

    const rawText = extractTextFromInteraction(data);
    if (!rawText) {
      throw new Error('Respons dari Gemini kosong. Coba ulangi atau ganti model.');
    }

    const parsed = parseJsonResponse(rawText);
    const reportedSubtotal = Math.max(0, Math.round(Number(parsed.reportedSubtotal) || 0));

    const normalizedItems = Array.isArray(parsed.items)
      ? parsed.items.map((it, idx) => {
          const qty = Math.max(1, Math.round(Number(it.qty) || 1));
          const rawPrice = Math.max(0, Math.round(Number(it.price) || 0));
          const rawLineTotal = Math.max(0, Math.round(Number(it.lineTotal) || 0));
          let unitPrice = rawPrice;

          // If qty > 1 and model provided lineTotal, ensure unitPrice is per-unit (not lineTotal)
          if (qty > 1 && rawLineTotal > 0) {
            if (rawPrice === rawLineTotal || rawPrice === 0 || rawPrice > rawLineTotal) {
              unitPrice = Math.round(rawLineTotal / qty);
            }
          }

          return {
            id: 'item_' + Date.now() + '_' + idx,
            buyer: String(it.buyer || 'Tanpa Nama').trim(),
            menu: String(it.menu || 'Menu').trim(),
            label: String(it.label || '').trim(),
            qty,
            price: unitPrice,
            isExtra: Boolean(it.isExtra),
          };
        })
      : [];

    // Self-verify against ShopeeFood's reportedSubtotal for any qty > 1 items
    // in case Gemini still put the line total into `price` without dividing.
    if (reportedSubtotal > 0 && normalizedItems.length > 0) {
      const calcSub = () => normalizedItems.reduce((s, it) => s + it.price * it.qty, 0);
      const currentSub = calcSub();
      if (currentSub > reportedSubtotal + 50) {
        const multiQtyItems = normalizedItems.filter((it) => it.qty > 1);
        if (multiQtyItems.length > 0) {
          // Case A: Dividing all qty > 1 items by their qty matches reportedSubtotal
          const subIfAllDivided = normalizedItems.reduce(
            (s, it) => s + (it.qty > 1 ? Math.round(it.price / it.qty) * it.qty : it.price * it.qty),
            0
          );
          if (Math.abs(subIfAllDivided - reportedSubtotal) <= 100) {
            multiQtyItems.forEach((it) => {
              it.price = Math.round(it.price / it.qty);
            });
          } else {
            // Case B: Check individual qty > 1 items whose overage = price * (qty - 1) matches remaining excess
            let excess = currentSub - reportedSubtotal;
            for (const it of multiQtyItems) {
              const itemExcess = it.price * (it.qty - 1);
              if (itemExcess > 0 && itemExcess <= excess + 50) {
                it.price = Math.round(it.price / it.qty);
                excess -= itemExcess;
                if (excess <= 50) break;
              }
            }
          }
        }
      }
    }

    const rawUsage = data.usage || data.usageMetadata || null;
    const usage = rawUsage
      ? {
          inputTokens: Number(
            rawUsage.total_input_tokens ?? rawUsage.input_tokens ?? rawUsage.promptTokenCount ?? 0
          ),
          outputTokens: Number(
            rawUsage.total_output_tokens ??
              rawUsage.output_tokens ??
              rawUsage.candidatesTokenCount ??
              0
          ),
          totalTokens: Number(
            rawUsage.total_tokens ?? rawUsage.totalTokenCount ?? 0
          ),
        }
      : null;
    if (usage && !usage.totalTokens) {
      usage.totalTokens = usage.inputTokens + usage.outputTokens;
    }

    return {
      usedModel,
      usage,
      restaurant: String(parsed.restaurant || '').trim(),
      host: String(parsed.host || '').trim(),
      items: normalizedItems,
      discountGroup: Math.max(0, Math.round(Number(parsed.discountGroup) || 0)),
      discountVoucher: Math.max(0, Math.round(Number(parsed.discountVoucher) || 0)),
      discountOther: Math.max(0, Math.round(Number(parsed.discountOther) || 0)),
      deliveryFee: Math.max(0, Math.round(Number(parsed.deliveryFee) || 0)),
      serviceFee: Math.max(0, Math.round(Number(parsed.serviceFee) || 0)),
      otherFee: Math.max(0, Math.round(Number(parsed.otherFee) || 0)),
      reportedTotal: Math.max(0, Math.round(Number(parsed.reportedTotal) || 0)),
    };
  }

  global.GeminiScanner = {
    AVAILABLE_MODELS,
    scanScreenshots,
  };
})(window);
