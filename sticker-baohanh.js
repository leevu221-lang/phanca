/* ============================================================================
   PHIẾU BẢO HÀNH ĐMX (NHÓM HÀNH CHÍNH)
   - Hỗ trợ 2 khổ in chuẩn theo đúng mẫu thực tế Điện Máy Xanh:
     1) Khổ A5 ngang (210×148 mm): 1 phiếu/trang (nửa trái trống, bảng 7 mục bên phải)
     2) A4 đứng (210×297 mm): 2 phiếu ngang xếp trên-dưới kèm đường cắt nét đứt giữa trang
   - Mặc định hiển thị & in trống giống 100% ảnh mẫu (dòng chấm chuẩn + tổng đài 1900.23.24.65)
   - Hỗ trợ bấm trực tiếp vào dòng chấm, SĐT "Hỗ trợ và mua hàng:" và mục 7 để điền sẵn
     trước khi in (tự động lưu localStorage & đồng bộ cả 2 chế độ A5 / 2 phiếu A4)
   ============================================================================ */

(function () {
  'use strict';

  const BH_STORAGE_KEY = 'phanca_baohanh_dmx_v1';
  const BH_SVG_BLACK_BG = '<svg class="bh-cell1-bg-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="100" fill="#000000"/></svg>';

  let bhInitialized = false;
  let bhMobileZoom = false;

  function createDefaultState() {
    return {
      layoutMode: 'a5', // 'a5' | 'a4_2up'
      warrantyDuration: '',
      remoteDuration: '',
      deliveryTime: '',
      deliveryDate: '',
      supportPhone: '',
      row7Note: ''
    };
  }

  let bhState = createDefaultState();

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeMultilineHtml(val) {
    return escapeHtml(val).replace(/\r?\n/g, '<br>');
  }

  function loadBhState() {
    const def = createDefaultState();
    try {
      const raw = localStorage.getItem(BH_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          def.layoutMode = parsed.layoutMode === 'a4_2up' ? 'a4_2up' : 'a5';
          def.warrantyDuration = typeof parsed.warrantyDuration === 'string' ? parsed.warrantyDuration : '';
          def.remoteDuration = typeof parsed.remoteDuration === 'string' ? parsed.remoteDuration : '';
          def.deliveryTime = typeof parsed.deliveryTime === 'string' ? parsed.deliveryTime : '';
          def.deliveryDate = typeof parsed.deliveryDate === 'string' ? parsed.deliveryDate : '';
          def.supportPhone = typeof parsed.supportPhone === 'string' ? parsed.supportPhone : '';
          def.row7Note = typeof parsed.row7Note === 'string' ? parsed.row7Note : '';
        }
      }
    } catch (e) { }
    bhState = def;
    return bhState;
  }

  function saveBhState() {
    try {
      localStorage.setItem(BH_STORAGE_KEY, JSON.stringify(bhState));
    } catch (e) { }
  }

  function hasAnyEnteredField(st) {
    const s = st || bhState;
    return !!(
      String(s.warrantyDuration || '').trim() ||
      String(s.remoteDuration || '').trim() ||
      String(s.deliveryTime || '').trim() ||
      String(s.deliveryDate || '').trim() ||
      String(s.supportPhone || '').trim() ||
      String(s.row7Note || '').trim()
    );
  }

  // ==========================================================================
  // XÂY DỰNG HTML BẢNG 7 MỤC CHUẨN ẢNH MẪU (EDITOR & PRINT)
  // ==========================================================================

  function buildDotInputHtml(field, val, dotsText, widthClass, ariaLabel) {
    const v = String(val == null ? '' : val);
    const filled = v.trim() !== '';
    return (
      `<span class="bh-dot-slot ${widthClass}${filled ? ' is-filled' : ''}">` +
        `<span class="bh-dot-bg" aria-hidden="true">${dotsText}</span>` +
        `<input type="text" class="bh-inline-input bh-dot-input" data-bh-field="${escapeHtml(field)}" value="${escapeHtml(v)}" autocomplete="off" aria-label="${escapeHtml(ariaLabel)}">` +
      `</span>`
    );
  }

  function buildDotPrintHtml(val, dotsText, widthClass) {
    const v = String(val == null ? '' : val).trim();
    if (!v) {
      return `<span class="bh-p-dot-slot ${widthClass}">${dotsText}</span>`;
    }
    return `<span class="bh-p-dot-slot ${widthClass} has-val">${escapeHtml(v)}</span>`;
  }

  function buildWarrantySlipHtml(st, isPrint) {
    const s = st || bhState;
    const warrantyField = isPrint
      ? buildDotPrintHtml(s.warrantyDuration, '...........', 'is-w-warranty')
      : buildDotInputHtml('warrantyDuration', s.warrantyDuration, '...........', 'is-w-warranty', 'Thời gian bảo hành sản phẩm');

    const remoteField = isPrint
      ? buildDotPrintHtml(s.remoteDuration, '............', 'is-w-remote')
      : buildDotInputHtml('remoteDuration', s.remoteDuration, '............', 'is-w-remote', 'Thời gian bảo hành phụ kiện (nếu có)');

    const deliveryTimeField = isPrint
      ? buildDotPrintHtml(s.deliveryTime, '...........', 'is-w-deliv-time')
      : buildDotInputHtml('deliveryTime', s.deliveryTime, '...........', 'is-w-deliv-time', 'Giờ giao trước');

    const deliveryDateField = isPrint
      ? buildDotPrintHtml(s.deliveryDate, '....................', 'is-w-deliv-date')
      : buildDotInputHtml('deliveryDate', s.deliveryDate, '....................', 'is-w-deliv-date', 'Ngày giao');

    const supportVal = String(s.supportPhone || '');
    const supportField = isPrint
      ? (supportVal.trim() ? `<span class="bh-p-support-val">${escapeHtml(supportVal.trim())}</span>` : '')
      : `<input type="text" class="bh-inline-input bh-support-input${supportVal.trim() ? ' is-filled' : ''}" data-bh-field="supportPhone" value="${escapeHtml(supportVal)}" autocomplete="off" aria-label="Số điện thoại hỗ trợ và mua hàng">`;

    const noteVal = String(s.row7Note || '');
    const row7Field = isPrint
      ? (noteVal.trim() ? `<div class="bh-p-row7-note">${escapeMultilineHtml(noteVal.trim())}</div>` : '')
      : `<textarea class="bh-note-textarea${noteVal.trim() ? ' is-filled' : ''}" data-bh-field="row7Note" rows="2" aria-label="Ghi chú mục 7">${escapeHtml(noteVal)}</textarea>`;

    return `
      <div class="bh-slip-half">
        <div class="bh-table-zone">
          <table class="bh-table">
            <colgroup>
              <col class="bh-col-num">
              <col class="bh-col-body">
            </colgroup>
            <tbody>
              <tr class="bh-row-1">
                <td class="bh-td bh-td-num bh-td-num-1">${BH_SVG_BLACK_BG}<span class="bh-num-1-txt">1</span></td>
                <td class="bh-td bh-td-r1">
                  <div class="bh-r1-line1">Sản phẩm bảo hành:${warrantyField} tháng/năm</div>
                  <div class="bh-r1-line2">Phụ kiện (nếu có):${remoteField} tháng</div>
                </td>
              </tr>
              <tr class="bh-row-2">
                <td class="bh-td bh-td-num">2</td>
                <td class="bh-td bh-td-r2">
                  <div class="bh-r2-p">- Trong 30 ngày đầu hư gì đổi nấy cùng model, cùng kiểu dáng, màu sắc <strong>(HÃNG SẼ THẨM ĐỊNH VÀ ĐỔI MỚI SAU KHI CÓ BIÊN BẢN XÁC NHẬN LỖI)</strong></div>
                  <div class="bh-r2-p">- Qua 30 ngày nếu lỗi bảo hành theo chính sách hãng hoặc đổi mới chịu phí</div>
                  <div class="bh-r2-p">- sản phẩm : <strong>Không lỗi</strong> hoặc có <strong>Lỗi</strong> nếu đổi sang mẫu khác:</div>
                  <div class="bh-r2-p bh-r2-indent">+ THÁNG ĐẦU: <strong>TRỪ 20%</strong> .</div>
                  <div class="bh-r2-p">+ MỖI THÁNG TIẾP THEO THÊM <strong>10%</strong></div>
                </td>
              </tr>
              <tr class="bh-row-3">
                <td class="bh-td bh-td-num">3</td>
                <td class="bh-td bh-td-r3">
                  <div class="bh-r3-line">Giao trước ${deliveryTimeField} ngày ${deliveryDateField}</div>
                </td>
              </tr>
              <tr class="bh-row-4">
                <td class="bh-td bh-td-num bh-td-num-mid">4</td>
                <td class="bh-td bh-td-r4">Chưa bao gồm phí vật tư phát sinh (nếu có)</td>
              </tr>
              <tr class="bh-row-5">
                <td class="bh-td bh-td-num">5</td>
                <td class="bh-td bh-td-r5">Đã tư vấn đúng model, nhu cầu KH, đầy đủ<br>tính năng sản phẩm, thiết kế, khuyến mãi</td>
              </tr>
              <tr class="bh-row-6">
                <td class="bh-td bh-td-num">6</td>
                <td class="bh-td bh-td-r6">
                  <div class="bh-r6-hotline"><strong>- Tổng đài bảo hành: 1900.23.24.65</strong></div>
                  <div class="bh-r6-support"><span class="bh-r6-support-lbl">- Hỗ trợ và mua hàng:</span>${supportField}</div>
                </td>
              </tr>
              <tr class="bh-row-7">
                <td class="bh-td bh-td-num">7</td>
                <td class="bh-td bh-td-r7">${row7Field}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function buildPageHtml(st, isPrint) {
    const s = st || bhState;
    if (s.layoutMode === 'a4_2up') {
      const slip1 = buildWarrantySlipHtml(s, isPrint);
      const slip2 = buildWarrantySlipHtml(s, isPrint);
      return `
        <div class="bh-sheet bh-sheet-a4-2up">
          ${slip1}
          <div class="bh-cut-divider" aria-hidden="true">
            <span class="bh-cut-line"></span>
          </div>
          ${slip2}
        </div>
      `;
    }
    return `
      <div class="bh-sheet bh-sheet-a5">
        ${buildWarrantySlipHtml(s, isPrint)}
      </div>
    `;
  }

  // ==========================================================================
  // SCALING XEM TRƯỚC & CẬP NHẬT GIAO DIỆN
  // ==========================================================================

  function getBhStageInnerWidth(stageEl) {
    const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 794;
    const vwCap = Math.max(240, vw - 24);
    if (!stageEl) return vwCap;
    const cw = stageEl.clientWidth || 0;
    if (cw > 40) {
      let padX = 24;
      try {
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
          const cs = window.getComputedStyle(stageEl);
          padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        }
      } catch (e) { }
      return Math.max(240, Math.min(cw - padX - 4, vwCap - padX));
    }
    return vwCap;
  }

  function applyBaoHanhPreviewScale() {
    const stage = document.getElementById('stBhPreviewStage');
    const scaleWrap = document.getElementById('stBhScaleWrap');
    const pageEl = document.getElementById('stBhSheetPage');
    if (!stage || !scaleWrap || !pageEl) return;

    const isA4 = bhState.layoutMode === 'a4_2up';
    const pageW = pageEl.offsetWidth || 793.7;
    const pageH = pageEl.offsetHeight || (isA4 ? 1122.5 : 559.4);
    const availW = getBhStageInnerWidth(stage);
    const fitScale = Math.min(1, availW / pageW);
    const scale = (bhMobileZoom && fitScale < 0.85) ? Math.min(1, 0.85) : fitScale;

    const scaledW = Math.ceil(pageW * scale);
    const scaledH = Math.ceil(pageH * scale);
    const needsScroll = scaledW > availW + 2;

    pageEl.style.transformOrigin = 'top left';
    pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
    scaleWrap.style.width = `${scaledW}px`;
    scaleWrap.style.height = `${scaledH}px`;
    stage.style.justifyContent = needsScroll ? 'flex-start' : 'center';
  }

  function syncBhZoomBtnUi() {
    const btn = document.getElementById('stBhBtnZoom');
    if (!btn) return;
    btn.classList.toggle('is-zoomed', bhMobileZoom);
    btn.innerHTML = bhMobileZoom
      ? '<i class="fa-solid fa-magnifying-glass-minus"></i> <span>Thu gọn</span>'
      : '<i class="fa-solid fa-magnifying-glass-plus"></i> <span>Phóng to</span>';
  }

  function syncBhControlsUi() {
    const isA4 = bhState.layoutMode === 'a4_2up';
    document.querySelectorAll('[data-bh-mode]').forEach((btn) => {
      const active = btn.getAttribute('data-bh-mode') === bhState.layoutMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const printBtn = document.getElementById('stBhBtnPrint');
    if (printBtn) {
      if (isA4) {
        printBtn.innerHTML = '<i class="fa-solid fa-print"></i> In A4 đứng (2 phiếu)';
        printBtn.title = 'In 2 phiếu bảo hành ngang trên 1 trang A4 đứng';
      } else {
        printBtn.innerHTML = '<i class="fa-solid fa-print"></i> In A5 ngang';
        printBtn.title = 'In 1 phiếu bảo hành chuẩn khổ A5 ngang';
      }
    }

    const resetBtn = document.getElementById('stBhBtnReset');
    if (resetBtn) {
      resetBtn.classList.toggle('has-data', hasAnyEnteredField(bhState));
    }
  }

  function renderBaoHanhTab() {
    if (!bhInitialized) initBaoHanhModule();
    const pageEl = document.getElementById('stBhSheetPage');
    if (!pageEl) return;

    const isA4 = bhState.layoutMode === 'a4_2up';
    pageEl.classList.toggle('is-a4-2up', isA4);
    pageEl.classList.toggle('is-a5', !isA4);
    pageEl.innerHTML = buildPageHtml(bhState, false);

    syncBhControlsUi();
    syncBhZoomBtnUi();
    applyBaoHanhPreviewScale();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        applyBaoHanhPreviewScale();
      });
    }
  }

  function setBaoHanhMode(mode) {
    const next = mode === 'a4_2up' ? 'a4_2up' : 'a5';
    if (bhState.layoutMode === next) return;
    bhState.layoutMode = next;
    saveBhState();
    renderBaoHanhTab();
  }

  function resetBaoHanhFields() {
    const keepMode = bhState.layoutMode;
    bhState = createDefaultState();
    bhState.layoutMode = keepMode;
    saveBhState();
    renderBaoHanhTab();
    if (typeof showToast === 'function') {
      showToast('Đã xoá trắng về mẫu Phiếu Bảo Hành ĐMX chuẩn gốc', 'info');
    }
  }

  // ==========================================================================
  // IN TRỰC TIẾP KHỔ A5 NGANG HOẶC A4 ĐỨNG (2 PHIẾU NGANG + ĐƯỜNG CẮT GIỮA)
  // ==========================================================================

  function buildBhPrintStyles(layoutMode) {
    const isA4 = layoutMode === 'a4_2up';
    const pageRule = isA4
      ? '@page { size: A4 portrait; margin: 0; }'
      : '@page { size: A5 landscape; margin: 0; }';
    const docW = '210mm';
    const docH = isA4 ? '296.4mm' : '147.6mm';

    return `
      ${pageRule}
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: ${docW};
        height: ${docH};
        overflow: hidden;
        background: #ffffff;
        color: #000000;
        font-family: 'Times New Roman', Times, 'Liberation Serif', Georgia, serif;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bh-sheet {
        position: relative;
        width: ${docW};
        height: ${docH};
        background: #ffffff;
        overflow: hidden;
      }
      .bh-sheet-a4-2up {
        display: flex;
        flex-direction: column;
      }
      .bh-slip-half {
        position: relative;
        width: 210mm;
        height: ${isA4 ? '148.2mm' : '147.6mm'};
        flex: 0 0 auto;
        padding: 10.5mm 13.5mm 0 99mm;
        background: #ffffff;
        overflow: hidden;
      }
      .bh-cut-divider {
        position: absolute;
        left: 0;
        right: 0;
        top: 148.2mm;
        height: 0;
        pointer-events: none;
        z-index: 5;
      }
      .bh-cut-line {
        display: block;
        width: 100%;
        border-top: 0.6pt dashed #888888;
      }
      .bh-table-zone {
        width: 97.5mm;
      }
      .bh-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        color: #000000;
        font-family: 'Times New Roman', Times, 'Liberation Serif', Georgia, serif;
        font-size: 12pt;
        line-height: 1.18;
      }
      .bh-col-num { width: 9.5mm; }
      .bh-col-body { width: 88mm; }
      .bh-td {
        border: 0.7pt solid #000000;
        vertical-align: top;
        color: #000000;
        padding: 0.5mm 1.2mm 0.6mm 1.5mm;
      }
      .bh-td-num {
        text-align: center;
        padding: 0.5mm 0.5mm 0.4mm 0.5mm;
        font-size: 11.8pt;
        line-height: 1.18;
      }
      .bh-td-num-mid {
        vertical-align: middle;
      }
      .bh-td-num-1 {
        position: relative;
        background: #000000 !important;
        color: #ffffff !important;
        text-align: right;
        padding: 0.45mm 1.4mm 0 0;
        overflow: hidden;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bh-cell1-bg-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
      .bh-num-1-txt {
        position: relative;
        z-index: 1;
        color: #ffffff !important;
        font-size: 10pt;
        line-height: 1.15;
      }
      .bh-row-1 { height: 10.3mm; }
      .bh-td-r1 {
        padding: 0.45mm 1.2mm 0.45mm 1.5mm;
        line-height: 1.18;
      }
      .bh-r1-line1 {
        white-space: nowrap;
      }
      .bh-r1-line2 {
        padding-left: 0;
        white-space: nowrap;
      }
      .bh-row-2 { height: 52mm; }
      .bh-td-r2 {
        padding: 0.55mm 1.1mm 0.65mm 1.5mm;
        line-height: 1.19;
      }
      .bh-r2-p {
        margin: 0;
      }
      .bh-r2-indent {
        padding-left: 1.3mm;
      }
      .bh-row-3 { height: 7.5mm; }
      .bh-td-r3 {
        padding: 0.45mm 1.1mm 0.6mm 1.5mm;
      }
      .bh-r3-line {
        white-space: nowrap;
      }
      .bh-row-4 { height: 5.5mm; }
      .bh-td-r4 {
        padding: 0.35mm 1mm 0.4mm 1.5mm;
        vertical-align: middle;
        white-space: nowrap;
        letter-spacing: -0.008em;
      }
      .bh-row-5 { height: 10.9mm; }
      .bh-td-r5 {
        padding: 0.5mm 1.1mm 0.55mm 1.5mm;
        line-height: 1.18;
      }
      .bh-row-6 { height: 19.3mm; }
      .bh-td-r6 {
        padding: 3mm 1.2mm 2.5mm 0.3mm;
        line-height: 1.24;
      }
      .bh-r6-hotline {
        font-size: 12pt;
        margin-bottom: 3.1mm;
        white-space: nowrap;
      }
      .bh-r6-support {
        font-size: 11.8pt;
        display: flex;
        align-items: baseline;
        gap: 1.2mm;
      }
      .bh-r6-support-lbl {
        flex-shrink: 0;
        white-space: nowrap;
      }
      .bh-p-support-val {
        font-weight: 700;
        color: #000000;
      }
      .bh-row-7 { height: 12.1mm; }
      .bh-td-r7 {
        padding: 0.7mm 1.5mm;
      }
      .bh-p-row7-note {
        font-size: 11.2pt;
        line-height: 1.22;
        color: #000000;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .bh-p-dot-slot {
        display: inline-block;
        text-align: center;
        vertical-align: baseline;
      }
      .bh-p-dot-slot.is-w-warranty { min-width: 12.5mm; }
      .bh-p-dot-slot.is-w-remote { min-width: 13.5mm; }
      .bh-p-dot-slot.is-w-deliv-time { min-width: 14mm; }
      .bh-p-dot-slot.is-w-deliv-date { min-width: 24.5mm; }
      .bh-p-dot-slot.has-val {
        font-weight: 700;
        border-bottom: 0.8pt dotted #000000;
        padding: 0 0.8mm;
      }
    `;
  }

  function buildPrintDocumentHtml(stOverride) {
    const s = stOverride || bhState;
    const mode = s.layoutMode === 'a4_2up' ? 'a4_2up' : 'a5';
    const isA4 = mode === 'a4_2up';
    const contentHtml = buildPageHtml(s, true);
    const title = isA4
      ? 'PHIẾU BẢO HÀNH ĐMX (2 PHIẾU NGANG / A4 ĐỨNG)'
      : 'PHIẾU BẢO HÀNH ĐMX (KHỔ A5 NGANG)';

    return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <style>${buildBhPrintStyles(mode)}</style>
</head>
<body>${contentHtml}</body>
</html>`;
  }

  function printBaoHanh() {
    const mode = bhState.layoutMode;
    const isA4 = mode === 'a4_2up';

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = isA4 ? '297mm' : '148mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(buildPrintDocumentHtml(bhState));
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) { }
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }, 120);
  }

  // ==========================================================================
  // SỰ KIỆN NHẬP LIỆU TRỰC TIẾP & ĐỒNG BỘ 2 PHIẾU TRÊN A4
  // ==========================================================================

  function syncFieldAcrossPage(sourceEl, field, val) {
    const pageEl = document.getElementById('stBhSheetPage');
    if (!pageEl || !field) return;
    const filled = String(val == null ? '' : val).trim() !== '';
    pageEl.querySelectorAll(`[data-bh-field="${field}"]`).forEach((el) => {
      if (el !== sourceEl && el.value !== val) {
        el.value = val;
      }
      if (el.classList) el.classList.toggle('is-filled', filled);
      const slot = typeof el.closest === 'function' ? el.closest('.bh-dot-slot') : null;
      if (slot && slot.classList) slot.classList.toggle('is-filled', filled);
    });
  }

  function bindBaoHanhEvents() {
    document.querySelectorAll('[data-bh-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setBaoHanhMode(btn.getAttribute('data-bh-mode'));
      });
    });

    const btnReset = document.getElementById('stBhBtnReset');
    if (btnReset) {
      btnReset.addEventListener('click', resetBaoHanhFields);
    }

    const btnPrint = document.getElementById('stBhBtnPrint');
    if (btnPrint) {
      btnPrint.addEventListener('click', printBaoHanh);
    }

    const btnZoom = document.getElementById('stBhBtnZoom');
    if (btnZoom) {
      btnZoom.addEventListener('click', () => {
        bhMobileZoom = !bhMobileZoom;
        syncBhZoomBtnUi();
        applyBaoHanhPreviewScale();
        const stg = document.getElementById('stBhPreviewStage');
        if (stg) stg.scrollLeft = 0;
      });
    }

    const pageEl = document.getElementById('stBhSheetPage');
    if (pageEl) {
      pageEl.addEventListener('input', (e) => {
        const el = e && e.target ? e.target : null;
        if (!el || !el.dataset || !el.dataset.bhField) return;
        const field = el.dataset.bhField;
        const val = String(el.value || '');
        bhState[field] = val;
        syncFieldAcrossPage(el, field, val);
        saveBhState();
        syncBhControlsUi();
      });
    }
  }

  function initBaoHanhModule() {
    if (bhInitialized) return;
    bhInitialized = true;
    loadBhState();
    bindBaoHanhEvents();
  }

  if (document.readyState === 'loading' || typeof document.readyState === 'undefined') {
    document.addEventListener('DOMContentLoaded', initBaoHanhModule);
  } else {
    initBaoHanhModule();
  }

  window.BaoHanhDmxModule = {
    getState: () => Object.assign({}, bhState),
    setMode: setBaoHanhMode,
    resetFields: resetBaoHanhFields,
    renderBaoHanhTab,
    applyBaoHanhPreviewScale,
    buildPrintDocumentHtml,
    printBaoHanh
  };
})();
