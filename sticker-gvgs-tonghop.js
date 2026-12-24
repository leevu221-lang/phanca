/* ============================================================================
   TỔNG HỢP SẢN PHẨM GIỜ VÀNG GIÁ SỐC CUỐI TUẦN (READ-ONLY — LIVE GOOGLE SHEET)
   - Đồng bộ trực tiếp từ Google Sheet công khai (tất cả trình duyệt cùng 1 nội dung)
   - Không cho phép chỉnh sửa trên trình duyệt
   - Dòng ngày đọc từ ô E1 (nếu trống tự lấy 3 ngày T6, T7, CN của tuần hiện tại)
   - Hỗ trợ tải ảnh PNG nét cao (2240px) giống hệt mẫu để gửi Zalo / nhóm
   ============================================================================ */

(function () {
  'use strict';

  const GVGS_SHEET_ID = '16hKL7GnR6XdRJsb-lRfbSF5EOVzm_A82gVNDxhbF_8Q';
  const GVGS_CSV_BASE = `https://docs.google.com/spreadsheets/d/${GVGS_SHEET_ID}/gviz/tq?tqx=out:csv&headers=1`;
  const GVGS_JSONP_BASE = `https://docs.google.com/spreadsheets/d/${GVGS_SHEET_ID}/gviz/tq`;

  let gvgsState = {
    loading: false,
    loaded: false,
    error: '',
    dateSubtitle: '',
    rows: [],
    lastFetchedAt: null
  };
  let gvgsExportingPng = false;
  let gvgsInitialized = false;

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function computeCurrentWeekendDateSubtitle(refDate) {
    const now = refDate instanceof Date ? refDate : new Date();
    const dow = now.getDay(); // 0=CN, 1=T2, ..., 5=T6, 6=T7
    const daysToFri = dow === 0 ? -2 : (5 - dow);
    const fri = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToFri);
    const sat = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToFri + 1);
    const sun = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToFri + 2);

    const dFri = pad2(fri.getDate());
    const dSat = pad2(sat.getDate());
    const dSun = pad2(sun.getDate());
    const mFri = pad2(fri.getMonth() + 1);
    const mSat = pad2(sat.getMonth() + 1);
    const mSun = pad2(sun.getMonth() + 1);

    if (mFri === mSun) {
      return `NGÀY ${dFri},${dSat},${dSun}/${mSun}`;
    }
    if (mFri === mSat) {
      return `NGÀY ${dFri},${dSat}/${mFri} - ${dSun}/${mSun}`;
    }
    return `NGÀY ${dFri}/${mFri} - ${dSat},${dSun}/${mSun}`;
  }

  function resolveGvgsDateSubtitle(rawE1, refDate) {
    const cleaned = String(rawE1 == null ? '' : rawE1).replace(/\s+/g, ' ').trim();
    if (cleaned) {
      const upper = cleaned.toUpperCase();
      if (/^\d/.test(upper)) {
        return `NGÀY ${upper}`;
      }
      return upper;
    }
    return computeCurrentWeekendDateSubtitle(refDate);
  }

  function parsePriceInt(raw) {
    const digits = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!digits) return 0;
    const n = parseInt(digits, 10);
    return Number.isFinite(n) ? n : 0;
  }

  function formatVndDots(n) {
    if (!Number.isFinite(n) || n <= 0) return '';
    return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseCsvRows(csvText) {
    const text = String(csvText || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows;
  }

  function buildProductRowObj(stt, codeRaw, nameRaw, nyRaw, kmRaw, manualPctRaw) {
    const code = String(codeRaw == null ? '' : codeRaw).trim();
    const name = String(nameRaw == null ? '' : nameRaw).trim();
    if (!code && !name) return null;

    const nyNum = parsePriceInt(nyRaw);
    const kmNum = parsePriceInt(kmRaw);
    const priceNy = nyNum > 0 ? formatVndDots(nyNum) : String(nyRaw == null ? '' : nyRaw).trim();
    const priceKm = kmNum > 0 ? formatVndDots(kmNum) : String(kmRaw == null ? '' : kmRaw).trim();

    let discountText = '';
    if (nyNum > 0 && kmNum > 0 && kmNum <= nyNum) {
      const pct = Math.round(((nyNum - kmNum) / nyNum) * 100);
      discountText = `-${pct}%`;
    } else if (manualPctRaw) {
      discountText = String(manualPctRaw).trim();
    }

    return {
      stt,
      code,
      name,
      priceNy,
      priceKm,
      discountText
    };
  }

  function parseGvgsCsvPayload(csvText, refDate) {
    const allRows = parseCsvRows(csvText);
    if (!allRows.length) {
      return { dateSubtitle: computeCurrentWeekendDateSubtitle(refDate), rows: [] };
    }
    const headerRow = allRows[0] || [];
    const e1Val = headerRow.length > 4 ? headerRow[4] : '';
    const dateSubtitle = resolveGvgsDateSubtitle(e1Val, refDate);

    const products = [];
    for (let i = 1; i < allRows.length; i++) {
      const r = allRows[i] || [];
      const item = buildProductRowObj(
        products.length + 1,
        r[0],
        r[1],
        r[2],
        r[3],
        r[4]
      );
      if (item) products.push(item);
    }
    return { dateSubtitle, rows: products };
  }

  function parseGvgsGvizPayload(resp, refDate) {
    const tbl = resp && resp.table ? resp.table : null;
    if (!tbl) {
      return { dateSubtitle: computeCurrentWeekendDateSubtitle(refDate), rows: [] };
    }
    const cols = Array.isArray(tbl.cols) ? tbl.cols : [];
    const e1Val = cols.length > 4 && cols[4] ? cols[4].label : '';
    const dateSubtitle = resolveGvgsDateSubtitle(e1Val, refDate);

    const rawRows = Array.isArray(tbl.rows) ? tbl.rows : [];
    const products = [];
    const cellText = (cells, idx) => {
      const c = cells && cells[idx];
      if (!c) return '';
      if (c.f != null && String(c.f).trim() !== '') return String(c.f);
      if (c.v != null) return String(c.v);
      return '';
    };

    for (let i = 0; i < rawRows.length; i++) {
      const cells = rawRows[i] && Array.isArray(rawRows[i].c) ? rawRows[i].c : [];
      const item = buildProductRowObj(
        products.length + 1,
        cellText(cells, 0),
        cellText(cells, 1),
        cellText(cells, 2),
        cellText(cells, 3),
        cellText(cells, 4)
      );
      if (item) products.push(item);
    }
    return { dateSubtitle, rows: products };
  }

  function fetchGvgsViaJsonp() {
    return new Promise((resolve, reject) => {
      const cbName = '__gvgsSheetCb_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
      const script = document.createElement('script');
      let finished = false;
      const cleanup = () => {
        if (script.parentNode) script.parentNode.removeChild(script);
        try { delete window[cbName]; } catch (e) { window[cbName] = undefined; }
      };
      const timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error('Quá thời gian tải dữ liệu Google Sheet'));
      }, 12000);

      window[cbName] = (resp) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        cleanup();
        if (resp && resp.status === 'ok') {
          resolve(parseGvgsGvizPayload(resp));
        } else {
          reject(new Error('Google Sheet trả về dữ liệu không hợp lệ'));
        }
      };

      script.onerror = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('Không thể kết nối tới Google Sheet'));
      };
      script.src = `${GVGS_JSONP_BASE}?tqx=out:json;responseHandler:${cbName}&headers=1&_t=${Date.now()}`;
      document.head.appendChild(script);
    });
  }

  async function fetchGvgsLiveSheetData() {
    const csvUrl = `${GVGS_CSV_BASE}&_t=${Date.now()}`;
    if (typeof fetch === 'function') {
      try {
        const resp = await fetch(csvUrl, { cache: 'no-store' });
        if (resp && resp.ok) {
          const text = await resp.text();
          if (text && text.trim()) {
            return parseGvgsCsvPayload(text);
          }
        }
      } catch (fetchErr) {
        // Fallback sang JSONP nếu trình duyệt chặn CORS hoặc mở qua file://
      }
    }
    return fetchGvgsViaJsonp();
  }

  function buildGvgsBoardHtml(state) {
    const st = state || gvgsState;
    const dateLine = st.dateSubtitle || computeCurrentWeekendDateSubtitle();
    const rows = Array.isArray(st.rows) ? st.rows : [];

    const bodyHtml = rows.length
      ? rows.map(item => `
          <tr>
            <td class="gvgs-col-stt">${item.stt}</td>
            <td class="gvgs-col-code">${escapeHtml(item.code)}</td>
            <td class="gvgs-col-name">${escapeHtml(item.name)}</td>
            <td class="gvgs-col-ny">${escapeHtml(item.priceNy)}</td>
            <td class="gvgs-col-km">${escapeHtml(item.priceKm)}</td>
            <td class="gvgs-col-pct">${escapeHtml(item.discountText)}</td>
          </tr>`).join('')
      : `
          <tr>
            <td colspan="6" class="gvgs-empty-cell">Chưa có dữ liệu sản phẩm trên Google Sheet.</td>
          </tr>`;

    return `
      <div class="gvgs-board-card" id="stGvgsBoardCard">
        <div class="gvgs-board-header">
          <div class="gvgs-board-date">${escapeHtml(dateLine)}</div>
          <div class="gvgs-board-title">TỔNG HỢP SẢN PHẨM GIỜ VÀNG GIÁ SỐC CUỐI TUẦN</div>
        </div>
        <table class="gvgs-table" aria-label="Bảng tổng hợp sản phẩm Giờ Vàng Giá Sốc cuối tuần">
          <colgroup>
            <col class="gvgs-cg-stt">
            <col class="gvgs-cg-code">
            <col class="gvgs-cg-name">
            <col class="gvgs-cg-ny">
            <col class="gvgs-cg-km">
            <col class="gvgs-cg-pct">
          </colgroup>
          <thead>
            <tr>
              <th class="gvgs-th-stt">STT</th>
              <th class="gvgs-th-code">MÃ SẢN PHẨM</th>
              <th class="gvgs-th-name">TÊN SẢN PHẨM</th>
              <th class="gvgs-th-ny">GIÁ BÁN NY</th>
              <th class="gvgs-th-km">GIÁ KM<br>GVGS</th>
              <th class="gvgs-th-pct">% GIẢM</th>
            </tr>
          </thead>
          <tbody>
            ${bodyHtml}
          </tbody>
        </table>
      </div>`;
  }

  function renderGvgsBoardUi() {
    const mount = document.getElementById('stGvgsBoardMount');
    const metaEl = document.getElementById('stGvgsStatusText');
    const btnPng = document.getElementById('stGvgsBtnDownloadPng');
    const btnRefresh = document.getElementById('stGvgsBtnRefresh');
    if (!mount) return;

    if (btnRefresh) {
      btnRefresh.disabled = gvgsState.loading;
      btnRefresh.innerHTML = gvgsState.loading
        ? '<i class="fa-solid fa-spinner fa-spin"></i> Đang tải...'
        : '<i class="fa-solid fa-rotate"></i> Làm mới';
    }

    if (gvgsState.loading && !gvgsState.loaded) {
      mount.innerHTML = `
        <div class="gvgs-state-box">
          <i class="fa-solid fa-spinner fa-spin gvgs-state-icon"></i>
          <div class="gvgs-state-title">Đang đồng bộ dữ liệu trực tiếp từ Google Sheet...</div>
          <div class="gvgs-state-sub">Mọi trình duyệt đều hiển thị cùng một bảng tổng hợp mới nhất</div>
        </div>`;
      if (metaEl) metaEl.textContent = 'Đang tải dữ liệu từ Google Sheet...';
      if (btnPng) btnPng.disabled = true;
      return;
    }

    if (gvgsState.error && !gvgsState.rows.length) {
      mount.innerHTML = `
        <div class="gvgs-state-box is-error">
          <i class="fa-solid fa-triangle-exclamation gvgs-state-icon"></i>
          <div class="gvgs-state-title">Không thể tải dữ liệu Google Sheet</div>
          <div class="gvgs-state-sub">${escapeHtml(gvgsState.error)}</div>
          <button type="button" class="gs-direct-btn-sub" id="stGvgsBtnRetryInline">
            <i class="fa-solid fa-rotate"></i> Thử tải lại
          </button>
        </div>`;
      const retryBtn = document.getElementById('stGvgsBtnRetryInline');
      if (retryBtn) retryBtn.addEventListener('click', () => loadGvgsTongHopData(true));
      if (metaEl) metaEl.textContent = 'Lỗi đồng bộ Google Sheet';
      if (btnPng) btnPng.disabled = true;
      return;
    }

    mount.innerHTML = buildGvgsBoardHtml(gvgsState);
    if (btnPng) btnPng.disabled = gvgsExportingPng || !gvgsState.rows.length;

    if (metaEl) {
      const count = gvgsState.rows.length;
      const t = gvgsState.lastFetchedAt;
      const timeStr = t ? `${pad2(t.getHours())}:${pad2(t.getMinutes())}` : '';
      metaEl.textContent = `Chỉ xem • Đồng bộ trực tiếp Google Sheet (${count} sản phẩm${timeStr ? ` • ${timeStr}` : ''})`;
    }
  }

  async function loadGvgsTongHopData(showSuccessToast) {
    if (gvgsState.loading) return;
    gvgsState.loading = true;
    gvgsState.error = '';
    renderGvgsBoardUi();

    try {
      const parsed = await fetchGvgsLiveSheetData();
      gvgsState.dateSubtitle = parsed.dateSubtitle;
      gvgsState.rows = parsed.rows;
      gvgsState.loaded = true;
      gvgsState.lastFetchedAt = new Date();
      gvgsState.error = '';
      if (showSuccessToast && typeof showToast === 'function') {
        showToast(`Đã đồng bộ ${parsed.rows.length} sản phẩm từ Google Sheet`, 'success');
      }
    } catch (err) {
      gvgsState.error = (err && err.message) ? err.message : 'Vui lòng kiểm tra kết nối mạng và thử lại.';
      if (showSuccessToast && typeof showToast === 'function') {
        showToast('Không thể cập nhật dữ liệu Google Sheet: ' + gvgsState.error, 'error');
      }
    } finally {
      gvgsState.loading = false;
      renderGvgsBoardUi();
    }
  }

  function buildGvgsPngFileName(dateSubtitle) {
    const slug = String(dateSubtitle || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'D')
      .toUpperCase()
      .replace(/^NGAY\s*/, '')
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    return slug ? `TONG_HOP_GVGS_${slug}.png` : 'TONG_HOP_GVGS.png';
  }

  async function downloadGvgsTongHopPng() {
    if (gvgsExportingPng || !gvgsState.rows.length) return;
    const h2c = typeof window.html2canvas === 'function' ? window.html2canvas : null;
    if (!h2c) {
      if (typeof showToast === 'function') {
        showToast('Trình duyệt chưa tải được thư viện xuất ảnh PNG, vui lòng tải lại trang', 'error');
      }
      return;
    }

    const btnPng = document.getElementById('stGvgsBtnDownloadPng');
    const prevBtnHtml = btnPng ? btnPng.innerHTML : '';
    gvgsExportingPng = true;
    if (btnPng) {
      btnPng.disabled = true;
      btnPng.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tạo PNG...';
    }

    let offscreenHost = null;
    try {
      if (document.fonts && document.fonts.ready) {
        try { await document.fonts.ready; } catch (e) { }
      }
      offscreenHost = document.createElement('div');
      offscreenHost.className = 'gvgs-export-host';
      offscreenHost.innerHTML = buildGvgsBoardHtml(gvgsState);
      const card = offscreenHost.querySelector('.gvgs-board-card');
      if (card) {
        card.removeAttribute('id');
        card.classList.add('is-exporting');
      }
      document.body.appendChild(offscreenHost);

      const canvas = await h2c(card || offscreenHost, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        width: 1120,
        windowWidth: 1200
      });

      const fileName = buildGvgsPngFileName(gvgsState.dateSubtitle);
      await new Promise((resolve, reject) => {
        if (typeof canvas.toBlob === 'function') {
          canvas.toBlob((blob) => {
            if (!blob) {
              reject(new Error('Không tạo được dữ liệu ảnh PNG'));
              return;
            }
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            setTimeout(() => {
              if (link.parentNode) link.parentNode.removeChild(link);
              try { URL.revokeObjectURL(url); } catch (e) { }
            }, 1500);
            resolve();
          }, 'image/png', 1.0);
        } else {
          const dataUrl = canvas.toDataURL('image/png');
          const link = document.createElement('a');
          link.href = dataUrl;
          link.download = fileName;
          document.body.appendChild(link);
          link.click();
          setTimeout(() => {
            if (link.parentNode) link.parentNode.removeChild(link);
          }, 1500);
          resolve();
        }
      });

      if (typeof showToast === 'function') {
        showToast(`Đã tải ảnh ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không thể xuất ảnh PNG: ' + (err && err.message ? err.message : err), 'error');
      }
    } finally {
      if (offscreenHost && offscreenHost.parentNode) {
        offscreenHost.parentNode.removeChild(offscreenHost);
      }
      gvgsExportingPng = false;
      if (btnPng) {
        btnPng.disabled = !gvgsState.rows.length;
        btnPng.innerHTML = prevBtnHtml;
      }
    }
  }

  function openGvgsTongHopTab() {
    renderGvgsBoardUi();
    // Luôn gọi tải mới từ Google Sheet mỗi lần mở để đảm bảo mọi trình duyệt đều chung 1 dữ liệu mới nhất
    loadGvgsTongHopData(false);
  }

  function bindGvgsTongHopEvents() {
    const btnRefresh = document.getElementById('stGvgsBtnRefresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', () => loadGvgsTongHopData(true));
    }
    const btnPng = document.getElementById('stGvgsBtnDownloadPng');
    if (btnPng) {
      btnPng.addEventListener('click', downloadGvgsTongHopPng);
    }
  }

  function initGvgsTongHopModule() {
    if (gvgsInitialized) return;
    gvgsInitialized = true;
    bindGvgsTongHopEvents();
  }

  if (document.readyState === 'loading' || typeof document.readyState === 'undefined') {
    document.addEventListener('DOMContentLoaded', initGvgsTongHopModule);
  } else {
    initGvgsTongHopModule();
  }

  window.GvgsTongHopModule = {
    SHEET_ID: GVGS_SHEET_ID,
    computeCurrentWeekendDateSubtitle,
    resolveGvgsDateSubtitle,
    parseCsvRows,
    parseGvgsCsvPayload,
    parseGvgsGvizPayload,
    buildGvgsBoardHtml,
    buildGvgsPngFileName,
    getState: () => JSON.parse(JSON.stringify(gvgsState)),
    openTab: openGvgsTongHopTab,
    refresh: () => loadGvgsTongHopData(true),
    downloadPng: downloadGvgsTongHopPng
  };
})();
