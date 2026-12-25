// ==========================================================================
// TAB 5: STICKER TẾT HÌNH THOI — BỐ CỤC A4 ĐỨNG (1 STICKER/A4 & 2 STICKER/A4)
// Dùng chính xác bộ font gốc UTM Thư Pháp Thiên Ân (100% giống chữ TẾT ảnh mẫu)
// cùng 3 font thư pháp Việt chuẩn (Đức Thủy, Ông Đồ Già, Ông Đồ Trẻ)
// Hoàn toàn độc lập, không ảnh hưởng các tab khác.
// ==========================================================================

(function () {
  'use strict';

  const ST_STORAGE_KEY = 'phanca_tet_sticker_config_v7';
  const ST_ARTWORK_URLS = {
    bw: 'assets/sticker-tet-bw.png?v=20261220_v7',
    color: 'assets/sticker-tet-diamond.png?v=20261220_v7'
  };
  const ST_FRAME_URLS = {
    bw: 'assets/sticker-tet-frame-bw.png?v=20261220_v7',
    color: 'assets/sticker-tet-frame-color.png?v=20261220_v7'
  };
  const ST_THIENAN_DIGITS_URL = 'assets/sticker-thienan-digits.png?v=20261220_v6';
  const ST_THIENAN_DIGIT_ATLAS = {
    '0': { x: 12, y: 12, w: 259, h: 380 },
    '1': { x: 283, y: 12, w: 216, h: 380 },
    '2': { x: 511, y: 12, w: 276, h: 380 },
    '3': { x: 799, y: 12, w: 265, h: 380 },
    '4': { x: 1076, y: 12, w: 286, h: 380 },
    '5': { x: 1374, y: 12, w: 270, h: 380 },
    '6': { x: 1656, y: 12, w: 253, h: 380 },
    '7': { x: 1921, y: 12, w: 265, h: 380 },
    '8': { x: 2198, y: 12, w: 215, h: 380 },
    '9': { x: 2425, y: 12, w: 256, h: 380 }
  };

  const ST_FONT_STYLES = {
    thienan: {
      label: 'UTM Thư Pháp Thiên Ân',
      family: 'UTM ThuPhap Thien An',
      useDigitAtlas: true,
      fallbackFamily: 'UTM Ong Do Gia',
      fallbackPattern: /([%.,/+\-!?():&#@*=$₫'"]+)/,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.15
    },
    ducthuy: {
      label: 'Đức Thủy Thư Pháp',
      family: 'Fz DucThuy ThuPhap',
      useDigitAtlas: false,
      fallbackFamily: 'UTM Ong Do Gia',
      fallbackPattern: /([%.,/+\-!?():&#@*=$₫'"]+)/,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.14
    },
    ongdogia: {
      label: 'UTM Ông Đồ Già',
      family: 'UTM Ong Do Gia',
      useDigitAtlas: false,
      fallbackFamily: null,
      fallbackPattern: null,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.18
    },
    ongdotre: {
      label: 'UTM Ông Đồ Trẻ',
      family: 'UTM Ong Do Tre',
      useDigitAtlas: false,
      fallbackFamily: null,
      fallbackPattern: null,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.18
    },
    original: {
      label: 'Ảnh tách gốc',
      family: 'UTM ThuPhap Thien An',
      useDigitAtlas: true,
      fallbackFamily: 'UTM Ong Do Gia',
      fallbackPattern: /([%.,/+\-!?():&#@*=$₫'"]+)/,
      fallbackScale: 1.0,
      weight: '400',
      italic: false,
      lineGap: 1.15
    }
  };

  const ST_A4_W_MM = 210;
  const ST_A4_H_MM = 297;
  const ST_A4_W_PX = 793.7;
  const ST_A4_H_PX = 1122.5;
  const ST_CANVAS_SIZE = 2000;

  const ST_DEFAULTS_BY_LAYOUT = {
    1: { cols: 1, rows: 1, defaultSizeMm: 192, minMm: 120, maxMm: 194, gapMm: 0, colGapMm: 0, rowGapMm: 0 },
    2: { cols: 1, rows: 2, defaultSizeMm: 136, minMm: 90, maxMm: 138, gapMm: 5, colGapMm: 0, rowGapMm: 5 },
    6: { cols: 2, rows: 3, defaultSizeMm: 88, minMm: 60, maxMm: 88, gapMm: 6, colGapMm: 6, rowGapMm: 6 },
    8: { cols: 2, rows: 3, nested: true, defaultSizeMm: 88, minMm: 60, maxMm: 88, gapMm: 6, colGapMm: 10, rowGapMm: 6 }
  };

  function normalizePerPage(val) {
    const n = parseInt(val, 10);
    return ST_DEFAULTS_BY_LAYOUT[n] ? n : 1;
  }

  const DEFAULT_STATE = {
    customText: 'Tết',       // Chữ nhập thủ công (mặc định 'Tết')
    fontStyle: 'thienan',    // Mặc định dùng CHÍNH XÁC UTM Thư Pháp Thiên Ân giống 100% chữ TẾT
    autoTitleCase: true,     // Tự viết hoa chữ đầu (XUÂN -> Xuân) chuẩn nét thư pháp Ông Đồ
    textScale: 135,          // % cỡ chữ thủ công (55..135, mặc định 135%)
    colorMode: 'bw',         // Mặc định Trắng Đen nền trong suốt 100% (chuẩn thống nhất mọi mẫu)
    perPage: 1,              // 1, 2, 6 hoặc 8 sticker / trang A4 đứng
    sizeMm1: 192,            // Đường chéo (mm) chuẩn vùng in A4 (lề an toàn ~7,8 mm kể cả viền cắt 2 mm)
    sizeMm2: 136,            // Đường chéo (mm) chuẩn vùng in A4 2 cái/trang (lề an toàn ~8,3 mm)
    sizeMm6: 88,             // Đường chéo (mm) chuẩn vùng in A4 6 cái/trang (lưới 2×3, lề an toàn ~8,4 mm)
    sizeMm8: 88,             // Đường chéo (mm) chuẩn vùng in A4 8 cái/trang (6 ngoài + 2 chèn giữa hàng, lề an toàn ~8,4 mm)
    pageCount: 1,            // Mặc định 1 trang A4
    showCutGuides: true,     // Mặc định bật viền cắt nét đứt cách viền đen đúng 2 mm
    viewMode: 'a4'           // 'a4' | 'single'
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
  // 1. PERSISTENCE & TEXT FORMATTING HELPERS
  // --------------------------------------------------------------------------

  function loadStickerState() {
    try {
      const raw = localStorage.getItem(ST_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        stState = Object.assign({}, DEFAULT_STATE, parsed);
        stState.customText = typeof stState.customText === 'string' ? stState.customText : 'Tết';
        stState.fontStyle = ST_FONT_STYLES[stState.fontStyle] ? stState.fontStyle : 'thienan';
        stState.autoTitleCase = stState.autoTitleCase !== false;
        stState.textScale = clampInt(stState.textScale, 55, 135, 135);
        stState.colorMode = 'bw';
        stState.perPage = normalizePerPage(stState.perPage);
        stState.pageCount = 1;
        stState.sizeMm1 = clampInt(stState.sizeMm1, 120, 194, 192);
        stState.sizeMm2 = clampInt(stState.sizeMm2, 90, 138, 136);
        stState.sizeMm6 = clampInt(stState.sizeMm6, 60, 88, 88);
        // Nâng cấp tự động cấu hình cũ (64 mm dạng 2×4) lên chuẩn 88 mm dạng xếp xen kẽ 6+2
        stState.sizeMm8 = (Number(parsed.sizeMm8) === 64 && !parsed.sizeMm8NestedV2)
          ? 88
          : clampInt(stState.sizeMm8, 60, 88, 88);
        stState.sizeMm8NestedV2 = true;
        stState.showCutGuides = stState.showCutGuides !== false;
        stState.viewMode = 'a4';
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

  function formatCalligraphyTitleCase(line) {
    return String(line || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(word => {
        const chars = Array.from(word);
        if (chars.length === 0) return '';
        const first = chars[0].toLocaleUpperCase('vi-VN');
        const rest = chars.slice(1).join('').toLocaleLowerCase('vi-VN');
        return first + rest;
      })
      .join(' ');
  }

  function getCleanCustomLines() {
    const raw = String(stState.customText == null ? '' : stState.customText);
    const lines = raw
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    if (stState.autoTitleCase) {
      return lines.map(formatCalligraphyTitleCase);
    }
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
      ? 'thienan'
      : stState.fontStyle;
    return ST_FONT_STYLES[styleKey];
  }

  function getActiveArtworkUrl() {
    const mode = getActiveColorMode();
    return isUsingOriginalTetArtwork() ? ST_ARTWORK_URLS[mode] : ST_FRAME_URLS[mode];
  }

  function getActiveSizeMm() {
    const perPage = normalizePerPage(stState.perPage);
    if (perPage === 2) return stState.sizeMm2;
    if (perPage === 6) return stState.sizeMm6;
    if (perPage === 8) return stState.sizeMm8;
    return stState.sizeMm1;
  }

  function setActiveSizeMm(val) {
    const perPage = normalizePerPage(stState.perPage);
    if (perPage === 2) stState.sizeMm2 = val;
    else if (perPage === 6) stState.sizeMm6 = val;
    else if (perPage === 8) stState.sizeMm8 = val;
    else stState.sizeMm1 = val;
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
        const loads = [];
        const mainDesc = `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} 120px "${fontSpec.family}"`;
        loads.push(document.fonts.load(mainDesc, sampleText || 'Tết Xuân Phúc Lộc Thọ'));
        if (fontSpec.fallbackFamily) {
          const fbDesc = `400 120px "${fontSpec.fallbackFamily}"`;
          loads.push(document.fonts.load(fbDesc, '0123456789%/-.,!'));
        }
        await Promise.race([
          Promise.all(loads),
          new Promise(res => setTimeout(res, 2200))
        ]);
        if (document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise(res => setTimeout(res, 1000))
          ]);
        }
      }
    } catch (e) {}
  }

  // --------------------------------------------------------------------------
  // 2. PIXEL-BBOX DIAMOND-SAFE COMPOSITE 2000x2000 CALLIGRAPHY RENDERER
  // Đảm bảo mọi nét cọ dài của UTM Thư Pháp Thiên Ân (X, L, P, T...) luôn căn giữa
  // chuẩn xác và nằm gọn hoàn toàn bên trong khung 4 hoa văn góc.
  // --------------------------------------------------------------------------

  function scanCanvasInkMetrics(ctx, width, height, step = 4) {
    try {
      if (typeof ctx.getImageData !== 'function') return null;
      const imgData = ctx.getImageData(0, 0, width, height);
      const data = imgData && imgData.data ? imgData.data : null;
      if (!data) return null;

      let minX = width;
      let maxX = -1;
      let minY = height;
      let maxY = -1;

      for (let y = 0; y < height; y += step) {
        const rowOff = y * width * 4;
        for (let x = 0; x < width; x += step) {
          if (data[rowOff + x * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX < minX || maxY < minY) return null;

      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      let maxDiamondDist = 0;

      for (let y = minY; y <= maxY; y += step) {
        const rowOff = y * width * 4;
        const dy = Math.abs(y - cy);
        for (let x = minX; x <= maxX; x += step) {
          if (data[rowOff + x * 4 + 3] > 32) {
            const d = Math.abs(x - cx) + dy;
            if (d > maxDiamondDist) maxDiamondDist = d;
          }
        }
      }

      return {
        minX,
        maxX,
        minY,
        maxY,
        width: maxX - minX + 1,
        height: maxY - minY + 1,
        cx,
        cy,
        maxDiamondDist
      };
    } catch (e) {
      return null;
    }
  }

  function splitLineIntoFontSegments(line, fontSpec, hasDigitAtlas) {
    const raw = String(line);
    const out = [];

    // Bước 1: tách riêng các chuỗi chữ số 0-9 khi dùng bộ số thư pháp Thiên Ân
    const digitParts = (fontSpec.useDigitAtlas && hasDigitAtlas)
      ? raw.split(/([0-9]+)/).filter(Boolean)
      : [raw];

    digitParts.forEach(part => {
      if (fontSpec.useDigitAtlas && hasDigitAtlas && /^[0-9]+$/.test(part)) {
        out.push({ type: 'digits', text: part });
        return;
      }
      if (!fontSpec.fallbackFamily || !fontSpec.fallbackPattern) {
        out.push({ type: 'text', text: part });
        return;
      }
      const subParts = part.split(fontSpec.fallbackPattern).filter(Boolean);
      subParts.forEach(sub => {
        if (fontSpec.fallbackPattern.test(sub)) {
          out.push({ type: 'symbol', text: sub });
        } else {
          out.push({ type: 'text', text: sub });
        }
      });
    });

    return out;
  }

  function measureDigitRunWidth(digitStr, digitH) {
    const gap = digitH * 0.08;
    let totalW = 0;
    let count = 0;
    for (let i = 0; i < digitStr.length; i++) {
      const g = ST_THIENAN_DIGIT_ATLAS[digitStr[i]];
      if (!g) continue;
      totalW += (g.w / g.h) * digitH;
      count++;
    }
    if (count > 1) totalW += gap * (count - 1);
    return totalW;
  }

  function drawDigitRunOnContext(ctx, digitAtlasImg, digitStr, startX, topY, digitH) {
    const gap = digitH * 0.08;
    let curX = startX;
    for (let i = 0; i < digitStr.length; i++) {
      const g = ST_THIENAN_DIGIT_ATLAS[digitStr[i]];
      if (!g) continue;
      const dw = (g.w / g.h) * digitH;
      ctx.drawImage(digitAtlasImg, g.x, g.y, g.w, g.h, curX, topY, dw, digitH);
      curX += dw + gap;
    }
  }

  function buildCanvasFontString(fontSpec, fontSize, isFallback) {
    if (isFallback && fontSpec.fallbackFamily) {
      const fbSize = Math.round(fontSize * (fontSpec.fallbackScale || 1.0));
      return `400 ${fbSize}px "${fontSpec.fallbackFamily}", serif`;
    }
    const stack = fontSpec.fallbackFamily
      ? `"${fontSpec.family}", "${fontSpec.fallbackFamily}", serif`
      : `"${fontSpec.family}", serif`;
    return `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} ${fontSize}px ${stack}`;
  }

  function renderLinesOnContext(ctx, lines, fontSpec, fontSize, centerX, centerY, fillColor, digitAtlasImg) {
    const hasDigitAtlas = Boolean(digitAtlasImg);
    const stepY = fontSize * (fontSpec.lineGap || 1.15);
    const firstY = centerY - ((lines.length - 1) * stepY) / 2;
    const digitH = fontSize * 0.78;

    ctx.save();
    ctx.fillStyle = fillColor;

    lines.forEach((line, idx) => {
      const lineY = firstY + idx * stepY;
      const segments = splitLineIntoFontSegments(line, fontSpec, hasDigitAtlas);

      if (segments.length === 1 && segments[0].type === 'digits') {
        const totalW = measureDigitRunWidth(segments[0].text, digitH);
        drawDigitRunOnContext(ctx, digitAtlasImg, segments[0].text, centerX - totalW / 2, lineY - digitH / 2, digitH);
      } else if (segments.length === 1) {
        ctx.font = buildCanvasFontString(fontSpec, fontSize, segments[0].type === 'symbol');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(segments[0].text, centerX, lineY);
      } else {
        // Dòng kết hợp chữ + số/ký hiệu (VD: "Xuân 2027", "Sale 50%")
        const measured = segments.map(seg => {
          if (seg.type === 'digits') {
            return {
              type: 'digits',
              text: seg.text,
              width: measureDigitRunWidth(seg.text, digitH)
            };
          }
          const fStr = buildCanvasFontString(fontSpec, fontSize, seg.type === 'symbol');
          ctx.font = fStr;
          const m = ctx.measureText(seg.text);
          const w = (m && typeof m.width === 'number') ? m.width : (seg.text.length * fontSize * 0.55);
          return { type: seg.type, text: seg.text, fontStr: fStr, width: w };
        });

        const totalW = measured.reduce((sum, item) => sum + item.width, 0);
        let curX = centerX - totalW / 2;
        const baselineY = lineY + fontSize * 0.28;

        measured.forEach(item => {
          if (item.type === 'digits') {
            drawDigitRunOnContext(ctx, digitAtlasImg, item.text, curX, baselineY - digitH * 0.94, digitH);
          } else {
            ctx.font = item.fontStr;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.fillText(item.text, curX, baselineY);
          }
          curX += item.width;
        });
      }
    });

    ctx.restore();
  }

  function computeFallbackFontSize(ctx, lines, fontSpec, userScalePct) {
    const scaleFactor = clampInt(userScalePct, 55, 135, 135) / 100;
    const maxChars = Math.max(...lines.map(l => l.length), 1);
    let fs = lines.length === 1
      ? (maxChars <= 4 ? 540 : 380)
      : Math.max(150, Math.floor(620 / lines.length));
    fs = Math.round(fs * scaleFactor);
    const SAFE_RADIUS = 695;
    const lineGap = fontSpec.lineGap || 1.12;

    while (fs > 64) {
      ctx.font = `${fontSpec.italic ? 'italic ' : ''}${fontSpec.weight} ${fs}px "${fontSpec.family}", serif`;
      const stepY = fs * lineGap;
      const totalH = (lines.length - 1) * stepY + fs;
      let ok = totalH <= 1100;
      if (ok) {
        const y0 = 1000 - ((lines.length - 1) * stepY) / 2;
        for (let i = 0; i < lines.length; i++) {
          const w = (ctx.measureText(lines[i]).width) || (lines[i].length * fs * 0.55);
          const dy = Math.abs(y0 + i * stepY - 1000) + fs * 0.45;
          if (w > Math.max(0, 2 * (SAFE_RADIUS - dy))) {
            ok = false;
            break;
          }
        }
      }
      if (ok) break;
      fs = Math.floor(fs * 0.92);
    }
    return fs;
  }

  async function ensureActiveArtworkDataUrl() {
    const mode = getActiveColorMode();

    // Nếu người dùng chọn tường minh "Ảnh tách gốc" với chữ Tết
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

    // Ghép khung 4 hoa văn góc + chữ thư pháp Việt sắc nét 2000x2000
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

    const needsDigitAtlas = Boolean(fontSpec.useDigitAtlas && /[0-9]/.test(lines.join('')));
    const [frameImg, digitAtlasImg] = await Promise.all([
      loadImageCached(ST_FRAME_URLS[mode]),
      needsDigitAtlas ? loadImageCached(ST_THIENAN_DIGITS_URL).catch(() => null) : Promise.resolve(null),
      ensureFontLoaded(fontSpec, lines.join(' '))
    ]);

    const canvas = document.createElement('canvas');
    canvas.width = ST_CANVAS_SIZE;
    canvas.height = ST_CANVAS_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, ST_CANVAS_SIZE, ST_CANVAS_SIZE);

    // 1. Vẽ khung 4 hoa văn góc (trong suốt ở B&W, nền đỏ ở Bản Màu)
    ctx.drawImage(frameImg, 0, 0, ST_CANVAS_SIZE, ST_CANVAS_SIZE);

    // 2. Vẽ chữ thư pháp với căn giữa chính xác theo pixel mực thực tế (không lệch đuôi nét cọ)
    if (lines.length > 0) {
      const inkColor = mode === 'bw' ? '#000000' : '#1C1718';
      const userScale = clampInt(stState.textScale, 55, 135, 135) / 100;

      // Pass 1: Đo khung mực thực tế trên canvas phụ 1200x1200
      const probeSize = 1200;
      const probeCanvas = document.createElement('canvas');
      probeCanvas.width = probeSize;
      probeCanvas.height = probeSize;
      const pctx = probeCanvas.getContext('2d');
      const probeFs = lines.length === 1 ? 210 : Math.max(84, Math.floor(260 / lines.length));
      renderLinesOnContext(pctx, lines, fontSpec, probeFs, probeSize / 2, probeSize / 2, inkColor, digitAtlasImg);

      const probeMetrics = scanCanvasInkMetrics(pctx, probeSize, probeSize, 4);

      if (probeMetrics && probeMetrics.maxDiamondDist > 10) {
        // Tính cỡ chữ cuối cùng sao cho toàn bộ nét chữ (kể cả đuôi dài) nằm gọn trong viền đen đôi & 4 hoa văn góc
        const targetRadius = Math.min(800, 695 * userScale);
        const rawScale = targetRadius / probeMetrics.maxDiamondDist;
        const finalFs = clampInt(Math.round(probeFs * rawScale), 56, 980, 320);

        // Pass 2: Render vector sắc nét ở cỡ chữ cuối trên canvas phụ 2400x2400 rồi dán đúng tâm (1000, 1000)
        const inkCanvasSize = 2400;
        const inkCanvas = document.createElement('canvas');
        inkCanvas.width = inkCanvasSize;
        inkCanvas.height = inkCanvasSize;
        const ictx = inkCanvas.getContext('2d');
        renderLinesOnContext(ictx, lines, fontSpec, finalFs, inkCanvasSize / 2, inkCanvasSize / 2, inkColor, digitAtlasImg);

        const finalMetrics = scanCanvasInkMetrics(ictx, inkCanvasSize, inkCanvasSize, 4);
        if (finalMetrics) {
          const drawX = Math.round(ST_CANVAS_SIZE / 2 - finalMetrics.cx);
          const drawY = Math.round(ST_CANVAS_SIZE / 2 - finalMetrics.cy);
          ctx.drawImage(inkCanvas, drawX, drawY);
        } else {
          ctx.drawImage(inkCanvas, (ST_CANVAS_SIZE - inkCanvasSize) / 2, (ST_CANVAS_SIZE - inkCanvasSize) / 2);
        }
      } else {
        // Fallback an toàn cho môi trường headless/mock không có rasterizer getImageData
        const fallbackFs = computeFallbackFontSize(ctx, lines, fontSpec, stState.textScale);
        renderLinesOnContext(ctx, lines, fontSpec, fallbackFs, ST_CANVAS_SIZE / 2, ST_CANVAS_SIZE / 2, inkColor, digitAtlasImg);
      }
    }

    const dataUrl = canvas.toDataURL('image/png');
    lastCompositeKey = cacheKey;
    lastCompositeDataUrl = dataUrl;
    return dataUrl;
  }

  // --------------------------------------------------------------------------
  // 3. HTML BUILDERS (A4 PORTRAIT 1-UP & 2-UP)
  // --------------------------------------------------------------------------

  function buildTetCutDiamondSvg(sizeMm) {
    // Mép ngoài viền đen hình thoi nằm ở bán kính (1000 - 12*sqrt(2))/2000 = 491.515/1000 * sizeMm
    // Dịch vuông góc ra ngoài đúng 2mm => bán kính đường chéo tăng 2 * sqrt(2) mm
    const radUnits = 491.515 + ((2 * Math.SQRT2) / sizeMm) * 1000;
    const pTop = `500,${(500 - radUnits).toFixed(2)}`;
    const pRight = `${(500 + radUnits).toFixed(2)},500`;
    const pBot = `500,${(500 + radUnits).toFixed(2)}`;
    const pLeft = `${(500 - radUnits).toFixed(2)},500`;
    const sw = ((0.38 / sizeMm) * 1000).toFixed(2);
    const dash = ((2.4 / sizeMm) * 1000).toFixed(2);
    const gap = ((1.8 / sizeMm) * 1000).toFixed(2);
    return `<svg class="st-cut-diamond-svg" viewBox="0 0 1000 1000" overflow="visible" preserveAspectRatio="none" aria-hidden="true">
           <polygon points="${pTop} ${pRight} ${pBot} ${pLeft}" fill="none" stroke="#64748b" stroke-width="${sw}" stroke-dasharray="${dash},${gap}" />
         </svg>`;
  }

  function getTetSlotCoords(perPage, sizeMm) {
    const p = normalizePerPage(perPage);
    const spec = ST_DEFAULTS_BY_LAYOUT[p];
    const half = sizeMm / 2;
    const midX = ST_A4_W_MM / 2;
    const midY = ST_A4_H_MM / 2;

    if (p === 8) {
      // 6 hình thoi lưới 2×3 + 2 hình thoi chèn chính giữa 2 ô trống giữa các hàng
      const dx = sizeMm + (spec.colGapMm || 10);
      const dy = sizeMm + (spec.rowGapMm || 6);
      const colXs = [midX - dx / 2, midX + dx / 2];
      const rowYs = [midY - dy, midY, midY + dy];
      const coords = [];
      for (let r = 0; r < rowYs.length; r++) {
        for (let c = 0; c < colXs.length; c++) {
          coords.push({ x: colXs[c] - half, y: rowYs[r] - half });
        }
      }
      // 2 sticker chèn vào 2 ô trống chính giữa (giữa hàng 1-2 và giữa hàng 2-3)
      coords.push({ x: midX - half, y: (midY - dy / 2) - half });
      coords.push({ x: midX - half, y: (midY + dy / 2) - half });
      return coords;
    }

    const cols = spec.cols || 1;
    const rows = spec.rows || 1;
    const colGapMm = spec.colGapMm || 0;
    const rowGapMm = spec.rowGapMm || 0;
    const totalW = cols * sizeMm + (cols - 1) * colGapMm;
    const totalH = rows * sizeMm + (rows - 1) * rowGapMm;
    const startX = (ST_A4_W_MM - totalW) / 2;
    const startY = (ST_A4_H_MM - totalH) / 2;
    const coords = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        coords.push({
          x: startX + c * (sizeMm + colGapMm),
          y: startY + r * (sizeMm + rowGapMm)
        });
      }
    }
    return coords;
  }

  function buildStickerSlotHtml(sizeMm, imgSrc, posOpt) {
    const mode = getActiveColorMode();
    const cutSvg = stState.showCutGuides ? buildTetCutDiamondSvg(sizeMm) : '';

    const labelText = getCleanCustomLines().join(' ') || 'Tết';
    const altText = mode === 'bw'
      ? `Sticker ${escapeHtml(labelText)} trắng đen nền trong suốt`
      : `Sticker ${escapeHtml(labelText)} hình thoi đỏ`;

    const posStyle = posOpt
      ? `position: absolute; left: ${posOpt.x.toFixed(2)}mm; top: ${posOpt.y.toFixed(2)}mm; `
      : '';

    return `
      <div class="st-sticker-slot" style="${posStyle}width: ${sizeMm}mm; height: ${sizeMm}mm;">
        <img class="st-diamond-img" src="${escapeHtml(imgSrc)}" alt="${altText}">
        ${cutSvg}
      </div>
    `;
  }

  function buildA4PageHtml(imgSrc) {
    const perPage = normalizePerPage(stState.perPage);
    const sizeMm = getActiveSizeMm();
    const layoutClass = `layout-${perPage}`;

    let slotsHtml = '';
    if (perPage === 8) {
      const coords = getTetSlotCoords(8, sizeMm);
      for (let i = 0; i < coords.length; i++) {
        slotsHtml += buildStickerSlotHtml(sizeMm, imgSrc, coords[i]);
      }
    } else {
      for (let i = 0; i < perPage; i++) {
        slotsHtml += buildStickerSlotHtml(sizeMm, imgSrc);
      }
    }

    return `
      <div class="st-a4-page ${layoutClass}">
        ${slotsHtml}
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // 4. UI SYNC & LIVE PREVIEW RENDERING
  // --------------------------------------------------------------------------

  function updateSummaryStats() {
    const mode = getActiveColorMode();
    const perPage = normalizePerPage(stState.perPage);
    const pageCount = clampInt(stState.pageCount, 1, 50, 1);
    const totalStickers = perPage * pageCount;
    const sizeMm = getActiveSizeMm();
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
    setEl('stTextScaleBadge', usingOrig ? 'Ảnh gốc' : `${stState.textScale}%`);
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

    const textInput = document.getElementById('stInputCustomText');
    if (textInput && document.activeElement !== textInput) {
      textInput.value = stState.customText;
    }
    const fontSelect = document.getElementById('stSelectFontStyle');
    if (fontSelect) fontSelect.value = stState.fontStyle;

    const chkTitle = document.getElementById('stChkAutoTitleCase');
    if (chkTitle) chkTitle.checked = !!stState.autoTitleCase;

    const scaleSlider = document.getElementById('stRangeTextScale');
    if (scaleSlider) {
      scaleSlider.value = String(stState.textScale);
      scaleSlider.disabled = usingOrig;
    }
    const scaleWrap = document.getElementById('stTextScaleWrap');
    if (scaleWrap) scaleWrap.classList.toggle('is-disabled-scale', usingOrig);

    const activeCleanJoined = getCleanCustomLines().join('\n');
    document.querySelectorAll('.st-word-preset-btn').forEach(btn => {
      const presetWord = (btn.dataset.word || '').trim();
      btn.classList.toggle('active', activeCleanJoined === presetWord);
    });

    const btnBw = document.getElementById('stBtnModeBw');
    const btnColor = document.getElementById('stBtnModeColor');
    if (btnBw) btnBw.classList.toggle('active', mode === 'bw');
    if (btnColor) btnColor.classList.toggle('active', mode === 'color');

    document.querySelectorAll('.st-mini-diamond').forEach(el => {
      el.classList.toggle('is-bw', mode === 'bw');
    });

    const btn1 = document.getElementById('stBtnLayout1');
    const btn2 = document.getElementById('stBtnLayout2');
    const btn6 = document.getElementById('stBtnLayout6');
    const btn8 = document.getElementById('stBtnLayout8');
    if (btn1) btn1.classList.toggle('active', perPage === 1);
    if (btn2) btn2.classList.toggle('active', perPage === 2);
    if (btn6) btn6.classList.toggle('active', perPage === 6);
    if (btn8) btn8.classList.toggle('active', perPage === 8);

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
      btnPrintText.textContent = 'IN NGAY';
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
    const sourceTag = isUsingOriginalTetArtwork()
      ? 'Ảnh tách gốc 100%'
      : `"${labelText}" • ${getEffectiveFontSpec().label}`;

    if (stState.viewMode === 'single') {
      const frameClass = mode === 'bw' ? 'st-single-frame is-transparent-grid' : 'st-single-frame';
      const caption = mode === 'bw'
        ? `Bản Trắng Đen • Nền trong suốt 100% • ${sourceTag} • ${sizeMm} mm (cạnh ~${sideMm} mm)`
        : `Bản Màu Đỏ • ${sourceTag} • ${sizeMm} mm (cạnh ~${sideMm} mm)`;

      const cutSvg = stState.showCutGuides ? buildTetCutDiamondSvg(sizeMm) : '';
      stage.innerHTML = `
        <div class="st-single-stage">
          <div class="${frameClass}">
            <div class="st-single-inner">
              <img class="st-diamond-img" src="${escapeHtml(imgSrc)}" alt="Sticker thư pháp hình thoi">
              ${cutSvg}
            </div>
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
    const perPage = normalizePerPage(stState.perPage);
    let allPagesHtml = '';
    for (let p = 0; p < pageCount; p++) {
      allPagesHtml += buildA4PageHtml(imgSrc);
    }

    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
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
  <link rel="stylesheet" href="sticker.css?v=20261225_v10">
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
      height: 296.5mm;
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

      const perPage = normalizePerPage(stState.perPage);
      const pageCount = clampInt(stState.pageCount, 1, 50, 1);
      const sizeMm = getActiveSizeMm();
      const slotCoords = getTetSlotCoords(perPage, sizeMm);

      const imgAlias = `sticker_${mode}_${buildFileSlugFromText()}`;

      for (let p = 0; p < pageCount; p++) {
        if (p > 0) doc.addPage('a4', 'portrait');

        for (let i = 0; i < slotCoords.length; i++) {
          const xMm = slotCoords[i].x;
          const yMm = slotCoords[i].y;
          doc.addImage(dataUrl, 'PNG', xMm, yMm, sizeMm, sizeMm, imgAlias, 'FAST');

          if (stState.showCutGuides) {
            doc.setDrawColor(100, 116, 139);
            doc.setLineWidth(0.35);
            if (typeof doc.setLineDashPattern === 'function') {
              doc.setLineDashPattern([2.5, 2], 0);
            }
            const cx = xMm + sizeMm / 2;
            const cy = yMm + sizeMm / 2;
            const cutHalf = sizeMm * 0.491515 + 2 * Math.SQRT2;
            doc.line(cx, cy - cutHalf, cx + cutHalf, cy);
            doc.line(cx + cutHalf, cy, cx, cy + cutHalf);
            doc.line(cx, cy + cutHalf, cx - cutHalf, cy);
            doc.line(cx - cutHalf, cy, cx, cy - cutHalf);
          }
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
    stState.perPage = normalizePerPage(perPage);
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
        }, 70);
      });
    }

    document.querySelectorAll('.st-word-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const word = btn.dataset.word || 'Tết';
        stState.customText = word;
        if (stState.fontStyle === 'original' && word.toLowerCase() !== 'tết') {
          stState.fontStyle = 'thienan';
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
        stState.fontStyle = ST_FONT_STYLES[val] ? val : 'thienan';
        saveStickerState();
        renderStickerTab();
      });
    }

    const chkTitle = document.getElementById('stChkAutoTitleCase');
    if (chkTitle) {
      chkTitle.addEventListener('change', (e) => {
        stState.autoTitleCase = !!e.target.checked;
        saveStickerState();
        renderStickerTab();
      });
    }

    const scaleSlider = document.getElementById('stRangeTextScale');
    if (scaleSlider) {
      scaleSlider.addEventListener('input', (e) => {
        stState.textScale = clampInt(e.target.value, 55, 135, 135);
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnResetTextScale = document.getElementById('stBtnResetTextScale');
    if (btnResetTextScale) {
      btnResetTextScale.addEventListener('click', () => {
        stState.textScale = 135;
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
    const btn6 = document.getElementById('stBtnLayout6');
    const btn8 = document.getElementById('stBtnLayout8');
    if (btn1) btn1.addEventListener('click', () => setStickerLayout(1));
    if (btn2) btn2.addEventListener('click', () => setStickerLayout(2));
    if (btn6) btn6.addEventListener('click', () => setStickerLayout(6));
    if (btn8) btn8.addEventListener('click', () => setStickerLayout(8));

    const slider = document.getElementById('stRangeSizeMm');
    if (slider) {
      slider.addEventListener('input', (e) => {
        const spec = ST_DEFAULTS_BY_LAYOUT[normalizePerPage(stState.perPage)];
        const val = clampInt(e.target.value, spec.minMm, spec.maxMm, spec.defaultSizeMm);
        setActiveSizeMm(val);
        saveStickerState();
        renderStickerTab();
      });
    }

    const btnResetSize = document.getElementById('stBtnResetSize');
    if (btnResetSize) {
      btnResetSize.addEventListener('click', () => {
        const spec = ST_DEFAULTS_BY_LAYOUT[normalizePerPage(stState.perPage)];
        setActiveSizeMm(spec.defaultSizeMm);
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
    getCleanCustomLines,
    isUsingOriginalTetArtwork,
    ensureActiveArtworkDataUrl,
    buildA4PageHtml,
    setStickerLayout,
    setStickerColorMode,
    setStickerCustomText,
    renderStickerTab
  };
})();
