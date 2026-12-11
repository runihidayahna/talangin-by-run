/**
 * Talangin Theme Engine
 * Handles Auto-calendar detection, 4 seasons, Indonesian holidays, Dark Mode,
 * subtle SVG silhouettes (including Santa's sleigh for Natal), and lightweight Canvas particles.
 */
(function (global) {
  'use strict';

  const THEME_STORAGE_KEY = 'talangin_theme_v1';
  const MOTION_STORAGE_KEY = 'talangin_reduced_motion_v1';

  const THEME_GROUPS = [
    {
      label: 'Otomatis & Klasik',
      items: [
        {
          id: 'auto',
          name: 'Auto (Kalender)',
          color: '#166534',
          icon: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="2.5"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M12 13.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z"/></svg>',
        },
        {
          id: 'plain',
          name: 'Polos',
          color: '#e24a2b',
          icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
        },
        {
          id: 'dark',
          name: 'Dark Mode',
          color: '#52525b',
          icon: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
        },
      ],
    },
    {
      label: '4 Musim',
      items: [
        {
          id: 'spring',
          name: 'Spring',
          color: '#d94c76',
          icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2"/><path d="M12 4.5a3 3 0 0 1 2.2 5M19.1 9.7a3 3 0 0 1-3.8 3.6M16.4 18.2a3 3 0 0 1-4.8-2.4M7.6 18.2a3 3 0 0 1 .7-5.2M4.9 9.7a3 3 0 0 1 5.1-2.2"/></svg>',
        },
        {
          id: 'summer',
          name: 'Summer',
          color: '#f97316',
          icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><line x1="12" y1="2.5" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="21.5"/><line x1="2.5" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="21.5" y2="12"/><line x1="5.3" y1="5.3" x2="7.1" y2="7.1"/><line x1="16.9" y1="16.9" x2="18.7" y2="18.7"/><line x1="18.7" y1="5.3" x2="16.9" y2="7.1"/><line x1="7.1" y1="16.9" x2="5.3" y2="18.7"/></svg>',
        },
        {
          id: 'autumn',
          name: 'Autumn',
          color: '#c2511f',
          icon: '<svg viewBox="0 0 24 24"><path d="M12 3c5 3.5 7 7.5 6 12-1.8 1.8-4 2.5-6 2.5s-4.2-.7-6-2.5C5 10.5 7 6.5 12 3z"/><line x1="12" y1="7" x2="12" y2="21"/><line x1="12" y1="12" x2="15.2" y2="10"/><line x1="12" y1="14.5" x2="8.8" y2="12.5"/></svg>',
        },
        {
          id: 'winter',
          name: 'Winter',
          color: '#2563eb',
          icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="2.5" x2="12" y2="21.5"/><line x1="3.8" y1="7.2" x2="20.2" y2="16.8"/><line x1="20.2" y1="7.2" x2="3.8" y2="16.8"/><polyline points="9.5 4.8 12 7 14.5 4.8"/><polyline points="9.5 19.2 12 17 14.5 19.2"/></svg>',
        },
      ],
    },
    {
      label: 'Hari Besar Indonesia',
      items: [
        {
          id: 'natal',
          name: 'Natal',
          color: '#166534',
          icon: '<svg viewBox="0 0 24 24"><path d="M12 3l-5 7h2.5L5.5 16h13l-4-6H17L12 3z"/><line x1="12" y1="16" x2="12" y2="21"/><line x1="9" y1="21" x2="15" y2="21"/></svg>',
        },
        {
          id: 'ramadan',
          name: 'Ramadan',
          color: '#d97706',
          icon: '<svg viewBox="0 0 24 24"><path d="M18.5 14.5A7.5 7.5 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9z"/><path d="M16 5l.7 1.5 1.5.7-1.5.7L16 9.4l-.7-1.5-1.5-.7 1.5-.7z"/></svg>',
        },
        {
          id: 'imlek',
          name: 'Imlek',
          color: '#be123c',
          icon: '<svg viewBox="0 0 24 24"><line x1="12" y1="2" x2="12" y2="5"/><line x1="9" y1="5" x2="15" y2="5"/><ellipse cx="12" cy="11.5" rx="6" ry="6.5"/><ellipse cx="12" cy="11.5" rx="2.6" ry="6.5"/><line x1="9" y1="18" x2="15" y2="18"/><line x1="12" y1="18" x2="12" y2="22"/></svg>',
        },
        {
          id: 'nyepi',
          name: 'Nyepi',
          color: '#4f46e5',
          icon: '<svg viewBox="0 0 24 24"><path d="M4 20h16"/><path d="M6 20v-6h2.5v-3.5H10V6"/><path d="M18 20v-6h-2.5v-3.5H14V6"/><circle cx="12" cy="4" r="1.2"/></svg>',
        },
        {
          id: 'waisak',
          name: 'Waisak',
          color: '#b45309',
          icon: '<svg viewBox="0 0 24 24"><path d="M12 5c2.4 3.4 3 7.2 0 11.5C9 12.2 9.6 8.4 12 5z"/><path d="M12 16.5C8 15.8 5.2 13 4.2 9.2c3.4.8 6 3.2 7.8 7.3z"/><path d="M12 16.5c4-.7 6.8-3.5 7.8-7.3-3.4.8-6 3.2-7.8 7.3z"/><line x1="6" y1="19.5" x2="18" y2="19.5"/></svg>',
        },
        {
          id: 'merdeka',
          name: '17 Agustus',
          color: '#dc2626',
          icon: '<svg viewBox="0 0 24 24"><line x1="5" y1="3" x2="5" y2="21"/><path d="M5 4h13l-2.2 4.2L18 12.5H5"/><line x1="5" y1="8.3" x2="16" y2="8.3"/></svg>',
        },
      ],
    },
  ];

  const THEME_NAMES = {};
  THEME_GROUPS.forEach((g) => g.items.forEach((it) => (THEME_NAMES[it.id] = it.name)));

  function detectAutoTheme(dateInput) {
    const d = dateInput || new Date();
    const m = d.getMonth() + 1; // 1-12
    const day = d.getDate();

    if (m === 12) return 'natal';
    if (m === 8 && day >= 8 && day <= 25) return 'merdeka';
    if ((m === 1 && day >= 20) || (m === 2 && day <= 15)) return 'imlek';
    if (m === 3 && day >= 18 && day <= 26) return 'nyepi';
    if (m === 2 && day >= 16) return 'ramadan';
    if (m === 3 && day <= 17) return 'ramadan';
    if (m === 5 && day >= 10 && day <= 31) return 'waisak';

    // Seasonal fallback
    if (m >= 3 && m <= 5) return 'spring';
    if (m >= 6 && m <= 8) return 'summer';
    if (m >= 9 && m <= 11) return 'autumn';
    return 'winter';
  }

  // Static Google-Doodle-style emblem placed right after "Talangin" in the header (0 movement overhead)
  const BRAND_ACCENT_HTML = {
    natal: '<img class="brand-accent-img" src="assets/santa-sleigh.jpg" alt="" />',
    imlek: '<img class="brand-accent-img" src="assets/imlek-dragon.jpg" alt="" />',
    ramadan: '<img class="brand-accent-img accent-plain-png" src="assets/ramadan-bedug.png" alt="" />',
    waisak: '<img class="brand-accent-img" src="assets/waisak-borobudur.jpg" alt="" />',
    nyepi: '<img class="brand-accent-img accent-screen" src="assets/nyepi-pura.jpg" alt="" />',
    merdeka: '<img class="brand-accent-img" src="assets/merdeka-tarik.jpg" alt="" />',
  };

  // Static tasteful background silhouettes per holiday theme
  const DECOR_HTML = {
    natal: `
      <div class="decor-bottom-right" aria-hidden="true">
        <svg width="160" height="170" viewBox="0 0 160 170" fill="none">
          <path d="M108 16L74 74h20L62 124h24L52 170h112L130 124h22L122 74h18L108 16z" fill="#14532d"/>
          <circle cx="108" cy="14" r="5" fill="#d97706"/>
          <path d="M42 62L22 102h13L16 140h16L10 170h64L52 140h14L48 102h12L42 62z" fill="#166534" opacity="0.75"/>
        </svg>
      </div>
      <div class="decor-bottom-left" aria-hidden="true">
        <svg width="110" height="130" viewBox="0 0 110 130" fill="none">
          <path d="M48 18L22 68h16L14 104h20L8 130h80L64 104h18L58 68h14L48 18z" fill="#166534"/>
        </svg>
      </div>
    `,
    ramadan: `
      <div class="decor-top-right lantern-sway" aria-hidden="true" style="opacity:0.42">
        <svg width="72" height="150" viewBox="0 0 72 150" fill="none">
          <line x1="36" y1="0" x2="36" y2="42" stroke="#f59e0b" stroke-width="1.6"/>
          <path d="M24 52c0-7 5-12 12-12s12 5 12 12H24z" fill="#f59e0b"/>
          <rect x="20" y="52" width="32" height="46" rx="8" stroke="#fbbf24" stroke-width="2" fill="rgba(253, 224, 71, 0.22)"/>
          <path d="M36 62v26M26 75h20" stroke="#fde68a" stroke-width="1.4" opacity="0.7"/>
          <path d="M26 98h20l-6 12h-8l-6-12z" fill="#f59e0b"/>
          <line x1="36" y1="110" x2="36" y2="128" stroke="#fbbf24" stroke-width="1.5"/>
        </svg>
      </div>
      <div class="decor-top-left" aria-hidden="true" style="opacity:0.42">
        <svg width="70" height="70" viewBox="0 0 70 70" fill="none">
          <path d="M44 12a22 22 0 1 0 16 38A17 17 0 1 1 44 12z" fill="#fde68a"/>
        </svg>
      </div>
      <div class="scene-bottom-right scene-ramadan-night" aria-hidden="true">
        <img class="scene-asset-img" src="assets/ramadan-scene.jpg" alt="" />
      </div>
    `,
    imlek: `
      <div class="decor-top-right lantern-sway" aria-hidden="true">
        <svg width="74" height="140" viewBox="0 0 74 140" fill="none">
          <line x1="37" y1="0" x2="37" y2="34" stroke="#b45309" stroke-width="1.8"/>
          <rect x="27" y="34" width="20" height="6" rx="2" fill="#d97706"/>
          <ellipse cx="37" cy="64" rx="22" ry="24" fill="#be123c"/>
          <ellipse cx="37" cy="64" rx="11" ry="24" stroke="#facc15" stroke-width="1.2" opacity="0.65"/>
          <rect x="27" y="88" width="20" height="6" rx="2" fill="#d97706"/>
          <line x1="37" y1="94" x2="37" y2="122" stroke="#be123c" stroke-width="2"/>
        </svg>
      </div>
      <div class="decor-top-left lantern-sway" style="animation-delay: -2s" aria-hidden="true">
        <svg width="58" height="115" viewBox="0 0 74 140" fill="none">
          <line x1="37" y1="0" x2="37" y2="28" stroke="#b45309" stroke-width="1.8"/>
          <rect x="27" y="28" width="20" height="6" rx="2" fill="#d97706"/>
          <ellipse cx="37" cy="58" rx="22" ry="24" fill="#be123c"/>
          <ellipse cx="37" cy="58" rx="11" ry="24" stroke="#facc15" stroke-width="1.2" opacity="0.65"/>
          <rect x="27" y="82" width="20" height="6" rx="2" fill="#d97706"/>
          <line x1="37" y1="88" x2="37" y2="112" stroke="#be123c" stroke-width="2"/>
        </svg>
      </div>
    `,
    nyepi: `
      <div class="decor-top-right" aria-hidden="true">
        <svg width="70" height="70" viewBox="0 0 70 70" fill="none">
          <path d="M44 12a22 22 0 1 0 16 38A17 17 0 1 1 44 12z" fill="#fde047"/>
        </svg>
      </div>
      <div class="scene-bottom-right scene-screen" aria-hidden="true">
        <img class="scene-asset-img" src="assets/nyepi-pura.jpg" alt="" />
      </div>
    `,
    waisak: `
      <div class="scene-bottom-right" aria-hidden="true">
        <img class="scene-asset-img" src="assets/waisak-borobudur.jpg" alt="" />
      </div>
    `,
    merdeka: `
      <svg class="merdeka-bunting" viewBox="0 0 1200 44" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 4 Q 300 22 600 6 Q 900 22 1200 4" fill="none" stroke="#dc2626" stroke-width="1.5" opacity="0.7"/>
        <polygon points="40,7 64,9 52,28" fill="#dc2626"/>
        <polygon points="90,10 114,12 102,31" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="140,13 164,14 152,33" fill="#dc2626"/>
        <polygon points="190,15 214,15 202,34" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="240,16 264,16 252,35" fill="#dc2626"/>
        <polygon points="290,16 314,16 302,35" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="340,15 364,14 352,33" fill="#dc2626"/>
        <polygon points="390,14 414,12 402,31" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="440,12 464,10 452,29" fill="#dc2626"/>
        <polygon points="490,9 514,8 502,27" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="540,7 564,6 552,25" fill="#dc2626"/>
        <polygon points="636,6 660,7 648,25" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="686,8 710,9 698,27" fill="#dc2626"/>
        <polygon points="736,10 760,12 748,29" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="786,12 810,14 798,31" fill="#dc2626"/>
        <polygon points="836,14 860,15 848,33" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="886,16 910,16 898,35" fill="#dc2626"/>
        <polygon points="936,16 960,16 948,35" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="986,15 1010,15 998,34" fill="#dc2626"/>
        <polygon points="1036,14 1060,13 1048,33" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
        <polygon points="1086,12 1110,10 1098,31" fill="#dc2626"/>
        <polygon points="1136,9 1160,7 1148,28" fill="#ffffff" stroke="#dc2626" stroke-width="1"/>
      </svg>
      <div class="scene-bottom-left" aria-hidden="true">
        <img class="scene-asset-img" src="assets/merdeka-tarik.jpg" alt="" />
      </div>
      <div class="scene-bottom-right scene-panjat" aria-hidden="true">
        <img class="scene-asset-img" src="assets/merdeka-panjat.jpg" alt="" />
      </div>
    `,
  };

  let animFrameId = null;
  let lastFrameTime = 0;
  let particles = [];
  let spriteCache = {};
  let activeResolvedTheme = 'plain';
  let canvasEl = null;
  let ctx = null;
  const FRAME_INTERVAL_MS = 33; // ~30fps: silky smooth, half the CPU/GPU load

  function isReducedMotion() {
    try {
      const saved = localStorage.getItem(MOTION_STORAGE_KEY);
      if (saved !== null) return saved === 'true';
    } catch (_) {}
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function setReducedMotion(val) {
    try {
      localStorage.setItem(MOTION_STORAGE_KEY, val ? 'true' : 'false');
    } catch (_) {}
    document.documentElement.setAttribute('data-reduced-motion', val ? 'true' : 'false');
    if (val) {
      stopParticles();
    } else {
      startParticles(activeResolvedTheme);
    }
  }

  function getSavedTheme() {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) || 'auto';
    } catch (_) {
      return 'auto';
    }
  }

  function saveTheme(themeId) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeId || 'auto');
    } catch (_) {}
  }

  // Detailed Canvas particle shape helpers
  function drawSnowflake(ctx, r) {
    ctx.lineWidth = Math.max(0.9, r * 0.14);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((Math.PI / 3) * i);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      // Two pairs of crystalline side branches
      ctx.moveTo(0, -r * 0.48);
      ctx.lineTo(-r * 0.24, -r * 0.72);
      ctx.moveTo(0, -r * 0.48);
      ctx.lineTo(r * 0.24, -r * 0.72);
      ctx.moveTo(0, -r * 0.74);
      ctx.lineTo(-r * 0.16, -r * 0.9);
      ctx.moveTo(0, -r * 0.74);
      ctx.lineTo(r * 0.16, -r * 0.9);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawMapleLeaf(ctx, r) {
    const s = r * 0.16;
    ctx.beginPath();
    ctx.moveTo(0, -6.5 * s);
    ctx.lineTo(1.1 * s, -3.5 * s);
    ctx.lineTo(3.2 * s, -4.6 * s);
    ctx.lineTo(2.4 * s, -1.8 * s);
    ctx.lineTo(5.6 * s, -1.6 * s);
    ctx.lineTo(3.5 * s, 0.4 * s);
    ctx.lineTo(4.6 * s, 2.2 * s);
    ctx.lineTo(1.6 * s, 1.8 * s);
    ctx.lineTo(2.0 * s, 3.6 * s);
    ctx.lineTo(0.35 * s, 2.8 * s);
    ctx.lineTo(0.35 * s, 5.8 * s);
    ctx.lineTo(-0.35 * s, 5.8 * s);
    ctx.lineTo(-0.35 * s, 2.8 * s);
    ctx.lineTo(-2.0 * s, 3.6 * s);
    ctx.lineTo(-1.6 * s, 1.8 * s);
    ctx.lineTo(-4.6 * s, 2.2 * s);
    ctx.lineTo(-3.5 * s, 0.4 * s);
    ctx.lineTo(-5.6 * s, -1.6 * s);
    ctx.lineTo(-2.4 * s, -1.8 * s);
    ctx.lineTo(-3.2 * s, -4.6 * s);
    ctx.lineTo(-1.1 * s, -3.5 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawSakuraPetal(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, r);
    ctx.bezierCurveTo(-r * 0.85, r * 0.35, -r * 0.75, -r * 0.65, -r * 0.18, -r * 0.95);
    ctx.lineTo(0, -r * 0.68);
    ctx.lineTo(r * 0.18, -r * 0.95);
    ctx.bezierCurveTo(r * 0.75, -r * 0.65, r * 0.85, r * 0.35, 0, r);
    ctx.closePath();
    ctx.fill();
  }

  function drawSparkleStar(ctx, r) {
    const inner = r * 0.28;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : inner;
      const a = (Math.PI / 4) * i;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Pre-render detailed shapes once into tiny offscreen canvases for ultra-fast drawing
  function makeSprite(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d');
    sctx.translate(size / 2, size / 2);
    drawFn(sctx, size * 0.42);
    return c;
  }

  function buildSpritesForTheme(theme) {
    spriteCache = {};
    if (theme === 'natal') {
      spriteCache.main = makeSprite(32, (sctx, r) => {
        sctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        drawSnowflake(sctx, r);
      });
    } else if (theme === 'winter') {
      spriteCache.main = makeSprite(32, (sctx, r) => {
        sctx.strokeStyle = 'rgba(96, 165, 250, 0.85)';
        drawSnowflake(sctx, r);
      });
    } else if (theme === 'spring') {
      spriteCache.a = makeSprite(28, (sctx, r) => {
        sctx.fillStyle = '#f472b6';
        drawSakuraPetal(sctx, r);
      });
      spriteCache.b = makeSprite(28, (sctx, r) => {
        sctx.fillStyle = '#f9a8d4';
        drawSakuraPetal(sctx, r);
      });
    } else if (theme === 'autumn') {
      spriteCache.a = makeSprite(32, (sctx, r) => {
        sctx.fillStyle = '#d97706';
        drawMapleLeaf(sctx, r);
      });
      spriteCache.b = makeSprite(32, (sctx, r) => {
        sctx.fillStyle = '#ea580c';
        drawMapleLeaf(sctx, r);
      });
      spriteCache.c = makeSprite(32, (sctx, r) => {
        sctx.fillStyle = '#9a3412';
        drawMapleLeaf(sctx, r);
      });
    } else if (theme === 'summer') {
      spriteCache.main = makeSprite(40, (sctx, r) => {
        // Glossy vibrant sunlit tropical bubble
        const grad = sctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.65)');
        grad.addColorStop(0.65, 'rgba(251, 191, 36, 0.16)');
        grad.addColorStop(1, 'rgba(249, 115, 22, 0.34)');
        sctx.fillStyle = grad;
        sctx.beginPath();
        sctx.arc(0, 0, r, 0, Math.PI * 2);
        sctx.fill();
        sctx.strokeStyle = 'rgba(249, 115, 22, 0.38)';
        sctx.lineWidth = 1.2;
        sctx.stroke();
        sctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        sctx.beginPath();
        sctx.arc(-r * 0.35, -r * 0.35, r * 0.2, 0, Math.PI * 2);
        sctx.fill();
      });
    } else if (theme === 'ramadan' || theme === 'imlek') {
      spriteCache.main = makeSprite(24, (sctx, r) => {
        sctx.fillStyle = theme === 'imlek' ? '#f59e0b' : '#d97706';
        drawSparkleStar(sctx, r);
      });
    } else if (theme === 'nyepi') {
      spriteCache.main = makeSprite(20, (sctx, r) => {
        sctx.fillStyle = '#e0e7ff';
        drawSparkleStar(sctx, r);
      });
    } else if (theme === 'waisak') {
      spriteCache.main = makeSprite(44, (sctx, r) => {
        const glow = sctx.createRadialGradient(0, 0, 1, 0, 0, r * 1.15);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.42)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        sctx.fillStyle = glow;
        sctx.beginPath();
        sctx.arc(0, 0, r * 1.15, 0, Math.PI * 2);
        sctx.fill();
        sctx.fillStyle = '#f59e0b';
        sctx.beginPath();
        sctx.roundRect(-r * 0.35, -r * 0.55, r * 0.7, r * 0.92, 3);
        sctx.fill();
        sctx.fillStyle = '#fef3c7';
        sctx.beginPath();
        sctx.arc(0, r * 0.14, r * 0.2, 0, Math.PI * 2);
        sctx.fill();
      });
    }
  }

  function createParticlesForTheme(theme, w, h) {
    const list = [];
    if (theme === 'plain' || theme === 'dark') return list;

    // Denser 4-season particles (still ultra-light via cached sprites @ 30fps)
    const countMap = {
      natal: 46,
      winter: 54,
      spring: 44,
      autumn: 40,
      summer: 34,
      ramadan: 32,
      imlek: 32,
      nyepi: 54,
      waisak: 20,
      merdeka: 34,
    };
    const count = countMap[theme] || 0;

    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        size:
          theme === 'natal' || theme === 'winter'
            ? 11 + Math.random() * 14
            : theme === 'waisak'
            ? 24 + Math.random() * 16
            : theme === 'summer'
            ? 16 + Math.random() * 24
            : theme === 'autumn'
            ? 15 + Math.random() * 14
            : theme === 'spring'
            ? 12 + Math.random() * 12
            : 8 + Math.random() * 10,
        vx: (Math.random() - 0.5) * (theme === 'nyepi' ? 0.05 : 0.7),
        vy:
          theme === 'waisak' || theme === 'summer'
            ? -(0.45 + Math.random() * 0.75)
            : theme === 'ramadan' || theme === 'imlek'
            ? -(0.18 + Math.random() * 0.35)
            : theme === 'nyepi'
            ? 0
            : 0.65 + Math.random() * 1.1,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.035,
        alpha: 0.34 + Math.random() * 0.48,
        phase: Math.random() * Math.PI * 2,
        tint: Math.random(),
      });
    }
    return list;
  }

  function drawFrame(theme, now) {
    animFrameId = requestAnimationFrame((ts) => drawFrame(theme, ts));

    // Pause work while tab is hidden or within 30fps throttle window
    if (document.hidden) return;
    if (now && now - lastFrameTime < FRAME_INTERVAL_MS) return;
    lastFrameTime = now || performance.now();

    if (!canvasEl || !ctx) return;
    const w = canvasEl.width;
    const h = canvasEl.height;
    ctx.clearRect(0, 0, w, h);

    for (const p of particles) {
      p.phase += 0.035;
      p.angle += p.spin;
      p.x += p.vx + Math.sin(p.phase) * (theme === 'nyepi' ? 0 : 0.45);
      p.y += p.vy;

      if (p.y > h + 30) {
        p.y = -24;
        p.x = Math.random() * w;
      } else if (p.y < -36) {
        p.y = h + 24;
        p.x = Math.random() * w;
      }
      if (p.x > w + 30) p.x = -24;
      if (p.x < -30) p.x = w + 24;

      ctx.save();
      if (theme === 'natal' || theme === 'winter') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = p.alpha;
        ctx.drawImage(spriteCache.main, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (theme === 'spring') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, 0.65 + 0.35 * Math.abs(Math.cos(p.phase)));
        ctx.globalAlpha = p.alpha * 0.7;
        const sp = p.tint > 0.5 ? spriteCache.a : spriteCache.b;
        ctx.drawImage(sp, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (theme === 'autumn') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.scale(1, 0.6 + 0.4 * Math.abs(Math.cos(p.phase * 0.8)));
        ctx.globalAlpha = p.alpha * 0.6;
        const sp = p.tint > 0.66 ? spriteCache.a : p.tint > 0.33 ? spriteCache.b : spriteCache.c;
        ctx.drawImage(sp, -p.size / 2, -p.size / 2, p.size, p.size);
      } else if (theme === 'summer') {
        ctx.globalAlpha = p.alpha * 0.85;
        ctx.drawImage(spriteCache.main, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (theme === 'ramadan' || theme === 'imlek' || theme === 'nyepi') {
        const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(p.phase));
        ctx.globalAlpha = p.alpha * twinkle * (theme === 'nyepi' ? 0.95 : 0.75);
        ctx.drawImage(spriteCache.main, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (theme === 'waisak') {
        ctx.globalAlpha = p.alpha * 0.85;
        ctx.drawImage(spriteCache.main, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (theme === 'merdeka') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.tint > 0.45 ? '#dc2626' : '#d97706';
        ctx.globalAlpha = p.alpha * 0.45;
        ctx.fillRect(-p.size * 0.35, -p.size * 0.18, p.size * 0.7, p.size * 0.36);
      }
      ctx.restore();
    }
  }

  function stopParticles() {
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    if (ctx && canvasEl) {
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
    }
  }

  function resizeCanvas() {
    if (!canvasEl) return;
    canvasEl.width = window.innerWidth;
    canvasEl.height = window.innerHeight;
  }

  function startParticles(theme) {
    stopParticles();
    if (isReducedMotion() || theme === 'plain' || theme === 'dark') return;
    if (!canvasEl) return;
    resizeCanvas();
    buildSpritesForTheme(theme);
    particles = createParticlesForTheme(theme, canvasEl.width, canvasEl.height);
    if (particles.length > 0) {
      lastFrameTime = 0;
      drawFrame(theme, performance.now());
    }
  }

  function applyTheme(selectedId) {
    const choice = selectedId || 'auto';
    const resolved = choice === 'auto' ? detectAutoTheme() : choice;
    activeResolvedTheme = resolved;

    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.setAttribute('data-reduced-motion', isReducedMotion() ? 'true' : 'false');

    const decorEl = document.getElementById('ambientDecor');
    if (decorEl) {
      decorEl.innerHTML = DECOR_HTML[resolved] || '';
    }

    const brandAccentEl = document.getElementById('brandThemeAccent');
    if (brandAccentEl) {
      brandAccentEl.innerHTML = BRAND_ACCENT_HTML[resolved] || '';
    }

    startParticles(resolved);
    return { choice, resolved };
  }

  function initThemeSystem() {
    canvasEl = document.getElementById('ambientCanvas');
    if (canvasEl) {
      ctx = canvasEl.getContext('2d');
      window.addEventListener('resize', () => {
        resizeCanvas();
        if (!isReducedMotion() && activeResolvedTheme !== 'plain' && activeResolvedTheme !== 'dark') {
          particles = createParticlesForTheme(activeResolvedTheme, canvasEl.width, canvasEl.height);
        }
      });
    }
    return applyTheme(getSavedTheme());
  }

  global.ThemeEngine = {
    THEME_GROUPS,
    THEME_NAMES,
    detectAutoTheme,
    getSavedTheme,
    saveTheme,
    isReducedMotion,
    setReducedMotion,
    applyTheme,
    initThemeSystem,
  };
})(window);
