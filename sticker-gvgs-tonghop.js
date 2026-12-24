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
  const GVGS_META_STORAGE_KEY = 'phanca_gvgs_tonghop_meta_v1';
  const GVGS_FIRESTORE_DOC = 'gvgs_tonghop_meta';

  let gvgsState = {
    loading: false,
    loaded: false,
    error: '',
    dateSubtitle: '',
    rawE1: '',
    rows: [],
    contentHash: '',
    changedAtMs: 0,
    syncStatus: 'idle', // 'idle' | 'updated' | 'unchanged'
    lastFetchedAt: null
  };
  let gvgsExportingPng = false;
  let gvgsInitialized = false;
  let gvgsPreviewCache = {
    dataUrl: '',
    blob: null,
    fileName: '',
    width: 0,
    height: 0
  };
  let gvgsCopyResetTimer = null;
  let gvgsResizeTimer = null;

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

  function formatGvgsTimestamp(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const dt = new Date(ms);
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())} ngày ${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  }

  function computeGvgsContentHash(parsed) {
    const rawE1 = String(parsed && parsed.rawE1 != null ? parsed.rawE1 : '').replace(/\s+/g, ' ').trim();
    const rows = parsed && Array.isArray(parsed.rows) ? parsed.rows : [];
    const canonical = rawE1 + '\n' + rows.map(r => (
      `${r.code}|${r.name}|${r.priceNy}|${r.priceKm}|${r.discountText}`
    )).join('\n');
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < canonical.length; i++) {
      const ch = canonical.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `${rows.length}_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}`;
  }

  function getGvgsFirestoreDocRef() {
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) {
          firebase.initializeApp(window.FIREBASE_CONFIG);
        } else {
          return null;
        }
      }
      const colName = window.FIRESTORE_COLLECTION || 'phanca_system';
      return firebase.firestore().collection(colName).doc(GVGS_FIRESTORE_DOC);
    } catch (e) {
      return null;
    }
  }

  function readLocalGvgsMeta() {
    try {
      const raw = localStorage.getItem(GVGS_META_STORAGE_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj && typeof obj.contentHash === 'string' && obj.contentHash) {
        return {
          contentHash: obj.contentHash,
          changedAtMs: Number(obj.changedAtMs) || 0
        };
      }
    } catch (e) { }
    return null;
  }

  function writeLocalGvgsMeta(meta) {
    try {
      localStorage.setItem(GVGS_META_STORAGE_KEY, JSON.stringify({
        sheetId: GVGS_SHEET_ID,
        contentHash: meta.contentHash,
        changedAtMs: meta.changedAtMs,
        rowCount: meta.rowCount || 0
      }));
    } catch (e) { }
  }

  async function readSharedGvgsMeta() {
    const localMeta = readLocalGvgsMeta();
    const docRef = getGvgsFirestoreDocRef();
    if (!docRef) return localMeta;
    try {
      const snap = await docRef.get();
      if (snap && snap.exists) {
        const data = snap.data() || {};
        if (typeof data.contentHash === 'string' && data.contentHash && data.sheetId === GVGS_SHEET_ID) {
          let changedAtMs = Number(data.changedAtMs) || 0;
          if (!changedAtMs && data.updatedAt && typeof data.updatedAt.toMillis === 'function') {
            changedAtMs = data.updatedAt.toMillis();
          }
          const cloudMeta = { contentHash: data.contentHash, changedAtMs };
          writeLocalGvgsMeta({
            contentHash: cloudMeta.contentHash,
            changedAtMs: cloudMeta.changedAtMs,
            rowCount: Number(data.rowCount) || 0
          });
          return cloudMeta;
        }
      }
    } catch (e) { }
    return localMeta;
  }

  async function writeSharedGvgsMeta(meta) {
    writeLocalGvgsMeta(meta);
    const docRef = getGvgsFirestoreDocRef();
    if (!docRef) return;
    try {
      await docRef.set({
        sheetId: GVGS_SHEET_ID,
        contentHash: meta.contentHash,
        changedAtMs: meta.changedAtMs,
        rowCount: meta.rowCount || 0,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
    } catch (e) { }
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

  function isGvgsHeaderRow(colA, colB, colC, colD) {
    const a = String(colA == null ? '' : colA).trim().toUpperCase();
    const b = String(colB == null ? '' : colB).trim().toUpperCase();
    const c = String(colC == null ? '' : colC).trim().toUpperCase();
    const d = String(colD == null ? '' : colD).trim().toUpperCase();
    if (b.includes('TÊN SẢN PHẨM') || b.includes('TEN SAN PHAM')) return true;
    if (a.includes('MÃ SẢN PHẨM') || a.includes('MA SAN PHAM')) return true;
    if (c.includes('GIÁ') && d.includes('GIÁ')) return true;
    return false;
  }

  function parseGvgsCsvPayload(csvText, refDate) {
    const allRows = parseCsvRows(csvText);
    if (!allRows.length) {
      return { dateSubtitle: computeCurrentWeekendDateSubtitle(refDate), rawE1: '', rows: [] };
    }
    const row0 = allRows[0] || [];
    const row0IsHeader = isGvgsHeaderRow(row0[0], row0[1], row0[2], row0[3]);
    let rawDateCell = '';
    let startIdx = 1;

    if (!row0IsHeader) {
      // Ô A1 chứa thời gian áp dụng (VD: "25-26-27/12"); bỏ qua dòng tiêu đề cột phía dưới
      rawDateCell = String(row0[0] || '').trim();
      if (!rawDateCell && row0.length > 4) {
        rawDateCell = String(row0[4] || '').trim();
      }
      startIdx = 1;
    } else {
      // Dự phòng nếu người dùng xoá dòng 1 để tiêu đề nằm ở dòng 1
      rawDateCell = row0.length > 4 ? String(row0[4] || '').trim() : '';
      startIdx = 1;
    }

    const dateSubtitle = resolveGvgsDateSubtitle(rawDateCell, refDate);
    const products = [];
    for (let i = startIdx; i < allRows.length; i++) {
      const r = allRows[i] || [];
      if (isGvgsHeaderRow(r[0], r[1], r[2], r[3])) continue;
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
    return { dateSubtitle, rawE1: rawDateCell, rows: products };
  }

  function parseGvgsGvizPayload(resp, refDate) {
    const tbl = resp && resp.table ? resp.table : null;
    if (!tbl) {
      return { dateSubtitle: computeCurrentWeekendDateSubtitle(refDate), rawE1: '', rows: [] };
    }
    const cols = Array.isArray(tbl.cols) ? tbl.cols : [];
    const col0Lbl = cols[0] && cols[0].label ? String(cols[0].label).trim() : '';
    const col1Lbl = cols[1] && cols[1].label ? String(cols[1].label).trim() : '';
    const col2Lbl = cols[2] && cols[2].label ? String(cols[2].label).trim() : '';
    const col3Lbl = cols[3] && cols[3].label ? String(cols[3].label).trim() : '';
    const col4Lbl = cols[4] && cols[4].label ? String(cols[4].label).trim() : '';

    const labelsAreHeader = isGvgsHeaderRow(col0Lbl, col1Lbl, col2Lbl, col3Lbl);
    const rawDateCell = !labelsAreHeader ? (col0Lbl || col4Lbl) : col4Lbl;
    const dateSubtitle = resolveGvgsDateSubtitle(rawDateCell, refDate);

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
      const c0 = cellText(cells, 0);
      const c1 = cellText(cells, 1);
      const c2 = cellText(cells, 2);
      const c3 = cellText(cells, 3);
      if (isGvgsHeaderRow(c0, c1, c2, c3)) continue;
      const item = buildProductRowObj(
        products.length + 1,
        c0,
        c1,
        c2,
        c3,
        cellText(cells, 4)
      );
      if (item) products.push(item);
    }
    return { dateSubtitle, rawE1: rawDateCell, rows: products };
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
            <td class="gvgs-col-name">
              <div class="gvgs-m-code-row">
                <span class="gvgs-m-code">${escapeHtml(item.code)}</span>
                ${item.discountText ? `<span class="gvgs-m-pct">${escapeHtml(item.discountText)}</span>` : ''}
              </div>
              <div class="gvgs-name-txt">${escapeHtml(item.name)}</div>
            </td>
            <td class="gvgs-col-ny">${escapeHtml(item.priceNy)}</td>
            <td class="gvgs-col-km">
              <div class="gvgs-km-txt">${escapeHtml(item.priceKm)}</div>
              ${item.priceNy ? `<div class="gvgs-m-ny">${escapeHtml(item.priceNy)}</div>` : ''}
            </td>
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
              <th class="gvgs-th-name">
                <span class="gvgs-d-only">TÊN SẢN PHẨM</span>
                <span class="gvgs-m-only">SẢN PHẨM</span>
              </th>
              <th class="gvgs-th-ny">GIÁ BÁN NY</th>
              <th class="gvgs-th-km">
                <span class="gvgs-d-only">GIÁ KM GVGS</span>
                <span class="gvgs-m-only">GIÁ KM / NY</span>
              </th>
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
    const pillEl = document.getElementById('stGvgsStatusPill');
    const iconEl = document.getElementById('stGvgsStatusIcon');
    const metaEl = document.getElementById('stGvgsStatusText');
    const btnPng = document.getElementById('stGvgsBtnDownloadPng');
    const btnRefresh = document.getElementById('stGvgsBtnRefresh');
    if (!mount) return;

    const setPillState = (mode, iconClass, text) => {
      if (pillEl && pillEl.classList) {
        pillEl.classList.toggle('is-fresh', mode === 'fresh');
        pillEl.classList.toggle('is-stale', mode === 'stale');
        pillEl.classList.toggle('is-error', mode === 'error');
      }
      if (iconEl) iconEl.className = iconClass;
      if (metaEl) metaEl.textContent = text;
    };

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
      setPillState('loading', 'fa-solid fa-spinner fa-spin', 'Đang đồng bộ dữ liệu từ Google Sheet...');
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
      setPillState('error', 'fa-solid fa-triangle-exclamation', 'Lỗi đồng bộ Google Sheet');
      if (btnPng) btnPng.disabled = true;
      return;
    }

    mount.innerHTML = buildGvgsBoardHtml(gvgsState);
    scheduleGvgsEqualRowHeights();
    if (btnPng) btnPng.disabled = gvgsExportingPng || !gvgsState.rows.length;

    const count = gvgsState.rows.length;
    const changedStr = formatGvgsTimestamp(gvgsState.changedAtMs);
    if (gvgsState.syncStatus === 'unchanged') {
      const text = changedStr
        ? `Cập nhật lần cuối ${changedStr} (${count} sản phẩm)`
        : `Cập nhật lần cuối (${count} sản phẩm)`;
      setPillState('stale', 'fa-solid fa-clock-rotate-left', text);
    } else if (gvgsState.syncStatus === 'updated') {
      const suffix = changedStr ? ` lúc ${changedStr}` : '';
      setPillState('fresh', 'fa-solid fa-circle-check', `Đã cập nhật dữ liệu mới${suffix} (${count} sản phẩm)`);
    } else {
      const suffix = changedStr ? ` • Cập nhật ${changedStr}` : '';
      setPillState('loading', 'fa-solid fa-lock', `Chỉ xem • Đồng bộ Google Sheet${suffix} (${count} sản phẩm)`);
    }
  }

  async function loadGvgsTongHopData(showSuccessToast) {
    if (gvgsState.loading) return;
    gvgsState.loading = true;
    gvgsState.error = '';
    renderGvgsBoardUi();

    try {
      const [parsed, prevMeta] = await Promise.all([
        fetchGvgsLiveSheetData(),
        readSharedGvgsMeta()
      ]);
      const newHash = computeGvgsContentHash(parsed);
      const prevHash = (prevMeta && prevMeta.contentHash) ? prevMeta.contentHash : gvgsState.contentHash;
      const prevChangedAtMs = (prevMeta && prevMeta.changedAtMs) ? prevMeta.changedAtMs : gvgsState.changedAtMs;
      const hasChanged = !prevHash || newHash !== prevHash;
      const nowMs = Date.now();
      const effectiveChangedAtMs = hasChanged ? nowMs : (prevChangedAtMs || nowMs);

      gvgsState.dateSubtitle = parsed.dateSubtitle;
      gvgsState.rawE1 = parsed.rawE1 || '';
      gvgsState.rows = parsed.rows;
      gvgsState.contentHash = newHash;
      gvgsState.changedAtMs = effectiveChangedAtMs;
      gvgsState.syncStatus = hasChanged ? 'updated' : 'unchanged';
      gvgsState.loaded = true;
      gvgsState.lastFetchedAt = new Date(nowMs);
      gvgsState.error = '';

      if (hasChanged) {
        writeSharedGvgsMeta({
          contentHash: newHash,
          changedAtMs: effectiveChangedAtMs,
          rowCount: parsed.rows.length
        });
      }

      if (showSuccessToast && typeof showToast === 'function') {
        const timeStr = formatGvgsTimestamp(effectiveChangedAtMs);
        if (hasChanged) {
          showToast(`Dữ liệu Google Sheet đã thay đổi — cập nhật lúc ${timeStr} (${parsed.rows.length} sản phẩm)`, 'success');
        } else {
          showToast(`Dữ liệu cũ — Google Sheet chưa thay đổi (cập nhật lần cuối ${timeStr})`, 'info');
        }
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

  function wrapCanvasTextLines(ctx, text, maxWidth) {
    const str = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!str) return [''];
    const words = str.split(' ');
    const lines = [];
    let current = '';

    const pushLongWord = (word) => {
      let chunk = '';
      for (const ch of Array.from(word)) {
        if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      return chunk;
    };

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (!current) {
        if (ctx.measureText(w).width > maxWidth) {
          current = pushLongWord(w);
        } else {
          current = w;
        }
      } else {
        const test = current + ' ' + w;
        if (ctx.measureText(test).width <= maxWidth) {
          current = test;
        } else {
          lines.push(current);
          if (ctx.measureText(w).width > maxWidth) {
            current = pushLongWord(w);
          } else {
            current = w;
          }
        }
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  function syncGvgsEqualRowHeights() {
    const mount = document.getElementById('stGvgsBoardMount');
    if (!mount || typeof mount.querySelector !== 'function') return;
    const table = mount.querySelector('.gvgs-table');
    if (!table || typeof table.querySelectorAll !== 'function') return;

    const rows = Array.from(table.querySelectorAll('tbody tr')).filter(
      tr => !(typeof tr.querySelector === 'function' && tr.querySelector('.gvgs-empty-cell'))
    );
    if (!rows.length) return;

    const isMobile = typeof window !== 'undefined' && window.innerWidth && window.innerWidth <= 768;
    const minH = isMobile ? 62 : 46;

    if (table.style && typeof table.style.removeProperty === 'function') {
      table.style.removeProperty('--gvgs-row-h');
    }
    if (table.classList) table.classList.add('is-measuring');

    let maxH = minH;
    let measuredVisible = false;
    for (let i = 0; i < rows.length; i++) {
      const tr = rows[i];
      if (typeof tr.getBoundingClientRect === 'function') {
        const rect = tr.getBoundingClientRect();
        if (rect && rect.height > 0) {
          measuredVisible = true;
          const h = Math.ceil(rect.height);
          if (h > maxH) maxH = h;
        }
      }
    }

    if (table.classList) table.classList.remove('is-measuring');
    if (measuredVisible && table.style && typeof table.style.setProperty === 'function') {
      table.style.setProperty('--gvgs-row-h', `${maxH}px`);
    }
  }

  function scheduleGvgsEqualRowHeights() {
    syncGvgsEqualRowHeights();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => syncGvgsEqualRowHeights());
    }
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(() => syncGvgsEqualRowHeights()).catch(() => { });
    }
  }

  function renderGvgsBoardToCanvas(state) {
    const st = state || gvgsState;
    const rows = Array.isArray(st.rows) ? st.rows : [];
    const dateLine = String(st.dateSubtitle || computeCurrentWeekendDateSubtitle()).toUpperCase();
    const titleText = 'TỔNG HỢP SẢN PHẨM GIỜ VÀNG GIÁ SỐC CUỐI TUẦN';

    const W = 1120;
    const SCALE = 2;
    const HEADER_H = 104;
    const THEAD_H = 40;
    const PAD_X = 12;
    const PAD_Y = 7;
    const NAME_LINE_H = 19;
    const MIN_ROW_H = 46;

    const FONT_HEAD = '"Montserrat", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';
    const FONT_BODY = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif';

    const cols = [
      { key: 'stt',  label: 'STT',          w: 58,  align: 'center', thColor: '#111827' },
      { key: 'code', label: 'MÃ SẢN PHẨM',  w: 184, align: 'left',   thColor: '#111827' },
      { key: 'name', label: 'TÊN SẢN PHẨM', w: 478, align: 'left',   thColor: '#111827' },
      { key: 'ny',   label: 'GIÁ BÁN NY',   w: 144, align: 'right',  thColor: '#111827' },
      { key: 'km',   label: 'GIÁ KM GVGS',  w: 154, align: 'right',  thColor: '#b91c1c' },
      { key: 'pct',  label: '% GIẢM',       w: 102, align: 'center', thColor: '#15803d' }
    ];
    let curX = 0;
    cols.forEach(c => {
      c.x = curX;
      curX += c.w;
    });

    // Bước 1: Đo tên sản phẩm và cố định cùng 1 chiều cao bằng nhau cho TẤT CẢ các dòng
    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    mctx.font = `800 14.5px ${FONT_BODY}`;
    const nameMaxW = cols[2].w - PAD_X * 2;
    const measuredRows = rows.map(item => {
      const nameLines = wrapCanvasTextLines(mctx, item.name, nameMaxW);
      const neededH = Math.max(MIN_ROW_H, nameLines.length * NAME_LINE_H + PAD_Y * 2);
      return { item, nameLines, neededH, h: MIN_ROW_H };
    });
    const uniformRowH = measuredRows.reduce((maxH, r) => Math.max(maxH, r.neededH), MIN_ROW_H);
    measuredRows.forEach(r => {
      r.h = uniformRowH;
    });

    const bodyTotalH = measuredRows.reduce((acc, r) => acc + r.h, 0);
    const totalH = HEADER_H + THEAD_H + bodyTotalH + 1;

    // Bước 2: Vẽ bảng nét cao (2x Retina = 2240px) trực tiếp bằng Canvas 2D
    const canvas = document.createElement('canvas');
    canvas.width = W * SCALE;
    canvas.height = totalH * SCALE;
    const ctx = canvas.getContext('2d');
    ctx.scale(SCALE, SCALE);

    // Nền trắng sạch
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, totalH);

    // 1. Banner xanh dương chuyển sắc
    const hdrGrad = ctx.createLinearGradient(0, 0, W, HEADER_H);
    hdrGrad.addColorStop(0, '#1a43c7');
    hdrGrad.addColorStop(0.52, '#2563eb');
    hdrGrad.addColorStop(1, '#1d57d6');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, HEADER_H);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `800 15px ${FONT_HEAD}`;
    ctx.fillText(dateLine, 30, 22);

    let titleSize = 30;
    ctx.font = `900 ${titleSize}px ${FONT_HEAD}`;
    while (titleSize > 20 && ctx.measureText(titleText).width > W - 60) {
      titleSize -= 1;
      ctx.font = `900 ${titleSize}px ${FONT_HEAD}`;
    }
    ctx.fillText(titleText, 30, 47);

    // 2. Dòng tiêu đề cột màu vàng kem gọn & chữ lớn 16px
    const theadY = HEADER_H;
    const thGrad = ctx.createLinearGradient(0, theadY, 0, theadY + THEAD_H);
    thGrad.addColorStop(0, '#fce2a6');
    thGrad.addColorStop(1, '#f7d48f');
    ctx.fillStyle = thGrad;
    ctx.fillRect(0, theadY, W, THEAD_H);

    ctx.font = `900 16px ${FONT_BODY}`;
    ctx.textBaseline = 'middle';
    const thCenterY = theadY + THEAD_H / 2 + 0.5;
    cols.forEach(c => {
      ctx.fillStyle = c.thColor;
      ctx.textAlign = c.align;
      const tx = c.align === 'center'
        ? c.x + c.w / 2
        : (c.align === 'right' ? c.x + c.w - PAD_X : c.x + PAD_X);
      ctx.fillText(c.label, tx, thCenterY);
    });

    // Kẻ viền cho dòng tiêu đề cột
    ctx.strokeStyle = '#d7b97d';
    ctx.lineWidth = 1;
    for (let i = 1; i < cols.length; i++) {
      const vx = cols[i].x + 0.5;
      ctx.beginPath();
      ctx.moveTo(vx, theadY);
      ctx.lineTo(vx, theadY + THEAD_H);
      ctx.stroke();
    }
    ctx.strokeStyle = '#c7a665';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, theadY + THEAD_H - 0.75);
    ctx.lineTo(W, theadY + THEAD_H - 0.75);
    ctx.stroke();

    // 3. Các dòng sản phẩm
    let y = theadY + THEAD_H;
    measuredRows.forEach(({ item, nameLines, h }, idx) => {
      // Nền xen kẽ trắng / xám nhạt
      ctx.fillStyle = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(0, y, W, h);

      const cy = y + h / 2 + 0.5;
      ctx.textBaseline = 'middle';

      // STT
      ctx.font = `700 14px ${FONT_BODY}`;
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.fillText(String(item.stt), cols[0].x + cols[0].w / 2, cy);

      // MÃ SẢN PHẨM
      ctx.font = `800 14px ${FONT_BODY}`;
      ctx.fillStyle = '#2447c8';
      ctx.textAlign = 'left';
      ctx.fillText(String(item.code || ''), cols[1].x + PAD_X, cy);

      // TÊN SẢN PHẨM (tự xuống dòng, căn giữa theo chiều dọc)
      ctx.font = `800 14.5px ${FONT_BODY}`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'left';
      const blockH = nameLines.length * NAME_LINE_H;
      const startY = y + (h - blockH) / 2 + NAME_LINE_H / 2 + 0.5;
      for (let li = 0; li < nameLines.length; li++) {
        ctx.fillText(nameLines[li], cols[2].x + PAD_X, startY + li * NAME_LINE_H);
      }

      // GIÁ BÁN NY
      ctx.font = `500 14.5px ${FONT_BODY}`;
      ctx.fillStyle = '#334155';
      ctx.textAlign = 'right';
      ctx.fillText(String(item.priceNy || ''), cols[3].x + cols[3].w - PAD_X, cy);

      // GIÁ KM GVGS
      ctx.font = `800 15px ${FONT_BODY}`;
      ctx.fillStyle = '#dc2626';
      ctx.textAlign = 'right';
      ctx.fillText(String(item.priceKm || ''), cols[4].x + cols[4].w - PAD_X, cy);

      // % GIẢM
      ctx.font = `800 14.5px ${FONT_BODY}`;
      ctx.fillStyle = '#15803d';
      ctx.textAlign = 'center';
      ctx.fillText(String(item.discountText || ''), cols[5].x + cols[5].w / 2, cy);

      // Đường kẻ ngang dưới mỗi dòng
      ctx.strokeStyle = '#dde3ec';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y + h - 0.5);
      ctx.lineTo(W, y + h - 0.5);
      ctx.stroke();

      y += h;
    });

    // Đường kẻ dọc xuyên suốt thân bảng
    ctx.strokeStyle = '#dde3ec';
    ctx.lineWidth = 1;
    const bodyTop = theadY + THEAD_H;
    const bodyBottom = y;
    for (let i = 1; i < cols.length; i++) {
      const vx = cols[i].x + 0.5;
      ctx.beginPath();
      ctx.moveTo(vx, bodyTop);
      ctx.lineTo(vx, bodyBottom);
      ctx.stroke();
    }

    // Viền ngoài gọn đẹp quanh toàn bảng
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, theadY + 0.5, W - 1, bodyBottom - theadY - 1);

    return canvas;
  }

  function dataUrlToPngBlob(dataUrl) {
    const str = String(dataUrl || '');
    const parts = str.split(',');
    if (parts.length < 2) return null;
    const base64 = parts[1];
    if (typeof atob !== 'function' || typeof Blob === 'undefined') return null;
    try {
      const bin = atob(base64);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return new Blob([bytes], { type: 'image/png' });
    } catch (e) {
      return null;
    }
  }

  async function buildGvgsPreviewArtifact() {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) { }
    }
    const canvas = renderGvgsBoardToCanvas(gvgsState);
    const fileName = buildGvgsPngFileName(gvgsState.dateSubtitle);
    const dataUrl = typeof canvas.toDataURL === 'function' ? canvas.toDataURL('image/png') : '';
    let blob = null;
    if (typeof canvas.toBlob === 'function') {
      blob = await new Promise((resolve) => {
        try {
          canvas.toBlob((b) => resolve(b || null), 'image/png', 1.0);
        } catch (e) {
          resolve(null);
        }
      });
    }
    if (!blob && dataUrl) {
      blob = dataUrlToPngBlob(dataUrl);
    }
    gvgsPreviewCache = {
      dataUrl,
      blob,
      fileName,
      width: canvas.width || 0,
      height: canvas.height || 0
    };
    return gvgsPreviewCache;
  }

  function resetGvgsCopyButtonVisual() {
    if (gvgsCopyResetTimer) {
      clearTimeout(gvgsCopyResetTimer);
      gvgsCopyResetTimer = null;
    }
    const btnCopy = document.getElementById('stGvgsModalBtnCopy');
    if (btnCopy) {
      btnCopy.classList.remove('is-copied');
      btnCopy.innerHTML = '<i class="fa-regular fa-copy"></i> Copy ảnh (Dán Zalo)';
    }
  }

  function closeGvgsImagePreviewModal() {
    const modal = document.getElementById('modalGvgsImagePreview');
    if (modal) modal.classList.add('hidden');
    if (document.body && document.body.classList) {
      document.body.classList.remove('gvgs-modal-open');
    }
    resetGvgsCopyButtonVisual();
  }

  async function openGvgsImagePreviewModal() {
    if (gvgsExportingPng || !gvgsState.rows.length) return;

    const btnPng = document.getElementById('stGvgsBtnDownloadPng');
    const prevBtnHtml = btnPng ? btnPng.innerHTML : '';
    gvgsExportingPng = true;
    if (btnPng) {
      btnPng.disabled = true;
      btnPng.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tạo ảnh...';
    }

    try {
      const artifact = await buildGvgsPreviewArtifact();
      const modal = document.getElementById('modalGvgsImagePreview');
      const imgEl = document.getElementById('stGvgsPreviewImg');
      const metaEl = document.getElementById('stGvgsModalMeta');
      const bodyEl = document.getElementById('stGvgsModalBody');

      if (!modal || !imgEl) {
        // Fallback nếu không tìm thấy modal DOM -> tải thẳng file PNG
        await triggerGvgsPreviewDownload();
        return;
      }

      resetGvgsCopyButtonVisual();
      imgEl.src = artifact.dataUrl || '';
      imgEl.alt = artifact.fileName || 'Bảng tổng hợp GVGS';
      if (metaEl) {
        const sizeTxt = (artifact.width && artifact.height) ? `${artifact.width}×${artifact.height}px` : 'PNG nét cao';
        metaEl.textContent = `${artifact.fileName} • ${sizeTxt}`;
      }
      modal.classList.remove('hidden');
      if (document.body && document.body.classList) {
        document.body.classList.add('gvgs-modal-open');
      }
      if (bodyEl) {
        bodyEl.scrollTop = 0;
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không thể tạo ảnh PNG: ' + (err && err.message ? err.message : err), 'error');
      }
    } finally {
      gvgsExportingPng = false;
      if (btnPng) {
        btnPng.disabled = !gvgsState.rows.length;
        btnPng.innerHTML = prevBtnHtml;
      }
    }
  }

  async function copyGvgsPreviewImageToClipboard() {
    const btnCopy = document.getElementById('stGvgsModalBtnCopy');
    const blob = gvgsPreviewCache.blob || (gvgsPreviewCache.dataUrl ? dataUrlToPngBlob(gvgsPreviewCache.dataUrl) : null);

    if (!blob) {
      if (typeof showToast === 'function') {
        showToast('Chưa có ảnh để sao chép. Vui lòng mở lại ảnh PNG.', 'error');
      }
      return false;
    }

    const canClipboardWrite = !!(
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    );

    if (!canClipboardWrite) {
      if (typeof showToast === 'function') {
        showToast('Trình duyệt không hỗ trợ Copy tự động — bạn hãy nhấn giữ hoặc click chuột phải vào ảnh rồi chọn "Sao chép ảnh" để dán qua Zalo nhé!', 'info');
      }
      return false;
    }

    try {
      // Gọi đồng bộ ngay trong tick click để tương thích tốt nhất với Safari & Chrome
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);

      if (btnCopy) {
        if (gvgsCopyResetTimer) clearTimeout(gvgsCopyResetTimer);
        btnCopy.classList.add('is-copied');
        btnCopy.innerHTML = '<i class="fa-solid fa-check"></i> Đã copy! Dán vào Zalo ngay';
        gvgsCopyResetTimer = setTimeout(() => {
          resetGvgsCopyButtonVisual();
        }, 2500);
      }
      if (typeof showToast === 'function') {
        showToast('Đã copy ảnh! Dán trực tiếp (Ctrl+V / Dán) vào Zalo ngay.', 'success');
      }
      return true;
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không thể copy tự động trên trình duyệt này — hãy nhấn giữ hoặc chuột phải vào ảnh và chọn "Sao chép ảnh" để dán qua Zalo.', 'info');
      }
      return false;
    }
  }

  async function triggerGvgsPreviewDownload() {
    try {
      if (!gvgsPreviewCache.blob && !gvgsPreviewCache.dataUrl) {
        if (!gvgsState.rows.length) return;
        await buildGvgsPreviewArtifact();
      }
      const fileName = gvgsPreviewCache.fileName || buildGvgsPngFileName(gvgsState.dateSubtitle);
      if (gvgsPreviewCache.blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(gvgsPreviewCache.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          if (link.parentNode) link.parentNode.removeChild(link);
          try { URL.revokeObjectURL(url); } catch (e) { }
        }, 1500);
      } else if (gvgsPreviewCache.dataUrl) {
        const link = document.createElement('a');
        link.href = gvgsPreviewCache.dataUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          if (link.parentNode) link.parentNode.removeChild(link);
        }, 1500);
      }
      if (typeof showToast === 'function') {
        showToast(`Đã tải ảnh ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không thể tải ảnh PNG: ' + (err && err.message ? err.message : err), 'error');
      }
    }
  }

  function openGvgsTongHopTab() {
    closeGvgsImagePreviewModal();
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
      btnPng.addEventListener('click', openGvgsImagePreviewModal);
    }

    const modal = document.getElementById('modalGvgsImagePreview');
    const btnClose = document.getElementById('stGvgsModalClose');
    const btnDone = document.getElementById('stGvgsModalBtnDone');
    const btnCopy = document.getElementById('stGvgsModalBtnCopy');
    const btnDownload = document.getElementById('stGvgsModalBtnDownload');

    if (btnClose) btnClose.addEventListener('click', closeGvgsImagePreviewModal);
    if (btnDone) btnDone.addEventListener('click', closeGvgsImagePreviewModal);
    if (btnCopy) btnCopy.addEventListener('click', copyGvgsPreviewImageToClipboard);
    if (btnDownload) btnDownload.addEventListener('click', triggerGvgsPreviewDownload);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeGvgsImagePreviewModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const m = document.getElementById('modalGvgsImagePreview');
        if (m && !m.classList.contains('hidden')) {
          closeGvgsImagePreviewModal();
        }
      }
    });
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', () => {
        if (gvgsResizeTimer) clearTimeout(gvgsResizeTimer);
        gvgsResizeTimer = setTimeout(() => {
          syncGvgsEqualRowHeights();
        }, 120);
      });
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
    computeGvgsContentHash,
    formatGvgsTimestamp,
    parseCsvRows,
    parseGvgsCsvPayload,
    parseGvgsGvizPayload,
    buildGvgsBoardHtml,
    buildGvgsPngFileName,
    renderGvgsBoardToCanvas,
    getState: () => JSON.parse(JSON.stringify(gvgsState)),
    openTab: openGvgsTongHopTab,
    refresh: () => loadGvgsTongHopData(true),
    openImagePreview: openGvgsImagePreviewModal,
    closeImagePreview: closeGvgsImagePreviewModal,
    copyPng: copyGvgsPreviewImageToClipboard,
    downloadPng: triggerGvgsPreviewDownload
  };
})();
