/* ==========================================================================
   MODULE: SỨC KHOẺ SIÊU THỊ — OCR PHÂN TÍCH ẢNH & EXECUTIVE DASHBOARD
   - Tải ảnh chụp chỉ số siêu thị (hoặc dán Ctrl+V) -> Tự nhận diện từng ô KPI
     bằng bộ tách thẻ Canvas + OCR Tesseract.js v5 (chạy hoàn toàn trên máy)
   - Tự kiểm tra chéo & chuẩn hóa số liệu bằng công thức toán học
   - Dựng Dashboard trực quan (Điểm sức khoẻ, Biểu đồ so sánh DT, Tiến độ KPI,
     Hiệu suất bán hàng, Combo CE/GD, Nhận xét & đề xuất hành động)
   - Hỗ trợ chỉnh sửa số liệu nhanh, xuất ảnh PNG sắc nét gửi Zalo, Copy báo cáo
     Zalo, và lưu lịch sử báo cáo lên Firebase (Admin PIN: 43751)
   ========================================================================== */

(function () {
  'use strict';

  const SK_STORE_DOC_PREFIX = 'suckhoe_store_';
  const SK_STORE_CACHE_PREFIX = 'PHANCA_SUCKHOE_STORE_CACHE_';
  const SK_TARGET_DOC_PREFIX = 'suckhoe_targets_';
  const SK_TARGET_CACHE_PREFIX = 'PHANCA_SUCKHOE_TARGETS_';
  const SK_AUTH_SESSION_KEY = 'PHANCA_SUCKHOE_AUTH_SESSION_V1';
  const SK_SAVED_STORES_KEY = 'PHANCA_SUCKHOE_SAVED_STORES_V1';
  const SK_TESSERACT_URLS = [
    'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js'
  ];

  const SK_SAMPLE_DATA = {
    storeName: 'SIÊU THỊ ĐIỆN MÁY XANH',
    reportDate: '26/12',
    dtQuyDoi: 6422,
    dtKhoanVay: 2,
    giaiNganKhoanVay: 0,
    dtDuKien: 7556,
    htTargetDtPct: 154.3,
    targetDt: 4896,
    ttTb3tPct: 22.8,
    tb3tVal: 5231,
    ssgPct: 26.5,
    cungKyVal: 5077,
    cungKyYear: '2025',
    tlpvtcPct: 9.2,
    bills: 1412,
    customers: 15397,
    traChamPct: null,
    traChamNote: 'Tính trên DT thực — cần quyền xem',
    htLnqdPct: 106.7,
    lnqdActual: 1154,
    lnqdTarget: 1082,
    ebillPct: 5.5,
    ebillCount: 51,
    ebillTotal: 920,
    comboCount: 7,
    comboProjected: 8,
    comboGrowthPct: -61.1,
    comboPrevLabel: '01–26/11',
    comboPrevCount: 18,
    comboCE: 5,
    comboGD: 2,
    updatedAt: Date.now(),
    sourceMode: 'sample'
  };

  const skState = {
    storeCode: '',
    customStoreName: '',
    storePasswordHash: '',
    sessionPassHash: '',
    sessionEpoch: 0,
    activeSubTab: 'store', // 'store' | 'staff'
    storePeriod: 'cumulative', // 'cumulative' | 'realtime'
    activeMobileKey: 'cumulative', // 'cumulative' | 'realtime' | 'contest' | 'store-reward' | 'staff' | 'staff-dtqd' | 'staff-thidua' | 'staff-tragop' | 'staff-reward'
    syncState: 'idle', // 'idle' | 'syncing' | 'live' | 'offline'
    syncText: '',
    lastUpdatedAt: 0,
    lastServerPullAt: 0,
    pendingSyncKeys: [],
    pendingTargetSync: false,
    localFieldWriteAt: {},
    targetOverrides: { updatedAt: 0, realtime: null, cumulative: null, rewardPrefs: null },
    current: null, // Lũy kế
    realtimeCurrent: null, // Realtime trong ngày
    sourceImageUrl: '',
    rawOcrCards: [],
    savedReports: [],
    activeSavedId: null,
    scanning: false,
    loggingIn: false,
    initialized: false
  };

  let skTesseractPromise = null;
  let skDb = null;
  let skUnsub = null;
  let skTargetUnsub = null;
  let skReconnectTimer = null;
  let skReconnectDelayMs = 4000;
  let skPullInFlight = null;

  function pad2Local(n) {
    return String(n).padStart(2, '0');
  }

  function getLocalDayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2Local(d.getMonth() + 1)}-${pad2Local(d.getDate())}`;
  }

  function getLocalMonthKey() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2Local(d.getMonth() + 1)}`;
  }

  function normalizeContestItemKey(name) {
    return String(name || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getCurrentPeriodKey(period) {
    return normStorePeriod(period) === 'realtime' ? getLocalDayKey() : getLocalMonthKey();
  }

  function normalizeTargetOverrideEntry(raw, period) {
    if (!raw || typeof raw !== 'object') return null;
    const p = normStorePeriod(period);
    const periodKey = String(raw.periodKey || raw.dayKey || raw.monthKey || '').trim();
    const targetDt = (numOrNull(raw.targetDt) !== null && numOrNull(raw.targetDt) > 0) ? numOrNull(raw.targetDt) : null;
    const origTargetDt = (numOrNull(raw.origTargetDt) !== null && numOrNull(raw.origTargetDt) > 0) ? numOrNull(raw.origTargetDt) : null;
    const updatedAt = Number(raw.updatedAt) || 0;
    const clearedAt = Number(raw.clearedAt) || 0;
    const contestTargets = {};
    if (raw.contestTargets && typeof raw.contestTargets === 'object') {
      Object.keys(raw.contestTargets).forEach((k) => {
        const v = numOrNull(raw.contestTargets[k]);
        if (k && v !== null && v > 0) contestTargets[k] = v;
      });
    }
    const contestClearedAt = Number(raw.contestClearedAt) || 0;
    if (!periodKey && targetDt === null && clearedAt === 0 && !Object.keys(contestTargets).length && contestClearedAt === 0) {
      return null;
    }
    return {
      period: p,
      periodKey: periodKey || getCurrentPeriodKey(p),
      targetDt,
      origTargetDt,
      updatedAt,
      clearedAt,
      contestTargets,
      contestClearedAt
    };
  }

  function isTargetOverrideActive(entry, period) {
    if (!entry || typeof entry !== 'object') return false;
    const expectedKey = getCurrentPeriodKey(period);
    return !entry.periodKey || entry.periodKey === expectedKey;
  }

  function applyTargetOverrideToMetrics(metrics, period) {
    if (!metrics) return null;
    const p = normStorePeriod(period || metrics.period);
    const healed = selfHealMetrics({ ...metrics, period: p });
    const ov = skState.targetOverrides && skState.targetOverrides[p];
    if (!ov || !isTargetOverrideActive(ov, p)) return healed;

    const refNum = p === 'realtime'
      ? (healed.dtQuyDoi !== null ? healed.dtQuyDoi : healed.dtDuKien)
      : healed.dtDuKien;

    if (ov.targetDt !== null && ov.targetDt > 0 && (ov.updatedAt || 0) >= (ov.clearedAt || 0)) {
      const orig = (healed.origTargetDt !== null && healed.origTargetDt > 0)
        ? healed.origTargetDt
        : ((ov.origTargetDt !== null && ov.origTargetDt > 0) ? ov.origTargetDt : healed.targetDt);
      const nextHtPct = refNum !== null
        ? Math.round(((refNum / ov.targetDt) * 100) * 10) / 10
        : healed.htTargetDtPct;
      return {
        ...healed,
        targetDt: ov.targetDt,
        origTargetDt: orig || ov.targetDt,
        htTargetDtPct: nextHtPct,
        sourceMode: 'target_adjusted',
        updatedAt: Math.max(Number(healed.updatedAt) || 0, Number(ov.updatedAt) || 0)
      };
    }

    if (ov.clearedAt > 0 && ov.targetDt === null && healed.sourceMode === 'target_adjusted' && (Number(healed.updatedAt) || 0) <= ov.clearedAt) {
      const orig = (healed.origTargetDt !== null && healed.origTargetDt > 0)
        ? healed.origTargetDt
        : ((ov.origTargetDt !== null && ov.origTargetDt > 0) ? ov.origTargetDt : healed.targetDt);
      if (orig !== null && orig > 0) {
        const nextHtPct = refNum !== null
          ? Math.round(((refNum / orig) * 100) * 10) / 10
          : healed.htTargetDtPct;
        return {
          ...healed,
          targetDt: orig,
          origTargetDt: orig,
          htTargetDtPct: nextHtPct,
          sourceMode: 'ocr',
          updatedAt: Math.max(Number(healed.updatedAt) || 0, ov.clearedAt)
        };
      }
    }
    return healed;
  }

  function applyTargetOverrideToContest(contest, period) {
    if (!contest || !Array.isArray(contest.items)) return contest;
    const p = normStorePeriod(period || contest.period);
    const ov = skState.targetOverrides && skState.targetOverrides[p];
    if (!ov || !isTargetOverrideActive(ov, p)) return contest;
    const map = ov.contestTargets || {};
    const keys = Object.keys(map);
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    if (!tdMod || typeof tdMod.computeAdjustedContestItem !== 'function') return contest;

    if (keys.length > 0 && (ov.updatedAt || 0) >= (ov.contestClearedAt || 0)) {
      let touched = false;
      const nextItems = contest.items.map((it) => {
        const k = normalizeContestItemKey(it && it.name);
        if (k && Object.prototype.hasOwnProperty.call(map, k)) {
          const val = Number(map[k]);
          if (Number.isFinite(val) && val > 0 && (it.target === null || Math.abs(val - it.target) >= 0.005)) {
            touched = true;
            return tdMod.computeAdjustedContestItem(it, val);
          }
        }
        return it;
      });
      if (touched) {
        return {
          ...contest,
          items: nextItems,
          sourceMode: 'target_adjusted',
          updatedAt: Math.max(Number(contest.updatedAt) || 0, Number(ov.updatedAt) || 0)
        };
      }
    } else if (ov.contestClearedAt > 0 && keys.length === 0 && contest.sourceMode === 'target_adjusted' && (Number(contest.updatedAt) || 0) <= ov.contestClearedAt) {
      let touched = false;
      const nextItems = contest.items.map((it) => {
        const orig = (it && Number.isFinite(Number(it.origTarget)) && Number(it.origTarget) > 0) ? Number(it.origTarget) : null;
        if (orig !== null && (it.target === null || Math.abs(orig - it.target) >= 0.005)) {
          touched = true;
          return tdMod.computeAdjustedContestItem(it, orig);
        }
        return it;
      });
      if (touched) {
        return {
          ...contest,
          items: nextItems,
          sourceMode: 'ocr',
          updatedAt: Math.max(Number(contest.updatedAt) || 0, ov.contestClearedAt)
        };
      }
    }
    return contest;
  }

  function reapplyAllTargetOverridesInMemory() {
    if (skState.current) {
      skState.current = applyTargetOverrideToMetrics(skState.current, 'cumulative');
    }
    if (skState.realtimeCurrent) {
      skState.realtimeCurrent = applyTargetOverrideToMetrics(skState.realtimeCurrent, 'realtime');
    }
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    if (tdMod && typeof tdMod.getContest === 'function' && typeof tdMod.setContest === 'function') {
      ['cumulative', 'realtime'].forEach((p) => {
        const curC = tdMod.getContest(p);
        if (curC) {
          const nextC = applyTargetOverrideToContest(curC, p);
          if (nextC !== curC) tdMod.setContest(nextC, p);
        }
      });
    }
    const rwMod = typeof window !== 'undefined' ? window.SucKhoeThuongModule : null;
    if (rwMod && typeof rwMod.setRewardPrefs === 'function' && skState.targetOverrides && skState.targetOverrides.rewardPrefs) {
      rwMod.setRewardPrefs(skState.targetOverrides.rewardPrefs, { silent: true });
    }
  }

  function normStorePeriod(p) {
    return p === 'realtime' ? 'realtime' : 'cumulative';
  }

  function getActiveMetrics(period) {
    const p = period ? normStorePeriod(period) : skState.storePeriod;
    return p === 'realtime' ? skState.realtimeCurrent : skState.current;
  }

  function setActiveMetrics(val, period, skipOverride = false) {
    const p = period ? normStorePeriod(period) : skState.storePeriod;
    const next = val
      ? (skipOverride ? selfHealMetrics({ ...val, period: p }) : applyTargetOverrideToMetrics(val, p))
      : null;
    if (p === 'realtime') skState.realtimeCurrent = next;
    else skState.current = next;
    return next;
  }

  function normalizeStoreCode(raw) {
    return String(raw || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '')
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
  }

  function hashStorePassword(storeCode, rawPass) {
    const code = normalizeStoreCode(storeCode);
    const str = `phanca_sk_store_v1::${code}::${String(rawPass || '').trim()}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i * 31);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `skp_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}`;
  }

  function verifyStorePassword(storeCode, rawInputPass, storedHash) {
    const code = normalizeStoreCode(storeCode);
    const pass = String(rawInputPass || '').trim();
    if (!code || !pass) return { ok: false, activeHash: '' };
    if (storedHash) {
      const h = hashStorePassword(code, pass);
      return { ok: h === storedHash, activeHash: storedHash };
    }
    // Mật khẩu mặc định trùng với Mã siêu thị (VD: 1841 -> 1841)
    const ok = pass.toUpperCase() === code;
    return { ok, activeHash: ok ? hashStorePassword(code, code) : '' };
  }

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showSkToast(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  function numOrNull(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function fmtInt(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return Math.round(Number(n)).toLocaleString('en-US');
  }

  // Quy tắc hiển thị doanh thu: |n| < 1000 -> "999 tr", |n| >= 1000 -> "1,000 tỷ"
  function fmtRevParts(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return { text: '—', unit: '' };
    const num = Math.round(Number(n));
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs < 1000) {
      return { text: `${sign}${abs}`, unit: 'tr' };
    }
    const whole = Math.floor(abs / 1000);
    const frac = String(abs % 1000).padStart(3, '0');
    return { text: `${sign}${whole.toLocaleString('en-US')},${frac}`, unit: 'tỷ' };
  }

  function fmtRev(n) {
    const p = fmtRevParts(n);
    return p.unit ? `${p.text} ${p.unit}` : p.text;
  }

  function fmtSignedRev(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n));
    return `${num > 0 ? '+' : ''}${fmtRev(num)}`;
  }

  function formatTargetDtDigits(rawVal) {
    const digits = String(rawVal == null ? '' : rawVal).replace(/\D/g, '');
    if (!digits) return { formatted: '', num: null };
    const num = Number(digits);
    if (!Number.isFinite(num) || num <= 0) return { formatted: digits, num: null };
    return { formatted: num.toLocaleString('en-US'), num };
  }

  function fmtDec(n, digits = 1) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    return num.toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    });
  }

  function fmtSignedPct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    const sign = num > 0 ? '+' : '';
    return `${sign}${num.toFixed(1)}%`;
  }

  function stripDiacritics(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  }

  function parseFormattedNumber(rawStr) {
    if (!rawStr) return null;
    let s = String(rawStr)
      .replace(/[Oo]/g, '0')
      .replace(/[lI|]/g, '1')
      .replace(/['’‘`´]/g, '')
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-')
      .replace(/^-{2,}(?=\d)/, '-')
      .replace(/^[.,]+|[.,]+$/g, '')
      .replace(/[.,]{2,}/g, ',');
    if (!s || s === '-' || s === '+') return null;
    // Nhận diện dấu phẩy / dấu chấm hàng nghìn (5,014 / 5.014 / 6,422 / 15,397) vs dấu thập phân (145.5 / 9,2)
    if (/^[+-]?\d{1,3}(,\d{3})+$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    } else if (/^[+-]?\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  // ---------------- BỘ TÁCH THẺ KPI & TĂNG TƯƠNG PHẢN ẢNH TRÊN CANVAS ----------------
  function detectKpiCardBoxes(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, w, h).data;

    // Ước lượng độ sáng nền trắng thực tế của ảnh (chống ảnh hơi tối hoặc nén JPEG)
    const lumSamples = [];
    const stepX = Math.max(2, Math.floor(w / 120));
    const stepY = Math.max(2, Math.floor(h / 160));
    for (let y = 0; y < h; y += stepY) {
      for (let x = 0; x < w; x += stepX) {
        const idx = (y * w + x) * 4;
        lumSamples.push((imgData[idx] + imgData[idx + 1] + imgData[idx + 2]) / 3);
      }
    }
    lumSamples.sort((a, b) => a - b);
    const whiteRef = lumSamples[Math.floor(lumSamples.length * 0.88)] || 252;
    const whiteThresh = Math.max(232, Math.min(251, whiteRef - 4));

    function isPureWhite(x, y) {
      const idx = (y * w + x) * 4;
      return imgData[idx] >= whiteThresh && imgData[idx + 1] >= whiteThresh && imgData[idx + 2] >= whiteThresh;
    }

    // 1. Tìm rãnh dọc chia cột (hỗ trợ 2 cột chuẩn mobile, hoặc 3-4 cột tablet, hoặc 1 cột)
    const colFrac = new Float32Array(w);
    const ySampleStep = Math.max(4, Math.floor(h / 180));
    const yCount = Math.ceil(h / ySampleStep);
    for (let x = 0; x < w; x++) {
      let wc = 0;
      for (let y = 0; y < h; y += ySampleStep) {
        if (isPureWhite(x, y)) wc++;
      }
      colFrac[x] = wc / yCount;
    }

    // Tìm các rãnh dọc bên trong vùng [18%..82%] chiều rộng
    const vGutters = [];
    let inG = false;
    let gStart = 0;
    const xMinG = Math.floor(w * 0.18);
    const xMaxG = Math.floor(w * 0.82);
    for (let x = xMinG; x <= xMaxG; x++) {
      const isGutter = colFrac[x] <= 0.04;
      if (isGutter && !inG) {
        inG = true;
        gStart = x;
      } else if (!isGutter && inG) {
        if (x - gStart >= Math.max(6, Math.floor(w * 0.008))) {
          vGutters.push(Math.floor((gStart + x) / 2));
        }
        inG = false;
      }
    }

    // Dựng danh sách các cột [x0, x1]
    const colRanges = [];
    const cuts = [0, ...vGutters, w];
    for (let i = 0; i < cuts.length - 1; i++) {
      const c0 = cuts[i];
      const c1 = cuts[i + 1];
      if (c1 - c0 >= Math.max(140, Math.floor(w * 0.2))) {
        colRanges.push([c0, c1]);
      }
    }
    if (!colRanges.length) colRanges.push([0, w]);

    // 2. Trong mỗi cột, tách các thẻ ngang dựa trên vùng trắng đặc trưng của thẻ
    const boxes = [];
    colRanges.forEach(([cx0, cx1], colIdx) => {
      const padX = Math.max(8, Math.floor((cx1 - cx0) * 0.06));
      const sx0 = Math.min(cx1 - 1, cx0 + padX);
      const sx1 = Math.max(sx0 + 1, cx1 - padX);
      const xStep = Math.max(2, Math.floor((sx1 - sx0) / 80));

      const rowIsCard = new Uint8Array(h);
      for (let y = 0; y < h; y++) {
        let wc = 0;
        let tot = 0;
        for (let x = sx0; x < sx1; x += xStep) {
          tot++;
          if (isPureWhite(x, y)) wc++;
        }
        if (tot > 0 && wc / tot >= 0.18) {
          rowIsCard[y] = 1;
        }
      }

      const bands = [];
      let inB = false;
      let bStart = 0;
      for (let y = 0; y < h; y++) {
        if (rowIsCard[y] && !inB) {
          inB = true;
          bStart = y;
        } else if (!rowIsCard[y] && inB) {
          bands.push([bStart, y]);
          inB = false;
        }
      }
      if (inB) bands.push([bStart, h]);

      // Gộp các khe nhỏ bên trong cùng 1 thẻ (<= 12px)
      const merged = [];
      bands.forEach((b) => {
        if (merged.length && b[0] - merged[merged.length - 1][1] <= 12) {
          merged[merged.length - 1][1] = b[1];
        } else {
          merged.push([b[0], b[1]]);
        }
      });

      const minCardH = Math.max(60, Math.floor(h * 0.055));
      merged.forEach(([y0, y1]) => {
        if (y1 - y0 >= minCardH) {
          boxes.push({
            col: colIdx,
            x: Math.max(0, cx0 + 4),
            y: Math.max(0, y0 - 2),
            w: Math.max(40, (cx1 - cx0) - 8),
            h: Math.min(h - Math.max(0, y0 - 2), (y1 - y0) + 4)
          });
        }
      });
    });

    // Sắp xếp theo thứ tự đọc tự nhiên (trên xuống dưới, trái sang phải)
    boxes.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 40) return a.y - b.y;
      return a.x - b.x;
    });
    return boxes;
  }

  function renderCrispOcrCardCanvas(sourceCanvas, box) {
    const pad = 26;
    const scale = Math.min(2.6, Math.max(1.35, 680 / Math.max(1, box.w)));
    const outW = Math.round(box.w * scale) + pad * 2;
    const outH = Math.round(box.h * scale) + pad * 2;
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, box.x, box.y, box.w, box.h, pad, pad, Math.round(box.w * scale), Math.round(box.h * scale));

    // Xử lý tương phản thông minh: giữ cả chữ đen, chữ xám đậm, SỐ XANH LÁ (+154.3%, +22.8%) & SỐ ĐỎ (-61.1%)
    // thành mực đen sắc nét trên nền trắng tinh, đồng thời rửa sạch nền pastel mờ của icon
    const img = ctx.getImageData(0, 0, outW, outH);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Màu xanh lá / đỏ đậm của con số KPI (bão hòa cao, không quá chói sáng) -> ép đậm xuống đen
      const isColoredText = sat >= 42 && lum <= 212;
      const isDarkText = lum <= 198;

      if (isColoredText) {
        const ink = Math.max(0, Math.min(255, Math.round((lum - 85) * 1.15)));
        d[i] = d[i + 1] = d[i + 2] = Math.min(ink, 45);
      } else if (isDarkText) {
        // Kéo giãn tương phản mượt giữ anti-aliasing cho Tesseract
        const v = Math.max(0, Math.min(255, Math.round((lum - 60) * 1.85)));
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        d[i] = d[i + 1] = d[i + 2] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // Cắt riêng dải số lớn ở giữa thẻ KPI (y = 35%..69%, x = 4%..88%) để đọc số to đậm (252, 439, 6,673) bằng PSM 7
  function renderCardValueBandCanvas(sourceCanvas, box) {
    const cropX = Math.max(0, Math.round(box.x + box.w * 0.04));
    const cropY = Math.max(0, Math.round(box.y + box.h * 0.35));
    const cropW = Math.max(20, Math.min(sourceCanvas.width - cropX, Math.round(box.w * 0.84)));
    const cropH = Math.max(16, Math.min(sourceCanvas.height - cropY, Math.round(box.h * 0.34)));

    const pad = 26;
    const scale = Math.min(3.0, Math.max(1.8, 520 / Math.max(1, cropW)));
    const outW = Math.round(cropW * scale) + pad * 2;
    const outH = Math.round(cropH * scale) + pad * 2;

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, pad, pad, Math.round(cropW * scale), Math.round(cropH * scale));

    const img = ctx.getImageData(0, 0, outW, outH);
    const d = img.data;
    let minY = outH;
    let maxY = -1;
    let inkPx = 0;

    for (let y = pad; y < outH - pad; y++) {
      for (let x = pad; x < outW - pad; x++) {
        const i = (y * outW + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const isColored = sat >= 42 && lum <= 212;
        const isDark = lum <= 180;
        if (isColored || isDark) {
          const v = isColored ? 20 : Math.max(0, Math.min(255, Math.round((lum - 55) * 1.9)));
          d[i] = d[i + 1] = d[i + 2] = v;
          if (v < 140) {
            inkPx++;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        } else {
          d[i] = d[i + 1] = d[i + 2] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // Chiều cao mực thực tế trên ảnh gốc (gạch ngang "—" chỉ cao <= 6px, số thật cao >= 16px)
    const origInkH = maxY >= minY ? ((maxY - minY + 1) / scale) : 0;
    const minRealDigitH = Math.max(13, box.h * 0.085);
    const hasTallDigits = inkPx >= 40 && origInkH >= minRealDigitH;

    // Nhận diện hình học dấu trừ "-" đứng đầu dải số (chống Tesseract PSM-7 bỏ sót dấu âm trên -111, -749, -85.2%)
    let hasLeadingMinus = false;
    if (hasTallDigits) {
      const colMinY = new Int32Array(outW).fill(outH);
      const colMaxY = new Int32Array(outW).fill(-1);
      const colCnt = new Int32Array(outW);
      for (let y = pad; y < outH - pad; y++) {
        for (let x = pad; x < outW - pad; x++) {
          if (d[(y * outW + x) * 4] < 140) {
            colCnt[x]++;
            if (y < colMinY[x]) colMinY[x] = y;
            if (y > colMaxY[x]) colMaxY[x] = y;
          }
        }
      }
      const runs = [];
      let inR = false;
      let r0 = 0;
      for (let x = pad; x < outW - pad; x++) {
        if (colCnt[x] > 0 && !inR) { inR = true; r0 = x; }
        else if (colCnt[x] === 0 && inR) { runs.push([r0, x - 1]); inR = false; }
      }
      if (inR) runs.push([r0, outW - pad - 1]);

      if (runs.length >= 2) {
        const stats = runs.map(([x0, x1]) => {
          let mnY = outH;
          let mxY = -1;
          let cnt = 0;
          for (let x = x0; x <= x1; x++) {
            if (colMinY[x] < mnY) mnY = colMinY[x];
            if (colMaxY[x] > mxY) mxY = colMaxY[x];
            cnt += colCnt[x];
          }
          const rw = x1 - x0 + 1;
          const rh = mxY - mnY + 1;
          return { x0, x1, w: rw, minY: mnY, maxY: mxY, h: rh, midY: (mnY + mxY) / 2, fill: cnt / Math.max(1, rw * rh) };
        });
        const first = stats[0];
        const minTallPx = Math.max(16, minRealDigitH * scale * 0.75);
        const restTall = stats.slice(1).filter((s) => s.h >= minTallPx);
        if (restTall.length) {
          const digitTop = Math.min(...restTall.map((s) => s.minY));
          const digitBot = Math.max(...restTall.map((s) => s.maxY));
          const digitH = Math.max(1, digitBot - digitTop + 1);
          const innerH = Math.max(1, outH - pad * 2);
          const gapToNext = stats[1].x0 - first.x1;
          const relMid = (first.midY - digitTop) / digitH;
          hasLeadingMinus = (
            digitH <= innerH * 0.85 &&
            stats[1].h >= digitH * 0.65 &&
            first.w >= digitH * 0.24 &&
            first.w <= digitH * 1.05 &&
            first.h >= 3 &&
            first.h <= digitH * 0.30 &&
            first.w / first.h >= 1.7 &&
            first.fill >= 0.60 &&
            relMid >= 0.28 && relMid <= 0.76 &&
            gapToNext >= 1 && gapToNext <= digitH * 0.95
          );
        }
      }
    }

    return {
      canvas: c,
      hasTallDigits,
      hasLeadingMinus,
      origInkH
    };
  }

  // ---------------- BỘ PHÂN TÍCH SỐ LIỆU KPI & TỰ KIỂM TRA CHÉO ----------------
  function extractFirstPercent(str) {
    const m = String(str || '').match(/([+\-−–—]?\s*\d{1,4}(?:[.,]\d{1,2})?)\s*%/);
    if (!m) return null;
    return parseFormattedNumber(m[1]);
  }

  function extractCardPercent(flat, valTagText) {
    const vt = String(valTagText || '').trim();
    if (vt && /^[+\-−–—]?\s*\d{1,4}(?:[.,]\d{1,2})?\s*%$/.test(vt)) {
      const vp = extractFirstPercent(vt);
      if (vp !== null) return vp;
    }
    const fp = extractFirstPercent(flat);
    if (fp !== null) return fp;
    return vt ? extractFirstPercent(vt) : null;
  }

  function extractBigNumbers(str) {
    const out = [];
    const re = /[+\-−–—]?\d[\d.,]*/g;
    let m;
    while ((m = re.exec(String(str || ''))) !== null) {
      const val = parseFormattedNumber(m[0]);
      if (val !== null) out.push({ raw: m[0], val, index: m.index });
    }
    return out;
  }

  function extractCardPrimaryRevenue(lines) {
    // 1. Đọc giá trị từ dải số lớn giữa thẻ (__VAL__:-111 / __VAL__:252 / __VAL__:5,014 / __VAL__:5,309)
    let tagCandidate = null;
    const valTagLine = lines.find((l) => /^__VAL__:/.test(l));
    if (valTagLine) {
      const rawTag = valTagLine.replace(/^__VAL__:/, '').trim();
      if (rawTag && !rawTag.includes('%')) {
        const cleaned = rawTag.replace(/\s+/g, '');
        const tagNum = parseFormattedNumber(cleaned);
        if (tagNum !== null) {
          tagCandidate = tagNum;
        } else {
          const mTag = cleaned.match(/[+\-−–—]?\d[\d.,]*/);
          if (mTag) {
            const fallbackTagNum = parseFormattedNumber(mTag[0]);
            if (fallbackTagNum !== null) tagCandidate = fallbackTagNum;
          }
        }
      }
    }

    // 2. Đọc dự phòng từ các dòng nội dung chính của thẻ (bỏ dòng 0 tiêu đề & bỏ dòng khoản vay/khung giờ)
    const contentLines = lines.filter((l) => !/^__VAL__:/.test(l));
    const cleanNumLine = (line) => {
      const stripped = String(line || '')
        .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
        .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ')
        .replace(/[+\-−–—]?\d+(?:[.,]\d+)?\s*%/g, ' ')
        .trim();
      if (!stripped) return null;
      // Hỗ trợ số âm (-111, -749, -1,234) và số có dấu phẩy/chấm/khoảng trắng hàng nghìn (VD: "5,014", "5 309", "5,014 tỷ")
      const compactM = stripped.match(/^(?:~|≈)?\s*([+\-−–—]?\s*(?:\d{1,3}(?:[\s.,]\d{3})+|\d+(?:[.,]\d+)?))\s*(t[ỷy]|tr(?:i[ệe]u)?)?$/i);
      if (compactM) {
        const rawNum = compactM[1].replace(/\s+/g, '');
        let val = parseFormattedNumber(rawNum);
        if (val !== null) {
          const unit = stripDiacritics(compactM[2] || '').toLowerCase();
          if (unit.startsWith('ty') && Math.abs(val) > 0 && Math.abs(val) < 100) val = Math.round(val * 1000);
          return val;
        }
      }
      return null;
    };

    let bodyCandidate = null;
    for (let i = 1; i < contentLines.length; i++) {
      const n = stripDiacritics(contentLines[i]).toLowerCase();
      if (n.includes('khoan vay') || n.includes('giai ngan') || n.includes('khung gio')) continue;
      const v = cleanNumLine(contentLines[i]);
      if (v !== null) {
        bodyCandidate = v;
        break;
      }
    }

    if (bodyCandidate === null) {
      const safeText = contentLines
        .slice(1)
        .filter((l) => {
          const n = stripDiacritics(l).toLowerCase();
          return !n.includes('khoan vay') && !n.includes('giai ngan') && !n.includes('khung gio');
        })
        .join(' ')
        .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
        .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ')
        .replace(/[+\-−–—]?\d+(?:[.,]\d+)?\s*%/g, ' ');
      const nums = extractBigNumbers(safeText);
      const big = nums.find((x) => Math.abs(x.val) >= 50) || nums[0];
      if (big) bodyCandidate = big.val;
    }

    // Nếu dải __VAL__ bị OCR đọc thành số lẻ nhỏ (VD: 5.01 thay vì 5,014) hoặc số 1 chữ số trong khi thân thẻ đọc rõ số nguyên >= 500 -> ưu tiên số nguyên ở thân thẻ
    if (tagCandidate !== null) {
      const tagIsFrac = Math.abs(tagCandidate - Math.round(tagCandidate)) >= 0.01;
      const bodyIsBigInt = bodyCandidate !== null && Math.abs(bodyCandidate) >= 500 && Math.abs(bodyCandidate - Math.round(bodyCandidate)) < 0.01;
      if (bodyIsBigInt && (tagIsFrac || Math.abs(tagCandidate) < 100)) {
        return bodyCandidate;
      }
      return tagCandidate;
    }
    return bodyCandidate;
  }

  function parseSingleCardIntoMetrics(rawText, metrics) {
    const text = String(rawText || '').trim();
    if (!text) return;
    const allLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const valTagLine = allLines.find((l) => /^__VAL__:/.test(l)) || '';
    const valTagText = valTagLine ? valTagLine.replace(/^__VAL__:/, '').trim() : '';
    const lines = allLines.filter((l) => !/^__VAL__:/.test(l));
    if (!lines.length) return;
    const flat = lines.join(' ');
    const flatWithVal = valTagText ? `${flat} ${valTagText}` : flat;
    const norm = stripDiacritics(flat).toLowerCase();
    const firstLineNorm = stripDiacritics(lines[0] || '').toLowerCase();

    // Tách ngày chốt / ngày realtime nếu xuất hiện (VD: "tới 26/12", "số trong ngày 27/12", "15:48 27/12", "tới hết ngày 26")
    const timeDateM = flat.match(/(\d{1,2}:\d{2}(?:\s+\d{1,2}\/\d{1,2})?)/);
    const fullDateM = norm.match(/toi\s+(\d{1,2}\/\d{1,2})/);
    const inDayDateM = norm.match(/(?:trong\s*)?ngay\s+(\d{1,2}\/\d{1,2})(?!\/\d{4})/);
    if (fullDateM && !metrics.reportDate) {
      metrics.reportDate = fullDateM[1];
    } else if (inDayDateM && !metrics.reportDate) {
      metrics.reportDate = inDayDateM[1];
    } else if (timeDateM && !metrics.reportDate && /realtime|hom\s*nay|trong\s*ngay|luc\s*\d{1,2}:\d{2}/.test(norm) && !/khung\s*gio/.test(norm)) {
      metrics.reportDate = timeDateM[1];
    } else if (!metrics.reportDate) {
      const dayOnlyM = norm.match(/ngay\s+(\d{1,2})\b(?!\/\d)/);
      if (dayOnlyM) metrics.reportDate = `Ngày ${dayOnlyM[1]}`;
    }

    // 1. DT quy đổi khoản vay (chỉ khớp khi tiêu đề / nội dung là thẻ Khoản vay, không cướp nhầm thẻ DT quy đổi chính)
    const isKhoanVayCard = !norm.includes('du kien') && (
      /khoan\s*v[ao]y/.test(firstLineNorm) ||
      /giai\s*ng[aeo]n/.test(norm) ||
      (/khoan\s*v[ao]y/.test(norm) && !norm.includes('luy ke') && !norm.includes('dt quy doi'))
    );
    if (isKhoanVayCard) {
      const valTagKv = valTagText && !valTagText.includes('%') ? parseFormattedNumber(valTagText.replace(/\s+/g, '')) : null;
      const valLine = lines.find((l, i) => i > 0 && /^[+\-−–—]?\d[\d.,]*$/.test(l.replace(/\s+/g, '')));
      if (valTagKv !== null) {
        metrics.dtKhoanVay = valTagKv;
      } else if (valLine) {
        metrics.dtKhoanVay = parseFormattedNumber(valLine);
      } else {
        const nums = extractBigNumbers(lines.slice(1).join(' '));
        if (nums.length) metrics.dtKhoanVay = nums[0].val;
      }
      const gnM = norm.match(/giai\s*ng[aeo]n\s*(\d[\d.,]*)/);
      if (gnM) metrics.giaiNganKhoanVay = parseFormattedNumber(gnM[1]);
      return;
    }

    // 2. DT quy đổi lũy kế hoặc Realtime (hỗ trợ cả lỗi OCR chữ DT -> BT/OT/D1 hoặc DT QĐ / DT ngày)
    const isDtQuyDoiCard = !norm.includes('du kien') && !norm.includes('lnqd') && !norm.includes('target') && (
      norm.includes('dt quy doi') ||
      /(?:^|\b)(?:dt|bt|ot|d1|doanh\s*thu)\s*(?:q(?:uy)?\s*d|ngay|realtime|thuc)/.test(norm) ||
      norm.includes('quy doi')
    );
    if (isDtQuyDoiCard) {
      const revVal = extractCardPrimaryRevenue(allLines);
      if (revVal !== null && !(metrics.dtQuyDoi !== null && Math.abs(metrics.dtQuyDoi) >= 100 && revVal >= 0 && revVal < 50)) {
        metrics.dtQuyDoi = revVal;
      }
      const kvM = norm.match(/(?:khoan\s*vay(?:\s*qd)?|qd)\s*[:\s]*(\d[\d.,]*)/);
      if (kvM && metrics.dtKhoanVay === null) {
        metrics.dtKhoanVay = parseFormattedNumber(kvM[1]);
      }
      return;
    }

    // 3. DT dự kiến (tháng hoặc ngày: "DT dự kiến ngày • Khung giờ 08:00 - 22:00")
    if (norm.includes('dt du kien') || norm.includes('du kien ngay') || (norm.includes('du kien') && norm.includes('khoan vay')) || (norm.includes('du kien') && norm.includes('khung gio'))) {
      const revVal = extractCardPrimaryRevenue(allLines);
      if (revVal !== null) metrics.dtDuKien = revVal;
      const kvM = norm.match(/qd\s*[:\s]*(\d[\d.,]*)/);
      if (kvM && metrics.dtKhoanVay === null) {
        metrics.dtKhoanVay = parseFormattedNumber(kvM[1]);
      }
      return;
    }

    // 4. % HT target DT (cả Lũy kế & Target ngày Realtime)
    if (norm.includes('target dt') || norm.includes('target ngay') || norm.includes('ht ngay') || (norm.includes('ht') && norm.includes('target') && !norm.includes('lnqd'))) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) metrics.htTargetDtPct = pct;

      const isSameAsPct = (v) => pct !== null && v !== null && (
        Math.abs(v - pct) <= 0.15 ||
        (Math.abs(v - Math.round(v)) >= 0.05 && Math.abs(v - pct) <= 1.2)
      );

      let foundTarget = null;
      // Ưu tiên 1: Quét từ dòng thứ 2 trở đi (bỏ dòng tiêu đề "% HT target DT" để KHÔNG bắt nhầm số % đứng ngay sau chữ "target DT")
      const bodyLines = lines.slice(1);
      for (let i = bodyLines.length - 1; i >= 0; i--) {
        const bNorm = stripDiacritics(bodyLines[i]).toLowerCase()
          .replace(/[+\-−–—]?\d+(?:[.,]\d+)?\s*%/g, ' ');
        const mBody = bNorm.match(/(?:target|targ[ec1l][t1l]?)(?:\s*(?:ngay|dt|qd|thang|thuc))?\s*[:\-]?\s*(\d[\d.,]*)/);
        if (mBody) {
          const val = parseFormattedNumber(mBody[1]);
          if (val !== null && val > 0 && !isSameAsPct(val)) {
            foundTarget = val;
            break;
          }
        }
      }

      // Ưu tiên 2: Nếu OCR gộp chung 1 dòng, lấy lần khớp CUỐI CÙNG không phải tiêu đề "ht target dt ..." và không trùng số %
      if (foundTarget === null) {
        const noPctNorm = norm.replace(/[+\-−–—]?\d+(?:[.,]\d+)?\s*%/g, ' ');
        const reTarget = /(?:target|targ[ec1l][t1l]?)(?:\s*(?:ngay|dt|qd|thang|thuc))?\s*([:\-])?\s*(\d[\d.,]*)/g;
        const candidates = [];
        let tm;
        while ((tm = reTarget.exec(noPctNorm)) !== null) {
          const prefixBefore = noPctNorm.slice(Math.max(0, tm.index - 8), tm.index);
          const hasSep = Boolean(tm[1]);
          const val = parseFormattedNumber(tm[2]);
          if (val !== null && val > 0) {
            candidates.push({ val, hasSep, isTitlePrefix: /\bht\s*$/.test(prefixBefore) && !hasSep });
          }
        }
        const preferred = [...candidates].reverse().find((c) => !c.isTitlePrefix && !isSameAsPct(c.val))
          || [...candidates].reverse().find((c) => c.hasSep && !isSameAsPct(c.val))
          || [...candidates].reverse().find((c) => !c.isTitlePrefix);
        if (preferred) foundTarget = preferred.val;
      }

      // Ưu tiên 3: Nếu OCR mất chữ "Target" ở dòng cuối, lấy số nguyên cuối cùng ở dòng chân thẻ khác với số %
      if (foundTarget === null && bodyLines.length >= 2) {
        const tailText = bodyLines.slice(1).join(' ').replace(/[+\-−–—]?\d+(?:[.,]\d+)?\s*%/g, ' ');
        const tailNums = extractBigNumbers(tailText).filter((x) => x.val > 0 && !isSameAsPct(x.val) && Math.abs(x.val - Math.round(x.val)) < 0.01);
        if (tailNums.length) foundTarget = tailNums[tailNums.length - 1].val;
      }

      if (foundTarget !== null) metrics.targetDt = foundTarget;
      return;
    }

    // 5. TT vs TB 3 tháng
    if (norm.includes('tb 3') || norm.includes('tb3t') || norm.includes('3 thang')) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) metrics.ttTb3tPct = pct;
      const refM = norm.match(/(?:cua\s*so|tb3t)[^0-9]*(\d[\d.,]{2,})/);
      if (refM) {
        metrics.tb3tVal = parseFormattedNumber(refM[1]);
      } else {
        const nums = extractBigNumbers(flat.replace(/[+\-−–—]?\d+(?:[.,]\d+)?\s*%/g, ' '));
        const big = nums.find((x) => x.val >= 100);
        if (big) metrics.tb3tVal = big.val;
      }
      return;
    }

    // 6. SSG lũy kế / SSG hôm nay (VD: "Ngày 27/12/2025: 412 triệu đồng" hoặc "Cùng kỳ 2025: 4,969")
    if (norm.includes('ssg') || norm.includes('cung ky')) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) metrics.ssgPct = pct;
      const ckM = norm.match(/cung\s*ky\s*(20\d{2})?\s*[:\-]?\s*(\d[\d.,]{2,})/);
      const dayCkM = !ckM ? norm.match(/ngay\s*\d{1,2}\/\d{1,2}\/(20\d{2})\s*[:\-]?\s*(\d[\d.,]+)/) : null;
      if (ckM) {
        if (ckM[1]) metrics.cungKyYear = ckM[1];
        metrics.cungKyVal = parseFormattedNumber(ckM[2]);
      } else if (dayCkM) {
        metrics.cungKyYear = dayCkM[1];
        metrics.cungKyVal = parseFormattedNumber(dayCkM[2]);
      }
      return;
    }

    // 7. TLPVTC lũy kế
    if (norm.includes('tlpvtc') || norm.includes('bill') && norm.includes('khach')) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) metrics.tlpvtcPct = pct;
      const bkM = norm.match(/(\d[\d.,]*)\s*bill\s*\/\s*(\d[\d.,]*)\s*khach/);
      if (bkM) {
        metrics.bills = parseFormattedNumber(bkM[1]);
        metrics.customers = parseFormattedNumber(bkM[2]);
      }
      return;
    }

    // 8. Tỷ trọng trả chậm
    if (norm.includes('tra cham') || norm.includes('dt thuc')) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) {
        metrics.traChamPct = pct;
        metrics.traChamNote = 'Tính trên doanh thu thực';
      } else {
        metrics.traChamPct = null;
        metrics.traChamNote = norm.includes('quye') ? 'Tính trên DT thực — cần quyền xem' : 'Chưa có dữ liệu';
      }
      return;
    }

    // 9. % HT LNQĐ
    if (norm.includes('lnqd') || norm.includes('lnq') || (norm.includes('dat') && norm.includes('target'))) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) metrics.htLnqdPct = pct;
      const datM = norm.match(/dat\s*[:\s]*(\d[\d.,]*)/);
      if (datM) metrics.lnqdActual = parseFormattedNumber(datM[1]);
      const tgM = norm.match(/target\s*[:\s]*(\d[\d.,]*)/);
      if (tgM) metrics.lnqdTarget = parseFormattedNumber(tgM[1]);
      return;
    }

    // 10. Tỷ lệ E bill
    if (norm.includes('e bill') || norm.includes('ebill') || norm.includes('e-bill') || (norm.includes('don') && norm.includes('/'))) {
      const pct = extractCardPercent(flat, valTagText);
      if (pct !== null) metrics.ebillPct = pct;
      const ratioM = norm.match(/(\d[\d.,]*)\s*\/\s*(\d[\d.,]*)\s*don/);
      if (ratioM) {
        metrics.ebillCount = parseFormattedNumber(ratioM[1]);
        metrics.ebillTotal = parseFormattedNumber(ratioM[2]);
      }
      const dM = norm.match(/toi\s+(\d{1,2}\/\d{1,2})/);
      if (dM) metrics.reportDate = dM[1];
      return;
    }

    // 11. Combo nhà mới CE + Gia dụng
    if (norm.includes('combo') || (norm.includes('ce') && norm.includes('gd'))) {
      const cntM = norm.match(/(\d[\d.,]*)\s*combo/);
      if (cntM) metrics.comboCount = parseFormattedNumber(cntM[1]);
      const projM = norm.match(/du\s*kien\s*[:\s]*(\d[\d.,]*)/);
      if (projM) metrics.comboProjected = parseFormattedNumber(projM[1]);
      const pctM = flat.match(/([+-]?\s*\d{1,3}(?:[.,]\d{1,2})?)\s*%/);
      if (pctM) {
        let val = parseFormattedNumber(pctM[1]);
        if (val !== null) {
          // Nếu có ký hiệu tam giác giảm (▼ / v) mà OCR mất dấu trừ
          if ((/[▼▾v]/i.test(flat.slice(0, pctM.index + 2)) || norm.includes('-')) && val > 0) {
            // Sẽ được cross-check chính xác theo comboCount vs comboPrevCount bên dưới
          }
          metrics.comboGrowthPct = val;
        }
      }
      const prevM = norm.match(/so\s*([0-9]{1,2}\s*[-–—]\s*[0-9]{1,2}\/[0-9]{1,2})\s*[:\s]*(\d[\d.,]*)/);
      if (prevM) {
        metrics.comboPrevLabel = prevM[1].replace(/\s+/g, '');
        metrics.comboPrevCount = parseFormattedNumber(prevM[2]);
      } else {
        const prevSimple = norm.match(/:\s*(\d{1,4})\b/);
        if (prevSimple) metrics.comboPrevCount = parseFormattedNumber(prevSimple[1]);
      }
      const ceM = norm.match(/\bce\s*[:\s]*(\d+)/);
      const gdM = norm.match(/\bgd\s*[:\s]*(\d+)/);
      if (ceM) metrics.comboCE = parseFormattedNumber(ceM[1]);
      if (gdM) metrics.comboGD = parseFormattedNumber(gdM[1]);
    }
  }

  function repairDecimalIfNeeded(parsedPct, expectedPct) {
    if (expectedPct === null || !Number.isFinite(expectedPct)) return parsedPct;
    if (parsedPct === null || !Number.isFinite(parsedPct)) {
      return Math.round(expectedPct * 10) / 10;
    }
    // Nếu OCR bỏ sót dấu chấm thập phân (VD: 1543 thay vì 154.3, hoặc 92 thay vì 9.2, hoặc -852 thay vì -85.2)
    if (Math.abs(parsedPct / 10 - expectedPct) <= 1.2 && Math.abs(parsedPct - expectedPct) > 8) {
      return Math.round((parsedPct / 10) * 10) / 10;
    }
    // Nếu OCR mất dấu âm (VD: +61.1 thay vì -61.1 hoặc +85.2 thay vì -85.2 khi thực tế âm)
    if (expectedPct < 0 && parsedPct > 0 && Math.abs(-parsedPct - expectedPct) <= 2.5) {
      return -parsedPct;
    }
    // Nếu OCR vừa mất dấu âm vừa mất dấu chấm thập phân (VD: 852 thay vì -85.2)
    if (expectedPct < 0 && parsedPct > 0 && Math.abs(-(parsedPct / 10) - expectedPct) <= 2.5 && Math.abs(parsedPct - expectedPct) > 8) {
      return -Math.round((parsedPct / 10) * 10) / 10;
    }
    return parsedPct;
  }

  function cleanStoreNameLabel(rawName) {
    const s = String(rawName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!s) return 'SIÊU THỊ ĐIỆN MÁY XANH';
    const chars = Array.from(s);
    const ascii = chars
      .map((ch) => (ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()[0] || ' '))
      .join('');
    const cutPatterns = [
      /(?:\s*[-–—·•|]\s*|\s+)luoi\b/,
      /(?:\s*[-–—·•|]\s*|\s+)\d+\s*chuong\s*trinh\b/,
      /(?:\s*[-–—·•|]\s*|\s+)chuong\s*trinh\s+thuc\s*hien\b/,
      /(?:\s*[-–—·•|]\s*|\s+)(?:thuc\s*hien\s+target|hang\s+vung)\b/
    ];
    let cutIdx = chars.length;
    cutPatterns.forEach((re) => {
      const m = re.exec(ascii);
      if (m && m.index < cutIdx) cutIdx = m.index;
    });
    const cleaned = chars.slice(0, cutIdx).join('').replace(/[-–—·•|,:\s]+$/g, '').trim();
    return (cleaned || 'SIÊU THỊ ĐIỆN MÁY XANH').toLocaleUpperCase('vi-VN');
  }

  function selfHealMetrics(raw) {
    const period = raw && raw.period === 'realtime' ? 'realtime' : 'cumulative';
    const m = {
      period,
      storeName: cleanStoreNameLabel(raw.storeName),
      reportDate: String(raw.reportDate || '').trim(),
      dtQuyDoi: numOrNull(raw.dtQuyDoi),
      dtKhoanVay: numOrNull(raw.dtKhoanVay),
      giaiNganKhoanVay: numOrNull(raw.giaiNganKhoanVay),
      dtDuKien: numOrNull(raw.dtDuKien),
      htTargetDtPct: numOrNull(raw.htTargetDtPct),
      targetDt: numOrNull(raw.targetDt),
      origTargetDt: (numOrNull(raw.origTargetDt) !== null && numOrNull(raw.origTargetDt) > 0)
        ? numOrNull(raw.origTargetDt)
        : ((numOrNull(raw.targetDt) !== null && numOrNull(raw.targetDt) > 0) ? numOrNull(raw.targetDt) : null),
      ttTb3tPct: numOrNull(raw.ttTb3tPct),
      tb3tVal: numOrNull(raw.tb3tVal),
      ssgPct: numOrNull(raw.ssgPct),
      cungKyVal: numOrNull(raw.cungKyVal),
      cungKyYear: String(raw.cungKyYear || '2025').trim(),
      tlpvtcPct: numOrNull(raw.tlpvtcPct),
      bills: numOrNull(raw.bills),
      customers: numOrNull(raw.customers),
      traChamPct: numOrNull(raw.traChamPct),
      traChamNote: String(raw.traChamNote || 'Tính trên DT thực — cần quyền xem').trim(),
      htLnqdPct: numOrNull(raw.htLnqdPct),
      lnqdActual: numOrNull(raw.lnqdActual),
      lnqdTarget: numOrNull(raw.lnqdTarget),
      ebillPct: numOrNull(raw.ebillPct),
      ebillCount: numOrNull(raw.ebillCount),
      ebillTotal: numOrNull(raw.ebillTotal),
      comboCount: numOrNull(raw.comboCount),
      comboProjected: numOrNull(raw.comboProjected),
      comboGrowthPct: numOrNull(raw.comboGrowthPct),
      comboPrevLabel: String(raw.comboPrevLabel || 'kỳ trước').trim(),
      comboPrevCount: numOrNull(raw.comboPrevCount),
      comboCE: numOrNull(raw.comboCE),
      comboGD: numOrNull(raw.comboGD),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr')
    };

    // Tự khôi phục & kiểm tra chéo đồng thuận cho DT quy đổi & DT dự kiến (hỗ trợ số âm, chống hiểu nhầm 5,014 tỷ -> 5 tr hay 5,309 tỷ -> 5 tr)
    if (m.sourceMode !== 'edited' && m.sourceMode !== 'target_adjusted') {
      let repDay = 0;
      let repDaysInMonth = 30;
      if (m.period !== 'realtime' && m.reportDate) {
        const nowD = new Date();
        const dmM = String(m.reportDate).match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
        const dayOnlyM = !dmM ? String(m.reportDate).match(/(\d{1,2})/) : null;
        const dVal = dmM ? Number(dmM[1]) : (dayOnlyM ? Number(dayOnlyM[1]) : 0);
        const moVal = dmM ? Number(dmM[2]) : (nowD.getMonth() + 1);
        const dim = (moVal >= 1 && moVal <= 12) ? new Date(nowD.getFullYear(), moVal, 0).getDate() : 30;
        if (dVal >= 1 && dVal <= dim) {
          repDay = dVal;
          repDaysInMonth = dim;
        }
      }

      const estTarget = (m.period === 'realtime' && m.targetDt !== null && m.targetDt > 0 && m.htTargetDtPct !== null && Math.abs(m.htTargetDtPct) <= 600)
        ? Math.round(m.targetDt * (m.htTargetDtPct / 100))
        : null;
      const estTb3t = (m.tb3tVal !== null && m.tb3tVal > 0 && m.ttTb3tPct !== null && Math.abs(m.ttTb3tPct) <= 400)
        ? Math.round(m.tb3tVal * (1 + m.ttTb3tPct / 100))
        : null;
      const estSsg = (m.cungKyVal !== null && m.cungKyVal > 0 && m.ssgPct !== null && Math.abs(m.ssgPct) <= 400)
        ? Math.round(m.cungKyVal * (1 + m.ssgPct / 100))
        : null;

      // Bước 1: Đồng thuận độc lập từ TB3T & SSG (không bị ảnh hưởng nếu DT dự kiến bị đọc nhầm nhỏ như 5.309 -> 5)
      let tbSsgConsensus = null;
      if (estTb3t !== null && estSsg !== null && (estTb3t < 0) === (estSsg < 0)) {
        const denom = Math.max(1, Math.abs(estTb3t), Math.abs(estSsg));
        if (Math.abs(estTb3t - estSsg) <= Math.max(3, denom * 0.05)) {
          tbSsgConsensus = Math.round((estTb3t + estSsg) / 2);
        }
      }
      if (tbSsgConsensus !== null) {
        if (m.dtQuyDoi !== null && m.dtQuyDoi > 0 && m.dtQuyDoi < 100 && Math.abs(m.dtQuyDoi - Math.round(m.dtQuyDoi)) >= 0.0005 &&
            tbSsgConsensus >= 1000 && Math.abs(m.dtQuyDoi * 1000 - tbSsgConsensus) / tbSsgConsensus <= 0.06) {
          // Chống lỗi dấu phẩy hàng nghìn bị hiểu thành thập phân (VD: 5.014 -> 5,014 tỷ = 5014 tr)
          m.dtQuyDoi = Math.round(m.dtQuyDoi * 1000);
        } else if (m.dtQuyDoi === null || Math.abs(m.dtQuyDoi - tbSsgConsensus) / Math.max(1, Math.abs(tbSsgConsensus)) > 0.30) {
          if (m.dtQuyDoi !== null && (m.dtQuyDoi < 0) !== (tbSsgConsensus < 0) &&
              Math.abs(Math.abs(m.dtQuyDoi) - Math.abs(tbSsgConsensus)) <= Math.max(3, Math.abs(tbSsgConsensus) * 0.05)) {
            m.dtQuyDoi = -m.dtQuyDoi;
          } else {
            m.dtQuyDoi = tbSsgConsensus;
          }
        }
      }

      // Bước 2: Kiểm tra chéo & khôi phục DT dự kiến tháng (VD: 5.309 -> 5,309 tỷ = 5309 tr, hoặc đọc nhầm số khoản vay "5")
      if (m.period !== 'realtime') {
        const estDkTarget = (m.targetDt !== null && m.targetDt >= 100 && m.htTargetDtPct !== null && m.htTargetDtPct >= 5 && m.htTargetDtPct <= 600)
          ? Math.round(m.targetDt * (m.htTargetDtPct / 100))
          : null;
        const qdAnchor = tbSsgConsensus || (m.dtQuyDoi !== null && m.dtQuyDoi >= 100 ? m.dtQuyDoi : null);
        const estDkFromQd = (qdAnchor !== null && repDay >= 1 && repDay <= repDaysInMonth)
          ? Math.round(qdAnchor * (repDaysInMonth / repDay))
          : null;
        const dkAgree = Boolean(
          estDkTarget !== null && estDkFromQd !== null &&
          Math.abs(estDkTarget - estDkFromQd) / Math.max(1, estDkTarget) <= 0.14
        );
        const dkRef = dkAgree
          ? estDkTarget
          : ((estDkTarget !== null && (qdAnchor === null || estDkTarget >= qdAnchor * 0.90)) ? estDkTarget : estDkFromQd);

        if (dkRef !== null && dkRef >= 100) {
          if (m.dtDuKien !== null && m.dtDuKien > 0 && m.dtDuKien < 100 && Math.abs(m.dtDuKien - Math.round(m.dtDuKien)) >= 0.0005 &&
              dkRef >= 1000 && Math.abs(m.dtDuKien * 1000 - dkRef) / dkRef <= 0.08) {
            m.dtDuKien = Math.round(m.dtDuKien * 1000);
          } else if (m.dtDuKien === null) {
            m.dtDuKien = dkRef;
          } else if (dkAgree && Math.abs(m.dtDuKien - estDkTarget) / Math.max(1, estDkTarget) > 0.25) {
            m.dtDuKien = estDkTarget;
          } else if (qdAnchor !== null && m.dtDuKien < qdAnchor * 0.85 && dkRef >= qdAnchor * 0.90) {
            m.dtDuKien = dkRef;
          }
        }
      }

      // Bước 3: Kiểm tra đồng thuận đầy đủ cho DT quy đổi (kèm ước lượng từ DT dự kiến đã chuẩn hóa)
      let estProj = null;
      if (m.period !== 'realtime' && m.dtDuKien !== null && m.dtDuKien !== 0 && repDay >= 1 && repDay <= repDaysInMonth) {
        estProj = Math.round(m.dtDuKien * (repDay / repDaysInMonth));
      }

      const validEst = (v) => {
        if (v === null || !Number.isFinite(v)) return false;
        if (m.dtDuKien !== null) {
          if (m.dtDuKien > 0 && v > m.dtDuKien * 1.12) return false;
          if (m.dtDuKien < 0 && v < m.dtDuKien * 1.12) return false;
          if (m.period !== 'realtime' && ((m.dtDuKien > 0 && v < 0) || (m.dtDuKien < 0 && v > 0))) return false;
        }
        return true;
      };
      const pool = [estTarget, estTb3t, estSsg, estProj].filter(validEst);

      // Tìm nhóm đồng thuận (>= 2 nguồn độc lập cùng dấu, lệch nhau <= 5% hoặc <= 3 triệu)
      let consensus = null;
      let bestClusterSize = 0;
      for (let i = 0; i < pool.length; i++) {
        const cluster = pool.filter((v) => {
          if (v === 0 && pool[i] === 0) return true;
          if ((v < 0) !== (pool[i] < 0)) return false;
          const denom = Math.max(1, Math.abs(v), Math.abs(pool[i]));
          return Math.abs(v - pool[i]) <= Math.max(3, denom * 0.05);
        });
        if (cluster.length >= 2 && cluster.length > bestClusterSize) {
          bestClusterSize = cluster.length;
          consensus = Math.round(cluster.reduce((a, b) => a + b, 0) / cluster.length);
        }
      }

      if (m.dtQuyDoi === null) {
        if (consensus !== null) m.dtQuyDoi = consensus;
        else if (validEst(estTarget)) m.dtQuyDoi = estTarget;
        else if (validEst(estProj)) m.dtQuyDoi = estProj;
        else if (validEst(estTb3t)) m.dtQuyDoi = estTb3t;
        else if (validEst(estSsg)) m.dtQuyDoi = estSsg;
      } else if (consensus !== null) {
        const signMismatch = (m.dtQuyDoi < 0) !== (consensus < 0) && Math.abs(consensus) >= 5;
        const absCons = Math.max(1, Math.abs(consensus));
        const relDiff = Math.abs(m.dtQuyDoi - consensus) / absCons;
        if (m.dtQuyDoi > 0 && m.dtQuyDoi < 100 && Math.abs(m.dtQuyDoi - Math.round(m.dtQuyDoi)) >= 0.0005 &&
            consensus >= 1000 && Math.abs(m.dtQuyDoi * 1000 - consensus) / consensus <= 0.06) {
          m.dtQuyDoi = Math.round(m.dtQuyDoi * 1000);
        } else if (signMismatch && Math.abs(Math.abs(m.dtQuyDoi) - Math.abs(consensus)) <= Math.max(3, absCons * 0.05)) {
          // OCR đọc đúng chữ số nhưng rớt dấu âm (VD: "111" vs đồng thuận "-111") -> khôi phục dấu âm, giữ nguyên chữ số chính xác!
          m.dtQuyDoi = -m.dtQuyDoi;
        } else if (signMismatch || relDiff > 0.30) {
          // Nếu OCR đọc lệch hẳn > 30% so với >= 2 công thức độc lập đồng thuận (VD: icon "8" vs đồng thuận "252") -> tự sửa!
          m.dtQuyDoi = consensus;
        }
      }
    }

    // Tự kiểm tra chéo & khôi phục Target DT khi OCR bắt nhầm số % ở tiêu đề (VD: 151.7 -> 152 thay vì 4,896) hoặc mất chữ số hàng nghìn
    if (m.sourceMode !== 'edited' && m.sourceMode !== 'target_adjusted') {
      const refRevForTarget = m.period === 'realtime'
        ? (m.dtQuyDoi !== null ? m.dtQuyDoi : m.dtDuKien)
        : m.dtDuKien;
      const refRevConsistent = m.period === 'realtime'
        ? (refRevForTarget !== null && refRevForTarget > 0)
        : (refRevForTarget !== null && refRevForTarget > 0 && (m.dtQuyDoi === null || m.dtQuyDoi <= 0 || refRevForTarget >= m.dtQuyDoi * 0.85));
      if (refRevConsistent && m.htTargetDtPct !== null && m.htTargetDtPct >= 5 && m.htTargetDtPct <= 600) {
        const impliedTarget = Math.round(refRevForTarget / (m.htTargetDtPct / 100));
        const minSaneTarget = m.period === 'realtime' ? 10 : 100;
        const impliedSane = m.period === 'realtime'
          ? (impliedTarget >= minSaneTarget)
          : (impliedTarget >= minSaneTarget && (m.dtQuyDoi === null || m.dtQuyDoi <= 0 || impliedTarget >= m.dtQuyDoi * 0.12));

        if (impliedSane) {
          const oldTarget = m.targetDt;
          if (oldTarget === null || oldTarget <= 0) {
            m.targetDt = impliedTarget;
            if (m.origTargetDt === null || m.origTargetDt <= 0) m.origTargetDt = impliedTarget;
          } else {
            const rawExpPct = (refRevForTarget / oldTarget) * 100;
            const isPctDecimalTypo = Math.abs(m.htTargetDtPct / 10 - rawExpPct) <= 2.5 && Math.abs(m.htTargetDtPct - rawExpPct) > 8;
            const targetRelErr = Math.abs(oldTarget - impliedTarget) / Math.max(1, impliedTarget);
            const pctMatchesTarget = Math.abs(oldTarget - m.htTargetDtPct) <= 1.2 || Math.abs(oldTarget - Math.round(m.htTargetDtPct)) <= 0.5;
            const hasDecimalFraction = Math.abs(oldTarget - Math.round(oldTarget)) >= 0.05;
            const isClearlyCorruptedTarget = !isPctDecimalTypo && (
              (pctMatchesTarget && targetRelErr > 0.08) ||
              (hasDecimalFraction && targetRelErr > 0.05) ||
              (targetRelErr > 0.15)
            );
            if (isClearlyCorruptedTarget) {
              m.targetDt = impliedTarget;
              if (m.origTargetDt === null || m.origTargetDt <= 0 || Math.abs(m.origTargetDt - oldTarget) < 0.6) {
                m.origTargetDt = impliedTarget;
              }
            }
          }
        }
      }
    }

    // Tự kiểm tra chéo & sửa lỗi dấu chấm / dấu âm từ OCR
    if (m.period === 'realtime') {
      const rtNum = m.dtQuyDoi !== null ? m.dtQuyDoi : m.dtDuKien;
      if (rtNum !== null && m.targetDt !== null && m.targetDt > 0) {
        const exp = (rtNum / m.targetDt) * 100;
        m.htTargetDtPct = m.htTargetDtPct === null ? Math.round(exp * 10) / 10 : repairDecimalIfNeeded(m.htTargetDtPct, exp);
      }
    } else if (m.dtDuKien !== null && m.targetDt !== null && m.targetDt > 0) {
      const exp = (m.dtDuKien / m.targetDt) * 100;
      m.htTargetDtPct = repairDecimalIfNeeded(m.htTargetDtPct, exp);
    }
    if (m.lnqdActual !== null && m.lnqdTarget !== null && m.lnqdTarget > 0) {
      const exp = (m.lnqdActual / m.lnqdTarget) * 100;
      m.htLnqdPct = repairDecimalIfNeeded(m.htLnqdPct, exp);
    }
    if (m.dtQuyDoi !== null && m.tb3tVal !== null && m.tb3tVal > 0) {
      const exp = ((m.dtQuyDoi - m.tb3tVal) / m.tb3tVal) * 100;
      m.ttTb3tPct = repairDecimalIfNeeded(m.ttTb3tPct, exp);
    }
    if (m.dtQuyDoi !== null && m.cungKyVal !== null && m.cungKyVal > 0) {
      const exp = ((m.dtQuyDoi - m.cungKyVal) / m.cungKyVal) * 100;
      m.ssgPct = repairDecimalIfNeeded(m.ssgPct, exp);
    }
    if (m.bills !== null && m.customers !== null && m.customers > 0) {
      const exp = (m.bills / m.customers) * 100;
      m.tlpvtcPct = repairDecimalIfNeeded(m.tlpvtcPct, exp);
    }
    if (m.ebillCount !== null && m.ebillTotal !== null && m.ebillTotal > 0) {
      const exp = (m.ebillCount / m.ebillTotal) * 100;
      m.ebillPct = repairDecimalIfNeeded(m.ebillPct, exp);
    }
    if (m.comboCount === null && m.comboCE !== null && m.comboGD !== null) {
      m.comboCount = m.comboCE + m.comboGD;
    }
    if (m.comboCount !== null && m.comboPrevCount !== null && m.comboPrevCount > 0) {
      const exp = ((m.comboCount - m.comboPrevCount) / m.comboPrevCount) * 100;
      m.comboGrowthPct = repairDecimalIfNeeded(m.comboGrowthPct, exp);
    }
    return m;
  }

  function parseSucKhoeCardsText(cardTexts, existingStoreName = '', preferredPeriod = '', lockPeriod = false) {
    const list = Array.isArray(cardTexts) ? cardTexts : [cardTexts];
    const allNorm = stripDiacritics(list.join(' ')).toLowerCase();
    // Nếu người dùng đang đứng rõ ở tab Lũy kế hoặc Realtime (lockPeriod = true),
    // luôn lưu đúng vào tab đang chọn — không tự nhảy nhầm giữa Lũy kế và Realtime do nhiễu OCR.
    let detectedPeriod = null;
    let finalPeriod;
    if (lockPeriod && preferredPeriod) {
      finalPeriod = normStorePeriod(preferredPeriod);
      detectedPeriod = finalPeriod;
    } else {
      // Chú ý: "TB3T cùng cửa sổ" xuất hiện ở CẢ màn hình Realtime nên không xếp vào dấu hiệu Lũy kế!
      // Đồng thời KHÔNG để các từ chung như "hôm nay" / "trong ngày" ghi đè ảnh Lũy kế đang có rõ chữ "lũy kế" / "dự kiến tháng".
      const hasStrongRtCue = /realtime|so\s*trong\s*ngay|du\s*kien\s*ngay|target\s*ngay|\bht\s*ngay\b|ssg\s*hom\s*nay|tlpvtc\s*hom\s*nay|khung\s*gio\s*\d{1,2}:\d{2}/.test(allNorm);
      const hasWeakRtCue = /hom\s*nay|trong\s*ngay/.test(allNorm);
      const hasCumCue = /luy\s*ke|du\s*kien\s*thang|cung\s*ky\s*20\d{2}|toi\s+\d{1,2}\/\d{1,2}/.test(allNorm);
      if (hasStrongRtCue && !hasCumCue) detectedPeriod = 'realtime';
      else if (hasCumCue && !hasStrongRtCue) detectedPeriod = 'cumulative';
      else if (!hasCumCue && hasWeakRtCue) detectedPeriod = 'realtime';
      finalPeriod = detectedPeriod || normStorePeriod(preferredPeriod || skState.storePeriod);
    }

    const draft = {
      period: finalPeriod,
      storeName: existingStoreName || 'SIÊU THỊ ĐIỆN MÁY XANH',
      reportDate: '',
      dtQuyDoi: null,
      dtKhoanVay: null,
      giaiNganKhoanVay: null,
      dtDuKien: null,
      htTargetDtPct: null,
      targetDt: null,
      ttTb3tPct: null,
      tb3tVal: null,
      ssgPct: null,
      cungKyVal: null,
      cungKyYear: '2025',
      tlpvtcPct: null,
      bills: null,
      customers: null,
      traChamPct: null,
      traChamNote: 'Tính trên DT thực — cần quyền xem',
      htLnqdPct: null,
      lnqdActual: null,
      lnqdTarget: null,
      ebillPct: null,
      ebillCount: null,
      ebillTotal: null,
      comboCount: null,
      comboProjected: null,
      comboGrowthPct: null,
      comboPrevLabel: 'kỳ trước',
      comboPrevCount: null,
      comboCE: null,
      comboGD: null,
      updatedAt: Date.now(),
      sourceMode: 'ocr'
    };

    (cardTexts || []).forEach((txt) => parseSingleCardIntoMetrics(txt, draft));
    const healed = selfHealMetrics(draft);
    if (detectedPeriod) healed._detectedPeriod = detectedPeriod;
    return healed;
  }

  // ---------------- TÍNH ĐIỂM SỨC KHOẺ & TỰ SINH NHẬN XÉT QUẢN TRỊ ----------------
  function computeHealthAnalysis(m) {
    let weightedSum = 0;
    let weightTotal = 0;
    let passCount = 0;
    let warnCount = 0;
    let riskCount = 0;
    let neutralCount = 0;

    function addScore(weight, score, bucket) {
      weightedSum += weight * Math.max(0, Math.min(100, score));
      weightTotal += weight;
      if (bucket === 'pass') passCount++;
      else if (bucket === 'warn') warnCount++;
      else if (bucket === 'risk') riskCount++;
    }

    // 1. % HT Target DT (trọng số 30%)
    if (m.htTargetDtPct !== null) {
      const s = m.htTargetDtPct >= 115 ? 100 : (m.htTargetDtPct >= 100 ? 88 + ((m.htTargetDtPct - 100) / 15) * 12 : Math.max(20, m.htTargetDtPct * 0.85));
      addScore(30, s, m.htTargetDtPct >= 100 ? 'pass' : (m.htTargetDtPct >= 88 ? 'warn' : 'risk'));
    } else neutralCount++;

    // 2. % HT LNQĐ (trọng số 25%)
    if (m.htLnqdPct !== null) {
      const s = m.htLnqdPct >= 110 ? 100 : (m.htLnqdPct >= 100 ? 88 + ((m.htLnqdPct - 100) / 10) * 12 : Math.max(20, m.htLnqdPct * 0.85));
      addScore(25, s, m.htLnqdPct >= 100 ? 'pass' : (m.htLnqdPct >= 90 ? 'warn' : 'risk'));
    } else neutralCount++;

    // 3. TT vs TB 3 tháng (trọng số 15%)
    if (m.ttTb3tPct !== null) {
      const s = m.ttTb3tPct >= 15 ? 100 : (m.ttTb3tPct >= 0 ? 78 + (m.ttTb3tPct / 15) * 22 : Math.max(20, 75 + m.ttTb3tPct * 1.8));
      addScore(15, s, m.ttTb3tPct >= 0 ? 'pass' : (m.ttTb3tPct >= -10 ? 'warn' : 'risk'));
    } else neutralCount++;

    // 4. SSG lũy kế (trọng số 15%)
    if (m.ssgPct !== null) {
      const s = m.ssgPct >= 15 ? 100 : (m.ssgPct >= 0 ? 78 + (m.ssgPct / 15) * 22 : Math.max(20, 75 + m.ssgPct * 1.8));
      addScore(15, s, m.ssgPct >= 0 ? 'pass' : (m.ssgPct >= -10 ? 'warn' : 'risk'));
    } else neutralCount++;

    // 5. Combo nhà mới (trọng số 8%)
    if (m.comboGrowthPct !== null) {
      const s = m.comboGrowthPct >= 0 ? 95 : Math.max(25, 78 + m.comboGrowthPct * 0.85);
      addScore(8, s, m.comboGrowthPct >= 0 ? 'pass' : (m.comboGrowthPct >= -20 ? 'warn' : 'risk'));
    } else if (m.comboCount !== null) {
      addScore(8, m.comboCount >= 10 ? 90 : 65, m.comboCount >= 10 ? 'pass' : 'warn');
    } else neutralCount++;

    // 6. TLPVTC & E-Bill (trọng số 7%)
    if (m.tlpvtcPct !== null) {
      const s = m.tlpvtcPct >= 12 ? 95 : (m.tlpvtcPct >= 8 ? 82 : 65);
      addScore(4, s, m.tlpvtcPct >= 10 ? 'pass' : 'warn');
    } else neutralCount++;

    if (m.ebillPct !== null) {
      const s = m.ebillPct >= 15 ? 95 : (m.ebillPct >= 5 ? 72 : 55);
      addScore(3, s, m.ebillPct >= 10 ? 'pass' : 'warn');
    } else neutralCount++;

    if (m.traChamPct === null) neutralCount++;

    const score = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : 0;
    let grade = 'TRUNG BÌNH';
    let gradeClass = 'is-warn';
    let gaugeColor = '#f59e0b';
    if (score >= 85) {
      grade = 'SỨC KHOẺ RẤT TỐT';
      gradeClass = 'is-excellent';
      gaugeColor = '#22c55e';
    } else if (score >= 70) {
      grade = 'SỨC KHOẺ TỐT';
      gradeClass = 'is-good';
      gaugeColor = '#38bdf8';
    } else if (score < 55) {
      grade = 'CẦN BÁO ĐỘNG';
      gradeClass = 'is-alert';
      gaugeColor = '#ef4444';
    }

    const avgBillVal = (m.dtQuyDoi !== null && m.bills !== null && m.bills > 0)
      ? m.dtQuyDoi / m.bills
      : null;

    const isRtAnalysis = m.period === 'realtime';
    const dtRefTarget = isRtAnalysis ? (m.dtQuyDoi !== null ? m.dtQuyDoi : m.dtDuKien) : m.dtDuKien;
    const dtDiffTarget = (dtRefTarget !== null && m.targetDt !== null) ? dtRefTarget - m.targetDt : null;
    const lnqdDiffTarget = (m.lnqdActual !== null && m.lnqdTarget !== null) ? m.lnqdActual - m.lnqdTarget : null;
    const dtDiffTb3t = (m.dtQuyDoi !== null && m.tb3tVal !== null) ? m.dtQuyDoi - m.tb3tVal : null;
    const dtDiffCungKy = (m.dtQuyDoi !== null && m.cungKyVal !== null) ? m.dtQuyDoi - m.cungKyVal : null;

    // Sinh nhận xét tự động sát thực tế
    const insights = [];

    if (m.htTargetDtPct !== null) {
      if (m.htTargetDtPct >= 100) {
        const diffTxt = dtDiffTarget !== null ? ` (vượt <strong>${fmtSignedRev(dtDiffTarget)}</strong> so với ${isRtAnalysis ? 'target ngày' : 'target'} ${fmtRev(m.targetDt)})` : '';
        const projTail = (isRtAnalysis && m.dtDuKien !== null) ? ` — dự kiến cả ngày <strong>${fmtRev(m.dtDuKien)}</strong>` : '';
        insights.push({
          type: 'is-good',
          icon: '🚀',
          html: `<strong>Doanh thu vượt chỉ tiêu:</strong> ${isRtAnalysis ? 'DT thực hiện trong ngày' : 'DT dự kiến'} đạt <strong>${fmtRev(dtRefTarget)}</strong> (<strong>${fmtDec(m.htTargetDtPct)}%</strong> ${isRtAnalysis ? 'target ngày' : 'target'})${diffTxt}${projTail}.`
        });
      } else {
        const gapTxt = dtDiffTarget !== null ? ` (còn thiếu <strong>${fmtRev(Math.abs(dtDiffTarget))}</strong>)` : '';
        insights.push({
          type: 'is-risk',
          icon: '⚠️',
          html: `<strong>Doanh thu chưa đạt target:</strong> ${isRtAnalysis ? 'DT trong ngày' : 'DT dự kiến'} mới đạt <strong>${fmtDec(m.htTargetDtPct)}%</strong>${gapTxt}, cần tăng tốc doanh số${isRtAnalysis ? ' trong khung giờ còn lại' : ' những ngày cuối kỳ'}.`
        });
      }
    }

    if (m.htLnqdPct !== null) {
      const diffTxt = lnqdDiffTarget !== null
        ? (lnqdDiffTarget >= 0 ? ` (vượt <strong>+${fmtInt(lnqdDiffTarget)}</strong>)` : ` (thiếu <strong>${fmtInt(Math.abs(lnqdDiffTarget))}</strong>)`)
        : '';
      insights.push({
        type: m.htLnqdPct >= 100 ? 'is-good' : 'is-warn',
        icon: m.htLnqdPct >= 100 ? '💰' : '📉',
        html: `<strong>Lợi nhuận quy đổi (LNQĐ):</strong> Đạt <strong>${fmtInt(m.lnqdActual)} / ${fmtInt(m.lnqdTarget)}</strong> (<strong>${fmtDec(m.htLnqdPct)}%</strong> target)${diffTxt}.`
      });
    }

    if (m.ttTb3tPct !== null || m.ssgPct !== null) {
      const parts = [];
      if (m.ttTb3tPct !== null) parts.push(`<strong>${fmtSignedPct(m.ttTb3tPct)}</strong> vs TB 3 tháng${dtDiffTb3t !== null ? ` (${fmtSignedRev(dtDiffTb3t)})` : ''}`);
      if (m.ssgPct !== null) parts.push(`SSG <strong>${fmtSignedPct(m.ssgPct)}</strong> so cùng kỳ ${escapeHtml(m.cungKyYear || 'năm trước')}${dtDiffCungKy !== null ? ` (${fmtSignedRev(dtDiffCungKy)})` : ''}`);
      const isUp = (m.ttTb3tPct === null || m.ttTb3tPct >= 0) && (m.ssgPct === null || m.ssgPct >= 0);
      insights.push({
        type: isUp ? 'is-good' : 'is-warn',
        icon: isUp ? '📈' : '📊',
        html: `<strong>Động lực tăng trưởng:</strong> ${parts.join(' • ')}.`
      });
    }

    if (m.comboCount !== null) {
      if (m.comboGrowthPct !== null && m.comboGrowthPct < -15) {
        const ceGd = (m.comboCE !== null || m.comboGD !== null) ? ` (CE: ${fmtInt(m.comboCE)} • GD: ${fmtInt(m.comboGD)})` : '';
        insights.push({
          type: 'is-risk',
          icon: '🎯',
          html: `<strong>Điểm nghẽn — Combo nhà mới:</strong> Đạt <strong>${fmtInt(m.comboCount)} combo</strong> (dự kiến ${fmtInt(m.comboProjected)}), giảm mạnh <strong>${fmtSignedPct(m.comboGrowthPct)}</strong> so kỳ ${escapeHtml(m.comboPrevLabel)} (${fmtInt(m.comboPrevCount)} combo)${ceGd}. Cần đẩy mạnh tư vấn gói combo CE + Gia dụng.`
        });
      } else {
        insights.push({
          type: 'is-info',
          icon: '🏠',
          html: `<strong>Combo nhà mới CE + GD:</strong> Đạt <strong>${fmtInt(m.comboCount)} combo</strong> (dự kiến ${fmtInt(m.comboProjected)}) — CE ${fmtInt(m.comboCE)} • GD ${fmtInt(m.comboGD)}.`
        });
      }
    }

    if (m.tlpvtcPct !== null || m.ebillPct !== null) {
      const ops = [];
      if (m.tlpvtcPct !== null) {
        ops.push(`TLPVTC <strong>${fmtDec(m.tlpvtcPct)}%</strong> (${fmtInt(m.bills)} bill / ${fmtInt(m.customers)} khách${avgBillVal !== null ? `, TB <strong>${fmtDec(avgBillVal, 2)} tr/bill</strong>` : ''})`);
      }
      if (m.ebillPct !== null) {
        ops.push(`E-bill <strong>${fmtDec(m.ebillPct)}%</strong> (${fmtInt(m.ebillCount)}/${fmtInt(m.ebillTotal)} đơn)`);
      }
      insights.push({
        type: 'is-info',
        icon: '🛒',
        html: `<strong>Hiệu suất phục vụ & vận hành:</strong> ${ops.join(' • ')}.`
      });
    }

    const summaryLine = score >= 85
      ? `Siêu thị đang vận hành vượt trội ở các chỉ tiêu doanh thu & lợi nhuận${riskCount > 0 ? `, cần tập trung cải thiện ${riskCount} điểm nghẽn đang đỏ` : ''}.`
      : (score >= 70
          ? `Tình hình kinh doanh ổn định${warnCount + riskCount > 0 ? `, lưu ý bám sát ${warnCount + riskCount} chỉ tiêu còn dư địa tăng trưởng` : ''}.`
          : `Cần rà soát gấp các chỉ tiêu doanh thu, lợi nhuận và chuyển đổi khách hàng.`);

    return {
      score,
      grade,
      gradeClass,
      gaugeColor,
      passCount,
      warnCount,
      riskCount,
      neutralCount,
      avgBillVal,
      dtDiffTarget,
      lnqdDiffTarget,
      dtDiffTb3t,
      dtDiffCungKy,
      insights,
      summaryLine
    };
  }

  // ---------------- NẠP TESSERACT.JS V5 & CHẠY OCR TRÊN ẢNH TẢI LÊN ----------------
  function loadExternalScript(src, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      let settled = false;
      const done = (ok, err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve();
        else {
          try { if (s.parentNode) s.parentNode.removeChild(s); } catch (e) { }
          reject(err);
        }
      };
      const timer = setTimeout(() => done(false, new Error('Hết thời gian tải bộ đọc chữ OCR: ' + src)), timeoutMs);
      s.src = src;
      s.async = true;
      s.onload = () => done(true);
      s.onerror = () => done(false, new Error('Không tải được thư viện OCR: ' + src));
      document.head.appendChild(s);
    });
  }

  async function ensureTesseractLoaded() {
    if (typeof window !== 'undefined' && window.Tesseract) return window.Tesseract;
    if (skTesseractPromise) return skTesseractPromise;
    skTesseractPromise = (async () => {
      let lastErr = null;
      for (let i = 0; i < SK_TESSERACT_URLS.length; i++) {
        try {
          await loadExternalScript(SK_TESSERACT_URLS[i]);
          if (window.Tesseract) return window.Tesseract;
        } catch (err) {
          lastErr = err;
        }
      }
      skTesseractPromise = null;
      throw lastErr || new Error('Không thể tải bộ đọc chữ OCR (vui lòng kiểm tra mạng).');
    })();
    return skTesseractPromise;
  }

  function setProgressUI(visible, text, pct) {
    const box = document.getElementById('skProgressBox');
    const lbl = document.getElementById('skProgressLabel');
    const pctEl = document.getElementById('skProgressPct');
    const fill = document.getElementById('skProgressFill');
    if (!box) return;
    box.classList.toggle('is-visible', Boolean(visible));
    if (lbl && text !== undefined) lbl.textContent = text;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (fill) fill.style.width = `${clamped}%`;
  }

  function fileToImageElement(file) {
    const loadViaDataUrl = () => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const img = new Image();
        img.onerror = () => reject(new Error('Không giải mã được định dạng ảnh (nếu là file HEIC/Live Photo, hãy chụp màn hình hoặc dùng ảnh JPG/PNG).'));
        img.onload = () => {
          if (!img.naturalWidth || !img.naturalHeight) {
            reject(new Error('Tệp ảnh rỗng hoặc không hợp lệ.'));
            return;
          }
          resolve({ img, dataUrl, revoke: null });
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });

    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return new Promise((resolve, reject) => {
        let objUrl = '';
        try {
          objUrl = URL.createObjectURL(file);
        } catch (e) {
          loadViaDataUrl().then(resolve, reject);
          return;
        }
        const img = new Image();
        const cleanup = () => {
          try { URL.revokeObjectURL(objUrl); } catch (e) { }
        };
        img.onload = () => {
          if (!img.naturalWidth || !img.naturalHeight) {
            cleanup();
            loadViaDataUrl().then(resolve, reject);
            return;
          }
          resolve({ img, dataUrl: '', revoke: cleanup });
        };
        img.onerror = () => {
          cleanup();
          loadViaDataUrl().then(resolve, reject);
        };
        img.src = objUrl;
      });
    }
    return loadViaDataUrl();
  }

  function getSessionContext() {
    return {
      storeCode: skState.storeCode || '',
      epoch: skState.sessionEpoch || 0
    };
  }

  function isSessionCurrent(ctx) {
    if (!ctx || !ctx.storeCode) return false;
    return skState.storeCode === ctx.storeCode && skState.sessionEpoch === ctx.epoch;
  }

  function isAnyScanning() {
    if (skState.scanning) return true;
    try {
      const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
      if (nvMod && typeof nvMod.isScanning === 'function' && nvMod.isScanning()) return true;
      const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
      if (tdnvMod && typeof tdnvMod.isScanning === 'function' && tdnvMod.isScanning()) return true;
      const tgMod = typeof window !== 'undefined' ? window.SucKhoeTraGopModule : null;
      if (tgMod && typeof tgMod.isScanning === 'function' && tgMod.isScanning()) return true;
    } catch (e) { }
    return false;
  }

  async function analyzeUploadedImageFile(file, forcedMode = 'auto') {
    if (!file) return;
    if (skState.scanning) {
      showSkToast('⏳ Đang phân tích ảnh trước đó, vui lòng đợi xong rồi thêm tiếp...', 'info');
      return;
    }
    const lockedStorePeriod = normStorePeriod(skState.storePeriod);
    const sessionCtx = getSessionContext();
    skState.scanning = true;
    setProgressUI(true, 'Đang nạp ảnh & nhận diện loại báo cáo...', 8);

    let revokeObjUrl = null;
    try {
      const loaded = await fileToImageElement(file);
      if (sessionCtx.storeCode && !isSessionCurrent(sessionCtx)) return;
      const img = loaded.img;
      revokeObjUrl = loaded.revoke;

      // Vẽ ảnh gốc ra canvas (giới hạn <= 6.5MP để tránh tràn bộ nhớ Canvas trên iOS Safari / Zalo WebView)
      const srcCanvas = document.createElement('canvas');
      const maxW = 1600;
      const maxPixels = 6500000;
      let scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
      const estPixels = (img.naturalWidth * scale) * (img.naturalHeight * scale);
      if (estPixels > maxPixels) {
        scale *= Math.sqrt(maxPixels / estPixels);
      }
      srcCanvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      srcCanvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      sctx.drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

      let dataUrl = loaded.dataUrl || '';
      if (!dataUrl) {
        try {
          dataUrl = srcCanvas.toDataURL('image/jpeg', 0.86);
        } catch (e) {
          dataUrl = '';
        }
      }

      // 1. Phân tích trước bố cục lưới thẻ KPI & bảng BC Thi đua Siêu thị
      // Lưu ý: Khung tải ảnh của Tab 1 (Sức Khoẻ Siêu Thị · Lũy kế) CHỈ xử lý Chỉ số KPI & BC Thi Đua Siêu Thị,
      // KHÔNG tự động nhảy sang Tab 2 (Sức Khoẻ Nhân Viên) để tránh nhận nhầm ảnh KPI/Thi đua của các siêu thị có độ phân giải khác.
      const kpiBoxesPre = forcedMode === 'auto' ? detectKpiCardBoxes(srcCanvas) : [];
      const kpiColsPre = new Set(kpiBoxesPre.map((b) => b.col)).size;
      const looksLikeMultiColKpiGrid = kpiColsPre >= 2 && kpiBoxesPre.length >= 6;
      const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
      let isContest = false;
      if (tdMod) {
        try {
          if (forcedMode === 'contest') {
            isContest = true;
          } else if (forcedMode === 'auto' && typeof tdMod.detectContestTableGeometry === 'function') {
            const tdGeom = tdMod.detectContestTableGeometry(srcCanvas);
            const matchContest = tdGeom.rows.length >= 4 && tdGeom.coloredBarRows >= 3;
            isContest = matchContest && (!looksLikeMultiColKpiGrid || tdGeom.layout === 'realtime_grid' || tdGeom.layout === 'cumulative_grid' || tdGeom.layout === 'grid_5col_bar');
          } else if (forcedMode === 'auto' && typeof tdMod.isContestTableImage === 'function') {
            isContest = !looksLikeMultiColKpiGrid && tdMod.isContestTableImage(srcCanvas);
          }
        } catch (clsErr) {
          console.warn('detectContestTableGeometry check error:', clsErr);
        }
      }

      // Riêng tab REALTIME (nằm ngay trong Tab 1 Sức Khoẻ Siêu Thị): hỗ trợ thêm ảnh Bảng Doanh thu Nhân viên Realtime
      // Chỉ nhận diện khi ảnh KHÔNG phải lưới thẻ KPI và KHÔNG phải bảng BC Thi đua.
      if (lockedStorePeriod === 'realtime' && forcedMode === 'auto' && !looksLikeMultiColKpiGrid && !isContest) {
        const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
        let isStaffRevRt = false;
        try {
          isStaffRevRt = Boolean(
            nvMod &&
            typeof nvMod.isStaffRevenueTableImage === 'function' &&
            typeof nvMod.analyzeRealtimeStaffCanvas === 'function' &&
            nvMod.isStaffRevenueTableImage(srcCanvas)
          );
        } catch (clsErr) {
          console.warn('isStaffRevenueTableImage check error:', clsErr);
        }
        if (isStaffRevRt) {
          const parsedRtStaff = await nvMod.analyzeRealtimeStaffCanvas(srcCanvas, dataUrl, {
            ensureTesseract: ensureTesseractLoaded,
            sessionCtx,
            onProgress: (msg, pct) => setProgressUI(true, msg, pct)
          });
          if (sessionCtx.storeCode && !isSessionCurrent(sessionCtx)) {
            setProgressUI(false, '', 0);
            return;
          }
          renderDashboard();
          const synced = await syncActiveStoreToCloud(['realtimeStaffHealth'], sessionCtx.storeCode);
          setProgressUI(false, '', 100);
          const cnt = parsedRtStaff && parsedRtStaff.items ? parsedRtStaff.items.length : 0;
          showSkToast(
            synced
              ? `Phân tích xong Bảng Doanh thu Nhân viên ⚡ REALTIME (${cnt} NV) & đã đồng bộ mọi thiết bị!`
              : `Phân tích xong Bảng Doanh thu Nhân viên ⚡ REALTIME (${cnt} NV) — đang chờ mạng để đồng bộ Cloud...`,
            synced ? 'success' : 'info'
          );
          return;
        }
      }

      if (isContest) {
        const parsedContest = await tdMod.analyzeContestImageCanvas(srcCanvas, dataUrl, {
          ensureTesseract: ensureTesseractLoaded,
          preferredPeriod: lockedStorePeriod,
          lockPeriod: true,
          sessionCtx,
          onProgress: (msg, pct) => setProgressUI(true, msg, pct)
        });
        if (sessionCtx.storeCode && !isSessionCurrent(sessionCtx)) {
          setProgressUI(false, '', 0);
          return;
        }
        const targetPeriod = lockedStorePeriod;
        if (tdMod && typeof tdMod.setPeriod === 'function' && tdMod.getPeriod && tdMod.getPeriod() !== targetPeriod) {
          tdMod.setPeriod(targetPeriod);
        }
        if (parsedContest && tdMod && typeof tdMod.setContest === 'function') {
          const withTargetOv = applyTargetOverrideToContest(parsedContest, targetPeriod);
          if (withTargetOv && withTargetOv !== parsedContest) {
            tdMod.setContest(withTargetOv, targetPeriod);
          }
        }
        if (parsedContest && skState.customStoreName) {
          parsedContest.storePath = skState.customStoreName;
          if (tdMod && typeof tdMod.setContest === 'function') {
            tdMod.setContest(parsedContest, targetPeriod);
          }
        }
        const curMetrics = getActiveMetrics(targetPeriod);
        let updatedStoreName = false;
        if (parsedContest && parsedContest.storePath && curMetrics && !skState.customStoreName && (!curMetrics.storeName || curMetrics.storeName.startsWith('SIÊU THỊ '))) {
          curMetrics.storeName = cleanStoreNameLabel(parsedContest.storePath);
          updatedStoreName = true;
        }
        const contestKey = targetPeriod === 'realtime' ? 'realtimeContest' : 'contest';
        const syncKeys = [contestKey];
        if (updatedStoreName) syncKeys.push(targetPeriod === 'realtime' ? 'realtimeCurrent' : 'current');
        renderDashboard();
        const synced = await syncActiveStoreToCloud(syncKeys, sessionCtx.storeCode);
        setProgressUI(false, '', 100);
        const cnt = parsedContest && parsedContest.items ? parsedContest.items.length : 0;
        const pTag = targetPeriod === 'realtime' ? '⚡ REALTIME' : '📊 LŨY KẾ';
        showSkToast(
          synced
            ? `Phân tích xong bảng BC Thi đua ${pTag} (${cnt} chương trình) & đã đồng bộ mọi thiết bị!`
            : `Đã lưu bảng BC Thi đua ${pTag} (${cnt} CT) trên máy — mạng chậm/lỗi nên chưa đồng bộ Cloud (sẽ tự thử lại).`,
          synced ? 'success' : 'info'
        );
        return;
      }

      skState.sourceImageUrl = dataUrl;
      const boxes = kpiBoxesPre.length ? kpiBoxesPre : detectKpiCardBoxes(srcCanvas);
      setProgressUI(true, `Đã tách ${boxes.length} ô KPI • Đang khởi tạo bộ đọc OCR...`, 18);

      const Tesseract = await ensureTesseractLoaded();
      let worker = null;
      let workerNum = null;
      try {
        worker = await Tesseract.createWorker('vie+eng', 1, {
          logger: (m) => {
            if (m && m.status === 'loading language traineddata' && typeof m.progress === 'number') {
              setProgressUI(true, 'Đang tải gói ngôn ngữ Tiếng Việt (lần đầu ~3 giây)...', 18 + Math.round(m.progress * 14));
            }
          }
        });
      } catch (langErr) {
        worker = await Tesseract.createWorker('eng');
      }
      if (worker && typeof worker.setParameters === 'function') {
        try { await worker.setParameters({ tessedit_pageseg_mode: '6' }); } catch (e) { }
      }
      try {
        workerNum = await Tesseract.createWorker('eng');
        if (workerNum && typeof workerNum.setParameters === 'function') {
          await workerNum.setParameters({
            tessedit_pageseg_mode: '7',
            tessedit_char_whitelist: '0123456789.,+-% '
          });
        }
      } catch (e) {
        workerNum = null;
      }

      const cardTexts = [];
      try {
        const targets = boxes.length >= 3
          ? boxes
          : [{ col: 0, x: 0, y: 0, w: srcCanvas.width, h: srcCanvas.height }];

        for (let i = 0; i < targets.length; i++) {
          const pct = 32 + Math.round(((i + 0.5) / targets.length) * 62);
          setProgressUI(true, `Đang đọc chỉ số ô ${i + 1}/${targets.length}...`, pct);
          const cardCanvas = renderCrispOcrCardCanvas(srcCanvas, targets[i]);
          const res = await worker.recognize(cardCanvas);
          let txt = (res && res.data && res.data.text) ? res.data.text.trim() : '';

          // Quét riêng dải số to đậm giữa thẻ (PSM 7) để KHÔNG BAO GIỜ bị rớt số ngắn (VD: 252, 439, 6,673)
          if (workerNum && boxes.length >= 3) {
            const normTxt = stripDiacritics(txt).toLowerCase();
            if (!normTxt.includes('combo')) {
              const valBand = renderCardValueBandCanvas(srcCanvas, targets[i]);
              if (valBand.hasTallDigits) {
                try {
                  const vRes = await workerNum.recognize(valBand.canvas);
                  let vStr = (vRes && vRes.data && vRes.data.text) ? vRes.data.text.replace(/\s+/g, ' ').trim() : '';
                  if (vStr && /\d/.test(vStr)) {
                    if (valBand.hasLeadingMinus) {
                      if (/^[.,]\s*\d/.test(vStr)) vStr = `-${vStr.replace(/^[.,]\s*/, '')}`;
                      else if (!/^[+\-−–—]/.test(vStr)) vStr = `-${vStr}`;
                    }
                    txt = txt ? `${txt}\n__VAL__:${vStr}` : `__VAL__:${vStr}`;
                  }
                } catch (e) { }
              }
            }
          }
          if (txt) cardTexts.push(txt);
        }
      } finally {
        if (worker && typeof worker.terminate === 'function') {
          try { await worker.terminate(); } catch (e) { }
        }
        if (workerNum && typeof workerNum.terminate === 'function') {
          try { await workerNum.terminate(); } catch (e) { }
        }
      }

      if (sessionCtx.storeCode && !isSessionCurrent(sessionCtx)) {
        setProgressUI(false, '', 0);
        return;
      }
      setProgressUI(true, 'Đang kiểm tra chéo & dựng Dashboard phân tích...', 97);
      skState.rawOcrCards = cardTexts;
      const defaultStoreTitle = skState.storeCode ? `SIÊU THỊ ${skState.storeCode}` : 'SIÊU THỊ ĐIỆN MÁY XANH';
      const prevAny = getActiveMetrics() || skState.current || skState.realtimeCurrent;
      const existingStore = skState.customStoreName || (prevAny && prevAny.storeName) || defaultStoreTitle;
      const parsed = parseSucKhoeCardsText(cardTexts, existingStore, lockedStorePeriod, true);
      const targetPeriod = lockedStorePeriod;
      delete parsed._detectedPeriod;
      parsed.period = targetPeriod;
      setActiveMetrics(parsed, targetPeriod);
      skState.activeSavedId = null;
      renderDashboard();
      const kpiSyncKey = targetPeriod === 'realtime' ? 'realtimeCurrent' : 'current';
      const synced = await syncActiveStoreToCloud([kpiSyncKey], sessionCtx.storeCode);
      setProgressUI(false, '', 100);

      // Đếm số chỉ tiêu đọc được để thông báo rõ ràng
      const recognizedCount = [
        parsed.dtQuyDoi, parsed.dtKhoanVay, parsed.dtDuKien, parsed.htTargetDtPct,
        parsed.ttTb3tPct, parsed.ssgPct, parsed.tlpvtcPct, parsed.htLnqdPct,
        parsed.ebillPct, parsed.comboCount
      ].filter((v) => v !== null).length;
      const pTag = targetPeriod === 'realtime' ? '⚡ REALTIME' : '📊 LŨY KẾ';

      if (recognizedCount >= 4) {
        showSkToast(
          synced
            ? `Phân tích xong ${recognizedCount} chỉ số (${pTag}) & đã đồng bộ mã ST ${skState.storeCode}!`
            : `Đã đọc ${recognizedCount} chỉ số (${pTag}) trên máy — chưa đồng bộ được Cloud (sẽ tự đẩy lại khi có mạng).`,
          synced ? 'success' : 'info'
        );
      } else {
        showSkToast(
          synced
            ? `Đọc được ${recognizedCount} chỉ số (${pTag}) & đã đồng bộ. Bạn có thể thử ảnh rõ nét hơn.`
            : `Đọc được ${recognizedCount} chỉ số (${pTag}) trên máy (chưa đồng bộ được Cloud).`,
          'info'
        );
      }
    } catch (err) {
      setProgressUI(false, '', 0);
      showSkToast('Lỗi phân tích ảnh: ' + (err && err.message ? err.message : err), 'error');
    } finally {
      if (typeof revokeObjUrl === 'function') {
        try { revokeObjUrl(); } catch (e) { }
      }
      skState.scanning = false;
    }
  }

  // ---------------- DỰNG BIỂU ĐỒ SVG & DASHBOARD HTML ----------------
  function buildRevenueBarChartSvg(m) {
    const isRt = m && m.period === 'realtime';
    const items = [
      { label: isRt ? 'Target ngày' : 'Target DT', val: m.targetDt, color: '#94a3b8' },
      { label: `Cùng kỳ ${m.cungKyYear || ''}`.trim(), val: m.cungKyVal, color: '#64748b' },
      { label: 'TB 3 tháng', val: m.tb3tVal, color: '#38bdf8' },
      { label: isRt ? 'DT Realtime' : 'DT Lũy kế', val: m.dtQuyDoi, color: '#1d4ed8' },
      { label: isRt ? 'DK ngày' : 'DT Dự kiến', val: m.dtDuKien, color: '#16a34a' }
    ].filter((it) => it.val !== null && Number.isFinite(Number(it.val)));

    if (!items.length) {
      return `<div style="padding:36px 12px;text-align:center;color:#64748b;font-size:0.84rem;">Chưa có số liệu doanh thu để vẽ biểu đồ.</div>`;
    }

    const svgW = 540;
    const hasNeg = items.some((i) => i.val < 0);
    const svgH = hasNeg ? 264 : 248;
    const padTop = 34;
    const padBottom = hasNeg ? 54 : 42;
    const padX = 22;
    const chartH = svgH - padTop - padBottom;
    const rawMax = Math.max(...items.map((i) => i.val), 0);
    const rawMin = Math.min(...items.map((i) => i.val), 0);
    const posMax = rawMax > 0 ? rawMax * 1.14 : (hasNeg ? 0 : 1);
    const negMin = rawMin < 0 ? rawMin * 1.14 : 0;
    const span = Math.max(1, posMax - negMin);
    const zeroY = Math.round(padTop + (posMax / span) * chartH);
    const slotW = (svgW - padX * 2) / items.length;
    const barW = Math.min(58, Math.round(slotW * 0.56));

    // Đường chuẩn Target (nếu có) — chỉ vẽ đường nét đứt thanh mảnh, nhãn nằm gọn trong header chống đè cột
    let targetLineHtml = '';
    if (m.targetDt !== null && m.targetDt > 0) {
      const ty = Math.round(zeroY - (m.targetDt / span) * chartH);
      targetLineHtml = `<line x1="${padX}" y1="${ty}" x2="${svgW - padX}" y2="${ty}" stroke="#ef4444" stroke-width="1.8" stroke-dasharray="6 4" />`;
    }

    const gridHtml = [0, 0.25, 0.5, 0.75, 1].map((frac) => {
      const y = Math.round(padTop + chartH * (1 - frac));
      return `<line x1="${padX}" y1="${y}" x2="${svgW - padX}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />`;
    }).join('');

    const zeroAxisHtml = hasNeg
      ? `<line x1="${padX}" y1="${zeroY}" x2="${svgW - padX}" y2="${zeroY}" stroke="#94a3b8" stroke-width="1.5" />`
      : '';

    const barsHtml = items.map((it, idx) => {
      const cx = Math.round(padX + slotW * idx + slotW / 2);
      const isNeg = it.val < 0;
      const bh = it.val === 0 ? 4 : Math.max(8, Math.round((Math.abs(it.val) / span) * chartH));
      const bx = Math.round(cx - barW / 2);
      const by = isNeg ? zeroY : Math.round(zeroY - bh);
      const fillCol = isNeg ? '#dc2626' : it.color;
      const valY = isNeg ? (by + bh + 15) : (by - 8);
      const valColor = isNeg ? '#dc2626' : '#0f172a';
      return `
        <rect x="${bx}" y="${by}" width="${barW}" height="${bh}" rx="8" fill="${fillCol}" />
        <text x="${cx}" y="${valY}" text-anchor="middle" fill="${valColor}" font-size="13" font-weight="700">${fmtInt(it.val)}</text>
        <text x="${cx}" y="${svgH - 16}" text-anchor="middle" fill="#334155" font-size="11.5" font-weight="700">${escapeHtml(it.label)}</text>`;
    }).join('');

    return `
      <svg viewBox="0 0 ${svgW} ${svgH}" class="sk-bar-svg" role="img" aria-label="Biểu đồ so sánh doanh thu">
        ${gridHtml}
        ${zeroAxisHtml}
        ${barsHtml}
        ${targetLineHtml}
      </svg>`;
  }

  function buildHorizontalBarsHtml(m) {
    const rows = [
      {
        name: '% Hoàn thành Target Doanh thu',
        val: m.htTargetDtPct,
        display: m.htTargetDtPct !== null ? `${fmtDec(m.htTargetDtPct)}%` : '—',
        barPct: m.htTargetDtPct !== null ? Math.min(100, Math.max(4, (m.htTargetDtPct / 160) * 100)) : 0,
        tone: m.htTargetDtPct === null ? 'is-muted' : (m.htTargetDtPct >= 100 ? 'is-green' : (m.htTargetDtPct >= 88 ? 'is-amber' : 'is-red'))
      },
      {
        name: '% Hoàn thành Lợi nhuận QĐ (LNQĐ)',
        val: m.htLnqdPct,
        display: m.htLnqdPct !== null ? `${fmtDec(m.htLnqdPct)}%` : '—',
        barPct: m.htLnqdPct !== null ? Math.min(100, Math.max(4, (m.htLnqdPct / 160) * 100)) : 0,
        tone: m.htLnqdPct === null ? 'is-muted' : (m.htLnqdPct >= 100 ? 'is-green' : (m.htLnqdPct >= 90 ? 'is-amber' : 'is-red'))
      },
      {
        name: 'Tăng trưởng vs TB 3 tháng',
        val: m.ttTb3tPct,
        display: fmtSignedPct(m.ttTb3tPct),
        barPct: m.ttTb3tPct !== null ? Math.min(100, Math.max(8, Math.abs(m.ttTb3tPct) * 2.2)) : 0,
        tone: m.ttTb3tPct === null ? 'is-muted' : (m.ttTb3tPct >= 0 ? 'is-green' : 'is-red')
      },
      {
        name: `${m && m.period === 'realtime' ? 'SSG Ngày' : 'SSG Lũy kế'} (so cùng kỳ ${m.cungKyYear || 'năm trước'})`,
        val: m.ssgPct,
        display: fmtSignedPct(m.ssgPct),
        barPct: m.ssgPct !== null ? Math.min(100, Math.max(8, Math.abs(m.ssgPct) * 2.2)) : 0,
        tone: m.ssgPct === null ? 'is-muted' : (m.ssgPct >= 0 ? 'is-green' : 'is-red')
      },
      {
        name: `Combo nhà mới (so ${m.comboPrevLabel || 'kỳ trước'})`,
        val: m.comboGrowthPct,
        display: fmtSignedPct(m.comboGrowthPct),
        barPct: m.comboGrowthPct !== null ? Math.min(100, Math.max(8, Math.min(100, Math.abs(m.comboGrowthPct)))) : 0,
        tone: m.comboGrowthPct === null ? 'is-muted' : (m.comboGrowthPct >= 0 ? 'is-green' : (m.comboGrowthPct >= -20 ? 'is-amber' : 'is-red'))
      }
    ];

    return `<div class="sk-hbar-list">${rows.map((r) => `
      <div class="sk-hbar-item">
        <div class="sk-hbar-meta">
          <span class="sk-hbar-name">${escapeHtml(r.name)}</span>
          <span class="sk-hbar-val ${r.tone}">${escapeHtml(r.display)}</span>
        </div>
        <div class="sk-hbar-track">
          <div class="sk-hbar-fill ${r.tone === 'is-muted' ? 'is-blue' : r.tone}" style="width:${r.barPct.toFixed(1)}%;"></div>
        </div>
      </div>`).join('')}</div>`;
  }

  function renderHistoryBar() {
    const bar = document.getElementById('skHistoryBar');
    const host = document.getElementById('skHistoryChips');
    if (!bar || !host) return;
    if (!skState.savedReports.length) {
      bar.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }
    bar.classList.add('is-visible');
    host.innerHTML = skState.savedReports.slice(0, 12).map((rep) => {
      const active = skState.activeSavedId === rep.id;
      const kpi = rep.current || rep;
      const lbl = `${kpi.reportDate || 'Báo cáo'} • ${kpi.htTargetDtPct !== null && kpi.htTargetDtPct !== undefined ? fmtDec(kpi.htTargetDtPct) + '%' : (rep.contest ? `${rep.contest.items.length} CT` : fmtInt(kpi.dtQuyDoi) + 'tr')}`;
      return `<span class="sk-history-chip-wrap">
        <button type="button" class="sk-history-chip${active ? ' is-active' : ''}" data-sk-load-saved="${escapeHtml(rep.id)}">${escapeHtml(lbl)}</button>
        <button type="button" class="sk-history-del" data-sk-del-saved="${escapeHtml(rep.id)}" title="Xóa mốc lịch sử này">&times;</button>
      </span>`;
    }).join('');

    host.querySelectorAll('[data-sk-load-saved]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sk-load-saved');
        const found = skState.savedReports.find((x) => x.id === id);
        if (!found) return;
        const kpiData = found.current !== undefined ? found.current : found;
        skState.current = kpiData ? selfHealMetrics({ ...kpiData, period: 'cumulative' }) : null;
        if (found.realtimeCurrent !== undefined) {
          skState.realtimeCurrent = found.realtimeCurrent ? selfHealMetrics({ ...found.realtimeCurrent, period: 'realtime' }) : null;
        }
        skState.activeSavedId = found.id;
        if (window.SucKhoeThiDuaModule) {
          if (found.contest) window.SucKhoeThiDuaModule.setContest(found.contest, 'cumulative');
          else if (typeof window.SucKhoeThiDuaModule.clearContest === 'function') window.SucKhoeThiDuaModule.clearContest('cumulative');
          if (found.realtimeContest !== undefined) {
            if (found.realtimeContest) window.SucKhoeThiDuaModule.setContest(found.realtimeContest, 'realtime');
            else if (typeof window.SucKhoeThiDuaModule.clearContest === 'function') window.SucKhoeThiDuaModule.clearContest('realtime');
          }
        }
        if (window.SucKhoeNhanVienModule) {
          if (found.staffHealth) window.SucKhoeNhanVienModule.setData(found.staffHealth);
          else if (typeof window.SucKhoeNhanVienModule.clearData === 'function') window.SucKhoeNhanVienModule.clearData();
          if (found.realtimeStaffHealth !== undefined) {
            if (found.realtimeStaffHealth && typeof window.SucKhoeNhanVienModule.setRealtimeData === 'function') {
              window.SucKhoeNhanVienModule.setRealtimeData(found.realtimeStaffHealth);
            } else if (typeof window.SucKhoeNhanVienModule.clearRealtimeData === 'function') {
              window.SucKhoeNhanVienModule.clearRealtimeData();
            }
          }
        }
        if (window.SucKhoeThiDuaNhanVienModule) {
          if (found.staffContest) window.SucKhoeThiDuaNhanVienModule.setData(found.staffContest);
          else if (typeof window.SucKhoeThiDuaNhanVienModule.clearData === 'function') window.SucKhoeThiDuaNhanVienModule.clearData();
        }
        if (window.SucKhoeTraGopModule && found.staffInstallment !== undefined) {
          if (found.staffInstallment) window.SucKhoeTraGopModule.setData(found.staffInstallment);
          else if (typeof window.SucKhoeTraGopModule.clearData === 'function') window.SucKhoeTraGopModule.clearData();
        }
        renderDashboard();
      });
    });

    host.querySelectorAll('[data-sk-del-saved]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-sk-del-saved');
        skState.savedReports = skState.savedReports.filter((x) => x.id !== id);
        if (skState.activeSavedId === id) skState.activeSavedId = null;
        renderHistoryBar();
        await syncActiveStoreToCloud(['reports']);
        showSkToast('Đã xóa mốc lịch sử.', 'info');
      });
    });
  }

  const SK_SUBTAB_STORAGE_KEY = 'PHANCA_SUCKHOE_SUBTAB_V1';
  const SK_PERIOD_STORAGE_KEY = 'PHANCA_SUCKHOE_PERIOD_V1';
  const SK_STAFF_DTQD_DEFAULT_LABEL = 'DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ (TỚI 26/12) · DT QUY ĐỔI';
  const SK_STAFF_THIDUA_DEFAULT_LABEL = 'BC THI ĐUA NHÂN VIÊN · THÁNG 12/2026 · LŨY KẾ';

  function updateStaffSectionBar() {
    const upTitleDt = document.getElementById('skNvUploadTitle');
    const upTitleTd = document.getElementById('skTdNvUploadTitle');

    if (upTitleTd) {
      const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
      const nvData = (nvMod && typeof nvMod.getData === 'function') ? nvMod.getData() : null;
      const dtTitle = (nvData && nvData.title)
        ? String(nvData.title).replace(/^\s*1\.\s*/, '').trim()
        : SK_STAFF_DTQD_DEFAULT_LABEL;
      if (upTitleDt) upTitleDt.textContent = `1. ${dtTitle}`;

      const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
      const tdnvData = (tdnvMod && typeof tdnvMod.getData === 'function') ? tdnvMod.getData() : null;
      const tdTitle = (tdnvData && tdnvData.title)
        ? String(tdnvData.title).replace(/^\s*2\.\s*/, '').trim()
        : SK_STAFF_THIDUA_DEFAULT_LABEL;
      upTitleTd.textContent = `2. ${tdTitle}`;
    } else if (upTitleDt) {
      upTitleDt.textContent = 'NHẬP DỮ LIỆU ẢNH · SỨC KHOẺ & THI ĐUA NHÂN VIÊN';
    }
    syncMobileNavUi();
  }

  function setStaffSection(secName, shouldScroll = false) {
    updateStaffSectionBar();
    if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.render === 'function') {
      window.SucKhoeNhanVienModule.render();
    }
    if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.render === 'function') {
      window.SucKhoeThiDuaNhanVienModule.render();
    }
    if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.render === 'function') {
      window.SucKhoeTraGopModule.render();
    }
    if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
      window.SucKhoeTongHopNhanVienModule.render();
    }
    if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.renderStaff === 'function') {
      window.SucKhoeThuongModule.renderStaff();
    }
    if (shouldScroll) {
      const v = String(secName || '').trim().toLowerCase();
      const targetId = (v === 'thidua' || v === 'contest' || v === '2') ? 'skStaffPanelThidua' : 'skStaffPanelDtqd';
      const el = document.getElementById(targetId);
      if (el && typeof el.scrollIntoView === 'function') {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { }
      }
    }
  }

  function readInitialStorePeriod() {
    try {
      const p = new URLSearchParams(window.location.search || '');
      const fromUrl = String(p.get('skmode') || '').trim().toLowerCase();
      if (fromUrl === 'realtime' || fromUrl === 'rt') return 'realtime';
      if (fromUrl === 'cumulative' || fromUrl === 'luyke') return 'cumulative';
    } catch (e) { }
    try {
      const saved = sessionStorage.getItem(SK_PERIOD_STORAGE_KEY);
      if (saved === 'realtime' || saved === 'cumulative') return saved;
    } catch (e) { }
    return 'cumulative';
  }

  function syncStorePeriodToUrl(period) {
    const clean = normStorePeriod(period);
    try { sessionStorage.setItem(SK_PERIOD_STORAGE_KEY, clean); } catch (e) { }
    try {
      if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
      const sec = document.getElementById('sectionSucKhoeSieuThi');
      if (!sec || sec.style.display === 'none') return;
      const url = new URL(window.location.href);
      if (clean === 'realtime') url.searchParams.set('skmode', 'realtime');
      else url.searchParams.delete('skmode');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    } catch (e) { }
  }

  function updatePeriodBarUi() {
    const isRt = skState.storePeriod === 'realtime';
    const btnRt = document.getElementById('skPeriodBtnRealtime');
    const btnCum = document.getElementById('skPeriodBtnCumulative');
    const badgeRt = document.getElementById('skPeriodBadgeRealtime');
    const badgeCum = document.getElementById('skPeriodBadgeCumulative');
    const uploadCard = document.getElementById('skUploadCard');
    const uploadTitle = document.getElementById('skUploadTitle');
    const uploadDesc = document.getElementById('skUploadDesc');
    const emptyTitle = document.getElementById('skEmptyTitle');
    const emptySub = document.getElementById('skEmptySub');

    if (btnRt) {
      btnRt.classList.toggle('is-active', isRt);
      btnRt.setAttribute('aria-selected', isRt ? 'true' : 'false');
    }
    if (btnCum) {
      btnCum.classList.toggle('is-active', !isRt);
      btnCum.setAttribute('aria-selected', !isRt ? 'true' : 'false');
    }

    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const rtContest = (tdMod && typeof tdMod.getContest === 'function') ? tdMod.getContest('realtime') : null;
    const cumContest = (tdMod && typeof tdMod.getContest === 'function') ? tdMod.getContest('cumulative') : null;
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    const rtStaff = (nvMod && typeof nvMod.getRealtimeData === 'function') ? nvMod.getRealtimeData() : null;

    const fmtBadge = (kpi, contest, isRealtime, staffRt) => {
      const hasK = Boolean(kpi);
      const hasC = Boolean(contest && Array.isArray(contest.items) && contest.items.length);
      const hasS = Boolean(isRealtime && staffRt && Array.isArray(staffRt.items) && staffRt.items.length);
      if (!hasK && !hasC && !hasS) return 'Trống';
      if (hasK && kpi.reportDate) {
        if (isRealtime) {
          const hm = String(kpi.reportDate).match(/\d{1,2}:\d{2}/);
          return hm ? hm[0] : kpi.reportDate;
        }
        return kpi.reportDate;
      }
      if (hasS && staffRt.reportDate) {
        const hm = String(staffRt.reportDate).match(/\d{1,2}:\d{2}/);
        return hm ? hm[0] : staffRt.reportDate;
      }
      if (hasC && contest.capturedAt) {
        const hm = String(contest.capturedAt).match(/\d{1,2}:\d{2}/);
        return isRealtime && hm ? hm[0] : `${contest.items.length} CT`;
      }
      if (hasC) return `${contest.items.length} CT`;
      if (hasS) return `${staffRt.items.length} NV`;
      return isRealtime ? 'Hôm nay' : 'Đã có';
    };

    if (badgeRt) badgeRt.textContent = fmtBadge(skState.realtimeCurrent, rtContest, true, rtStaff);
    if (badgeCum) badgeCum.textContent = fmtBadge(skState.current, cumContest, false, null);

    if (uploadCard) uploadCard.classList.toggle('is-realtime', isRt);
    if (uploadTitle) {
      uploadTitle.textContent = isRt
        ? 'Tải ảnh KPI Realtime, BC Thi Đua Ngày hoặc Doanh thu NV Realtime'
        : 'Tải ảnh Chỉ số KPI hoặc Bảng BC Thi Đua (Lũy kế)';
    }
    if (uploadDesc) {
      uploadDesc.innerHTML = isRt
        ? 'Chọn ảnh báo cáo <strong>REALTIME</strong> (KPI trong ngày, BC Thi đua ngày, hoặc <strong>Doanh thu Nhân viên Realtime</strong>) — lưu &amp; đồng bộ riêng vào tab <strong>REALTIME</strong>.'
        : 'Chọn 1 hoặc cả 2 ảnh cùng lúc, kéo thả vào đây hoặc nhấn <strong>Ctrl+V / Cmd+V</strong> — lưu trực tiếp vào tab <strong>LŨY KẾ</strong> &amp; đồng bộ ngay mọi thiết bị.';
    }
    if (emptyTitle) {
      emptyTitle.textContent = isRt
        ? 'CHƯA CÓ DỮ LIỆU REALTIME HÔM NAY'
        : 'SIÊU THỊ NÀY CHƯA CÓ DỮ LIỆU LŨY KẾ';
    }
    if (emptySub) {
      emptySub.innerHTML = isRt
        ? 'Hãy bấm <strong>"Chọn ảnh KPI / Thi đua"</strong> chụp màn hình <strong>REALTIME</strong> để theo dõi tiến độ trong ngày.'
        : 'Hãy bấm <strong>"Chọn ảnh KPI / Thi đua"</strong> để hệ thống tự động phân tích KPI &amp; BC Thi đua thành Dashboard Lũy kế và đồng bộ ngay tới tất cả thiết bị.';
    }
    syncMobileNavUi();
  }

  function setStorePeriod(period, updateUrl = true) {
    const next = normStorePeriod(period);
    skState.storePeriod = next;
    if (skState.activeSubTab === 'store' && skState.activeMobileKey !== 'contest' && skState.activeMobileKey !== 'store-reward') {
      skState.activeMobileKey = next === 'realtime' ? 'realtime' : 'cumulative';
    }
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    if (tdMod && typeof tdMod.setPeriod === 'function') {
      tdMod.setPeriod(next);
    }
    if (updateUrl) syncStorePeriodToUrl(next);
    renderDashboard();
    syncMobileNavUi();
    if (updateUrl && skState.storeCode) {
      ensureStoreCloudFresh(false);
    }
  }

  function readInitialSubTab() {
    try {
      const p = new URLSearchParams(window.location.search || '');
      const fromUrl = String(p.get('sktab') || '').trim().toLowerCase();
      if (fromUrl === 'staff' || fromUrl === 'nhanvien') return 'staff';
      if (fromUrl === 'store' || fromUrl === 'sieuthi') return 'store';
    } catch (e) { }
    try {
      const saved = sessionStorage.getItem(SK_SUBTAB_STORAGE_KEY);
      if (saved === 'staff' || saved === 'store') return saved;
    } catch (e) { }
    return 'store';
  }

  function syncSubTabToUrl(tabName) {
    const clean = tabName === 'staff' ? 'staff' : 'store';
    try { sessionStorage.setItem(SK_SUBTAB_STORAGE_KEY, clean); } catch (e) { }
    try {
      if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') return;
      const sec = document.getElementById('sectionSucKhoeSieuThi');
      if (!sec || sec.style.display === 'none') return;
      const url = new URL(window.location.href);
      if (clean === 'staff') {
        url.searchParams.set('sktab', 'staff');
      } else {
        url.searchParams.delete('sktab');
      }
      url.searchParams.delete('skstaff');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    } catch (e) { }
  }

  function setSubTab(tabName, updateUrl = true) {
    const next = (tabName === 'staff' || tabName === 'nhanvien') ? 'staff' : 'store';
    skState.activeSubTab = next;
    if (next === 'staff') {
      if (!String(skState.activeMobileKey || '').startsWith('staff')) skState.activeMobileKey = 'staff';
    } else if (String(skState.activeMobileKey || '').startsWith('staff')) {
      skState.activeMobileKey = skState.storePeriod === 'realtime' ? 'realtime' : 'cumulative';
    }

    const btnStore = document.getElementById('skTabBtnStore');
    const btnStaff = document.getElementById('skTabBtnStaff');
    const panelStore = document.getElementById('skPanelStore');
    const panelStaff = document.getElementById('skPanelStaff');

    if (btnStore) {
      btnStore.classList.toggle('is-active', next === 'store');
      btnStore.setAttribute('aria-selected', next === 'store' ? 'true' : 'false');
    }
    if (btnStaff) {
      btnStaff.classList.toggle('is-active', next === 'staff');
      btnStaff.setAttribute('aria-selected', next === 'staff' ? 'true' : 'false');
    }
    if (panelStore) panelStore.classList.toggle('is-active', next === 'store');
    if (panelStaff) panelStaff.classList.toggle('is-active', next === 'staff');

    if (next === 'staff') {
      updateStaffSectionBar();
      if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.render === 'function') {
        window.SucKhoeNhanVienModule.render();
      }
      if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.render === 'function') {
        window.SucKhoeThiDuaNhanVienModule.render();
      }
      if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.render === 'function') {
        window.SucKhoeTraGopModule.render();
      }
      if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
        window.SucKhoeTongHopNhanVienModule.render();
      }
      if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.renderStaff === 'function') {
        window.SucKhoeThuongModule.renderStaff();
      }
    }
    if (updateUrl) {
      syncSubTabToUrl(next);
      if (skState.storeCode) ensureStoreCloudFresh(false);
    }
    syncMobileNavUi();
  }

  // ---------------- ĐIỀU HƯỚNG MOBILE (BỐ CỤC TAB DƯỚI + MENU TRƯỢT BÊN TRÁI) ----------------
  function closeMobileStoreMenu() {
    const pop = document.getElementById('skMobStoreMenu');
    const pill = document.getElementById('skMobStorePillBtn');
    if (pop) pop.classList.remove('is-open');
    if (pill) pill.setAttribute('aria-expanded', 'false');
  }

  function openMobileDrawer() {
    closeMobileStoreMenu();
    syncMobileNavUi();
    const drawer = document.getElementById('skMobileDrawer');
    const backdrop = document.getElementById('skMobileDrawerBackdrop');
    const topBtn = document.getElementById('skMobMenuBtnTop');
    if (drawer) {
      drawer.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
    }
    if (backdrop) {
      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
    }
    if (topBtn) topBtn.setAttribute('aria-expanded', 'true');
    if (document.body) document.body.classList.add('sk-mob-drawer-open');
  }

  function closeMobileDrawer() {
    const drawer = document.getElementById('skMobileDrawer');
    const backdrop = document.getElementById('skMobileDrawerBackdrop');
    const topBtn = document.getElementById('skMobMenuBtnTop');
    if (drawer) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
    }
    if (backdrop) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    if (topBtn) topBtn.setAttribute('aria-expanded', 'false');
    if (document.body) document.body.classList.remove('sk-mob-drawer-open');
  }

  function scrollMobileToTarget(el) {
    if (!el) {
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
      return;
    }
    const topbarH = 64;
    const rect = el.getBoundingClientRect();
    const targetY = Math.max(0, Math.round((window.scrollY || window.pageYOffset || 0) + rect.top - topbarH));
    try { window.scrollTo({ top: targetY, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, targetY); }
  }

  function navigateMobileSection(key) {
    const k = String(key || 'cumulative');
    closeMobileDrawer();
    closeMobileStoreMenu();

    if (k === 'menu') {
      openMobileDrawer();
      return;
    }

    skState.activeMobileKey = k;
    if (k === 'cumulative') {
      setSubTab('store', true);
      setStorePeriod('cumulative', true);
      scrollMobileToTarget(null);
    } else if (k === 'realtime') {
      setSubTab('store', true);
      setStorePeriod('realtime', true);
      scrollMobileToTarget(null);
    } else if (k === 'contest') {
      if (skState.activeSubTab !== 'store') setSubTab('store', true);
      syncMobileNavUi();
      setTimeout(() => {
        const host = document.getElementById('skContestHost');
        if (host && host.innerHTML.trim()) {
          scrollMobileToTarget(host);
        } else {
          scrollMobileToTarget(document.getElementById('skUploadCard'));
          showSkToast('Chưa có bảng BC Thi đua — hãy chọn ảnh BC Thi đua để phân tích.', 'info');
        }
      }, 60);
    } else if (k === 'store-reward') {
      setSubTab('store', true);
      if (skState.storePeriod !== 'cumulative') setStorePeriod('cumulative', true);
      syncMobileNavUi();
      setTimeout(() => {
        const host = document.getElementById('skRewardRuleHost');
        if (host && host.innerHTML.trim()) {
          scrollMobileToTarget(host);
        } else {
          scrollMobileToTarget(document.getElementById('skUploadCard'));
          showSkToast('Hãy nạp bảng BC Thi đua (Lũy kế) để xem Hệ số Thưởng 2027.', 'info');
        }
      }, 80);
    } else if (k === 'staff' || k === 'staff-dtqd' || k === 'staff-thidua' || k === 'staff-tragop' || k === 'staff-reward') {
      setSubTab('staff', true);
      syncMobileNavUi();
      setTimeout(() => {
        if (k === 'staff') {
          scrollMobileToTarget(null);
        } else if (k === 'staff-dtqd') {
          const el = document.getElementById('skNvDashboardHost');
          scrollMobileToTarget((el && el.innerHTML.trim()) ? el : document.getElementById('skNvEmptyState'));
        } else if (k === 'staff-thidua') {
          const el = document.getElementById('skTdNvDashboardHost');
          if (el && el.innerHTML.trim()) scrollMobileToTarget(el);
          else {
            scrollMobileToTarget(document.getElementById('skNvUploadCard'));
            showSkToast('Chưa có dữ liệu BC Thi đua Nhân viên — chọn ảnh Ma trận để phân tích.', 'info');
          }
        } else if (k === 'staff-tragop') {
          const el = document.getElementById('skTgDashboardHost');
          if (el && el.innerHTML.trim()) scrollMobileToTarget(el);
          else {
            scrollMobileToTarget(document.getElementById('skNvUploadCard'));
            showSkToast('Chưa có dữ liệu Tỷ Trọng Trả Góp NV.', 'info');
          }
        } else if (k === 'staff-reward') {
          const el = document.getElementById('skStaffRewardRuleHost');
          if (el && el.innerHTML.trim()) scrollMobileToTarget(el);
          else {
            scrollMobileToTarget(document.getElementById('skNvUploadCard'));
            showSkToast('Chưa có dữ liệu Hệ số Thi đua Nhân viên (Rule 2027).', 'info');
          }
        }
      }, 70);
    }
    syncMobileNavUi();
  }

  function syncMobileNavUi() {
    const loggedIn = Boolean(skState.storeCode);
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.toggle('sk-is-logged-in', loggedIn);
    }
    if (!loggedIn) {
      closeMobileDrawer();
      closeMobileStoreMenu();
      return;
    }

    const activeKey = skState.activeMobileKey || (skState.activeSubTab === 'staff' ? 'staff' : (skState.storePeriod === 'realtime' ? 'realtime' : 'cumulative'));
    const bottomActiveKey = activeKey.startsWith('staff')
      ? 'staff'
      : (activeKey === 'contest' ? 'contest' : (skState.storePeriod === 'realtime' ? 'realtime' : 'cumulative'));

    const pillLabels = {
      cumulative: { text: 'Lũy kế', cls: 'is-cumulative' },
      realtime: { text: 'Realtime', cls: 'is-realtime' },
      contest: { text: 'Thi đua', cls: 'is-contest' },
      'store-reward': { text: 'Thưởng ST', cls: 'is-contest' },
      staff: { text: 'Nhân viên', cls: 'is-staff' },
      'staff-dtqd': { text: 'DT QĐ NV', cls: 'is-staff' },
      'staff-thidua': { text: 'Thi đua NV', cls: 'is-staff' },
      'staff-tragop': { text: 'Trả góp', cls: 'is-staff' },
      'staff-reward': { text: 'Thưởng NV', cls: 'is-staff' }
    };
    const pMeta = pillLabels[activeKey] || pillLabels.cumulative;

    const dispName = getActiveStoreDisplayName() || (skState.storeCode ? `SIÊU THỊ ${skState.storeCode}` : 'SỨC KHOẺ SIÊU THỊ');
    const topTitle = document.getElementById('skMobTopTitle');
    const topPill = document.getElementById('skMobActivePill');
    const topSub = document.getElementById('skMobTopSubText');
    const topDot = document.getElementById('skMobSyncDot');
    const topStoreCode = document.getElementById('skMobStoreCode');
    const drwName = document.getElementById('skMobDrawerStoreName');
    const drwPill = document.getElementById('skMobDrawerStorePill');

    if (topTitle) topTitle.textContent = dispName;
    if (topPill) {
      topPill.textContent = pMeta.text;
      topPill.className = `sk-mob-active-pill ${pMeta.cls}`;
    }
    if (topSub) topSub.textContent = `MÃ ST: ${skState.storeCode}`;
    if (topStoreCode) topStoreCode.textContent = skState.storeCode;
    if (topDot) {
      topDot.classList.remove('is-live', 'is-syncing', 'is-offline');
      if (skState.syncState === 'live') topDot.classList.add('is-live');
      else if (skState.syncState === 'syncing') topDot.classList.add('is-syncing');
      else if (skState.syncState === 'offline') topDot.classList.add('is-offline');
    }
    if (drwName) drwName.textContent = dispName;
    if (drwPill) drwPill.textContent = `🏬 MÃ ST: ${skState.storeCode}`;

    // Đồng bộ trạng thái active trên thanh tab dưới cùng
    document.querySelectorAll('[data-sk-mob-nav]').forEach((btn) => {
      const k = btn.getAttribute('data-sk-mob-nav');
      btn.classList.toggle('is-active', k === bottomActiveKey);
    });

    // Đồng bộ trạng thái active trên menu trượt bên trái
    document.querySelectorAll('[data-sk-drawer-nav]').forEach((btn) => {
      const k = btn.getAttribute('data-sk-drawer-nav');
      btn.classList.toggle('is-active', k === activeKey);
    });

    // Đồng bộ các huy hiệu số lượng (Realtime live dot, Lũy kế, Thi đua, NV, DS NV)
    const badgeCum = document.getElementById('skPeriodBadgeCumulative');
    const badgeRt = document.getElementById('skPeriodBadgeRealtime');
    const cumTxt = badgeCum ? badgeCum.textContent.trim() : 'Trống';
    const rtTxt = badgeRt ? badgeRt.textContent.trim() : 'Trống';

    const drwCum = document.getElementById('skDrwBadgeCum');
    const drwRt = document.getElementById('skDrwBadgeRt');
    const rtDot = document.getElementById('skMobRtLiveDot');
    if (drwCum) drwCum.textContent = cumTxt;
    if (drwRt) drwRt.textContent = rtTxt;
    if (rtDot) rtDot.style.display = (rtTxt && rtTxt !== 'Trống') ? 'block' : 'none';

    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const activeContest = (tdMod && typeof tdMod.getContest === 'function') ? tdMod.getContest(skState.storePeriod) : null;
    const contestCnt = (activeContest && Array.isArray(activeContest.items)) ? activeContest.items.length : 0;
    const drwContest = document.getElementById('skDrwBadgeContest');
    if (drwContest) {
      if (contestCnt > 0) {
        drwContest.textContent = `${contestCnt} CT`;
        drwContest.style.display = 'inline-flex';
      } else {
        drwContest.style.display = 'none';
      }
    }

    const desktopStaffBadge = document.getElementById('skTabStaffCount');
    const staffCntNum = desktopStaffBadge ? parseInt(desktopStaffBadge.textContent || '0', 10) : 0;
    const mobStaffBadge = document.getElementById('skMobBottomStaffBadge');
    const drwStaffBadge = document.getElementById('skDrwBadgeStaff');
    if (mobStaffBadge) {
      if (staffCntNum > 0) {
        mobStaffBadge.textContent = String(staffCntNum);
        mobStaffBadge.style.display = 'inline-flex';
      } else {
        mobStaffBadge.style.display = 'none';
      }
    }
    if (drwStaffBadge) {
      if (staffCntNum > 0) {
        drwStaffBadge.textContent = `${staffCntNum} NV`;
        drwStaffBadge.style.display = 'inline-flex';
      } else {
        drwStaffBadge.style.display = 'none';
      }
    }

    const rosBadge = document.getElementById('skNvRosterBtnBadge');
    const rosCnt = rosBadge ? parseInt(rosBadge.textContent || '0', 10) : 0;
    const drwRos = document.getElementById('skDrwBadgeRoster');
    if (drwRos) {
      if (rosCnt > 0) {
        drwRos.textContent = `${rosCnt} NV`;
        drwRos.style.display = 'inline-flex';
      } else {
        drwRos.style.display = 'none';
      }
    }
  }

  function renderAuthViewState() {
    const loginEl = document.getElementById('skLoginScreen');
    const appEl = document.getElementById('skAppWorkspace');
    const codeBadge = document.getElementById('skActiveStoreCode');
    const syncDot = document.getElementById('skSyncDot');
    const syncLabel = document.getElementById('skSyncStatusLabel');

    const loggedIn = Boolean(skState.storeCode);
    if (loginEl) loginEl.style.display = loggedIn ? 'none' : 'flex';
    if (appEl) appEl.style.display = loggedIn ? 'flex' : 'none';

    if (codeBadge) codeBadge.textContent = skState.storeCode || '';
    if (syncDot) {
      syncDot.classList.remove('is-live', 'is-syncing', 'is-offline');
      if (skState.syncState === 'live') syncDot.classList.add('is-live');
      else if (skState.syncState === 'syncing') syncDot.classList.add('is-syncing');
      else if (skState.syncState === 'offline') syncDot.classList.add('is-offline');
    }
    if (syncLabel) {
      const appV = (typeof window !== 'undefined' && window.__PHANCA_APP_VERSION)
        ? String(window.__PHANCA_APP_VERSION).replace(/^.*_(v\d+)$/i, '$1')
        : '';
      const vSuffix = appV ? ` · ${appV}` : '';
      if (skState.syncState === 'live') syncLabel.textContent = `Đồng bộ trực tiếp mọi thiết bị${vSuffix}`;
      else if (skState.syncState === 'syncing') syncLabel.textContent = `Đang đồng bộ...${vSuffix}`;
      else if (skState.syncState === 'offline') syncLabel.textContent = `Đang lưu tạm trên máy (ngoại tuyến)${vSuffix}`;
      else syncLabel.textContent = `${skState.syncText || 'Đang kết nối...'}${vSuffix}`;
    }
    renderStoreSwitcherUi();
    syncMobileNavUi();
  }

  function renderDashboard() {
    const uploadCard = document.getElementById('skUploadCard');
    const emptyEl = document.getElementById('skEmptyState');
    const dashEl = document.getElementById('skDashboardHost');
    const contestHost = document.getElementById('skContestHost');
    if (!dashEl) return;

    const isRt = skState.storePeriod === 'realtime';
    const activeMetrics = getActiveMetrics(skState.storePeriod);

    updatePeriodBarUi();
    updateStaffSectionBar();
    renderHistoryBar();

    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    if (tdMod && typeof tdMod.setPeriod === 'function' && tdMod.getPeriod && tdMod.getPeriod() !== skState.storePeriod) {
      tdMod.setPeriod(skState.storePeriod);
    } else if (tdMod && typeof tdMod.renderContestSection === 'function') {
      tdMod.renderContestSection(contestHost);
    }
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    if (nvMod && typeof nvMod.render === 'function') {
      nvMod.render();
    }
    if (nvMod && typeof nvMod.renderRealtime === 'function') {
      nvMod.renderRealtime();
    }
    const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
    if (tdnvMod && typeof tdnvMod.render === 'function') {
      tdnvMod.render();
    }
    const tgMod = typeof window !== 'undefined' ? window.SucKhoeTraGopModule : null;
    if (tgMod && typeof tgMod.render === 'function') {
      tgMod.render();
    }
    const sumMod = typeof window !== 'undefined' ? window.SucKhoeTongHopNhanVienModule : null;
    if (sumMod && typeof sumMod.render === 'function') {
      sumMod.render();
    }
    const rwMod = typeof window !== 'undefined' ? window.SucKhoeThuongModule : null;
    if (rwMod && typeof rwMod.render === 'function') {
      rwMod.render();
    }
    if (rwMod && typeof rwMod.renderStaff === 'function') {
      rwMod.renderStaff();
    }
    const hasContest = Boolean(tdMod && typeof tdMod.getContest === 'function' && tdMod.getContest(skState.storePeriod));
    const hasRtStaff = Boolean(isRt && nvMod && typeof nvMod.getRealtimeData === 'function' && nvMod.getRealtimeData());
    const hasSecondary = hasContest || hasRtStaff;

    if (!activeMetrics) {
      if (uploadCard) uploadCard.classList.toggle('is-compact', hasSecondary);
      if (emptyEl) emptyEl.style.display = hasSecondary ? 'none' : 'flex';
      dashEl.classList.remove('is-visible');
      dashEl.innerHTML = '';
      return;
    }

    if (uploadCard) uploadCard.classList.add('is-compact');
    if (emptyEl) emptyEl.style.display = 'none';
    dashEl.classList.add('is-visible');

    const m = selfHealMetrics({ ...activeMetrics, period: skState.storePeriod });
    const analysis = computeHealthAnalysis(m);

    // Vòng cung điểm sức khoẻ SVG
    const radius = 54;
    const circ = 2 * Math.PI * radius;
    const dashOffset = circ * (1 - analysis.score / 100);

    const dtTone = m.htTargetDtPct === null ? 'tone-slate' : (m.htTargetDtPct >= 100 ? 'tone-green' : (m.htTargetDtPct >= 88 ? 'tone-amber' : 'tone-red'));
    const lnqdTone = m.htLnqdPct === null ? 'tone-slate' : (m.htLnqdPct >= 100 ? 'tone-green' : (m.htLnqdPct >= 90 ? 'tone-amber' : 'tone-red'));
    const growthPositive = (m.ttTb3tPct === null || m.ttTb3tPct >= 0) && (m.ssgPct === null || m.ssgPct >= 0);
    const comboBad = m.comboGrowthPct !== null && m.comboGrowthPct < -15;
    const ceCount = m.comboCE || 0;
    const gdCount = m.comboGD || 0;
    const ceGdTot = Math.max(1, ceCount + gdCount);
    const cePct = Math.round((ceCount / ceGdTot) * 100);
    const gdPct = 100 - cePct;

    const dtQdParts = fmtRevParts(m.dtQuyDoi);
    dashEl.innerHTML = `
      <!-- HERO HEALTH BANNER -->
      <section class="sk-hero${isRt ? ' is-realtime' : ''}">
        <div class="sk-gauge-wrap" aria-label="Điểm sức khoẻ ${analysis.score} trên 100">
          <svg class="sk-gauge-svg" viewBox="0 0 132 132">
            <circle cx="66" cy="66" r="${radius}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="11" />
            <circle cx="66" cy="66" r="${radius}" fill="none" stroke="${analysis.gaugeColor}" stroke-width="11"
              stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
          </svg>
          <div class="sk-gauge-center">
            <div class="sk-gauge-score">${analysis.score}</div>
            <div class="sk-gauge-denom">/ 100 ĐIỂM</div>
          </div>
        </div>

        <div class="sk-hero-info">
          <div class="sk-hero-badges">
            <span class="sk-period-pill ${isRt ? 'is-realtime' : 'is-cumulative'}">${isRt ? '⚡ REALTIME' : '📊 LŨY KẾ'}</span>
            <span class="sk-grade-pill ${analysis.gradeClass}">● ${escapeHtml(analysis.grade)}</span>
            ${m.reportDate ? `<span class="sk-date-pill">${isRt ? '🕒' : '📅'} ${isRt ? escapeHtml(m.reportDate) : `Chốt tới ${escapeHtml(m.reportDate)}`}</span>` : (isRt ? `<span class="sk-date-pill">🕒 Trong ngày</span>` : '')}
            ${m.sourceMode === 'sample' ? `<span class="sk-date-pill">⚡ Dữ liệu mẫu</span>` : ''}
          </div>
          <div class="sk-hero-title-row">
            <h2 class="sk-hero-title">${escapeHtml(m.storeName)}</h2>
            <button type="button" class="sk-hero-edit-name-btn" id="skBtnEditStoreName" title="Đổi tên siêu thị" aria-label="Đổi tên siêu thị">✏️</button>
          </div>
          <p class="sk-hero-summary">${escapeHtml(analysis.summaryLine)}</p>
          <div class="sk-hero-counters">
            <span class="sk-hero-chip is-pass">✓ ${analysis.passCount} chỉ tiêu tốt</span>
            ${analysis.warnCount > 0 ? `<span class="sk-hero-chip is-warn">● ${analysis.warnCount} cần theo dõi</span>` : ''}
            ${analysis.riskCount > 0 ? `<span class="sk-hero-chip is-risk">⚠ ${analysis.riskCount} điểm nghẽn</span>` : ''}
            ${analysis.neutralCount > 0 ? `<span class="sk-hero-chip is-muted">— ${analysis.neutralCount} chưa có dữ liệu</span>` : ''}
          </div>
        </div>

        <div class="sk-hero-actions">
          <button type="button" class="sk-btn sk-btn-primary" id="skBtnExportCombinedPng">🖼️ XUẤT ẢNH TỔNG QUAN</button>
          <button type="button" class="sk-btn" id="skBtnAdjustTarget">🎯 Điều chỉnh Target</button>
          <button type="button" class="sk-btn sk-btn-blue" id="skBtnExportPng">📸 Xuất ảnh Dashboard</button>
          <button type="button" class="sk-btn" id="skBtnCopyZalo" hidden style="display:none;">📋 Copy báo cáo Zalo</button>
          <button type="button" class="sk-btn" id="skBtnEditMetrics" hidden style="display:none;">✏️ Chỉnh số liệu</button>
          ${skState.sourceImageUrl ? `<button type="button" class="sk-btn" id="skBtnViewSource">🖼️ Đối chiếu ảnh gốc</button>` : ''}
        </div>
      </section>

      <!-- KHU VỰC 1: DOANH THU & LỢI NHUẬN CHÍNH -->
      <div class="sk-sec-head">
        <h3 class="sk-sec-title"><span class="sk-sec-dot"></span>1. Tổng quan Doanh thu &amp; Lợi nhuận (${isRt ? 'Realtime' : 'Lũy kế'})</h3>
        <button type="button" class="sk-btn sk-btn-sm" id="skBtnQuickTargetM1" hidden style="display:none;">🎯 Chỉnh Target DT</button>
      </div>

      <section class="sk-kpi-grid-4">
        <article class="sk-kpi-card ${m.dtQuyDoi !== null && m.dtQuyDoi < 0 ? 'tone-red' : 'tone-blue'}">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">${isRt ? 'DT Quy Đổi Realtime' : 'DT Quy Đổi Lũy Kế'}</span>
            <span class="sk-kpi-tag is-neutral">${isRt ? (m.reportDate ? escapeHtml(m.reportDate) : 'Hôm nay') : (m.reportDate ? `Tới ${escapeHtml(m.reportDate)}` : 'Lũy kế')}</span>
          </div>
          <div class="sk-kpi-val${m.dtQuyDoi !== null && m.dtQuyDoi < 0 ? ' is-red' : ''}">${dtQdParts.text}${dtQdParts.unit ? `<span class="sk-kpi-unit">${dtQdParts.unit}</span>` : ''}</div>
          <div class="sk-kpi-sub">
            ${isRt ? 'DT dự kiến ngày' : 'DT dự kiến tháng'}: <strong>${fmtRev(m.dtDuKien)}</strong><br>
            Khoản vay QĐ: <strong>${fmtRev(m.dtKhoanVay)}</strong>${m.giaiNganKhoanVay !== null ? ` (giải ngân ${fmtInt(m.giaiNganKhoanVay)})` : ''}
          </div>
        </article>

        <article class="sk-kpi-card ${dtTone}">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">${isRt ? '% HT Target Ngày' : '% HT Target DT'}</span>
            <span class="sk-kpi-tag ${m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? 'is-good' : (m.htTargetDtPct !== null && m.htTargetDtPct < 88 ? 'is-bad' : 'is-warn')}">
              ${m.htTargetDtPct !== null ? (m.htTargetDtPct >= 100 ? 'Vượt target' : 'Chưa đạt') : 'Chưa có'}
            </span>
          </div>
          <div class="sk-kpi-val ${m.htTargetDtPct !== null ? (m.htTargetDtPct >= 100 ? 'is-green' : (m.htTargetDtPct < 88 ? 'is-red' : 'is-amber')) : 'is-muted'}">
            ${m.htTargetDtPct !== null ? `${fmtDec(m.htTargetDtPct)}%` : '—'}
          </div>
          <div class="sk-meter">
            <div class="sk-meter-fill ${m.htTargetDtPct !== null && m.htTargetDtPct < 88 ? 'is-red' : (m.htTargetDtPct !== null && m.htTargetDtPct < 100 ? 'is-amber' : '')}"
              style="width:${m.htTargetDtPct !== null ? Math.min(100, Math.max(m.htTargetDtPct <= 0 ? 0 : 4, m.htTargetDtPct)) : 0}%;"></div>
          </div>
          <div class="sk-kpi-sub">
            ${isRt ? 'Thực hiện' : 'Dự kiến'} <strong>${fmtRev(isRt ? (m.dtQuyDoi !== null ? m.dtQuyDoi : m.dtDuKien) : m.dtDuKien)}</strong> / ${isRt ? 'Target ngày' : 'Target'} <strong>${fmtRev(m.targetDt)}</strong>
            ${(m.origTargetDt && m.targetDt !== null && Math.abs(m.targetDt - m.origTargetDt) >= 0.5)
              ? `<br><span class="sk-target-adj-badge">🎯 Đã chỉnh (Gốc: ${fmtRev(m.origTargetDt)})</span>`
              : ''}
            ${analysis.dtDiffTarget !== null ? `<br>Chênh lệch: <strong>${fmtSignedRev(analysis.dtDiffTarget)}</strong>` : ''}
          </div>
        </article>

        <article class="sk-kpi-card ${lnqdTone}">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">% HT LNQĐ</span>
            <span class="sk-kpi-tag ${m.htLnqdPct !== null && m.htLnqdPct >= 100 ? 'is-good' : (m.htLnqdPct !== null && m.htLnqdPct < 90 ? 'is-bad' : 'is-warn')}">
              ${m.htLnqdPct !== null ? (m.htLnqdPct >= 100 ? 'Đạt chuẩn' : 'Cần đẩy') : 'Chưa có'}
            </span>
          </div>
          <div class="sk-kpi-val ${m.htLnqdPct !== null ? (m.htLnqdPct >= 100 ? 'is-green' : (m.htLnqdPct < 90 ? 'is-red' : 'is-amber')) : 'is-muted'}">
            ${m.htLnqdPct !== null ? `${fmtDec(m.htLnqdPct)}%` : '—'}
          </div>
          <div class="sk-meter">
            <div class="sk-meter-fill ${m.htLnqdPct !== null && m.htLnqdPct < 90 ? 'is-red' : (m.htLnqdPct !== null && m.htLnqdPct < 100 ? 'is-amber' : '')}"
              style="width:${m.htLnqdPct !== null ? Math.min(100, Math.max(4, m.htLnqdPct)) : 0}%;"></div>
          </div>
          <div class="sk-kpi-sub">
            Đạt <strong>${fmtInt(m.lnqdActual)}</strong> / Target <strong>${fmtInt(m.lnqdTarget)}</strong>
            ${analysis.lnqdDiffTarget !== null ? `<br>Chênh lệch: <strong>${analysis.lnqdDiffTarget >= 0 ? '+' : ''}${fmtInt(analysis.lnqdDiffTarget)}</strong>` : ''}
          </div>
        </article>

        <article class="sk-kpi-card ${growthPositive ? 'tone-green' : 'tone-amber'}">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">Tăng Trưởng DT</span>
            <span class="sk-kpi-tag ${growthPositive ? 'is-good' : 'is-warn'}">${growthPositive ? 'Tăng dương' : 'Biến động'}</span>
          </div>
          <div class="sk-growth-pair">
            <div class="sk-growth-mini">
              <span class="sk-growth-mini-lbl">vs TB 3 tháng</span>
              <span class="sk-growth-mini-val ${m.ttTb3tPct !== null ? (m.ttTb3tPct >= 0 ? 'is-green' : 'is-red') : 'is-muted'}">${fmtSignedPct(m.ttTb3tPct)}</span>
              <span class="sk-growth-mini-sub">TB3T: ${fmtRev(m.tb3tVal)}</span>
            </div>
            <div class="sk-growth-mini">
              <span class="sk-growth-mini-lbl">${isRt ? 'SSG Ngày' : 'SSG Lũy kế'}</span>
              <span class="sk-growth-mini-val ${m.ssgPct !== null ? (m.ssgPct >= 0 ? 'is-green' : 'is-red') : 'is-muted'}">${fmtSignedPct(m.ssgPct)}</span>
              <span class="sk-growth-mini-sub">CK ${escapeHtml(m.cungKyYear || '')}: ${fmtRev(m.cungKyVal)}</span>
            </div>
          </div>
        </article>
      </section>

      <!-- KHU VỰC 2: BIỂU ĐỒ TRỰC QUAN -->
      <div class="sk-sec-head">
        <h3 class="sk-sec-title"><span class="sk-sec-dot is-blue"></span>2. Biểu đồ So sánh &amp; Tiến độ Chỉ tiêu</h3>
      </div>

      <section class="sk-charts-grid">
        <div class="sk-chart-card">
          <div class="sk-chart-head">
            <h4 class="sk-chart-title">So Sánh Các Mốc Doanh Thu</h4>
            <div class="sk-chart-meta-right">
              ${m.targetDt !== null ? `<span class="sk-target-legend">--- Mốc Target: ${fmtRev(m.targetDt)}</span>` : ''}
              <span class="sk-chart-unit">Đơn vị: tr / tỷ</span>
            </div>
          </div>
          ${buildRevenueBarChartSvg(m)}
        </div>

        <div class="sk-chart-card">
          <div class="sk-chart-head">
            <h4 class="sk-chart-title">Hoàn Thành Target &amp; Tăng Trưởng</h4>
            <span class="sk-chart-unit">Đơn vị: %</span>
          </div>
          ${buildHorizontalBarsHtml(m)}
        </div>
      </section>

      <!-- KHU VỰC 3: HIỆU SUẤT VẬN HÀNH & BÁN HÀNG -->
      <div class="sk-sec-head">
        <h3 class="sk-sec-title"><span class="sk-sec-dot is-amber"></span>3. Chỉ số Hiệu suất Phục vụ &amp; Vận hành</h3>
      </div>

      <section class="sk-ops-grid">
        <article class="sk-kpi-card tone-blue">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">${isRt ? 'TLPVTC Realtime' : 'TLPVTC Lũy Kế'}</span>
            <span class="sk-kpi-tag ${m.tlpvtcPct !== null && m.tlpvtcPct >= 10 ? 'is-good' : 'is-neutral'}">Chuyển đổi</span>
          </div>
          <div class="sk-kpi-val">${m.tlpvtcPct !== null ? `${fmtDec(m.tlpvtcPct)}%` : '—'}</div>
          <div class="sk-kpi-sub">
            <strong>${fmtInt(m.bills)} bill</strong> / <strong>${fmtInt(m.customers)} khách</strong>
            ${analysis.avgBillVal !== null ? `<br>Giá trị TB / bill: <strong>${fmtDec(analysis.avgBillVal, 2)} tr</strong>` : ''}
          </div>
        </article>

        <article class="sk-kpi-card ${comboBad ? 'tone-red' : 'tone-green'}">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">Combo Nhà Mới CE + GD</span>
            <span class="sk-kpi-tag ${comboBad ? 'is-bad' : 'is-good'}">${m.comboGrowthPct !== null ? fmtSignedPct(m.comboGrowthPct) : 'Theo dõi'}</span>
          </div>
          <div class="sk-kpi-val ${comboBad ? 'is-red' : ''}">${fmtInt(m.comboCount)}<span class="sk-kpi-unit">combo</span></div>
          <div class="sk-kpi-sub">
            Dự kiến: <strong>${fmtInt(m.comboProjected)}</strong> • So ${escapeHtml(m.comboPrevLabel || 'kỳ trước')}: <strong>${fmtInt(m.comboPrevCount)}</strong>
          </div>
          <div class="sk-combo-split">
            <div class="sk-combo-bar">
              <div class="sk-combo-seg-ce" style="width:${cePct}%;"></div>
              <div class="sk-combo-seg-gd" style="width:${gdPct}%;"></div>
            </div>
            <div class="sk-combo-legend">
              <span class="sk-dot-ce">● CE: ${fmtInt(m.comboCE)} (${cePct}%)</span>
              <span class="sk-dot-gd">● GD: ${fmtInt(m.comboGD)} (${gdPct}%)</span>
            </div>
          </div>
        </article>

        <article class="sk-kpi-card tone-amber">
          <div class="sk-kpi-bar-top"></div>
          <div class="sk-kpi-top">
            <span class="sk-kpi-label">Tỷ Lệ E-Bill &amp; Trả Chậm</span>
            <span class="sk-kpi-tag is-neutral">Vận hành</span>
          </div>
          <div class="sk-growth-pair">
            <div class="sk-growth-mini">
              <span class="sk-growth-mini-lbl">Tỷ lệ E-Bill</span>
              <span class="sk-growth-mini-val">${m.ebillPct !== null ? `${fmtDec(m.ebillPct)}%` : '—'}</span>
              <span class="sk-growth-mini-sub">${m.ebillCount !== null ? `${fmtInt(m.ebillCount)}/${fmtInt(m.ebillTotal)} đơn` : 'Chưa có'}</span>
            </div>
            <div class="sk-growth-mini">
              <span class="sk-growth-mini-lbl">Tỷ trọng trả chậm</span>
              <span class="sk-growth-mini-val ${m.traChamPct === null ? 'is-muted' : ''}">${m.traChamPct !== null ? `${fmtDec(m.traChamPct)}%` : '—'}</span>
              <span class="sk-growth-mini-sub">${escapeHtml(m.traChamPct !== null ? 'Trên DT thực' : 'Cần quyền xem')}</span>
            </div>
          </div>
        </article>
      </section>

      <!-- KHU VỰC 4: NHẬN XÉT & ĐỀ XUẤT HÀNH ĐỘNG -->
      <section class="sk-insights-card">
        <div class="sk-sec-head" style="margin:0;">
          <h3 class="sk-sec-title"><span class="sk-sec-dot is-purple"></span>4. Phân tích Nhanh &amp; Gợi ý Hành động</h3>
        </div>
        <div class="sk-insights-list">
          ${analysis.insights.map((ins) => `
            <div class="sk-insight-item ${ins.type}">
              <span class="sk-insight-ico">${ins.icon}</span>
              <div class="sk-insight-body">${ins.html}</div>
            </div>`).join('')}
        </div>
      </section>`;

    const btnCombined = document.getElementById('skBtnExportCombinedPng');
    const btnAdjTarget = document.getElementById('skBtnAdjustTarget');
    const btnQuickTargetM1 = document.getElementById('skBtnQuickTargetM1');
    const btnExport = document.getElementById('skBtnExportPng');
    const btnCopy = document.getElementById('skBtnCopyZalo');
    const btnEdit = document.getElementById('skBtnEditMetrics');
    const btnEditName = document.getElementById('skBtnEditStoreName');
    const btnSrc = document.getElementById('skBtnViewSource');
    if (btnCombined) btnCombined.addEventListener('click', exportCombined1And5Png);
    if (btnAdjTarget) btnAdjTarget.addEventListener('click', () => openTargetAdjustModal('m1'));
    if (btnQuickTargetM1) btnQuickTargetM1.addEventListener('click', () => openTargetAdjustModal('m1'));
    if (btnExport) btnExport.addEventListener('click', exportDashboardPng);
    if (btnCopy) btnCopy.addEventListener('click', copyZaloReport);
    if (btnEdit) btnEdit.addEventListener('click', openEditModal);
    if (btnEditName) btnEditName.addEventListener('click', openStoreNameModal);
    if (btnSrc) btnSrc.addEventListener('click', openSourceModal);
  }

  // ---------------- COPY BÁO CÁO ZALO ----------------
  function formatZaloSummary(m) {
    const isRt = m && m.period === 'realtime';
    const a = computeHealthAnalysis(m);
    const lines = [
      `💚 BÁO CÁO SỨC KHOẺ SIÊU THỊ (${isRt ? 'REALTIME' : 'LŨY KẾ'}) — ${m.storeName}${m.reportDate ? ` (${isRt ? m.reportDate : `Tới ${m.reportDate}`})` : ''}`,
      `⭐ Điểm sức khoẻ: ${a.score}/100 (${a.grade})`,
      ``,
      `📊 DOANH THU & LỢI NHUẬN:`,
      `• ${isRt ? 'DT quy đổi realtime' : 'DT quy đổi lũy kế'}: ${fmtRev(m.dtQuyDoi)} (Khoản vay QĐ: ${fmtRev(m.dtKhoanVay)})`,
      `• ${isRt ? 'DT dự kiến ngày' : 'DT dự kiến'}: ${fmtRev(m.dtDuKien)} / ${isRt ? 'Target ngày' : 'Target'} ${fmtRev(m.targetDt)} → ${m.htTargetDtPct !== null ? fmtDec(m.htTargetDtPct) + '%' : '—'}`,
      `• LNQĐ: ${fmtInt(m.lnqdActual)} / Target ${fmtInt(m.lnqdTarget)} → ${m.htLnqdPct !== null ? fmtDec(m.htLnqdPct) + '%' : '—'}`,
      `• TT vs TB 3 tháng: ${fmtSignedPct(m.ttTb3tPct)} (TB3T: ${fmtRev(m.tb3tVal)})`,
      `• ${isRt ? 'SSG ngày' : 'SSG lũy kế'}: ${fmtSignedPct(m.ssgPct)} (Cùng kỳ ${m.cungKyYear || ''}: ${fmtRev(m.cungKyVal)})`,
      ``,
      `🛒 VẬN HÀNH & BÁN HÀNG:`,
      `• TLPVTC: ${m.tlpvtcPct !== null ? fmtDec(m.tlpvtcPct) + '%' : '—'} (${fmtInt(m.bills)} bill / ${fmtInt(m.customers)} khách${a.avgBillVal !== null ? `, TB ${fmtDec(a.avgBillVal, 2)} tr/bill` : ''})`,
      `• Tỷ lệ E-bill: ${m.ebillPct !== null ? fmtDec(m.ebillPct) + '%' : '—'} (${fmtInt(m.ebillCount)}/${fmtInt(m.ebillTotal)} đơn)`,
      `• Combo nhà mới CE+GD: ${fmtInt(m.comboCount)} combo (DK ${fmtInt(m.comboProjected)}, ${fmtSignedPct(m.comboGrowthPct)} so ${m.comboPrevLabel || 'kỳ trước'}: ${fmtInt(m.comboPrevCount)} | CE ${fmtInt(m.comboCE)} • GD ${fmtInt(m.comboGD)})`,
      `• Tỷ trọng trả chậm: ${m.traChamPct !== null ? fmtDec(m.traChamPct) + '%' : '— (cần quyền xem)'}`
    ];
    return lines.join('\n');
  }

  function copyZaloReport() {
    const activeM = getActiveMetrics();
    if (!activeM) return;
    const txt = formatZaloSummary(selfHealMetrics(activeM));
    const ok = () => showSkToast('Đã copy báo cáo Sức Khoẻ Siêu Thị để dán vào Zalo!', 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(txt).then(ok).catch(() => {
        fallbackCopy(txt);
        ok();
      });
    } else {
      fallbackCopy(txt);
      ok();
    }
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { }
  }

  // ---------------- XUẤT ẢNH PNG DASHBOARD SẮC NÉT (1600px CANVAS, UTM AVO BOLD) ----------------
  function drawRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  async function exportDashboardPng() {
    const activeM = getActiveMetrics();
    if (!activeM) return;
    const isRt = skState.storePeriod === 'realtime';
    const m = selfHealMetrics({ ...activeM, period: skState.storePeriod });
    const a = computeHealthAnalysis(m);
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) { }
    }

    const W = 1600;
    const H = 1040;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';

    // Background
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // 1. Hero Header
    const heroGrad = ctx.createLinearGradient(40, 32, W - 40, 224);
    heroGrad.addColorStop(0, '#0f172a');
    heroGrad.addColorStop(0.55, '#1e293b');
    heroGrad.addColorStop(1, isRt ? '#7c2d12' : '#064e3b');
    drawRoundRect(ctx, 40, 32, W - 80, 196, 24);
    ctx.fillStyle = heroGrad;
    ctx.fill();

    // Circular Gauge
    const gcx = 148;
    const gcy = 130;
    const gr = 64;
    ctx.beginPath();
    ctx.arc(gcx, gcy, gr, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(gcx, gcy, gr, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * (a.score / 100)));
    ctx.strokeStyle = a.gaugeColor;
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 42px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(a.score), gcx, gcy + 10);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText('/ 100 ĐIỂM', gcx, gcy + 34);

    // Hero Texts
    ctx.textAlign = 'left';
    drawRoundRect(ctx, 250, 56, 220, 32, 16);
    ctx.fillStyle = a.gaugeColor;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(`● ${a.grade}`, 266, 77);

    if (m.reportDate) {
      drawRoundRect(ctx, 484, 56, 190, 32, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(`Chốt tới: ${m.reportDate}`, 502, 77);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 32px ${FONT}`;
    ctx.fillText(`DASHBOARD SỨC KHOẺ (${isRt ? 'REALTIME' : 'LŨY KẾ'}) — ${m.storeName}`, 250, 132, W - 310);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText(a.summaryLine, 250, 168, W - 320);

    ctx.fillStyle = '#86efac';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(`✓ ${a.passCount} chỉ tiêu tốt   |   ⚠ ${a.riskCount} điểm nghẽn   |   ● ${a.warnCount} cần theo dõi`, 250, 202);

    // 2. Row 1: 4 Big KPI Cards
    const row1Y = 252;
    const cardGap = 22;
    const cardW4 = (W - 80 - cardGap * 3) / 4;
    const cardH4 = 178;

    const kpi4 = [
      {
        accent: m.dtQuyDoi !== null && m.dtQuyDoi < 0 ? '#dc2626' : '#1c9ee8',
        label: isRt ? 'DT QUY ĐỔI REALTIME' : 'DT QUY ĐỔI LŨY KẾ',
        val: fmtRev(m.dtQuyDoi),
        valColor: m.dtQuyDoi !== null && m.dtQuyDoi < 0 ? '#dc2626' : '#000000',
        sub1: `${isRt ? 'DT dự kiến ngày' : 'DT dự kiến'}: ${fmtRev(m.dtDuKien)}`,
        sub2: `Khoản vay QĐ: ${fmtRev(m.dtKhoanVay)}`
      },
      {
        accent: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#16a34a' : '#dc2626',
        label: isRt ? '% HT TARGET NGÀY' : '% HT TARGET DT',
        val: m.htTargetDtPct !== null ? `${fmtDec(m.htTargetDtPct)}%` : '—',
        valColor: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#15803d' : '#dc2626',
        sub1: `${isRt ? 'Thực hiện' : 'Dự kiến'} ${fmtRev(isRt ? (m.dtQuyDoi !== null ? m.dtQuyDoi : m.dtDuKien) : m.dtDuKien)} / ${isRt ? 'Target ngày' : 'Target'} ${fmtRev(m.targetDt)}`,
        sub2: a.dtDiffTarget !== null ? `Chênh lệch: ${fmtSignedRev(a.dtDiffTarget)}` : ''
      },
      {
        accent: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#16a34a' : '#d97706',
        label: '% HT LNQĐ',
        val: m.htLnqdPct !== null ? `${fmtDec(m.htLnqdPct)}%` : '—',
        valColor: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#15803d' : '#b45309',
        sub1: `Đạt ${fmtInt(m.lnqdActual)} / Target ${fmtInt(m.lnqdTarget)}`,
        sub2: a.lnqdDiffTarget !== null ? `Chênh lệch: ${a.lnqdDiffTarget >= 0 ? '+' : ''}${fmtInt(a.lnqdDiffTarget)}` : ''
      },
      {
        accent: ((m.ttTb3tPct !== null && m.ttTb3tPct < 0) || (m.ssgPct !== null && m.ssgPct < 0)) ? '#dc2626' : '#16a34a',
        label: 'TĂNG TRƯỞNG (TB3T / SSG)',
        val: `${fmtSignedPct(m.ttTb3tPct)} | ${fmtSignedPct(m.ssgPct)}`,
        valColor: ((m.ttTb3tPct !== null && m.ttTb3tPct < 0) || (m.ssgPct !== null && m.ssgPct < 0)) ? '#dc2626' : '#15803d',
        sub1: `TB 3 tháng: ${fmtRev(m.tb3tVal)}`,
        sub2: `Cùng kỳ ${m.cungKyYear || ''}: ${fmtRev(m.cungKyVal)}`
      }
    ];

    kpi4.forEach((c, i) => {
      const x = 40 + i * (cardW4 + cardGap);
      drawRoundRect(ctx, x, row1Y, cardW4, cardH4, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      drawRoundRect(ctx, x, row1Y, cardW4, 7, 4);
      ctx.fillStyle = c.accent;
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText(c.label, x + 22, row1Y + 40);

      ctx.fillStyle = c.valColor;
      ctx.font = `700 ${c.val.length > 12 ? 26 : 40}px ${FONT}`;
      ctx.fillText(c.val, x + 22, row1Y + 96);

      ctx.fillStyle = '#334155';
      ctx.font = `700 16px ${FONT}`;
      ctx.fillText(c.sub1, x + 22, row1Y + 134);
      ctx.fillStyle = '#64748b';
      ctx.font = `400 15px ${FONT}`;
      ctx.fillText(c.sub2, x + 22, row1Y + 158);
    });

    // 3. Row 2: Left = Revenue Bar Chart, Right = Operational KPIs
    const row2Y = 456;
    const row2H = 344;
    const leftW = 780;
    const rightX = 40 + leftW + 24;
    const rightW = W - 40 - rightX;

    // Left Chart Card
    drawRoundRect(ctx, 40, row2Y, leftW, row2H, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('SO SÁNH CÁC MỐC DOANH THU (TRIỆU ĐỒNG)', 66, row2Y + 40);

    const bars = [
      { label: isRt ? 'Target ngày' : 'Target DT', val: m.targetDt, color: '#94a3b8' },
      { label: `CK ${m.cungKyYear || ''}`.trim(), val: m.cungKyVal, color: '#64748b' },
      { label: 'TB 3 tháng', val: m.tb3tVal, color: '#38bdf8' },
      { label: isRt ? 'DT Realtime' : 'DT Lũy kế', val: m.dtQuyDoi, color: '#1d4ed8' },
      { label: isRt ? 'DK ngày' : 'DT Dự kiến', val: m.dtDuKien, color: '#16a34a' }
    ].filter((b) => b.val !== null && Number.isFinite(Number(b.val)));

    if (bars.length) {
      const hasNeg = bars.some((b) => b.val < 0);
      const rawMax = Math.max(...bars.map((b) => b.val), 0);
      const rawMin = Math.min(...bars.map((b) => b.val), 0);
      const posMax = rawMax > 0 ? rawMax * 1.16 : (hasNeg ? 0 : 1);
      const negMin = rawMin < 0 ? rawMin * 1.16 : 0;
      const span = Math.max(1, posMax - negMin);
      const chartTopY = row2Y + 86;
      const chartAreaH = hasNeg ? 182 : 200;
      const zeroLineY = Math.round(chartTopY + (posMax / span) * chartAreaH);
      const labelBaseY = row2Y + row2H - 22;
      const slot = (leftW - 72) / bars.length;
      const bw = 78;

      if (hasNeg) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(64, zeroLineY);
        ctx.lineTo(40 + leftW - 24, zeroLineY);
        ctx.stroke();
      }

      bars.forEach((b, idx) => {
        const cx = 76 + idx * slot + slot / 2;
        const isNeg = b.val < 0;
        const bh = b.val === 0 ? 4 : Math.max(12, Math.round((Math.abs(b.val) / span) * chartAreaH));
        const by = isNeg ? zeroLineY : (zeroLineY - bh);
        drawRoundRect(ctx, cx - bw / 2, by, bw, bh, 10);
        ctx.fillStyle = isNeg ? '#dc2626' : b.color;
        ctx.fill();

        ctx.textAlign = 'center';
        ctx.fillStyle = isNeg ? '#dc2626' : '#000000';
        ctx.font = `700 18px ${FONT}`;
        ctx.fillText(fmtInt(b.val), cx, isNeg ? (by + bh + 20) : (by - 10));
        ctx.fillStyle = '#334155';
        ctx.font = `700 15px ${FONT}`;
        ctx.fillText(b.label, cx, labelBaseY);
      });
      ctx.textAlign = 'left';
    }

    // Right Operational Card
    drawRoundRect(ctx, rightX, row2Y, rightW, row2H, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('HIỆU SUẤT PHỤC VỤ & VẬN HÀNH', rightX + 26, row2Y + 40);

    const opsRows = [
      { k: isRt ? 'TLPVTC Realtime' : 'TLPVTC Lũy kế', v: `${m.tlpvtcPct !== null ? fmtDec(m.tlpvtcPct) + '%' : '—'}`, sub: `${fmtInt(m.bills)} bill / ${fmtInt(m.customers)} khách${a.avgBillVal !== null ? ` • TB ${fmtDec(a.avgBillVal, 2)} tr/bill` : ''}`, c: '#1d4ed8' },
      { k: 'Combo nhà mới CE + GD', v: `${fmtInt(m.comboCount)} combo (${fmtSignedPct(m.comboGrowthPct)})`, sub: `Dự kiến ${fmtInt(m.comboProjected)} • So ${m.comboPrevLabel || 'kỳ trước'}: ${fmtInt(m.comboPrevCount)} | CE ${fmtInt(m.comboCE)} • GD ${fmtInt(m.comboGD)}`, c: (m.comboGrowthPct !== null && m.comboGrowthPct < -15) ? '#dc2626' : '#15803d' },
      { k: 'Tỷ lệ E-Bill', v: `${m.ebillPct !== null ? fmtDec(m.ebillPct) + '%' : '—'}`, sub: `${fmtInt(m.ebillCount)}/${fmtInt(m.ebillTotal)} đơn`, c: '#0f172a' },
      { k: 'Tỷ trọng trả chậm', v: `${m.traChamPct !== null ? fmtDec(m.traChamPct) + '%' : '—'}`, sub: m.traChamPct !== null ? 'Tính trên DT thực' : 'Tính trên DT thực — cần quyền xem', c: '#64748b' }
    ];

    opsRows.forEach((row, i) => {
      const ry = row2Y + 64 + i * 66;
      drawRoundRect(ctx, rightX + 22, ry, rightW - 44, 56, 12);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#e2e8f0';
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(row.k, rightX + 38, ry + 23);
      ctx.fillStyle = '#64748b';
      ctx.font = `400 13.5px ${FONT}`;
      ctx.fillText(row.sub, rightX + 38, ry + 45);

      ctx.textAlign = 'right';
      ctx.fillStyle = row.c;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(row.v, rightX + rightW - 38, ry + 35);
      ctx.textAlign = 'left';
    });

    // 4. Bottom Insights Banner
    const botY = 824;
    const botH = 180;
    drawRoundRect(ctx, 40, botY, W - 80, botH, 20);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.font = `700 19px ${FONT}`;
    ctx.fillText('NHẬN XÉT NHANH & ĐỀ XUẤT HÀNH ĐỘNG', 66, botY + 36);

    a.insights.slice(0, 4).forEach((ins, idx) => {
      const plain = ins.html.replace(/<[^>]+>/g, '');
      const iy = botY + 70 + idx * 28;
      ctx.fillStyle = '#0f172a';
      ctx.font = `400 15.5px ${FONT}`;
      ctx.fillText(`${ins.icon}  ${plain}`, 66, iy, W - 140);
    });

    const dataUrl = canvas.toDataURL('image/png');
    const safeDate = (m.reportDate || 'hom-nay').replace(/[^0-9a-zA-Z]+/g, '-');
    const blob = await new Promise((resolve) => {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((b) => resolve(b || dataUrlToPngBlob(dataUrl)), 'image/png');
      } else {
        resolve(dataUrlToPngBlob(dataUrl));
      }
    });
    openPngPreviewModal({
      title: `Xem Trước Ảnh Dashboard — ${m.storeName}`,
      fileName: `suc-khoe-sieu-thi-${safeDate}.png`,
      dataUrl,
      blob
    });
  }

  // ---------------- XUẤT ẢNH GỘP MỤC 1 (DOANH THU & LỢI NHUẬN) + MỤC 5 (BC THI ĐUA) ----------------
  function fmtContestValLocal(n, unit) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    if (unit === 'SL' && Math.abs(num - Math.round(num)) < 0.001) {
      return Math.round(num).toLocaleString('en-US');
    }
    if (Math.abs(num - Math.round(num)) < 0.001 && Math.abs(num) >= 1000) {
      return Math.round(num).toLocaleString('en-US');
    }
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtContestPctLocal(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return `${Math.round(Number(n) * 100) / 100}%`;
  }

  async function exportCombined1And5Png() {
    const isRt = skState.storePeriod === 'realtime';
    const activeM = getActiveMetrics(skState.storePeriod);
    const hasKpi = Boolean(activeM);
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const rawContest = (tdMod && typeof tdMod.getContest === 'function') ? tdMod.getContest(skState.storePeriod) : null;
    const activeGroupDef = (tdMod && typeof tdMod.getActiveGroupDef === 'function') ? tdMod.getActiveGroupDef() : null;
    const scopedContest = (rawContest && tdMod && typeof tdMod.getScopedContest === 'function')
      ? tdMod.getScopedContest(skState.storePeriod)
      : rawContest;
    const contest = (scopedContest && Array.isArray(scopedContest.items) && scopedContest.items.length)
      ? scopedContest
      : rawContest;
    const contestGroupLabel = (activeGroupDef && contest === scopedContest) ? activeGroupDef.fullLabel : '';
    const contestGroupSlug = (activeGroupDef && contest === scopedContest) ? activeGroupDef.slug : '';
    const hasContest = Boolean(contest && Array.isArray(contest.items) && contest.items.length);

    if (!hasKpi && !hasContest) {
      showSkToast(`Chưa có dữ liệu ${isRt ? 'Realtime' : 'Lũy kế'} Mục 1 hoặc Mục 5 để xuất ảnh.`, 'info');
      return;
    }
    if (hasKpi && !hasContest) {
      showSkToast('Chưa có bảng BC Thi đua (Mục 5) — đang mở ảnh Mục 1. Hãy thêm ảnh BC Thi đua để gộp đủ Mục 1 & 5!', 'info');
    } else if (!hasKpi && hasContest) {
      showSkToast('Chưa có chỉ số KPI (Mục 1) — đang mở ảnh Mục 5. Hãy thêm ảnh KPI để gộp đủ Mục 1 & 5!', 'info');
    }

    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) { }
    }

    const m = hasKpi ? selfHealMetrics({ ...activeM, period: skState.storePeriod }) : null;
    const a = m ? computeHealthAnalysis(m) : null;
    const cStats = (hasContest && tdMod && typeof tdMod.computeContestAnalytics === 'function')
      ? tdMod.computeContestAnalytics(contest)
      : null;

    const W = 1600;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    const headerH = 152;
    const sec1H = hasKpi ? 236 : 0;
    const rowH = 50;
    const grpBannerH = 52;
    const tableHeadH = 44;
    const nearBarH = 40;
    const grpGapY = 22;
    const sec5HeaderBlockH = 178; // section title + 4 stat pills + segmented bar
    const contestSections = (hasContest && tdMod && typeof tdMod.buildContestGroupSections === 'function')
      ? tdMod.buildContestGroupSections(contest, activeGroupDef ? activeGroupDef.id : 'all', false).filter((sec) => sec.rows.length > 0)
      : (hasContest ? [{ def: null, stats: cStats, rows: contest.items }] : []);
    const isSplitSec5 = !activeGroupDef && contestSections.length > 1;
    const sec5Layouts = contestSections.map((sec) => {
      const hasGrpBanner = Boolean(sec.def && isSplitSec5);
      const hasNearBar = hasGrpBanner && sec.stats && sec.stats.nearSorted && sec.stats.nearSorted.length > 0;
      const cardH = (hasGrpBanner ? grpBannerH : 0) + tableHeadH + sec.rows.length * rowH + (hasNearBar ? nearBarH : 0);
      return { ...sec, hasGrpBanner, hasNearBar, cardH };
    });
    const sec5TablesTotalH = sec5Layouts.reduce((acc, sl) => acc + sl.cardH, 0) + grpGapY * Math.max(0, sec5Layouts.length - 1);
    const sec5FooterH = isSplitSec5 ? (cStats && cStats.starMiss && cStats.starMiss.length ? 48 : 16) : 82;
    const sec5H = hasContest ? (sec5HeaderBlockH + sec5TablesTotalH + sec5FooterH) : 0;
    const H = 36 + headerH + (hasKpi ? 24 + sec1H : 0) + (hasContest ? 24 + sec5H : 0) + 32;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    let cursorY = 32;

    // 0. HEADER BANNER GỘP GỌN ĐẸP
    const heroGrad = ctx.createLinearGradient(36, cursorY, W - 36, cursorY + headerH);
    heroGrad.addColorStop(0, '#0f172a');
    heroGrad.addColorStop(0.55, '#1e293b');
    heroGrad.addColorStop(1, isRt ? '#7c2d12' : '#064e3b');
    drawRoundRect(ctx, 36, cursorY, W - 72, headerH, 22);
    ctx.fillStyle = heroGrad;
    ctx.fill();

    const storeTitle = (m && m.storeName) || (contest && contest.storePath) || (skState.storeCode ? `SIÊU THỊ ${skState.storeCode}` : 'SIÊU THỊ ĐIỆN MÁY XANH');
    let textLeftX = 68;

    if (a) {
      // Vòng điểm sức khoẻ bên trái
      const gcx = 122;
      const gcy = cursorY + headerH / 2;
      const gr = 50;
      ctx.beginPath();
      ctx.arc(gcx, gcy, gr, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 11;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(gcx, gcy, gr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (a.score / 100));
      ctx.strokeStyle = a.gaugeColor;
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 34px ${FONT}`;
      ctx.fillText(String(a.score), gcx, gcy + 8);
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText('/ 100 ĐIỂM', gcx, gcy + 27);
      ctx.textAlign = 'left';
      textLeftX = 204;
    }

    // Pill trạng thái & thời gian (tự căn rộng theo độ dài chữ)
    let pillX = textLeftX;
    ctx.font = `700 14px ${FONT}`;
    if (a) {
      const gradeTxt = `● ${a.grade}`;
      const gradeW = Math.ceil(ctx.measureText(gradeTxt).width) + 32;
      drawRoundRect(ctx, pillX, cursorY + 22, gradeW, 30, 15);
      ctx.fillStyle = a.gaugeColor;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(gradeTxt, pillX + 16, cursorY + 42);
      pillX += gradeW + 12;
    }
    if (skState.storeCode) {
      const codeTxt = `MÃ ST: ${skState.storeCode}`;
      const codeW = Math.ceil(ctx.measureText(codeTxt).width) + 32;
      drawRoundRect(ctx, pillX, cursorY + 22, codeW, 30, 15);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(codeTxt, pillX + 16, cursorY + 42);
      pillX += codeW + 12;
    }
    const dateBadgeTxt = (m && m.reportDate)
      ? `Chốt tới: ${m.reportDate}`
      : (contest && contest.capturedAt ? `Chụp: ${contest.capturedAt}` : '');
    if (dateBadgeTxt) {
      const dateW = Math.ceil(ctx.measureText(dateBadgeTxt).width) + 32;
      drawRoundRect(ctx, pillX, cursorY + 22, dateW, 30, 15);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(dateBadgeTxt, pillX + 16, cursorY + 42);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(`BÁO CÁO ${isRt ? 'REALTIME' : 'LŨY KẾ'} — ${storeTitle}`, textLeftX, cursorY + 96, W - textLeftX - 60);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `400 17px ${FONT}`;
    const subParts = [];
    if (hasKpi) subParts.push('Mục 1: Tổng quan Doanh thu & Lợi nhuận');
    if (hasContest) subParts.push(`Mục 5: ${contest.title}${contestGroupLabel ? ` · ${contestGroupLabel}` : ''} (${contest.items.length} chương trình)`);
    ctx.fillText(subParts.join('   •   '), textLeftX, cursorY + 129, W - textLeftX - 60);

    cursorY += headerH;

    // 1. MỤC 1 — TỔNG QUAN DOANH THU & LỢI NHUẬN
    if (hasKpi && m && a) {
      cursorY += 24;
      // Tiêu đề Mục 1
      ctx.beginPath();
      ctx.arc(46, cursorY + 14, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#16a34a';
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText('1. TỔNG QUAN DOANH THU & LỢI NHUẬN', 62, cursorY + 21);

      const row1Y = cursorY + 38;
      const cardGap = 20;
      const cardW4 = (W - 72 - cardGap * 3) / 4;
      const cardH4 = 192;

      const growthPosExp = (m.ttTb3tPct === null || m.ttTb3tPct >= 0) && (m.ssgPct === null || m.ssgPct >= 0);
      const kpi4 = [
        {
          accent: m.dtQuyDoi !== null && m.dtQuyDoi < 0 ? '#dc2626' : '#1c9ee8',
          label: isRt ? 'DT QUY ĐỔI REALTIME' : 'DT QUY ĐỔI LŨY KẾ',
          tag: isRt ? (m.reportDate || 'Hôm nay') : (m.reportDate ? `Tới ${m.reportDate}` : 'Lũy kế'),
          tagBg: '#f1f5f9', tagFg: '#475569',
          val: fmtRev(m.dtQuyDoi),
          valColor: m.dtQuyDoi !== null && m.dtQuyDoi < 0 ? '#dc2626' : '#000000',
          barPct: null, barColor: '#1c9ee8',
          sub1: `${isRt ? 'DT dự kiến ngày' : 'DT dự kiến tháng'}: ${fmtRev(m.dtDuKien)}`,
          sub2: `Khoản vay QĐ: ${fmtRev(m.dtKhoanVay)}${m.giaiNganKhoanVay !== null ? ` (giải ngân ${fmtInt(m.giaiNganKhoanVay)})` : ''}`
        },
        {
          accent: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#16a34a' : (m.htTargetDtPct !== null && m.htTargetDtPct >= 88 ? '#f59e0b' : '#dc2626'),
          label: isRt ? '% HT TARGET NGÀY' : '% HT TARGET DT',
          tag: m.htTargetDtPct !== null ? (m.htTargetDtPct >= 100 ? 'Vượt target' : 'Chưa đạt') : 'Chưa có',
          tagBg: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#dcfce7' : '#fee2e2',
          tagFg: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#15803d' : '#b91c1c',
          val: m.htTargetDtPct !== null ? `${fmtDec(m.htTargetDtPct)}%` : '—',
          valColor: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#15803d' : '#dc2626',
          barPct: m.htTargetDtPct !== null ? Math.min(100, Math.max(m.htTargetDtPct <= 0 ? 0 : 4, m.htTargetDtPct)) : 0,
          barColor: m.htTargetDtPct !== null && m.htTargetDtPct >= 100 ? '#16a34a' : '#dc2626',
          sub1: `${isRt ? 'Thực hiện' : 'Dự kiến'} ${fmtRev(isRt ? (m.dtQuyDoi !== null ? m.dtQuyDoi : m.dtDuKien) : m.dtDuKien)} / ${isRt ? 'Target ngày' : 'Target'} ${fmtRev(m.targetDt)}`,
          sub2: a.dtDiffTarget !== null ? `Chênh lệch: ${fmtSignedRev(a.dtDiffTarget)}` : ''
        },
        {
          accent: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#16a34a' : '#d97706',
          label: '% HT LNQĐ',
          tag: m.htLnqdPct !== null ? (m.htLnqdPct >= 100 ? 'Đạt chuẩn' : 'Cần đẩy') : 'Chưa có',
          tagBg: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#dcfce7' : '#fef3c7',
          tagFg: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#15803d' : '#b45309',
          val: m.htLnqdPct !== null ? `${fmtDec(m.htLnqdPct)}%` : '—',
          valColor: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#15803d' : '#b45309',
          barPct: m.htLnqdPct !== null ? Math.min(100, Math.max(m.htLnqdPct <= 0 ? 0 : 4, m.htLnqdPct)) : 0,
          barColor: m.htLnqdPct !== null && m.htLnqdPct >= 100 ? '#16a34a' : '#f59e0b',
          sub1: `Đạt ${fmtInt(m.lnqdActual)} / Target ${fmtInt(m.lnqdTarget)}`,
          sub2: a.lnqdDiffTarget !== null ? `Chênh lệch: ${a.lnqdDiffTarget >= 0 ? '+' : ''}${fmtInt(a.lnqdDiffTarget)}` : ''
        },
        {
          accent: growthPosExp ? '#16a34a' : '#f59e0b',
          label: 'TĂNG TRƯỞNG DT',
          tag: growthPosExp ? 'Tăng dương' : 'Biến động',
          tagBg: growthPosExp ? '#dcfce7' : '#fef3c7', tagFg: growthPosExp ? '#15803d' : '#b45309',
          isGrowthDual: true,
          tbPct: fmtSignedPct(m.ttTb3tPct),
          tbColor: m.ttTb3tPct !== null && m.ttTb3tPct < 0 ? '#dc2626' : '#15803d',
          tbSub: `TB3T: ${fmtRev(m.tb3tVal)}`,
          ssgPct: fmtSignedPct(m.ssgPct),
          ssgColor: m.ssgPct !== null && m.ssgPct < 0 ? '#dc2626' : '#15803d',
          ssgSub: `CK ${m.cungKyYear || ''}: ${fmtRev(m.cungKyVal)}`
        }
      ];

      kpi4.forEach((c, i) => {
        const x = 36 + i * (cardW4 + cardGap);
        drawRoundRect(ctx, x, row1Y, cardW4, cardH4, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        drawRoundRect(ctx, x, row1Y, cardW4, 6, 4);
        ctx.fillStyle = c.accent;
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.font = `700 15px ${FONT}`;
        ctx.fillText(c.label, x + 20, row1Y + 34);

        // Badge tag góc phải
        ctx.font = `700 12.5px ${FONT}`;
        const tw = ctx.measureText(c.tag).width + 18;
        drawRoundRect(ctx, x + cardW4 - tw - 16, row1Y + 17, tw, 24, 12);
        ctx.fillStyle = c.tagBg;
        ctx.fill();
        ctx.fillStyle = c.tagFg;
        ctx.textAlign = 'center';
        ctx.fillText(c.tag, x + cardW4 - tw / 2 - 16, row1Y + 33);
        ctx.textAlign = 'left';

        if (c.isGrowthDual) {
          const boxW = (cardW4 - 50) / 2;
          const boxY = row1Y + 56;
          const boxH = 114;
          [
            { title: 'VS TB 3 THÁNG', val: c.tbPct, col: c.tbColor, sub: c.tbSub },
            { title: isRt ? 'SSG NGÀY' : 'SSG LŨY KẾ', val: c.ssgPct, col: c.ssgColor, sub: c.ssgSub }
          ].forEach((g, gi) => {
            const gx = x + 20 + gi * (boxW + 10);
            drawRoundRect(ctx, gx, boxY, boxW, boxH, 12);
            ctx.fillStyle = '#f8fafc';
            ctx.fill();
            ctx.strokeStyle = '#e2e8f0';
            ctx.stroke();

            ctx.fillStyle = '#64748b';
            ctx.font = `700 12.5px ${FONT}`;
            ctx.fillText(g.title, gx + 12, boxY + 26, boxW - 24);
            ctx.fillStyle = g.col;
            ctx.font = `700 28px ${FONT}`;
            ctx.fillText(g.val, gx + 12, boxY + 68, boxW - 24);
            ctx.fillStyle = '#64748b';
            ctx.font = `400 13.5px ${FONT}`;
            ctx.fillText(g.sub, gx + 12, boxY + 96, boxW - 24);
          });
        } else {
          ctx.fillStyle = c.valColor;
          ctx.font = `700 40px ${FONT}`;
          ctx.fillText(c.val, x + 20, row1Y + 92);

          if (c.barPct !== null) {
            drawRoundRect(ctx, x + 20, row1Y + 108, cardW4 - 40, 10, 5);
            ctx.fillStyle = '#f1f5f9';
            ctx.fill();
            const fw = Math.round(((cardW4 - 40) * c.barPct) / 100);
            if (fw > 0) {
              drawRoundRect(ctx, x + 20, row1Y + 108, Math.max(10, fw), 10, 5);
              ctx.fillStyle = c.barColor;
              ctx.fill();
            }
          }

          ctx.fillStyle = '#334155';
          ctx.font = `700 15px ${FONT}`;
          ctx.fillText(c.sub1, x + 20, row1Y + 146, cardW4 - 40);
          ctx.fillStyle = '#64748b';
          ctx.font = `400 14.5px ${FONT}`;
          ctx.fillText(c.sub2, x + 20, row1Y + 170, cardW4 - 40);
        }
      });

      cursorY += sec1H;
    }

    // 2. MỤC 5 — PHÂN TÍCH BẢNG THI ĐUA SIÊU THỊ (BC THI ĐUA)
    if (hasContest && contest && cStats) {
      cursorY += 24;
      ctx.beginPath();
      ctx.arc(46, cursorY + 14, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(`5. PHÂN TÍCH BẢNG THI ĐUA SIÊU THỊ — ${contest.title}${contestGroupLabel ? ` · ${contestGroupLabel}` : ''}`, 62, cursorY + 21, W - 120);

      // 4 Stat Pills
      const statY = cursorY + 38;
      const statW = (W - 72 - 54) / 4;
      const statCards = [
        { lbl: 'TỔNG CHƯƠNG TRÌNH', val: `${cStats.total} CT (★ ${cStats.starCount})`, bg: '#ffffff', fg: '#0f172a', bd: '#cbd5e1' },
        { lbl: 'ĐẠT ĐÍCH (≥ 100%)', val: `${cStats.passCount} CT (${cStats.passRate}%)`, bg: '#f0fdf4', fg: '#15803d', bd: '#86efac' },
        { lbl: 'CẬN ĐÍCH (80–99%)', val: `${cStats.nearCount} CT (dễ kéo)`, bg: '#fffbeb', fg: '#b45309', bd: '#fcd34d' },
        { lbl: 'CHƯA ĐẠT (< 80%)', val: `${cStats.missCount} CT`, bg: '#fef2f2', fg: '#dc2626', bd: '#fca5a5' }
      ];
      statCards.forEach((st, i) => {
        const x = 36 + i * (statW + 18);
        drawRoundRect(ctx, x, statY, statW, 78, 14);
        ctx.fillStyle = st.bg;
        ctx.fill();
        ctx.strokeStyle = st.bd;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.font = `700 13.5px ${FONT}`;
        ctx.fillText(st.lbl, x + 20, statY + 28);
        ctx.fillStyle = st.fg;
        ctx.font = `700 24px ${FONT}`;
        ctx.fillText(st.val, x + 20, statY + 60);
      });

      // Segmented Bar (bo tròn 2 đầu sạch sẽ bằng clip)
      const segY = statY + 94;
      const segTotalW = W - 72;
      const passW = cStats.total ? Math.round((cStats.passCount / cStats.total) * segTotalW) : 0;
      const nearW = cStats.total ? Math.round((cStats.nearCount / cStats.total) * segTotalW) : 0;
      const missW = Math.max(0, segTotalW - passW - nearW);
      ctx.save();
      drawRoundRect(ctx, 36, segY, segTotalW, 14, 7);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.clip();
      if (passW > 0) {
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(36, segY, passW, 14);
      }
      if (nearW > 0) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(36 + passW, segY, nearW, 14);
      }
      if (missW > 0) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(36 + passW + nearW, segY, missW, 14);
      }
      ctx.restore();

      // Render các bảng nhóm (chia 3 bảng CE / DỊCH VỤ / ICT hoặc 1 bảng nhóm đang chọn)
      let tblCursorY = cursorY + sec5HeaderBlockH;
      sec5Layouts.forEach((sl) => {
        const g = sl.def;
        const gs = sl.stats;
        const cardH = sl.cardH;

        ctx.save();
        drawRoundRect(ctx, 36, tblCursorY, W - 72, cardH, 16);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.clip();

        let innerY = tblCursorY;
        if (sl.hasGrpBanner && g) {
          const gGrad = ctx.createLinearGradient(36, innerY, W - 36, innerY + grpBannerH);
          gGrad.addColorStop(0, g.hdrC1);
          gGrad.addColorStop(1, g.hdrC2);
          ctx.fillStyle = gGrad;
          ctx.fillRect(36, innerY, W - 72, grpBannerH);

          ctx.fillStyle = '#ffffff';
          ctx.font = `700 18.5px ${FONT}`;
          ctx.fillText(g.bannerTitle, 60, innerY + 33);

          const pills = [
            { t: `${gs.total} CT`, bg: '#ffffff', fg: g.hdrC1 },
            { t: `Đạt ${gs.passCount} (${gs.passRate}%)`, bg: '#dcfce7', fg: '#15803d' },
            { t: `Cận ${gs.nearCount}`, bg: '#fef3c7', fg: '#b45309' },
            { t: `Chưa đạt ${gs.missCount}`, bg: '#fee2e2', fg: '#b91c1c' }
          ];
          ctx.font = `700 13.5px ${FONT}`;
          let px = W - 54;
          for (let pi = pills.length - 1; pi >= 0; pi--) {
            const p = pills[pi];
            const pw = Math.ceil(ctx.measureText(p.t).width) + 24;
            px -= pw;
            drawRoundRect(ctx, px, innerY + 11, pw, 30, 15);
            ctx.fillStyle = p.bg;
            ctx.fill();
            ctx.fillStyle = p.fg;
            ctx.textAlign = 'center';
            ctx.fillText(p.t, px + pw / 2, innerY + 31);
            ctx.textAlign = 'left';
            px -= 10;
          }
          innerY += grpBannerH;
        }

        // Table Header
        if (g && !sl.hasGrpBanner) {
          const gGrad = ctx.createLinearGradient(36, innerY, W - 36, innerY + tableHeadH);
          gGrad.addColorStop(0, g.hdrC1);
          gGrad.addColorStop(1, g.hdrC2);
          ctx.fillStyle = gGrad;
          ctx.fillRect(36, innerY, W - 72, tableHeadH);
          ctx.fillStyle = '#ffffff';
        } else {
          ctx.fillStyle = g ? g.thBg : '#e2e8f0';
          ctx.fillRect(36, innerY, W - 72, tableHeadH);
          ctx.fillStyle = g ? g.thFg : '#0f172a';
        }
        ctx.font = `700 15px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('STT', 68, innerY + 28);
        ctx.textAlign = 'left';
        ctx.fillText((g && !sl.hasGrpBanner) ? `CHƯƠNG TRÌNH (${g.fullLabel})` : 'CHƯƠNG TRÌNH', 102, innerY + 28);
        ctx.textAlign = 'right';
        ctx.fillText('THỰC HIỆN', 760, innerY + 28);
        ctx.fillText(isRt ? 'TARGET NGÀY' : 'TARGET', 920, innerY + 28);
        ctx.fillText('CÒN THIẾU / VƯỢT', 1140, innerY + 28);
        ctx.textAlign = 'left';
        ctx.fillText(isRt ? '% HT NGÀY' : '% LŨY KẾ & DỰ KIẾN HT', 1178, innerY + 28);
        ctx.textAlign = 'right';
        ctx.fillText('HẠNG', 1536, innerY + 28);
        ctx.textAlign = 'left';
        innerY += tableHeadH;

        sl.rows.forEach((it, idx) => {
          const y = innerY + idx * rowH;
          if (it.star) {
            ctx.fillStyle = '#fffdf2';
            ctx.fillRect(36, y, W - 72, rowH);
          } else if (idx % 2 === 1) {
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(36, y, W - 72, rowH);
          }
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(36, y);
          ctx.lineTo(W - 36, y);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.fillStyle = '#64748b';
          ctx.font = `700 15px ${FONT}`;
          ctx.fillText(String(idx + 1), 68, y + 32);
          ctx.textAlign = 'left';

          const color = it.status === 'pass' ? '#15803d' : (it.status === 'near' ? '#d97706' : '#dc2626');
          ctx.fillStyle = it.star ? '#eab308' : color;
          ctx.font = `700 17.5px ${FONT}`;
          ctx.fillText(it.star ? '★' : '●', 100, y + 32);

          ctx.fillStyle = '#000000';
          ctx.font = `700 16.5px ${FONT}`;
          ctx.fillText(`${it.name} [${it.unit}]`, 126, y + 32, 515);

          ctx.textAlign = 'right';
          ctx.fillStyle = '#0f172a';
          ctx.font = `700 16.5px ${FONT}`;
          ctx.fillText(fmtContestValLocal(it.actual, it.unit), 760, y + 32);
          ctx.fillStyle = '#475569';
          ctx.fillText(fmtContestValLocal(it.target, it.unit), 920, y + 32);

          const gapStr = it.gap !== null
            ? (it.gap > 0 ? `Thiếu ${fmtContestValLocal(it.gap, it.unit)}` : `Vượt +${fmtContestValLocal(Math.abs(it.gap), it.unit)}`)
            : '—';
          ctx.fillStyle = it.gap !== null ? (it.gap > 0 ? (it.status === 'miss' ? '#dc2626' : '#b45309') : '#15803d') : '#94a3b8';
          ctx.fillText(gapStr, 1140, y + 32);

          // Progress bar + % Lũy kế / HT ngày
          const bx = 1178;
          const bw = 188;
          const barPctVal = isRt ? (it.projPct !== null ? it.projPct : (it.cumPct || 0)) : (it.cumPct || 0);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#64748b';
          ctx.font = `400 11.5px ${FONT}`;
          ctx.fillText(`${isRt ? 'HT ngày' : 'Lũy kế'}: ${fmtContestPctLocal(barPctVal)}`, bx, y + 17);

          drawRoundRect(ctx, bx, y + 24, bw, 12, 6);
          ctx.fillStyle = '#e2e8f0';
          ctx.fill();
          const fw = Math.min(bw, Math.max(8, Math.round((Math.min(100, barPctVal) / 100) * bw)));
          drawRoundRect(ctx, bx, y + 24, fw, 12, 6);
          ctx.fillStyle = color;
          ctx.fill();

          ctx.textAlign = 'right';
          ctx.fillStyle = color;
          ctx.font = `700 17.5px ${FONT}`;
          ctx.fillText(fmtContestPctLocal(it.projPct), 1468, y + 33);

          ctx.fillStyle = '#64748b';
          ctx.font = `700 15.5px ${FONT}`;
          ctx.fillText(it.rank || '—', 1536, y + 33);
          ctx.textAlign = 'left';
        });
        innerY += sl.rows.length * rowH;

        if (sl.hasNearBar && g && gs) {
          ctx.fillStyle = '#fffbeb';
          ctx.fillRect(36, innerY, W - 72, nearBarH);
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(36, innerY);
          ctx.lineTo(W - 36, innerY);
          ctx.stroke();
          ctx.fillStyle = '#b45309';
          ctx.font = `700 14.5px ${FONT}`;
          const gNearTip = `🔥 Ưu tiên kéo Cận đích ${g.fullLabel} (${gs.nearCount}): ${gs.nearSorted.map((i) => `${i.name} (${fmtContestPctLocal(i.projPct)}, thiếu ${fmtContestValLocal(i.gap, i.unit)})`).join('  •  ')}`;
          ctx.fillText(gNearTip, 56, innerY + 25, W - 112);
        }

        ctx.restore();

        // Viền ngoài bảng sắc nét đè lên trên sau khi restore clip
        drawRoundRect(ctx, 36, tblCursorY, W - 72, cardH, 16);
        ctx.strokeStyle = g ? g.border : '#cbd5e1';
        ctx.lineWidth = g ? 2 : 1.5;
        ctx.stroke();

        tblCursorY += cardH + grpGapY;
      });

      // Footer gợi ý nhanh kéo cận đích & trọng điểm
      const fy = tblCursorY - grpGapY + 22;
      if (!isSplitSec5) {
        ctx.fillStyle = '#b45309';
        ctx.font = `700 15.5px ${FONT}`;
        const nearTip = cStats.nearSorted.length
          ? `🔥 Ưu tiên kéo Cận đích (${cStats.nearCount}): ${cStats.nearSorted.map((i) => `${i.name} (${fmtContestPctLocal(i.projPct)}, thiếu ${fmtContestValLocal(i.gap, i.unit)})`).join('  •  ')}`
          : `✅ Tổng hợp ${cStats.total} chương trình thi đua (${cStats.passCount} đạt đích).`;
        ctx.fillText(nearTip, 42, fy + 16, W - 84);
      }

      if (cStats.starMiss.length) {
        ctx.fillStyle = '#dc2626';
        ctx.font = `700 15.5px ${FONT}`;
        const starTip = `⭐ Trọng điểm (★) cần đẩy gấp: ${cStats.starMiss.map((i) => `${i.name} (${fmtContestPctLocal(i.projPct)}, thiếu ${fmtContestValLocal(i.gap, i.unit)})`).join('  •  ')}`;
        ctx.fillText(starTip, 42, isSplitSec5 ? fy + 14 : fy + 44, W - 84);
      }
    }

    const dataUrl = canvas.toDataURL('image/png');
    const safeDate = ((m && m.reportDate) || 'hom-nay').replace(/[^0-9a-zA-Z]+/g, '-');
    const blob = dataUrlToPngBlob(dataUrl);
    openPngPreviewModal({
      title: `Xem Trước Ảnh Tổng Quan${contestGroupLabel ? ` (${contestGroupLabel})` : ''} — ${storeTitle}`,
      fileName: `bao-cao-muc-1-va-5${contestGroupSlug ? `-nhom-${contestGroupSlug}` : ''}-${safeDate}.png`,
      dataUrl,
      blob
    });
  }

  // ---------------- MODAL XEM TRƯỚC & SAO CHÉP ẢNH PNG QUA ZALO (KHÔNG AUTO TẢI) ----------------
  const skPngPreviewState = {
    dataUrl: '',
    blob: null,
    fileName: 'suc-khoe-sieu-thi.png',
    resetTimer: null
  };

  function dataUrlToPngBlob(dataUrl) {
    try {
      const parts = String(dataUrl || '').split(',');
      if (parts.length < 2) return null;
      const bin = atob(parts[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: 'image/png' });
    } catch (e) {
      return null;
    }
  }

  function setPngPreviewBanner(text, tone = 'info') {
    const el = document.getElementById('skPngStatusBanner');
    if (!el) return;
    el.className = `sk-png-banner is-${tone}`;
    el.textContent = text;
  }

  function resetPngCopyBtnVisual() {
    const btn = document.getElementById('skPngBtnCopy');
    if (!btn) return;
    btn.classList.remove('is-copied');
    btn.textContent = '📋 Sao chép ảnh (dán Zalo)';
  }

  function openPngPreviewModal({ title, fileName, dataUrl, blob }) {
    const modal = document.getElementById('skPngPreviewModal');
    const titleEl = document.getElementById('skPngPreviewTitle');
    const imgEl = document.getElementById('skPngPreviewImg');
    if (!modal || !imgEl) return;

    skPngPreviewState.dataUrl = dataUrl || '';
    skPngPreviewState.blob = blob || dataUrlToPngBlob(dataUrl);
    skPngPreviewState.fileName = fileName || 'suc-khoe-sieu-thi.png';
    if (skPngPreviewState.resetTimer) {
      clearTimeout(skPngPreviewState.resetTimer);
      skPngPreviewState.resetTimer = null;
    }
    resetPngCopyBtnVisual();

    if (titleEl) titleEl.textContent = title || 'Xem Trước & Sao Chép Ảnh';
    imgEl.src = skPngPreviewState.dataUrl;
    setPngPreviewBanner('💡 Bấm "Sao chép ảnh (dán Zalo)" bên dưới, hoặc chuột phải / nhấn giữ trực tiếp vào ảnh để sao chép dán qua Zalo.', 'info');

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closePngPreviewModal() {
    const modal = document.getElementById('skPngPreviewModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function copyPreviewPngToClipboard() {
    const blob = skPngPreviewState.blob || dataUrlToPngBlob(skPngPreviewState.dataUrl);
    if (!blob) {
      setPngPreviewBanner('Chưa có ảnh để sao chép. Vui lòng thử xuất lại.', 'warn');
      return false;
    }
    const canCopy = Boolean(
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    );
    if (!canCopy) {
      setPngPreviewBanner('ℹ️ Trình duyệt không hỗ trợ copy tự động — bạn hãy nhấn giữ (điện thoại) hoặc chuột phải (máy tính) vào ảnh bên dưới rồi chọn "Sao chép ảnh" để dán qua Zalo.', 'warn');
      showSkToast('Hãy nhấn giữ / chuột phải vào ảnh rồi chọn Sao chép ảnh!', 'info');
      return false;
    }
    try {
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      const btn = document.getElementById('skPngBtnCopy');
      if (btn) {
        if (skPngPreviewState.resetTimer) clearTimeout(skPngPreviewState.resetTimer);
        btn.classList.add('is-copied');
        btn.textContent = '✅ Đã copy! Dán vào Zalo ngay';
        skPngPreviewState.resetTimer = setTimeout(resetPngCopyBtnVisual, 2600);
      }
      setPngPreviewBanner('✅ Đã sao chép ảnh thành công! Mở Zalo và bấm Ctrl+V / Dán để gửi ngay.', 'success');
      showSkToast('Đã sao chép ảnh! Dán trực tiếp vào Zalo ngay.', 'success');
      return true;
    } catch (err) {
      setPngPreviewBanner('ℹ️ Không copy tự động được trên trình duyệt này — hãy nhấn giữ hoặc chuột phải vào ảnh rồi chọn "Sao chép ảnh" để dán qua Zalo.', 'warn');
      showSkToast('Hãy nhấn giữ / chuột phải vào ảnh rồi chọn Sao chép ảnh!', 'info');
      return false;
    }
  }

  function downloadPreviewPngManually() {
    if (!skPngPreviewState.dataUrl) return;
    const aEl = document.createElement('a');
    aEl.href = skPngPreviewState.dataUrl;
    aEl.download = skPngPreviewState.fileName || 'suc-khoe-sieu-thi.png';
    document.body.appendChild(aEl);
    aEl.click();
    setTimeout(() => { if (aEl.parentNode) aEl.parentNode.removeChild(aEl); }, 400);
    showSkToast('Đã tải ảnh về máy!', 'success');
  }

  // ---------------- MODALS: CHỈNH SỐ LIỆU & XEM ẢNH GỐC ----------------
  function setVal(id, v) {
    const el = document.getElementById(id);
    if (el) el.value = (v === null || v === undefined) ? '' : String(v);
  }

  function getNumVal(id) {
    const el = document.getElementById(id);
    if (!el || String(el.value).trim() === '') return null;
    return parseFormattedNumber(el.value);
  }

  function applyCustomStoreNameInMemory(rawName, touchTimestamps = false) {
    const trimmed = String(rawName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    const heroName = trimmed ? cleanStoreNameLabel(trimmed) : '';
    skState.customStoreName = trimmed;
    if (!trimmed) return [];
    const nowTs = Date.now();
    const touchedKeys = ['customStoreName'];
    if (skState.current) {
      skState.current = {
        ...skState.current,
        storeName: heroName,
        ...(touchTimestamps ? { updatedAt: nowTs } : {})
      };
      touchedKeys.push('current');
    }
    if (skState.realtimeCurrent) {
      skState.realtimeCurrent = {
        ...skState.realtimeCurrent,
        storeName: heroName,
        ...(touchTimestamps ? { updatedAt: nowTs } : {})
      };
      touchedKeys.push('realtimeCurrent');
    }
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    if (tdMod && typeof tdMod.getContest === 'function' && typeof tdMod.setContest === 'function') {
      ['cumulative', 'realtime'].forEach((p) => {
        const curC = tdMod.getContest(p);
        if (curC) {
          tdMod.setContest({
            ...curC,
            storePath: trimmed,
            ...(touchTimestamps ? { updatedAt: nowTs } : {})
          }, p);
          touchedKeys.push(p === 'realtime' ? 'realtimeContest' : 'contest');
        }
      });
    }
    if (skState.storeCode) {
      upsertSavedStore({ code: skState.storeCode, storeName: heroName, touchTime: false });
    }
    return touchedKeys;
  }

  function openStoreNameModal() {
    const modal = document.getElementById('skStoreNameModal');
    const inp = document.getElementById('skStoreNameInput');
    const errEl = document.getElementById('skStoreNameError');
    if (!modal || !inp) return;
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const curContest = tdMod && typeof tdMod.getContest === 'function'
      ? (tdMod.getContest(skState.storePeriod) || tdMod.getContest('cumulative') || tdMod.getContest('realtime'))
      : null;
    const curM = getActiveMetrics() || skState.current || skState.realtimeCurrent;
    const currentName = skState.customStoreName
      || (curContest && curContest.storePath)
      || (curM && curM.storeName)
      || (skState.storeCode ? `SIÊU THỊ ${skState.storeCode}` : '');
    inp.value = currentName;
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.remove('is-visible');
    }
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      try {
        inp.focus();
        inp.select();
      } catch (e) { }
    }, 60);
  }

  function closeStoreNameModal() {
    const modal = document.getElementById('skStoreNameModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitStoreNameModal() {
    const inp = document.getElementById('skStoreNameInput');
    const errEl = document.getElementById('skStoreNameError');
    if (!inp) return;
    const nextName = String(inp.value || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!nextName || nextName.length < 2) {
      if (errEl) {
        errEl.textContent = 'Vui lòng nhập tên siêu thị hợp lệ (tối thiểu 2 ký tự).';
        errEl.classList.add('is-visible');
      }
      inp.focus();
      return;
    }
    const syncKeys = applyCustomStoreNameInMemory(nextName, true);
    renderAuthViewState();
    renderDashboard();
    closeStoreNameModal();
    const synced = await syncActiveStoreToCloud(syncKeys);
    showSkToast(
      synced
        ? `✅ Đã đổi & đồng bộ tên siêu thị cho mã ST ${skState.storeCode}!`
        : `Đã lưu tên siêu thị trên máy (chưa đồng bộ được Cloud — sẽ tự thử lại).`,
      synced ? 'success' : 'info'
    );
  }

  function openEditModal() {
    const modal = document.getElementById('skEditModal');
    if (!modal) return;
    const m = selfHealMetrics(getActiveMetrics() || { ...SK_SAMPLE_DATA, period: skState.storePeriod });
    setVal('skEdStoreName', m.storeName);
    setVal('skEdReportDate', m.reportDate);
    setVal('skEdDtQuyDoi', m.dtQuyDoi);
    setVal('skEdDtDuKien', m.dtDuKien);
    setVal('skEdTargetDt', m.targetDt);
    setVal('skEdHtTargetDtPct', m.htTargetDtPct);
    setVal('skEdDtKhoanVay', m.dtKhoanVay);
    setVal('skEdTtTb3tPct', m.ttTb3tPct);
    setVal('skEdTb3tVal', m.tb3tVal);
    setVal('skEdSsgPct', m.ssgPct);
    setVal('skEdCungKyVal', m.cungKyVal);
    setVal('skEdLnqdActual', m.lnqdActual);
    setVal('skEdLnqdTarget', m.lnqdTarget);
    setVal('skEdHtLnqdPct', m.htLnqdPct);
    setVal('skEdTlpvtcPct', m.tlpvtcPct);
    setVal('skEdBills', m.bills);
    setVal('skEdCustomers', m.customers);
    setVal('skEdEbillPct', m.ebillPct);
    setVal('skEdEbillCount', m.ebillCount);
    setVal('skEdEbillTotal', m.ebillTotal);
    setVal('skEdTraChamPct', m.traChamPct);
    setVal('skEdComboCount', m.comboCount);
    setVal('skEdComboProjected', m.comboProjected);
    setVal('skEdComboGrowthPct', m.comboGrowthPct);
    setVal('skEdComboPrevCount', m.comboPrevCount);
    setVal('skEdComboCE', m.comboCE);
    setVal('skEdComboGD', m.comboGD);

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeEditModal() {
    const modal = document.getElementById('skEditModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function submitEditModal() {
    const prev = getActiveMetrics() || {};
    const nextDtDuKien = getNumVal('skEdDtDuKien');
    const nextTargetDt = getNumVal('skEdTargetDt');
    let nextHtTargetDtPct = getNumVal('skEdHtTargetDtPct');

    const targetOrProjChanged = (
      (nextTargetDt !== null && prev.targetDt !== null && Math.abs(nextTargetDt - prev.targetDt) >= 0.01) ||
      (nextDtDuKien !== null && prev.dtDuKien !== null && Math.abs(nextDtDuKien - prev.dtDuKien) >= 0.01)
    );
    const htPctUnchanged = (
      nextHtTargetDtPct !== null && prev.htTargetDtPct !== null && Math.abs(nextHtTargetDtPct - prev.htTargetDtPct) < 0.05
    );
    if (targetOrProjChanged && htPctUnchanged && nextDtDuKien !== null && nextTargetDt !== null && nextTargetDt > 0) {
      nextHtTargetDtPct = Math.round(((nextDtDuKien / nextTargetDt) * 100) * 10) / 10;
    }

    const updated = selfHealMetrics({
      ...prev,
      storeName: String((document.getElementById('skEdStoreName') || {}).value || 'SIÊU THỊ ĐIỆN MÁY XANH').trim(),
      reportDate: String((document.getElementById('skEdReportDate') || {}).value || '').trim(),
      dtQuyDoi: getNumVal('skEdDtQuyDoi'),
      dtDuKien: nextDtDuKien,
      targetDt: nextTargetDt,
      origTargetDt: prev.origTargetDt || prev.targetDt || nextTargetDt,
      htTargetDtPct: nextHtTargetDtPct,
      dtKhoanVay: getNumVal('skEdDtKhoanVay'),
      ttTb3tPct: getNumVal('skEdTtTb3tPct'),
      tb3tVal: getNumVal('skEdTb3tVal'),
      ssgPct: getNumVal('skEdSsgPct'),
      cungKyVal: getNumVal('skEdCungKyVal'),
      lnqdActual: getNumVal('skEdLnqdActual'),
      lnqdTarget: getNumVal('skEdLnqdTarget'),
      htLnqdPct: getNumVal('skEdHtLnqdPct'),
      tlpvtcPct: getNumVal('skEdTlpvtcPct'),
      bills: getNumVal('skEdBills'),
      customers: getNumVal('skEdCustomers'),
      ebillPct: getNumVal('skEdEbillPct'),
      ebillCount: getNumVal('skEdEbillCount'),
      ebillTotal: getNumVal('skEdEbillTotal'),
      traChamPct: getNumVal('skEdTraChamPct'),
      comboCount: getNumVal('skEdComboCount'),
      comboProjected: getNumVal('skEdComboProjected'),
      comboGrowthPct: getNumVal('skEdComboGrowthPct'),
      comboPrevCount: getNumVal('skEdComboPrevCount'),
      comboCE: getNumVal('skEdComboCE'),
      comboGD: getNumVal('skEdComboGD'),
      updatedAt: Date.now(),
      sourceMode: 'edited',
      period: skState.storePeriod
    });
    const editPeriod = skState.storePeriod;
    if (nextTargetDt !== null && nextTargetDt > 0) {
      const nowEd = Date.now();
      const origEd = updated.origTargetDt || nextTargetDt;
      const isBackToOrigEd = Math.abs(nextTargetDt - origEd) < 0.01;
      const prevOvEd = (skState.targetOverrides && skState.targetOverrides[editPeriod]) || {};
      skState.targetOverrides[editPeriod] = normalizeTargetOverrideEntry({
        ...prevOvEd,
        period: editPeriod,
        periodKey: getCurrentPeriodKey(editPeriod),
        targetDt: isBackToOrigEd ? null : nextTargetDt,
        origTargetDt: origEd,
        updatedAt: nowEd,
        clearedAt: isBackToOrigEd ? nowEd : (prevOvEd.clearedAt || 0)
      }, editPeriod);
      skState.targetOverrides.updatedAt = Math.max((skState.targetOverrides.updatedAt || 0) + 1, nowEd);
      saveTargetLocalCache();
    }
    setActiveMetrics(updated, editPeriod, true);
    renderDashboard();
    closeEditModal();
    syncTargetOverridesToCloud();
    syncActiveStoreToCloud([editPeriod === 'realtime' ? 'realtimeCurrent' : 'current', 'targetOverrides']);
    showSkToast(`Đã cập nhật & đồng bộ số liệu mã ST ${skState.storeCode}!`, 'success');
  }

  // ---------------- MODAL ĐIỀU CHỈNH TARGET DT (MỤC 1) & TARGET NGÀNH HÀNG (MỤC 5) ----------------
  const taState = {
    hasM1: false,
    hasM5: false,
    m1DtQuyDoi: null,
    m1DtDuKien: null,
    m1OrigTargetDt: null,
    m1OldTargetDt: null,
    m1OldHtPct: null,
    m1DraftTargetDt: null,
    m5Items: [],
    m5FallbackFactor: 1,
    m5Search: ''
  };

  function stripVnSimple(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function fmtTaInputVal(val, unit) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '';
    const num = Number(val);
    if (unit === 'SL' && Math.abs(num - Math.round(num)) < 0.001) return String(Math.round(num));
    if (Math.abs(num - Math.round(num)) < 0.001) return String(Math.round(num));
    return String(Math.round(num * 100) / 100);
  }

  function updateTaSliderVisual(sliderEl, valEl, actualPct, syncThumb = true) {
    if (!sliderEl) return;
    const min = Number(sliderEl.min) || -50;
    const max = Number(sliderEl.max) || 100;
    const span = Math.max(1, max - min);
    const pctNum = (actualPct !== null && actualPct !== undefined && Number.isFinite(Number(actualPct)))
      ? Number(actualPct)
      : 0;
    const clamped = Math.max(min, Math.min(max, Math.round(pctNum)));
    if (syncThumb) sliderEl.value = String(clamped);

    const zeroFrac = ((0 - min) / span) * 100;
    const curFrac = ((clamped - min) / span) * 100;
    const lo = Math.min(zeroFrac, curFrac).toFixed(2);
    const hi = Math.max(zeroFrac, curFrac).toFixed(2);
    const fillCol = pctNum < -0.05 ? '#f59e0b' : '#16a34a';
    sliderEl.style.setProperty(
      '--sk-sl-bg',
      `linear-gradient(to right, #cbd5e1 0%, #cbd5e1 ${lo}%, ${fillCol} ${lo}%, ${fillCol} ${hi}%, #cbd5e1 ${hi}%, #cbd5e1 100%)`
    );
    sliderEl.classList.toggle('is-neg', pctNum < -0.05);

    if (valEl) {
      const rounded1 = Math.round(pctNum * 10) / 10;
      const disp = Math.abs(rounded1) < 0.05
        ? '0%'
        : `${rounded1 > 0 ? '+' : ''}${Math.abs(rounded1 - Math.round(rounded1)) < 0.05 ? Math.round(rounded1) : rounded1.toFixed(1)}%`;
      valEl.textContent = disp;
      valEl.classList.toggle('is-pos', rounded1 > 0.05);
      valEl.classList.toggle('is-neg', rounded1 < -0.05);
    }
  }

  function renderTaM1LivePreview() {
    const metaEl = document.getElementById('skTaM1Meta');
    const prevEl = document.getElementById('skTaM1LivePreview');
    const badgeEl = document.getElementById('skTaM1StatusBadge');
    const inpEl = document.getElementById('skTaTargetDtInput');
    const unitEl = document.getElementById('skTaTargetDtUnit');
    const sliderEl = document.getElementById('skTaDtSlider');
    const sliderValEl = document.getElementById('skTaDtSliderVal');
    if (!taState.hasM1) return;

    const isRtTa = skState.storePeriod === 'realtime';
    const dtProj = isRtTa
      ? (taState.m1DtQuyDoi !== null ? taState.m1DtQuyDoi : taState.m1DtDuKien)
      : taState.m1DtDuKien;
    const orig = taState.m1OrigTargetDt;
    const nextT = taState.m1DraftTargetDt;
    const valid = nextT !== null && Number.isFinite(nextT) && nextT > 0;
    const rawDeltaPct = (valid && orig && orig > 0) ? (((nextT - orig) / orig) * 100) : 0;
    updateTaSliderVisual(sliderEl, sliderValEl, rawDeltaPct, true);

    if (unitEl) {
      if (!valid) {
        unitEl.textContent = 'tr / tỷ';
        unitEl.classList.add('is-tr');
      } else if (Math.abs(Math.round(nextT)) < 1000) {
        unitEl.textContent = 'tr';
        unitEl.classList.add('is-tr');
      } else {
        unitEl.textContent = 'tỷ';
        unitEl.classList.remove('is-tr');
      }
    }

    if (metaEl) {
      metaEl.innerHTML = `
        <span>DT Lũy kế: <strong>${fmtRev(taState.m1DtQuyDoi)}</strong></span>
        <span>•</span>
        <span>DT Dự kiến: <strong>${fmtRev(dtProj)}</strong></span>
        ${orig ? `<span>•</span><span>Target gốc: <strong>${fmtRev(orig)}</strong></span>` : ''}`;
    }

    if (inpEl) {
      const isMod = valid && orig !== null && Math.abs(nextT - orig) >= 0.5;
      inpEl.classList.toggle('is-modified', isMod);
    }

    if (!valid || dtProj === null) {
      if (badgeEl) {
        badgeEl.className = 'sk-ta-badge';
        badgeEl.textContent = valid ? 'Chưa có DT dự kiến' : 'Nhập số > 0';
      }
      if (prevEl) {
        prevEl.className = 'sk-ta-m1-preview';
        prevEl.innerHTML = `<div class="sk-ta-prev-lbl">Mô phỏng % HT Target DT</div>
          <div class="sk-ta-prev-pct">—</div>
          <div class="sk-ta-prev-sub">Gõ số target (VD: <strong>999</strong> → <strong>999 tr</strong>, <strong>1000</strong> → <strong>1,000 tỷ</strong>) để xem % hoàn thành mới ngay lập tức.</div>`;
      }
      return;
    }

    const newPct = Math.round(((dtProj / nextT) * 100) * 10) / 10;
    const diff = Math.round(dtProj - nextT);
    const deltaPctVsOrig = (orig && orig > 0) ? Math.round((((nextT - orig) / orig) * 100) * 10) / 10 : 0;
    const tone = newPct >= 100 ? 'is-good' : (newPct >= 88 ? 'is-warn' : 'is-bad');

    if (badgeEl) {
      badgeEl.className = `sk-ta-badge ${tone}`;
      badgeEl.textContent = newPct >= 100
        ? `Vượt target (${fmtDec(newPct)}%)`
        : `Chưa đạt (${fmtDec(newPct)}%)`;
    }
    if (prevEl) {
      prevEl.className = `sk-ta-m1-preview ${tone}`;
      const changedPct = taState.m1OldHtPct !== null && Math.abs(newPct - taState.m1OldHtPct) >= 0.05;
      prevEl.innerHTML = `
        <div class="sk-ta-prev-lbl">% HT Target DT sau điều chỉnh</div>
        <div class="sk-ta-prev-pct ${tone}">${fmtDec(newPct)}%</div>
        <div class="sk-ta-prev-sub">
          ${changedPct ? `Trước đó: <strong>${fmtDec(taState.m1OldHtPct)}%</strong> → Mới: <strong>${fmtDec(newPct)}%</strong><br>` : ''}
          Target mới: <strong>${fmtRev(nextT)}</strong> • ${diff >= 0 ? `Vượt <strong>${fmtSignedRev(diff)}</strong>` : `Thiếu <strong>${fmtRev(Math.abs(diff))}</strong>`}
          ${orig && Math.abs(deltaPctVsOrig) >= 0.1 ? `<br>So Target gốc: <strong>${deltaPctVsOrig > 0 ? '+' : ''}${fmtDec(deltaPctVsOrig)}%</strong> (${fmtRev(orig)} → ${fmtRev(nextT)})` : ''}
        </div>`;
    }
  }

  function computeTaDraftItemLive(it) {
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    if (tdMod && typeof tdMod.computeAdjustedContestItem === 'function') {
      return tdMod.computeAdjustedContestItem(it, it.draftTarget, taState.m5FallbackFactor);
    }
    const nt = Number(it.draftTarget);
    const valid = Number.isFinite(nt) && nt > 0;
    const cumPct = (valid && it.actual !== null) ? Math.round(((it.actual / nt) * 100) * 10) / 10 : it.cumPct;
    const baseT = it.origTarget || it.target || nt;
    const baseP = it.origProjPct !== null && it.origProjPct !== undefined ? it.origProjPct : it.projPct;
    const projPct = (valid && baseT > 0 && baseP !== null)
      ? (Math.abs(nt - baseT) < 0.005 ? baseP : Math.round((baseP * (baseT / nt)) * 10) / 10)
      : it.projPct;
    const gap = (valid && it.actual !== null) ? Math.round((nt - it.actual) * 100) / 100 : it.gap;
    const status = projPct >= 100 ? 'pass' : (projPct >= 80 ? 'near' : 'miss');
    return { ...it, target: nt, cumPct, projPct, gap, status };
  }

  function renderTaM5LiveStats() {
    const el = document.getElementById('skTaM5LiveStats');
    if (!el) return;
    if (!taState.hasM5) {
      el.innerHTML = '';
      return;
    }
    let pass = 0, near = 0, miss = 0, modified = 0;
    taState.m5Items.forEach((it) => {
      const sim = computeTaDraftItemLive(it);
      if (sim.status === 'pass') pass++;
      else if (sim.status === 'near') near++;
      else miss++;
      if (it.origTarget && it.draftTarget !== null && Math.abs(it.draftTarget - it.origTarget) >= 0.005) {
        modified++;
      }
    });
    el.innerHTML = `
      <span class="sk-ta-lpill is-pass">✓ Đạt: ${pass}</span>
      <span class="sk-ta-lpill is-near">● Cận đích: ${near}</span>
      <span class="sk-ta-lpill is-miss">✕ Chưa đạt: ${miss}</span>
      ${modified > 0 ? `<span class="sk-target-adj-badge">Đã chỉnh ${modified} NH</span>` : ''}`;
  }

  function updateTaM5RowCellsInPlace(trEl, it) {
    if (!trEl || !it) return;
    const sim = computeTaDraftItemLive(it);
    const isMod = Boolean(it.origTarget && it.draftTarget !== null && Math.abs(it.draftTarget - it.origTarget) >= 0.005);
    trEl.classList.toggle('is-row-changed', isMod);
    const inp = trEl.querySelector('.sk-ta-cat-input');
    if (inp) inp.classList.toggle('is-modified', isMod);

    const gapTd = trEl.querySelector('[data-ta-cell="gap"]');
    if (gapTd) {
      if (sim.gap === null) {
        gapTd.innerHTML = '<span class="sk-td-gap-muted">—</span>';
      } else if (sim.gap > 0) {
        gapTd.innerHTML = `<span class="sk-td-gap ${sim.status === 'miss' ? 'is-miss' : 'is-near'}">Thiếu ${fmtContestValLocal(sim.gap, it.unit)}</span>`;
      } else {
        gapTd.innerHTML = `<span class="sk-td-gap is-pass">Vượt +${fmtContestValLocal(Math.abs(sim.gap), it.unit)}</span>`;
      }
    }

    const projTd = trEl.querySelector('[data-ta-cell="proj"]');
    if (projTd) {
      const tone = sim.status === 'pass' ? 'is-pass' : (sim.status === 'near' ? 'is-near' : 'is-miss');
      const changedP = it.origProjPct !== null && sim.projPct !== null && Math.abs(sim.projPct - it.origProjPct) >= 0.05;
      projTd.innerHTML = `<span class="sk-ta-proj-badge ${tone}">
        ${changedP ? `<span class="sk-ta-proj-old">${fmtContestPctLocal(it.origProjPct)}</span>` : ''}
        <span>${fmtContestPctLocal(sim.projPct)}</span>
      </span>`;
    }
  }

  function getFilteredTaM5Items() {
    const q = stripVnSimple(taState.m5Search || '').trim();
    if (!q) return taState.m5Items;
    return taState.m5Items.filter((it) => stripVnSimple(it.name).includes(q));
  }

  function renderTaM5Table() {
    const tbody = document.getElementById('skTaM5Rows');
    if (!tbody) return;
    if (!taState.hasM5) {
      tbody.innerHTML = '';
      renderTaM5LiveStats();
      return;
    }

    const visible = getFilteredTaM5Items();
    if (!visible.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:18px;color:#64748b;">Không tìm thấy ngành hàng phù hợp.</td></tr>`;
      renderTaM5LiveStats();
      return;
    }

    tbody.innerHTML = visible.map((it) => {
      const sim = computeTaDraftItemLive(it);
      const isMod = Boolean(it.origTarget && it.draftTarget !== null && Math.abs(it.draftTarget - it.origTarget) >= 0.005);
      const tone = sim.status === 'pass' ? 'is-pass' : (sim.status === 'near' ? 'is-near' : 'is-miss');
      const gapHtml = sim.gap === null
        ? '<span class="sk-td-gap-muted">—</span>'
        : (sim.gap > 0
            ? `<span class="sk-td-gap ${sim.status === 'miss' ? 'is-miss' : 'is-near'}">Thiếu ${fmtContestValLocal(sim.gap, it.unit)}</span>`
            : `<span class="sk-td-gap is-pass">Vượt +${fmtContestValLocal(Math.abs(sim.gap), it.unit)}</span>`);
      const changedP = it.origProjPct !== null && sim.projPct !== null && Math.abs(sim.projPct - it.origProjPct) >= 0.05;
      return `
        <tr class="${it.star ? 'is-star-row' : ''}${isMod ? ' is-row-changed' : ''}" data-ta-idx="${it.idx}">
          <td>
            <div class="sk-td-prog-cell">
              ${it.star ? `<span class="sk-td-star" title="Trọng điểm">★</span>` : `<span class="sk-td-dot ${tone}"></span>`}
              <span class="sk-td-prog-name">${escapeHtml(it.name)}</span>
              <span class="sk-td-unit-tag${it.unit === 'SL' ? ' is-sl' : ''}">${escapeHtml(it.unit)}</span>
            </div>
          </td>
          <td class="sk-td-num">${fmtContestValLocal(it.actual, it.unit)}</td>
          <td class="sk-td-num sk-td-target">${fmtContestValLocal(it.origTarget, it.unit)}</td>
          <td style="text-align:right;">
            <input type="text" inputmode="decimal" class="sk-input sk-ta-cat-input${isMod ? ' is-modified' : ''}"
              data-ta-cat-input="${it.idx}" value="${escapeHtml(fmtTaInputVal(it.draftTarget, it.unit))}"
              aria-label="Target mới cho ${escapeHtml(it.name)}">
          </td>
          <td class="sk-td-num" data-ta-cell="gap">${gapHtml}</td>
          <td class="sk-td-num" data-ta-cell="proj">
            <span class="sk-ta-proj-badge ${tone}">
              ${changedP ? `<span class="sk-ta-proj-old">${fmtContestPctLocal(it.origProjPct)}</span>` : ''}
              <span>${fmtContestPctLocal(sim.projPct)}</span>
            </span>
          </td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-ta-cat-input]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.getAttribute('data-ta-cat-input'));
        const item = taState.m5Items.find((x) => x.idx === idx);
        if (!item) return;
        const parsed = parseFormattedNumber(inp.value);
        if (parsed !== null && parsed > 0) {
          item.draftTarget = parsed;
        }
        const tr = inp.closest('tr');
        updateTaM5RowCellsInPlace(tr, item);
        renderTaM5LiveStats();
      });
    });

    renderTaM5LiveStats();
  }

  function openTargetAdjustModal(focusSection = 'm1') {
    const modal = document.getElementById('skTargetAdjustModal');
    if (!modal) return;

    const activeM = getActiveMetrics();
    const m = activeM ? selfHealMetrics({ ...activeM, period: skState.storePeriod }) : null;
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const contest = (tdMod && typeof tdMod.getContest === 'function') ? tdMod.getContest(skState.storePeriod) : null;
    const hasM1 = Boolean(m);
    const hasM5 = Boolean(contest && Array.isArray(contest.items) && contest.items.length);

    if (!hasM1 && !hasM5) {
      showSkToast('Chưa có dữ liệu Mục 1 hoặc Mục 5 để điều chỉnh Target.', 'info');
      return;
    }

    taState.hasM1 = hasM1;
    taState.hasM5 = hasM5;
    taState.m5Search = '';
    const searchEl = document.getElementById('skTaM5Search');
    if (searchEl) searchEl.value = '';

    if (hasM1) {
      taState.m1DtQuyDoi = m.dtQuyDoi;
      taState.m1DtDuKien = m.dtDuKien;
      taState.m1OrigTargetDt = (m.origTargetDt !== null && m.origTargetDt > 0) ? m.origTargetDt : m.targetDt;
      taState.m1OldTargetDt = m.targetDt;
      taState.m1OldHtPct = m.htTargetDtPct;
      taState.m1DraftTargetDt = m.targetDt;
      const dtInp = document.getElementById('skTaTargetDtInput');
      if (dtInp) dtInp.value = m.targetDt !== null ? fmtInt(m.targetDt) : '';
    }

    if (hasM5) {
      taState.m5FallbackFactor = (tdMod && typeof tdMod.estimateContestProjFactor === 'function')
        ? tdMod.estimateContestProjFactor(contest.items)
        : 1;
      taState.m5Items = contest.items.map((it, idx) => ({
        ...it,
        idx,
        origTarget: (it.origTarget && it.origTarget > 0) ? it.origTarget : it.target,
        origProjPct: (it.origProjPct !== null && it.origProjPct !== undefined) ? it.origProjPct : it.projPct,
        draftTarget: it.target
      }));
    } else {
      taState.m5Items = [];
    }

    const m1Content = document.getElementById('skTaM1Content');
    const m1Empty = document.getElementById('skTaM1Empty');
    const m5Content = document.getElementById('skTaM5Content');
    const m5Empty = document.getElementById('skTaM5Empty');
    if (m1Content) m1Content.style.display = hasM1 ? '' : 'none';
    if (m1Empty) m1Empty.style.display = hasM1 ? 'none' : 'block';
    if (m5Content) m5Content.style.display = hasM5 ? '' : 'none';
    if (m5Empty) m5Empty.style.display = hasM5 ? 'none' : 'block';

    renderTaM1LivePreview();
    renderTaM5Table();
    updateTaSliderVisual(
      document.getElementById('skTaCatSlider'),
      document.getElementById('skTaCatSliderVal'),
      0,
      true
    );

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');

    setTimeout(() => {
      if (focusSection === 'm5' && hasM5) {
        const sec5 = document.getElementById('skTaSec5Wrap');
        if (sec5 && typeof sec5.scrollIntoView === 'function') {
          sec5.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        const firstCatInp = document.querySelector('#skTaM5Rows .sk-ta-cat-input');
        if (firstCatInp) firstCatInp.focus();
      } else if (hasM1) {
        const dtInp = document.getElementById('skTaTargetDtInput');
        if (dtInp) {
          dtInp.focus();
          dtInp.select();
        }
      }
    }, 60);
  }

  function closeTargetAdjustModal() {
    const modal = document.getElementById('skTargetAdjustModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitTargetAdjustModal() {
    let changedM1 = false;
    let changedM5Count = 0;
    const period = skState.storePeriod;
    const nowTs = Date.now();
    const prevOv = (skState.targetOverrides && skState.targetOverrides[period]) || {};
    const nextOv = {
      period,
      periodKey: getCurrentPeriodKey(period),
      targetDt: prevOv.targetDt || null,
      origTargetDt: prevOv.origTargetDt || null,
      updatedAt: prevOv.updatedAt || 0,
      clearedAt: prevOv.clearedAt || 0,
      contestTargets: { ...(prevOv.contestTargets || {}) },
      contestClearedAt: prevOv.contestClearedAt || 0
    };

    const activeM = getActiveMetrics(period);
    if (taState.hasM1 && activeM) {
      const dtInp = document.getElementById('skTaTargetDtInput');
      const parsedDt = formatTargetDtDigits(dtInp ? dtInp.value : taState.m1DraftTargetDt).num;
      if (parsedDt === null || parsedDt <= 0) {
        showSkToast('Vui lòng nhập Target Doanh Thu (Mục 1) lớn hơn 0.', 'error');
        if (dtInp) dtInp.focus();
        return;
      }
      const prev = selfHealMetrics({ ...activeM, period });
      const origDt = taState.m1OrigTargetDt || prev.origTargetDt || prev.targetDt || parsedDt;
      const refNum = period === 'realtime'
        ? (prev.dtQuyDoi !== null ? prev.dtQuyDoi : prev.dtDuKien)
        : prev.dtDuKien;
      const nextHtPct = (refNum !== null && parsedDt > 0)
        ? Math.round(((refNum / parsedDt) * 100) * 10) / 10
        : prev.htTargetDtPct;
      const isResetToOrig = origDt > 0 && Math.abs(parsedDt - origDt) < 0.01;

      if (prev.targetDt === null || Math.abs(parsedDt - prev.targetDt) >= 0.01 ||
          (isResetToOrig && prevOv.targetDt !== null) ||
          (!isResetToOrig && (prevOv.targetDt === null || Math.abs(parsedDt - prevOv.targetDt) >= 0.01))) {
        changedM1 = true;
      }

      nextOv.origTargetDt = origDt;
      if (isResetToOrig) {
        nextOv.targetDt = null;
        nextOv.clearedAt = nowTs;
        nextOv.updatedAt = nowTs;
      } else {
        nextOv.targetDt = parsedDt;
        nextOv.updatedAt = nowTs;
      }

      setActiveMetrics({
        ...prev,
        targetDt: parsedDt,
        origTargetDt: origDt,
        htTargetDtPct: nextHtPct,
        updatedAt: nowTs,
        sourceMode: isResetToOrig ? 'ocr' : 'target_adjusted'
      }, period, true);
    }

    if (taState.hasM5) {
      const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
      const overrides = {};
      const nextContestTargets = {};
      for (let i = 0; i < taState.m5Items.length; i++) {
        const it = taState.m5Items[i];
        const rawDraft = it.draftTarget;
        const hadValidOrig = (it.target !== null && it.target > 0) || (it.origTarget !== null && it.origTarget > 0);
        // Không chặn lưu Mục 1 khi 1 dòng Mục 5 vốn không có target (null/0) và người dùng không nhập
        if ((rawDraft === null || rawDraft === undefined || rawDraft === '') && !hadValidOrig) {
          continue;
        }
        const v = Number(rawDraft);
        if (!Number.isFinite(v) || v <= 0) {
          if (!hadValidOrig) continue;
          showSkToast(`Target của "${it.name}" cần là số lớn hơn 0.`, 'error');
          return;
        }
        overrides[it.idx] = v;
        if (it.target === null || Math.abs(v - it.target) >= 0.005) {
          changedM5Count++;
        }
        const origT = (it.origTarget && it.origTarget > 0) ? it.origTarget : it.target;
        if (origT && Math.abs(v - origT) >= 0.005) {
          const itemKey = normalizeContestItemKey(it.name);
          if (itemKey) nextContestTargets[itemKey] = Math.round(v * 100) / 100;
        }
      }
      if (changedM5Count > 0 && tdMod && typeof tdMod.applyTargetAdjustments === 'function') {
        if (typeof tdMod.setPeriod === 'function') tdMod.setPeriod(period);
        tdMod.applyTargetAdjustments(overrides);
      }
      if (changedM5Count > 0 || Object.keys(nextContestTargets).length !== Object.keys(prevOv.contestTargets || {}).length) {
        nextOv.contestTargets = nextContestTargets;
        nextOv.updatedAt = nowTs;
        if (Object.keys(nextContestTargets).length === 0) {
          nextOv.contestClearedAt = nowTs;
        }
      }
    }

    const shouldSyncTargets = changedM1 || changedM5Count > 0;
    if (shouldSyncTargets) {
      skState.targetOverrides[period] = normalizeTargetOverrideEntry(nextOv, period);
      skState.targetOverrides.updatedAt = Math.max((skState.targetOverrides.updatedAt || 0) + 1, nowTs);
      saveTargetLocalCache();
    }

    renderDashboard();
    closeTargetAdjustModal();

    const taSyncKeys = [];
    if (changedM1) taSyncKeys.push(period === 'realtime' ? 'realtimeCurrent' : 'current');
    if (changedM5Count > 0) taSyncKeys.push(period === 'realtime' ? 'realtimeContest' : 'contest');
    if (shouldSyncTargets) taSyncKeys.push('targetOverrides');

    let syncedTargets = false;
    let syncedStore = false;
    if (shouldSyncTargets) {
      const [tOk, sOk] = await Promise.all([
        syncTargetOverridesToCloud(),
        taSyncKeys.length ? syncActiveStoreToCloud(taSyncKeys) : Promise.resolve(true)
      ]);
      syncedTargets = Boolean(tOk);
      syncedStore = Boolean(sOk);
    }

    const parts = [];
    const curAfter = getActiveMetrics(period);
    if (changedM1 && curAfter) parts.push(`Target DT: ${fmtRev(curAfter.targetDt)}`);
    if (changedM5Count > 0) parts.push(`${changedM5Count} ngành hàng Mục 5`);
    const detail = parts.length ? ` (${parts.join(' • ')})` : '';
    if (!shouldSyncTargets) {
      showSkToast(`Target không thay đổi${detail}.`, 'info');
    } else if (syncedTargets || syncedStore) {
      showSkToast(`✅ Đã lưu & đồng bộ Target mới${detail} tới tất cả trình duyệt (Mã ST ${skState.storeCode})!`, 'success');
    } else {
      showSkToast(`⚠️ Đã lưu Target mới${detail} trên máy — mạng chậm/ngoại tuyến, sẽ tự đồng bộ lại khi có mạng.`, 'info');
    }
  }

  function openSourceModal() {
    const modal = document.getElementById('skSourceModal');
    const imgEl = document.getElementById('skSourceImgEl');
    const rawEl = document.getElementById('skOcrRawText');
    if (!modal) return;
    if (imgEl) imgEl.src = skState.sourceImageUrl || '';
    if (rawEl) {
      rawEl.textContent = skState.rawOcrCards.length
        ? skState.rawOcrCards.map((t, i) => `--- Ô ${i + 1} ---\n${t}`).join('\n\n')
        : 'Chưa có dữ liệu OCR thô.';
    }
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeSourceModal() {
    const modal = document.getElementById('skSourceModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  // ---------------- LƯU CACHE RIÊNG TỪNG MÃ SIÊU THỊ & ĐỒNG BỘ FIREBASE REALTIME ----------------
  function getStoreDocId(code) {
    return `${SK_STORE_DOC_PREFIX}${normalizeStoreCode(code)}`;
  }

  function getStoreCacheKey(code) {
    return `${SK_STORE_CACHE_PREFIX}${normalizeStoreCode(code)}`;
  }

  function getTargetDocId(code) {
    return `${SK_TARGET_DOC_PREFIX}${normalizeStoreCode(code)}`;
  }

  function getTargetCacheKey(code) {
    return `${SK_TARGET_CACHE_PREFIX}${normalizeStoreCode(code)}`;
  }

  function saveTargetLocalCache() {
    if (!skState.storeCode) return;
    try {
      localStorage.setItem(getTargetCacheKey(skState.storeCode), JSON.stringify({
        storeCode: skState.storeCode,
        updatedAt: Number(skState.targetOverrides && skState.targetOverrides.updatedAt) || Date.now(),
        realtime: (skState.targetOverrides && skState.targetOverrides.realtime) || null,
        cumulative: (skState.targetOverrides && skState.targetOverrides.cumulative) || null,
        rewardPrefs: (skState.targetOverrides && skState.targetOverrides.rewardPrefs) || null,
        pendingTargetSync: Boolean(skState.pendingTargetSync)
      }));
    } catch (e) { }
  }

  function readTargetLocalCache(code) {
    const clean = normalizeStoreCode(code);
    if (!clean) return null;
    try {
      const raw = localStorage.getItem(getTargetCacheKey(clean));
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function mergeTargetOverrideDocIntoState(data) {
    if (!data || typeof data !== 'object') return false;
    let changed = false;
    ['realtime', 'cumulative'].forEach((p) => {
      if (data[p] === undefined) return;
      const incoming = normalizeTargetOverrideEntry(data[p], p);
      const local = skState.targetOverrides && skState.targetOverrides[p];
      const localTs = local ? Math.max(Number(local.updatedAt) || 0, Number(local.clearedAt) || 0, Number(local.contestClearedAt) || 0) : 0;
      const incTs = incoming ? Math.max(Number(incoming.updatedAt) || 0, Number(incoming.clearedAt) || 0, Number(incoming.contestClearedAt) || 0) : 0;
      if (incoming && incTs >= localTs) {
        const same = local && JSON.stringify(local) === JSON.stringify(incoming);
        if (!same) {
          skState.targetOverrides[p] = incoming;
          changed = true;
        }
      }
    });
    if (data.rewardPrefs && typeof data.rewardPrefs === 'object') {
      const incPrefs = {
        fundInput: String(data.rewardPrefs.fundInput || ''),
        staffFundInput: String(data.rewardPrefs.staffFundInput || ''),
        staffTopPctInput: String(data.rewardPrefs.staffTopPctInput || '100'),
        selectedChannel: String(data.rewardPrefs.selectedChannel || ''),
        updatedAt: Number(data.rewardPrefs.updatedAt) || 0
      };
      const localPrefs = skState.targetOverrides && skState.targetOverrides.rewardPrefs;
      const localTs = Number(localPrefs && localPrefs.updatedAt) || 0;
      if (incPrefs.updatedAt >= localTs) {
        const sameP = localPrefs && JSON.stringify(localPrefs) === JSON.stringify(incPrefs);
        if (!sameP) {
          skState.targetOverrides.rewardPrefs = incPrefs;
          changed = true;
        }
      }
    }
    const remoteTs = Number(data.updatedAt) || 0;
    if (remoteTs > (skState.targetOverrides.updatedAt || 0)) {
      skState.targetOverrides.updatedAt = remoteTs;
    }
    return changed;
  }

  function applyRemoteTargetDoc(data, meta = {}) {
    if (!data || typeof data !== 'object') return;
    const fromCache = Boolean(meta && meta.fromCache);
    const hasPendingWrites = Boolean(meta && meta.hasPendingWrites);
    if (fromCache && !hasPendingWrites && skState.pendingTargetSync) return;
    const changed = mergeTargetOverrideDocIntoState(data);
    if (changed) {
      reapplyAllTargetOverridesInMemory();
      saveTargetLocalCache();
      saveStoreLocalCache();
      renderDashboard();
    }
  }

  async function syncTargetOverridesToCloud(expectedStoreCode) {
    if (!skState.storeCode) return false;
    if (expectedStoreCode && normalizeStoreCode(expectedStoreCode) !== skState.storeCode) return false;
    const syncCtx = getSessionContext();
    skState.pendingTargetSync = true;
    saveTargetLocalCache();
    const db = getSkDb();
    if (!db) return false;
    const payload = sanitizeForFirestore({
      storeCode: syncCtx.storeCode,
      updatedAt: Number(skState.targetOverrides.updatedAt) || Date.now(),
      realtime: skState.targetOverrides.realtime || null,
      cumulative: skState.targetOverrides.cumulative || null,
      rewardPrefs: skState.targetOverrides.rewardPrefs || null
    });
    const docRef = db.collection(getFirestoreCol()).doc(getTargetDocId(syncCtx.storeCode));
    const attemptWrite = async () => {
      const writePromise = docRef.set(payload, { merge: false });
      let timerId = null;
      const timedOut = await Promise.race([
        writePromise.then(() => false),
        new Promise((resolve) => { timerId = setTimeout(() => resolve(true), 10000); })
      ]).finally(() => {
        if (timerId) clearTimeout(timerId);
      });
      if (timedOut) {
        writePromise.then(() => {
          if (!isSessionCurrent(syncCtx)) return;
          skState.pendingTargetSync = false;
          saveTargetLocalCache();
        }).catch(() => { });
        return false;
      }
      if (!isSessionCurrent(syncCtx)) return true;
      skState.pendingTargetSync = false;
      saveTargetLocalCache();
      return true;
    };
    try {
      return await attemptWrite();
    } catch (err) {
      console.warn('Firestore target override sync error (retrying once):', err);
      try {
        await new Promise((r) => setTimeout(r, 400));
        return await attemptWrite();
      } catch (err2) {
        console.error('Firestore target override retry failed:', err2);
        return false;
      }
    }
  }

  async function syncRewardPrefsNow(prefsObj) {
    if (!skState.storeCode || !prefsObj || typeof prefsObj !== 'object') return false;
    const nowTs = Math.max(
      Number(prefsObj.updatedAt) || 0,
      (Number(skState.targetOverrides && skState.targetOverrides.updatedAt) || 0) + 1,
      Date.now()
    );
    skState.targetOverrides.rewardPrefs = {
      fundInput: String(prefsObj.fundInput || ''),
      staffFundInput: String(prefsObj.staffFundInput || ''),
      staffTopPctInput: String(prefsObj.staffTopPctInput || '100'),
      selectedChannel: String(prefsObj.selectedChannel || ''),
      updatedAt: nowTs
    };
    skState.targetOverrides.updatedAt = Math.max(Number(skState.targetOverrides.updatedAt) || 0, nowTs);
    saveTargetLocalCache();
    // Chỉ ghi vào doc riêng siêu nhẹ (<2KB) để tránh echo làm render lại toàn bộ Dashboard khi đang nhập trên mobile
    return await syncTargetOverridesToCloud();
  }

  function saveStoreLocalCache() {
    if (!skState.storeCode) return;
    try {
      const contestObj = (window.SucKhoeThiDuaModule && window.SucKhoeThiDuaModule.getContest)
        ? window.SucKhoeThiDuaModule.getContest('cumulative')
        : null;
      const realtimeContestObj = (window.SucKhoeThiDuaModule && window.SucKhoeThiDuaModule.getContest)
        ? window.SucKhoeThiDuaModule.getContest('realtime')
        : null;
      const staffObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getData)
        ? window.SucKhoeNhanVienModule.getData()
        : null;
      const realtimeStaffObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getRealtimeData)
        ? window.SucKhoeNhanVienModule.getRealtimeData()
        : null;
      const rosterObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getRoster)
        ? window.SucKhoeNhanVienModule.getRoster()
        : null;
      const staffContestObj = (window.SucKhoeThiDuaNhanVienModule && window.SucKhoeThiDuaNhanVienModule.getData)
        ? window.SucKhoeThiDuaNhanVienModule.getData()
        : null;
      const staffInstallmentObj = (window.SucKhoeTraGopModule && window.SucKhoeTraGopModule.getData)
        ? window.SucKhoeTraGopModule.getData()
        : null;
      const rewardRuleConfigObj = (window.SucKhoeThuongModule && window.SucKhoeThuongModule.getRuleConfig)
        ? window.SucKhoeThuongModule.getRuleConfig()
        : null;
      localStorage.setItem(getStoreCacheKey(skState.storeCode), JSON.stringify({
        storeCode: skState.storeCode,
        customStoreName: skState.customStoreName || '',
        passwordHash: skState.storePasswordHash || '',
        current: skState.current || null,
        realtimeCurrent: skState.realtimeCurrent || null,
        contest: contestObj || null,
        realtimeContest: realtimeContestObj || null,
        staffHealth: staffObj || null,
        realtimeStaffHealth: realtimeStaffObj || null,
        staffRoster: rosterObj || null,
        staffContest: staffContestObj || null,
        staffInstallment: staffInstallmentObj || null,
        rewardRuleConfig: rewardRuleConfigObj || null,
        targetOverrides: skState.targetOverrides || null,
        reports: skState.savedReports || [],
        pendingSyncKeys: Array.isArray(skState.pendingSyncKeys) ? skState.pendingSyncKeys : [],
        updatedAt: skState.lastUpdatedAt || Date.now()
      }));
    } catch (e) { }
  }

  function readStoreLocalCache(code) {
    const clean = normalizeStoreCode(code);
    if (!clean) return null;
    try {
      const raw = localStorage.getItem(getStoreCacheKey(clean));
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function readSavedStores() {
    try {
      const raw = localStorage.getItem(SK_SAVED_STORES_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      const seen = new Set();
      const out = [];
      arr.forEach((it) => {
        if (!it || typeof it !== 'object') return;
        const code = normalizeStoreCode(it.code);
        if (!code || seen.has(code)) return;
        seen.add(code);
        out.push({
          code,
          passHash: String(it.passHash || ''),
          storeName: String(it.storeName || '').trim(),
          lastUsedAt: Number(it.lastUsedAt) || 0
        });
      });
      return out.sort((a, b) => (b.lastUsedAt - a.lastUsedAt) || a.code.localeCompare(b.code));
    } catch (e) {
      return [];
    }
  }

  function writeSavedStores(list) {
    try {
      const clean = (Array.isArray(list) ? list : []).slice(0, 12);
      localStorage.setItem(SK_SAVED_STORES_KEY, JSON.stringify(clean));
    } catch (e) { }
  }

  function upsertSavedStore(entry) {
    if (!entry || !entry.code) return;
    const code = normalizeStoreCode(entry.code);
    if (!code) return;
    const list = readSavedStores();
    const idx = list.findIndex((it) => it.code === code);
    const prev = idx !== -1 ? list[idx] : null;
    const nextName = String(entry.storeName || '').trim();
    const isGenericName = !nextName || /^SIÊU THỊ\s+\w+$/i.test(nextName) || nextName === 'SIÊU THỊ ĐIỆN MÁY XANH';
    const finalName = !isGenericName ? nextName : ((prev && prev.storeName) || nextName);
    const nextObj = {
      code,
      passHash: entry.passHash !== undefined ? String(entry.passHash || '') : ((prev && prev.passHash) || ''),
      storeName: finalName,
      lastUsedAt: entry.touchTime === false && prev ? (prev.lastUsedAt || Date.now()) : Date.now()
    };
    if (idx !== -1) list[idx] = nextObj;
    else list.push(nextObj);
    list.sort((a, b) => (b.lastUsedAt - a.lastUsedAt) || a.code.localeCompare(b.code));
    writeSavedStores(list);
  }

  function removeSavedStore(rawCode) {
    const code = normalizeStoreCode(rawCode);
    if (!code) return;
    const list = readSavedStores().filter((it) => it.code !== code);
    writeSavedStores(list);
    renderStoreSwitcherUi();
    syncMobileNavUi();
  }

  function getActiveStoreDisplayName() {
    if (skState.customStoreName) return cleanStoreNameLabel(skState.customStoreName);
    const cur = skState.current || skState.realtimeCurrent;
    const nm = cur && cur.storeName ? String(cur.storeName).trim() : '';
    if (nm && !/^SIÊU THỊ\s+\w+$/i.test(nm) && nm !== 'SIÊU THỊ ĐIỆN MÁY XANH') return nm;
    return '';
  }

  function closeStoreSwitcherMenu() {
    const menu = document.getElementById('skStoreSwitcherMenu');
    const btn = document.getElementById('skBtnSwitchStore');
    const pillBtn = document.getElementById('skStorePillBtn');
    if (menu) menu.classList.remove('is-open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (pillBtn) pillBtn.setAttribute('aria-expanded', 'false');
  }

  function renderStoreSwitcherUi() {
    const saved = readSavedStores();
    const activeCode = skState.storeCode || '';

    // 1. Nút chuyển nhanh trên Topbar (hiện badge số ST đã lưu nếu >= 2)
    const switchBtn = document.getElementById('skBtnSwitchStore');
    if (switchBtn) {
      const cntBadge = switchBtn.querySelector('.sk-sw-count');
      if (cntBadge) {
        if (saved.length >= 2) {
          cntBadge.textContent = String(saved.length);
          cntBadge.style.display = 'inline-flex';
        } else {
          cntBadge.style.display = 'none';
        }
      }
    }

    // 2. Menu thả xuống danh sách mã ST trên thiết bị (Desktop + Mobile Popover + Drawer)
    const listHost = document.getElementById('skStoreSwitcherList');
    const mobListHost = document.getElementById('skMobStoreList');
    const drwListHost = document.getElementById('skDrwStoreList');
    const drwStoresBadge = document.getElementById('skDrwBadgeStores');
    if (drwStoresBadge) {
      if (saved.length >= 2) {
        drwStoresBadge.textContent = `${saved.length} ST`;
        drwStoresBadge.style.display = 'inline-flex';
      } else {
        drwStoresBadge.style.display = 'none';
      }
    }
    const itemsToShow = saved.length
      ? saved
      : (activeCode ? [{ code: activeCode, storeName: getActiveStoreDisplayName(), lastUsedAt: Date.now() }] : []);
    const switcherHtml = itemsToShow.map((st) => {
      const isCur = st.code === activeCode;
      const subName = st.storeName ? escapeHtml(st.storeName) : (isCur ? 'Siêu thị đang mở' : 'Bấm để chuyển nhanh');
      return `
          <div class="sk-sw-item${isCur ? ' is-current' : ''}">
            <button type="button" class="sk-sw-item-btn" data-sk-switch-code="${escapeHtml(st.code)}"${isCur ? ' disabled' : ''}>
              <span class="sk-sw-code">🏬 ${escapeHtml(st.code)}</span>
              <span class="sk-sw-name">${subName}</span>
              ${isCur ? '<span class="sk-sw-active-tag">Đang mở</span>' : '<span class="sk-sw-go">Chuyển →</span>'}
            </button>
            ${!isCur ? `<button type="button" class="sk-sw-remove" data-sk-remove-code="${escapeHtml(st.code)}" title="Gỡ mã ST ${escapeHtml(st.code)} khỏi danh sách chuyển nhanh trên máy này" aria-label="Gỡ mã ST ${escapeHtml(st.code)}">✕</button>` : ''}
          </div>`;
    }).join('');
    if (listHost) listHost.innerHTML = switcherHtml;
    if (mobListHost) mobListHost.innerHTML = switcherHtml;
    if (drwListHost) {
      drwListHost.innerHTML = itemsToShow.map((st) => {
        const isCur = st.code === activeCode;
        const subName = st.storeName ? escapeHtml(st.storeName) : (isCur ? 'Đang mở' : 'Chuyển nhanh');
        return `
          <div class="sk-mob-drw-st-row${isCur ? ' is-current' : ''}">
            <button type="button" class="sk-mob-drw-st-go" data-sk-switch-code="${escapeHtml(st.code)}"${isCur ? ' disabled' : ''}>
              <strong>🏬 ${escapeHtml(st.code)}</strong>
              <span>${subName}</span>
            </button>
            ${!isCur ? `<button type="button" class="sk-mob-drw-st-rm" data-sk-remove-code="${escapeHtml(st.code)}" aria-label="Gỡ mã ST ${escapeHtml(st.code)}">✕</button>` : '<span class="sk-mob-drw-st-cur">✓</span>'}
          </div>`;
      }).join('');
    }

    // 3. Khối đăng nhập nhanh trên màn hình Login (chỉ hiện khi đã từng đăng nhập ít nhất 1 mã ST trên máy)
    const loginHost = document.getElementById('skLoginSavedStores');
    if (loginHost) {
      if (!saved.length) {
        loginHost.style.display = 'none';
        loginHost.innerHTML = '';
      } else {
        loginHost.style.display = 'block';
        loginHost.innerHTML = `
          <div class="sk-login-saved-head">⚡ Mã siêu thị đã lưu trên máy (bấm để vào nhanh)</div>
          <div class="sk-login-saved-chips">
            ${saved.map((st) => `
              <span class="sk-login-saved-chip">
                <button type="button" class="sk-login-saved-go" data-sk-switch-code="${escapeHtml(st.code)}" title="${escapeHtml(st.storeName || ('Vào nhanh mã ST ' + st.code))}">
                  <strong>🏬 ${escapeHtml(st.code)}</strong>${st.storeName ? `<span class="sk-login-saved-sub">${escapeHtml(st.storeName)}</span>` : ''}
                </button>
                <button type="button" class="sk-login-saved-rm" data-sk-remove-code="${escapeHtml(st.code)}" title="Gỡ khỏi máy này" aria-label="Gỡ ${escapeHtml(st.code)}">✕</button>
              </span>
            `).join('')}
          </div>`;
      }
    }
  }

  function saveAuthSession(storeCode, passHash) {
    try {
      if (!storeCode) {
        localStorage.removeItem(SK_AUTH_SESSION_KEY);
      } else {
        localStorage.setItem(SK_AUTH_SESSION_KEY, JSON.stringify({
          storeCode: normalizeStoreCode(storeCode),
          passHash: String(passHash || ''),
          loggedAt: Date.now()
        }));
      }
    } catch (e) { }
  }

  function readAuthSession() {
    try {
      const raw = localStorage.getItem(SK_AUTH_SESSION_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj && obj.storeCode) {
        return { storeCode: normalizeStoreCode(obj.storeCode), passHash: String(obj.passHash || '') };
      }
    } catch (e) { }
    return null;
  }

  function getFirestoreCol() {
    return (typeof window !== 'undefined' && window.FIRESTORE_COLLECTION) ? window.FIRESTORE_COLLECTION : 'phanca_system';
  }

  function getSkDb() {
    if (skDb) return skDb;
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) firebase.initializeApp(window.FIREBASE_CONFIG);
        else return null;
      }
      skDb = firebase.firestore();
      try {
        skDb.settings({ experimentalAutoDetectLongPolling: true, merge: true });
      } catch (settingsErr) { }
      return skDb;
    } catch (e) {
      return null;
    }
  }

  function applyRemoteStoreDoc(data, meta = {}) {
    if (!data || typeof data !== 'object') return;
    const remoteHash = typeof data.passwordHash === 'string' ? data.passwordHash : '';
    const expectedHash = remoteHash || hashStorePassword(skState.storeCode, skState.storeCode);

    // Nếu thiết bị khác vừa đổi mật khẩu -> tự động yêu cầu thiết bị này đăng nhập lại bằng mật khẩu mới
    if (skState.sessionPassHash && expectedHash !== skState.sessionPassHash) {
      const expiredCode = skState.storeCode;
      upsertSavedStore({ code: expiredCode, passHash: '', touchTime: false });
      logoutStore(true);
      const codeInp = document.getElementById('skLoginCode');
      if (codeInp) codeInp.value = expiredCode;
      setLoginError(`Mật khẩu của mã siêu thị ${expiredCode} vừa được đổi trên thiết bị khác. Vui lòng đăng nhập lại bằng mật khẩu mới.`);
      return;
    }

    const fromCache = Boolean(meta && meta.fromCache);
    const fromPull = Boolean(meta && meta.fromPull);
    const hasPendingWrites = Boolean(meta && meta.hasPendingWrites);
    const remoteUpdatedAt = Number(data.updatedAt) || 0;
    // Không để cache IndexedDB cũ hoặc request get(server) đến trễ đè ngược dữ liệu mới hơn
    if ((fromCache || fromPull) && !hasPendingWrites && skState.lastUpdatedAt > 0 && remoteUpdatedAt > 0 && remoteUpdatedAt < skState.lastUpdatedAt) {
      return;
    }

    const pendingSet = new Set(Array.isArray(skState.pendingSyncKeys) ? skState.pendingSyncKeys : []);
    const shouldAcceptRemoteField = (fieldKey, localObj, remoteObj) => {
      if (pendingSet.has(fieldKey)) return false;
      const localWriteTs = Number(skState.localFieldWriteAt && skState.localFieldWriteAt[fieldKey]) || 0;
      const localTs = Math.max(Number(localObj && localObj.updatedAt) || 0, localWriteTs);
      const remoteTs = Number(remoteObj && remoteObj.updatedAt) || 0;
      // Không bao giờ để bản ghi cũ hơn từ cache/pull/stream trễ ghi đè bản mới hơn vừa chỉnh trên máy
      if (localTs > 0 && remoteTs > 0 && remoteTs < localTs) {
        if (fromCache || fromPull || localWriteTs > 0) return false;
      }
      if (fromCache && !hasPendingWrites && localWriteTs > 0 && (!remoteTs || remoteTs < localWriteTs)) {
        return false;
      }
      return true;
    };

    skState.storePasswordHash = remoteHash;
    if (!pendingSet.has('customStoreName') && typeof data.customStoreName === 'string') {
      skState.customStoreName = data.customStoreName.trim();
    }
    if (remoteUpdatedAt > skState.lastUpdatedAt) skState.lastUpdatedAt = remoteUpdatedAt;

    if (data.targetOverrides && typeof data.targetOverrides === 'object') {
      mergeTargetOverrideDocIntoState(data.targetOverrides);
    }

    if (shouldAcceptRemoteField('current', skState.current, data.current)) {
      skState.current = data.current ? applyTargetOverrideToMetrics({ ...data.current, period: 'cumulative' }, 'cumulative') : null;
    }
    if (shouldAcceptRemoteField('realtimeCurrent', skState.realtimeCurrent, data.realtimeCurrent)) {
      skState.realtimeCurrent = data.realtimeCurrent ? applyTargetOverrideToMetrics({ ...data.realtimeCurrent, period: 'realtime' }, 'realtime') : null;
    }
    if (!pendingSet.has('reports')) {
      skState.savedReports = Array.isArray(data.reports) ? data.reports : [];
    }
    if (window.SucKhoeThiDuaModule) {
      const localCumC = typeof window.SucKhoeThiDuaModule.getContest === 'function' ? window.SucKhoeThiDuaModule.getContest('cumulative') : null;
      if (shouldAcceptRemoteField('contest', localCumC, data.contest)) {
        if (data.contest) {
          window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(data.contest, 'cumulative'), 'cumulative');
        } else if (typeof window.SucKhoeThiDuaModule.clearContest === 'function') {
          window.SucKhoeThiDuaModule.clearContest('cumulative');
        }
      }
      const localRtC = typeof window.SucKhoeThiDuaModule.getContest === 'function' ? window.SucKhoeThiDuaModule.getContest('realtime') : null;
      if (shouldAcceptRemoteField('realtimeContest', localRtC, data.realtimeContest)) {
        if (data.realtimeContest) {
          window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(data.realtimeContest, 'realtime'), 'realtime');
        } else if (typeof window.SucKhoeThiDuaModule.clearContest === 'function') {
          window.SucKhoeThiDuaModule.clearContest('realtime');
        }
      }
    }
    const scanningNow = isAnyScanning();
    if (window.SucKhoeNhanVienModule) {
      if (!pendingSet.has('staffRoster') && typeof window.SucKhoeNhanVienModule.setRoster === 'function') {
        window.SucKhoeNhanVienModule.setRoster(data.staffRoster || null);
      }
      const localNvData = typeof window.SucKhoeNhanVienModule.getData === 'function' ? window.SucKhoeNhanVienModule.getData() : null;
      if (!scanningNow && shouldAcceptRemoteField('staffHealth', localNvData, data.staffHealth)) {
        if (data.staffHealth) {
          window.SucKhoeNhanVienModule.setData(data.staffHealth);
        } else if (typeof window.SucKhoeNhanVienModule.clearData === 'function') {
          window.SucKhoeNhanVienModule.clearData();
        }
      }
      const localRtNvData = typeof window.SucKhoeNhanVienModule.getRealtimeData === 'function' ? window.SucKhoeNhanVienModule.getRealtimeData() : null;
      if (!scanningNow && shouldAcceptRemoteField('realtimeStaffHealth', localRtNvData, data.realtimeStaffHealth)) {
        if (data.realtimeStaffHealth && typeof window.SucKhoeNhanVienModule.setRealtimeData === 'function') {
          window.SucKhoeNhanVienModule.setRealtimeData(data.realtimeStaffHealth);
        } else if (typeof window.SucKhoeNhanVienModule.clearRealtimeData === 'function') {
          window.SucKhoeNhanVienModule.clearRealtimeData();
        }
      }
    }
    if (window.SucKhoeThiDuaNhanVienModule) {
      const localTdNv = typeof window.SucKhoeThiDuaNhanVienModule.getData === 'function' ? window.SucKhoeThiDuaNhanVienModule.getData() : null;
      if (!scanningNow && shouldAcceptRemoteField('staffContest', localTdNv, data.staffContest)) {
        if (data.staffContest) {
          window.SucKhoeThiDuaNhanVienModule.setData(data.staffContest);
        } else if (typeof window.SucKhoeThiDuaNhanVienModule.clearData === 'function') {
          window.SucKhoeThiDuaNhanVienModule.clearData();
        }
      }
    }
    if (window.SucKhoeTraGopModule) {
      const localTg = typeof window.SucKhoeTraGopModule.getData === 'function' ? window.SucKhoeTraGopModule.getData() : null;
      if (!scanningNow && shouldAcceptRemoteField('staffInstallment', localTg, data.staffInstallment)) {
        if (data.staffInstallment) {
          window.SucKhoeTraGopModule.setData(data.staffInstallment);
        } else if (typeof window.SucKhoeTraGopModule.clearData === 'function') {
          window.SucKhoeTraGopModule.clearData();
        }
      }
    }
    if (window.SucKhoeThuongModule && !pendingSet.has('rewardRuleConfig') && typeof window.SucKhoeThuongModule.setRuleConfig === 'function') {
      if (data.rewardRuleConfig) {
        window.SucKhoeThuongModule.setRuleConfig(data.rewardRuleConfig);
      }
    }
    if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.setRewardPrefs === 'function' && skState.targetOverrides && skState.targetOverrides.rewardPrefs) {
      window.SucKhoeThuongModule.setRewardPrefs(skState.targetOverrides.rewardPrefs, { silent: true });
    }
    saveStoreLocalCache();
    const curStoreName = getActiveStoreDisplayName();
    if (skState.storeCode && curStoreName) {
      upsertSavedStore({ code: skState.storeCode, storeName: curStoreName, touchTime: false });
    }
    renderAuthViewState();
    renderDashboard();
  }

  function stopStoreRealtimeSync() {
    if (skReconnectTimer) {
      clearTimeout(skReconnectTimer);
      skReconnectTimer = null;
    }
    if (typeof skUnsub === 'function') {
      try { skUnsub(); } catch (e) { }
    }
    skUnsub = null;
    if (typeof skTargetUnsub === 'function') {
      try { skTargetUnsub(); } catch (e) { }
    }
    skTargetUnsub = null;
  }

  function scheduleRealtimeReconnect(storeCode) {
    if (skReconnectTimer) return;
    const clean = normalizeStoreCode(storeCode);
    if (!clean) return;
    const delay = skReconnectDelayMs;
    skReconnectDelayMs = Math.min(30000, Math.round(skReconnectDelayMs * 1.6));
    skReconnectTimer = setTimeout(() => {
      skReconnectTimer = null;
      if (skState.storeCode === clean && !skUnsub) {
        startStoreRealtimeSync(clean);
      }
    }, delay);
  }

  async function pullStoreFromServer(storeCode, showFeedback = false) {
    const clean = normalizeStoreCode(storeCode || skState.storeCode);
    if (!clean) return false;
    const db = getSkDb();
    if (!db) {
      if (showFeedback) showSkToast('Chưa kết nối được Firebase.', 'error');
      return false;
    }
    if (skPullInFlight) return skPullInFlight;
    skState.lastServerPullAt = Date.now();
    skPullInFlight = (async () => {
      try {
        const col = db.collection(getFirestoreCol());
        const docRef = col.doc(getStoreDocId(clean));
        const targetRef = col.doc(getTargetDocId(clean));
        let snap = null;
        let targetSnap = null;
        try {
          let pullTimer = null;
          [snap, targetSnap] = await Promise.race([
            Promise.all([
              docRef.get({ source: 'server' }),
              targetRef.get({ source: 'server' }).catch(() => null)
            ]),
            new Promise((_, reject) => { pullTimer = setTimeout(() => reject(new Error('server_get_timeout')), 8000); })
          ]).finally(() => {
            if (pullTimer) clearTimeout(pullTimer);
          });
        } catch (srvErr) {
          if (showFeedback) {
            console.warn('Firestore server pull error:', srvErr);
          }
          return false;
        }
        if (skState.storeCode !== clean) return false;
        skState.syncState = 'live';
        if (targetSnap && targetSnap.exists) {
          applyRemoteTargetDoc(targetSnap.data() || {}, { fromCache: false, fromPull: true });
        }
        if (snap && snap.exists) {
          applyRemoteStoreDoc(snap.data() || {}, { fromCache: false, fromPull: true });
        } else {
          renderAuthViewState();
        }
        if (showFeedback) {
          showSkToast(`🔄 Đã đồng bộ dữ liệu mới nhất từ Cloud cho mã ST ${clean}!`, 'success');
        }
        return true;
      } finally {
        skPullInFlight = null;
      }
    })();
    return skPullInFlight;
  }

  function ensureStoreCloudFresh(force = false) {
    if (!skState.storeCode || isAnyScanning()) return;
    if (skState.pendingTargetSync) {
      syncTargetOverridesToCloud();
    }
    if (skState.pendingSyncKeys && skState.pendingSyncKeys.length) {
      syncActiveStoreToCloud([...skState.pendingSyncKeys]);
    }
    if (!skUnsub || !skTargetUnsub) {
      startStoreRealtimeSync(skState.storeCode);
      return;
    }
    const now = Date.now();
    if (force || (now - (skState.lastServerPullAt || 0) >= 4000)) {
      pullStoreFromServer(skState.storeCode, force);
    }
  }

  function startStoreRealtimeSync(storeCode) {
    stopStoreRealtimeSync();
    const clean = normalizeStoreCode(storeCode);
    if (!clean) return;
    const db = getSkDb();
    if (!db) {
      skState.syncState = 'offline';
      renderAuthViewState();
      return;
    }
    skState.syncState = 'syncing';
    renderAuthViewState();

    try {
      const col = db.collection(getFirestoreCol());
      const docRef = col.doc(getStoreDocId(clean));
      const targetRef = col.doc(getTargetDocId(clean));

      skTargetUnsub = targetRef.onSnapshot(
        { includeMetadataChanges: true },
        (doc) => {
          if (doc && doc.exists) {
            const fromCache = Boolean(doc.metadata && doc.metadata.fromCache);
            const hasPendingWrites = Boolean(doc.metadata && doc.metadata.hasPendingWrites);
            applyRemoteTargetDoc(doc.data() || {}, { fromCache, hasPendingWrites });
          }
        },
        (err) => {
          console.warn('Firestore target override listener error:', err);
        }
      );

      skUnsub = docRef.onSnapshot(
        { includeMetadataChanges: true },
        (doc) => {
          const fromCache = Boolean(doc && doc.metadata && doc.metadata.fromCache);
          const hasPendingWrites = Boolean(doc && doc.metadata && doc.metadata.hasPendingWrites);
          if (!fromCache) {
            skReconnectDelayMs = 4000;
            skState.syncState = 'live';
          } else if (skState.syncState !== 'live') {
            skState.syncState = 'syncing';
          }
          if (doc && doc.exists) {
            applyRemoteStoreDoc(doc.data() || {}, { fromCache, hasPendingWrites });
          } else {
            renderAuthViewState();
            renderDashboard();
          }
        },
        (err) => {
          console.warn('Firestore realtime listener error:', err);
          skUnsub = null;
          skState.syncState = 'offline';
          renderAuthViewState();
          scheduleRealtimeReconnect(clean);
        }
      );
      // Chủ động kéo bản mới nhất từ server ngay khi khởi chạy để vượt cache IndexedDB cũ
      pullStoreFromServer(clean, false);
    } catch (e) {
      console.warn('startStoreRealtimeSync failed:', e);
      skUnsub = null;
      skState.syncState = 'offline';
      renderAuthViewState();
      scheduleRealtimeReconnect(clean);
    }
  }

  function sanitizeForFirestore(val) {
    if (val === undefined) return null;
    if (val === null || typeof val === 'string' || typeof val === 'boolean') return val;
    if (typeof val === 'number') return Number.isFinite(val) ? val : null;
    if (Array.isArray(val)) return val.map((item) => sanitizeForFirestore(item));
    if (typeof val === 'object') {
      const out = {};
      Object.keys(val).forEach((k) => {
        if (val[k] !== undefined) out[k] = sanitizeForFirestore(val[k]);
      });
      return out;
    }
    return null;
  }

  function buildStoreSyncPayload(onlyKeys) {
    const contestObj = (window.SucKhoeThiDuaModule && window.SucKhoeThiDuaModule.getContest)
      ? window.SucKhoeThiDuaModule.getContest('cumulative')
      : null;
    const realtimeContestObj = (window.SucKhoeThiDuaModule && window.SucKhoeThiDuaModule.getContest)
      ? window.SucKhoeThiDuaModule.getContest('realtime')
      : null;
    const staffObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getData)
      ? window.SucKhoeNhanVienModule.getData()
      : null;
    const realtimeStaffObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getRealtimeData)
      ? window.SucKhoeNhanVienModule.getRealtimeData()
      : null;
    const rosterObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getRoster)
      ? window.SucKhoeNhanVienModule.getRoster()
      : null;
    const staffContestObj = (window.SucKhoeThiDuaNhanVienModule && window.SucKhoeThiDuaNhanVienModule.getData)
      ? window.SucKhoeThiDuaNhanVienModule.getData()
      : null;
    const staffInstallmentObj = (window.SucKhoeTraGopModule && window.SucKhoeTraGopModule.getData)
      ? window.SucKhoeTraGopModule.getData()
      : null;
    const rewardRuleConfigObj = (window.SucKhoeThuongModule && window.SucKhoeThuongModule.getRuleConfig)
      ? window.SucKhoeThuongModule.getRuleConfig()
      : null;

    const nowTs = Date.now();
    skState.lastUpdatedAt = Math.max((skState.lastUpdatedAt || 0) + 1, nowTs);
    const allFields = {
      passwordHash: skState.storePasswordHash || '',
      customStoreName: skState.customStoreName || '',
      current: skState.current ? selfHealMetrics({ ...skState.current, period: 'cumulative' }) : null,
      realtimeCurrent: skState.realtimeCurrent ? selfHealMetrics({ ...skState.realtimeCurrent, period: 'realtime' }) : null,
      contest: contestObj || null,
      realtimeContest: realtimeContestObj || null,
      staffHealth: staffObj || null,
      realtimeStaffHealth: realtimeStaffObj || null,
      staffRoster: rosterObj || null,
      staffContest: staffContestObj || null,
      staffInstallment: staffInstallmentObj || null,
      rewardRuleConfig: rewardRuleConfigObj || null,
      targetOverrides: skState.targetOverrides || null,
      reports: skState.savedReports || []
    };

    const keys = Array.isArray(onlyKeys) && onlyKeys.length
      ? onlyKeys.filter((k) => Object.prototype.hasOwnProperty.call(allFields, k))
      : Object.keys(allFields).filter((k) => k !== 'passwordHash' || Boolean(skState.storePasswordHash));

    const payload = {
      storeCode: skState.storeCode,
      updatedAt: skState.lastUpdatedAt
    };
    keys.forEach((k) => {
      payload[k] = allFields[k];
    });
    return { payload: sanitizeForFirestore(payload), keys };
  }

  function compactReportsForSizeLimit(reports) {
    return (Array.isArray(reports) ? reports : []).slice(0, 6).map((r) => ({
      id: r.id,
      reportDate: r.reportDate || '',
      current: r.current || null,
      realtimeCurrent: r.realtimeCurrent || null,
      contest: r.contest || null,
      realtimeContest: r.realtimeContest || null,
      staffHealth: r.staffHealth || null,
      realtimeStaffHealth: r.realtimeStaffHealth || null,
      staffInstallment: r.staffInstallment || null,
      updatedAt: r.updatedAt || Date.now()
    }));
  }

  async function syncActiveStoreToCloud(onlyKeys, expectedStoreCode) {
    if (!skState.storeCode) return false;
    if (expectedStoreCode && normalizeStoreCode(expectedStoreCode) !== skState.storeCode) return false;
    const syncCtx = getSessionContext();
    const { payload, keys } = buildStoreSyncPayload(onlyKeys);
    const pendingSet = new Set(Array.isArray(skState.pendingSyncKeys) ? skState.pendingSyncKeys : []);
    keys.forEach((k) => {
      pendingSet.add(k);
      skState.localFieldWriteAt[k] = skState.lastUpdatedAt;
    });
    skState.pendingSyncKeys = Array.from(pendingSet);
    saveStoreLocalCache();

    const db = getSkDb();
    if (!db) {
      skState.syncState = 'offline';
      renderAuthViewState();
      return false;
    }
    skState.syncState = 'syncing';
    renderAuthViewState();

    const docRef = db.collection(getFirestoreCol()).doc(getStoreDocId(syncCtx.storeCode));
    const clearSyncedKeys = () => {
      if (!isSessionCurrent(syncCtx)) return;
      const rem = new Set(Array.isArray(skState.pendingSyncKeys) ? skState.pendingSyncKeys : []);
      keys.forEach((k) => rem.delete(k));
      skState.pendingSyncKeys = Array.from(rem);
      saveStoreLocalCache();
    };

    const writeAtomic = async (dataObj) => {
      // Dùng update() để thay thế nguyên khối từng top-level key (VD: realtimeCurrent) tránh merge trộn field cũ, fallback set(merge) khi doc chưa tồn tại
      if (typeof docRef.update === 'function') {
        try {
          await docRef.update(dataObj);
          return;
        } catch (updErr) {
          const code = String((updErr && (updErr.code || updErr.message)) || '').toLowerCase();
          if (code.includes('not-found') || code.includes('no document to update')) {
            await docRef.set(dataObj, { merge: true });
            return;
          }
          throw updErr;
        }
      }
      await docRef.set(dataObj, { merge: true });
    };

    try {
      const writePromise = writeAtomic(payload);
      let syncTimer = null;
      const timedOut = await Promise.race([
        writePromise.then(() => false),
        new Promise((resolve) => { syncTimer = setTimeout(() => resolve(true), 12000); })
      ]).finally(() => {
        if (syncTimer) clearTimeout(syncTimer);
      });
      if (timedOut) {
        // Không treo khóa quét/dán ảnh nếu mạng di động chậm — Firestore vẫn tiếp tục đồng bộ nền
        writePromise.then(() => {
          if (!isSessionCurrent(syncCtx)) return;
          clearSyncedKeys();
          skState.syncState = 'live';
          renderAuthViewState();
        }).catch((bgErr) => {
          console.error('Background Firestore sync failed:', bgErr);
          if (!isSessionCurrent(syncCtx)) return;
          skState.syncState = 'offline';
          renderAuthViewState();
        });
        if (isSessionCurrent(syncCtx)) {
          skState.syncState = 'offline';
          renderAuthViewState();
        }
        return false;
      }
      if (!isSessionCurrent(syncCtx)) return true;
      clearSyncedKeys();
      skState.syncState = 'live';
      renderAuthViewState();
      return true;
    } catch (err) {
      console.error('Firestore sync error:', err);
      const errMsg = String((err && (err.code || err.message)) || '').toLowerCase();
      // Nếu doc trên Cloud gần vượt 1MB do lịch sử cũ phình to -> tự nén reports (tối đa 2 lần) rồi thử ghi lại
      if (errMsg.includes('exceeds') || errMsg.includes('too large') || errMsg.includes('invalid-argument') || errMsg.includes('resource-exhausted')) {
        try {
          skState.savedReports = compactReportsForSizeLimit(skState.savedReports).slice(0, 3);
          const retryPayload = sanitizeForFirestore({ ...payload, reports: skState.savedReports });
          await writeAtomic(retryPayload);
          clearSyncedKeys();
          skState.syncState = 'live';
          renderAuthViewState();
          return true;
        } catch (retryErr) {
          try {
            skState.savedReports = [];
            const minPayload = sanitizeForFirestore({ ...payload, reports: [] });
            await writeAtomic(minPayload);
            clearSyncedKeys();
            skState.syncState = 'live';
            renderAuthViewState();
            return true;
          } catch (retryErr2) {
            console.error('Firestore retry after compacting reports failed:', retryErr2);
          }
        }
      }
      skState.syncState = 'offline';
      renderAuthViewState();
      return false;
    }
  }

  async function saveSnapshotToHistory() {
    if (!skState.storeCode) return;
    const contestObj = (window.SucKhoeThiDuaModule && window.SucKhoeThiDuaModule.getContest)
      ? window.SucKhoeThiDuaModule.getContest('cumulative')
      : null;
    const realtimeContestObj = (window.SucKhoeThiDuaModule && window.SucKhoeThiDuaModule.getContest)
      ? window.SucKhoeThiDuaModule.getContest('realtime')
      : null;
    const staffObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getData)
      ? window.SucKhoeNhanVienModule.getData()
      : null;
    const realtimeStaffObj = (window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.getRealtimeData)
      ? window.SucKhoeNhanVienModule.getRealtimeData()
      : null;
    const staffContestObj = (window.SucKhoeThiDuaNhanVienModule && window.SucKhoeThiDuaNhanVienModule.getData)
      ? window.SucKhoeThiDuaNhanVienModule.getData()
      : null;
    const staffInstallmentObj = (window.SucKhoeTraGopModule && window.SucKhoeTraGopModule.getData)
      ? window.SucKhoeTraGopModule.getData()
      : null;
    if (!skState.current && !skState.realtimeCurrent && !contestObj && !realtimeContestObj && !staffObj && !realtimeStaffObj && !staffContestObj && !staffInstallmentObj) {
      showSkToast('Chưa có dữ liệu KPI, BC Thi đua hoặc Sức khoẻ nhân viên để lưu mốc lịch sử.', 'info');
      return;
    }
    const entry = {
      id: 'sk_' + Date.now().toString(36),
      reportDate: (skState.current && skState.current.reportDate) || (skState.realtimeCurrent && skState.realtimeCurrent.reportDate) || (contestObj && contestObj.capturedAt) || (realtimeContestObj && realtimeContestObj.capturedAt) || (staffObj && staffObj.reportDate) || (realtimeStaffObj && realtimeStaffObj.reportDate) || (staffContestObj && staffContestObj.capturedAt) || (staffInstallmentObj && staffInstallmentObj.capturedAt) || 'Hôm nay',
      current: skState.current ? selfHealMetrics({ ...skState.current, period: 'cumulative' }) : null,
      realtimeCurrent: skState.realtimeCurrent ? selfHealMetrics({ ...skState.realtimeCurrent, period: 'realtime' }) : null,
      contest: contestObj || null,
      realtimeContest: realtimeContestObj || null,
      staffHealth: staffObj || null,
      realtimeStaffHealth: realtimeStaffObj || null,
      staffContest: staffContestObj || null,
      staffInstallment: staffInstallmentObj || null,
      updatedAt: Date.now()
    };
    skState.savedReports = [entry, ...skState.savedReports.filter((r) => r.id !== entry.id)].slice(0, 12);
    skState.activeSavedId = entry.id;
    renderHistoryBar();
    const ok = await syncActiveStoreToCloud(['reports']);
    showSkToast(
      ok
        ? `Đã lưu mốc lịch sử cho mã ST ${skState.storeCode} & đồng bộ mọi thiết bị!`
        : `Đã lưu mốc lịch sử tạm trên máy (ngoại tuyến).`,
      ok ? 'success' : 'info'
    );
  }

  // ---------------- ĐĂNG NHẬP / ĐĂNG XUẤT / ĐỔI MẬT KHẨU THEO MÃ SIÊU THỊ ----------------
  function setLoginError(msg) {
    const el = document.getElementById('skLoginError');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  function setChangePassError(msg) {
    const el = document.getElementById('skChgPassError');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  function clearActiveStoreInMemory() {
    skState.customStoreName = '';
    skState.current = null;
    skState.realtimeCurrent = null;
    skState.sourceImageUrl = '';
    skState.rawOcrCards = [];
    skState.savedReports = [];
    skState.activeSavedId = null;
    skState.storePasswordHash = '';
    skState.lastUpdatedAt = 0;
    skState.lastServerPullAt = 0;
    skState.pendingSyncKeys = [];
    skState.pendingTargetSync = false;
    skState.localFieldWriteAt = {};
    skState.targetOverrides = { updatedAt: 0, realtime: null, cumulative: null, rewardPrefs: null };
    if (window.SucKhoeThiDuaModule && typeof window.SucKhoeThiDuaModule.clearContest === 'function') {
      window.SucKhoeThiDuaModule.clearContest('all');
    }
    if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.clearData === 'function') {
      window.SucKhoeNhanVienModule.clearData();
    }
    if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.clearRealtimeData === 'function') {
      window.SucKhoeNhanVienModule.clearRealtimeData();
    }
    if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.clearRoster === 'function') {
      window.SucKhoeNhanVienModule.clearRoster();
    }
    if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.clearData === 'function') {
      window.SucKhoeThiDuaNhanVienModule.clearData();
    }
    if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.clearData === 'function') {
      window.SucKhoeTraGopModule.clearData();
    }
    if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.clearRuleConfig === 'function') {
      window.SucKhoeThuongModule.clearRuleConfig();
    }
  }

  async function loginWithStoreCode(rawCode, rawPassword) {
    if (skState.loggingIn) return false;
    if (isAnyScanning()) {
      showSkToast(`⏳ Đang quét ảnh OCR cho mã ST ${skState.storeCode || ''}. Vui lòng chờ quét xong rồi mới chuyển mã ST!`, 'info');
      return false;
    }
    const code = normalizeStoreCode(rawCode);
    const pass = String(rawPassword || '').trim();
    if (!code || code.length < 2) {
      setLoginError('Vui lòng nhập Mã siêu thị hợp lệ (VD: 1841).');
      return false;
    }
    if (!pass) {
      setLoginError(`Vui lòng nhập mật khẩu (mặc định lần đầu là ${code}).`);
      return false;
    }

    setLoginError('');
    skState.loggingIn = true;
    const btn = document.getElementById('skBtnLoginSubmit');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang kiểm tra...';
    }

    try {
      let storedHash = '';
      let remoteDocData = null;
      let remoteTargetData = null;
      const db = getSkDb();
      if (db) {
        try {
          const col = db.collection(getFirestoreCol());
          const docRef = col.doc(getStoreDocId(code));
          const targetRef = col.doc(getTargetDocId(code));
          let snap = null;
          let targetSnap = null;
          try {
            let loginTimer = null;
            [snap, targetSnap] = await Promise.race([
              Promise.all([
                docRef.get({ source: 'server' }),
                targetRef.get({ source: 'server' }).catch(() => null)
              ]),
              new Promise((_, reject) => { loginTimer = setTimeout(() => reject(new Error('login_server_timeout')), 6000); })
            ]).finally(() => {
              if (loginTimer) clearTimeout(loginTimer);
            });
          } catch (srvErr) {
            [snap, targetSnap] = await Promise.all([
              docRef.get(),
              targetRef.get().catch(() => null)
            ]);
          }
          if (snap && snap.exists) {
            remoteDocData = snap.data() || {};
            storedHash = typeof remoteDocData.passwordHash === 'string' ? remoteDocData.passwordHash : '';
          }
          if (targetSnap && targetSnap.exists) {
            remoteTargetData = targetSnap.data() || {};
          }
        } catch (e) { }
      }

      const localCached = readStoreLocalCache(code);
      if (!remoteDocData && localCached && typeof localCached.passwordHash === 'string') {
        storedHash = localCached.passwordHash;
      }

      const check = verifyStorePassword(code, pass, storedHash);
      if (!check.ok) {
        setLoginError(
          storedHash
            ? `Mật khẩu chưa chính xác cho mã siêu thị ${code}.`
            : `Mật khẩu chưa chính xác. Mật khẩu mặc định lần đầu của mã ${code} là ${code}.`
        );
        return false;
      }

      // Xác thực thành công -> làm sạch dữ liệu siêu thị cũ & nạp đúng dữ liệu siêu thị này
      closeStoreSwitcherMenu();
      stopStoreRealtimeSync();
      skState.sessionEpoch++;
      clearActiveStoreInMemory();
      skState.storeCode = code;
      skState.storePasswordHash = storedHash;
      skState.sessionPassHash = check.activeHash;
      saveAuthSession(code, check.activeHash);
      upsertSavedStore({
        code,
        passHash: check.activeHash,
        storeName: (remoteDocData && remoteDocData.customStoreName)
          || (remoteDocData && remoteDocData.current && remoteDocData.current.storeName)
          || (localCached && localCached.customStoreName)
          || (localCached && localCached.current && localCached.current.storeName)
          || ''
      });

      const seed = remoteDocData || localCached;
      const localTargetSeed = readTargetLocalCache(code);
      if (localTargetSeed) mergeTargetOverrideDocIntoState(localTargetSeed);
      if (seed && seed.targetOverrides) mergeTargetOverrideDocIntoState(seed.targetOverrides);
      if (remoteTargetData) mergeTargetOverrideDocIntoState(remoteTargetData);

      if (seed) {
        skState.customStoreName = typeof seed.customStoreName === 'string' ? seed.customStoreName.trim() : '';
        skState.lastUpdatedAt = Number(seed.updatedAt) || 0;
        skState.current = seed.current ? applyTargetOverrideToMetrics({ ...seed.current, period: 'cumulative' }, 'cumulative') : null;
        skState.realtimeCurrent = seed.realtimeCurrent ? applyTargetOverrideToMetrics({ ...seed.realtimeCurrent, period: 'realtime' }, 'realtime') : null;
        skState.savedReports = Array.isArray(seed.reports) ? seed.reports : [];
        if (window.SucKhoeThiDuaModule) {
          if (seed.contest) window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(seed.contest, 'cumulative'), 'cumulative');
          if (seed.realtimeContest) window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(seed.realtimeContest, 'realtime'), 'realtime');
        }
        if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.setRoster === 'function') {
          window.SucKhoeNhanVienModule.setRoster(seed.staffRoster || null);
        }
        if (window.SucKhoeNhanVienModule && seed.staffHealth) {
          window.SucKhoeNhanVienModule.setData(seed.staffHealth);
        }
        if (window.SucKhoeNhanVienModule && seed.realtimeStaffHealth && typeof window.SucKhoeNhanVienModule.setRealtimeData === 'function') {
          window.SucKhoeNhanVienModule.setRealtimeData(seed.realtimeStaffHealth);
        }
        if (window.SucKhoeThiDuaNhanVienModule && seed.staffContest) {
          window.SucKhoeThiDuaNhanVienModule.setData(seed.staffContest);
        }
        if (window.SucKhoeTraGopModule && seed.staffInstallment) {
          window.SucKhoeTraGopModule.setData(seed.staffInstallment);
        }
        if (window.SucKhoeThuongModule && seed.rewardRuleConfig && typeof window.SucKhoeThuongModule.setRuleConfig === 'function') {
          window.SucKhoeThuongModule.setRuleConfig(seed.rewardRuleConfig);
        }
      }
      if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.setRewardPrefs === 'function' && skState.targetOverrides && skState.targetOverrides.rewardPrefs) {
        window.SucKhoeThuongModule.setRewardPrefs(skState.targetOverrides.rewardPrefs, { silent: true });
      }
      saveTargetLocalCache();
      saveStoreLocalCache();

      // Khởi tạo doc siêu thị trên Firebase nếu là lần đầu tiên đăng nhập mã siêu thị này
      if (db && !remoteDocData) {
        db.collection(getFirestoreCol()).doc(getStoreDocId(code)).set({
          storeCode: code,
          passwordHash: '',
          current: null,
          contest: null,
          staffHealth: null,
          reports: [],
          createdAt: Date.now(),
          updatedAt: Date.now()
        }, { merge: true }).catch(() => { });
      }

      const passInp = document.getElementById('skLoginPass');
      if (passInp) passInp.value = '';

      if (skState.storeCode) {
        const loadedStoreName = getActiveStoreDisplayName();
        if (loadedStoreName) upsertSavedStore({ code: skState.storeCode, storeName: loadedStoreName, touchTime: false });
      }
      renderAuthViewState();
      renderDashboard();
      startStoreRealtimeSync(code);
      showSkToast(`Đã đăng nhập mã siêu thị ${code} — dữ liệu đang đồng bộ realtime!`, 'success');
      return true;
    } finally {
      skState.loggingIn = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🔓 Đăng nhập & Đồng bộ';
      }
    }
  }

  async function switchToSavedStore(rawCode) {
    if (skState.loggingIn) return false;
    const code = normalizeStoreCode(rawCode);
    if (!code) return false;
    if (skState.storeCode === code) {
      closeStoreSwitcherMenu();
      return true;
    }
    if (isAnyScanning()) {
      showSkToast(`⏳ Đang quét ảnh OCR cho mã ST ${skState.storeCode || ''}. Vui lòng chờ quét xong rồi mới chuyển mã ST để tránh nhầm dữ liệu!`, 'info');
      return false;
    }

    const saved = readSavedStores().find((it) => it.code === code);
    const savedHash = saved && saved.passHash ? String(saved.passHash) : '';
    if (!savedHash) {
      closeStoreSwitcherMenu();
      if (skState.storeCode) logoutStore(true);
      const codeInp = document.getElementById('skLoginCode');
      const passInp = document.getElementById('skLoginPass');
      if (codeInp) codeInp.value = code;
      setLoginError(`Vui lòng nhập mật khẩu để đăng nhập mã ST ${code}.`);
      if (passInp) setTimeout(() => passInp.focus(), 60);
      return false;
    }

    closeStoreSwitcherMenu();
    skState.loggingIn = true;
    try {
      let storedHash = '';
      let remoteDocData = null;
      let remoteTargetData = null;
      const db = getSkDb();
      if (db) {
        try {
          const col = db.collection(getFirestoreCol());
          const docRef = col.doc(getStoreDocId(code));
          const targetRef = col.doc(getTargetDocId(code));
          let snap = null;
          let targetSnap = null;
          try {
            let swTimer = null;
            [snap, targetSnap] = await Promise.race([
              Promise.all([
                docRef.get({ source: 'server' }),
                targetRef.get({ source: 'server' }).catch(() => null)
              ]),
              new Promise((_, reject) => { swTimer = setTimeout(() => reject(new Error('switch_server_timeout')), 5500); })
            ]).finally(() => {
              if (swTimer) clearTimeout(swTimer);
            });
          } catch (srvErr) {
            [snap, targetSnap] = await Promise.all([
              docRef.get(),
              targetRef.get().catch(() => null)
            ]);
          }
          if (snap && snap.exists) {
            remoteDocData = snap.data() || {};
            storedHash = typeof remoteDocData.passwordHash === 'string' ? remoteDocData.passwordHash : '';
          }
          if (targetSnap && targetSnap.exists) {
            remoteTargetData = targetSnap.data() || {};
          }
        } catch (e) { }
      }

      const localCached = readStoreLocalCache(code);
      if (!remoteDocData && localCached && typeof localCached.passwordHash === 'string') {
        storedHash = localCached.passwordHash;
      }

      const expectedHash = storedHash || hashStorePassword(code, code);
      if (savedHash !== expectedHash) {
        upsertSavedStore({ code, passHash: '', touchTime: false });
        if (skState.storeCode) logoutStore(true);
        const codeInp = document.getElementById('skLoginCode');
        const passInp = document.getElementById('skLoginPass');
        if (codeInp) codeInp.value = code;
        setLoginError(`Mật khẩu mã ST ${code} đã thay đổi. Vui lòng nhập mật khẩu mới.`);
        if (passInp) setTimeout(() => passInp.focus(), 60);
        return false;
      }

      // Chuyển mã ST sạch tuyệt đối: ngắt listener cũ, tăng epoch, xóa sạch RAM mọi module rồi nạp đúng ST đích
      stopStoreRealtimeSync();
      skState.sessionEpoch++;
      clearActiveStoreInMemory();
      skState.storeCode = code;
      skState.storePasswordHash = storedHash;
      skState.sessionPassHash = savedHash;
      saveAuthSession(code, savedHash);
      upsertSavedStore({
        code,
        passHash: savedHash,
        storeName: (remoteDocData && remoteDocData.customStoreName)
          || (remoteDocData && remoteDocData.current && remoteDocData.current.storeName)
          || (localCached && localCached.customStoreName)
          || (localCached && localCached.current && localCached.current.storeName)
          || (saved && saved.storeName)
          || ''
      });

      const seed = remoteDocData || localCached;
      const localTargetSeed = readTargetLocalCache(code);
      if (localTargetSeed) mergeTargetOverrideDocIntoState(localTargetSeed);
      if (seed && seed.targetOverrides) mergeTargetOverrideDocIntoState(seed.targetOverrides);
      if (remoteTargetData) mergeTargetOverrideDocIntoState(remoteTargetData);

      if (seed) {
        skState.customStoreName = typeof seed.customStoreName === 'string' ? seed.customStoreName.trim() : '';
        skState.lastUpdatedAt = Number(seed.updatedAt) || 0;
        skState.current = seed.current ? applyTargetOverrideToMetrics({ ...seed.current, period: 'cumulative' }, 'cumulative') : null;
        skState.realtimeCurrent = seed.realtimeCurrent ? applyTargetOverrideToMetrics({ ...seed.realtimeCurrent, period: 'realtime' }, 'realtime') : null;
        skState.savedReports = Array.isArray(seed.reports) ? seed.reports : [];
        if (window.SucKhoeThiDuaModule) {
          if (seed.contest) window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(seed.contest, 'cumulative'), 'cumulative');
          if (seed.realtimeContest) window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(seed.realtimeContest, 'realtime'), 'realtime');
        }
        if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.setRoster === 'function') {
          window.SucKhoeNhanVienModule.setRoster(seed.staffRoster || null);
        }
        if (window.SucKhoeNhanVienModule && seed.staffHealth) {
          window.SucKhoeNhanVienModule.setData(seed.staffHealth);
        }
        if (window.SucKhoeNhanVienModule && seed.realtimeStaffHealth && typeof window.SucKhoeNhanVienModule.setRealtimeData === 'function') {
          window.SucKhoeNhanVienModule.setRealtimeData(seed.realtimeStaffHealth);
        }
        if (window.SucKhoeThiDuaNhanVienModule && seed.staffContest) {
          window.SucKhoeThiDuaNhanVienModule.setData(seed.staffContest);
        }
        if (window.SucKhoeTraGopModule && seed.staffInstallment) {
          window.SucKhoeTraGopModule.setData(seed.staffInstallment);
        }
        if (window.SucKhoeThuongModule && seed.rewardRuleConfig && typeof window.SucKhoeThuongModule.setRuleConfig === 'function') {
          window.SucKhoeThuongModule.setRuleConfig(seed.rewardRuleConfig);
        }
      }
      if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.setRewardPrefs === 'function' && skState.targetOverrides && skState.targetOverrides.rewardPrefs) {
        window.SucKhoeThuongModule.setRewardPrefs(skState.targetOverrides.rewardPrefs, { silent: true });
      }
      saveTargetLocalCache();
      saveStoreLocalCache();

      const loadedStoreName = getActiveStoreDisplayName();
      if (loadedStoreName) upsertSavedStore({ code, storeName: loadedStoreName, touchTime: false });

      renderAuthViewState();
      renderDashboard();
      startStoreRealtimeSync(code);
      showSkToast(`🔄 Đã chuyển sang mã siêu thị ${code} — dữ liệu tách biệt & đồng bộ realtime!`, 'success');
      return true;
    } finally {
      skState.loggingIn = false;
    }
  }

  function openAddAnotherStoreLogin() {
    if (isAnyScanning()) {
      showSkToast(`⏳ Đang quét ảnh OCR cho mã ST ${skState.storeCode || ''}. Vui lòng chờ quét xong rồi mới thêm mã ST khác!`, 'info');
      return false;
    }
    closeStoreSwitcherMenu();
    logoutStore(true);
    setLoginError('');
    const codeInp = document.getElementById('skLoginCode');
    const passInp = document.getElementById('skLoginPass');
    if (codeInp) codeInp.value = '';
    if (passInp) passInp.value = '';
    if (codeInp) setTimeout(() => codeInp.focus(), 60);
    return true;
  }

  function logoutStore(silent = false) {
    if (!silent && isAnyScanning()) {
      showSkToast(`⏳ Đang quét ảnh OCR cho mã ST ${skState.storeCode || ''}. Vui lòng chờ quét xong rồi mới đăng xuất để tránh nhầm dữ liệu!`, 'info');
      return false;
    }
    const oldCode = skState.storeCode;
    closeStoreSwitcherMenu();
    stopStoreRealtimeSync();
    skState.sessionEpoch++;
    clearActiveStoreInMemory();
    skState.storeCode = '';
    skState.sessionPassHash = '';
    skState.syncState = 'idle';
    saveAuthSession('', '');
    renderAuthViewState();
    renderDashboard();
    if (!silent && oldCode) {
      showSkToast(`Đã đăng xuất khỏi mã siêu thị ${oldCode}.`, 'info');
    }
    const codeInp = document.getElementById('skLoginCode');
    if (codeInp) setTimeout(() => codeInp.focus(), 60);
    return true;
  }

  function openChangePasswordModal() {
    if (!skState.storeCode) return;
    const modal = document.getElementById('skChangePassModal');
    if (!modal) return;
    const titleEl = document.getElementById('skChgPassTitle');
    if (titleEl) titleEl.textContent = `Đổi Mật Khẩu — Mã ST ${skState.storeCode}`;
    const hintEl = document.getElementById('skChgPassHint');
    if (hintEl) {
      hintEl.textContent = skState.storePasswordHash
        ? `Nhập mật khẩu hiện tại của siêu thị ${skState.storeCode} để đổi sang mật khẩu mới.`
        : `Siêu thị ${skState.storeCode} đang dùng mật khẩu mặc định là ${skState.storeCode}. Nhập mật khẩu mới để bảo vệ dữ liệu.`;
    }
    ['skChgPassCurrent', 'skChgPassNew', 'skChgPassConfirm'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    setChangePassError('');
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    const curInp = document.getElementById('skChgPassCurrent');
    if (curInp) setTimeout(() => curInp.focus(), 60);
  }

  function closeChangePasswordModal() {
    const modal = document.getElementById('skChangePassModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitChangePasswordModal() {
    if (!skState.storeCode) return;
    const curPass = String((document.getElementById('skChgPassCurrent') || {}).value || '').trim();
    const newPass = String((document.getElementById('skChgPassNew') || {}).value || '').trim();
    const confPass = String((document.getElementById('skChgPassConfirm') || {}).value || '').trim();

    if (!curPass) {
      setChangePassError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    const curCheck = verifyStorePassword(skState.storeCode, curPass, skState.storePasswordHash);
    if (!curCheck.ok) {
      setChangePassError('Mật khẩu hiện tại chưa chính xác.');
      return;
    }
    if (newPass.length < 4) {
      setChangePassError('Mật khẩu mới cần tối thiểu 4 ký tự.');
      return;
    }
    if (newPass !== confPass) {
      setChangePassError('Nhập lại mật khẩu mới chưa khớp.');
      return;
    }

    const newHash = hashStorePassword(skState.storeCode, newPass);
    skState.storePasswordHash = newHash;
    skState.sessionPassHash = newHash;
    saveAuthSession(skState.storeCode, newHash);
    upsertSavedStore({ code: skState.storeCode, passHash: newHash, storeName: getActiveStoreDisplayName() });
    const ok = await syncActiveStoreToCloud(['passwordHash']);
    closeChangePasswordModal();
    showSkToast(
      ok
        ? `Đã đổi mật khẩu cho mã ST ${skState.storeCode} và đồng bộ tất cả thiết bị!`
        : `Đã đổi mật khẩu cho mã ST ${skState.storeCode} (lưu tạm trên máy).`,
      ok ? 'success' : 'info'
    );
  }

  function openWipeDataModal() {
    if (!skState.storeCode) return;
    if (isAnyScanning()) {
      showSkToast(`⏳ Đang quét ảnh OCR cho mã ST ${skState.storeCode}. Vui lòng chờ quét xong rồi mới xoá dữ liệu!`, 'info');
      return;
    }
    closeStoreSwitcherMenu();
    const modal = document.getElementById('skWipeDataModal');
    const codeSpan = document.getElementById('skWipeStoreCode');
    const chkStore = document.getElementById('skWipeChkStore');
    const chkStaff = document.getElementById('skWipeChkStaff');
    const chkHist = document.getElementById('skWipeChkHistory');
    const chkRoster = document.getElementById('skWipeChkRoster');
    if (codeSpan) codeSpan.textContent = skState.storeCode;
    if (chkStore) chkStore.checked = true;
    if (chkStaff) chkStaff.checked = true;
    if (chkHist) chkHist.checked = true;
    if (chkRoster) chkRoster.checked = false;
    if (modal) {
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeWipeDataModal() {
    const modal = document.getElementById('skWipeDataModal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  async function executeWipeStoreData(opts = {}) {
    if (!skState.storeCode) return false;
    if (isAnyScanning()) {
      showSkToast(`⏳ Đang quét ảnh OCR cho mã ST ${skState.storeCode}. Vui lòng chờ quét xong!`, 'info');
      return false;
    }
    const wipeStore = opts.store !== false;
    const wipeStaff = opts.staff !== false;
    const wipeHistory = opts.history !== false;
    const wipeRoster = Boolean(opts.roster);
    if (!wipeStore && !wipeStaff && !wipeHistory && !wipeRoster) {
      showSkToast('Vui lòng chọn ít nhất 1 mục cần xoá trắng.', 'info');
      return false;
    }

    const code = skState.storeCode;
    const wipedKeys = [];
    const nowTs = Date.now();

    if (wipeStore) {
      skState.current = null;
      skState.realtimeCurrent = null;
      skState.sourceImageUrl = '';
      skState.rawOcrCards = [];
      skState.activeSavedId = null;
      const keepRewardPrefs = (skState.targetOverrides && skState.targetOverrides.rewardPrefs) || null;
      skState.targetOverrides = {
        updatedAt: Math.max((Number(skState.targetOverrides && skState.targetOverrides.updatedAt) || 0) + 1, nowTs),
        realtime: null,
        cumulative: null,
        rewardPrefs: keepRewardPrefs
      };
      if (window.SucKhoeThiDuaModule && typeof window.SucKhoeThiDuaModule.clearContest === 'function') {
        window.SucKhoeThiDuaModule.clearContest('all');
      }
      wipedKeys.push('current', 'realtimeCurrent', 'contest', 'realtimeContest', 'targetOverrides');
    }

    if (wipeStaff) {
      if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.clearData === 'function') {
        window.SucKhoeNhanVienModule.clearData();
      }
      if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.clearRealtimeData === 'function') {
        window.SucKhoeNhanVienModule.clearRealtimeData();
      }
      if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.clearData === 'function') {
        window.SucKhoeThiDuaNhanVienModule.clearData();
      }
      if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.clearData === 'function') {
        window.SucKhoeTraGopModule.clearData();
      }
      wipedKeys.push('staffHealth', 'realtimeStaffHealth', 'staffContest', 'staffInstallment');
    }

    if (wipeHistory) {
      skState.savedReports = [];
      skState.activeSavedId = null;
      wipedKeys.push('reports');
    }

    if (wipeRoster) {
      if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.clearRoster === 'function') {
        window.SucKhoeNhanVienModule.clearRoster();
      }
      wipedKeys.push('staffRoster');
    }

    closeWipeDataModal();
    renderDashboard();
    renderAuthViewState();

    const syncTasks = [syncActiveStoreToCloud(wipedKeys, code)];
    if (wipeStore) syncTasks.push(syncTargetOverridesToCloud(code));
    const results = await Promise.all(syncTasks);
    const allOk = results.every(Boolean);

    showSkToast(
      allOk
        ? `🧹 Đã xoá trắng dữ liệu cũ của mã ST ${code} & đồng bộ sạch lên Cloud!`
        : `🧹 Đã xoá trắng dữ liệu cũ trên máy cho mã ST ${code} (đang chờ mạng đồng bộ Cloud).`,
      allOk ? 'success' : 'info'
    );
    return true;
  }

  // ---------------- BIND EVENTS & INIT ----------------
  function bindEvents() {
    const fileInput = document.getElementById('skInputFile');
    const contestFileInput = document.getElementById('skInputContestFile');
    const btnPick = document.getElementById('skBtnPickImage');
    const btnPasteImg = document.getElementById('skBtnPasteImage');
    const pasteCatcher = document.getElementById('skPasteCatcher');
    const pasteCatcherClose = document.getElementById('skPasteCatcherClose');
    const pasteEditable = document.getElementById('skPasteEditable');
    const btnPickContest = document.getElementById('skBtnPickContest');
    const btnSample = document.getElementById('skBtnLoadSample');
    const btnSampleEmpty = document.getElementById('skBtnEmptySample');
    const btnWipeData = document.getElementById('skBtnWipeData');
    const btnSaveHistory = document.getElementById('skBtnSaveHistory');
    const btnChangePass = document.getElementById('skBtnChangePass');
    const btnLogout = document.getElementById('skBtnLogoutStore');
    const uploadCard = document.getElementById('skUploadCard');

    const clipUtils = window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.clipboardUtils;
    const storePasteCtrl = (clipUtils && typeof clipUtils.bindPasteImageControl === 'function')
      ? clipUtils.bindPasteImageControl({
        buttons: [btnPasteImg],
        catcher: pasteCatcher,
        closeBtn: pasteCatcherClose,
        editable: pasteEditable,
        uploadCard,
        notify: showSkToast,
        onImages: async (files) => {
          if (skState.scanning) {
            showSkToast('⏳ Đang phân tích ảnh trước đó, vui lòng đợi xong rồi dán tiếp...', 'info');
            return;
          }
          for (let i = 0; i < files.length; i++) {
            await analyzeUploadedImageFile(files[i], 'auto');
          }
        }
      })
      : null;

    // Tự động kéo dữ liệu mới nhất từ Cloud khi quay lại tab laptop / bật màn hình / có mạng trở lại
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && skState.storeCode) {
          ensureStoreCloudFresh(false);
        }
      });
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('focus', () => {
        if (skState.storeCode) ensureStoreCloudFresh(false);
      });
      window.addEventListener('online', () => {
        if (skState.storeCode) {
          stopStoreRealtimeSync();
          startStoreRealtimeSync(skState.storeCode);
          if (skState.pendingTargetSync) {
            syncTargetOverridesToCloud();
          }
          if (skState.pendingSyncKeys && skState.pendingSyncKeys.length) {
            syncActiveStoreToCloud([...skState.pendingSyncKeys]);
          }
        }
      });
      // Đồng bộ tức thì 0ms giữa nhiều tab trong cùng trình duyệt
      window.addEventListener('storage', (ev) => {
        if (!skState.storeCode || !ev || !ev.key || !ev.newValue) return;
        if (ev.key === getTargetCacheKey(skState.storeCode)) {
          try {
            const parsed = JSON.parse(ev.newValue);
            applyRemoteTargetDoc(parsed, { fromCache: false, hasPendingWrites: false });
          } catch (e) { }
        }
      });
    }

    // Sub-tabs: Sức Khoẻ Siêu Thị / Sức Khoẻ Nhân Viên
    document.querySelectorAll('[data-sk-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setSubTab(btn.getAttribute('data-sk-subtab') || 'store', true);
      });
    });

    // Period switcher: REALTIME / LŨY KẾ
    document.querySelectorAll('[data-sk-period]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setStorePeriod(btn.getAttribute('data-sk-period') || 'cumulative', true);
      });
    });

    // Login screen events
    const loginForm = document.getElementById('skLoginForm');
    const loginCodeInp = document.getElementById('skLoginCode');
    const loginPassInp = document.getElementById('skLoginPass');
    const btnTogglePassVis = document.getElementById('skBtnTogglePassVis');

    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        loginWithStoreCode(loginCodeInp ? loginCodeInp.value : '', loginPassInp ? loginPassInp.value : '');
      });
    }
    if (btnTogglePassVis && loginPassInp) {
      btnTogglePassVis.addEventListener('click', () => {
        const isPwd = loginPassInp.type === 'password';
        loginPassInp.type = isPwd ? 'text' : 'password';
        btnTogglePassVis.textContent = isPwd ? '🙈' : '👁️';
      });
    }

    if (btnPick && fileInput) {
      if (String(btnPick.tagName || '').toUpperCase() !== 'LABEL') {
        btnPick.addEventListener('click', () => fileInput.click());
      } else {
        btnPick.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInput.click();
          }
        });
      }
    }
    if (btnPickContest && contestFileInput) {
      btnPickContest.addEventListener('click', () => contestFileInput.click());
    }
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const files = Array.from((e.target && e.target.files) || []);
        try { fileInput.value = ''; } catch (err) { }
        if (!files.length) return;
        if (skState.scanning) {
          showSkToast('⏳ Đang phân tích ảnh trước đó, vui lòng đợi xong rồi thêm tiếp...', 'info');
          return;
        }
        for (let i = 0; i < files.length; i++) {
          await analyzeUploadedImageFile(files[i], 'auto');
        }
      });
    }
    if (contestFileInput) {
      contestFileInput.addEventListener('change', async (e) => {
        const f = e.target && e.target.files && e.target.files[0];
        try { contestFileInput.value = ''; } catch (err) { }
        if (!f) return;
        await analyzeUploadedImageFile(f, 'contest');
      });
    }

    const loadSample = async () => {
      const storeLabel = skState.storeCode ? `SIÊU THỊ ${skState.storeCode}` : 'ĐML_CMA_LVL - 155A NGUYỄN TẤT THÀNH';
      const isRt = skState.storePeriod === 'realtime';
      const samplePayload = isRt
        ? {
          ...SK_SAMPLE_DATA,
          period: 'realtime',
          storeName: storeLabel,
          reportDate: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay',
          dtQuyDoi: 245,
          dtDuKien: 295,
          targetDt: 240,
          origTargetDt: 240,
          htTargetDtPct: 102.1,
          dtKhoanVay: 18,
          bills: 36,
          customers: 195,
          tlpvtcPct: 18.5,
          ebillCount: 35,
          ebillTotal: 36,
          ebillPct: 97.2,
          comboCount: 4,
          comboProjected: 5,
          comboCE: 2,
          comboGD: 2,
          updatedAt: Date.now(),
          sourceMode: 'sample'
        }
        : {
          ...SK_SAMPLE_DATA,
          period: 'cumulative',
          storeName: storeLabel,
          updatedAt: Date.now(),
          sourceMode: 'sample'
        };
      setActiveMetrics(samplePayload, skState.storePeriod);
      skState.activeSavedId = null;
      if (window.SucKhoeThiDuaModule && typeof window.SucKhoeThiDuaModule.loadSample === 'function') {
        window.SucKhoeThiDuaModule.loadSample(skState.storePeriod);
      }
      renderDashboard();
      await syncActiveStoreToCloud();
      showSkToast(`Đã nạp dữ liệu mẫu ${isRt ? '⚡ REALTIME' : '📊 LŨY KẾ'} cho mã ST ${skState.storeCode}!`, 'success');
    };
    if (btnSample) btnSample.addEventListener('click', loadSample);
    if (btnSampleEmpty) btnSampleEmpty.addEventListener('click', loadSample);
    if (btnWipeData) btnWipeData.addEventListener('click', openWipeDataModal);
    if (btnSaveHistory) btnSaveHistory.addEventListener('click', saveSnapshotToHistory);
    if (btnChangePass) btnChangePass.addEventListener('click', openChangePasswordModal);
    if (btnLogout) btnLogout.addEventListener('click', () => logoutStore(false));

    // Quick Multi-Store Switcher events (Topbar dropdown + Login saved chips)
    const switchMenu = document.getElementById('skStoreSwitcherMenu');
    const switchBtn = document.getElementById('skBtnSwitchStore');
    const storePillBtn = document.getElementById('skStorePillBtn');
    const btnAddAnotherStore = document.getElementById('skBtnAddAnotherStore');
    const loginSavedHost = document.getElementById('skLoginSavedStores');

    const toggleSwitcherMenu = (e) => {
      if (e) e.stopPropagation();
      if (!switchMenu) return;
      const willOpen = !switchMenu.classList.contains('is-open');
      if (willOpen) {
        renderStoreSwitcherUi();
        switchMenu.classList.add('is-open');
      } else {
        switchMenu.classList.remove('is-open');
      }
      if (switchBtn) switchBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      if (storePillBtn) storePillBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    };
    if (switchBtn) switchBtn.addEventListener('click', toggleSwitcherMenu);
    if (storePillBtn) storePillBtn.addEventListener('click', toggleSwitcherMenu);
    if (btnAddAnotherStore) {
      btnAddAnotherStore.addEventListener('click', () => openAddAnotherStoreLogin());
    }

    const handleSwitcherDelegatedClick = (e) => {
      const rmBtn = e.target && e.target.closest ? e.target.closest('[data-sk-remove-code]') : null;
      if (rmBtn) {
        e.stopPropagation();
        const code = rmBtn.getAttribute('data-sk-remove-code') || '';
        if (code) {
          removeSavedStore(code);
          showSkToast(`Đã gỡ mã ST ${code} khỏi danh sách chuyển nhanh trên thiết bị này.`, 'info');
        }
        return;
      }
      const goBtn = e.target && e.target.closest ? e.target.closest('[data-sk-switch-code]') : null;
      if (goBtn) {
        e.stopPropagation();
        const code = goBtn.getAttribute('data-sk-switch-code') || '';
        if (code) {
          closeMobileDrawer();
          closeMobileStoreMenu();
          switchToSavedStore(code);
        }
      }
    };
    if (switchMenu) switchMenu.addEventListener('click', handleSwitcherDelegatedClick);
    if (loginSavedHost) loginSavedHost.addEventListener('click', handleSwitcherDelegatedClick);

    // Mobile Spa-style Navigation Bar + Left Slide-Out Drawer events
    const mobMenuBtnTop = document.getElementById('skMobMenuBtnTop');
    const mobDrawerClose = document.getElementById('skMobDrawerClose');
    const mobDrawerBackdrop = document.getElementById('skMobileDrawerBackdrop');
    const mobDrawer = document.getElementById('skMobileDrawer');
    const mobQuickUploadBtn = document.getElementById('skMobQuickUploadBtn');
    const mobStorePillBtn = document.getElementById('skMobStorePillBtn');
    const mobStoreMenu = document.getElementById('skMobStoreMenu');
    const mobBtnAddStore = document.getElementById('skMobBtnAddStore');
    const drwStoresBox = document.getElementById('skDrwStoresBox');
    const drwBtnAddStore = document.getElementById('skDrwBtnAddStore');

    if (mobMenuBtnTop) mobMenuBtnTop.addEventListener('click', openMobileDrawer);
    const mobTopBrand = document.getElementById('skMobTopBrand');
    if (mobTopBrand) mobTopBrand.addEventListener('click', () => scrollMobileToTarget(null));
    if (mobDrawerClose) mobDrawerClose.addEventListener('click', closeMobileDrawer);
    if (mobDrawerBackdrop) mobDrawerBackdrop.addEventListener('click', closeMobileDrawer);
    if (mobStoreMenu) mobStoreMenu.addEventListener('click', handleSwitcherDelegatedClick);
    if (drwStoresBox) drwStoresBox.addEventListener('click', handleSwitcherDelegatedClick);
    if (mobBtnAddStore) {
      mobBtnAddStore.addEventListener('click', () => {
        closeMobileStoreMenu();
        openAddAnotherStoreLogin();
      });
    }
    if (drwBtnAddStore) {
      drwBtnAddStore.addEventListener('click', () => {
        closeMobileDrawer();
        openAddAnotherStoreLogin();
      });
    }
    if (mobQuickUploadBtn) {
      mobQuickUploadBtn.addEventListener('click', () => {
        closeMobileStoreMenu();
        const inp = skState.activeSubTab === 'staff'
          ? document.getElementById('skNvInputFile')
          : document.getElementById('skInputFile');
        if (inp) inp.click();
      });
    }
    if (mobStorePillBtn && mobStoreMenu) {
      mobStorePillBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !mobStoreMenu.classList.contains('is-open');
        if (willOpen) {
          renderStoreSwitcherUi();
          mobStoreMenu.classList.add('is-open');
        } else {
          mobStoreMenu.classList.remove('is-open');
        }
        mobStorePillBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
    }

    document.querySelectorAll('[data-sk-mob-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateMobileSection(btn.getAttribute('data-sk-mob-nav') || 'cumulative');
      });
    });
    document.querySelectorAll('[data-sk-drawer-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigateMobileSection(btn.getAttribute('data-sk-drawer-nav') || 'cumulative');
      });
    });
    document.querySelectorAll('[data-sk-drawer-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.getAttribute('data-sk-drawer-act') || '';
        if (act === 'toggle-stores') {
          if (drwStoresBox) {
            const willShow = drwStoresBox.hidden;
            if (willShow) renderStoreSwitcherUi();
            drwStoresBox.hidden = !willShow;
            btn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
          }
          return;
        }
        closeMobileDrawer();
        if (act === 'export-combined') exportCombined1And5Png();
        else if (act === 'adjust-target') openTargetAdjustModal('m1');
        else if (act === 'open-roster') {
          const rBtn = document.getElementById('skNvBtnOpenRoster');
          if (rBtn) rBtn.click();
        } else if (act === 'rename-store') openStoreNameModal();
        else if (act === 'save-history') saveSnapshotToHistory();
        else if (act === 'wipe-data') openWipeDataModal();
        else if (act === 'change-pass') openChangePasswordModal();
        else if (act === 'go-home') {
          const homeBtn = document.getElementById('tabNavHome');
          if (homeBtn) homeBtn.click();
        } else if (act === 'logout') logoutStore(false);
      });
    });

    // Vuốt sang trái trên ngăn kéo để đóng tự nhiên trên mobile
    if (mobDrawer) {
      let touchStartX = 0;
      let touchStartY = 0;
      mobDrawer.addEventListener('touchstart', (e) => {
        if (!e.touches || !e.touches.length) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }, { passive: true });
      mobDrawer.addEventListener('touchend', (e) => {
        if (!e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = Math.abs(e.changedTouches[0].clientY - touchStartY);
        if (dx < -55 && dy < 70) closeMobileDrawer();
      }, { passive: true });
    }

    document.addEventListener('click', (e) => {
      const t = e.target;
      if (mobStoreMenu && mobStoreMenu.classList.contains('is-open')) {
        if (!mobStoreMenu.contains(t) && !(mobStorePillBtn && mobStorePillBtn.contains(t))) {
          closeMobileStoreMenu();
        }
      }
      if (!switchMenu || !switchMenu.classList.contains('is-open')) return;
      if (switchMenu.contains(t) || (switchBtn && switchBtn.contains(t)) || (storePillBtn && storePillBtn.contains(t))) return;
      closeStoreSwitcherMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (switchMenu && switchMenu.classList.contains('is-open')) closeStoreSwitcherMenu();
        if (mobStoreMenu && mobStoreMenu.classList.contains('is-open')) closeMobileStoreMenu();
        if (mobDrawer && mobDrawer.classList.contains('is-open')) closeMobileDrawer();
      }
      if (e.key === 'Escape') {
        const wModal = document.getElementById('skWipeDataModal');
        if (wModal && wModal.classList.contains('is-open')) closeWipeDataModal();
      }
    });

    // Wipe Old Data modal events
    const wipeModal = document.getElementById('skWipeDataModal');
    const btnCloseWipe = document.getElementById('skBtnCloseWipe');
    const btnCancelWipe = document.getElementById('skBtnCancelWipe');
    const btnConfirmWipe = document.getElementById('skBtnConfirmWipe');
    if (btnCloseWipe) btnCloseWipe.addEventListener('click', closeWipeDataModal);
    if (btnCancelWipe) btnCancelWipe.addEventListener('click', closeWipeDataModal);
    if (btnConfirmWipe) {
      btnConfirmWipe.addEventListener('click', async () => {
        const chkStore = document.getElementById('skWipeChkStore');
        const chkStaff = document.getElementById('skWipeChkStaff');
        const chkHist = document.getElementById('skWipeChkHistory');
        const chkRoster = document.getElementById('skWipeChkRoster');
        await executeWipeStoreData({
          store: Boolean(chkStore && chkStore.checked),
          staff: Boolean(chkStaff && chkStaff.checked),
          history: Boolean(chkHist && chkHist.checked),
          roster: Boolean(chkRoster && chkRoster.checked)
        });
      });
    }
    if (wipeModal) {
      wipeModal.addEventListener('click', (e) => {
        if (e.target === wipeModal) closeWipeDataModal();
      });
    }

    // Change Password modal events
    const chgModal = document.getElementById('skChangePassModal');
    const btnCloseChg = document.getElementById('skBtnCloseChgPass');
    const btnCancelChg = document.getElementById('skBtnCancelChgPass');
    const btnSubmitChg = document.getElementById('skBtnSubmitChgPass');
    if (btnCloseChg) btnCloseChg.addEventListener('click', closeChangePasswordModal);
    if (btnCancelChg) btnCancelChg.addEventListener('click', closeChangePasswordModal);
    if (btnSubmitChg) btnSubmitChg.addEventListener('click', submitChangePasswordModal);
    if (chgModal) {
      chgModal.addEventListener('click', (e) => {
        if (e.target === chgModal) closeChangePasswordModal();
      });
    }
    ['skChgPassCurrent', 'skChgPassNew', 'skChgPassConfirm'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitChangePasswordModal();
          }
        });
      }
    });

    // Drag & drop 1 hoặc nhiều ảnh (tự phân loại KPI & BC Thi đua)
    if (uploadCard) {
      ['dragenter', 'dragover'].forEach((evt) => {
        uploadCard.addEventListener(evt, (e) => {
          e.preventDefault();
          uploadCard.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        uploadCard.addEventListener(evt, (e) => {
          e.preventDefault();
          uploadCard.classList.remove('is-dragover');
        });
      });
      uploadCard.addEventListener('drop', async (e) => {
        const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter((f) => f && f.type && f.type.startsWith('image/'));
        for (let i = 0; i < files.length; i++) {
          await analyzeUploadedImageFile(files[i], 'auto');
        }
      });
    }

    // Dán trực tiếp ảnh chụp màn hình (Ctrl+V / Cmd+V) khi đã đăng nhập & đang mở trang Sức Khoẻ Siêu Thị
    document.addEventListener('paste', async (e) => {
      if (!skState.storeCode) return;
      const sec = document.getElementById('sectionSucKhoeSieuThi');
      if (!sec) return;
      const secDisp = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(sec).display : sec.style.display;
      if (secDisp === 'none') return;
      const editModal = document.getElementById('skEditModal');
      const storeNameModal = document.getElementById('skStoreNameModal');
      const tdEditModal = document.getElementById('skContestEditModal');
      const chgModal = document.getElementById('skChangePassModal');
      const wipeModal = document.getElementById('skWipeDataModal');
      const taModal = document.getElementById('skTargetAdjustModal');
      const nvModal = document.getElementById('skStaffEditModal');
      const nvAllocModal = document.getElementById('skStaffTargetModal');
      const nvRosterModal = document.getElementById('skStaffRosterModal');
      if ((editModal && editModal.classList.contains('is-open')) ||
          (storeNameModal && storeNameModal.classList.contains('is-open')) ||
          (tdEditModal && tdEditModal.classList.contains('is-open')) ||
          (chgModal && chgModal.classList.contains('is-open')) ||
          (wipeModal && wipeModal.classList.contains('is-open')) ||
          (taModal && taModal.classList.contains('is-open')) ||
          (nvModal && nvModal.classList.contains('is-open')) ||
          (nvAllocModal && nvAllocModal.classList.contains('is-open')) ||
          (nvRosterModal && nvRosterModal.classList.contains('is-open'))) return;

      let pasted = [];
      if (clipUtils && typeof clipUtils.extractImagesFromClipboardData === 'function') {
        pasted = clipUtils.extractImagesFromClipboardData(e.clipboardData);
      } else {
        const items = e.clipboardData && e.clipboardData.items;
        if (items) {
          for (let i = 0; i < items.length; i++) {
            if (items[i].type && items[i].type.startsWith('image/')) {
              const f = items[i].getAsFile();
              if (f) pasted.push(f);
            }
          }
        }
      }
      if (!pasted.length && e.clipboardData && typeof e.clipboardData.getData === 'function' && clipUtils && typeof clipUtils.extractImageFilesFromHtmlString === 'function') {
        const htmlStr = e.clipboardData.getData('text/html') || '';
        if (htmlStr && /<img\b/i.test(htmlStr)) {
          e.preventDefault();
          pasted = await clipUtils.extractImageFilesFromHtmlString(htmlStr, 'pasted-html');
        }
      }
      if (pasted.length) {
        e.preventDefault();
        const staffPanel = document.getElementById('skPanelStaff');
        const isStaffTab = skState.activeSubTab === 'staff' || Boolean(staffPanel && staffPanel.classList.contains('is-active'));
        if (isStaffTab) {
          const tdnvMod = window.SucKhoeThiDuaNhanVienModule;
          const nvMod = window.SucKhoeNhanVienModule;
          if (tdnvMod && typeof tdnvMod.enqueueImageFiles === 'function') {
            if (nvMod && typeof nvMod.closePasteCatcher === 'function') nvMod.closePasteCatcher();
            if (typeof tdnvMod.closePasteCatcher === 'function') tdnvMod.closePasteCatcher();
            if (nvMod && typeof nvMod.flashUploadCard === 'function') nvMod.flashUploadCard();
            else if (typeof tdnvMod.flashUploadCard === 'function') tdnvMod.flashUploadCard();
            await tdnvMod.enqueueImageFiles(pasted, 'Ảnh dán');
            return;
          }
          if (nvMod && typeof nvMod.analyzeStaffImageFile === 'function') {
            if (typeof nvMod.closePasteCatcher === 'function') nvMod.closePasteCatcher();
            if (typeof nvMod.flashUploadCard === 'function') nvMod.flashUploadCard();
            await nvMod.analyzeStaffImageFile(pasted[0]);
            return;
          }
        }
        if (skState.scanning) {
          showSkToast('⏳ Đang phân tích ảnh trước đó, vui lòng đợi xong rồi dán tiếp...', 'info');
          return;
        }
        if (storePasteCtrl) {
          storePasteCtrl.closeCatcher();
          storePasteCtrl.flashCard();
        }
        showSkToast('📋 Đã nhận ảnh dán — đang phân tích...', 'info');
        for (let i = 0; i < pasted.length; i++) {
          await analyzeUploadedImageFile(pasted[i], 'auto');
        }
      }
    });

    // Edit Modal controls
    const editModal = document.getElementById('skEditModal');
    const btnCloseEdit = document.getElementById('skBtnCloseEdit');
    const btnCancelEdit = document.getElementById('skBtnCancelEdit');
    const btnSaveEdit = document.getElementById('skBtnSaveEdit');
    if (btnCloseEdit) btnCloseEdit.addEventListener('click', closeEditModal);
    if (btnCancelEdit) btnCancelEdit.addEventListener('click', closeEditModal);
    if (btnSaveEdit) btnSaveEdit.addEventListener('click', submitEditModal);
    if (editModal) {
      editModal.addEventListener('click', (e) => {
        if (e.target === editModal) closeEditModal();
      });
    }

    // Store Name Quick-Edit Modal controls
    const storeNameModalEl = document.getElementById('skStoreNameModal');
    const btnCloseStoreName = document.getElementById('skBtnCloseStoreName');
    const btnCancelStoreName = document.getElementById('skBtnCancelStoreName');
    const btnSaveStoreName = document.getElementById('skBtnSaveStoreName');
    const storeNameInp = document.getElementById('skStoreNameInput');
    if (btnCloseStoreName) btnCloseStoreName.addEventListener('click', closeStoreNameModal);
    if (btnCancelStoreName) btnCancelStoreName.addEventListener('click', closeStoreNameModal);
    if (btnSaveStoreName) btnSaveStoreName.addEventListener('click', submitStoreNameModal);
    if (storeNameInp) {
      storeNameInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitStoreNameModal();
        }
      });
    }
    if (storeNameModalEl) {
      storeNameModalEl.addEventListener('click', (e) => {
        if (e.target === storeNameModalEl) closeStoreNameModal();
      });
    }

    // Source Image Modal controls
    const srcModal = document.getElementById('skSourceModal');
    const btnCloseSrc = document.getElementById('skBtnCloseSource');
    const btnDoneSrc = document.getElementById('skBtnDoneSource');
    if (btnCloseSrc) btnCloseSrc.addEventListener('click', closeSourceModal);
    if (btnDoneSrc) btnDoneSrc.addEventListener('click', closeSourceModal);
    if (srcModal) {
      srcModal.addEventListener('click', (e) => {
        if (e.target === srcModal) closeSourceModal();
      });
    }

    // Target Adjust Modal (Mục 1 & Mục 5) controls
    const taModal = document.getElementById('skTargetAdjustModal');
    const taBtnClose = document.getElementById('skTaBtnClose');
    const taBtnCancel = document.getElementById('skTaBtnCancel');
    const taBtnSave = document.getElementById('skTaBtnSave');
    const taBtnResetAll = document.getElementById('skTaBtnResetAll');
    const taBtnResetM1 = document.getElementById('skTaBtnResetM1');
    const taBtnResetM5 = document.getElementById('skTaBtnResetM5');
    const taDtInp = document.getElementById('skTaTargetDtInput');
    const taDtSlider = document.getElementById('skTaDtSlider');
    const taDtSliderVal = document.getElementById('skTaDtSliderVal');
    const taCatSlider = document.getElementById('skTaCatSlider');
    const taCatSliderVal = document.getElementById('skTaCatSliderVal');
    const taM5Search = document.getElementById('skTaM5Search');

    if (taBtnClose) taBtnClose.addEventListener('click', closeTargetAdjustModal);
    if (taBtnCancel) taBtnCancel.addEventListener('click', closeTargetAdjustModal);
    if (taBtnSave) taBtnSave.addEventListener('click', submitTargetAdjustModal);
    if (taModal) {
      taModal.addEventListener('click', (e) => {
        if (e.target === taModal) closeTargetAdjustModal();
      });
    }
    if (taDtInp) {
      taDtInp.addEventListener('input', () => {
        const raw = taDtInp.value;
        const selStart = typeof taDtInp.selectionStart === 'number' ? taDtInp.selectionStart : raw.length;
        const digitsBefore = raw.slice(0, selStart).replace(/\D/g, '').length;
        const { formatted, num } = formatTargetDtDigits(raw);
        taState.m1DraftTargetDt = num;
        if (taDtInp.value !== formatted) {
          taDtInp.value = formatted;
          let pos = 0;
          let seen = 0;
          while (pos < formatted.length && seen < digitsBefore) {
            if (/\d/.test(formatted[pos])) seen++;
            pos++;
          }
          try { taDtInp.setSelectionRange(pos, pos); } catch (e) { }
        }
        renderTaM1LivePreview();
      });
      taDtInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitTargetAdjustModal();
        }
      });
    }
    if (taDtSlider) {
      taDtSlider.addEventListener('input', () => {
        if (!taState.hasM1) return;
        const pct = Number(taDtSlider.value);
        const base = taState.m1OrigTargetDt || taState.m1DraftTargetDt;
        if (!base || !Number.isFinite(pct)) return;
        const nextVal = Math.max(1, Math.round(base * (1 + pct / 100)));
        taState.m1DraftTargetDt = nextVal;
        if (taDtInp) taDtInp.value = fmtInt(nextVal);
        renderTaM1LivePreview();
        updateTaSliderVisual(taDtSlider, taDtSliderVal, pct, false);
      });
    }
    if (taBtnResetM1) {
      taBtnResetM1.addEventListener('click', () => {
        if (!taState.hasM1 || !taState.m1OrigTargetDt) return;
        taState.m1DraftTargetDt = taState.m1OrigTargetDt;
        if (taDtInp) taDtInp.value = fmtInt(taState.m1OrigTargetDt);
        renderTaM1LivePreview();
      });
    }
    if (taM5Search) {
      taM5Search.addEventListener('input', () => {
        taState.m5Search = taM5Search.value || '';
        renderTaM5Table();
      });
    }
    if (taCatSlider) {
      taCatSlider.addEventListener('input', () => {
        if (!taState.hasM5) return;
        const pct = Number(taCatSlider.value);
        if (!Number.isFinite(pct)) return;
        updateTaSliderVisual(taCatSlider, taCatSliderVal, pct, false);
        const targets = getFilteredTaM5Items();
        targets.forEach((it) => {
          const base = it.origTarget || it.target;
          if (!base || base <= 0) return;
          const rawNext = base * (1 + pct / 100);
          it.draftTarget = it.unit === 'SL'
            ? Math.max(1, Math.round(rawNext))
            : Math.max(0.01, Math.round(rawNext * 100) / 100);
          const tr = document.querySelector(`#skTaM5Rows tr[data-ta-idx="${it.idx}"]`);
          if (tr) {
            const rowInp = tr.querySelector('.sk-ta-cat-input');
            if (rowInp) rowInp.value = fmtTaInputVal(it.draftTarget, it.unit);
            updateTaM5RowCellsInPlace(tr, it);
          }
        });
        renderTaM5LiveStats();
      });
    }
    if (taBtnResetM5) {
      taBtnResetM5.addEventListener('click', () => {
        if (!taState.hasM5) return;
        taState.m5Items.forEach((it) => {
          if (it.origTarget > 0) it.draftTarget = it.origTarget;
        });
        updateTaSliderVisual(taCatSlider, taCatSliderVal, 0, true);
        renderTaM5Table();
      });
    }
    if (taBtnResetAll) {
      taBtnResetAll.addEventListener('click', () => {
        if (taState.hasM1 && taState.m1OrigTargetDt) {
          taState.m1DraftTargetDt = taState.m1OrigTargetDt;
          if (taDtInp) taDtInp.value = fmtInt(taState.m1OrigTargetDt);
          renderTaM1LivePreview();
        }
        if (taState.hasM5) {
          taState.m5Items.forEach((it) => {
            if (it.origTarget > 0) it.draftTarget = it.origTarget;
          });
          updateTaSliderVisual(taCatSlider, taCatSliderVal, 0, true);
          renderTaM5Table();
        }
        showSkToast('Đã đưa toàn bộ bản nháp Target Mục 1 & 5 về giá trị gốc (bấm Lưu để áp dụng).', 'info');
      });
    }

    // PNG Preview & Copy modal controls
    const pngModal = document.getElementById('skPngPreviewModal');
    const btnClosePng = document.getElementById('skPngBtnClose');
    const btnDonePng = document.getElementById('skPngBtnDone');
    const btnCopyPng = document.getElementById('skPngBtnCopy');
    const btnDlPng = document.getElementById('skPngBtnDownload');
    if (btnClosePng) btnClosePng.addEventListener('click', closePngPreviewModal);
    if (btnDonePng) btnDonePng.addEventListener('click', closePngPreviewModal);
    if (btnCopyPng) btnCopyPng.addEventListener('click', copyPreviewPngToClipboard);
    if (btnDlPng) btnDlPng.addEventListener('click', downloadPreviewPngManually);
    if (pngModal) {
      pngModal.addEventListener('click', (e) => {
        if (e.target === pngModal) closePngPreviewModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const chgModalEl = document.getElementById('skChangePassModal');
      const storeNameEl = document.getElementById('skStoreNameModal');
      const taModalEl = document.getElementById('skTargetAdjustModal');
      const nvModalEl = document.getElementById('skStaffEditModal');
      const nvAllocEl = document.getElementById('skStaffTargetModal');
      const nvRosterEl = document.getElementById('skStaffRosterModal');
      if (pngModal && pngModal.classList.contains('is-open')) closePngPreviewModal();
      else if (storeNameEl && storeNameEl.classList.contains('is-open')) closeStoreNameModal();
      else if (taModalEl && taModalEl.classList.contains('is-open')) closeTargetAdjustModal();
      else if (nvRosterEl && nvRosterEl.classList.contains('is-open') && window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.closeRosterModal === 'function') window.SucKhoeNhanVienModule.closeRosterModal();
      else if (nvAllocEl && nvAllocEl.classList.contains('is-open') && window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.closeTargetAllocModal === 'function') window.SucKhoeNhanVienModule.closeTargetAllocModal();
      else if (nvModalEl && nvModalEl.classList.contains('is-open') && window.SucKhoeNhanVienModule) window.SucKhoeNhanVienModule.closeEditModal();
      else if (chgModalEl && chgModalEl.classList.contains('is-open')) closeChangePasswordModal();
      else if (editModal && editModal.classList.contains('is-open')) closeEditModal();
      else if (srcModal && srcModal.classList.contains('is-open')) closeSourceModal();
    });
  }

  function restoreSessionIfAvailable() {
    const sess = readAuthSession();
    if (!sess || !sess.storeCode) {
      renderAuthViewState();
      return;
    }
    skState.sessionEpoch++;
    skState.storeCode = sess.storeCode;
    skState.sessionPassHash = sess.passHash;
    const cached = readStoreLocalCache(sess.storeCode);
    upsertSavedStore({
      code: sess.storeCode,
      passHash: sess.passHash,
      storeName: (cached && cached.customStoreName) || (cached && cached.current && cached.current.storeName) || '',
      touchTime: false
    });
    const cachedTargets = readTargetLocalCache(sess.storeCode);
    if (cachedTargets) {
      mergeTargetOverrideDocIntoState(cachedTargets);
      skState.pendingTargetSync = Boolean(cachedTargets.pendingTargetSync);
    }
    if (cached) {
      skState.customStoreName = typeof cached.customStoreName === 'string' ? cached.customStoreName.trim() : '';
      skState.storePasswordHash = cached.passwordHash || '';
      skState.lastUpdatedAt = Number(cached.updatedAt) || 0;
      skState.pendingSyncKeys = Array.isArray(cached.pendingSyncKeys) ? cached.pendingSyncKeys : [];
      if (cached.targetOverrides) mergeTargetOverrideDocIntoState(cached.targetOverrides);
      skState.current = cached.current ? applyTargetOverrideToMetrics({ ...cached.current, period: 'cumulative' }, 'cumulative') : null;
      skState.realtimeCurrent = cached.realtimeCurrent ? applyTargetOverrideToMetrics({ ...cached.realtimeCurrent, period: 'realtime' }, 'realtime') : null;
      skState.savedReports = Array.isArray(cached.reports) ? cached.reports : [];
      if (window.SucKhoeThiDuaModule) {
        if (cached.contest) window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(cached.contest, 'cumulative'), 'cumulative');
        if (cached.realtimeContest) window.SucKhoeThiDuaModule.setContest(applyTargetOverrideToContest(cached.realtimeContest, 'realtime'), 'realtime');
      }
      if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.setRoster === 'function') {
        window.SucKhoeNhanVienModule.setRoster(cached.staffRoster || null);
      }
      if (window.SucKhoeNhanVienModule && cached.staffHealth) {
        window.SucKhoeNhanVienModule.setData(cached.staffHealth);
      }
      if (window.SucKhoeNhanVienModule && cached.realtimeStaffHealth && typeof window.SucKhoeNhanVienModule.setRealtimeData === 'function') {
        window.SucKhoeNhanVienModule.setRealtimeData(cached.realtimeStaffHealth);
      }
      if (window.SucKhoeThiDuaNhanVienModule && cached.staffContest) {
        window.SucKhoeThiDuaNhanVienModule.setData(cached.staffContest);
      }
      if (window.SucKhoeTraGopModule && cached.staffInstallment) {
        window.SucKhoeTraGopModule.setData(cached.staffInstallment);
      }
      if (window.SucKhoeThuongModule && cached.rewardRuleConfig && typeof window.SucKhoeThuongModule.setRuleConfig === 'function') {
        window.SucKhoeThuongModule.setRuleConfig(cached.rewardRuleConfig);
      }
    }
    if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.setRewardPrefs === 'function' && skState.targetOverrides && skState.targetOverrides.rewardPrefs) {
      window.SucKhoeThuongModule.setRewardPrefs(skState.targetOverrides.rewardPrefs, { silent: true });
    }
    setStorePeriod(readInitialStorePeriod(), false);
    setSubTab(readInitialSubTab(), false);
    renderAuthViewState();
    renderDashboard();
    startStoreRealtimeSync(sess.storeCode);
    if (skState.pendingTargetSync) {
      syncTargetOverridesToCloud();
    }
    if (skState.pendingSyncKeys && skState.pendingSyncKeys.length) {
      syncActiveStoreToCloud([...skState.pendingSyncKeys]);
    }
  }

  function initSucKhoeModule() {
    if (skState.initialized) return;
    if (!document.getElementById('sectionSucKhoeSieuThi')) return;
    skState.initialized = true;

    bindEvents();
    setStorePeriod(readInitialStorePeriod(), false);
    setSubTab(readInitialSubTab(), false);
    restoreSessionIfAvailable();
  }

  function onOpen() {
    initSucKhoeModule();
    setStorePeriod(readInitialStorePeriod(), false);
    setSubTab(readInitialSubTab(), false);
    if (skState.storeCode) {
      ensureStoreCloudFresh(false);
      renderAuthViewState();
      renderDashboard();
    } else {
      renderAuthViewState();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSucKhoeModule);
  } else {
    initSucKhoeModule();
  }

  window.SucKhoeModule = {
    onOpen,
    setSubTab,
    getActiveSubTab: () => skState.activeSubTab,
    setStaffSection,
    getStaffSection: () => 'all',
    updateStaffSectionBar,
    setStorePeriod,
    getStorePeriod: () => skState.storePeriod,
    syncMobileNavUi,
    openMobileDrawer,
    closeMobileDrawer,
    navigateMobileSection,
    ensureTesseractLoaded,
    loginWithStoreCode,
    switchToSavedStore,
    logoutStore,
    getSavedStores: readSavedStores,
    removeSavedStore,
    getSessionContext,
    isSessionCurrent,
    isAnyScanning,
    openChangePasswordModal,
    submitChangePasswordModal,
    openStoreNameModal,
    submitStoreNameModal,
    openWipeDataModal,
    executeWipeStoreData,
    syncNow: syncActiveStoreToCloud,
    syncRewardPrefsNow,
    pullNow: (showFeedback = true) => pullStoreFromServer(skState.storeCode, showFeedback),
    normalizeStoreCode,
    hashStorePassword,
    verifyStorePassword,
    detectKpiCardBoxes,
    renderCrispOcrCardCanvas,
    parseSucKhoeCardsText,
    selfHealMetrics,
    computeHealthAnalysis,
    analyzeUploadedImageFile,
    exportDashboardPng,
    exportCombined1And5Png,
    openTargetAdjustModal,
    submitTargetAdjustModal,
    applyTargetOverrideToMetrics,
    applyRemoteStoreDoc,
    applyRemoteTargetDoc,
    openPngPreview: openPngPreviewModal,
    copyPreviewPngToClipboard,
    loadData: (obj, period) => {
      setActiveMetrics(obj, period || skState.storePeriod);
      renderDashboard();
      if (skState.storeCode) syncActiveStoreToCloud();
    },
    getState: () => ({
      storeCode: skState.storeCode,
      syncState: skState.syncState,
      storePeriod: skState.storePeriod,
      current: skState.current,
      realtimeCurrent: skState.realtimeCurrent,
      savedCount: skState.savedReports.length
    })
  };
})();
