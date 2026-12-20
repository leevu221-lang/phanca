// ==========================================================================
// TAB 5: STICKER TẾT HÌNH THOI — BỐ CỤC A4 ĐỨNG (1 STICKER/A4 & 2 STICKER/A4)
// Hỗ trợ:
//  - Nhập thủ công chữ bất kỳ (hoặc giữ nguyên 100% chữ Tết thư pháp ảnh gốc)
//  - Bản in Trắng Đen (Nền trong suốt 100%) & Bản Màu (Nền Đỏ)
//  - 1 sticker/A4 đứng hoặc 2 sticker/A4 đứng, in trực tiếp, xuất PDF A4, tải PNG
// Hoàn toàn độc lập, không ảnh hưởng các tab khác.
// ==========================================================================

(function () {
  'use strict';

  const ST_STORAGE_KEY = 'phanca_tet_sticker_config_v3';
  const ST_ARTWORK_URLS = {
    bw: 'assets/sticker-tet-bw.png?v=20261220_v2',
    color: 'assets/sticker-tet-diamond.png?v=20261220_v1'
  };
  const ST_FRAME_URLS = {
    bw: 'assets/sticker-tet-frame-bw.png?v=20261220_v3',
    color: 'assets/sticker-tet-frame-color.png?v=20261220_v3'
  };

  const ST_FONT_STYLES = {
    original: { label: 'Mẫu ảnh gốc', family: 'Comforter Brush', weight: '400', italic: false, baseScale: 1.0 },
    comforter: { label: 'Cọ Mực Đậm', family: 'Comforter Brush', weight: '400', italic: false, baseScale: 1.12 },
    waterbrush: { label: 'Bút Lông', family: 'Water Brush', weight: '400', italic: false, baseScale: 1.08 },
    charm: { label: 'Nét Thanh Đậm', family: 'Charm', weight: '700', italic: false, baseScale: 0.96 },
    pattaya: { label: 'Nét Đậm Nổi Bật', family: 'Pattaya', weight: '400', italic: false, baseScale: 0.95 },
    dancing: { label: 'Mềm Mại', family: 'Dancing Script', weight: '700', italic: false, baseScale: 0.98 },
    playfair: { label: 'Cổ Điển', family: 'Playfair Display', weight: '900', italic: true, baseScale: 0.88 }
  };

  const ST_A4_W_MM = 210;
  const ST_A4_H_MM = 297;
  const ST_A4_W_PX = 793.7;
  const ST_A4_H_PX = 1122.5;
  const ST_CANVAS_SIZE = 2000;

  const ST_DEFAULTS_BY_LAYOUT = {
    1: { defaultSizeMm: 190, minMm: 120, maxMm: 200, gapMm: 0 },
    2: { defaultSizeMm: 136, minMm: 90, maxMm: 140, gapMm: 9 }
  };

  const DEFAULT_STATE = {
    customText: 'Tết',  // Chữ nhập thủ công (mặc định 'Tết' = ảnh mẫu gốc 100%)
    fontStyle: 'original',
    textScale: 100,     // % cỡ chữ thủ công (55..135)
    colorMode: 'bw',    // 'bw' (Trắng Đen nền trong suốt — mặc định) | 'color' (Bản Màu nền đỏ)
    perPage: 1,         // 1 hoặc 2 sticker / trang A4 đứng
    sizeMm1: 190,       // Đường chéo (mm) cho chế độ 1 sticker/A4
    sizeMm2: 136,       // Đường chéo (mm) cho chế độ 2 sticker/A4
    pageCount: 1,       // Số trang A4 cần in / xuất PDF
    showCutGuides: true,
    viewMode: 'a4'      // 'a4' | 'single'
  };

  let stState = Object.assign({}, DEFAULT_STATE);
  const loadedImagesCache = {};
  const cachedStaticDataUrls = { bw: null, color: null };
  let lastCompositeKey = '';
  let lastCompositeDataUrl = '';
  let renderSeq = 0;
  let textDebounceTimer = null;
  let isExportingPdf = false;
  let resizeTimer = null;

  // --------------------------------------------------------------------------
  // 1. PERSISTENCE & HELPERS
  // --------------------------------------------------------------------------

  function loadStickerState() {
    try {
      const raw = localStorage.getItem(ST_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        stState = Object.assign({}, DEFAULT_STATE, parsed);
        stState.customText = typeof stState.customText === 'string' ? stState.customText : 'Tết';
        stState.fontStyle = ST_FONT_STYLES[stState.fontStyle] ? stState.fontStyle : 'original';
        stState.textScale = clampInt(stState.textScale, 55, 135, 100);
        stState.colorMode = stState.colorMode === 'color' ? 'color' : 'bw';
        stState.perPage = (Number(stState.perPage) === 2) ? 2 : 1;
        stState.pageCount = clampInt(stState.pageCount, 1, 50, 1);
        stState.sizeMm1 = clampInt(stState.sizeMm1, 120, 200, 190);
        stState.sizeMm2 = clampInt(stState.sizeMm2, 90, 140, 136);
        stState.viewMode = stState.viewMode === 'single' ? 'single' : 'a4';
      }
    } catch (e) {}
  }

  function saveStickerState() {
    try {
      localStorage.setItem(ST_STORAGE_KEY, JSON.stringify(stState));
    } catch (e) {}
  }

  function clampInt(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (isNaN(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function getActiveColorMode() {
    return stState.colorMode === 'color' ? 'color' : 'bw';
  }

  function getCleanCustomLines() {
    const raw = String(stState.customText == null ? '' : stState.customText);
    const lines = raw
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    return lines;
  }

  function isUsingOriginalTetArtwork() {
    if (stState.fontStyle !== 'original') return false;
    const lines = getCleanCustomLines();
    if (lines.length === 0) return true;
    if (lines.length !== 1) return false;
    const norm = lines[0].toLowerCase().normalize('NFC');
    return norm === 'tết';
  }

  function getEffectiveFontSpec() {
    const styleKey = (stState.fontStyle === 'original' || !ST_FONT_STYLES[stState.fontStyle])
      ? 'comforter'
      : stState.fontStyle;
    return ST_FONT_STYLES[styleKey];
  }

  function getActiveArtworkUrl() {
    const mode = getActiveColorMode();
    return isUsingOriginalTetArtwork() ? ST_ARTWORK_URLS[mode] : ST_FRAME_URLS[mode];
  }

  function getActiveSizeMm() {
    return stState.perPage === 2 ? stState.sizeMm2 : stState.sizeMm1;
  }

  function getSquareSideMm(diagonalMm) {
    return Math.round((diagonalMm / Math.SQRT2) * 10) / 10;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function buildFileSlugFromText() {
    if (isUsingOriginalTetArtwork()) return 'Tet';
    const joined = getCleanCustomLines().join('_');
    const ascii = joined
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return (ascii || 'TuyChinh').slice(0, 28);
  }

  function loadImageCached(url) {
    if (loadedImagesCache[url]) {
      return Promise.resolve(loadedImagesCache[url]);
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedImagesCache[url] = img;
        resolve(img);
      };
      img.onerror = () => reject(new Error('Không thể tải ảnh khung sticker: ' + url));
      img.src = url;
    });
  }

  async function ensureFontLoaded(fontSpec, sampleText) {
    try {
      if (document.fonts && typeof document.fonts.load === 'function') {
        const fontDesc = `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} 120px "${fontSpec.family}"`;
        await Promise.race([
          document.fonts.load(fontDesc, sampleText || 'Tết Xuân Phúc Lộc Thọ'),
          new Promise(res => setTimeout(res, 1500))
        ]);
      }
    } catch (e) {}
  }

  // --------------------------------------------------------------------------
  // 2. COMPOSITE 2000x2000 ARTWORK RENDERER (ORIGINAL OR CUSTOM TEXT)
  // --------------------------------------------------------------------------

  function computeDiamondSafeFontSize(ctx, lines, fontSpec, userScalePct) {
    const S = ST_CANVAS_SIZE;
    const half = S / 2;
    const lineCount = lines.length;
    const scaleFactor = clampInt(userScalePct, 55, 135, 100) / 100;

    // Cỡ chữ khởi điểm tối ưu theo số dòng và độ dài ký tự
    const maxChars = Math.max(...lines.map(l => l.length), 1);
    let baseFontPx = 640;
    if (lineCount === 1) {
      if (maxChars <= 2) baseFontPx = 720;
      else if (maxChars <= 4) baseFontPx = 620;
      else if (maxChars <= 7) baseFontPx = 460;
      else baseFontPx = 360;
    } else if (lineCount === 2) {
      baseFontPx = maxChars <= 5 ? 410 : 320;
    } else {
      baseFontPx = Math.max(150, Math.floor(720 / lineCount));
    }

    let fontSize = Math.round(baseFontPx * (fontSpec.baseScale || 1.0) * scaleFactor);
    const minFontSize = 68;
    const lineHeightRatio = lineCount === 1 ? 1.08 : 1.16;

    // Thu nhỏ tự động nếu bất kỳ dòng nào chạm mép hình thoi hoặc vùng 4 hoa văn góc
    // Biên an toàn hình thoi: |x - half| + |y - half| <= half - 145 (tránh 4 hoa văn góc và mép cắt)
    const SAFE_RADIUS = half - 145;
    const MAX_TOTAL_HEIGHT = 1140;

    while (fontSize > minFontSize) {
      ctx.font = `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} ${fontSize}px "${fontSpec.family}", serif`;
      const stepY = fontSize * lineHeightRatio;
      const totalH = (lineCount - 1) * stepY + fontSize * 0.92;

      let fits = totalH <= MAX_TOTAL_HEIGHT;
      if (fits) {
        const firstCenterY = half - ((lineCount - 1) * stepY) / 2;
        for (let i = 0; i < lineCount; i++) {
          const lineY = firstCenterY + i * stepY;
          const m = ctx.measureText(lines[i]);
          const w = m.width || (lines[i].length * fontSize * 0.56);
          const halfH = fontSize * 0.44;
          // Kiểm tra cả mép trên lẫn mép dưới của dòng chữ đều nằm gọn bên trong hình thoi
          const worstDy = Math.max(Math.abs(lineY - halfH - half), Math.abs(lineY + halfH - half));
          const maxSafeW = Math.max(0, 2 * (SAFE_RADIUS - worstDy));
          if (w > maxSafeW) {
            fits = false;
            break;
          }
        }
      }

      if (fits) break;
      fontSize = Math.floor(fontSize * 0.93);
    }

    return {
      fontSize: Math.max(minFontSize, fontSize),
      stepY: Math.max(minFontSize, fontSize) * lineHeightRatio
    };
  }

  async function ensureActiveArtworkDataUrl() {
    const mode = getActiveColorMode();

    // Trường hợp 1: Dùng 100% ảnh gốc chữ Tết
    if (isUsingOriginalTetArtwork()) {
      if (cachedStaticDataUrls[mode]) return cachedStaticDataUrls[mode];
      const img = await loadImageCached(ST_ARTWORK_URLS[mode]);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || ST_CANVAS_SIZE;
      canvas.height = img.naturalHeight || ST_CANVAS_SIZE;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      cachedStaticDataUrls[mode] = canvas.toDataURL('image/png');
      return cachedStaticDataUrls[mode];
    }

    // Trường hợp 2: Chữ nhập thủ công (hoặc đổi font thư pháp) -> ghép khung 4 góc + chữ thư pháp sắc nét 2000x2000
    const lines = getCleanCustomLines();
    const fontSpec = getEffectiveFontSpec();
    const cacheKey = JSON.stringify({
      mode,
      lines,
      font: fontSpec.family,
      weight: fontSpec.weight,
      italic: fontSpec.italic,
      scale: stState.textScale
    });

    if (cacheKey === lastCompositeKey && lastCompositeDataUrl) {
      return lastCompositeDataUrl;
    }

    const [frameImg] = await Promise.all([
      loadImageCached(ST_FRAME_URLS[mode]),
      ensureFontLoaded(fontSpec, lines.join(' '))
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = ST_CANVAS_SIZE;
    canvas.height = ST_CANVAS_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, ST_CANVAS_SIZE, ST_CANVAS_SIZE);

    // 1. Vẽ khung hình thoi 4 hoa văn góc (nền trong suốt ở chế độ B&W, nền đỏ son ở chế độ Màu)
    ctx.drawImage(frameImg, 0, 0, ST_CANVAS_SIZE, ST_CANVAS_SIZE);

    // 2. Vẽ chữ thư pháp thủ công căn giữa hoàn hảo trong hình thoi
    if (lines.length > 0) {
      const { fontSize, stepY } = computeDiamondSafeFontSize(ctx, lines, fontSpec, stState.textScale);
      ctx.save();
      ctx.font = `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} ${fontSize}px "${fontSpec.family}", serif`;
      ctx.fillStyle = mode === 'bw' ? '#000000' : '#1C1718';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const half = ST_CANVAS_SIZE / 2;
      const firstY = half - ((lines.length - 1) * stepY) / 2;

      lines.forEach((line, idx) => {
        const y = firstY + idx * stepY;
        ctx.fillText(line, half, y);
      });
      ctx.restore();
    }

    const dataUrl = canvas.toDataURL('image/png');
    lastCompositeKey = cacheKey;
    lastCompositeDataUrl = dataUrl;
    return dataUrl;
  }

  // --------------------------------------------------------------------------
  // 3. HTML BUILDERS (A4 PORTRAIT 1-UP & 2-UP)
  // --------------------------------------------------------------------------

  function buildStickerSlotHtml(sizeMm, imgSrc) {
    const mode = getActiveColorMode();
    const cutStroke = mode === 'bw' ? '#334155' : '#64748b';
    const cutSvg = stState.showCutGuides
      ? `<svg class="st-cut-diamond-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
           <polygon points="500,3 997,500 500,997 3,500" fill="none" stroke="${cutStroke}" stroke-width="3" stroke-dasharray="14,10" />
         </svg>`
      : '';

    const labelText = getCleanCustomLines().join(' ') || 'Tết';
    const altText = mode === 'bw'
      ? `Sticker ${escapeHtml(labelText)} trắng đen nền trong suốt`
      : `Sticker ${escapeHtml(labelText)} hình thoi đỏ`;

    return `
      <div class="st-sticker-slot" style="width: ${sizeMm}mm; height: ${sizeMm}mm;">
        <img class="st-diamond-img" src="${escapeHtml(imgSrc)}" alt="${altText}">
        ${cutSvg}
      </div>
    `;
  }

  function buildA4PageHtml(imgSrc) {
    const perPage = stState.perPage === 2 ? 2 : 1;
    const sizeMm = getActiveSizeMm();
    const layoutClass = perPage === 2 ? 'layout-2' : 'layout-1';

    let slotsHtml = '';
    for (let i = 0; i < perPage; i++) {
      slotsHtml += buildStickerSlotHtml(sizeMm, imgSrc);
    }

    const dividerHtml = (perPage === 2 && stState.showCutGuides)
      ? '<div class="st-cut-divider" aria-hidden="true"></div>'
      : '';

    return `
      <div class="st-a4-page ${layoutClass}">
        ${slotsHtml}
        ${dividerHtml}
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // 4. UI SYNC & LIVE PREVIEW RENDERING
  // --------------------------------------------------------------------------

  function updateSummaryStats() {
    const mode = getActiveColorMode();
    const perPage = stState.perPage === 2 ? 2 : 1;
    const pageCount = clampInt(stState.pageCount, 1, 50, 1);
    const totalStickers = perPage * pageCount;
    const sizeMm = getActiveSizeMm();
    const sideMm = getSquareSideMm(sizeMm);
    const usingOrig = isUsingOriginalTetArtwork();

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    const modeTag = mode === 'bw' ? 'Trắng đen (nền trong suốt)' : 'Bản màu đỏ';
    const textLabel = getCleanCustomLines().join(' ') || 'Tết';

    setEl('stStatPerPage', `${perPage} cái`);
    setEl('stStatPages', `${pageCount} trang`);
    setEl('stStatTotal', `${totalStickers} cái`);
    setEl('stSizeValueBadge', `${sizeMm} × ${sizeMm} mm`);
    setEl('stTextScaleBadge', usingOrig ? 'Mẫu ảnh gốc' : `${stState.textScale}%`);
    setEl('stPreviewDimBadge', `"${textLabel}" • ${modeTag} • ${perPage} sticker/A4 (${sizeMm}×${sizeMm} mm)`);

    const layoutSpec = ST_DEFAULTS_BY_LAYOUT[perPage];
    const slider = document.getElementById('stRangeSizeMm');
    if (slider) {
      slider.min = String(layoutSpec.minMm);
      slider.max = String(layoutSpec.maxMm);
      slider.value = String(sizeMm);
    }
    setEl('stRangeMinLabel', `${layoutSpec.minMm} mm`);
    setEl('stRangeMaxLabel', `${layoutSpec.maxMm} mm (tối đa)`);

    // Đồng bộ ô nhập chữ, kiểu font và thanh cỡ chữ
    const textInput = document.getElementById('stInputCustomText');
    if (textInput && document.activeElement !== textInput) {
      textInput.value = stState.customText;
    }
    const fontSelect = document.getElementById('stSelectFontStyle');
    if (fontSelect) fontSelect.value = stState.fontStyle;

    const scaleSlider = document.getElementById('stRangeTextScale');
    if (scaleSlider) {
      scaleSlider.value = String(stState.textScale);
      scaleSlider.disabled = usingOrig;
    }
    const scaleWrap = document.getElementById('stTextScaleWrap');
    if (scaleWrap) scaleWrap.classList.toggle('is-disabled-scale', usingOrig);

    document.querySelectorAll('.st-word-preset-btn').forEach(btn => {
      const presetWord = (btn.dataset.word || '').trim();
      const presetFont = btn.dataset.font || '';
      const isMatch = presetFont === 'original'
        ? usingOrig
        : (!usingOrig && stState.customText.trim() === presetWord);
      btn.classList.toggle('active', isMatch);
    });

    // Color mode buttons
    const btnBw = document.getElementById('stBtnModeBw');
    const btnColor = document.getElementById('stBtnModeColor');
    if (btnBw) btnBw.classList.toggle('active', mode === 'bw');
    if (btnColor) btnColor.classList.toggle('active', mode === 'color');

    document.querySelectorAll('.st-mini-diamond').forEach(el => {
      el.classList.toggle('is-bw', mode === 'bw');
    });

    const btn1 = document.getElementById('stBtnLayout1');
    const btn2 = document.getElementById('stBtnLayout2');
    if (btn1) btn1.classList.toggle('active', perPage === 1);
    if (btn2) btn2.classList.toggle('active', perPage === 2);

    const btnViewA4 = document.getElementById('stBtnViewA4');
    const btnViewSingle = document.getElementById('stBtnViewSingle');
    if (btnViewA4) btnViewA4.classList.toggle('active', stState.viewMode === 'a4');
    if (btnViewSingle) btnViewSingle.classList.toggle('active', stState.viewMode === 'single');

    const qtyInput = document.getElementById('stInputPageCount');
    if (qtyInput && document.activeElement !== qtyInput) {
      qtyInput.value = String(pageCount);
    }

    document.querySelectorAll('.st-page-preset-btn').forEach(btn => {
      const val = parseInt(btn.dataset.pages, 10);
      btn.classList.toggle('active', val === pageCount);
    });

    const chkCut = document.getElementById('stChkCutGuides');
    if (chkCut) chkCut.checked = !!stState.showCutGuides;

    const btnPrintText = document.getElementById('stBtnPrintText');
    if (btnPrintText) {
      const shortMode = mode === 'bw' ? 'Trắng Đen' : 'Bản Màu';
      btnPrintText.textContent = `In Trực Tiếp A4 • ${shortMode} (${perPage} cái/trang × ${pageCount} trang)`;
    }

    const btnPngLabel = document.getElementById('stBtnDownloadPngText');
    if (btnPngLabel) {
      btnPngLabel.textContent = mode === 'bw' ? 'Tải PNG Trong Suốt' : 'Tải PNG Nền Đỏ';
    }
  }

  function applyPreviewScale() {
    const stage = document.getElementById('stPreviewStage');
    const scaleWrap = stage ? stage.querySelector('.st-a4-scale-wrap') : null;
    const pageEl = scaleWrap ? scaleWrap.querySelector('.st-a4-page') : null;
    if (!stage || !scaleWrap || !pageEl) return;

    const availW = Math.max(260, stage.clientWidth - 40);
    const maxPreviewH = Math.min(760, Math.max(520, window.innerHeight - 240));
    const scaleW = availW / ST_A4_W_PX;
    const scaleH = maxPreviewH / ST_A4_H_PX;
    const scale = Math.min(1, scaleW, scaleH);

    pageEl.style.transformOrigin = 'top center';
    pageEl.style.transform = `scale(${scale.toFixed(4)})`;
    scaleWrap.style.height = `${Math.ceil(ST_A4_H_PX * scale)}px`;
  }

  function renderPreviewWithImgSrc(imgSrc) {
    const stage = document.getElementById('stPreviewStage');
    if (!stage) return;

    const mode = getActiveColorMode();
    const sizeMm = getActiveSizeMm();
    const sideMm = getSquareSideMm(sizeMm);
    const labelText = getCleanCustomLines().join(' ') || 'Tết';
    const sourceTag = isUsingOriginalTetArtwork() ? 'Mẫu ảnh gốc 100%' : `Chữ "${labelText}" (${getEffectiveFontSpec().label})`;

    if (stState.viewMode === 'single') {
      const frameClass = mode === 'bw' ? 'st-single-frame is-transparent-grid' : 'st-single-frame';
      const caption = mode === 'bw'
        ? `Bản Trắng Đen • Nền trong suốt 100% • ${sourceTag} • ${sizeMm} mm (cạnh ~${sideMm} mm)`
        : `Bản Màu Đỏ • ${sourceTag} • ${sizeMm} mm (cạnh ~${sideMm} mm)`;

      stage.innerHTML = `
        <div class="st-single-stage">
          <div class="${frameClass}">
            <img class="st-diamond-img" src="${escapeHtml(imgSrc)}" alt="Sticker hình thoi">
          </div>
          <div class="st-single-caption">${escapeHtml(caption)}</div>
        </div>
      `;
      return;
    }

    stage.innerHTML = `
      <div class="st-a4-scale-wrap">
        ${buildA4PageHtml(imgSrc)}
      </div>
    `;

    applyPreviewScale();
  }

  function renderStickerTab() {
    updateSummaryStats();
    const mySeq = ++renderSeq;

    if (isUsingOriginalTetArtwork()) {
      const mode = getActiveColorMode();
      const quickSrc = cachedStaticDataUrls[mode] || ST_ARTWORK_URLS[mode];
      renderPreviewWithImgSrc(quickSrc);
      return;
    }

    // Chế độ nhập chữ thủ công -> ghép canvas 2000x2000 sắc nét
    ensureActiveArtworkDataUrl()
      .then(dataUrl => {
        if (mySeq !== renderSeq) return;
        renderPreviewWithImgSrc(dataUrl);
      })
      .catch(() => {
        if (mySeq !== renderSeq) return;
        renderPreviewWithImgSrc(getActiveArtworkUrl());
      });
  }

  // --------------------------------------------------------------------------
  // 5. DIRECT A4 PORTRAIT PRINT (ISOLATED IFRAME)
  // --------------------------------------------------------------------------

  async function printStickerA4() {
    let imgSrc = getActiveArtworkUrl();
    try {
      imgSrc = await ensureActiveArtworkDataUrl();
    } catch (e) {}

    const pageCount = clampInt(stState.pageCount, 1, 50, 1);
    const perPage = stState.perPage === 2 ? 2 : 1;
    let allPagesHtml = '';
    for (let p = 0; p < pageCount; p++) {
      allPagesHtml += buildA4PageHtml(imgSrc);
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

    const modeTitle = getActiveColorMode() === 'bw' ? 'Trắng Đen Nền Trong Suốt' : 'Bản Màu Đỏ';
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>In Sticker A4 Đứng - ${modeTitle} (${perPage} cái/trang × ${pageCount} trang)</title>
  <link rel="stylesheet" href="sticker.css?v=20261220_v3">
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      background: transparent;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .st-a4-page {
      width: 210mm;
      height: 297mm;
      background: transparent !important;
      box-shadow: none !important;
      transform: none !important;
      page-break-after: always;
      break-after: page;
    }
    .st-a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
  </style>
</head>
<body>${allPagesHtml}</body>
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

  // --------------------------------------------------------------------------
  // 6. HIGH-DPI A4 PORTRAIT PDF EXPORT (DIRECT 2000x2000 EMBED VIA jsPDF)
  // --------------------------------------------------------------------------

  async function exportStickerPdf() {
    if (isExportingPdf) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF ? window.jspdf.jsPDF : null;
    if (!jspdfLib) {
      if (typeof showToast === 'function') {
        showToast('Không tìm thấy thư viện jsPDF để xuất file PDF!', 'error');
      }
      return;
    }

    const btnPdf = document.getElementById('stBtnExportPdf');
    isExportingPdf = true;
    if (btnPdf) btnPdf.disabled = true;

    try {
      const mode = getActiveColorMode();
      const dataUrl = await ensureActiveArtworkDataUrl();
      const doc = new jspdfLib({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const perPage = stState.perPage === 2 ? 2 : 1;
      const pageCount = clampInt(stState.pageCount, 1, 50, 1);
      const sizeMm = getActiveSizeMm();
      const gapMm = ST_DEFAULTS_BY_LAYOUT[perPage].gapMm;

      const xMm = (ST_A4_W_MM - sizeMm) / 2;
      const positionsY = perPage === 1
        ? [(ST_A4_H_MM - sizeMm) / 2]
        : [
            (ST_A4_H_MM - (sizeMm * 2 + gapMm)) / 2,
            (ST_A4_H_MM - (sizeMm * 2 + gapMm)) / 2 + sizeMm + gapMm
          ];

      const imgAlias = `sticker_${mode}_${buildFileSlugFromText()}`;

      for (let p = 0; p < pageCount; p++) {
        if (p > 0) doc.addPage('a4', 'portrait');

        for (let i = 0; i < positionsY.length; i++) {
          const yMm = positionsY[i];
          doc.addImage(dataUrl, 'PNG', xMm, yMm, sizeMm, sizeMm, imgAlias, 'FAST');

          if (stState.showCutGuides) {
            if (mode === 'bw') {
              doc.setDrawColor(51, 65, 85);
            } else {
              doc.setDrawColor(100, 116, 139);
            }
            doc.setLineWidth(0.35);
            if (typeof doc.setLineDashPattern === 'function') {
              doc.setLineDashPattern([2.5, 2], 0);
            }
            const cx = xMm + sizeMm / 2;
            const cy = yMm + sizeMm / 2;
            doc.line(cx, yMm, xMm + sizeMm, cy);
            doc.line(xMm + sizeMm, cy, cx, yMm + sizeMm);
            doc.line(cx, yMm + sizeMm, xMm, cy);
            doc.line(xMm, cy, cx, yMm);
          }
        }

        if (perPage === 2 && stState.showCutGuides) {
          doc.setDrawColor(148, 163, 184);
          doc.setLineWidth(0.35);
          if (typeof doc.setLineDashPattern === 'function') {
            doc.setLineDashPattern([3, 2.5], 0);
          }
          doc.line(10, ST_A4_H_MM / 2, ST_A4_W_MM - 10, ST_A4_H_MM / 2);
        }
      }

      const modeFileTag = mode === 'bw' ? 'TrangDen_TrongSuot' : 'MauDo';
      const fileName = `Sticker_${buildFileSlugFromText()}_${modeFileTag}_A4_${perPage}cai_${pageCount}trang.pdf`;
      doc.save(fileName);

      if (typeof showToast === 'function') {
        showToast(`✅ Đã xuất file PDF A4 (${mode === 'bw' ? 'Trắng Đen nền trong suốt' : 'Bản Màu đỏ'} • ${perPage} sticker/trang)!`, 'success');
      }
    } catch (err) {
      console.error('Lỗi xuất PDF Sticker:', err);
      if (typeof showToast === 'function') {
        showToast('Lỗi khi xuất PDF: ' + (err && err.message ? err.message : err), 'error');
      }
    } finally {
      isExportingPdf = false;
      if (btnPdf) btnPdf.disabled = false;
    }
  }

  async function downloadStickerPng() {
    const mode = getActiveColorMode();
    const slug = buildFileSlugFromText();
    const fileName = mode === 'bw'
      ? `Sticker_${slug}_TrangDen_NenTrongSuot_2000x2000.png`
      : `Sticker_${slug}_MauDo_2000x2000.png`;
    try {
      const dataUrl = await ensureActiveArtworkDataUrl();
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
      if (typeof showToast === 'function') {
        showToast(
          mode === 'bw'
            ? '💾 Đã tải ảnh Sticker Trắng Đen nền trong suốt (PNG 2000×2000)!'
            : '💾 Đã tải ảnh Sticker nền đỏ (PNG 2000×2000)!',
          'success'
        );
      }
    } catch (err) {
      const link = document.createElement('a');
      link.download = fileName;
      link.href = getActiveArtworkUrl();
      link.click();
    }
  }

  // --------------------------------------------------------------------------
  // 7. EVENT BINDINGS & INIT
  // --------------------------------------------------------------------------

  function setStickerLayout(perPage) {
    stState.perPage = perPage === 2 ? 2 : 1;
    saveStickerState();
    renderStickerTab();
  }

  function setStickerColorMode(mode) {
    stState.colorMode = mode === 'color' ? 'color' : 'bw';
    saveStickerState();
    renderStickerTab();
  }

  function setStickerCustomText(text, fontStyleOpt) {
    stState.customText = String(text == null ? '' : text);
    if (fontStyleOpt && ST_FONT_STYLES[fontStyleOpt]) {
      stState.fontStyle = fontStyleOpt;
    }
    saveStickerState();
    renderStickerTab();
  }

  function bindStickerEvents() {
    const textInput = document.getElementById('stInputCustomText');
    if (textInput) {
      textInput.addEventListener('input', (e) => {
        stState.customText = e.target.value;
        saveStickerState();
        updateSummaryStats();
        if (textDebounceTimer) clearTimeout(textDebounceTimer);
        textDebounceTimer = setTimeout(() => {
          renderStickerTab();
        }, 80);
      });
    }

    document.querySelectorAll('.st-word-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const word = btn.dataset.word || 'Tết';
        const fontOpt = btn.dataset.font || '';
        stState.customText = word;
        if (fontOpt === 'original') {
          stState.fontStyle = 'original';
        } else if (stState.fontStyle === 'original') {
          stState.fontStyle = 'comforter';
        }
        if (textInput) textInput.value = word;
        saveStickerState();
        renderStickerTab();
      });
    });

    const fontSelect = document.getElementById('stSelectFontStyle');
    if (fontSelect) {
      fontSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        stState.fontStyle = ST_FONT_STYLES[val] ? val : 'original';
        saveStickerState();
        renderStickerTab();
      });
    }

    const scaleSlider = document.getElementById('stRangeTextScale');
    if (scaleSlider) {
      scaleSlider.addEventListener('input', (e) => {
        stState.textScale = clampInt(e.target.value, 55, 135, 100);
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnResetTextScale = document.getElementById('stBtnResetTextScale');
    if (btnResetTextScale) {
      btnResetTextScale.addEventListener('click', () => {
        stState.textScale = 100;
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnBw = document.getElementById('stBtnModeBw');
    const btnColor = document.getElementById('stBtnModeColor');
    if (btnBw) btnBw.addEventListener('click', () => setStickerColorMode('bw'));
    if (btnColor) btnColor.addEventListener('click', () => setStickerColorMode('color'));

    const btn1 = document.getElementById('stBtnLayout1');
    const btn2 = document.getElementById('stBtnLayout2');
    if (btn1) btn1.addEventListener('click', () => setStickerLayout(1));
    if (btn2) btn2.addEventListener('click', () => setStickerLayout(2));

    const slider = document.getElementById('stRangeSizeMm');
    if (slider) {
      slider.addEventListener('input', (e) => {
        const spec = ST_DEFAULTS_BY_LAYOUT[stState.perPage];
        const val = clampInt(e.target.value, spec.minMm, spec.maxMm, spec.defaultSizeMm);
        if (stState.perPage === 2) stState.sizeMm2 = val;
        else stState.sizeMm1 = val;
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnResetSize = document.getElementById('stBtnResetSize');
    if (btnResetSize) {
      btnResetSize.addEventListener('click', () => {
        const spec = ST_DEFAULTS_BY_LAYOUT[stState.perPage];
        if (stState.perPage === 2) stState.sizeMm2 = spec.defaultSizeMm;
        else stState.sizeMm1 = spec.defaultSizeMm;
        saveStickerState();
        renderStickerTab();
      });
    }

    const qtyInput = document.getElementById('stInputPageCount');
    if (qtyInput) {
      qtyInput.addEventListener('input', (e) => {
        stState.pageCount = clampInt(e.target.value, 1, 50, 1);
        saveStickerState();
        updateSummaryStats();
      });
    }

    document.querySelectorAll('.st-page-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = parseInt(btn.dataset.pages, 10);
        if (!isNaN(p) && p >= 1) {
          stState.pageCount = clampInt(p, 1, 50, 1);
          if (qtyInput) qtyInput.value = String(stState.pageCount);
          saveStickerState();
          updateSummaryStats();
        }
      });
    });

    const chkCut = document.getElementById('stChkCutGuides');
    if (chkCut) {
      chkCut.addEventListener('change', (e) => {
        stState.showCutGuides = !!e.target.checked;
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnViewA4 = document.getElementById('stBtnViewA4');
    const btnViewSingle = document.getElementById('stBtnViewSingle');
    if (btnViewA4) {
      btnViewA4.addEventListener('click', () => {
        stState.viewMode = 'a4';
        saveStickerState();
        renderStickerTab();
      });
    }
    if (btnViewSingle) {
      btnViewSingle.addEventListener('click', () => {
        stState.viewMode = 'single';
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnPrint = document.getElementById('stBtnPrintA4');
    if (btnPrint) btnPrint.addEventListener('click', printStickerA4);

    const btnPdf = document.getElementById('stBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportStickerPdf);

    const btnPng = document.getElementById('stBtnDownloadPng');
    if (btnPng) btnPng.addEventListener('click', downloadStickerPng);

    window.addEventListener('resize', () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const sec = document.getElementById('sectionSticker');
        if (sec && sec.style.display !== 'none' && stState.viewMode === 'a4') {
          applyPreviewScale();
        }
      }, 120);
    });
  }

  function initStickerModule() {
    loadStickerState();
    bindStickerEvents();
    renderStickerTab();
  }

  document.addEventListener('DOMContentLoaded', initStickerModule);

  // Global exports for tab switcher & automated tests
  window.renderStickerTab = renderStickerTab;
  window.setStickerLayout = setStickerLayout;
  window.setStickerColorMode = setStickerColorMode;
  window.setStickerCustomText = setStickerCustomText;
  window.printStickerA4 = printStickerA4;
  window.exportStickerPdf = exportStickerPdf;
  window.StickerModule = {
    getState: () => Object.assign({}, stState),
    getActiveSizeMm,
    getActiveColorMode,
    getActiveArtworkUrl,
    isUsingOriginalTetArtwork,
    ensureActiveArtworkDataUrl,
    buildA4PageHtml,
    setStickerLayout,
    setStickerColorMode,
    setStickerCustomText,
    renderStickerTab
  };
})();
