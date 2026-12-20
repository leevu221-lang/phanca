// ==========================================================================
// TAB 5: STICKER TẾT HÌNH THOI — BỐ CỤC A4 ĐỨNG (1 STICKER/A4 & 2 STICKER/A4)
// Hỗ trợ bản in Trắng Đen (Nền trong suốt) & Bản Màu (Nền Đỏ) chuẩn 100% ảnh gốc
// Hoàn toàn độc lập, không ảnh hưởng các tab Phân Ca / Tờ Rơi / 8NTTT / Phiếu Bốc Thăm
// ==========================================================================

(function () {
  'use strict';

  const ST_STORAGE_KEY = 'phanca_tet_sticker_config_v2';
  const ST_ARTWORK_URLS = {
    bw: 'assets/sticker-tet-bw.png?v=20261220_v2',
    color: 'assets/sticker-tet-diamond.png?v=20261220_v1'
  };
  const ST_A4_W_MM = 210;
  const ST_A4_H_MM = 297;
  const ST_A4_W_PX = 793.7;
  const ST_A4_H_PX = 1122.5;

  const ST_DEFAULTS_BY_LAYOUT = {
    1: { defaultSizeMm: 190, minMm: 120, maxMm: 200, gapMm: 0 },
    2: { defaultSizeMm: 136, minMm: 90, maxMm: 140, gapMm: 9 }
  };

  const DEFAULT_STATE = {
    colorMode: 'bw',    // 'bw' (Trắng Đen nền trong suốt — mặc định) | 'color' (Bản Màu nền đỏ)
    perPage: 1,         // 1 hoặc 2 sticker / trang A4 đứng
    sizeMm1: 190,       // Đường chéo (mm) cho chế độ 1 sticker/A4
    sizeMm2: 136,       // Đường chéo (mm) cho chế độ 2 sticker/A4
    pageCount: 1,       // Số trang A4 cần in / xuất PDF
    showCutGuides: true,
    viewMode: 'a4'      // 'a4' | 'single'
  };

  let stState = Object.assign({}, DEFAULT_STATE);
  const cachedArtworkDataUrls = { bw: null, color: null };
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

  function getActiveArtworkUrl() {
    return ST_ARTWORK_URLS[getActiveColorMode()];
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

  // Tải ảnh artwork thành DataURL (tối ưu cho jsPDF & in iframe, giữ nguyên alpha trong suốt 100%)
  function ensureArtworkDataUrl(mode) {
    const targetMode = mode === 'color' ? 'color' : 'bw';
    if (cachedArtworkDataUrls[targetMode]) {
      return Promise.resolve(cachedArtworkDataUrls[targetMode]);
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 2000;
          canvas.height = img.naturalHeight || 2000;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          cachedArtworkDataUrls[targetMode] = canvas.toDataURL('image/png');
          resolve(cachedArtworkDataUrls[targetMode]);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Không thể tải ảnh mẫu sticker Tết.'));
      img.src = ST_ARTWORK_URLS[targetMode];
    });
  }

  // --------------------------------------------------------------------------
  // 2. HTML BUILDERS (A4 PORTRAIT 1-UP & 2-UP)
  // --------------------------------------------------------------------------

  function buildStickerSlotHtml(sizeMm, imgSrc) {
    const mode = getActiveColorMode();
    const cutStroke = mode === 'bw' ? '#334155' : '#64748b';
    const cutSvg = stState.showCutGuides
      ? `<svg class="st-cut-diamond-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
           <polygon points="500,3 997,500 500,997 3,500" fill="none" stroke="${cutStroke}" stroke-width="3" stroke-dasharray="14,10" />
         </svg>`
      : '';

    const altText = mode === 'bw'
      ? 'Sticker Tết trắng đen nền trong suốt chữ thư pháp'
      : 'Sticker Tết hình thoi đỏ chữ thư pháp';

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
  // 3. UI SYNC & LIVE PREVIEW RENDERING
  // --------------------------------------------------------------------------

  function updateSummaryStats() {
    const mode = getActiveColorMode();
    const perPage = stState.perPage === 2 ? 2 : 1;
    const pageCount = clampInt(stState.pageCount, 1, 50, 1);
    const totalStickers = perPage * pageCount;
    const sizeMm = getActiveSizeMm();
    const sideMm = getSquareSideMm(sizeMm);

    const setEl = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    const modeTag = mode === 'bw' ? 'Trắng đen (nền trong suốt)' : 'Bản màu đỏ';

    setEl('stStatPerPage', `${perPage} cái`);
    setEl('stStatPages', `${pageCount} trang`);
    setEl('stStatTotal', `${totalStickers} cái`);
    setEl('stSizeValueBadge', `${sizeMm} × ${sizeMm} mm`);
    setEl('stPreviewDimBadge', `${modeTag} • ${perPage} sticker/A4 • ${sizeMm}×${sizeMm} mm (cạnh ${sideMm} mm)`);

    const layoutSpec = ST_DEFAULTS_BY_LAYOUT[perPage];
    const slider = document.getElementById('stRangeSizeMm');
    if (slider) {
      slider.min = String(layoutSpec.minMm);
      slider.max = String(layoutSpec.maxMm);
      slider.value = String(sizeMm);
    }
    setEl('stRangeMinLabel', `${layoutSpec.minMm} mm`);
    setEl('stRangeMaxLabel', `${layoutSpec.maxMm} mm (tối đa)`);

    // Color mode buttons
    const btnBw = document.getElementById('stBtnModeBw');
    const btnColor = document.getElementById('stBtnModeColor');
    if (btnBw) btnBw.classList.toggle('active', mode === 'bw');
    if (btnColor) btnColor.classList.toggle('active', mode === 'color');

    // Sync mini diamond preview style (outline vs red fill)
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

  function renderStickerTab() {
    updateSummaryStats();
    const stage = document.getElementById('stPreviewStage');
    if (!stage) return;

    const mode = getActiveColorMode();
    const imgSrc = cachedArtworkDataUrls[mode] || getActiveArtworkUrl();
    const sizeMm = getActiveSizeMm();
    const sideMm = getSquareSideMm(sizeMm);

    if (stState.viewMode === 'single') {
      const frameClass = mode === 'bw' ? 'st-single-frame is-transparent-grid' : 'st-single-frame';
      const caption = mode === 'bw'
        ? `Bản Trắng Đen • Nền trong suốt 100% (PNG Alpha) • Đường chéo ${sizeMm} mm (cạnh ~${sideMm} mm) • 2000×2000 px`
        : `Bản Màu Đỏ • Khớp 100% ảnh gốc • Đường chéo ${sizeMm} mm (cạnh ~${sideMm} mm) • 2000×2000 px`;

      stage.innerHTML = `
        <div class="st-single-stage">
          <div class="${frameClass}">
            <img class="st-diamond-img" src="${escapeHtml(imgSrc)}" alt="Sticker Tết hình thoi chữ thư pháp">
          </div>
          <div class="st-single-caption">${caption}</div>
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

  // --------------------------------------------------------------------------
  // 4. DIRECT A4 PORTRAIT PRINT (ISOLATED IFRAME)
  // --------------------------------------------------------------------------

  async function printStickerA4() {
    const mode = getActiveColorMode();
    let imgSrc = getActiveArtworkUrl();
    try {
      imgSrc = await ensureArtworkDataUrl(mode);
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

    const modeTitle = mode === 'bw' ? 'Trắng Đen Nền Trong Suốt' : 'Bản Màu Đỏ';
    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>In Sticker Tết A4 Đứng - ${modeTitle} (${perPage} cái/trang × ${pageCount} trang)</title>
  <link rel="stylesheet" href="sticker.css?v=20261220_v2">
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
  // 5. HIGH-DPI A4 PORTRAIT PDF EXPORT (DIRECT 2000x2000 EMBED VIA jsPDF)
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
      const dataUrl = await ensureArtworkDataUrl(mode);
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

      // Tính tọa độ căn giữa chính xác trên khổ A4 đứng (210 × 297 mm)
      const xMm = (ST_A4_W_MM - sizeMm) / 2;
      const positionsY = perPage === 1
        ? [(ST_A4_H_MM - sizeMm) / 2]
        : [
            (ST_A4_H_MM - (sizeMm * 2 + gapMm)) / 2,
            (ST_A4_H_MM - (sizeMm * 2 + gapMm)) / 2 + sizeMm + gapMm
          ];

      const imgAlias = mode === 'bw' ? 'tet_sticker_bw' : 'tet_sticker_color';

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
      const fileName = `Sticker_Tet_${modeFileTag}_A4_${perPage}cai_${pageCount}trang.pdf`;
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
    const fileName = mode === 'bw'
      ? 'Sticker_Tet_TrangDen_NenTrongSuot_2000x2000.png'
      : 'Sticker_Tet_MauDo_2000x2000.png';
    try {
      const dataUrl = await ensureArtworkDataUrl(mode);
      const link = document.createElement('a');
      link.download = fileName;
      link.href = dataUrl;
      link.click();
      if (typeof showToast === 'function') {
        showToast(
          mode === 'bw'
            ? '💾 Đã tải ảnh Sticker Trắng Đen nền trong suốt (PNG 2000×2000)!'
            : '💾 Đã tải ảnh Sticker Tết nền đỏ (PNG 2000×2000)!',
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
  // 6. EVENT BINDINGS & INIT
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

  function bindStickerEvents() {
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
  window.printStickerA4 = printStickerA4;
  window.exportStickerPdf = exportStickerPdf;
  window.StickerModule = {
    getState: () => Object.assign({}, stState),
    getActiveSizeMm,
    getActiveColorMode,
    getActiveArtworkUrl,
    buildA4PageHtml,
    setStickerLayout,
    setStickerColorMode,
    renderStickerTab
  };
})();
