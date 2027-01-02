/* ==========================================================================
   MODULE PHỤ TRỢ: TỶ TRỌNG TRẢ GÓP NHÂN VIÊN — TAB SỨC KHOẺ NHÂN VIÊN
   (suckhoe-tragop.js)
   - Dùng chung nút "Chọn ảnh báo cáo" của Tab Sức Khoẻ Nhân Viên
   - Tự phát hiện ảnh bảng 2–3 cột "Nhân viên | Tỷ trọng trả chậm %"
     (phân biệt chuẩn xác với KPI Siêu thị, DT Quy đổi NV và Ma trận/Bảng BC Thi đua NV)
   - Lọc sạch watermark chéo (lum >= 168 -> trắng tuyệt đối) và trích xuất chính xác
     từng hàng theo đường kẻ ngang của bảng (0% lệch dòng)
   - Tự khớp Danh sách Cấu hình NV (Roster) & DT QĐ NV để gắn Mã NV, chuẩn hóa dấu
     tiếng Việt và lọc tài khoản hệ thống (VD: Admin) khi bật chế độ Chỉ DS cấu hình
   - Hỗ trợ gộp nhiều ảnh cuộn liên tiếp trong cùng đợt tải, xuất ảnh PNG 2x sắc nét
     (UTM Avo Bold) mở khung xem trước dán Zalo, và đồng bộ đa thiết bị qua Firestore
   ========================================================================== */

(function () {
  'use strict';

  const tgState = {
    data: null,
    sourceImageUrl: '',
    rawOcrDump: '',
    filter: 'all', // 'all' | 'pass' | 'near' | 'miss' | 'zero'
    sortBy: 'pct_desc', // 'pct_desc' | 'pct_asc' | 'default'
    search: '',
    showAllOutside: false,
    scanning: false
  };

  // ---------------- TIỆN ÍCH CHUẨN HÓA & ĐỊNH DẠNG ----------------
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripVn(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function normalizeNameKey(name) {
    return stripVn(String(name || ''))
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fmtPct(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const rounded = Math.round(Number(v) * 100) / 100;
    return `${rounded}%`;
  }

  function formatNowLabel() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(now.getHours())}:${pad(now.getMinutes())} ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  }

  function showToastMsg(msg, type = 'info') {
    if (window.SucKhoeModule && typeof window.SucKhoeModule.showToast === 'function') {
      window.SucKhoeModule.showToast(msg, type);
    } else if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  function getStoreCode() {
    if (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function') {
      const st = window.SucKhoeModule.getState();
      return (st && st.storeCode) ? String(st.storeCode) : '';
    }
    return '';
  }

  function getStatusFromPct(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return 'none';
    const n = Number(pct);
    if (n >= 40) return 'pass';
    if (n >= 30) return 'near';
    return 'miss';
  }

  // ---------------- CHUẨN HÓA DỮ LIỆU & KHỚP ROSTER ----------------
  function cleanOcrStaffName(raw) {
    let s = String(raw || '')
      .replace(/[|•·▪■□◆◇▲▼►◄_+=*~`^\\[\]{}()<>]/g, ' ')
      .replace(/^\s*\d{1,3}[\.)]\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    // Bỏ mã số watermark / ký tự rác dính ở đầu hoặc cuối
    s = s.replace(/^\d{4,7}\s*[-–—:]?\s*/, '').trim();
    s = s.replace(/\s+\d{4,7}$/, '').trim();
    s = s.replace(/[,.;:!?]+$/g, '').trim();
    return s;
  }

  function isNoiseName(rawName) {
    const key = normalizeNameKey(rawName);
    if (!key || key.length < 2) return true;
    if (/^\d+$/.test(key)) return true;
    if (
      key === 'nhan vien' ||
      key === 'ho ten' ||
      key === 'ten nhan vien' ||
      key.includes('ty trong tra cham') ||
      key.includes('ty trong tra gop') ||
      key.includes('ti trong tra cham') ||
      key.includes('ti trong tra gop') ||
      key === 'tong' ||
      key === 'tong cong' ||
      key === 'trung binh'
    ) {
      return true;
    }
    return false;
  }

  function parseInstallmentPct(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number') {
      if (!Number.isFinite(raw) || raw < 0 || raw > 150) return null;
      return Math.round(raw * 100) / 100;
    }
    let s = String(raw || '').trim();
    if (!s || /^[-—–]+$/.test(s)) return null;
    // Sửa lỗi OCR hay nhầm chữ O -> 0, l/I -> 1, S -> 5 trong ô số %
    s = s.replace(/[oO]/g, '0').replace(/[lI]/g, '1').replace(/,/g, '.');
    const hasPctSign = s.includes('%');
    const m = s.match(/-?\d+(?:\.\d+)?/);
    if (!m) return null;
    let val = Number(m[0]);
    if (!Number.isFinite(val) || val < 0) return null;
    const rawNum = m[0];
    // Tự phục hồi trường hợp OCR rớt dấu chấm thập phân (VD: 6532% -> 65.32%, 453% -> 45.3%)
    if (!rawNum.includes('.') && val > 100) {
      if (rawNum.length === 4 && val / 100 <= 100) {
        val = val / 100;
      } else if (rawNum.length === 3 && val / 10 <= 100 && hasPctSign) {
        val = val / 10;
      } else {
        return null;
      }
    }
    if (val > 150) return null;
    return Math.round(val * 100) / 100;
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    const prev = new Uint16Array(n + 1);
    const curr = new Uint16Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= n; j++) prev[j] = curr[j];
    }
    return prev[n];
  }

  function findFuzzyMemberMatch(rawName, candidates) {
    const key = normalizeNameKey(rawName);
    if (!key || !Array.isArray(candidates) || !candidates.length) return null;

    // 1. Khớp chính xác không dấu
    for (let i = 0; i < candidates.length; i++) {
      if (normalizeNameKey(candidates[i].name) === key) return candidates[i];
    }

    // 2. Khớp gần đúng theo khoảng cách ký tự (sửa lỗi OCR 1–2 ký tự, VD: Bé Thấm vs Bé Thắm)
    const tokens = key.split(' ').filter(Boolean);
    if (tokens.length < 2) return null;
    let best = null;
    let bestScore = 0;
    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const cKey = normalizeNameKey(cand.name);
      if (!cKey) continue;
      const cTokens = cKey.split(' ').filter(Boolean);
      if (Math.abs(cTokens.length - tokens.length) > 1) continue;
      const dist = levenshtein(key, cKey);
      const maxLen = Math.max(key.length, cKey.length);
      const sim = 1 - (dist / Math.max(1, maxLen));
      // Ưu tiên khớp tên chính (từ cuối cùng)
      const lastDist = levenshtein(tokens[tokens.length - 1], cTokens[cTokens.length - 1]);
      if (sim >= 0.80 && lastDist <= 1 && sim > bestScore) {
        bestScore = sim;
        best = cand;
      }
    }
    return best;
  }

  function getKnownRosterAndStaff() {
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    const roster = (nvMod && typeof nvMod.getRoster === 'function')
      ? nvMod.getRoster()
      : { onlyListed: true, members: [] };
    const nvData = (nvMod && typeof nvMod.getData === 'function')
      ? nvMod.getData()
      : null;
    const revItems = (nvData && Array.isArray(nvData.items)) ? nvData.items : [];
    return { roster: roster || { onlyListed: true, members: [] }, revItems, nvMod };
  }

  function normalizeItem(raw, idx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const name = cleanOcrStaffName(raw.name || '');
    if (!name || isNoiseName(name)) return null;
    const pct = parseInstallmentPct(raw.pct !== undefined ? raw.pct : raw.installmentPct);
    if (pct === null) return null;
    return {
      code: String(raw.code || '').trim(),
      name,
      pct,
      origIdx: Number.isFinite(Number(raw.origIdx)) ? Number(raw.origIdx) : idx
    };
  }

  function normalizeInstallmentData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    const seen = new Map();
    const items = [];
    rawItems.forEach((r, idx) => {
      const it = normalizeItem(r, idx);
      if (!it) return;
      const key = normalizeNameKey(it.name);
      if (seen.has(key)) {
        const prevIdx = seen.get(key);
        const prev = items[prevIdx];
        // Ưu tiên bản ghi có mã NV hoặc giá trị > 0 nếu bị trùng do ảnh cuộn chồng lấn
        if ((!prev.code && it.code) || (prev.pct === 0 && it.pct > 0)) {
          items[prevIdx] = { ...prev, ...it, origIdx: prev.origIdx };
        }
        return;
      }
      seen.set(key, items.length);
      items.push(it);
    });
    if (!items.length) return null;
    return {
      title: String(raw.title || 'TỶ TRỌNG TRẢ GÓP').trim().toLocaleUpperCase('vi-VN'),
      capturedAt: String(raw.capturedAt || formatNowLabel()).trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      items
    };
  }

  function mergeInstallmentData(baseData, nextData) {
    const a = normalizeInstallmentData(baseData);
    const b = normalizeInstallmentData(nextData);
    if (!a) return b;
    if (!b) return a;
    const mergedMap = new Map();
    const ordered = [];
    a.items.forEach((it) => {
      const k = normalizeNameKey(it.name);
      mergedMap.set(k, ordered.length);
      ordered.push({ ...it });
    });
    b.items.forEach((it) => {
      const k = normalizeNameKey(it.name);
      if (mergedMap.has(k)) {
        const idx = mergedMap.get(k);
        const prev = ordered[idx];
        ordered[idx] = {
          code: it.code || prev.code,
          name: (it.name.length >= prev.name.length ? it.name : prev.name),
          pct: (prev.pct === 0 && it.pct > 0) ? it.pct : prev.pct,
          origIdx: prev.origIdx
        };
      } else {
        mergedMap.set(k, ordered.length);
        ordered.push({ ...it, origIdx: ordered.length });
      }
    });
    return normalizeInstallmentData({
      title: b.title || a.title || 'TỶ TRỌNG TRẢ GÓP',
      capturedAt: b.capturedAt || a.capturedAt || formatNowLabel(),
      updatedAt: Date.now(),
      sourceMode: 'ocr',
      items: ordered
    });
  }

  function computeInstallmentAnalytics(data) {
    const rawItems = (data && Array.isArray(data.items)) ? data.items : [];
    const { roster, revItems, nvMod } = getKnownRosterAndStaff();
    const rosterMembers = Array.isArray(roster.members) ? roster.members : [];
    const hasRoster = rosterMembers.length > 0;
    const onlyListed = Boolean(hasRoster && roster.onlyListed !== false && !tgState.showAllOutside);

    const enrichedAll = rawItems.map((it, idx) => {
      let matched = null;
      if (hasRoster && nvMod && typeof nvMod.findRosterMatch === 'function') {
        matched = nvMod.findRosterMatch({ code: it.code, name: it.name }, roster);
      }
      if (!matched && hasRoster) {
        matched = findFuzzyMemberMatch(it.name, rosterMembers);
      }
      const inRoster = hasRoster ? Boolean(matched) : true;
      let revMatched = null;
      if (!matched && revItems.length) {
        revMatched = findFuzzyMemberMatch(it.name, revItems);
      }
      const code = (matched && matched.code) ? matched.code : ((revMatched && revMatched.code) ? revMatched.code : (it.code || ''));
      const name = (matched && matched.name) ? matched.name : ((revMatched && revMatched.name) ? revMatched.name : it.name);
      const role = matched ? (matched.role || '') : '';
      const pct = Number.isFinite(Number(it.pct)) ? Math.round(Number(it.pct) * 100) / 100 : 0;
      const status = getStatusFromPct(pct);
      return {
        ...it,
        code,
        name,
        role,
        pct,
        status,
        inRoster,
        origIdx: Number.isFinite(it.origIdx) ? it.origIdx : idx
      };
    });

    // Khử trùng sau khi đã chuẩn hóa tên theo Roster/DT QĐ NV
    const dedupMap = new Map();
    const dedupedAll = [];
    enrichedAll.forEach((it) => {
      const k = it.code ? `c:${it.code}` : `n:${normalizeNameKey(it.name)}`;
      if (dedupMap.has(k)) {
        const pIdx = dedupMap.get(k);
        if (it.pct > dedupedAll[pIdx].pct) dedupedAll[pIdx] = it;
        return;
      }
      dedupMap.set(k, dedupedAll.length);
      dedupedAll.push(it);
    });

    const listedItems = hasRoster ? dedupedAll.filter((it) => it.inRoster) : dedupedAll;
    const outsideItems = hasRoster ? dedupedAll.filter((it) => !it.inRoster) : [];
    const activeItems = onlyListed ? listedItems : dedupedAll;
    const hiddenOutsideCount = onlyListed ? outsideItems.length : 0;

    // Xếp hạng theo tỷ trọng trả góp giảm dần
    const sortedForRank = [...activeItems].sort((a, b) => (b.pct - a.pct) || (a.origIdx - b.origIdx));
    const rankByObj = new Map();
    sortedForRank.forEach((it, idx) => rankByObj.set(it, idx + 1));
    const items = activeItems.map((it) => ({ ...it, rank: rankByObj.get(it) || 1 }));

    const passList = items.filter((it) => it.pct >= 40);
    const nearList = items.filter((it) => it.pct >= 30 && it.pct < 40);
    const missList = items.filter((it) => it.pct < 30);
    const zeroList = items.filter((it) => it.pct <= 0);
    const activePos = items.filter((it) => it.pct > 0);

    const avgAll = items.length
      ? Math.round((items.reduce((s, it) => s + it.pct, 0) / items.length) * 100) / 100
      : 0;
    const avgActive = activePos.length
      ? Math.round((activePos.reduce((s, it) => s + it.pct, 0) / activePos.length) * 100) / 100
      : 0;
    const maxPct = items.length ? Math.max(10, ...items.map((it) => it.pct)) : 100;
    const top1 = sortedForRank[0] || null;

    return {
      storeCode: getStoreCode(),
      hasRoster,
      rosterCount: rosterMembers.length,
      onlyListed,
      totalReportCount: dedupedAll.length,
      listedCount: listedItems.length,
      outsideCount: outsideItems.length,
      hiddenOutsideCount,
      items,
      totalStaff: items.length,
      passCount: passList.length,
      nearCount: nearList.length,
      missCount: missList.length,
      zeroCount: zeroList.length,
      activePosCount: activePos.length,
      avgAll,
      avgActive,
      maxPct,
      top1
    };
  }

  // ---------------- NHẬN DIỆN HÌNH HỌC ẢNH BẢNG "TỶ TRỌNG TRẢ CHẬM %" ----------------
  function detectInstallmentTableGeometry(canvas) {
    if (!canvas || canvas.width < 260 || canvas.height < 220) {
      return { valid: false, reason: 'too_small', rows: [], innerV: [] };
    }
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, w, h).data;

    function pxAt(x, y) {
      const idx = (y * w + x) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      return {
        r, g, b,
        lum: 0.299 * r + 0.587 * g + 0.114 * b,
        sat: Math.max(r, g, b) - Math.min(r, g, b),
        blueExcess: b - r
      };
    }

    const xH0 = Math.round(w * 0.04);
    const xH1 = Math.round(w * 0.96);
    const xHStep = Math.max(2, Math.floor((xH1 - xH0) / 180));

    // 1. Tìm dải tiêu đề nền xám nhạt ở phần đầu bảng (dựa trên pixel nền lum >= 180 để không bị chữ tiêu đề cắt đứt dải)
    const headerScanEnd = Math.round(h * 0.36);
    const headerGrayRows = [];
    for (let y = 0; y < headerScanEnd; y++) {
      let bgGray = 0;
      let bgTot = 0;
      for (let x = xH0; x < xH1; x += xHStep) {
        const p = pxAt(x, y);
        if (p.lum >= 180) {
          bgTot++;
          if (p.lum <= 244 && p.sat <= 16) bgGray++;
        }
      }
      if (bgTot > 0 && (bgGray / bgTot) >= 0.72) {
        headerGrayRows.push(y);
      }
    }
    const hBandGroups = [];
    headerGrayRows.forEach((y) => {
      if (hBandGroups.length && y - hBandGroups[hBandGroups.length - 1][1] <= 4) {
        hBandGroups[hBandGroups.length - 1][1] = y;
      } else {
        hBandGroups.push([y, y]);
      }
    });
    let headerBand = null;
    for (let i = 0; i < hBandGroups.length; i++) {
      const [a, b] = hBandGroups[i];
      const bh = b - a + 1;
      if (bh >= 22 && bh <= h * 0.24) {
        headerBand = [a, b];
        break;
      }
    }

    const bodyStartY = headerBand ? (headerBand[1] + 1) : 0;

    // 2. Quét các đường kẻ ngang tách từng dòng nhân viên trong phần thân bảng
    const hRaw = [];
    const xHCount = Math.max(1, Math.ceil((xH1 - xH0) / xHStep));
    for (let y = Math.min(h - 1, bodyStartY + 12); y < h; y++) {
      let gCnt = 0;
      for (let x = xH0; x < xH1; x += xHStep) {
        const p = pxAt(x, y);
        if (p.lum >= 195 && p.lum <= 245 && p.sat <= 16) gCnt++;
      }
      if ((gCnt / xHCount) >= 0.65) hRaw.push(y);
    }
    const hGroups = [];
    hRaw.forEach((y) => {
      if (hGroups.length && y - hGroups[hGroups.length - 1][1] <= 2) {
        hGroups[hGroups.length - 1][1] = y;
      } else {
        hGroups.push([y, y]);
      }
    });
    const hLines = hGroups
      .filter((g) => (g[1] - g[0] + 1) <= 14)
      .map((g) => Math.round((g[0] + g[1]) / 2));

    // 3. Quét đường kẻ dọc tách cột trong thân bảng
    const yV0 = Math.max(bodyStartY + 4, Math.round(h * 0.10));
    const yV1 = Math.round(h * 0.92);
    const yVStep = Math.max(2, Math.floor(Math.max(10, yV1 - yV0) / 200));
    const yVCount = Math.max(1, Math.ceil(Math.max(1, yV1 - yV0) / yVStep));
    const vRaw = [];
    for (let x = Math.round(w * 0.20); x < Math.round(w * 0.995); x++) {
      let gCnt = 0;
      for (let y = yV0; y < yV1; y += yVStep) {
        const p = pxAt(x, y);
        if (p.lum >= 195 && p.lum <= 246 && p.sat <= 16) gCnt++;
      }
      if ((gCnt / yVCount) >= 0.65) vRaw.push(x);
    }
    const vGroups = [];
    vRaw.forEach((x) => {
      if (vGroups.length && x - vGroups[vGroups.length - 1][1] <= 6) {
        vGroups[vGroups.length - 1][1] = x;
      } else {
        vGroups.push([x, x]);
      }
    });
    const vCenters = vGroups.map((g) => Math.round((g[0] + g[1]) / 2));
    const innerV = vCenters.filter((x) => x >= w * 0.26 && x <= w * 0.88);

    // 4. Kiểm tra độ bão hòa màu và chữ xanh trong thân bảng để loại trừ KPI / BC Thi Đua / DT QĐ NV
    let satPx = 0;
    let bluePx = 0;
    let totBody = 0;
    const bodyScanEnd = Math.round(h * 0.95);
    for (let y = bodyStartY + 4; y < bodyScanEnd; y += 6) {
      for (let x = xH0; x < xH1; x += 6) {
        totBody++;
        const p = pxAt(x, y);
        if (p.sat >= 55 && p.lum < 225) satPx++;
        if (x < w * 0.48 && p.blueExcess >= 22 && p.lum < 215) bluePx++;
      }
    }
    const satRatio = satPx / Math.max(1, totBody);
    const blueRatio = bluePx / Math.max(1, totBody);

    // 5. Lập danh sách ranh giới từng hàng dữ liệu
    const bounds = [];
    bounds.push(headerBand ? headerBand[1] : 0);
    hLines.forEach((yl) => {
      if (yl > bounds[bounds.length - 1] + 18) bounds.push(yl);
    });

    const rows = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      const y0 = bounds[i];
      const y1 = bounds[i + 1];
      const rh = y1 - y0;
      if (rh >= 22 && rh <= h * 0.22) {
        rows.push({ y0, y1, h: rh, isPartial: false });
      }
    }
    const pitches = rows.map((r) => r.h).sort((a, b) => a - b);
    const medPitch = pitches.length ? pitches[Math.floor(pitches.length / 2)] : 80;

    // Bắt thêm dòng cuối cùng nếu còn hiển thị đủ chiều cao chữ (>= 58% chiều cao hàng chuẩn)
    if (bounds.length && rows.length >= 2) {
      const lastY = bounds[bounds.length - 1];
      const tailH = h - lastY;
      if (tailH >= Math.max(30, medPitch * 0.58) && tailH <= medPitch * 1.4) {
        rows.push({ y0: lastY, y1: h, h: tailH, isPartial: tailH < medPitch * 0.78 });
      }
    }

    // 6. Xác định tọa độ 2 cột chính (Cột tên nhân viên | Cột % Tỷ trọng trả chậm)
    let splitX = null;
    let col2Right = Math.round(w * 0.98);
    if (innerV.length >= 1 && innerV.length <= 2) {
      splitX = innerV[0];
      if (innerV.length === 2) {
        col2Right = innerV[1];
      } else {
        const rightEdge = vCenters.find((x) => x > splitX + w * 0.16);
        if (rightEdge) col2Right = rightEdge;
      }
    }

    // Kiểm tra mật độ mực chữ tối ở cả 2 cột của từng dòng
    let bothInkRows = 0;
    if (splitX !== null && rows.length >= 3) {
      rows.forEach((row) => {
        let leftInk = 0;
        let rightInk = 0;
        const ry0 = row.y0 + 4;
        const ry1 = Math.max(ry0 + 2, row.y1 - 4);
        for (let y = ry0; y < ry1; y += 2) {
          for (let x = Math.round(w * 0.02); x < Math.max(Math.round(w * 0.03), splitX - 6); x += 2) {
            if (pxAt(x, y).lum < 145) leftInk++;
          }
          for (let x = splitX + 6; x < Math.max(splitX + 7, col2Right - 4); x += 2) {
            if (pxAt(x, y).lum < 145) rightInk++;
          }
        }
        row.hasLeftInk = leftInk >= 8;
        row.hasRightInk = rightInk >= 4;
        if (row.hasLeftInk && row.hasRightInk) bothInkRows++;
      });
    }

    // Loại trừ ảnh bảng lưới 5–6 cột (BC Thi Đua) và ảnh bảng quá nhiều cột (Ma trận)
    const valid = Boolean(
      innerV.length >= 1 &&
      innerV.length <= 2 &&
      rows.length >= 3 &&
      bothInkRows >= Math.max(3, Math.floor(rows.length * 0.65)) &&
      satRatio < 0.008 &&
      blueRatio < 0.004
    );

    return {
      valid,
      w,
      h,
      headerBand,
      bodyStartY,
      vCenters,
      innerV,
      hLines,
      splitX: splitX || Math.round(w * 0.52),
      col1Left: Math.round(w * 0.015),
      col1Right: (splitX || Math.round(w * 0.52)) - 5,
      col2Left: (splitX || Math.round(w * 0.52)) + 5,
      col2Right: col2Right - 4,
      medPitch,
      rows,
      bothInkRows,
      satRatio,
      blueRatio
    };
  }

  function isInstallmentShareTableImage(canvas) {
    const geo = detectInstallmentTableGeometry(canvas);
    return Boolean(geo && geo.valid);
  }

  // ---------------- TẠO ẢNH CẮT SẠCH WATERMARK CHO OCR CHÍNH XÁC ----------------
  function cleanCanvasWatermark(ctx, cw, ch, stripBlueIcon = false) {
    const imgData = ctx.getImageData(0, 0, cw, ch);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const blueEx = b - r;
      let v = 255;
      if (stripBlueIcon && blueEx >= 35 && lum < 210) {
        v = 255;
      } else if (lum < 168) {
        if (lum <= 95) v = 0;
        else v = Math.round(((lum - 95) / (168 - 95)) * 255);
      }
      px[i] = v;
      px[i + 1] = v;
      px[i + 2] = v;
      px[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  function buildCleanHeaderCanvas(srcCanvas, headerBand) {
    if (!headerBand) return null;
    const sw = srcCanvas.width;
    const sy0 = Math.max(0, headerBand[0] + 2);
    const sy1 = Math.min(srcCanvas.height, headerBand[1] - 2);
    const sh = sy1 - sy0;
    if (sh < 14) return null;
    const scale = 1.8;
    const out = document.createElement('canvas');
    out.width = Math.round(sw * scale);
    out.height = Math.round(sh * scale);
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(srcCanvas, 0, sy0, sw, sh, 0, 0, out.width, out.height);
    cleanCanvasWatermark(octx, out.width, out.height, true);
    return out;
  }

  // Dựng dải ảnh cột Tên NV với slot cố định theo đúng hàng (0% lệch dòng)
  function buildNameSlotStrip(srcCanvas, geo) {
    const sx = Math.max(0, geo.col1Left);
    const sx2 = Math.min(srcCanvas.width, geo.col1Right);
    const cropW = Math.max(20, sx2 - sx);
    const scale = Math.min(2.2, Math.max(1.5, 900 / Math.max(200, cropW)));
    const maxRowH = geo.rows.reduce((m, r) => Math.max(m, r.h), geo.medPitch || 80);
    const slotH = Math.round(maxRowH * scale) + 26;
    const padX = 22;

    const out = document.createElement('canvas');
    out.width = Math.round(cropW * scale) + padX * 2;
    out.height = Math.max(slotH, geo.rows.length * slotH);
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);

    const tmp = document.createElement('canvas');
    const tctx = tmp.getContext('2d', { willReadFrequently: true });

    geo.rows.forEach((row, idx) => {
      const sy0 = Math.max(0, row.y0 + 3);
      const sy1 = Math.min(srcCanvas.height, row.y1 - (row.isPartial ? 0 : 3));
      const ch = Math.max(8, sy1 - sy0);
      tmp.width = cropW;
      tmp.height = ch;
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, cropW, ch);
      tctx.drawImage(srcCanvas, sx, sy0, cropW, ch, 0, 0, cropW, ch);
      cleanCanvasWatermark(tctx, cropW, ch, false);

      const drawW = Math.round(cropW * scale);
      const drawH = Math.min(slotH - 12, Math.round(ch * scale));
      const dy = idx * slotH + Math.floor((slotH - drawH) / 2);
      octx.drawImage(tmp, 0, 0, cropW, ch, padX, dy, drawW, drawH);
    });

    return { canvas: out, slotH };
  }

  // Cắt khít từng ô số % sạch watermark (PSM 7 riêng từng ô -> không bao giờ rớt dòng 0% hay 4%)
  function buildCleanPctCellCanvas(srcCanvas, geo, row) {
    const sx = Math.max(0, geo.col2Left);
    const sx2 = Math.min(srcCanvas.width, geo.col2Right);
    const cropW = Math.max(16, sx2 - sx);
    const sy0 = Math.max(0, row.y0 + 3);
    const sy1 = Math.min(srcCanvas.height, row.y1 - (row.isPartial ? 0 : 3));
    const cropH = Math.max(8, sy1 - sy0);

    const tmp = document.createElement('canvas');
    tmp.width = cropW;
    tmp.height = cropH;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, cropW, cropH);
    tctx.drawImage(srcCanvas, sx, sy0, cropW, cropH, 0, 0, cropW, cropH);
    cleanCanvasWatermark(tctx, cropW, cropH, false);

    // Tìm bounding box thực tế của mực chữ để cắt gọn & thêm đệm trắng chuẩn Tesseract PSM 7
    const imgData = tctx.getImageData(0, 0, cropW, cropH).data;
    let minX = cropW;
    let maxX = -1;
    let minY = cropH;
    let maxY = -1;
    let inkCnt = 0;
    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        if (imgData[(y * cropW + x) * 4] < 215) {
          inkCnt++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (inkCnt < 4 || maxX < minX || maxY < minY) return null;

    const inkW = maxX - minX + 1;
    const inkH = maxY - minY + 1;
    const scale = Math.min(2.8, Math.max(1.8, 56 / Math.max(14, inkH)));
    const pad = 22;
    const out = document.createElement('canvas');
    out.width = Math.round(inkW * scale) + pad * 2;
    out.height = Math.round(inkH * scale) + pad * 2;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(tmp, minX, minY, inkW, inkH, pad, pad, Math.round(inkW * scale), Math.round(inkH * scale));
    return out;
  }

  function mapLinesToSlots(res, rowCount, slotH) {
    const slots = new Array(rowCount).fill('');
    const lines = (res && res.data && Array.isArray(res.data.lines)) ? res.data.lines : [];
    if (lines.length) {
      lines.forEach((ln) => {
        const txt = String((ln && ln.text) || '').trim();
        if (!txt) return;
        const b = ln.bbox;
        if (!b || typeof b.y0 !== 'number' || typeof b.y1 !== 'number') return;
        const cy = (b.y0 + b.y1) / 2;
        const idx = Math.floor(cy / slotH);
        if (idx >= 0 && idx < rowCount) {
          slots[idx] = slots[idx] ? `${slots[idx]} ${txt}` : txt;
        }
      });
      return slots;
    }
    const rawLines = String((res && res.data && res.data.text) || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (let i = 0; i < Math.min(rowCount, rawLines.length); i++) {
      slots[i] = rawLines[i];
    }
    return slots;
  }

  // ---------------- PHÂN TÍCH OCR ẢNH BẢNG TỶ TRỌNG TRẢ GÓP ----------------
  async function analyzeInstallmentTableCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = opts.ensureTesseract || (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) {
      throw new Error('Không tìm thấy bộ nạp OCR Tesseract.');
    }

    onProgress('Đang xác định cấu trúc bảng Tỷ Trọng Trả Góp...', 8);
    const geo = detectInstallmentTableGeometry(srcCanvas);
    if (!geo.valid || !geo.rows.length) {
      throw new Error('Ảnh không khớp bố cục bảng Tỷ Trọng Trả Góp (Nhân viên | Tỷ trọng trả chậm %).');
    }

    onProgress('Đang nạp bộ nhận diện Tiếng Việt & số %...', 18);
    const Tesseract = await ensureTesseract();
    let workerVie = null;
    let workerNum = null;
    try {
      try {
        workerVie = await Tesseract.createWorker('vie+eng');
      } catch (e) {
        workerVie = await Tesseract.createWorker('eng');
      }
      workerNum = await Tesseract.createWorker('eng');
      try {
        await workerNum.setParameters({
          tessedit_pageseg_mode: '7',
          tessedit_char_whitelist: '0123456789.,%-'
        });
      } catch (e) { }

      // 1. Đọc tiêu đề (nếu ảnh có phần tiêu đề xám) để xác thực nhãn báo cáo
      let headerText = '';
      const headCanvas = buildCleanHeaderCanvas(srcCanvas, geo.headerBand);
      if (headCanvas) {
        onProgress('Đang kiểm tra tiêu đề cột Tỷ trọng trả chậm %...', 28);
        const headRes = await workerVie.recognize(headCanvas);
        headerText = String((headRes && headRes.data && headRes.data.text) || '').replace(/\s+/g, ' ').trim();
      }

      // 2. Quét trọn cột Tên Nhân Viên (1 lượt slot strip cực nhanh, chuẩn 1-1)
      const rowCount = geo.rows.length;
      onProgress(`Đang đọc tên ${rowCount} nhân viên...`, 42);
      const nameStrip = buildNameSlotStrip(srcCanvas, geo);
      const nameRes = await workerVie.recognize(nameStrip.canvas);
      const nameSlots = mapLinesToSlots(nameRes, rowCount, nameStrip.slotH);

      // 3. Quét riêng từng ô Tỷ trọng % (PSM 7 cắt khít mực, lọc sạch watermark)
      const pctSlots = new Array(rowCount).fill('');
      for (let i = 0; i < rowCount; i++) {
        const cellC = buildCleanPctCellCanvas(srcCanvas, geo, geo.rows[i]);
        if (cellC) {
          const res = await workerNum.recognize(cellC);
          pctSlots[i] = String((res && res.data && res.data.text) || '').replace(/\s+/g, '').trim();
        }
        if (i % 4 === 0 || i === rowCount - 1) {
          const pctNow = 50 + Math.round(((i + 1) / rowCount) * 44);
          onProgress(`Đang đọc tỷ trọng trả góp (${i + 1}/${rowCount} NV)...`, pctNow);
        }
      }

      const { roster, revItems } = getKnownRosterAndStaff();
      const rosterMembers = Array.isArray(roster.members) ? roster.members : [];
      const knownPool = rosterMembers.length ? rosterMembers : revItems;

      const dumpLines = [`HEADER: ${headerText || '(không có tiêu đề)'}`];
      const items = [];
      let pctSignCount = 0;

      for (let i = 0; i < rowCount; i++) {
        const rawName = nameSlots[i] || '';
        const rawPct = pctSlots[i] || '';
        if (rawPct.includes('%')) pctSignCount++;

        let cleanName = cleanOcrStaffName(rawName);
        const pctVal = parseInstallmentPct(rawPct);
        dumpLines.push(`#${i + 1}: "${rawName}" -> "${cleanName}" | "${rawPct}" -> ${pctVal !== null ? `${pctVal}%` : 'null'}`);

        // Khớp mềm với Roster / DT QĐ NV để tự sửa lỗi dấu (hoặc phục hồi dòng bị cắt nhẹ ở mép dưới)
        let matched = null;
        if (cleanName && knownPool.length) {
          matched = findFuzzyMemberMatch(cleanName, knownPool);
          if (matched && matched.name) cleanName = matched.name;
        }

        if (!cleanName || isNoiseName(cleanName) || pctVal === null) continue;
        // Dòng cuối cùng bị cắt nửa chỉ giữ nếu đọc được tên rõ (>= 2 từ hoặc khớp Roster)
        if (geo.rows[i].isPartial && !matched && cleanName.split(/\s+/).length < 2) continue;

        items.push({
          code: (matched && matched.code) ? matched.code : '',
          name: cleanName,
          pct: pctVal,
          origIdx: items.length
        });
      }

      // Xác thực lại chắc chắn là bảng Tỷ Trọng Trả Góp (header khớp hoặc có nhiều giá trị %)
      const normHead = normalizeNameKey(headerText);
      const headLooksRight = Boolean(
        normHead.includes('tra cham') ||
        normHead.includes('tra gop') ||
        normHead.includes('ty trong') ||
        normHead.includes('ti trong') ||
        headerText.includes('%')
      );
      if (items.length < 2 || (!headLooksRight && pctSignCount < Math.max(2, Math.floor(items.length * 0.4)))) {
        throw new Error('Không nhận diện đủ dữ liệu Tỷ Trọng Trả Góp hợp lệ trong ảnh này.');
      }

      const parsed = normalizeInstallmentData({
        title: 'TỶ TRỌNG TRẢ GÓP',
        capturedAt: formatNowLabel(),
        updatedAt: Date.now(),
        sourceMode: 'ocr',
        items
      });

      tgState.sourceImageUrl = dataUrl || '';
      tgState.rawOcrDump = dumpLines.join('\n');
      onProgress(`Hoàn tất đọc ${parsed.items.length} nhân viên Tỷ Trọng Trả Góp!`, 100);
      return parsed;
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }
  }

  async function analyzeInstallmentImageFile(file) {
    if (!file || tgState.scanning) return null;
    const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
    const sessionCtx = (skMod && typeof skMod.getSessionContext === 'function') ? skMod.getSessionContext() : null;
    const stillSameSession = () => !sessionCtx || !sessionCtx.storeCode || !skMod || typeof skMod.isSessionCurrent !== 'function' || skMod.isSessionCurrent(sessionCtx);
    tgState.scanning = true;
    try {
      const { img, dataUrl } = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
        reader.onload = () => {
          const url = String(reader.result || '');
          const im = new Image();
          im.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
          im.onload = () => resolve({ img: im, dataUrl: url });
          im.src = url;
        };
        reader.readAsDataURL(file);
      });
      if (!stillSameSession()) return null;
      const srcCanvas = document.createElement('canvas');
      const maxW = 1400;
      const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
      srcCanvas.width = Math.round(img.naturalWidth * scale);
      srcCanvas.height = Math.round(img.naturalHeight * scale);
      srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

      const parsed = await analyzeInstallmentTableCanvas(srcCanvas, dataUrl);
      if (!stillSameSession()) return null;
      tgState.data = parsed;
      render();
      if (skMod && typeof skMod.syncNow === 'function') {
        await skMod.syncNow(['staffInstallment'], sessionCtx ? sessionCtx.storeCode : undefined);
      }
      showToastMsg(`Phân tích xong Tỷ Trọng Trả Góp (${parsed.items.length} NV) & đã đồng bộ!`, 'success');
      return parsed;
    } catch (err) {
      showToastMsg('Lỗi phân tích ảnh Tỷ Trọng Trả Góp: ' + (err && err.message ? err.message : err), 'error');
      return null;
    } finally {
      tgState.scanning = false;
    }
  }

  // ---------------- DỰNG GIAO DIỆN BẢNG 4. TỶ TRỌNG TRẢ GÓP ----------------
  function getDisplayRows(stats) {
    let list = [...(stats.items || [])];
    if (tgState.filter === 'pass') list = list.filter((it) => it.pct >= 40);
    else if (tgState.filter === 'near') list = list.filter((it) => it.pct >= 30 && it.pct < 40);
    else if (tgState.filter === 'miss') list = list.filter((it) => it.pct < 30);
    else if (tgState.filter === 'zero') list = list.filter((it) => it.pct <= 0);

    const q = stripVn(tgState.search || '').trim();
    if (q) {
      list = list.filter((it) => stripVn(`${it.code} ${it.name} ${it.role || ''}`).includes(q));
    }

    if (tgState.sortBy === 'pct_asc') {
      list.sort((a, b) => (a.pct - b.pct) || (a.origIdx - b.origIdx));
    } else if (tgState.sortBy === 'default') {
      list.sort((a, b) => a.origIdx - b.origIdx);
    } else {
      list.sort((a, b) => (b.pct - a.pct) || (a.origIdx - b.origIdx));
    }
    return list;
  }

  function render() {
    const host = document.getElementById('skTgDashboardHost');
    if (!host) return;

    const uploadCard = document.getElementById('skNvUploadCard');
    if (!tgState.data || !Array.isArray(tgState.data.items) || !tgState.data.items.length) {
      host.classList.remove('is-visible');
      host.innerHTML = '';
      if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
        window.SucKhoeTongHopNhanVienModule.render();
      }
      return;
    }

    if (uploadCard) uploadCard.classList.add('is-compact');
    host.classList.add('is-visible');

    const d = tgState.data;
    const stats = computeInstallmentAnalytics(d);
    const rows = getDisplayRows(stats);

    const tot = Math.max(1, stats.totalStaff);
    const passBarPct = ((stats.passCount / tot) * 100).toFixed(1);
    const nearBarPct = ((stats.nearCount / tot) * 100).toFixed(1);
    const missBarPct = ((stats.missCount / tot) * 100).toFixed(1);

    const rosterBarHtml = (stats.hasRoster && stats.outsideCount > 0)
      ? `<div class="sk-nv-roster-bar">
          <div>
            📋 <strong>Đang khớp Cấu hình DS NV:</strong>
            ${stats.onlyListed
              ? `Hiển thị <strong>${stats.listedCount}/${stats.totalReportCount} NV</strong> trong DS (ẩn <strong>${stats.hiddenOutsideCount}</strong> ngoài DS).`
              : `Đang hiện đủ <strong>${stats.totalReportCount} NV</strong> (gồm <strong>${stats.outsideCount}</strong> ngoài DS).`}
          </div>
          <button type="button" class="sk-btn sk-btn-sm" id="skTgBtnToggleOutside">
            ${stats.onlyListed ? `👁️ Hiện đủ (${stats.totalReportCount})` : `📋 Chỉ DS cấu hình (${stats.listedCount})`}
          </button>
        </div>`
      : '';

    const rowsHtml = rows.map((it) => {
      const rankCls = it.rank === 1 ? 'is-top1' : (it.rank === 2 ? 'is-top2' : (it.rank === 3 ? 'is-top3' : ''));
      const rankTxt = it.rank === 1 ? '🥇 1' : (it.rank === 2 ? '🥈 2' : (it.rank === 3 ? '🥉 3' : `#${it.rank}`));
      const tone = it.status === 'pass' ? 'is-pass' : (it.status === 'near' ? 'is-near' : 'is-miss');
      const barW = it.pct > 0 ? Math.min(100, Math.max(3, (it.pct / Math.max(1, stats.maxPct)) * 100)) : 0;
      const roleChipHtml = (stats.hasRoster && !it.inRoster)
        ? `<span class="sk-nv-role-chip is-outside">Ngoài DS</span>`
        : '';

      return `
        <tr class="${it.pct <= 0 ? 'is-tg-zero-row' : ''}">
          <td class="sk-nv-td-rank"><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-td-col-name sk-nv-td-name">
            <div class="sk-td-prog-cell">
              <span class="sk-nv-rank-badge sk-nv-rank-mob ${rankCls}">${rankTxt}</span>
              <span class="sk-nv-meta-pills">
                ${it.code ? `<span class="sk-nv-code-pill">${esc(it.code)}</span>` : `<span class="sk-td-dot ${tone}"></span>`}
                ${roleChipHtml}
              </span>
              <span class="sk-td-prog-name">${esc(it.name)}</span>
            </div>
          </td>
          <td class="sk-td-num sk-tg-td-pct" data-label="Tỷ trọng trả góp">
            <div class="sk-tg-pct-cell">
              <div class="sk-tg-bar-track" aria-hidden="true">
                <div class="sk-tg-bar-fill ${tone}" style="width:${barW.toFixed(1)}%;"></div>
              </div>
              <span class="sk-nv-ht-pill ${tone}">${fmtPct(it.pct)}</span>
            </div>
          </td>
        </tr>`;
    }).join('');

    host.innerHTML = `
      <section class="sk-td-card sk-nv-card sk-tg-card" id="skTgCardBox">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">💳 4. TỶ TRỌNG TRẢ GÓP</h4>
            <div class="sk-td-sub">
              ${stats.storeCode ? `<span>🏬 MÃ ST: ${esc(stats.storeCode)}</span>` : ''}
              <span>👤 ${stats.totalStaff} NV${stats.activePosCount < stats.totalStaff ? ` (${stats.activePosCount} có phát sinh)` : ''}</span>
              <span>📊 TB phát sinh: <strong>${fmtPct(stats.avgActive)}</strong></span>
              ${stats.top1 ? `<span>🏆 Cao nhất: <strong>${esc(stats.top1.name)} (${fmtPct(stats.top1.pct)})</strong></span>` : ''}
              ${d.capturedAt ? `<span>🕒 ${esc(d.capturedAt)}</span>` : ''}
            </div>
          </div>
          <div class="sk-td-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTgBtnExportPng">📸 Xuất ảnh PNG</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" id="skTgBtnClear">🗑️ Xóa bảng</button>
          </div>
        </div>

        ${rosterBarHtml}

        <!-- Thanh phân bổ tỷ trọng trả góp -->
        <div class="sk-td-seg-wrap">
          <div class="sk-td-seg-bar">
            <div class="sk-td-seg is-pass" style="width:${passBarPct}%;" title="≥ 40%: ${stats.passCount} NV"></div>
            <div class="sk-td-seg is-near" style="width:${nearBarPct}%;" title="30–39.9%: ${stats.nearCount} NV"></div>
            <div class="sk-td-seg is-miss" style="width:${missBarPct}%;" title="< 30%: ${stats.missCount} NV"></div>
          </div>
          <div class="sk-td-seg-legend">
            <span class="is-pass">● ≥ 40%: ${stats.passCount} NV</span>
            <span class="is-near">● 30–39.9%: ${stats.nearCount} NV</span>
            <span class="is-miss">● &lt; 30%: ${stats.missCount} NV${stats.zeroCount > 0 ? ` (${stats.zeroCount} NV 0%)` : ''}</span>
          </div>
        </div>

        <!-- Bộ lọc, tìm kiếm & sắp xếp -->
        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${tgState.filter === 'all' ? ' is-active' : ''}" data-tg-filter="all">Tất cả (${stats.totalStaff})</button>
            <button type="button" class="sk-td-pill is-pass${tgState.filter === 'pass' ? ' is-active' : ''}" data-tg-filter="pass">✓ ≥ 40% (${stats.passCount})</button>
            <button type="button" class="sk-td-pill is-near${tgState.filter === 'near' ? ' is-active' : ''}" data-tg-filter="near">● 30–39.9% (${stats.nearCount})</button>
            <button type="button" class="sk-td-pill is-miss${tgState.filter === 'miss' ? ' is-active' : ''}" data-tg-filter="miss">✕ &lt; 30% (${stats.missCount})</button>
            ${stats.zeroCount > 0 ? `<button type="button" class="sk-td-pill${tgState.filter === 'zero' ? ' is-active' : ''}" data-tg-filter="zero">0% (${stats.zeroCount})</button>` : ''}
          </div>
          <div class="sk-nv-toolbar-right">
            <input type="search" id="skTgSearchInput" class="sk-input sk-ta-search"
              value="${esc(tgState.search)}" placeholder="🔍 Tìm mã NV hoặc tên...">
            <select id="skTgSortSelect" class="sk-td-sort" aria-label="Sắp xếp tỷ trọng trả góp">
              <option value="pct_desc"${tgState.sortBy === 'pct_desc' ? ' selected' : ''}>Tỷ trọng: Cao → Thấp</option>
              <option value="pct_asc"${tgState.sortBy === 'pct_asc' ? ' selected' : ''}>Tỷ trọng: Thấp → Cao</option>
              <option value="default"${tgState.sortBy === 'default' ? ' selected' : ''}>Thứ tự gốc</option>
            </select>
          </div>
        </div>

        <!-- Bảng chi tiết Tỷ Trọng Trả Góp từng nhân viên -->
        <div class="sk-td-table-scroll sk-nv-table-scroll">
          <table class="sk-td-table sk-nv-table sk-tg-table">
            <thead>
              <tr>
                <th class="sk-nv-th-rank"><span class="sk-th-desk">HẠNG</span><span class="sk-th-mob">#</span></th>
                <th class="sk-nv-th-name"><span class="sk-th-desk">MÃ NV &amp; HỌ TÊN</span><span class="sk-th-mob">NHÂN VIÊN</span></th>
                <th class="sk-td-num sk-tg-th-pct"><span class="sk-th-desk">TỶ TRỌNG TRẢ GÓP</span><span class="sk-th-mob">TRẢ GÓP %</span></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="3" style="text-align:center;padding:24px;color:#64748b;">Không có nhân viên nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>`;

    host.querySelectorAll('[data-tg-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tgState.filter = btn.getAttribute('data-tg-filter') || 'all';
        render();
      });
    });

    const sortSel = document.getElementById('skTgSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        tgState.sortBy = sortSel.value || 'pct_desc';
        render();
      });
    }

    const searchInp = document.getElementById('skTgSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        tgState.search = searchInp.value || '';
        const caret = searchInp.selectionStart;
        render();
        const nextInp = document.getElementById('skTgSearchInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }

    const btnOutside = document.getElementById('skTgBtnToggleOutside');
    if (btnOutside) {
      btnOutside.addEventListener('click', () => {
        tgState.showAllOutside = !tgState.showAllOutside;
        render();
      });
    }

    const btnPng = document.getElementById('skTgBtnExportPng');
    if (btnPng) btnPng.addEventListener('click', exportInstallmentPng);

    const btnClear = document.getElementById('skTgBtnClear');
    if (btnClear) {
      btnClear.addEventListener('click', async () => {
        if (!window.confirm('Xóa toàn bộ dữ liệu bảng Tỷ Trọng Trả Góp hiện tại?')) return;
        tgState.data = null;
        tgState.sourceImageUrl = '';
        tgState.rawOcrDump = '';
        tgState.filter = 'all';
        tgState.search = '';
        render();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow(['staffInstallment']);
        }
        showToastMsg('Đã xóa bảng Tỷ Trọng Trả Góp.', 'info');
      });
    }
    if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
      window.SucKhoeTongHopNhanVienModule.render();
    }
  }

  // ---------------- XUẤT ẢNH PNG SẮC NÉT (UTM AVO BOLD, XEM TRƯỚC DÁN ZALO) ----------------
  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  async function exportInstallmentPng() {
    if (!tgState.data || !tgState.data.items.length) return;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        const sample = '4. TỶ TRỌNG TRẢ GÓP · Nguyễn Diễm My · 65.32%';
        await Promise.all([
          document.fonts.load('700 14px "UTM Avo"', sample),
          document.fonts.load('700 16.5px "UTM Avo"', sample),
          document.fonts.load('700 20px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const d = tgState.data;
    const s = computeInstallmentAnalytics(d);
    const ranked = [...s.items].sort((a, b) => (b.pct - a.pct) || (a.origIdx - b.origIdx));
    const storeCode = s.storeCode || '';

    const DPR = 2;
    const padX = 20;
    const tblPadL = 18;
    const tblPadR = 18;
    const mCanvas = document.createElement('canvas');
    const mctx = mCanvas.getContext('2d');
    const measureW = (txt, font) => {
      mctx.font = font;
      return Math.ceil(mctx.measureText(String(txt || '')).width);
    };

    const headFont = `700 14px ${FONT}`;
    const nameFont = `700 16.5px ${FONT}`;
    const numFont = `700 16px ${FONT}`;
    const codeFont = `700 13.5px ${FONT}`;
    const pillFont = `700 15px ${FONT}`;

    let maxCodeW = 0;
    let maxNameW = measureW('MÃ NV & HỌ TÊN', headFont);
    ranked.forEach((it) => {
      if (it.code) maxCodeW = Math.max(maxCodeW, measureW(it.code, codeFont) + 14);
    });
    const uniformCodeW = Math.min(maxCodeW, 78);
    ranked.forEach((it) => {
      let nw = 0;
      if (it.code) nw += Math.max(uniformCodeW, measureW(it.code, codeFont) + 14) + 8;
      nw += measureW(it.name, nameFont);
      if (nw > maxNameW) maxNameW = nw;
    });

    const colRankW = 54;
    const colNameW = Math.max(240, Math.min(420, maxNameW + 12));
    const barWMax = 140;
    const pillW = 92;
    const colPctW = barWMax + 14 + pillW;
    const tableW = tblPadL + colRankW + 18 + colNameW + 24 + colPctW + tblPadR;
    const W = Math.max(660, tableW + padX * 2);
    const innerW = W - padX * 2;
    const finalNameW = colNameW + Math.max(0, innerW - tableW);

    const bannerH = 82;
    const tableHeadH = 42;
    const rowH = 44;
    const tblY = 18 + bannerH + 14;
    const tblH = tableHeadH + ranked.length * rowH;
    const H = tblY + tblH + 26;

    const canvas = document.createElement('canvas');
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    // Header gradient banner
    const grad = ctx.createLinearGradient(padX, 18, W - padX, 18 + bannerH);
    grad.addColorStop(0, '#0f2744');
    grad.addColorStop(0.55, '#1d4ed8');
    grad.addColorStop(1, '#0284c7');
    rrect(ctx, padX, 18, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('💳 4. TỶ TRỌNG TRẢ GÓP', padX + 22, 18 + 35);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 13.5px ${FONT}`;
    const subParts = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      `${s.totalStaff} NV`,
      `TB phát sinh: ${fmtPct(s.avgActive)}`,
      `≥ 40%: ${s.passCount} NV`,
      d.capturedAt ? `Cập nhật: ${d.capturedAt}` : ''
    ].filter(Boolean);
    ctx.fillText(subParts.join('  •  '), padX + 22, 18 + 62, innerW - 44);

    // Table container
    ctx.save();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(padX, tblY, innerW, tableHeadH);

    const xRankCenter = padX + tblPadL + colRankW / 2;
    const xName = padX + tblPadL + colRankW + 18;
    const xPctRight = padX + innerW - tblPadR;

    ctx.fillStyle = '#0f172a';
    ctx.font = headFont;
    ctx.textAlign = 'center';
    ctx.fillText('HẠNG', xRankCenter, tblY + 26);
    ctx.textAlign = 'left';
    ctx.fillText('MÃ NV & HỌ TÊN', xName, tblY + 26);
    ctx.textAlign = 'right';
    ctx.fillText('TỶ TRỌNG TRẢ GÓP', xPctRight, tblY + 26);
    ctx.textAlign = 'left';

    ranked.forEach((it, idx) => {
      const y = tblY + tableHeadH + idx * rowH;
      if (it.pct <= 0) {
        ctx.fillStyle = '#fef2f2';
        ctx.fillRect(padX, y, innerW, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(padX, y, innerW, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(W - padX, y);
      ctx.stroke();

      ctx.fillStyle = idx < 3 ? '#b45309' : '#475569';
      ctx.font = numFont;
      ctx.textAlign = 'center';
      ctx.fillText(`#${idx + 1}`, xRankCenter, y + 28);
      ctx.textAlign = 'left';

      let nx = xName;
      if (it.code) {
        ctx.font = codeFont;
        const cw = Math.max(uniformCodeW, Math.ceil(ctx.measureText(it.code).width) + 14);
        rrect(ctx, nx, y + 10, cw, 24, 6);
        ctx.fillStyle = '#eff6ff';
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.textAlign = 'center';
        ctx.fillText(it.code, nx + cw / 2, y + 27);
        ctx.textAlign = 'left';
        nx += cw + 8;
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = nameFont;
      ctx.fillText(it.name, nx, y + 28, Math.max(100, (xName + finalNameW) - nx));

      // Progress bar + % pill
      const pillX = xPctRight - pillW;
      const pillY = y + 9;
      const barX = pillX - 14 - barWMax;
      const barY = y + 17;
      const barH = 10;
      rrect(ctx, barX, barY, barWMax, barH, 5);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      if (it.pct > 0) {
        const fw = Math.max(8, Math.min(barWMax, (it.pct / Math.max(1, s.maxPct)) * barWMax));
        rrect(ctx, barX, barY, fw, barH, 5);
        ctx.fillStyle = it.status === 'pass' ? '#16a34a' : (it.status === 'near' ? '#f59e0b' : '#ef4444');
        ctx.fill();
      }

      const pillBg = it.status === 'pass' ? '#dcfce7' : (it.status === 'near' ? '#fef3c7' : '#fee2e2');
      const pillFg = it.status === 'pass' ? '#15803d' : (it.status === 'near' ? '#b45309' : '#dc2626');
      rrect(ctx, pillX, pillY, pillW, 26, 13);
      ctx.fillStyle = pillBg;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = pillFg;
      ctx.font = pillFont;
      ctx.fillText(fmtPct(it.pct), pillX + pillW / 2, y + 27);
      ctx.textAlign = 'left';
    });

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Tỷ Trọng Trả Góp${storeCode ? ` — ST ${storeCode}` : ''}`,
        fileName: 'ty-trong-tra-gop-nhan-vien.png',
        dataUrl
      });
    }
  }

  window.SucKhoeTraGopModule = {
    detectInstallmentTableGeometry,
    isInstallmentShareTableImage,
    analyzeInstallmentTableCanvas,
    analyzeInstallmentImageFile,
    isScanning: () => Boolean(tgState.scanning),
    normalizeInstallmentData,
    mergeInstallmentData,
    computeInstallmentAnalytics,
    parseInstallmentPct,
    exportInstallmentPng,
    render,
    setData: (raw) => {
      tgState.data = normalizeInstallmentData(raw);
      render();
      return tgState.data;
    },
    clearData: () => {
      tgState.data = null;
      tgState.sourceImageUrl = '';
      tgState.rawOcrDump = '';
      tgState.filter = 'all';
      tgState.search = '';
      tgState.showAllOutside = false;
      render();
    },
    getData: () => tgState.data
  };
})();
