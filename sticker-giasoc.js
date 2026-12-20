// ==========================================================================
// STICKER GALLERY HUB & CÁC MẪU STICKER BÁT GIÁC (TGDD / ĐMX):
//   - giasoc    : Giá Sốc (00K)
//   - gachgia   : Gạch Giá dưới 1 triệu (000.000Đ gạch ngang + 000.000Đ đậm)
//   - gachgia1m : Gạch Giá lớn hơn 1 triệu (00.000.000Đ condensed gạch ngang + đậm)
//   - giamsoc   : Giảm Sốc phần trăm (-00% với dấu % căn đáy)
// Hoàn toàn độc lập với sticker.js (không sửa bất kỳ dòng code cũ nào!).
// ==========================================================================

(function () {
  'use strict';

  const GS_FRAME_URL = 'assets/sticker-giasoc-frame-bw.png?v=20261220_v1';
  const GS_BRANDBAR_URL = 'assets/sticker-giasoc-brandbar-bw.png?v=20261220_v1';

  const GS_A4_W_MM = 210;
  const GS_A4_H_MM = 297;
  const GS_A4_W_PX = 793.7;
  const GS_A4_H_PX = 1122.5;
  const GS_CANVAS_SIZE = 2000;
  const GS_OCT_RADIUS = 980;

  const GS_LAYOUT_SPECS = {
    1: { cols: 1, rows: 1, defaultSizeMm: 194, minMm: 120, maxMm: 196, colGapMm: 0, rowGapMm: 0 },
    2: { cols: 1, rows: 2, defaultSizeMm: 138, minMm: 90, maxMm: 140, colGapMm: 0, rowGapMm: 3 },
    4: { cols: 2, rows: 2, defaultSizeMm: 94, minMm: 65, maxMm: 96, colGapMm: 4, rowGapMm: 8 },
    6: { cols: 2, rows: 3, defaultSizeMm: 90, minMm: 60, maxMm: 91, colGapMm: 4, rowGapMm: 4 }
  };

  // Quy chuẩn chung cho tất cả mẫu Sticker hiện tại và mở rộng về sau
  const STICKER_A4_STANDARD = {
    paperWidthMm: 210,
    paperHeightMm: 297,
    safePrintMarginMm: 7.8,
    cutGuideOffsetMm: 2,
    defaultShowCutGuides: true,
    defaultBgMode: 'bw',
    defaultPageCount: 1,
    defaultViewMode: 'a4',
    printButtonLabel: 'IN NGAY',
    uppercasePromoText: true,
    galleryColumnsDesktop: 4,
    hideHeaderActionsAndFirebase: true,
    hidePreviewToolbarAndCrumb: true,
    hideSidebarMetaCards: true,
    octagonLayouts: GS_LAYOUT_SPECS,
    diamondLayouts: {
      1: { defaultSizeMm: 192, gapMm: 0 },
      2: { defaultSizeMm: 136, gapMm: 5 }
    }
  };

  const GS_VARIANTS = {
    giasoc: {
      id: 'giasoc',
      storageKey: 'phanca_giasoc_sticker_config_v4',
      filePrefix: 'GiaSoc',
      crumbTitle: 'Sticker Giá Sốc',
      panelTitle: 'STICKER GIÁ SỐC — IN A4 ĐỨNG',
      panelSub: 'Khung bát giác viền đen đôi + Logo TGDD & ĐMX chuẩn 100% ảnh mẫu',
      hasOldPrice: false,
      priceStyle: 'avo',
      defaultHeading: 'GIÁ SỐC',
      defaultOldPrice: '',
      defaultPrice: '00K',
      priceLabel: 'Mức giá sốc (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: 99K, 199K, 490K, 1.990K...',
      pricePresets: ['00K', '99K', '199K', '299K', '490K', '990K', '-50%']
    },
    gachgia: {
      id: 'gachgia',
      storageKey: 'phanca_gachgia_sticker_config_v3',
      filePrefix: 'GachGia',
      crumbTitle: 'Gạch Giá',
      panelTitle: 'STICKER GẠCH GIÁ — IN A4 ĐỨNG',
      panelSub: 'Mẫu gạch giá gốc & giá giảm nổi bật dưới 1 triệu',
      hasOldPrice: true,
      priceStyle: 'strike_avo',
      defaultHeading: 'GIẢM SỐC',
      defaultOldPrice: '000.000Đ',
      defaultPrice: '000.000Đ',
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 690.000Đ, 990.000Đ...',
      priceLabel: 'Giá giảm (in đậm bên dưới):',
      pricePlaceholder: 'VD: 390.000Đ, 490.000Đ...',
      pricePresets: ['000.000Đ', '290.000Đ', '490.000Đ', '690.000Đ', '890.000Đ']
    },
    gachgia1m: {
      id: 'gachgia1m',
      storageKey: 'phanca_gachgia1m_sticker_config_v3',
      filePrefix: 'GachGia_Tren1Trieu',
      crumbTitle: 'Gạch Giá (> 1 Triệu)',
      panelTitle: 'GẠCH GIÁ (> 1 TRIỆU) — IN A4 ĐỨNG',
      panelSub: 'Mẫu gạch giá chữ cao gọn chuyên dụng cho giá từ 1 triệu trở lên',
      hasOldPrice: true,
      priceStyle: 'strike_condensed',
      defaultHeading: 'GIẢM SỐC',
      defaultOldPrice: '00.000.000Đ',
      defaultPrice: '00.000.000Đ',
      oldPriceLabel: 'Giá gốc (gạch ngang phía trên):',
      oldPricePlaceholder: 'VD: 5.490.000Đ, 14.990.000Đ...',
      priceLabel: 'Giá giảm (in đậm bên dưới):',
      pricePlaceholder: 'VD: 3.490.000Đ, 10.990.000Đ...',
      pricePresets: ['00.000.000Đ', '2.990.000Đ', '5.490.000Đ', '10.990.000Đ']
    },
    giamsoc: {
      id: 'giamsoc',
      storageKey: 'phanca_giamsoc_sticker_config_v3',
      filePrefix: 'GiamSoc_PhanTram',
      crumbTitle: 'Giảm Sốc %',
      panelTitle: 'STICKER GIẢM SỐC % — IN A4 ĐỨNG',
      panelSub: 'Mẫu phần trăm giảm sốc cỡ đại chuẩn 100% ảnh mẫu',
      hasOldPrice: false,
      priceStyle: 'percent',
      defaultHeading: 'GIẢM SỐC',
      defaultOldPrice: '',
      defaultPrice: '-00%',
      priceLabel: 'Mức giảm phần trăm (hiển thị lớn nhất):',
      pricePlaceholder: 'VD: -10%, -20%, -30%, -50%...',
      pricePresets: ['-00%', '-10%', '-20%', '-30%', '-40%', '-50%']
    }
  };

  let activeView = 'gallery'; // 'gallery' | 'tet' | 'giasoc' | 'gachgia' | 'gachgia1m' | 'giamsoc'
  let activeVariantId = 'giasoc';
  let gsState = buildDefaultStateForVariant('giasoc');
  const gsImgCache = {};
  let gsLastKey = '';
  let gsLastDataUrl = '';
  let gsRenderSeq = 0;
  let gsTextDebounce = null;
  let gsResizeTimer = null;
  let gsExportingPdf = false;

  function getActiveVariant() {
    return GS_VARIANTS[activeVariantId] || GS_VARIANTS.giasoc;
  }

  function buildDefaultStateForVariant(variantId) {
    const v = GS_VARIANTS[variantId] || GS_VARIANTS.giasoc;
    return {
      variant: v.id,
      heading: v.defaultHeading,
      productName: 'TÊN SẢN PHẨM',
      oldPriceText: v.defaultOldPrice || '',
      priceText: v.defaultPrice,
      priceScale: 100,
      showBrandBar: true,
      showTime: true,
      timeLabel: 'THỜI GIAN ÁP DỤNG:',
      timeValue: '00.00 - 00.00',
      bgMode: 'bw',
      perPage: 2,
      sizeByLayout: { 1: 194, 2: 138, 4: 94, 6: 90 },
      pageCount: 1,
      showCutGuides: true,
      viewMode: 'a4'
    };
  }

  function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toUpperVi(str) {
    return String(str == null ? '' : str).trim().toLocaleUpperCase('vi-VN');
  }

  // --------------------------------------------------------------------------
  // 1. GALLERY HUB ROUTER (CHỌN MẪU STICKER -> MỞ CHI TIẾT TUỲ CHỈNH & IN)
  // --------------------------------------------------------------------------

  function openStickerView(viewName) {
    const isOctVariant = !!GS_VARIANTS[viewName];
    const target = (viewName === 'tet' || isOctVariant) ? viewName : 'gallery';
    activeView = target;

    const hub = document.getElementById('stGalleryHub');
    const tetWrap = document.getElementById('stDetailTetWrap');
    const gsWrap = document.getElementById('stDetailGiaSocWrap');

    if (hub) hub.classList.toggle('hidden', target !== 'gallery');
    if (tetWrap) tetWrap.classList.toggle('hidden', target !== 'tet');
    if (gsWrap) gsWrap.classList.toggle('hidden', !isOctVariant);

    if (target === 'tet') {
      if (typeof window.renderStickerTab === 'function') {
        window.renderStickerTab();
      }
    } else if (isOctVariant) {
      selectOctagonVariant(target);
      renderGiaSocTab();
    }

    try {
      const sec = document.getElementById('sectionSticker');
      if (sec && typeof sec.scrollIntoView === 'function' && window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (e) { }
  }

  function selectOctagonVariant(variantId) {
    activeVariantId = GS_VARIANTS[variantId] ? variantId : 'giasoc';
    gsLastKey = '';
    gsLastDataUrl = '';
    loadGsState(activeVariantId);
    applyVariantUiChrome();
  }

  function applyVariantUiChrome() {
    const v = getActiveVariant();
    const setTxt = (id, t) => {
      const el = document.getElementById(id);
      if (el) el.textContent = t;
    };

    setTxt('gsDetailCrumbTitle', v.crumbTitle);
    setTxt('gsPanelTitle', v.panelTitle);
    setTxt('gsPanelSubtitle', v.panelSub);
    setTxt('gsPriceInputLabel', v.priceLabel);

    const priceInp = document.getElementById('gsInputPrice');
    if (priceInp) {
      priceInp.placeholder = v.pricePlaceholder;
      priceInp.value = gsState.priceText;
    }

    const oldWrap = document.getElementById('gsOldPriceFieldWrap');
    if (oldWrap) oldWrap.classList.toggle('is-hidden-group', !v.hasOldPrice);

    const oldLbl = document.getElementById('gsOldPriceLabel');
    if (oldLbl && v.oldPriceLabel) oldLbl.textContent = v.oldPriceLabel;

    const oldInp = document.getElementById('gsInputOldPrice');
    if (oldInp) {
      if (v.oldPricePlaceholder) oldInp.placeholder = v.oldPricePlaceholder;
      oldInp.value = gsState.oldPriceText || '';
    }

    const headInp = document.getElementById('gsInputHeading');
    if (headInp) headInp.value = gsState.heading;
    const prodInp = document.getElementById('gsInputProduct');
    if (prodInp) prodInp.value = gsState.productName;

    // Cập nhật nhanh danh sách nút chọn giá gợi ý theo từng mẫu
    const presetsWrap = document.getElementById('gsPricePresetsWrap');
    if (presetsWrap) {
      presetsWrap.innerHTML = v.pricePresets
        .map(p => `<button type="button" class="gs-preset-btn gs-price-preset" data-price="${escapeHtml(p)}">${escapeHtml(p)}</button>`)
        .join('');
    }
  }

  function bindGalleryHubEvents() {
    const mapCards = [
      ['stCardOpenTet', 'tet'],
      ['stCardOpenGiaSoc', 'giasoc'],
      ['stCardOpenGachGia', 'gachgia'],
      ['stCardOpenGachGia1M', 'gachgia1m'],
      ['stCardOpenGiamSoc', 'giamsoc']
    ];
    mapCards.forEach(([id, view]) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => openStickerView(view));
    });

    document.querySelectorAll('.st-btn-back-hub').forEach(btn => {
      btn.addEventListener('click', () => openStickerView('gallery'));
    });

    const tabStickerBtn = document.getElementById('tabNavSticker');
    if (tabStickerBtn) {
      tabStickerBtn.addEventListener('click', () => {
        if (activeView !== 'gallery') {
          openStickerView('gallery');
        }
      });
    }
  }

  // --------------------------------------------------------------------------
  // 2. PERSISTENCE PER VARIANT
  // --------------------------------------------------------------------------

  function loadGsState(variantId) {
    const v = GS_VARIANTS[variantId || activeVariantId] || GS_VARIANTS.giasoc;
    const merged = buildDefaultStateForVariant(v.id);
    try {
      const raw = localStorage.getItem(v.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.heading === 'string') merged.heading = parsed.heading;
          if (typeof parsed.productName === 'string') merged.productName = parsed.productName;
          if (typeof parsed.oldPriceText === 'string') merged.oldPriceText = parsed.oldPriceText;
          if (typeof parsed.priceText === 'string') merged.priceText = parsed.priceText;
          merged.priceScale = clampInt(parsed.priceScale, 70, 125, 100);
          merged.showBrandBar = parsed.showBrandBar !== false;
          merged.showTime = parsed.showTime !== false;
          if (typeof parsed.timeLabel === 'string') merged.timeLabel = parsed.timeLabel;
          if (typeof parsed.timeValue === 'string') merged.timeValue = parsed.timeValue;
          merged.bgMode = 'bw';
          merged.perPage = GS_LAYOUT_SPECS[Number(parsed.perPage)] ? Number(parsed.perPage) : 2;
          merged.pageCount = clampInt(parsed.pageCount, 1, 50, 1);
          merged.showCutGuides = parsed.showCutGuides !== false;
          merged.viewMode = 'a4';

          if (parsed.sizeByLayout && typeof parsed.sizeByLayout === 'object') {
            [1, 2, 4, 6].forEach(k => {
              const spec = GS_LAYOUT_SPECS[k];
              merged.sizeByLayout[k] = clampInt(parsed.sizeByLayout[k], spec.minMm, spec.maxMm, spec.defaultSizeMm);
            });
          }
        }
      }
    } catch (e) { }
    gsState = merged;
  }

  function saveGsState() {
    try {
      const v = getActiveVariant();
      localStorage.setItem(v.storageKey, JSON.stringify(gsState));
    } catch (e) { }
  }

  function getGsLayoutSpec() {
    return GS_LAYOUT_SPECS[gsState.perPage] || GS_LAYOUT_SPECS[2];
  }

  function getGsActiveSizeMm() {
    const k = GS_LAYOUT_SPECS[gsState.perPage] ? gsState.perPage : 2;
    const spec = GS_LAYOUT_SPECS[k];
    return clampInt(gsState.sizeByLayout[k], spec.minMm, spec.maxMm, spec.defaultSizeMm);
  }

  function buildGsFileSlug() {
    const raw = `${gsState.productName || gsState.heading || 'Sticker'}_${gsState.priceText || ''}`;
    const ascii = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return (ascii || 'Sticker').slice(0, 32);
  }

  // --------------------------------------------------------------------------
  // 3. 2000x2000 OCTAGON CANVAS COMPOSITOR (4 VARIANTS — 100% EXACT FONTS)
  // --------------------------------------------------------------------------

  function loadGsImage(url) {
    if (gsImgCache[url]) return Promise.resolve(gsImgCache[url]);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        gsImgCache[url] = img;
        resolve(img);
      };
      img.onerror = () => reject(new Error('Không tải được khung Sticker: ' + url));
      img.src = url;
    });
  }

  async function ensureGsFontsLoaded(sampleStr) {
    try {
      if (document.fonts && typeof document.fonts.load === 'function') {
        const s = sampleStr || 'GIÁ SỐC GIẢM SỐC TÊN SẢN PHẨM 000.000Đ -00% THỜI GIAN ÁP DỤNG';
        await Promise.race([
          Promise.all([
            document.fonts.load('700 120px "UTM Avo"', s),
            document.fonts.load('400 120px "UTM Avo"', s),
            document.fonts.load('400 120px "UTM Impact"', s),
            document.fonts.load('500 120px "Oswald"', s),
            document.fonts.load('700 120px "Oswald"', s)
          ]),
          new Promise(res => setTimeout(res, 1800))
        ]);
      }
    } catch (e) { }
  }

  function traceOctagonPath(ctx, cx, cy, radius) {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = -Math.PI / 2 + k * (Math.PI / 4);
      const x = cx + radius * Math.cos(ang);
      const y = cy + radius * Math.sin(ang);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function measureTextWidthSafe(ctx, text, fallbackPx) {
    const m = ctx.measureText(text);
    return (m && typeof m.width === 'number' && m.width > 0) ? m.width : (text.length * fallbackPx * 0.56);
  }

  function fitSingleLineFontSize(ctx, text, fontBuilder, maxW, maxFs, minFs, extraTrackPx) {
    let fs = maxFs;
    const chars = Array.from(text);
    while (fs > minFs) {
      ctx.font = fontBuilder(fs);
      let w = measureTextWidthSafe(ctx, text, fs);
      if (extraTrackPx && chars.length > 1) {
        w += extraTrackPx * (chars.length - 1);
      }
      if (w <= maxW) break;
      fs = Math.max(minFs, Math.floor(fs * Math.min(0.95, maxW / w)));
    }
    return fs;
  }

  function drawTrackedText(ctx, text, centerX, centerY, trackPx, strokeW) {
    const chars = Array.from(text);
    if (!trackPx || chars.length <= 1) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (strokeW > 0) {
        ctx.lineWidth = strokeW;
        ctx.lineJoin = 'round';
        ctx.strokeText(text, centerX, centerY);
      }
      ctx.fillText(text, centerX, centerY);
      return;
    }

    const widths = chars.map(ch => measureTextWidthSafe(ctx, ch, 100));
    const totalW = widths.reduce((a, b) => a + b, 0) + trackPx * (chars.length - 1);
    let curX = centerX - totalW / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (strokeW > 0) {
      ctx.lineWidth = strokeW;
      ctx.lineJoin = 'round';
    }
    for (let i = 0; i < chars.length; i++) {
      const cx = curX + widths[i] / 2;
      if (strokeW > 0) ctx.strokeText(chars[i], cx, centerY);
      ctx.fillText(chars[i], cx, centerY);
      curX += widths[i] + trackPx;
    }
  }

  function drawStrikePrice(ctx, text, centerY, fontBuilder, maxW, maxFs, minFs) {
    const clean = String(text || '').trim();
    if (!clean) return;
    const fs = fitSingleLineFontSize(ctx, clean, fontBuilder, maxW, maxFs, minFs, 0);
    ctx.font = fontBuilder(fs);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, 1000, centerY);

    // Thanh gạch ngang sắc nét vươn nhẹ ra 2 bên giống 100% ảnh mẫu
    const tw = measureTextWidthSafe(ctx, clean, fs);
    const overhang = Math.round(fs * 0.28);
    const barH = Math.max(12, Math.round(fs * 0.095));
    const barY = Math.round(centerY - barH / 2);
    ctx.fillRect(Math.round(1000 - tw / 2 - overhang), barY, Math.round(tw + overhang * 2), barH);
  }

  function drawPercentPrice(ctx, text, centerY, userScale) {
    const clean = String(text || '').trim();
    if (!clean) return;
    const hasTrailingPct = clean.length > 1 && clean.endsWith('%');

    if (!hasTrailingPct) {
      const maxPriceW = Math.min(1540, Math.round(1400 * userScale));
      const baseMaxFs = Math.min(600, Math.round(540 * userScale));
      const f = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
      const fs = fitSingleLineFontSize(ctx, clean, f, maxPriceW, baseMaxFs, 120, 10);
      ctx.font = f(fs);
      drawTrackedText(ctx, clean, 1000, centerY, 10, Math.max(4, Math.round(fs * 0.036)));
      return;
    }

    const mainPart = clean.slice(0, -1);
    const pctRatio = 0.60;
    const maxW = Math.min(1560, Math.round(1420 * userScale));
    let mainFs = Math.min(620, Math.round(570 * userScale));
    const f = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;

    while (mainFs > 140) {
      const pctFs = Math.round(mainFs * pctRatio);
      ctx.font = f(mainFs);
      const wMain = measureTextWidthSafe(ctx, mainPart, mainFs);
      ctx.font = f(pctFs);
      const wPct = measureTextWidthSafe(ctx, '%', pctFs);
      const totalW = wMain + 12 + wPct;
      if (totalW <= maxW) break;
      mainFs = Math.max(140, Math.floor(mainFs * Math.min(0.95, maxW / totalW)));
    }

    const pctFs = Math.round(mainFs * pctRatio);
    ctx.font = f(mainFs);
    const wMain = measureTextWidthSafe(ctx, mainPart, mainFs);
    ctx.font = f(pctFs);
    const wPct = measureTextWidthSafe(ctx, '%', pctFs);
    const gap = 12;
    const totalW = wMain + gap + wPct;
    const startX = 1000 - totalW / 2;
    // Đặt baseline chung cho cả "-00" và "%" để dấu % căn đáy đúng 100% ảnh mẫu!
    const baselineY = Math.round(centerY + mainFs * 0.34);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';

    ctx.font = f(mainFs);
    const mainStroke = Math.max(6, Math.round(mainFs * 0.044));
    ctx.lineWidth = mainStroke;
    ctx.strokeText(mainPart, startX, baselineY);
    ctx.fillText(mainPart, startX, baselineY);

    ctx.font = f(pctFs);
    const pctStroke = Math.max(4, Math.round(pctFs * 0.04));
    ctx.lineWidth = pctStroke;
    ctx.strokeText('%', startX + wMain + gap, baselineY);
    ctx.fillText('%', startX + wMain + gap, baselineY);
  }

  async function ensureGiaSocDataUrl() {
    const v = getActiveVariant();
    const cacheKey = JSON.stringify({
      v: v.id,
      h: gsState.heading,
      p: gsState.productName,
      op: gsState.oldPriceText,
      pr: gsState.priceText,
      ps: gsState.priceScale,
      bb: gsState.showBrandBar,
      st: gsState.showTime,
      tl: gsState.timeLabel,
      tv: gsState.timeValue,
      bg: gsState.bgMode
    });

    if (cacheKey === gsLastKey && gsLastDataUrl) {
      return gsLastDataUrl;
    }

    const sample = `${gsState.heading} ${gsState.productName} ${gsState.oldPriceText} ${gsState.priceText} ${gsState.timeLabel} ${gsState.timeValue}`;
    const [frameImg, brandBarImg] = await Promise.all([
      loadGsImage(GS_FRAME_URL),
      gsState.showBrandBar ? loadGsImage(GS_BRANDBAR_URL).catch(() => null) : Promise.resolve(null),
      ensureGsFontsLoaded(sample)
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = GS_CANVAS_SIZE;
    canvas.height = GS_CANVAS_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);

    // 1. Nền vàng nổi bật (tuỳ chọn) bên trong bát giác — mặc định 'bw' giữ nền trong suốt 100%
    if (gsState.bgMode === 'yellow') {
      ctx.save();
      traceOctagonPath(ctx, GS_CANVAS_SIZE / 2, GS_CANVAS_SIZE / 2, GS_OCT_RADIUS);
      ctx.fillStyle = '#FFE600';
      ctx.fill();
      ctx.restore();
    }

    // 2. Vẽ khung bát giác viền đen đôi + huy hiệu chóp trên chuẩn 100%
    ctx.drawImage(frameImg, 0, 0, GS_CANVAS_SIZE, GS_CANVAS_SIZE);

    // 3. Vẽ thanh logo thegioididong.com | Điện máy XANH (nếu bật)
    const BAR_W = 1220;
    const BAR_H = 136;
    const BAR_Y = 1389;
    if (gsState.showBrandBar && brandBarImg) {
      ctx.drawImage(brandBarImg, Math.round((GS_CANVAS_SIZE - BAR_W) / 2), BAR_Y, BAR_W, BAR_H);
    }

    const INK = '#000000';
    ctx.fillStyle = INK;
    ctx.strokeStyle = INK;

    // 4. Dòng tiêu đề chính ("GIÁ SỐC" / "GIẢM SỐC") — mặc định IN HOA chuẩn tiếng Việt
    const headingClean = toUpperVi(gsState.heading);
    if (headingClean) {
      const headingFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
      const headingFs = fitSingleLineFontSize(ctx, headingClean, headingFont, 1080, 162, 74, 0);
      ctx.font = headingFont(headingFs);
      drawTrackedText(ctx, headingClean, 1000, 495, 0, 3);
    }

    // 5. Tên sản phẩm ("TÊN SẢN PHẨM", "BÌNH ĐUN SIÊU TỐC") — mặc định IN HOA, UTM Impact nén nhẹ ngang 0.85x
    const prodLines = String(gsState.productName || '')
      .split(/\r?\n/)
      .map(s => toUpperVi(s))
      .filter(Boolean)
      .slice(0, 2);

    if (prodLines.length === 1) {
      const line = prodLines[0];
      const condX = 0.85;
      const prodFont = (fs) => `400 ${fs}px "UTM Impact", "Anton", sans-serif`;
      const prodFs = fitSingleLineFontSize(ctx, line, prodFont, 1280 / condX, 106, 48, 0);
      ctx.save();
      ctx.translate(1000, 682);
      ctx.scale(condX, 1);
      ctx.font = prodFont(prodFs);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line, 0, 0);
      ctx.restore();
    } else if (prodLines.length === 2) {
      const condX = 0.85;
      const prodFont = (fs) => `400 ${fs}px "UTM Impact", "Anton", sans-serif`;
      const fs1 = fitSingleLineFontSize(ctx, prodLines[0], prodFont, 1240 / condX, 78, 42, 0);
      const fs2 = fitSingleLineFontSize(ctx, prodLines[1], prodFont, 1340 / condX, 78, 42, 0);
      const prodFs = Math.min(fs1, fs2);
      const stepY = prodFs * 1.06;
      ctx.save();
      ctx.font = prodFont(prodFs);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      prodLines.forEach((line, i) => {
        const y = 682 + (i - 0.5) * stepY;
        ctx.save();
        ctx.translate(1000, y);
        ctx.scale(condX, 1);
        ctx.fillText(line, 0, 0);
        ctx.restore();
      });
      ctx.restore();
    }

    // 6. Vùng giá trung tâm theo đúng từng mẫu sticker (mặc định IN HOA: k -> K, đ -> Đ)
    const userScale = clampInt(gsState.priceScale, 70, 125, 100) / 100;
    const shiftDown = gsState.showBrandBar ? 0 : (gsState.showTime ? 55 : 95);
    const oldPriceClean = toUpperVi(gsState.oldPriceText);
    const priceClean = toUpperVi(gsState.priceText);

    if (v.priceStyle === 'strike_avo') {
      // MẪU 3: GẠCH GIÁ (dưới 1 triệu — UTM Avo mảnh gạch ngang + UTM Avo Bold đậm)
      const oldY = 898 + shiftDown;
      const newY = 1170 + shiftDown;
      drawStrikePrice(
        ctx,
        oldPriceClean,
        oldY,
        (fs) => `400 ${fs}px "UTM Avo", "Plus Jakarta Sans", sans-serif`,
        Math.min(1440, Math.round(1340 * userScale)),
        Math.min(245, Math.round(220 * userScale)),
        88
      );
      if (priceClean) {
        const newFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
        const newFs = fitSingleLineFontSize(
          ctx,
          priceClean,
          newFont,
          Math.min(1540, Math.round(1450 * userScale)),
          Math.min(300, Math.round(268 * userScale)),
          100,
          0
        );
        ctx.font = newFont(newFs);
        drawTrackedText(ctx, priceClean, 1000, newY, 0, Math.max(4, Math.round(newFs * 0.036)));
      }
    } else if (v.priceStyle === 'strike_condensed') {
      // MẪU 4: GẠCH GIÁ LỚN HƠN 1 TRIỆU (Oswald Medium gạch ngang + Oswald Bold đậm cao gọn)
      const oldY = 898 + shiftDown;
      const newY = 1170 + shiftDown;
      drawStrikePrice(
        ctx,
        oldPriceClean,
        oldY,
        (fs) => `500 ${fs}px "Oswald", sans-serif`,
        Math.min(1440, Math.round(1350 * userScale)),
        Math.min(245, Math.round(218 * userScale)),
        88
      );
      if (priceClean) {
        const newFont = (fs) => `700 ${fs}px "Oswald", sans-serif`;
        const newFs = fitSingleLineFontSize(
          ctx,
          priceClean,
          newFont,
          Math.min(1560, Math.round(1480 * userScale)),
          Math.min(315, Math.round(282 * userScale)),
          100,
          0
        );
        ctx.font = newFont(newFs);
        drawTrackedText(ctx, priceClean, 1000, newY, 0, Math.max(3, Math.round(newFs * 0.018)));
      }
    } else if (v.priceStyle === 'percent') {
      // MẪU 5: GIẢM SỐC % (-00% với dấu % nhỏ hơn căn đáy chuẩn 100% ảnh mẫu)
      drawPercentPrice(ctx, priceClean, 1055 + shiftDown, userScale);
    } else {
      // MẪU 2: GIÁ SỐC (00K — UTM Avo Bold chuẩn 100% ảnh mẫu)
      if (priceClean) {
        const maxPriceW = Math.min(1520, Math.round(1380 * userScale));
        const baseMaxFs = Math.min(545, Math.round(510 * userScale));
        const trackPx = priceClean.length <= 4 ? 18 : (priceClean.length <= 6 ? 10 : 4);
        const priceFont = (fs) => `700 ${fs}px "UTM Avo", "Montserrat", sans-serif`;
        const priceFs = fitSingleLineFontSize(ctx, priceClean, priceFont, maxPriceW, baseMaxFs, 120, trackPx);
        const strokeW = Math.max(4, Math.round(priceFs * 0.032));
        const priceCenterY = gsState.showBrandBar ? 1068 : (gsState.showTime ? 1135 : 1185);

        ctx.font = priceFont(priceFs);
        drawTrackedText(ctx, priceClean, 1000, priceCenterY, trackPx, strokeW);
      }
    }

    // 7. Thời gian áp dụng (2 dòng cuối) — mặc định IN HOA, UTM Avo Regular
    if (gsState.showTime) {
      const lbl = toUpperVi(gsState.timeLabel);
      const val = toUpperVi(gsState.timeValue);
      const timeFont = (fs) => `400 ${fs}px "UTM Avo", "Plus Jakarta Sans", sans-serif`;

      if (lbl && val) {
        const fsLbl = fitSingleLineFontSize(ctx, lbl, timeFont, 920, 66, 36, 0);
        const fsVal = fitSingleLineFontSize(ctx, val, timeFont, 760, 66, 36, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = timeFont(fsLbl);
        ctx.fillText(lbl, 1000, 1612);
        ctx.font = timeFont(fsVal);
        ctx.fillText(val, 1000, 1700);
      } else if (lbl || val) {
        const single = lbl || val;
        const fsSingle = fitSingleLineFontSize(ctx, single, timeFont, 880, 68, 38, 0);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = timeFont(fsSingle);
        ctx.fillText(single, 1000, 1650);
      }
    }

    const dataUrl = canvas.toDataURL('image/png');
    gsLastKey = cacheKey;
    gsLastDataUrl = dataUrl;
    return dataUrl;
  }

  // --------------------------------------------------------------------------
  // 4. HTML BUILDERS & LIVE A4 PREVIEW (VIỀN CẮT NÉT ĐỨT CÁCH ĐÚNG 2MM)
  // --------------------------------------------------------------------------

  function buildGsCutOctSvg(sizeMm) {
    const offsetMm = 2 / Math.cos(Math.PI / 8);
    const radUnits = 490 + (offsetMm / sizeMm) * 1000;
    const pts = [];
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI / 2 + k * (Math.PI / 4);
      pts.push(`${(500 + radUnits * Math.cos(a)).toFixed(2)},${(500 + radUnits * Math.sin(a)).toFixed(2)}`);
    }
    const sw = ((0.38 / sizeMm) * 1000).toFixed(2);
    const dash = ((2.4 / sizeMm) * 1000).toFixed(2);
    const gap = ((1.8 / sizeMm) * 1000).toFixed(2);
    return `<svg class="gs-cut-oct-svg" viewBox="0 0 1000 1000" overflow="visible" preserveAspectRatio="none" aria-hidden="true">
           <polygon points="${pts.join(' ')}" fill="none" stroke="#64748b" stroke-width="${sw}" stroke-dasharray="${dash},${gap}" />
         </svg>`;
  }

  function buildGsSlotHtml(sizeMm, imgSrc) {
    const cutSvg = gsState.showCutGuides ? buildGsCutOctSvg(sizeMm) : '';
    const alt = `Sticker ${escapeHtml(gsState.heading || '')} - ${escapeHtml(gsState.productName || '')} ${escapeHtml(gsState.priceText || '')}`;
    return `
      <div class="gs-sticker-slot" style="width: ${sizeMm}mm; height: ${sizeMm}mm;">
        <img class="gs-oct-img" src="${escapeHtml(imgSrc)}" alt="${alt}">
        ${cutSvg}
      </div>
    `;
  }

  function buildGsA4PageHtml(imgSrc) {
    const perPage = GS_LAYOUT_SPECS[gsState.perPage] ? gsState.perPage : 2;
    const sizeMm = getGsActiveSizeMm();
    let slots = '';
    for (let i = 0; i < perPage; i++) {
      slots += buildGsSlotHtml(sizeMm, imgSrc);
    }
    return `<div class="gs-a4-page layout-${perPage}">${slots}</div>`;
  }

  function updateGsSummaryStats() {
    const v = getActiveVariant();
    const perPage = GS_LAYOUT_SPECS[gsState.perPage] ? gsState.perPage : 2;
    const pageCount = clampInt(gsState.pageCount, 1, 50, 1);
    const total = perPage * pageCount;
    const sizeMm = getGsActiveSizeMm();
    const spec = getGsLayoutSpec();

    const setTxt = (id, t) => {
      const el = document.getElementById(id);
      if (el) el.textContent = t;
    };

    setTxt('gsStatPerPage', `${perPage} cái`);
    setTxt('gsStatPages', `${pageCount} trang`);
    setTxt('gsStatTotal', `${total} cái`);
    setTxt('gsSizeValueBadge', `${sizeMm} × ${sizeMm} mm`);
    setTxt('gsPriceScaleBadge', `${gsState.priceScale}%`);

    const modeLbl = gsState.bgMode === 'yellow' ? 'Nền vàng nổi bật' : 'Trắng đen (nền trong suốt)';
    setTxt('gsPreviewDimBadge', `${v.crumbTitle} • ${gsState.priceText || ''} • ${modeLbl} • ${perPage} cái/A4 (${sizeMm} mm)`);

    const slider = document.getElementById('gsRangeSizeMm');
    if (slider) {
      slider.min = String(spec.minMm);
      slider.max = String(spec.maxMm);
      slider.value = String(sizeMm);
    }
    setTxt('gsRangeMinLabel', `${spec.minMm} mm`);
    setTxt('gsRangeMaxLabel', `${spec.maxMm} mm (tối đa)`);

    const syncVal = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = val;
    };
    syncVal('gsInputHeading', gsState.heading);
    syncVal('gsInputProduct', gsState.productName);
    syncVal('gsInputOldPrice', gsState.oldPriceText || '');
    syncVal('gsInputPrice', gsState.priceText);
    syncVal('gsInputTimeLabel', gsState.timeLabel);
    syncVal('gsInputTimeValue', gsState.timeValue);
    syncVal('gsInputPageCount', String(pageCount));

    const priceSlider = document.getElementById('gsRangePriceScale');
    if (priceSlider) priceSlider.value = String(gsState.priceScale);

    const chkBrand = document.getElementById('gsChkShowBrandBar');
    if (chkBrand) chkBrand.checked = !!gsState.showBrandBar;

    const chkTime = document.getElementById('gsChkShowTime');
    if (chkTime) chkTime.checked = !!gsState.showTime;

    const timeFieldsWrap = document.getElementById('gsTimeFieldsWrap');
    if (timeFieldsWrap) timeFieldsWrap.classList.toggle('is-hidden-group', !gsState.showTime);

    const chkCut = document.getElementById('gsChkCutGuides');
    if (chkCut) chkCut.checked = !!gsState.showCutGuides;

    const normHeading = (gsState.heading || '').trim().toUpperCase();
    document.querySelectorAll('.gs-heading-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.heading || '').toUpperCase() === normHeading);
    });
    const normPrice = (gsState.priceText || '').trim().toUpperCase();
    document.querySelectorAll('.gs-price-preset').forEach(btn => {
      btn.classList.toggle('active', (btn.dataset.price || '').toUpperCase() === normPrice);
    });
    document.querySelectorAll('.gs-page-preset').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.pages, 10) === pageCount);
    });

    const btnBw = document.getElementById('gsBtnModeBw');
    const btnYellow = document.getElementById('gsBtnModeYellow');
    if (btnBw) btnBw.classList.toggle('active', gsState.bgMode === 'bw');
    if (btnYellow) btnYellow.classList.toggle('active', gsState.bgMode === 'yellow');

    document.querySelectorAll('.gs-mini-oct').forEach(el => {
      el.classList.toggle('is-yellow', gsState.bgMode === 'yellow');
    });

    [1, 2, 4, 6].forEach(n => {
      const b = document.getElementById(`gsBtnLayout${n}`);
      if (b) b.classList.toggle('active', perPage === n);
    });

    const btnViewA4 = document.getElementById('gsBtnViewA4');
    const btnViewSingle = document.getElementById('gsBtnViewSingle');
    if (btnViewA4) btnViewA4.classList.toggle('active', gsState.viewMode === 'a4');
    if (btnViewSingle) btnViewSingle.classList.toggle('active', gsState.viewMode === 'single');

    setTxt('gsBtnPrintText', 'IN NGAY');
    setTxt('gsBtnDownloadPngText', gsState.bgMode === 'yellow' ? 'Tải PNG Nền Vàng' : 'Tải PNG Trong Suốt');
  }

  function applyGsPreviewScale() {
    const stage = document.getElementById('gsPreviewStage');
    const scaleWrap = stage ? stage.querySelector('.gs-a4-scale-wrap') : null;
    const pageEl = scaleWrap ? scaleWrap.querySelector('.gs-a4-page') : null;
    if (!stage || !scaleWrap || !pageEl) return;

    const availW = Math.max(260, stage.clientWidth - 40);
    const maxH = Math.min(760, Math.max(520, window.innerHeight - 240));
    const scale = Math.min(1, availW / GS_A4_W_PX, maxH / GS_A4_H_PX);

    pageEl.style.transformOrigin = 'top center';
    pageEl.style.transform = `scale(${scale.toFixed(4)})`;
    scaleWrap.style.height = `${Math.ceil(GS_A4_H_PX * scale)}px`;
  }

  function renderGsPreviewWithSrc(imgSrc) {
    const stage = document.getElementById('gsPreviewStage');
    if (!stage) return;

    if (gsState.viewMode === 'single') {
      const v = getActiveVariant();
      const frameCls = gsState.bgMode === 'bw' ? 'gs-single-frame is-transparent-grid' : 'gs-single-frame';
      const sizeMm = getGsActiveSizeMm();
      const cap = gsState.bgMode === 'bw'
        ? `${v.crumbTitle} • Trắng Đen nền trong suốt • ${sizeMm} × ${sizeMm} mm`
        : `${v.crumbTitle} • Nền Vàng nổi bật • ${sizeMm} × ${sizeMm} mm`;

      const cutSvg = gsState.showCutGuides ? buildGsCutOctSvg(sizeMm) : '';
      stage.innerHTML = `
        <div class="gs-single-stage">
          <div class="${frameCls}">
            <div class="gs-single-inner">
              <img class="gs-oct-img" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(v.crumbTitle)}">
              ${cutSvg}
            </div>
          </div>
          <div class="gs-single-caption">${escapeHtml(cap)}</div>
        </div>
      `;
      return;
    }

    stage.innerHTML = `
      <div class="gs-a4-scale-wrap">
        ${buildGsA4PageHtml(imgSrc)}
      </div>
    `;
    applyGsPreviewScale();
  }

  function renderGiaSocTab() {
    updateGsSummaryStats();
    const mySeq = ++gsRenderSeq;
    ensureGiaSocDataUrl()
      .then(url => {
        if (mySeq !== gsRenderSeq) return;
        renderGsPreviewWithSrc(url);
      })
      .catch(() => {
        if (mySeq !== gsRenderSeq) return;
        renderGsPreviewWithSrc(GS_FRAME_URL);
      });
  }

  // --------------------------------------------------------------------------
  // 5. DIRECT A4 PORTRAIT PRINT, HIGH-DPI PDF EXPORT & PNG DOWNLOAD
  // --------------------------------------------------------------------------

  async function printGiaSocA4() {
    let imgSrc = GS_FRAME_URL;
    try {
      imgSrc = await ensureGiaSocDataUrl();
    } catch (e) { }

    const v = getActiveVariant();
    const pageCount = clampInt(gsState.pageCount, 1, 50, 1);
    const perPage = GS_LAYOUT_SPECS[gsState.perPage] ? gsState.perPage : 2;
    let pagesHtml = '';
    for (let p = 0; p < pageCount; p++) {
      pagesHtml += buildGsA4PageHtml(imgSrc);
    }

    const baseHref = window.location.href.replace(/[^/]*$/, '');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>In ${escapeHtml(v.crumbTitle)} A4 (${perPage} cái/trang × ${pageCount} trang)</title>
  <link rel="stylesheet" href="sticker-giasoc.css?v=20261220_v21">
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background: transparent;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .gs-a4-page {
      width: 210mm;
      height: 297mm;
      background: transparent !important;
      box-shadow: none !important;
      transform: none !important;
      page-break-after: always;
      break-after: page;
    }
    .gs-a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  </style>
</head>
<body>${pagesHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      }, 220);
    };
  }

  async function exportGiaSocPdf() {
    if (gsExportingPdf) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF ? window.jspdf.jsPDF : null;
    if (!jspdfLib) {
      if (typeof showToast === 'function') showToast('Không tìm thấy thư viện jsPDF!', 'error');
      return;
    }

    const btnPdf = document.getElementById('gsBtnExportPdf');
    gsExportingPdf = true;
    if (btnPdf) btnPdf.disabled = true;

    try {
      const v = getActiveVariant();
      const dataUrl = await ensureGiaSocDataUrl();
      const doc = new jspdfLib({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const perPage = GS_LAYOUT_SPECS[gsState.perPage] ? gsState.perPage : 2;
      const spec = GS_LAYOUT_SPECS[perPage];
      const sizeMm = getGsActiveSizeMm();
      const pageCount = clampInt(gsState.pageCount, 1, 50, 1);

      const gridW = spec.cols * sizeMm + (spec.cols - 1) * spec.colGapMm;
      const gridH = spec.rows * sizeMm + (spec.rows - 1) * spec.rowGapMm;
      const startX = (GS_A4_W_MM - gridW) / 2;
      const startY = (GS_A4_H_MM - gridH) / 2;
      const alias = `${v.id}_${gsState.bgMode}_${buildGsFileSlug()}`;

      for (let p = 0; p < pageCount; p++) {
        if (p > 0) doc.addPage('a4', 'portrait');
        for (let r = 0; r < spec.rows; r++) {
          for (let c = 0; c < spec.cols; c++) {
            const xMm = startX + c * (sizeMm + spec.colGapMm);
            const yMm = startY + r * (sizeMm + spec.rowGapMm);
            doc.addImage(dataUrl, 'PNG', xMm, yMm, sizeMm, sizeMm, alias, 'FAST');

            if (gsState.showCutGuides) {
              doc.setDrawColor(100, 116, 139);
              doc.setLineWidth(0.3);
              if (typeof doc.setLineDashPattern === 'function') {
                doc.setLineDashPattern([2.5, 2], 0);
              }
              const cx = xMm + sizeMm / 2;
              const cy = yMm + sizeMm / 2;
              const rad = sizeMm * 0.49 + 2 / Math.cos(Math.PI / 8);
              const pts = [];
              for (let k = 0; k < 8; k++) {
                const a = -Math.PI / 2 + k * (Math.PI / 4);
                pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
              }
              for (let k = 0; k < 8; k++) {
                const nxt = pts[(k + 1) % 8];
                doc.line(pts[k][0], pts[k][1], nxt[0], nxt[1]);
              }
            }
          }
        }
      }

      const modeTag = gsState.bgMode === 'yellow' ? 'NenVang' : 'TrangDen';
      const fileName = `Sticker_${v.filePrefix}_${buildGsFileSlug()}_${modeTag}_A4_${perPage}cai_${pageCount}trang.pdf`;
      doc.save(fileName);

      if (typeof showToast === 'function') {
        showToast(`✅ Đã xuất file PDF ${v.crumbTitle} (${perPage} cái/trang × ${pageCount} trang)!`, 'success');
      }
    } catch (err) {
      console.error('Lỗi xuất PDF Sticker:', err);
      if (typeof showToast === 'function') {
        showToast('Lỗi khi xuất PDF: ' + (err && err.message ? err.message : err), 'error');
      }
    } finally {
      gsExportingPdf = false;
      if (btnPdf) btnPdf.disabled = false;
    }
  }

  async function downloadGiaSocPng() {
    const v = getActiveVariant();
    const modeTag = gsState.bgMode === 'yellow' ? 'NenVang' : 'TrangDen_TrongSuot';
    const fileName = `Sticker_${v.filePrefix}_${buildGsFileSlug()}_${modeTag}_2000x2000.png`;
    try {
      const dataUrl = await ensureGiaSocDataUrl();
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
      if (typeof showToast === 'function') {
        showToast(`💾 Đã tải ảnh ${v.crumbTitle} độ phân giải 2000×2000!`, 'success');
      }
    } catch (err) {
      const link = document.createElement('a');
      link.download = fileName;
      link.href = GS_FRAME_URL;
      link.click();
    }
  }

  // --------------------------------------------------------------------------
  // 6. EVENT BINDINGS & HEADER CLEANUP ON STICKER TAB
  // --------------------------------------------------------------------------

  function scheduleGsRender() {
    saveGsState();
    updateGsSummaryStats();
    if (gsTextDebounce) clearTimeout(gsTextDebounce);
    gsTextDebounce = setTimeout(renderGiaSocTab, 60);
  }

  function bindGsEvents() {
    const bindText = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', (e) => {
        gsState[key] = e.target.value;
        scheduleGsRender();
      });
    };

    bindText('gsInputHeading', 'heading');
    bindText('gsInputProduct', 'productName');
    bindText('gsInputOldPrice', 'oldPriceText');
    bindText('gsInputPrice', 'priceText');
    bindText('gsInputTimeLabel', 'timeLabel');
    bindText('gsInputTimeValue', 'timeValue');

    document.querySelectorAll('.gs-heading-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        gsState.heading = btn.dataset.heading || 'GIÁ SỐC';
        const inp = document.getElementById('gsInputHeading');
        if (inp) inp.value = gsState.heading;
        saveGsState();
        renderGiaSocTab();
      });
    });

    // Event delegation cho các nút gợi ý giá thay đổi linh hoạt theo từng mẫu
    const presetsWrap = document.getElementById('gsPricePresetsWrap');
    if (presetsWrap) {
      presetsWrap.addEventListener('click', (e) => {
        const btn = e.target && typeof e.target.closest === 'function' ? e.target.closest('.gs-price-preset') : null;
        if (!btn) return;
        gsState.priceText = btn.dataset.price || getActiveVariant().defaultPrice;
        const inp = document.getElementById('gsInputPrice');
        if (inp) inp.value = gsState.priceText;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const priceSlider = document.getElementById('gsRangePriceScale');
    if (priceSlider) {
      priceSlider.addEventListener('input', (e) => {
        gsState.priceScale = clampInt(e.target.value, 70, 125, 100);
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnResetPriceScale = document.getElementById('gsBtnResetPriceScale');
    if (btnResetPriceScale) {
      btnResetPriceScale.addEventListener('click', () => {
        gsState.priceScale = 100;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const chkBrand = document.getElementById('gsChkShowBrandBar');
    if (chkBrand) {
      chkBrand.addEventListener('change', (e) => {
        gsState.showBrandBar = !!e.target.checked;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const chkTime = document.getElementById('gsChkShowTime');
    if (chkTime) {
      chkTime.addEventListener('change', (e) => {
        gsState.showTime = !!e.target.checked;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnBw = document.getElementById('gsBtnModeBw');
    const btnYellow = document.getElementById('gsBtnModeYellow');
    if (btnBw) btnBw.addEventListener('click', () => { gsState.bgMode = 'bw'; saveGsState(); renderGiaSocTab(); });
    if (btnYellow) btnYellow.addEventListener('click', () => { gsState.bgMode = 'yellow'; saveGsState(); renderGiaSocTab(); });

    [1, 2, 4, 6].forEach(n => {
      const btn = document.getElementById(`gsBtnLayout${n}`);
      if (btn) {
        btn.addEventListener('click', () => {
          gsState.perPage = n;
          saveGsState();
          renderGiaSocTab();
        });
      }
    });

    const sizeSlider = document.getElementById('gsRangeSizeMm');
    if (sizeSlider) {
      sizeSlider.addEventListener('input', (e) => {
        const spec = getGsLayoutSpec();
        gsState.sizeByLayout[gsState.perPage] = clampInt(e.target.value, spec.minMm, spec.maxMm, spec.defaultSizeMm);
        saveGsState();
        renderGiaSocTab();
      });
    }

    const btnResetSize = document.getElementById('gsBtnResetSize');
    if (btnResetSize) {
      btnResetSize.addEventListener('click', () => {
        const spec = getGsLayoutSpec();
        gsState.sizeByLayout[gsState.perPage] = spec.defaultSizeMm;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const chkCut = document.getElementById('gsChkCutGuides');
    if (chkCut) {
      chkCut.addEventListener('change', (e) => {
        gsState.showCutGuides = !!e.target.checked;
        saveGsState();
        renderGiaSocTab();
      });
    }

    const qtyInp = document.getElementById('gsInputPageCount');
    if (qtyInp) {
      qtyInp.addEventListener('input', (e) => {
        gsState.pageCount = clampInt(e.target.value, 1, 50, 1);
        saveGsState();
        updateGsSummaryStats();
      });
    }

    document.querySelectorAll('.gs-page-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        gsState.pageCount = clampInt(btn.dataset.pages, 1, 50, 1);
        if (qtyInp) qtyInp.value = String(gsState.pageCount);
        saveGsState();
        updateGsSummaryStats();
      });
    });

    const btnViewA4 = document.getElementById('gsBtnViewA4');
    const btnViewSingle = document.getElementById('gsBtnViewSingle');
    if (btnViewA4) btnViewA4.addEventListener('click', () => { gsState.viewMode = 'a4'; saveGsState(); renderGiaSocTab(); });
    if (btnViewSingle) btnViewSingle.addEventListener('click', () => { gsState.viewMode = 'single'; saveGsState(); renderGiaSocTab(); });

    const btnPrint = document.getElementById('gsBtnPrintA4');
    if (btnPrint) btnPrint.addEventListener('click', printGiaSocA4);

    const btnPdf = document.getElementById('gsBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportGiaSocPdf);

    const btnPng = document.getElementById('gsBtnDownloadPng');
    if (btnPng) btnPng.addEventListener('click', downloadGiaSocPng);

    window.addEventListener('resize', () => {
      if (gsResizeTimer) clearTimeout(gsResizeTimer);
      gsResizeTimer = setTimeout(() => {
        if (GS_VARIANTS[activeView] && gsState.viewMode === 'a4') {
          applyGsPreviewScale();
        }
      }, 120);
    });
  }

  let savedBrandTitleBeforeSticker = null;

  function syncStickerHeaderActionsVisibility() {
    try {
      const sec = document.getElementById('sectionSticker');
      const isStickerVisible = !!(sec && sec.style && sec.style.display !== 'none');
      if (document.documentElement && document.documentElement.classList) {
        document.documentElement.classList.toggle('is-active-tab-sticker', isStickerVisible);
      }
      const brandTitle = typeof document.querySelector === 'function' ? document.querySelector('.brand-title') : null;
      if (brandTitle) {
        if (isStickerVisible) {
          if (savedBrandTitleBeforeSticker === null && brandTitle.textContent !== 'STICKER') {
            savedBrandTitleBeforeSticker = brandTitle.textContent;
          }
          brandTitle.textContent = 'STICKER';
        } else if (savedBrandTitleBeforeSticker !== null && brandTitle.textContent === 'STICKER') {
          brandTitle.textContent = savedBrandTitleBeforeSticker;
          savedBrandTitleBeforeSticker = null;
        }
      }
    } catch (e) { }
  }

  function bindHeaderActionsAutoHide() {
    syncStickerHeaderActionsVisibility();
    const sec = document.getElementById('sectionSticker');
    if (sec && typeof MutationObserver === 'function') {
      const obs = new MutationObserver(syncStickerHeaderActionsVisibility);
      obs.observe(sec, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    window.addEventListener('hashchange', () => setTimeout(syncStickerHeaderActionsVisibility, 0));
    document.querySelectorAll('.main-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => setTimeout(syncStickerHeaderActionsVisibility, 0));
    });
  }

  function initStickerGalleryAndGiaSoc() {
    loadGsState('giasoc');
    applyVariantUiChrome();
    bindGalleryHubEvents();
    bindGsEvents();
    bindHeaderActionsAutoHide();
    updateGsSummaryStats();
    openStickerView('gallery');
  }

  document.addEventListener('DOMContentLoaded', initStickerGalleryAndGiaSoc);

  window.STICKER_A4_STANDARD = STICKER_A4_STANDARD;

  window.StickerGalleryHub = {
    openView: openStickerView,
    getActiveView: () => activeView,
    getActiveVariant: () => activeVariantId
  };

  window.GiaSocStickerModule = {
    getState: () => Object.assign({}, gsState, { sizeByLayout: Object.assign({}, gsState.sizeByLayout) }),
    getActiveVariant: () => activeVariantId,
    getActiveSizeMm: getGsActiveSizeMm,
    setFields: (patch) => {
      if (patch && typeof patch === 'object') {
        Object.assign(gsState, patch);
        saveGsState();
        renderGiaSocTab();
      }
    },
    ensureGiaSocDataUrl,
    buildGsA4PageHtml,
    renderGiaSocTab,
    printGiaSocA4,
    exportGiaSocPdf,
    downloadGiaSocPng
  };
})();
