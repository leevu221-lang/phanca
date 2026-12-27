/* ==========================================================================
   MODULE PHỤ TRỢ: BẢNG THI ĐUA NHÂN VIÊN — TAB SỨC KHOẺ NHÂN VIÊN
   (suckhoe-thidua-nv.js)
   - Tự phát hiện ảnh báo cáo "BC Thi đua · Lũy kế" có mở rộng danh sách nhân viên
     theo từng chương trình (phân biệt chuẩn theo độ thụt lề 3 cấp: Chương trình /
     Siêu thị / Nhân viên + thanh tiến độ màu + cột Hạng ST)
   - Lọc sạch watermark chéo (43751 / Linh Vũ), dựng dải ảnh từng cột theo slot
     đồng đều và chia lô OCR nên đọc chính xác cả ảnh dài 50–120+ dòng
   - Tự chuẩn hóa tên/mã NV theo Danh sách nhân viên siêu thị (Roster) & tự kiểm
     tra chéo % Dự kiến theo hệ số trung vị từng chương trình
   - Hỗ trợ ghép thông minh nhiều ảnh chụp (mở rộng thêm nhóm chương trình mới
     không làm mất chi tiết NV đã quét trước đó)
   - Hỗ trợ 2 chế độ xem: Theo chương trình (cây đóng/mở giống báo cáo gốc) &
     Tổng hợp theo nhân viên; Copy Zalo; Xuất ảnh PNG sắc nét (UTM Avo Bold)
   ========================================================================== */

(function () {
  'use strict';

  const tdnvState = {
    data: null,
    viewMode: 'program', // 'program' | 'staff'
    filter: 'expanded', // 'expanded' | 'all' | 'star' | 'pass' | 'near' | 'miss'
    search: '',
    expandedKeys: {}, // { normName: boolean }
    sourceImageUrl: '',
    rawOcrDump: '',
    scanning: false,
    initialized: false
  };

  let tdnvPasteCtrl = null;

  function esc(val) {
    return String(val == null ? '' : val)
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

  function normProgKey(name) {
    return stripVn(String(name || ''))
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function showToastMsg(msg, type = 'info') {
    if (typeof window.showToast === 'function') window.showToast(msg, type);
  }

  function parseNum(raw) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw)
      .replace(/[Oo]/g, '0')
      .replace(/[lI|]/g, '1')
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-')
      .replace(/%/g, '');
    if (!s || s === '-' || s === '.') return null;
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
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

  function fmtVal(n, unit = 'DT') {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    if (unit === 'SL') return Math.round(num).toLocaleString('en-US');
    if (Math.abs(num - Math.round(num)) < 0.001 && Math.abs(num) >= 1000) {
      return Math.round(num).toLocaleString('en-US');
    }
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n) * 10) / 10;
    if (Math.abs(num) < 0.05) return '0%';
    return Math.abs(num - Math.round(num)) < 0.05 ? `${Math.round(num)}%` : `${num.toFixed(1)}%`;
  }

  function classifyStatus(projPct) {
    if (projPct === null || projPct === undefined || !Number.isFinite(Number(projPct))) return 'miss';
    const p = Number(projPct);
    if (p >= 100) return 'pass';
    if (p >= 80) return 'near';
    return 'miss';
  }

  function splitCodeAndName(rawStr) {
    const cleaned = String(rawStr || '')
      .replace(/^[+\-–—•*·★☆■□\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const m = cleaned.match(/^(\d{3,8})\s*[-–—:]\s*(.+)$/);
    if (m) return { code: m[1].trim(), name: m[2].trim() };
    const m2 = cleaned.match(/^(\d{3,8})\s+([A-Za-zÀ-ỹĐđ].+)$/);
    if (m2) return { code: m2[1].trim(), name: m2[2].trim() };
    return { code: '', name: cleaned };
  }

  function cleanProgramNameAndUnit(rawName) {
    let s = String(rawName || '').trim();
    s = s.replace(/^[+\-–—*•★☆■□·.\s]+/, '').trim();
    let unit = 'DT';
    const unitMatch = s.match(/\b(DT|SL)\s*$/i);
    if (unitMatch) {
      unit = unitMatch[1].toUpperCase();
      s = s.slice(0, unitMatch.index).trim();
    } else if (/\bSL\b/.test(s)) {
      unit = 'SL';
      s = s.replace(/\bSL\b/g, '').trim();
    } else {
      s = s.replace(/\bDT\b\s*$/i, '').trim();
    }
    s = s.replace(/\s{2,}/g, ' ').trim();
    return { name: s, unit };
  }

  function getStaffRoster() {
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    if (nvMod && typeof nvMod.getRoster === 'function') {
      const r = nvMod.getRoster();
      if (r && Array.isArray(r.members) && r.members.length) return r;
    }
    return { onlyListed: false, members: [] };
  }

  function matchRosterStaff(item) {
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    const roster = getStaffRoster();
    if (!roster.members.length || !nvMod || typeof nvMod.findRosterMatch !== 'function') return null;
    return nvMod.findRosterMatch(item, roster);
  }

  function normalizeStaffRow(raw, unit = 'DT') {
    if (!raw || typeof raw !== 'object') return null;
    let code = String(raw.code || '').trim();
    let name = String(raw.name || '').trim();
    if (!code && name) {
      const sp = splitCodeAndName(name);
      code = sp.code;
      name = sp.name;
    }
    if (!name && !code) return null;
    if (!name) name = `NV ${code}`;

    const matched = matchRosterStaff({ code, name });
    if (matched) {
      if (matched.code) code = matched.code;
      if (matched.name) name = matched.name;
    }

    const actual = (raw.actual === null || raw.actual === undefined || raw.actual === '') ? null : Number(raw.actual);
    const target = (raw.target === null || raw.target === undefined || raw.target === '') ? null : Number(raw.target);
    let cumPct = (raw.cumPct === null || raw.cumPct === undefined || raw.cumPct === '') ? null : Number(raw.cumPct);
    let projPct = (raw.projPct === null || raw.projPct === undefined || raw.projPct === '') ? null : Number(raw.projPct);

    if (Number.isFinite(actual) && Number.isFinite(target) && target > 0) {
      cumPct = Math.round(((actual / target) * 100) * 10) / 10;
    } else if (!Number.isFinite(cumPct)) {
      cumPct = null;
    }
    if (!Number.isFinite(projPct)) projPct = cumPct;

    let rank = String(raw.rank || '').trim();
    const rM = rank.match(/(\d{1,3})/);
    if (rM) {
      rank = `${rM[1]} (ST)`;
    } else {
      rank = '—';
    }

    return {
      code,
      name,
      role: matched ? (matched.role || '') : String(raw.role || ''),
      actual: Number.isFinite(actual) ? (unit === 'SL' ? Math.round(actual) : Math.round(actual * 100) / 100) : null,
      target: Number.isFinite(target) ? (unit === 'SL' ? Math.round(target) : Math.round(target * 100) / 100) : null,
      cumPct,
      projPct: Number.isFinite(projPct) ? Math.round(projPct * 10) / 10 : null,
      status: classifyStatus(projPct),
      rank
    };
  }

  function normalizeProgram(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim();
    if (!name) return null;
    const unit = String(raw.unit || 'DT').toUpperCase() === 'SL' ? 'SL' : 'DT';
    const actual = (raw.actual === null || raw.actual === undefined || raw.actual === '') ? null : Number(raw.actual);
    const target = (raw.target === null || raw.target === undefined || raw.target === '') ? null : Number(raw.target);
    let cumPct = (raw.cumPct === null || raw.cumPct === undefined || raw.cumPct === '') ? null : Number(raw.cumPct);
    let projPct = (raw.projPct === null || raw.projPct === undefined || raw.projPct === '') ? null : Number(raw.projPct);

    if (Number.isFinite(actual) && Number.isFinite(target) && target > 0) {
      cumPct = Math.round(((actual / target) * 100) * 10) / 10;
    } else if (!Number.isFinite(cumPct)) {
      cumPct = null;
    }
    if (!Number.isFinite(projPct)) projPct = cumPct;

    const staff = Array.isArray(raw.staff)
      ? raw.staff.map((st) => normalizeStaffRow(st, unit)).filter(Boolean)
      : [];

    // Gán lại hạng (ST) nếu bị khuyết dựa theo thứ tự % dự kiến / thực hiện
    if (staff.length) {
      staff.forEach((st, idx) => {
        if (!st.rank || st.rank === '—') st.rank = `${idx + 1} (ST)`;
      });
    }

    const rawStoreRank = String(raw.storeRank || raw.rank || '').trim();
    const storeRank = /^\d{1,4}(?:\/\d{1,4})?$/.test(rawStoreRank) ? rawStoreRank : '—';

    return {
      key: normProgKey(name),
      name,
      unit,
      star: Boolean(raw.star),
      actual: Number.isFinite(actual) ? (unit === 'SL' ? Math.round(actual) : Math.round(actual * 100) / 100) : null,
      target: Number.isFinite(target) ? (unit === 'SL' ? Math.round(target) : Math.round(target * 100) / 100) : null,
      cumPct,
      projPct: Number.isFinite(projPct) ? Math.round(projPct * 10) / 10 : null,
      status: classifyStatus(projPct),
      storeRank,
      staff
    };
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const programs = Array.isArray(raw.programs)
      ? raw.programs.map(normalizeProgram).filter(Boolean)
      : [];
    if (!programs.length) return null;
    return {
      title: String(raw.title || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ').trim().toLocaleUpperCase('vi-VN'),
      storePath: String(raw.storePath || '').trim(),
      capturedAt: String(raw.capturedAt || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      programs
    };
  }

  // Ghép thông minh ảnh chụp mới vào dữ liệu hiện có (giữ lại chi tiết NV của các chương trình đã chụp trước)
  function mergeContestData(existing, incoming) {
    const next = normalizeData(incoming);
    if (!next) return existing;
    if (!existing || !Array.isArray(existing.programs) || !existing.programs.length) {
      return next;
    }
    const prevByKey = new Map();
    existing.programs.forEach((p) => prevByKey.set(p.key || normProgKey(p.name), p));

    const mergedPrograms = [];
    const seen = new Set();

    next.programs.forEach((np) => {
      const k = np.key || normProgKey(np.name);
      seen.add(k);
      const prev = prevByKey.get(k);
      if (prev && (!np.staff || !np.staff.length) && prev.staff && prev.staff.length) {
        mergedPrograms.push({
          ...np,
          storeRank: np.storeRank !== '—' ? np.storeRank : prev.storeRank,
          staff: prev.staff
        });
      } else {
        mergedPrograms.push(np);
      }
    });

    // Giữ lại các chương trình cũ có chi tiết NV nếu ảnh mới chỉ chụp 1 phần bảng
    existing.programs.forEach((op) => {
      const k = op.key || normProgKey(op.name);
      if (!seen.has(k) && op.staff && op.staff.length) {
        mergedPrograms.push(op);
      }
    });

    return normalizeData({
      title: next.title || existing.title,
      storePath: next.storePath || existing.storePath,
      capturedAt: next.capturedAt || existing.capturedAt,
      updatedAt: Date.now(),
      sourceMode: next.sourceMode,
      programs: mergedPrograms
    });
  }

  // ---------------- PHÁT HIỆN HÌNH HỌC BẢNG THI ĐUA NHÂN VIÊN (3 CẤP THỤT LỀ) ----------------
  function detectStaffContestGeometry(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, w, h).data;

    function pxAt(x, y) {
      const idx = (y * w + x) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      return { r, g, b, lum: 0.299 * r + 0.587 * g + 0.114 * b, sat: Math.max(r, g, b) - Math.min(r, g, b) };
    }

    // 1. Tìm thanh tiêu đề bảng xám nhạt (CHƯƠNG TRÌNH | THỰC HIỆN | TARGET | % DỰ KIẾN | HẠNG VÙNG)
    // Quét theo tỷ lệ chiều rộng w để hoạt động chuẩn cả khi ảnh rất dài (50–120+ dòng)!
    const yStartScan = Math.max(20, Math.round(w * 0.045));
    const yEndScan = Math.min(h - 10, Math.round(w * 0.26));
    let inGray = false;
    let grayStart = 0;
    let headerBand = null;

    for (let y = yStartScan; y <= yEndScan; y++) {
      let grayCnt = 0;
      let tot = 0;
      for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x += 6) {
        tot++;
        const p = pxAt(x, y);
        if (p.lum >= 224 && p.lum <= 245 && p.sat <= 12) grayCnt++;
      }
      const isGrayRow = (grayCnt / Math.max(1, tot)) > 0.55;
      if (isGrayRow && !inGray) {
        inGray = true;
        grayStart = y;
      } else if (!isGrayRow && inGray) {
        if (y - grayStart >= Math.max(14, Math.round(w * 0.02))) {
          headerBand = [grayStart, y];
          break;
        }
        inGray = false;
      }
    }
    if (!headerBand && inGray && (yEndScan - grayStart >= 14)) {
      headerBand = [grayStart, yEndScan];
    }
    const tableStartY = headerBand ? (headerBand[1] + 2) : Math.round(w * 0.11);

    // 2. Quét các dải chữ đậm (lọc sạch watermark lum > 155) ở cột tên bên trái x = 1.5%..35%
    const xL0 = Math.round(w * 0.015);
    const xL1 = Math.round(w * 0.35);
    const darkCounts = new Uint16Array(h);
    for (let y = tableStartY; y < h - 3; y++) {
      let cnt = 0;
      for (let x = xL0; x < xL1; x += 2) {
        if (pxAt(x, y).lum < 155) cnt++;
      }
      darkCounts[y] = cnt;
    }

    const rawBands = [];
    let inB = false;
    let s = 0;
    for (let y = tableStartY; y < h - 3; y++) {
      if (darkCounts[y] >= 2 && !inB) {
        inB = true;
        s = y;
      } else if (darkCounts[y] < 2 && inB) {
        rawBands.push([s, y]);
        inB = false;
      }
    }
    if (inB) rawBands.push([s, h - 3]);

    const mergeGap = Math.max(6, Math.round(w * 0.01));
    const merged = [];
    rawBands.forEach((b) => {
      if (merged.length && b[0] - merged[merged.length - 1][1] <= mergeGap) {
        merged[merged.length - 1][1] = b[1];
      } else {
        merged.push([b[0], b[1]]);
      }
    });

    const minRowTextH = Math.max(5, Math.round(w * 0.006));
    const maxRowTextH = Math.max(36, Math.round(w * 0.045));
    const candidateRows = merged
      .filter((b) => (b[1] - b[0]) >= minRowTextH && (b[1] - b[0]) <= maxRowTextH)
      .map((b) => ({ y0: b[0], y1: b[1], cy: Math.round((b[0] + b[1]) / 2) }));

    // 3. Với từng dòng: đo độ thụt lề trái leftX (%), phát hiện sao vàng ★, và màu thanh tiến độ (58%..78%)
    let coloredBarRows = 0;
    let staffIndentRows = 0;
    let programIndentRows = 0;

    const rows = candidateRows.map((rc) => {
      let leftX = w;
      let goldPx = 0;
      let greenPx = 0;
      let amberPx = 0;
      let redPx = 0;
      const yA = Math.max(tableStartY, rc.y0 - 4);
      const yB = Math.min(h - 1, rc.y1 + 6);

      for (let y = yA; y <= yB; y++) {
        for (let x = xL0; x < xL1; x++) {
          const p = pxAt(x, y);
          if (p.lum < 155 && x < leftX) leftX = x;
          if (x < w * 0.095 && p.r > 185 && p.g > 130 && p.b < 95) goldPx++;
        }
      }
      for (let y = Math.max(0, rc.cy - 10); y <= Math.min(h - 1, rc.cy + 14); y += 2) {
        for (let x = Math.round(w * 0.58); x < Math.round(w * 0.78); x += 3) {
          const p = pxAt(x, y);
          if (p.sat < 62) continue;
          if (p.g > p.r + 22 && p.g > p.b + 12) greenPx++;
          else if (p.r > 180 && p.g > 105 && p.g < 215 && p.b < 85) amberPx++;
          else if (p.r > 170 && p.g < 105 && p.b < 115) redPx++;
        }
      }

      const barColor = (greenPx >= amberPx && greenPx >= redPx && greenPx >= 5)
        ? 'green'
        : ((amberPx >= redPx && amberPx >= 5) ? 'amber' : (redPx >= 5 ? 'red' : 'none'));
      if (barColor !== 'none') coloredBarRows++;

      const leftPct = (leftX / Math.max(1, w)) * 100;
      const hasStar = goldPx >= Math.max(8, Math.round(w * 0.01));

      // Phân cấp sơ bộ theo độ thụt lề (2.7% = Chương trình, 4.5% = Siêu thị, 8.2% = Nhân viên)
      let indentLevel = 'program';
      if (leftPct >= 6.4 && !hasStar) {
        indentLevel = 'staff';
        staffIndentRows++;
      } else if (leftPct >= 3.7 && leftPct < 6.4 && !hasStar) {
        indentLevel = 'store';
      } else {
        programIndentRows++;
      }

      return {
        ...rc,
        leftPct,
        star: hasStar,
        barColor,
        indentLevel
      };
    });

    // Loại bỏ dòng tiêu đề cột nếu lọt vào đầu danh sách (không có thanh màu & leftPct > 10%)
    const cleanRows = rows.filter((r, idx) => !(idx === 0 && r.barColor === 'none' && r.leftPct > 9.5));

    const colMap = {
      name: { x0: Math.round(w * 0.02), x1: Math.round(w * 0.365) },
      actual: { x0: Math.round(w * 0.37), x1: Math.round(w * 0.48) },
      target: { x0: Math.round(w * 0.485), x1: Math.round(w * 0.58) },
      projected: { x0: Math.round(w * 0.795), x1: Math.round(w * 0.895) },
      rank: { x0: Math.round(w * 0.895), x1: Math.round(w * 0.992) }
    };

    return {
      width: w,
      height: h,
      headerBottomY: tableStartY,
      rows: cleanRows,
      coloredBarRows,
      staffIndentRows,
      programIndentRows,
      colMap
    };
  }

  function isStaffContestImage(canvas) {
    if (!canvas) return false;
    const geom = detectStaffContestGeometry(canvas);
    // Bảng Thi Đua Nhân Viên luôn có thanh tiến độ màu (đỏ/vàng/xanh) VÀ có ít nhất 2 dòng nhân viên thụt lề sâu (>= 6.4%)
    return geom.rows.length >= 4 && geom.coloredBarRows >= 3 && geom.staffIndentRows >= 2;
  }

  // ---------------- DỰNG DẢI ẢNH SLOT SẠCH WATERMARK & CHIA LÔ OCR ----------------
  function buildSlotStripForBatch(srcCanvas, rowBatch, colRect, opts = {}) {
    const slotH = opts.slotH || 44;
    const scale = opts.scale || 2.1;
    const padX = 18;
    const padY = 14;
    const sw = Math.max(10, Math.round(colRect.x1 - colRect.x0));
    const outW = Math.round(sw * scale) + padX * 2;
    const outH = rowBatch.length * slotH + padY * 2;

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    rowBatch.forEach((rm, idx) => {
      const srcY0 = Math.max(0, rm.y0 - 4);
      const srcY1 = Math.min(srcCanvas.height, rm.y1 + 5);
      const sh = Math.max(8, srcY1 - srcY0);
      const drawH = Math.min(slotH - 8, Math.round(sh * scale));
      const drawW = Math.round(sw * (drawH / sh));
      const dy = padY + idx * slotH + Math.floor((slotH - drawH) / 2);
      ctx.drawImage(srcCanvas, colRect.x0, srcY0, sw, sh, padX, dy, Math.min(outW - padX * 2, drawW), drawH);
    });

    // Lọc sạch 100% watermark xám nhạt (43751 / Linh Vũ), giữ sắc nét mực đen & mực % màu đỏ/cam/xanh
    const img = ctx.getImageData(0, 0, outW, outH);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isColoredInk = sat >= 42 && lum <= 212;
      const isDarkInk = lum <= 168;
      if (isColoredInk) {
        d[i] = d[i + 1] = d[i + 2] = 18;
      } else if (isDarkInk) {
        const v = Math.max(0, Math.min(255, Math.round((lum - 42) * 1.95)));
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        d[i] = d[i + 1] = d[i + 2] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: c, slotH, padY };
  }

  function mapOcrLinesToSlots(lines, count, slotH, padY) {
    const out = new Array(count).fill('');
    if (!Array.isArray(lines) || !count) return out;
    lines.forEach((ln) => {
      if (!ln || !ln.text || !ln.bbox) return;
      const txt = String(ln.text).trim();
      if (!txt) return;
      const cy = (ln.bbox.y0 + ln.bbox.y1) / 2;
      const idx = Math.floor((cy - padY) / slotH);
      if (idx >= 0 && idx < count) {
        out[idx] = out[idx] ? `${out[idx]} ${txt}` : txt;
      }
    });
    return out;
  }

  function parseContestHeader(headerText) {
    const raw = String(headerText || '').trim();
    const flat = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(' ');
    const norm = stripVn(flat);

    let title = 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ';
    const monthM = norm.match(/thang\s*(\d{1,2}\/\d{4})/i);
    if (monthM) title = `BC THI ĐUA NHÂN VIÊN · THÁNG ${monthM[1]} · LŨY KẾ`;

    let capturedAt = '';
    const capM = flat.match(/(\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4})/);
    if (capM) capturedAt = capM[1];

    let storePath = '';
    const storeM = flat.match(/[›>»]\s*([^·•|\n]+)/);
    if (storeM) storePath = storeM[1].trim();
    else {
      const codeM = flat.match(/([A-ZĐ]{2,5}_[A-Z0-9_]+(?:\s*-\s*[^·•\n]+)?)/);
      if (codeM) storePath = codeM[1].trim();
    }

    return { title, storePath, capturedAt };
  }

  function reconcileTreeProjections(programs) {
    // Tính hệ số trung vị riêng cho DT và SL để sửa các lỗi OCR thiếu dấu chấm thập phân (VD 475% -> 47.5%)
    const ratiosByUnit = { DT: [], SL: [] };
    const collectRatio = (unit, cumPct, projPct) => {
      if (cumPct && cumPct > 3 && projPct && projPct > 3) {
        const r = projPct / cumPct;
        if (r >= 0.95 && r <= 3.5) ratiosByUnit[unit].push(r);
      }
    };
    programs.forEach((p) => {
      collectRatio(p.unit, p.cumPct, p.projPct);
      (p.staff || []).forEach((st) => collectRatio(p.unit, st.cumPct, st.projPct));
    });
    const medianOf = (arr, fallback) => {
      if (!arr.length) return fallback;
      const sorted = [...arr].sort((a, b) => a - b);
      return sorted[Math.floor(sorted.length / 2)];
    };
    const medDT = medianOf(ratiosByUnit.DT, 1);
    const medSL = medianOf(ratiosByUnit.SL, medDT);

    const fixProj = (unit, cumPct, projPct) => {
      if (!cumPct || cumPct <= 0) return projPct;
      const med = unit === 'SL' ? medSL : medDT;
      if (!med || med === 1) return projPct;
      const expected = Math.round(cumPct * med * 10) / 10;
      if (projPct === null || projPct === undefined) return expected;
      if (Math.abs(projPct / 10 - expected) <= 3.5 && Math.abs(projPct - expected) > 15) {
        return Math.round((projPct / 10) * 10) / 10;
      }
      if (Math.abs(projPct - expected) > Math.max(25, expected * 0.35)) {
        return expected;
      }
      return projPct;
    };

    return programs.map((p) => {
      const fixedP = fixProj(p.unit, p.cumPct, p.projPct);
      const fixedStaff = (p.staff || []).map((st) => {
        const fp = fixProj(p.unit, st.cumPct, st.projPct);
        return normalizeStaffRow({ ...st, projPct: fp }, p.unit);
      }).filter(Boolean);
      return normalizeProgram({ ...p, projPct: fixedP, staff: fixedStaff });
    }).filter(Boolean);
  }

  function buildTreeFromOcrRows({ headerText, rowMeta, nameArr, actualArr, targetArr, projArr, rankArr }) {
    const head = parseContestHeader(headerText);
    const programs = [];
    let currentProg = null;

    for (let i = 0; i < rowMeta.length; i++) {
      const rm = rowMeta[i];
      const rawName = String(nameArr[i] || '').trim();
      const rawRank = String(rankArr[i] || '').trim();
      const actual = parseNum(actualArr[i]);
      const target = parseNum(targetArr[i]);
      const projPct = parseNum(projArr[i]);
      if (!rawName && actual === null && target === null) continue;

      const hasStRank = /\(\s*ST\s*\)/i.test(rawRank);
      const sp = splitCodeAndName(rawName);
      const looksLikeStaff = Boolean(
        rm.indentLevel === 'staff' ||
        hasStRank ||
        (sp.code && sp.code.length >= 4 && !/^[A-Z]{2,4}_/.test(rawName))
      );
      const looksLikeStore = Boolean(
        !looksLikeStaff &&
        (rm.indentLevel === 'store' ||
          /^[+\-–—\s]*(?:ĐML|DML|ĐMX|DMX|TGDD|BHX)_/i.test(rawName) ||
          (currentProg && actual !== null && currentProg.actual !== null && Math.abs(actual - currentProg.actual) < 0.02 && target !== null && currentProg.target !== null && Math.abs(target - currentProg.target) < 0.02 && !rm.star))
      );

      if (looksLikeStore && currentProg) {
        const rNum = rawRank.match(/(\d{1,4})/);
        if (rNum && currentProg.storeRank === '—') currentProg.storeRank = rNum[1];
        if (!head.storePath) {
          const cleanStore = rawName.replace(/^[+\-–—•\s]+/, '').trim();
          if (cleanStore.length >= 5) head.storePath = cleanStore;
        }
        continue;
      }

      if (looksLikeStaff && currentProg) {
        const staffRow = normalizeStaffRow({
          code: sp.code,
          name: sp.name || rawName,
          actual,
          target,
          projPct,
          rank: rawRank
        }, currentProg.unit);
        if (staffRow) currentProg.staff.push(staffRow);
        continue;
      }

      // Level 1: Dòng chương trình thi đua
      const { name, unit } = cleanProgramNameAndUnit(rawName);
      if (!name || name.length < 2) continue;
      const prog = normalizeProgram({
        name,
        unit,
        star: Boolean(rm.star),
        actual,
        target,
        projPct,
        storeRank: rawRank,
        staff: []
      });
      if (prog) {
        programs.push(prog);
        currentProg = prog;
      }
    }

    const reconciled = reconcileTreeProjections(programs);
    return normalizeData({
      title: head.title,
      storePath: head.storePath,
      capturedAt: head.capturedAt,
      updatedAt: Date.now(),
      sourceMode: 'ocr',
      programs: reconciled
    });
  }

  async function analyzeStaffContestCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = opts.ensureTesseract || (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) throw new Error('Thiếu bộ nạp OCR Tesseract.');

    tdnvState.sourceImageUrl = dataUrl || '';
    const geom = detectStaffContestGeometry(srcCanvas);
    if (!geom.rows.length) {
      throw new Error('Không phát hiện được dòng dữ liệu trong ảnh bảng Thi đua nhân viên.');
    }

    onProgress(`Phát hiện ${geom.rows.length} dòng (${geom.staffIndentRows} dòng NV) • Đang nạp OCR...`, 12);
    const Tesseract = await ensureTesseract();

    let workerVie = null;
    let workerNum = null;
    try {
      workerVie = await Tesseract.createWorker('vie+eng', 1, {
        logger: (m) => {
          if (m && m.status === 'loading language traineddata' && typeof m.progress === 'number') {
            onProgress('Đang tải gói Tiếng Việt OCR...', 14 + Math.round(m.progress * 10));
          }
        }
      });
      workerNum = await Tesseract.createWorker('eng');
      if (typeof workerNum.setParameters === 'function') {
        await workerNum.setParameters({
          tessedit_char_whitelist: '0123456789.,-%()ST /—'
        });
      }

      // 1. OCR phần tiêu đề phía trên bảng
      onProgress('Đang đọc tiêu đề báo cáo thi đua...', 26);
      const headH = Math.max(36, Math.min(geom.headerBottomY, Math.round(srcCanvas.width * 0.16)));
      const headCanvas = document.createElement('canvas');
      headCanvas.width = Math.round(srcCanvas.width * 1.5);
      headCanvas.height = Math.round(headH * 1.5);
      const hctx = headCanvas.getContext('2d');
      hctx.fillStyle = '#ffffff';
      hctx.fillRect(0, 0, headCanvas.width, headCanvas.height);
      hctx.drawImage(srcCanvas, 0, 0, srcCanvas.width, headH, 0, 0, headCanvas.width, headCanvas.height);
      const headRes = await workerVie.recognize(headCanvas);
      const headerText = (headRes && headRes.data && headRes.data.text) ? headRes.data.text : '';

      // 2. Chia lô 18 dòng / lần để Tesseract đọc sắc nét không bao giờ rớt dòng trên ảnh dài
      const BATCH_SIZE = 18;
      const totalRows = geom.rows.length;
      const nameArr = new Array(totalRows).fill('');
      const actualArr = new Array(totalRows).fill('');
      const targetArr = new Array(totalRows).fill('');
      const projArr = new Array(totalRows).fill('');
      const rankArr = new Array(totalRows).fill('');

      const totalBatches = Math.ceil(totalRows / BATCH_SIZE);
      for (let b = 0; b < totalBatches; b++) {
        const startIdx = b * BATCH_SIZE;
        const batch = geom.rows.slice(startIdx, startIdx + BATCH_SIZE);
        const pctBase = 30 + Math.round((b / totalBatches) * 62);
        onProgress(`Đang quét lô ${b + 1}/${totalBatches} (${startIdx + 1}–${startIdx + batch.length}/${totalRows} dòng)...`, pctBase);

        const sName = buildSlotStripForBatch(srcCanvas, batch, geom.colMap.name, { slotH: 44, scale: 2.2 });
        const sAct = buildSlotStripForBatch(srcCanvas, batch, geom.colMap.actual, { slotH: 44, scale: 2.2 });
        const sTgt = buildSlotStripForBatch(srcCanvas, batch, geom.colMap.target, { slotH: 44, scale: 2.2 });
        const sProj = buildSlotStripForBatch(srcCanvas, batch, geom.colMap.projected, { slotH: 44, scale: 2.2 });
        const sRank = buildSlotStripForBatch(srcCanvas, batch, geom.colMap.rank, { slotH: 44, scale: 2.1 });

        const [rName, rAct, rTgt, rProj, rRank] = await Promise.all([
          workerVie.recognize(sName.canvas),
          workerNum.recognize(sAct.canvas),
          workerNum.recognize(sTgt.canvas),
          workerNum.recognize(sProj.canvas),
          workerNum.recognize(sRank.canvas)
        ]);

        const mName = mapOcrLinesToSlots(rName && rName.data && rName.data.lines, batch.length, sName.slotH, sName.padY);
        const mAct = mapOcrLinesToSlots(rAct && rAct.data && rAct.data.lines, batch.length, sAct.slotH, sAct.padY);
        const mTgt = mapOcrLinesToSlots(rTgt && rTgt.data && rTgt.data.lines, batch.length, sTgt.slotH, sTgt.padY);
        const mProj = mapOcrLinesToSlots(rProj && rProj.data && rProj.data.lines, batch.length, sProj.slotH, sProj.padY);
        const mRank = mapOcrLinesToSlots(rRank && rRank.data && rRank.data.lines, batch.length, sRank.slotH, sRank.padY);

        for (let j = 0; j < batch.length; j++) {
          nameArr[startIdx + j] = mName[j];
          actualArr[startIdx + j] = mAct[j];
          targetArr[startIdx + j] = mTgt[j];
          projArr[startIdx + j] = mProj[j];
          rankArr[startIdx + j] = mRank[j];
        }
      }

      onProgress('Đang dựng cây Thi đua theo từng nhân viên...', 95);
      tdnvState.rawOcrDump = geom.rows.map((rm, idx) =>
        `[${idx + 1}|${rm.indentLevel}|x=${rm.leftPct.toFixed(1)}%] ${nameArr[idx]} | TH=${actualArr[idx]} | TG=${targetArr[idx]} | DK=${projArr[idx]} | R=${rankArr[idx]}`
      ).join('\n');

      const parsed = buildTreeFromOcrRows({
        headerText,
        rowMeta: geom.rows,
        nameArr,
        actualArr,
        targetArr,
        projArr,
        rankArr
      });

      if (!parsed || !parsed.programs.length) {
        throw new Error('Không đọc được chương trình nào từ ảnh bảng Thi đua nhân viên.');
      }

      const prevExpandedCount = tdnvState.data
        ? tdnvState.data.programs.filter((p) => p.staff && p.staff.length).length
        : 0;
      const merged = mergeContestData(tdnvState.data, parsed);
      tdnvState.data = merged;
      // Tự động mở rộng tất cả các chương trình vừa quét có chi tiết NV
      parsed.programs.forEach((p) => {
        if (p.staff && p.staff.length) tdnvState.expandedKeys[p.key] = true;
      });
      tdnvState.filter = merged.programs.some((p) => p.staff && p.staff.length) ? 'expanded' : 'all';
      render();
      return { data: merged, newlyParsed: parsed, mergedWithPrevious: prevExpandedCount > 0 };
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }
  }

  function setTdNvProgress(visible, text, pct) {
    const box = document.getElementById('skTdNvProgressBox');
    const lbl = document.getElementById('skTdNvProgressLabel');
    const pctEl = document.getElementById('skTdNvProgressPct');
    const fill = document.getElementById('skTdNvProgressFill');
    if (!box) return;
    const wasVisible = box.classList.contains('is-visible');
    box.classList.toggle('is-visible', Boolean(visible));
    if (visible && !wasVisible) {
      try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { }
    }
    if (lbl && text !== undefined) lbl.textContent = text;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (fill) fill.style.width = `${clamped}%`;
  }

  async function analyzeStaffContestFile(file) {
    if (!file || tdnvState.scanning) return null;
    tdnvState.scanning = true;
    setTdNvProgress(true, 'Đang nạp ảnh bảng Thi đua nhân viên...', 8);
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

      const srcCanvas = document.createElement('canvas');
      const maxW = 1400;
      const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
      srcCanvas.width = Math.round(img.naturalWidth * scale);
      srcCanvas.height = Math.round(img.naturalHeight * scale);
      srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

      const res = await analyzeStaffContestCanvas(srcCanvas, dataUrl, {
        onProgress: (msg, pct) => setTdNvProgress(true, msg, pct)
      });
      setTdNvProgress(false, '', 100);
      if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
        await window.SucKhoeModule.syncNow();
      }
      const expNow = res.data.programs.filter((p) => p.staff && p.staff.length).length;
      const expNew = res.newlyParsed.programs.filter((p) => p.staff && p.staff.length).length;
      showToastMsg(
        res.mergedWithPrevious
          ? `Đã ghép thêm chi tiết NV cho ${expNew} CT (tổng ${expNow}/${res.data.programs.length} CT có chi tiết NV) & đồng bộ!`
          : `Phân tích xong Thi đua NV (${expNow}/${res.data.programs.length} CT có chi tiết NV) & đã đồng bộ!`,
        'success'
      );
      return res.data;
    } catch (err) {
      setTdNvProgress(false, '', 0);
      showToastMsg('Lỗi phân tích ảnh Thi đua NV: ' + (err && err.message ? err.message : err), 'error');
      return null;
    } finally {
      tdnvState.scanning = false;
    }
  }

  // ---------------- THỐNG KÊ & HIỂN THỊ BẢNG THI ĐUA NHÂN VIÊN ----------------
  function computeStats(data) {
    const programs = (data && Array.isArray(data.programs)) ? data.programs : [];
    const expandedProgs = programs.filter((p) => p.staff && p.staff.length > 0);
    const starProgs = programs.filter((p) => p.star);
    const passProgs = programs.filter((p) => p.status === 'pass');
    const nearProgs = programs.filter((p) => p.status === 'near');
    const missProgs = programs.filter((p) => p.status === 'miss');

    // Tổng hợp theo từng nhân viên từ tất cả chương trình đã mở rộng
    const byStaff = new Map();
    expandedProgs.forEach((p) => {
      (p.staff || []).forEach((st) => {
        const key = st.code ? `c:${st.code}` : `n:${stripVn(st.name)}`;
        if (!byStaff.has(key)) {
          byStaff.set(key, {
            key,
            code: st.code,
            name: st.name,
            role: st.role,
            entries: [],
            passCount: 0,
            nearCount: 0,
            missCount: 0,
            avgProj: 0
          });
        }
        const rec = byStaff.get(key);
        if (!rec.code && st.code) rec.code = st.code;
        if (!rec.role && st.role) rec.role = st.role;
        rec.entries.push({
          progKey: p.key,
          progName: p.name,
          unit: p.unit,
          star: p.star,
          actual: st.actual,
          target: st.target,
          cumPct: st.cumPct,
          projPct: st.projPct,
          status: st.status,
          rank: st.rank
        });
        if (st.status === 'pass') rec.passCount++;
        else if (st.status === 'near') rec.nearCount++;
        else rec.missCount++;
      });
    });

    const staffMatrix = Array.from(byStaff.values()).map((rec) => {
      const validP = rec.entries.filter((e) => Number.isFinite(e.projPct));
      rec.avgProj = validP.length
        ? Math.round((validP.reduce((a, e) => a + e.projPct, 0) / validP.length) * 10) / 10
        : 0;
      rec.passRate = rec.entries.length
        ? Math.round(((rec.passCount / rec.entries.length) * 100) * 10) / 10
        : 0;
      return rec;
    }).sort((a, b) => (b.passCount - a.passCount) || (b.avgProj - a.avgProj));

    return {
      programs,
      total: programs.length,
      expandedCount: expandedProgs.length,
      starCount: starProgs.length,
      passCount: passProgs.length,
      nearCount: nearProgs.length,
      missCount: missProgs.length,
      staffMatrix
    };
  }

  function getFilteredPrograms(stats) {
    const q = stripVn(tdnvState.search || '').trim();
    return stats.programs.filter((p) => {
      if (tdnvState.filter === 'expanded' && !(p.staff && p.staff.length)) return false;
      if (tdnvState.filter === 'star' && !p.star) return false;
      if (tdnvState.filter === 'pass' && p.status !== 'pass') return false;
      if (tdnvState.filter === 'near' && p.status !== 'near') return false;
      if (tdnvState.filter === 'miss' && p.status !== 'miss') return false;
      if (q) {
        const progMatch = stripVn(p.name).includes(q);
        const staffMatch = (p.staff || []).some((st) => stripVn(`${st.code} ${st.name} ${st.role}`).includes(q));
        return progMatch || staffMatch;
      }
      return true;
    });
  }

  function renderProgressCell(cumPct, projPct, status) {
    const tone = status === 'pass' ? 'is-pass' : (status === 'near' ? 'is-near' : 'is-miss');
    const barW = Math.min(100, Math.max(4, Number.isFinite(cumPct) ? cumPct : (Number.isFinite(projPct) ? projPct : 0)));
    const overArrow = (Number.isFinite(cumPct) && cumPct >= 95) ? '›' : '';
    return `
      <div class="sk-td-prog-wrap sk-tdnv-prog-wrap">
        <div class="sk-td-bar-box">
          <div class="sk-td-bar-top">
            <span class="sk-tdnv-cum-lbl">${cumPct !== null ? fmtPct(cumPct) : '—'}</span>
            ${overArrow ? `<span class="sk-tdnv-over-arrow ${tone}">${overArrow}</span>` : ''}
          </div>
          <div class="sk-td-bar-track">
            <div class="sk-td-bar-fill ${tone}" style="width:${barW}%;"></div>
          </div>
        </div>
        <span class="sk-td-proj-val ${tone}">${fmtPct(projPct)}</span>
      </div>`;
  }

  function render() {
    const uploadCard = document.getElementById('skTdNvUploadCard');
    const host = document.getElementById('skTdNvDashboardHost');
    if (!host) return;

    if (!tdnvState.data || !tdnvState.data.programs.length) {
      if (uploadCard) uploadCard.classList.remove('is-compact');
      host.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }

    if (uploadCard) uploadCard.classList.add('is-compact');
    host.classList.add('is-visible');

    const d = tdnvState.data;
    const stats = computeStats(d);
    const storeCode = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? ((window.SucKhoeModule.getState() || {}).storeCode || '')
      : '';

    const visibleProgs = getFilteredPrograms(stats);
    const q = stripVn(tdnvState.search || '').trim();
    const anyExpanded = visibleProgs.some((p) => p.staff && p.staff.length && tdnvState.expandedKeys[p.key]);

    let bodyHtml = '';

    if (tdnvState.viewMode === 'staff') {
      const filteredStaff = stats.staffMatrix.filter((rec) => {
        if (!q) return true;
        return stripVn(`${rec.code} ${rec.name} ${rec.role}`).includes(q)
          || rec.entries.some((e) => stripVn(e.progName).includes(q));
      });

      bodyHtml = filteredStaff.length
        ? `<div class="sk-tdnv-staff-grid">
            ${filteredStaff.map((rec) => {
              const cardTone = rec.passCount === rec.entries.length
                ? 'is-pass'
                : (rec.passCount > 0 || rec.nearCount > 0 ? 'is-near' : 'is-miss');
              return `
                <article class="sk-tdnv-staff-card ${cardTone}">
                  <div class="sk-tdnv-staff-card-head">
                    <div class="sk-tdnv-staff-ident">
                      ${rec.code ? `<span class="sk-nv-code-pill">${esc(rec.code)}</span>` : ''}
                      ${rec.role ? `<span class="sk-nv-role-chip is-tvbh">${esc(rec.role)}</span>` : ''}
                      <strong class="sk-tdnv-staff-name">${esc(rec.name)}</strong>
                    </div>
                    <span class="sk-nv-ht-pill ${cardTone}">Đạt ${rec.passCount}/${rec.entries.length} CT</span>
                  </div>
                  <div class="sk-tdnv-staff-entries">
                    ${rec.entries.map((e) => {
                      const eTone = e.status === 'pass' ? 'is-pass' : (e.status === 'near' ? 'is-near' : 'is-miss');
                      return `
                        <div class="sk-tdnv-entry-row">
                          <div class="sk-tdnv-entry-name">
                            ${e.star ? '<span class="sk-td-star">★</span>' : '<span class="sk-td-dot ' + eTone + '"></span>'}
                            <span>${esc(e.progName)}</span>
                            <span class="sk-td-unit-tag${e.unit === 'SL' ? ' is-sl' : ''}">${esc(e.unit)}</span>
                          </div>
                          <div class="sk-tdnv-entry-nums">
                            <span class="sk-tdnv-entry-val">${fmtVal(e.actual, e.unit)} / ${fmtVal(e.target, e.unit)}</span>
                            <span class="sk-nv-ht-pill ${eTone}">${fmtPct(e.projPct)}</span>
                            <span class="sk-tdnv-rank-chip">${esc(e.rank)}</span>
                          </div>
                        </div>`;
                    }).join('')}
                  </div>
                </article>`;
            }).join('')}
          </div>`
        : `<div class="sk-tdnv-empty-note">Chưa có chương trình nào mở rộng chi tiết nhân viên (hoặc không khớp từ khóa tìm kiếm). Hãy dán ảnh chụp bảng BC Thi đua đã bấm mở dấu <strong>+</strong> từng chương trình.</div>`;
    } else {
      const rowsHtml = visibleProgs.map((p) => {
        const hasStaff = p.staff && p.staff.length > 0;
        const staffSearchMatch = q && hasStaff && !stripVn(p.name).includes(q);
        const isOpen = hasStaff && (Boolean(tdnvState.expandedKeys[p.key]) || Boolean(staffSearchMatch));
        const tone = p.status === 'pass' ? 'is-pass' : (p.status === 'near' ? 'is-near' : 'is-miss');

        const progRow = `
          <tr class="sk-tdnv-row-prog${p.star ? ' is-star-row' : ''}${isOpen ? ' is-open' : ''}${hasStaff ? ' is-expandable' : ''}" data-tdnv-prog="${esc(p.key)}">
            <td class="sk-td-col-name sk-tdnv-td-name">
              <div class="sk-tdnv-prog-cell">
                <button type="button" class="sk-tdnv-toggle-btn${hasStaff ? '' : ' is-disabled'}" data-tdnv-toggle="${esc(p.key)}" aria-label="${isOpen ? 'Thu gọn' : 'Mở rộng'} ${esc(p.name)}" ${hasStaff ? '' : 'disabled'}>
                  ${hasStaff ? (isOpen ? '−' : '+') : '+'}
                </button>
                ${p.star ? '<span class="sk-td-star" title="Trọng điểm">★</span>' : `<span class="sk-td-dot ${tone}"></span>`}
                <span class="sk-td-prog-name">${esc(p.name)}</span>
                <span class="sk-td-unit-tag${p.unit === 'SL' ? ' is-sl' : ''}">${esc(p.unit)}</span>
                ${hasStaff ? `<span class="sk-tdnv-nv-cnt">${p.staff.length} NV</span>` : ''}
                ${hasStaff ? `<button type="button" class="sk-tdnv-mini-png" data-tdnv-export-one="${esc(p.key)}" title="Xuất ảnh riêng chương trình này">📸</button>` : ''}
              </div>
            </td>
            <td class="sk-td-num sk-tdnv-td-act">${fmtVal(p.actual, p.unit)}</td>
            <td class="sk-td-num sk-tdnv-td-tgt">${fmtVal(p.target, p.unit)}</td>
            <td class="sk-td-col-prog sk-tdnv-td-prog">${renderProgressCell(p.cumPct, p.projPct, p.status)}</td>
            <td class="sk-td-num sk-tdnv-td-rank">${esc(p.storeRank)}</td>
          </tr>`;

        if (!isOpen) return progRow;

        const storeSubRow = d.storePath
          ? `<tr class="sk-tdnv-row-store">
              <td class="sk-td-col-name sk-tdnv-td-name">
                <div class="sk-tdnv-store-cell">
                  <span class="sk-tdnv-branch">−</span>
                  <span class="sk-tdnv-store-lbl">${esc(d.storePath)}</span>
                </div>
              </td>
              <td class="sk-td-num sk-tdnv-td-act">${fmtVal(p.actual, p.unit)}</td>
              <td class="sk-td-num sk-tdnv-td-tgt">${fmtVal(p.target, p.unit)}</td>
              <td class="sk-td-col-prog sk-tdnv-td-prog">${renderProgressCell(p.cumPct, p.projPct, p.status)}</td>
              <td class="sk-td-num sk-tdnv-td-rank">${esc(p.storeRank)}</td>
            </tr>`
          : '';

        const staffRows = p.staff
          .filter((st) => !staffSearchMatch || stripVn(`${st.code} ${st.name} ${st.role}`).includes(q))
          .map((st, sIdx) => {
            const rankNum = parseInt(String(st.rank || '').replace(/\D+/g, ''), 10) || (sIdx + 1);
            const rCls = rankNum === 1 ? 'is-top1' : (rankNum === 2 ? 'is-top2' : (rankNum === 3 ? 'is-top3' : ''));
            return `
              <tr class="sk-tdnv-row-staff">
                <td class="sk-td-col-name sk-tdnv-td-name">
                  <div class="sk-tdnv-staff-cell">
                    ${st.code ? `<span class="sk-nv-code-pill">${esc(st.code)}</span>` : ''}
                    <span class="sk-tdnv-staff-fullname">${esc(st.name)}</span>
                  </div>
                </td>
                <td class="sk-td-num sk-tdnv-td-act">${fmtVal(st.actual, p.unit)}</td>
                <td class="sk-td-num sk-tdnv-td-tgt">${fmtVal(st.target, p.unit)}</td>
                <td class="sk-td-col-prog sk-tdnv-td-prog">${renderProgressCell(st.cumPct, st.projPct, st.status)}</td>
                <td class="sk-td-num sk-tdnv-td-rank"><span class="sk-tdnv-st-rank ${rCls}">${esc(st.rank)}</span></td>
              </tr>`;
          }).join('');

        return progRow + storeSubRow + staffRows;
      }).join('');

      bodyHtml = `
        <div class="sk-td-table-scroll sk-tdnv-table-scroll">
          <table class="sk-td-table sk-tdnv-table">
            <thead>
              <tr>
                <th class="sk-tdnv-th-name"><span class="sk-th-desk">CHƯƠNG TRÌNH / NHÂN VIÊN</span><span class="sk-th-mob">CT / NHÂN VIÊN</span></th>
                <th class="sk-td-num sk-tdnv-th-act"><span class="sk-th-desk">THỰC HIỆN</span><span class="sk-th-mob">TH</span></th>
                <th class="sk-td-num sk-tdnv-th-tgt">TARGET</th>
                <th class="sk-tdnv-th-prog"><span class="sk-th-desk">% DỰ KIẾN HOÀN THÀNH</span><span class="sk-th-mob">% DK</span></th>
                <th class="sk-td-num sk-tdnv-th-rank"><span class="sk-th-desk">HẠNG VÙNG</span><span class="sk-th-mob">HẠNG</span></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="5" style="text-align:center;padding:22px;color:#64748b;">Không có chương trình hoặc nhân viên nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>`;
    }

    host.innerHTML = `
      <section class="sk-td-card sk-tdnv-card">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">🏆 ${esc(d.title)}</h4>
            <div class="sk-td-sub">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              ${d.capturedAt ? `<span>🕒 Chụp lúc ${esc(d.capturedAt)}</span>` : ''}
              <span>📊 ${stats.total} CT (${stats.expandedCount} CT có chi tiết NV • ${stats.passCount} đạt, ${stats.nearCount} cận đích, ${stats.missCount} chưa đạt)</span>
            </div>
          </div>
          <div class="sk-td-header-actions sk-tdnv-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTdNvBtnExportPng">📸 Xuất ảnh Thi đua NV</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnCopyZalo">📋 Copy Zalo</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnToggleAll">${anyExpanded ? '🔼 Thu gọn hết' : '🔽 Mở rộng NV'}</button>
            ${tdnvState.sourceImageUrl ? `<button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnViewSource">🖼️ Ảnh gốc</button>` : ''}
            <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" id="skTdNvBtnClear">🗑️ Xóa bảng</button>
          </div>
        </div>

        <!-- Chuyển chế độ xem: Theo chương trình / Theo nhân viên -->
        <div class="sk-tdnv-view-row">
          <div class="sk-tdnv-mode-tabs" role="tablist">
            <button type="button" class="sk-tdnv-mode-btn${tdnvState.viewMode === 'program' ? ' is-active' : ''}" data-tdnv-view="program">📋 Theo chương trình (${stats.total})</button>
            <button type="button" class="sk-tdnv-mode-btn${tdnvState.viewMode === 'staff' ? ' is-active' : ''}" data-tdnv-view="staff">👤 Theo nhân viên (${stats.staffMatrix.length})</button>
          </div>
          <input type="search" id="skTdNvSearchInput" class="sk-input sk-ta-search sk-tdnv-search"
            value="${esc(tdnvState.search)}" placeholder="🔍 Tìm chương trình hoặc tên NV...">
        </div>

        ${tdnvState.viewMode === 'program' ? `
          <div class="sk-td-pills sk-tdnv-pills">
            ${stats.expandedCount > 0 ? `<button type="button" class="sk-td-pill${tdnvState.filter === 'expanded' ? ' is-active' : ''}" data-tdnv-filter="expanded">👥 Có chi tiết NV (${stats.expandedCount})</button>` : ''}
            <button type="button" class="sk-td-pill${tdnvState.filter === 'all' ? ' is-active' : ''}" data-tdnv-filter="all">Tất cả (${stats.total})</button>
            <button type="button" class="sk-td-pill${tdnvState.filter === 'star' ? ' is-active' : ''}" data-tdnv-filter="star">★ Trọng điểm (${stats.starCount})</button>
            <button type="button" class="sk-td-pill is-pass${tdnvState.filter === 'pass' ? ' is-active' : ''}" data-tdnv-filter="pass">✓ Đạt (${stats.passCount})</button>
            <button type="button" class="sk-td-pill is-near${tdnvState.filter === 'near' ? ' is-active' : ''}" data-tdnv-filter="near">● Cận đích (${stats.nearCount})</button>
            <button type="button" class="sk-td-pill is-miss${tdnvState.filter === 'miss' ? ' is-active' : ''}" data-tdnv-filter="miss">✕ Chưa đạt (${stats.missCount})</button>
          </div>` : ''}

        ${bodyHtml}
      </section>`;

    // Bind interactive controls
    host.querySelectorAll('[data-tdnv-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tdnvState.viewMode = btn.getAttribute('data-tdnv-view') || 'program';
        render();
      });
    });
    host.querySelectorAll('[data-tdnv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tdnvState.filter = btn.getAttribute('data-tdnv-filter') || 'all';
        render();
      });
    });
    host.querySelectorAll('[data-tdnv-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = btn.getAttribute('data-tdnv-toggle');
        if (!k) return;
        tdnvState.expandedKeys[k] = !tdnvState.expandedKeys[k];
        render();
      });
    });
    host.querySelectorAll('.sk-tdnv-row-prog.is-expandable').forEach((tr) => {
      tr.addEventListener('click', (e) => {
        if (e.target && e.target.closest('button')) return;
        const k = tr.getAttribute('data-tdnv-prog');
        if (!k) return;
        tdnvState.expandedKeys[k] = !tdnvState.expandedKeys[k];
        render();
      });
    });
    host.querySelectorAll('[data-tdnv-export-one]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = btn.getAttribute('data-tdnv-export-one');
        exportStaffContestPng(k);
      });
    });

    const searchInp = document.getElementById('skTdNvSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        tdnvState.search = searchInp.value || '';
        const caret = searchInp.selectionStart;
        render();
        const nextInp = document.getElementById('skTdNvSearchInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }

    const btnToggleAll = document.getElementById('skTdNvBtnToggleAll');
    if (btnToggleAll) {
      btnToggleAll.addEventListener('click', () => {
        const nextOpen = !anyExpanded;
        stats.programs.forEach((p) => {
          if (p.staff && p.staff.length) tdnvState.expandedKeys[p.key] = nextOpen;
        });
        render();
      });
    }
    const btnPng = document.getElementById('skTdNvBtnExportPng');
    if (btnPng) btnPng.addEventListener('click', () => exportStaffContestPng(null));
    const btnCopy = document.getElementById('skTdNvBtnCopyZalo');
    if (btnCopy) btnCopy.addEventListener('click', copyZalo);
    const btnSrc = document.getElementById('skTdNvBtnViewSource');
    if (btnSrc) btnSrc.addEventListener('click', openSourceModal);
    const btnClear = document.getElementById('skTdNvBtnClear');
    if (btnClear) {
      btnClear.addEventListener('click', async () => {
        if (!window.confirm('Xóa toàn bộ dữ liệu Bảng Thi Đua Nhân Viên hiện tại?')) return;
        tdnvState.data = null;
        tdnvState.expandedKeys = {};
        tdnvState.sourceImageUrl = '';
        render();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow();
        }
        showToastMsg('Đã xóa Bảng Thi Đua Nhân Viên.', 'info');
      });
    }
  }

  function openSourceModal() {
    const modal = document.getElementById('skSourceModal');
    const imgEl = document.getElementById('skSourceImgEl');
    const rawEl = document.getElementById('skOcrRawText');
    if (!modal) return;
    if (imgEl) imgEl.src = tdnvState.sourceImageUrl || '';
    if (rawEl) rawEl.textContent = tdnvState.rawOcrDump || 'Chưa có dữ liệu OCR bảng Thi đua nhân viên.';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function copyZalo() {
    if (!tdnvState.data || !tdnvState.data.programs.length) return;
    const d = tdnvState.data;
    const stats = computeStats(d);
    const expanded = stats.programs.filter((p) => p.staff && p.staff.length);
    const targets = expanded.length ? expanded : stats.programs.slice(0, 10);
    const lines = [
      `🏆 ${d.title}`,
      d.capturedAt ? `🕒 Chụp lúc ${d.capturedAt}` : '',
      ``
    ].filter((x, idx) => idx === 2 || x);

    targets.forEach((p) => {
      const ico = p.status === 'pass' ? '✅' : (p.status === 'near' ? '🟡' : '🔴');
      lines.push(`${ico} ${p.star ? '★ ' : ''}${p.name} [${p.unit}]: ${fmtVal(p.actual, p.unit)}/${fmtVal(p.target, p.unit)} → ${fmtPct(p.projPct)} DK`);
      (p.staff || []).forEach((st) => {
        const sIco = st.status === 'pass' ? '✓' : (st.status === 'near' ? '•' : '✕');
        lines.push(`   ${sIco} ${st.code ? `${st.code} - ` : ''}${st.name}: ${fmtVal(st.actual, p.unit)}/${fmtVal(st.target, p.unit)} (${fmtPct(st.projPct)}) — ${st.rank}`);
      });
      lines.push('');
    });

    const txt = lines.join('\n').trim();
    const ok = () => showToastMsg('Đã copy Bảng Thi Đua Nhân Viên để dán vào Zalo!', 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(txt).then(ok).catch(() => ok());
    } else ok();
  }

  // ---------------- XUẤT ẢNH PNG SẮC NÉT (UTM AVO BOLD, CO VỪA DỮ LIỆU) ----------------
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

  async function exportStaffContestPng(onlyProgKey = null) {
    if (!tdnvState.data || !tdnvState.data.programs.length) return;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        const sample = 'BC THI ĐUA NHÂN VIÊN · Nguyễn Thị Nhạn · 109.5%';
        await Promise.all([
          document.fonts.load('700 13.5px "UTM Avo"', sample),
          document.fonts.load('700 16px "UTM Avo"', sample),
          document.fonts.load('700 19px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const d = tdnvState.data;
    const stats = computeStats(d);
    const storeCode = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? ((window.SucKhoeModule.getState() || {}).storeCode || '')
      : '';

    let progsToDraw = [];
    if (onlyProgKey) {
      progsToDraw = stats.programs.filter((p) => p.key === onlyProgKey);
    } else {
      const visible = getFilteredPrograms(stats);
      const openOnes = visible.filter((p) => p.staff && p.staff.length && tdnvState.expandedKeys[p.key]);
      progsToDraw = openOnes.length ? openOnes : visible;
    }
    if (!progsToDraw.length) return;

    // Dựng danh sách dòng phẳng để đo độ rộng tối ưu
    const flatRows = [];
    progsToDraw.forEach((p) => {
      flatRows.push({ type: 'program', prog: p });
      const includeStaff = Boolean(p.staff && p.staff.length && (onlyProgKey || tdnvState.expandedKeys[p.key]));
      if (includeStaff) {
        p.staff.forEach((st) => flatRows.push({ type: 'staff', prog: p, staff: st }));
      }
    });

    const DPR = 2;
    const padX = 20;
    const tblPadL = 16;
    const tblPadR = 16;
    const mCanvas = document.createElement('canvas');
    const mctx = mCanvas.getContext('2d');
    const measureW = (txt, font) => {
      mctx.font = font;
      return Math.ceil(mctx.measureText(String(txt || '')).width);
    };

    const headFont = `700 13.5px ${FONT}`;
    const progFont = `700 15.5px ${FONT}`;
    const staffFont = `700 15px ${FONT}`;
    const codeFont = `700 12.5px ${FONT}`;
    const numFont = `700 15px ${FONT}`;
    const pctFont = `700 15px ${FONT}`;
    const cumFont = `700 11.5px ${FONT}`;

    let maxNameW = measureW('CHƯƠNG TRÌNH / NHÂN VIÊN', headFont);
    let maxActW = measureW('THỰC HIỆN', headFont);
    let maxTgtW = measureW('TARGET', headFont);
    let maxRankW = measureW('HẠNG', headFont);

    flatRows.forEach((row) => {
      if (row.type === 'program') {
        const p = row.prog;
        const wN = 24 + measureW(p.name, progFont) + 34;
        if (wN > maxNameW) maxNameW = wN;
        const wA = measureW(fmtVal(p.actual, p.unit), numFont);
        const wT = measureW(fmtVal(p.target, p.unit), numFont);
        const wR = measureW(p.storeRank || '—', numFont);
        if (wA > maxActW) maxActW = wA;
        if (wT > maxTgtW) maxTgtW = wT;
        if (wR > maxRankW) maxRankW = wR;
      } else {
        const st = row.staff;
        const codeW = st.code ? (Math.max(64, measureW(st.code, codeFont) + 12) + 8) : 0;
        const wN = 24 + codeW + measureW(st.name, staffFont);
        if (wN > maxNameW) maxNameW = wN;
        const wA = measureW(fmtVal(st.actual, row.prog.unit), numFont);
        const wT = measureW(fmtVal(st.target, row.prog.unit), numFont);
        const wR = measureW(st.rank || '—', numFont);
        if (wA > maxActW) maxActW = wA;
        if (wT > maxTgtW) maxTgtW = wT;
        if (wR > maxRankW) maxRankW = wR;
      }
    });

    const colNameW = Math.min(400, Math.max(240, maxNameW));
    const colActW = Math.max(76, maxActW);
    const colTgtW = Math.max(76, maxTgtW);
    const barW = 148;
    const pctValW = 68;
    const colProgW = Math.max(measureW('% DỰ KIẾN HT', headFont), barW + 12 + pctValW);
    const colRankW = Math.max(58, maxRankW);

    const g1 = 22;
    const g2 = 20;
    const g3 = 22;
    const g4 = 18;

    const tableW = tblPadL + colNameW + g1 + colActW + g2 + colTgtW + g3 + colProgW + g4 + colRankW + tblPadR;
    const W = Math.max(720, tableW + padX * 2);
    const innerW = W - padX * 2;
    const finalColNameW = colNameW + Math.max(0, innerW - tableW);

    const xName = padX + tblPadL;
    const xActRight = xName + finalColNameW + g1 + colActW;
    const xTgtRight = xActRight + g2 + colTgtW;
    const xProgLeft = xTgtRight + g3;
    const xProgPctRight = xProgLeft + colProgW;
    const xRankRight = xProgPctRight + g4 + colRankW;

    const bannerTop = 18;
    const bannerH = 88;
    const headerH = bannerTop + bannerH + 14;
    const tableHeadH = 40;
    const rowHProg = 44;
    const rowHStaff = 40;
    const totalRowsH = flatRows.reduce((acc, r) => acc + (r.type === 'program' ? rowHProg : rowHStaff), 0);
    const H = headerH + tableHeadH + totalRowsH + 24;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Header Banner
    const grad = ctx.createLinearGradient(padX, bannerTop, W - padX, bannerTop + bannerH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1e3a8a');
    grad.addColorStop(1, '#0369a1');
    rrect(ctx, padX, bannerTop, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    const singleProg = onlyProgKey && progsToDraw.length === 1 ? progsToDraw[0] : null;
    const titleStr = singleProg
      ? `🏆 THI ĐUA NV · ${singleProg.name.toUpperCase()} [${singleProg.unit}]`
      : `🏆 ${d.title}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18.5px ${FONT}`;
    ctx.fillText(titleStr, padX + 20, bannerTop + 36, innerW - 40);

    const subStr = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      d.capturedAt ? `Chụp lúc ${d.capturedAt}` : '',
      singleProg
        ? `TH: ${fmtVal(singleProg.actual, singleProg.unit)} / Target: ${fmtVal(singleProg.target, singleProg.unit)} • DK ${fmtPct(singleProg.projPct)} • ${singleProg.staff.length} NV`
        : `${progsToDraw.length} chương trình`
    ].filter(Boolean).join('  •  ');
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(subStr, padX + 20, bannerTop + 66, innerW - 40);

    // Table Card
    const tblY = headerH;
    const tblH = tableHeadH + totalRowsH;
    ctx.save();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(padX, tblY, innerW, tableHeadH);
    ctx.fillStyle = '#0f172a';
    ctx.font = headFont;
    ctx.fillText('CHƯƠNG TRÌNH / NHÂN VIÊN', xName, tblY + 25);
    ctx.textAlign = 'right';
    ctx.fillText('THỰC HIỆN', xActRight, tblY + 25);
    ctx.fillText('TARGET', xTgtRight, tblY + 25);
    ctx.textAlign = 'left';
    ctx.fillText('% DỰ KIẾN HT', xProgLeft, tblY + 25);
    ctx.textAlign = 'right';
    ctx.fillText('HẠNG', xRankRight, tblY + 25);
    ctx.textAlign = 'left';

    let cy = tblY + tableHeadH;
    flatRows.forEach((row) => {
      const isProg = row.type === 'program';
      const rh = isProg ? rowHProg : rowHStaff;
      const p = row.prog;
      const item = isProg ? p : row.staff;

      if (isProg) {
        ctx.fillStyle = p.star ? '#fffbeb' : '#f1f5f9';
        ctx.fillRect(padX, cy, innerW, rh);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padX, cy);
      ctx.lineTo(W - padX, cy);
      ctx.stroke();

      const toneColor = item.status === 'pass' ? '#15803d' : (item.status === 'near' ? '#d97706' : '#dc2626');

      if (isProg) {
        ctx.fillStyle = p.star ? '#d97706' : toneColor;
        ctx.font = `700 16px ${FONT}`;
        ctx.fillText(p.star ? '★' : '●', xName, cy + 28);

        ctx.fillStyle = '#0f172a';
        ctx.font = progFont;
        const nameMaxW = Math.max(100, finalColNameW - 58);
        ctx.fillText(p.name, xName + 20, cy + 28, nameMaxW);

        const drawnW = Math.min(nameMaxW, Math.ceil(ctx.measureText(p.name).width));
        const tagX = xName + 20 + drawnW + 8;
        rrect(ctx, tagX, cy + 13, 26, 18, 5);
        ctx.fillStyle = p.unit === 'SL' ? '#e0f2fe' : '#e2e8f0';
        ctx.fill();
        ctx.fillStyle = p.unit === 'SL' ? '#0369a1' : '#334155';
        ctx.font = `700 10.5px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(p.unit, tagX + 13, cy + 25);
        ctx.textAlign = 'left';
      } else {
        // Vertical branch line
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(xName + 8, cy);
        ctx.lineTo(xName + 8, cy + rh);
        ctx.stroke();
        ctx.lineWidth = 1;

        let nx = xName + 20;
        if (item.code) {
          ctx.font = codeFont;
          const cw = Math.max(62, Math.ceil(ctx.measureText(item.code).width) + 12);
          rrect(ctx, nx, cy + 9, cw, 22, 5);
          ctx.fillStyle = '#eff6ff';
          ctx.fill();
          ctx.fillStyle = '#1d4ed8';
          ctx.textAlign = 'center';
          ctx.fillText(item.code, nx + cw / 2, cy + 24);
          ctx.textAlign = 'left';
          nx += cw + 8;
        }
        ctx.fillStyle = '#000000';
        ctx.font = staffFont;
        ctx.fillText(item.name, nx, cy + 25, Math.max(80, (xName + finalColNameW) - nx));
      }

      // Actual & Target
      ctx.textAlign = 'right';
      ctx.font = numFont;
      ctx.fillStyle = '#0f172a';
      ctx.fillText(fmtVal(item.actual, p.unit), xActRight, cy + (isProg ? 28 : 25));
      ctx.fillStyle = '#475569';
      ctx.fillText(fmtVal(item.target, p.unit), xTgtRight, cy + (isProg ? 28 : 25));

      // Progress bar + % lũy kế + % dự kiến
      const bx = xProgLeft;
      const by = cy + (isProg ? 24 : 22);
      const bh = 8;
      rrect(ctx, bx, by, barW, bh, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      const fillRatio = Math.min(1, Math.max(0.03, ((item.cumPct || 0) / 100)));
      rrect(ctx, bx, by, Math.round(barW * fillRatio), bh, 4);
      ctx.fillStyle = toneColor;
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = cumFont;
      ctx.fillText(item.cumPct !== null ? fmtPct(item.cumPct) : '—', bx, by - 5);

      ctx.textAlign = 'right';
      ctx.fillStyle = toneColor;
      ctx.font = pctFont;
      ctx.fillText(fmtPct(item.projPct), xProgPctRight, cy + (isProg ? 28 : 25));

      // Rank
      ctx.fillStyle = isProg ? '#475569' : '#334155';
      ctx.font = `700 13.5px ${FONT}`;
      ctx.fillText(isProg ? (p.storeRank || '—') : (item.rank || '—'), xRankRight, cy + (isProg ? 28 : 25));
      ctx.textAlign = 'left';

      cy += rh;
    });

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: singleProg
          ? `Xem Trước Ảnh Thi Đua NV — ${singleProg.name}`
          : `Xem Trước Ảnh Thi Đua Nhân Viên${storeCode ? ` — ST ${storeCode}` : ''}`,
        fileName: singleProg ? `thi-dua-nv-${singleProg.key.replace(/\s+/g, '-')}.png` : 'thi-dua-nhan-vien.png',
        dataUrl
      });
    }
  }

  // ---------------- DỮ LIỆU MẪU CHUẨN BÁO CÁO THI ĐUA NHÂN VIÊN ----------------
  const SK_SAMPLE_STAFF_CONTEST = {
    title: 'BC THI ĐUA NHÂN VIÊN · THÁNG 12/2026 · LŨY KẾ',
    storePath: 'ĐML_CMA_LVL - 155A Nguyễn Tất Thành',
    capturedAt: '12:24 27/12/2026',
    updatedAt: Date.now(),
    sourceMode: 'sample',
    programs: [
      {
        name: 'T12 - Tivi TCL', unit: 'DT', star: true, actual: 117.08, target: 290.00, cumPct: 40.4, projPct: 47.5, storeRank: '266',
        staff: [
          { code: '38834', name: 'Ngô Thị Bé Thắm', actual: 20.77, target: 22.31, cumPct: 93.1, projPct: 109.5, rank: '1 (ST)' },
          { code: '266798', name: 'Giang Như Ý', actual: 16.61, target: 22.31, cumPct: 74.5, projPct: 87.6, rank: '2 (ST)' },
          { code: '97734', name: 'Huỳnh Hoàng Phúc', actual: 13.87, target: 22.31, cumPct: 62.2, projPct: 73.1, rank: '3 (ST)' },
          { code: '303350', name: 'Võ Khang Hi', actual: 12.04, target: 22.31, cumPct: 54.0, projPct: 63.5, rank: '4 (ST)' },
          { code: '175338', name: 'Dương Thành Được', actual: 9.90, target: 22.31, cumPct: 44.4, projPct: 52.2, rank: '5 (ST)' },
          { code: '38847', name: 'Nguyễn Hùng Mạnh', actual: 9.84, target: 22.31, cumPct: 44.1, projPct: 51.9, rank: '6 (ST)' },
          { code: '46944', name: 'Nguyễn Diễm My', actual: 9.41, target: 22.31, cumPct: 42.2, projPct: 49.6, rank: '7 (ST)' },
          { code: '163662', name: 'Lê Thị Minh Thùy', actual: 7.71, target: 22.31, cumPct: 34.6, projPct: 40.7, rank: '8 (ST)' },
          { code: '58638', name: 'Phạm Ngọc Anh', actual: 6.99, target: 22.31, cumPct: 31.3, projPct: 36.9, rank: '9 (ST)' },
          { code: '12803', name: 'Nguyễn Thị Nhạn', actual: 4.99, target: 22.31, cumPct: 22.4, projPct: 26.3, rank: '10 (ST)' },
          { code: '157597', name: 'Nguyễn Tuấn Mi', actual: 4.93, target: 22.31, cumPct: 22.1, projPct: 26.0, rank: '11 (ST)' }
        ]
      },
      {
        name: 'T12 - CE Samsung', unit: 'DT', star: true, actual: 248.47, target: 531.00, cumPct: 46.8, projPct: 55.0, storeRank: '372',
        staff: [
          { code: '38847', name: 'Nguyễn Hùng Mạnh', actual: 57.69, target: 40.85, cumPct: 141.2, projPct: 166.1, rank: '1 (ST)' },
          { code: '12803', name: 'Nguyễn Thị Nhạn', actual: 47.31, target: 40.85, cumPct: 115.8, projPct: 136.2, rank: '2 (ST)' },
          { code: '175338', name: 'Dương Thành Được', actual: 26.22, target: 40.85, cumPct: 64.2, projPct: 75.5, rank: '3 (ST)' },
          { code: '266797', name: 'Trần Huỳnh Đức Tài', actual: 25.35, target: 40.85, cumPct: 62.1, projPct: 73.0, rank: '4 (ST)' },
          { code: '38834', name: 'Ngô Thị Bé Thắm', actual: 24.63, target: 40.85, cumPct: 60.3, projPct: 70.9, rank: '5 (ST)' },
          { code: '163662', name: 'Lê Thị Minh Thùy', actual: 17.58, target: 40.85, cumPct: 43.0, projPct: 50.6, rank: '6 (ST)' },
          { code: '266798', name: 'Giang Như Ý', actual: 13.80, target: 40.85, cumPct: 33.8, projPct: 39.7, rank: '7 (ST)' },
          { code: '157597', name: 'Nguyễn Tuấn Mi', actual: 13.61, target: 40.85, cumPct: 33.3, projPct: 39.2, rank: '8 (ST)' },
          { code: '58638', name: 'Phạm Ngọc Anh', actual: 8.33, target: 40.85, cumPct: 20.4, projPct: 24.0, rank: '9 (ST)' },
          { code: '46944', name: 'Nguyễn Diễm My', actual: 6.99, target: 40.85, cumPct: 17.1, projPct: 20.1, rank: '10 (ST)' },
          { code: '97734', name: 'Huỳnh Hoàng Phúc', actual: 6.15, target: 40.85, cumPct: 15.1, projPct: 17.7, rank: '11 (ST)' },
          { code: '303350', name: 'Võ Khang Hi', actual: 0.81, target: 40.85, cumPct: 2.0, projPct: 2.3, rank: '12 (ST)' }
        ]
      },
      {
        name: 'T12 - Điện thoại OPPO', unit: 'DT', star: true, actual: 181.90, target: 189.52, cumPct: 96.0, projPct: 112.9, storeRank: '178',
        staff: [
          { code: '266798', name: 'Giang Như Ý', actual: 37.76, target: 14.58, cumPct: 259.0, projPct: 304.7, rank: '1 (ST)' },
          { code: '266797', name: 'Trần Huỳnh Đức Tài', actual: 34.30, target: 14.58, cumPct: 235.3, projPct: 276.7, rank: '2 (ST)' },
          { code: '12803', name: 'Nguyễn Thị Nhạn', actual: 21.76, target: 14.58, cumPct: 149.3, projPct: 175.6, rank: '3 (ST)' },
          { code: '58638', name: 'Phạm Ngọc Anh', actual: 18.84, target: 14.58, cumPct: 129.2, projPct: 152.0, rank: '4 (ST)' },
          { code: '163662', name: 'Lê Thị Minh Thùy', actual: 17.12, target: 14.58, cumPct: 117.4, projPct: 138.1, rank: '5 (ST)' },
          { code: '38834', name: 'Ngô Thị Bé Thắm', actual: 14.33, target: 14.58, cumPct: 98.3, projPct: 115.6, rank: '6 (ST)' },
          { code: '97734', name: 'Huỳnh Hoàng Phúc', actual: 12.49, target: 14.58, cumPct: 85.7, projPct: 100.8, rank: '7 (ST)' },
          { code: '191664', name: 'Phạm Văn Đại', actual: 12.24, target: 14.58, cumPct: 84.0, projPct: 98.8, rank: '8 (ST)' },
          { code: '175338', name: 'Dương Thành Được', actual: 6.56, target: 14.58, cumPct: 45.0, projPct: 52.9, rank: '9 (ST)' },
          { code: '157597', name: 'Nguyễn Tuấn Mi', actual: 6.49, target: 14.58, cumPct: 44.5, projPct: 52.4, rank: '10 (ST)' }
        ]
      }
    ]
  };

  function bindEvents() {
    if (tdnvState.initialized) return;
    tdnvState.initialized = true;

    const fileInp = document.getElementById('skTdNvInputFile');
    const btnPick = document.getElementById('skTdNvBtnPickImg');
    const btnPaste = document.getElementById('skTdNvBtnPasteImg');
    const catcher = document.getElementById('skTdNvPasteCatcher');
    const closeBtn = document.getElementById('skTdNvPasteCatcherClose');
    const editable = document.getElementById('skTdNvPasteEditable');
    const uploadCard = document.getElementById('skTdNvUploadCard');

    if (btnPick && fileInp) btnPick.addEventListener('click', () => fileInp.click());
    if (fileInp) {
      fileInp.addEventListener('change', async (e) => {
        const files = Array.from((e.target && e.target.files) || []);
        for (let i = 0; i < files.length; i++) {
          await analyzeStaffContestFile(files[i]);
        }
        fileInp.value = '';
      });
    }

    const clipUtils = window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.clipboardUtils;
    if (clipUtils && typeof clipUtils.bindPasteImageControl === 'function') {
      tdnvPasteCtrl = clipUtils.bindPasteImageControl({
        buttons: [btnPaste],
        catcher,
        closeBtn,
        editable,
        uploadCard,
        notify: showToastMsg,
        onImages: async (files) => {
          for (let i = 0; i < files.length; i++) {
            await analyzeStaffContestFile(files[i]);
          }
        }
      });
    }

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
        const files = Array.from((e.dataTransfer && e.dataTransfer.files) || []).filter((x) => x && x.type && x.type.startsWith('image/'));
        for (let i = 0; i < files.length; i++) {
          await analyzeStaffContestFile(files[i]);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEvents);
  } else {
    bindEvents();
  }

  window.SucKhoeThiDuaNhanVienModule = {
    SK_SAMPLE_STAFF_CONTEST,
    detectStaffContestGeometry,
    isStaffContestImage,
    buildTreeFromOcrRows,
    analyzeStaffContestCanvas,
    analyzeStaffContestFile,
    exportStaffContestPng,
    copyZalo,
    computeStats,
    closePasteCatcher: () => { if (tdnvPasteCtrl) tdnvPasteCtrl.closeCatcher(); },
    flashUploadCard: () => { if (tdnvPasteCtrl) tdnvPasteCtrl.flashCard(); },
    render,
    setData: (raw) => {
      const next = normalizeData(raw);
      tdnvState.data = next;
      if (next) {
        next.programs.forEach((p) => {
          if (p.staff && p.staff.length) tdnvState.expandedKeys[p.key] = true;
        });
        tdnvState.filter = next.programs.some((p) => p.staff && p.staff.length) ? 'expanded' : 'all';
      } else {
        tdnvState.expandedKeys = {};
      }
      render();
      return tdnvState.data;
    },
    clearData: () => {
      tdnvState.data = null;
      tdnvState.expandedKeys = {};
      tdnvState.sourceImageUrl = '';
      render();
    },
    loadSample: () => {
      const next = normalizeData({ ...SK_SAMPLE_STAFF_CONTEST, updatedAt: Date.now() });
      tdnvState.data = next;
      tdnvState.expandedKeys = {};
      next.programs.forEach((p) => {
        if (p.staff && p.staff.length) tdnvState.expandedKeys[p.key] = true;
      });
      tdnvState.filter = 'expanded';
      tdnvState.viewMode = 'program';
      tdnvState.search = '';
      render();
      return tdnvState.data;
    },
    getData: () => tdnvState.data
  };
})();
