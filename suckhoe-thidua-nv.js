/* ==========================================================================
   MODULE PHỤ TRỢ: BẢNG THI ĐUA NHÂN VIÊN — ĐA ẢNH & PHÂN TÍCH THÔNG MINH
   (suckhoe-thidua-nv.js)
   - Hỗ trợ chọn / dán / kéo thả NHIỀU ảnh liên tiếp vào khay hàng đợi, quét
     hàng loạt bằng 1 bộ Tesseract worker dùng chung (nhanh gấp 2–3 lần)
   - Tự ghép nối thông minh các chương trình bị cắt ngang qua 2 ảnh chụp
     (theo mốc Target/NV hoặc chương trình đang mở cuối ảnh trước) & tự lọc trùng
     khi 2 ảnh chụp cuộn bị chồng lấn dòng
   - Tự nhận diện ảnh Doanh thu QĐ NV nếu thả nhầm vào khay -> định tuyến tự động
   - Tự phân tích dữ liệu thông minh: Top ngôi sao, Cơ hội vàng cận đích 80–99%,
     Phát hiện NV trong Danh sách siêu thị bị TRẮNG SỐ (0), Điểm nghẽn trọng điểm,
     Nhân sự cần kèm cặp ưu tiên & Gợi ý chụp bổ sung chương trình còn thiếu
   - 2 chế độ xem (Theo chương trình / Theo nhân viên), bật/tắt NV 0 số,
     Copy Zalo, Xuất PNG sắc nét (UTM Avo Bold) & đồng bộ Cloud Firestore
   ========================================================================== */

(function () {
  'use strict';

  const tdnvState = {
    data: null,
    queue: [], // { id, name, file, dataUrl, width, height, sig, status: 'pending'|'scanning'|'done'|'routed'|'error', detail }
    viewMode: 'program', // 'program' | 'staff'
    filter: 'expanded', // 'expanded' | 'all' | 'star' | 'pass' | 'near' | 'miss'
    search: '',
    showZeroStaff: true,
    expandedKeys: {}, // { normName: boolean }
    lastExpandedKey: '',
    sourceImageUrl: '',
    rawOcrDump: '',
    scanning: false,
    initialized: false
  };

  let tdnvPasteCtrl = null;
  let queueSeq = 0;
  let autoAnalyzeTimer = null;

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

  function normCodeKey(code) {
    return String(code || '').replace(/\D+/g, '').replace(/^0+(?=\d)/, '');
  }

  function staffUniqueKey(st) {
    const ck = normCodeKey(st && st.code);
    if (ck) return `c:${ck}`;
    return `n:${stripVn(st && st.name).replace(/[^a-z0-9]+/g, ' ').trim()}`;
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

  function formatRemainingCell(actual, target, unit = 'DT') {
    if (actual === null || actual === undefined || target === null || target === undefined) return '';
    const a = Number(actual);
    const t = Number(target);
    if (!Number.isFinite(a) || !Number.isFinite(t)) return '';
    const diff = unit === 'SL'
      ? Math.round(a - t)
      : Math.round((a - t) * 100) / 100;
    if (diff >= 0) return '';
    return `-${fmtVal(Math.abs(diff), unit)}`;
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

  function getActiveStoreTeam() {
    const roster = getStaffRoster();
    if (roster.members.length) {
      // Đồng bộ đủ 100% nhân viên trong Cấu hình DS NV
      return roster.members
        .filter((m) => m && ((m.name || '').trim() || (m.code || '').trim()))
        .map((m, idx) => ({
          code: m.code || '',
          name: m.name || '',
          role: m.role || '',
          targetEnabled: m.targetEnabled !== false,
          inRoster: true,
          rosterOrder: idx
        }));
    }
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    if (nvMod && typeof nvMod.getData === 'function') {
      const sd = nvMod.getData();
      if (sd && Array.isArray(sd.items) && sd.items.length) {
        return sd.items
          .filter((it) => it && it.targetEnabled !== false && (it.dtQd || 0) > 0)
          .map((it, idx) => ({
            code: it.code || '',
            name: it.name || '',
            role: it.role || '',
            inRoster: true,
            rosterOrder: idx
          }));
      }
    }
    return [];
  }

  function matchRosterStaff(item, rosterOverride) {
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    const roster = rosterOverride || getStaffRoster();
    if (!roster || !roster.members || !roster.members.length || !nvMod || typeof nvMod.findRosterMatch !== 'function') return null;
    return nvMod.findRosterMatch(item, roster);
  }

  function parseRankNum(rankStr) {
    const m = String(rankStr || '').match(/(\d{1,3})/);
    return m ? parseInt(m[1], 10) : null;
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
    const rNum = parseRankNum(rank);
    rank = rNum !== null ? `${rNum} (ST)` : '—';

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

  function dedupeAndSortStaff(staffList, unit = 'DT') {
    const byKey = new Map();
    let dedupCount = 0;

    const qualityScore = (st) => {
      let sc = 0;
      if (st.code) sc += 2;
      if (Number.isFinite(st.actual)) sc += 3;
      if (Number.isFinite(st.target) && st.target > 0) sc += 2;
      if (Number.isFinite(st.projPct)) sc += 2;
      if (parseRankNum(st.rank) !== null) sc += 1;
      return sc;
    };

    (staffList || []).forEach((raw) => {
      const st = normalizeStaffRow(raw, unit);
      if (!st) return;
      const k = staffUniqueKey(st);
      if (byKey.has(k)) {
        dedupCount++;
        const prev = byKey.get(k);
        if (qualityScore(st) >= qualityScore(prev)) {
          byKey.set(k, {
            ...prev,
            ...st,
            code: st.code || prev.code,
            role: st.role || prev.role,
            actual: Number.isFinite(st.actual) ? st.actual : prev.actual,
            target: Number.isFinite(st.target) ? st.target : prev.target,
            projPct: Number.isFinite(st.projPct) ? st.projPct : prev.projPct,
            rank: parseRankNum(st.rank) !== null ? st.rank : prev.rank
          });
        }
      } else {
        byKey.set(k, st);
      }
    });

    const sorted = Array.from(byKey.values()).sort((a, b) => {
      const ra = parseRankNum(a.rank);
      const rb = parseRankNum(b.rank);
      if (ra !== null && rb !== null && ra !== rb) return ra - rb;
      const pa = Number.isFinite(a.projPct) ? a.projPct : -1;
      const pb = Number.isFinite(b.projPct) ? b.projPct : -1;
      if (pb !== pa) return pb - pa;
      return (b.actual || 0) - (a.actual || 0);
    });

    sorted.forEach((st, idx) => {
      if (!st.rank || st.rank === '—') st.rank = `${idx + 1} (ST)`;
    });

    return { staff: sorted, dedupCount };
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

    const { staff } = dedupeAndSortStaff(Array.isArray(raw.staff) ? raw.staff : [], unit);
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
    const meta = (raw.analysisMeta && typeof raw.analysisMeta === 'object') ? {
      imageCount: Number(raw.analysisMeta.imageCount) || 1,
      stitchedCount: Number(raw.analysisMeta.stitchedCount) || 0,
      dedupCount: Number(raw.analysisMeta.dedupCount) || 0,
      analyzedAt: Number(raw.analysisMeta.analyzedAt) || Date.now()
    } : null;

    return {
      title: String(raw.title || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ').trim().toLocaleUpperCase('vi-VN'),
      storePath: String(raw.storePath || '').trim(),
      capturedAt: String(raw.capturedAt || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      analysisMeta: meta,
      programs
    };
  }

  // Ghép thông minh NHIỀU ảnh chụp:
  // 1) Tự nối các dòng nhân viên mồ côi đầu ảnh (khi 1 chương trình bị cắt ngang qua 2 ảnh chụp cuộn)
  //    dựa vào mốc Target/NV khớp chính xác hoặc chương trình đang mở cuối ảnh trước
  // 2) Tự hợp nhất + lọc trùng nhân viên khi 2 ảnh chụp bị chồng lấn
  function mergeContestDataSmart(existing, incoming, orphanStaff = [], lastExpandedProgKey = '') {
    const next = normalizeData(incoming);
    const hasExisting = Boolean(existing && Array.isArray(existing.programs) && existing.programs.length);
    if (!next && (!hasExisting || !orphanStaff.length)) {
      return { data: existing, stitchedCount: 0, dedupCount: 0, lastExpandedKey: lastExpandedProgKey };
    }

    const basePrograms = hasExisting
      ? existing.programs.map((p) => ({ ...p, staff: [...(p.staff || [])] }))
      : [];
    const byKey = new Map();
    basePrograms.forEach((p) => byKey.set(p.key || normProgKey(p.name), p));

    let stitchedCount = 0;
    let totalDedup = 0;
    const activeTeamSize = Math.max(1, getActiveStoreTeam().length || 13);

    // 1. Nối các dòng NV bị cắt ngang đầu ảnh (orphanStaff) về đúng chương trình chủ
    if (Array.isArray(orphanStaff) && orphanStaff.length && basePrograms.length) {
      const findOwnerProg = (st) => {
        const t = Number(st && st.target);
        if (Number.isFinite(t) && t > 0) {
          // Ưu tiên 1: Khớp chính xác Target/NV với chương trình đã có nhân viên
          const exactStaffMatch = basePrograms.find((p) =>
            p.staff && p.staff.length && p.staff.some((x) => Number.isFinite(x.target) && Math.abs(x.target - t) <= Math.max(0.06, t * 0.015))
          );
          if (exactStaffMatch) return exactStaffMatch;
          // Ưu tiên 2: Khớp với Target chương trình / số NV siêu thị
          const ratioMatch = basePrograms.find((p) => {
            if (!Number.isFinite(p.target) || p.target <= 0) return false;
            const est = p.target / activeTeamSize;
            return Math.abs(est - t) <= Math.max(0.15, est * 0.04);
          });
          if (ratioMatch) return ratioMatch;
        }
        // Ưu tiên 3: Chương trình đang mở cuối ảnh trước
        if (lastExpandedProgKey && byKey.has(lastExpandedProgKey)) return byKey.get(lastExpandedProgKey);
        const lastWithStaff = [...basePrograms].reverse().find((p) => p.staff && p.staff.length);
        return lastWithStaff || null;
      };

      orphanStaff.forEach((ost) => {
        const owner = findOwnerProg(ost);
        if (!owner) return;
        const normalizedSt = normalizeStaffRow(ost, owner.unit);
        if (!normalizedSt) return;
        owner.staff.push(normalizedSt);
        stitchedCount++;
      });
    }

    // 2. Hợp nhất các chương trình từ ảnh mới
    const orderedKeys = [];
    const seen = new Set();
    let newestLastExpanded = lastExpandedProgKey;

    if (next && next.programs.length) {
      next.programs.forEach((np) => {
        const k = np.key || normProgKey(np.name);
        if (!seen.has(k)) {
          orderedKeys.push(k);
          seen.add(k);
        }
        const prev = byKey.get(k);
        if (prev) {
          const combinedStaff = [...(prev.staff || []), ...(np.staff || [])];
          const { staff: mergedStaff, dedupCount } = dedupeAndSortStaff(combinedStaff, np.unit || prev.unit);
          totalDedup += dedupCount;
          const updated = normalizeProgram({
            ...prev,
            ...np,
            star: Boolean(prev.star || np.star),
            actual: Number.isFinite(np.actual) ? np.actual : prev.actual,
            target: Number.isFinite(np.target) ? np.target : prev.target,
            projPct: Number.isFinite(np.projPct) ? np.projPct : prev.projPct,
            storeRank: np.storeRank !== '—' ? np.storeRank : prev.storeRank,
            staff: mergedStaff
          });
          byKey.set(k, updated);
          if (np.staff && np.staff.length) newestLastExpanded = k;
        } else {
          const { staff: cleanStaff, dedupCount } = dedupeAndSortStaff(np.staff || [], np.unit);
          totalDedup += dedupCount;
          byKey.set(k, normalizeProgram({ ...np, staff: cleanStaff }));
          if (cleanStaff.length) newestLastExpanded = k;
        }
      });
    }

    // Giữ lại mọi chương trình cũ chưa xuất hiện trong ảnh mới (đặt giữ đúng thứ tự)
    basePrograms.forEach((op) => {
      const k = op.key || normProgKey(op.name);
      if (!seen.has(k)) {
        const { staff: cleanStaff, dedupCount } = dedupeAndSortStaff(op.staff || [], op.unit);
        totalDedup += dedupCount;
        byKey.set(k, normalizeProgram({ ...op, staff: cleanStaff }));
        orderedKeys.push(k);
        seen.add(k);
      }
    });

    const finalProgs = reconcileTreeProjections(orderedKeys.map((k) => byKey.get(k)).filter(Boolean));
    const mergedData = normalizeData({
      title: (next && next.title) || (existing && existing.title) || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ',
      storePath: (next && next.storePath) || (existing && existing.storePath) || '',
      capturedAt: (next && next.capturedAt) || (existing && existing.capturedAt) || '',
      updatedAt: Date.now(),
      sourceMode: (next && next.sourceMode) || (existing && existing.sourceMode) || 'ocr',
      analysisMeta: {
        imageCount: ((existing && existing.analysisMeta && existing.analysisMeta.imageCount) || (hasExisting ? 1 : 0)) + 1,
        stitchedCount: ((existing && existing.analysisMeta && existing.analysisMeta.stitchedCount) || 0) + stitchedCount,
        dedupCount: ((existing && existing.analysisMeta && existing.analysisMeta.dedupCount) || 0) + totalDedup,
        analyzedAt: Date.now()
      },
      programs: finalProgs
    });

    return {
      data: mergedData,
      stitchedCount,
      dedupCount: totalDedup,
      lastExpandedKey: newestLastExpanded
    };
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

    // 1. Tìm thanh tiêu đề bảng xám nhạt (nếu ảnh cắt giữa trang có thể KHÔNG có thanh tiêu đề!)
    const yStartScan = Math.max(12, Math.round(w * 0.035));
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
    // Nếu không có headerBand (ảnh chụp cuộn giữa bảng), bắt đầu quét ngay từ đầu ảnh (y = 4)!
    const hasHeaderBand = Boolean(headerBand);
    const tableStartY = headerBand ? (headerBand[1] + 2) : 4;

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

    // 3. Đo độ thụt lề trái leftX (%), sao vàng ★, màu thanh tiến độ (58%..78%)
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
      hasHeaderBand,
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
    if (geom.rows.length < 3 || geom.coloredBarRows < 2 || geom.staffIndentRows < 2) return false;
    // Phân biệt cây Thi đua Nhân viên (có nhiều cấp thụt lề thật: Chương trình / Siêu thị -> Nhân viên)
    // với bảng BC Thi đua Siêu thị phẳng (tất cả dòng chương trình đều thẳng hàng cùng 1 lề trái, kể cả khi ảnh cắt rộng lề >= 6.4%)
    const nonStarLefts = geom.rows
      .filter((r) => !r.star && Number.isFinite(r.leftPct))
      .map((r) => r.leftPct);
    const allLefts = geom.rows
      .filter((r) => Number.isFinite(r.leftPct))
      .map((r) => r.leftPct);
    const minLeft = allLefts.length ? Math.min(...allLefts) : 100;
    const maxNonStarLeft = nonStarLefts.length ? Math.max(...nonStarLefts) : 0;
    const minNonStarLeft = nonStarLefts.length ? Math.min(...nonStarLefts) : 100;
    const hasMultiLevelIndent = (maxNonStarLeft - minNonStarLeft) >= 2.0 && minLeft <= 5.2;
    const hasParentAndStaff = geom.programIndentRows >= 1 && (maxNonStarLeft - minLeft) >= 2.4 && minLeft <= 4.6;
    return hasMultiLevelIndent || hasParentAndStaff;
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

    let title = '';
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
    const orphanStaff = []; // Các dòng NV xuất hiện ở đầu ảnh chụp cuộn trước dòng tên CT đầu tiên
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

      if (looksLikeStore) {
        if (currentProg) {
          const rNum = rawRank.match(/(\d{1,4})/);
          if (rNum && currentProg.storeRank === '—') currentProg.storeRank = rNum[1];
        }
        if (!head.storePath) {
          const cleanStore = rawName.replace(/^[+\-–—•\s]+/, '').trim();
          if (cleanStore.length >= 5) head.storePath = cleanStore;
        }
        continue;
      }

      if (looksLikeStaff) {
        const staffRow = normalizeStaffRow({
          code: sp.code,
          name: sp.name || rawName,
          actual,
          target,
          projPct,
          rank: rawRank
        }, currentProg ? currentProg.unit : 'DT');
        if (staffRow) {
          if (currentProg) currentProg.staff.push(staffRow);
          else orphanStaff.push(staffRow);
        }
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
    const data = reconciled.length
      ? normalizeData({
        title: head.title || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ',
        storePath: head.storePath,
        capturedAt: head.capturedAt,
        updatedAt: Date.now(),
        sourceMode: 'ocr',
        programs: reconciled
      })
      : null;

    return { data, orphanStaff };
  }

  async function scanSingleCanvasWithWorkers(srcCanvas, workerVie, workerNum, onStep) {
    const geom = detectStaffContestGeometry(srcCanvas);
    if (!geom.rows.length) {
      throw new Error('Không phát hiện được dòng dữ liệu trong ảnh.');
    }

    let headerText = '';
    if (geom.hasHeaderBand) {
      const headH = Math.max(36, Math.min(geom.headerBottomY, Math.round(srcCanvas.width * 0.16)));
      const headCanvas = document.createElement('canvas');
      headCanvas.width = Math.round(srcCanvas.width * 1.5);
      headCanvas.height = Math.round(headH * 1.5);
      const hctx = headCanvas.getContext('2d');
      hctx.fillStyle = '#ffffff';
      hctx.fillRect(0, 0, headCanvas.width, headCanvas.height);
      hctx.drawImage(srcCanvas, 0, 0, srcCanvas.width, headH, 0, 0, headCanvas.width, headCanvas.height);
      const headRes = await workerVie.recognize(headCanvas);
      headerText = (headRes && headRes.data && headRes.data.text) ? headRes.data.text : '';
    }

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
      if (typeof onStep === 'function') onStep(b + 1, totalBatches, totalRows);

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

    const rawDump = geom.rows.map((rm, idx) =>
      `[${idx + 1}|${rm.indentLevel}|x=${rm.leftPct.toFixed(1)}%] ${nameArr[idx]} | TH=${actualArr[idx]} | TG=${targetArr[idx]} | DK=${projArr[idx]} | R=${rankArr[idx]}`
    ).join('\n');

    const built = buildTreeFromOcrRows({
      headerText,
      rowMeta: geom.rows,
      nameArr,
      actualArr,
      targetArr,
      projArr,
      rankArr
    });

    return { ...built, geom, rawDump };
  }

  async function analyzeStaffContestCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = opts.ensureTesseract || (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) throw new Error('Thiếu bộ nạp OCR Tesseract.');

    tdnvState.sourceImageUrl = dataUrl || '';
    onProgress('Đang khởi tạo bộ đọc OCR...', 12);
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
        await workerNum.setParameters({ tessedit_char_whitelist: '0123456789.,-%()ST /—' });
      }

      const scanned = await scanSingleCanvasWithWorkers(srcCanvas, workerVie, workerNum, (b, tot) => {
        onProgress(`Đang quét lô ${b}/${tot}...`, 26 + Math.round((b / tot) * 66));
      });
      tdnvState.rawOcrDump = scanned.rawDump;

      if (!scanned.data && !scanned.orphanStaff.length) {
        throw new Error('Không đọc được chương trình hoặc nhân viên nào từ ảnh.');
      }

      const prevExpandedCount = tdnvState.data
        ? tdnvState.data.programs.filter((p) => p.staff && p.staff.length).length
        : 0;
      const mergedRes = mergeContestDataSmart(tdnvState.data, scanned.data, scanned.orphanStaff, '');
      tdnvState.data = mergedRes.data;
      if (tdnvState.data) {
        tdnvState.data.programs.forEach((p) => {
          if (p.staff && p.staff.length) tdnvState.expandedKeys[p.key] = true;
        });
        tdnvState.filter = tdnvState.data.programs.some((p) => p.staff && p.staff.length) ? 'expanded' : 'all';
      }
      render();
      return {
        data: tdnvState.data,
        newlyParsed: scanned.data,
        stitchedCount: mergedRes.stitchedCount,
        dedupCount: mergedRes.dedupCount,
        mergedWithPrevious: prevExpandedCount > 0
      };
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }
  }

  // ---------------- KHAY HÀNG ĐỢI NHIỀU ẢNH & PHÂN TÍCH HÀNG LOẠT THÔNG MINH ----------------
  function fileToLoadedImage(file) {
    return new Promise((resolve, reject) => {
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
  }

  function renderQueueUi() {
    const wrap = document.getElementById('skTdNvQueueWrap');
    const titleEl = document.getElementById('skTdNvQueueTitle');
    const grid = document.getElementById('skTdNvQueueGrid');
    const hintEl = document.getElementById('skTdNvQueueHint');
    const btnRun = document.getElementById('skTdNvBtnAnalyzeBatch');
    if (!wrap || !grid) return;

    const total = tdnvState.queue.length;
    wrap.classList.toggle('is-open', total > 0);
    if (window.SucKhoeModule && typeof window.SucKhoeModule.updateStaffSectionBar === 'function') {
      window.SucKhoeModule.updateStaffSectionBar();
    }
    if (!total) {
      grid.innerHTML = '';
      if (btnRun) btnRun.style.display = 'none';
      return;
    }

    const pendingCnt = tdnvState.queue.filter((q) => q.status === 'pending').length;
    const scanningCnt = tdnvState.queue.filter((q) => q.status === 'scanning').length;
    const errorCnt = tdnvState.queue.filter((q) => q.status === 'error').length;
    const doneCnt = tdnvState.queue.filter((q) => q.status === 'done' || q.status === 'routed').length;
    const btnClearQueue = document.getElementById('skTdNvQueueClear');
    if (btnClearQueue) btnClearQueue.disabled = tdnvState.scanning;

    if (titleEl) {
      if (tdnvState.scanning || scanningCnt > 0 || pendingCnt > 0) {
        titleEl.textContent = `⚙️ Đang tự động phân tích (${doneCnt}/${total} ảnh xong${pendingCnt > 0 ? ` • ${pendingCnt} chờ nối tiếp` : ''})`;
      } else if (errorCnt > 0) {
        titleEl.textContent = `🖼️ Khay nhiều ảnh (${total} ảnh • ${doneCnt} đã quét • ${errorCnt} lỗi)`;
      } else {
        titleEl.textContent = `✅ Đã tự động phân tích (${doneCnt}/${total} ảnh)`;
      }
    }
    if (btnRun) {
      if (!tdnvState.scanning && errorCnt > 0) {
        btnRun.style.display = '';
        btnRun.disabled = false;
        btnRun.textContent = `🔄 Quét lại (${errorCnt} ảnh lỗi)`;
      } else {
        btnRun.style.display = 'none';
      }
    }
    if (hintEl) {
      if (tdnvState.scanning || scanningCnt > 0 || pendingCnt > 0) {
        hintEl.textContent = '⚡ Hệ thống đang tự động quét, ghép nối & phân tích thông minh — bạn vẫn có thể chọn/dán thêm ảnh mới để tự chạy nối tiếp.';
      } else if (errorCnt > 0) {
        hintEl.textContent = `⚠️ Có ${errorCnt} ảnh gặp lỗi nhận diện — bấm "Quét lại" hoặc xóa ảnh lỗi khỏi khay.`;
      } else {
        hintEl.textContent = '✅ Đã tự động phân tích xong toàn bộ ảnh. Chọn hoặc dán thêm ảnh mới bất cứ lúc nào để tự ghép bổ sung.';
      }
    }

    grid.innerHTML = tdnvState.queue.map((item, idx) => {
      const cls = item.status === 'scanning'
        ? 'is-scanning'
        : (item.status === 'done' || item.status === 'routed' ? 'is-done' : (item.status === 'error' ? 'is-error' : ''));
      const badgeCls = item.status === 'scanning'
        ? 'is-scanning'
        : (item.status === 'done' ? 'is-done' : (item.status === 'routed' ? 'is-routed' : (item.status === 'error' ? 'is-error' : 'is-pending')));
      return `
        <div class="sk-tdnv-q-item ${cls}" data-qid="${esc(item.id)}">
          <div class="sk-tdnv-q-thumb-box" data-qpreview="${esc(item.id)}" title="Bấm xem ảnh gốc">
            <img class="sk-tdnv-q-thumb" src="${item.dataUrl}" alt="Ảnh ${idx + 1}">
            <span class="sk-tdnv-q-idx">#${idx + 1}</span>
            <button type="button" class="sk-tdnv-q-del" data-qdel="${esc(item.id)}" aria-label="Xóa ảnh ${idx + 1}" ${tdnvState.scanning ? 'disabled' : ''}>✕</button>
          </div>
          <div class="sk-tdnv-q-meta">
            <span class="sk-tdnv-q-name" title="${esc(item.name)}">${esc(item.name)}</span>
            <span class="sk-tdnv-q-badge ${badgeCls}" title="${esc(item.detail)}">${esc(item.detail)}</span>
          </div>
        </div>`;
    }).join('');

    grid.querySelectorAll('[data-qdel]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (tdnvState.scanning) return;
        const id = btn.getAttribute('data-qdel');
        tdnvState.queue = tdnvState.queue.filter((x) => x.id !== id);
        renderQueueUi();
      });
    });

    grid.querySelectorAll('[data-qpreview]').forEach((box) => {
      box.addEventListener('click', () => {
        const id = box.getAttribute('data-qpreview');
        const found = tdnvState.queue.find((x) => x.id === id);
        if (!found) return;
        tdnvState.sourceImageUrl = found.dataUrl;
        openSourceModal();
      });
    });
  }

  async function enqueueImageFiles(files, sourcePrefix = '', opts = {}) {
    const autoAnalyze = opts.autoAnalyze !== false;
    const list = Array.from(files || []).filter((f) => f && (!f.type || String(f.type).startsWith('image/')));
    if (!list.length) return 0;

    let added = 0;
    let skippedDup = 0;
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      try {
        const { img, dataUrl } = await fileToLoadedImage(f);
        const sig = `${img.naturalWidth}x${img.naturalHeight}|${dataUrl.length}|${dataUrl.slice(0, 96)}`;
        if (tdnvState.queue.some((q) => q.sig === sig)) {
          skippedDup++;
          continue;
        }
        const rawName = (f.name && !/^image\.png$/i.test(f.name))
          ? f.name
          : `${sourcePrefix || 'Ảnh chụp'} #${tdnvState.queue.length + 1} (${nowTime})`;
        tdnvState.queue.push({
          id: `q_${++queueSeq}_${Date.now().toString(36)}`,
          name: rawName,
          file: f,
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
          sig,
          status: 'pending',
          detail: `⏳ Chờ quét (${img.naturalWidth}×${img.naturalHeight})`
        });
        added++;
      } catch (e) { }
    }

    renderQueueUi();
    const wrap = document.getElementById('skTdNvQueueWrap');
    if (added > 0 && wrap) {
      try { wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { }
    }
    if (added > 0) {
      if (autoAnalyze) {
        if (tdnvState.scanning) {
          showToastMsg(`🖼️ Đã nối thêm ${added} ảnh — hệ thống sẽ tự động phân tích tiếp ngay!`, 'info');
        } else {
          showToastMsg(`⚡ Đã thêm ${added} ảnh — đang tự động phân tích thông minh...`, 'info');
          if (autoAnalyzeTimer) clearTimeout(autoAnalyzeTimer);
          autoAnalyzeTimer = setTimeout(() => {
            autoAnalyzeTimer = null;
            analyzeQueuedImages(false);
          }, 80);
        }
      }
    } else if (skippedDup > 0) {
      showToastMsg('Ảnh này đã có sẵn trong khay hàng đợi.', 'info');
    }
    return added;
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

  async function analyzeQueuedImages(reanalyzeAll = false) {
    if (tdnvState.scanning) return null;
    if (reanalyzeAll && tdnvState.queue.length) {
      tdnvState.lastExpandedKey = '';
      tdnvState.queue.forEach((q) => {
        q.status = 'pending';
        q.detail = '⏳ Chờ quét lại';
      });
    } else if (!tdnvState.queue.some((q) => q.status === 'pending')) {
      const errItems = tdnvState.queue.filter((q) => q.status === 'error');
      if (errItems.length) {
        errItems.forEach((q) => {
          q.status = 'pending';
          q.detail = '⏳ Chờ quét lại';
        });
      }
    }

    const initialPending = tdnvState.queue.filter((q) => q.status === 'pending').length;
    if (!initialPending) {
      return tdnvState.data;
    }

    const ensureTesseract = window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded;
    if (!ensureTesseract) {
      showToastMsg('Thiếu bộ nạp OCR Tesseract.', 'error');
      return null;
    }

    tdnvState.scanning = true;
    renderQueueUi();
    setTdNvProgress(true, `Đang khởi tạo bộ đọc OCR cho ${initialPending} ảnh...`, 8);

    let workerVie = null;
    let workerNum = null;
    const allRawDumps = [];
    let accData = reanalyzeAll ? null : tdnvState.data;
    let lastExpandedKey = reanalyzeAll ? '' : (tdnvState.lastExpandedKey || '');
    let totalStitched = 0;
    let totalDedup = 0;
    let successContestImgs = 0;
    let routedRevenueImgs = 0;
    let failedImgs = 0;
    let processedCount = 0;

    try {
      const Tesseract = await ensureTesseract();
      workerVie = await Tesseract.createWorker('vie+eng', 1, {
        logger: (m) => {
          if (m && m.status === 'loading language traineddata' && typeof m.progress === 'number') {
            setTdNvProgress(true, 'Đang tải gói Tiếng Việt OCR...', 10 + Math.round(m.progress * 10));
          }
        }
      });
      workerNum = await Tesseract.createWorker('eng');
      if (typeof workerNum.setParameters === 'function') {
        await workerNum.setParameters({ tessedit_char_whitelist: '0123456789.,-%()ST /—' });
      }

      // Vòng lặp động: tự động quét nối tiếp mọi ảnh mới được thêm/dán trong lúc đang chạy
      while (true) {
        const qItem = tdnvState.queue.find((q) => q.status === 'pending');
        if (!qItem) break;

        processedCount++;
        const remainingAfter = tdnvState.queue.filter((q) => q.status === 'pending').length - 1;
        const liveTotal = processedCount + Math.max(0, remainingAfter);

        qItem.status = 'scanning';
        qItem.detail = `⚙️ Đang quét ảnh ${processedCount}/${liveTotal}...`;
        renderQueueUi();

        const basePct = 20 + Math.round(((processedCount - 1) / Math.max(1, liveTotal)) * 74);
        const spanPct = Math.max(8, Math.round(74 / Math.max(1, liveTotal)));
        setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal}: Đang nhận diện cấu trúc bảng...`, basePct);

        try {
          const im = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Không tải được ảnh từ hàng đợi.'));
            img.src = qItem.dataUrl;
          });

          const srcCanvas = document.createElement('canvas');
          const maxW = 1400;
          const scale = im.naturalWidth > maxW ? (maxW / im.naturalWidth) : 1;
          srcCanvas.width = Math.round(im.naturalWidth * scale);
          srcCanvas.height = Math.round(im.naturalHeight * scale);
          srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, srcCanvas.width, srcCanvas.height);

          // Tự phân loại thông minh: nếu người dùng lỡ thả ảnh Doanh thu QĐ NV -> tự chuyển qua bảng Doanh thu QĐ NV!
          const nvMod = window.SucKhoeNhanVienModule;
          if (nvMod && typeof nvMod.isStaffRevenueTableImage === 'function' && nvMod.isStaffRevenueTableImage(srcCanvas) && !isStaffContestImage(srcCanvas)) {
            qItem.detail = '⚙️ Đang chuyển qua bảng DT QĐ NV...';
            renderQueueUi();
            await nvMod.analyzeStaffTableCanvas(srcCanvas, qItem.dataUrl, {
              ensureTesseract,
              onProgress: (msg, p) => setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal} (DT QĐ NV): ${msg}`, basePct + Math.round((p / 100) * spanPct))
            });
            qItem.status = 'routed';
            qItem.detail = '✓ Tự nhận diện → DT QĐ NV';
            routedRevenueImgs++;
            renderQueueUi();
            continue;
          }

          const scanned = await scanSingleCanvasWithWorkers(srcCanvas, workerVie, workerNum, (b, tot) => {
            const pNow = basePct + Math.round((b / tot) * spanPct);
            setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal}: Quét lô ${b}/${tot}...`, pNow);
          });

          allRawDumps.push(`=== ẢNH #${processedCount}: ${qItem.name} ===\n${scanned.rawDump}`);
          tdnvState.sourceImageUrl = qItem.dataUrl;

          if (!scanned.data && !scanned.orphanStaff.length) {
            throw new Error('Không tìm thấy dữ liệu Thi đua NV trong ảnh này.');
          }

          const mergedRes = mergeContestDataSmart(accData, scanned.data, scanned.orphanStaff, lastExpandedKey);
          accData = mergedRes.data;
          lastExpandedKey = mergedRes.lastExpandedKey;
          tdnvState.lastExpandedKey = lastExpandedKey;
          totalStitched += mergedRes.stitchedCount;
          totalDedup += mergedRes.dedupCount;
          successContestImgs++;

          const newExpCnt = scanned.data ? scanned.data.programs.filter((p) => p.staff && p.staff.length).length : 0;
          const newStaffCnt = (scanned.data ? scanned.data.programs.reduce((a, p) => a + (p.staff ? p.staff.length : 0), 0) : 0) + scanned.orphanStaff.length;
          qItem.status = 'done';
          qItem.detail = mergedRes.stitchedCount > 0
            ? `✓ ${newExpCnt} CT • ${newStaffCnt} NV (+nối ${mergedRes.stitchedCount})`
            : `✓ ${newExpCnt} CT • ${newStaffCnt} NV`;

          // Hiển thị kết quả tăng dần ngay sau mỗi ảnh xong để người dùng xem tức thì
          if (accData) {
            tdnvState.data = accData;
            accData.programs.forEach((p) => {
              if (p.staff && p.staff.length) tdnvState.expandedKeys[p.key] = true;
            });
            tdnvState.filter = accData.programs.some((p) => p.staff && p.staff.length) ? 'expanded' : 'all';
            render();
          } else {
            renderQueueUi();
          }
        } catch (imgErr) {
          failedImgs++;
          qItem.status = 'error';
          qItem.detail = `✕ ${imgErr && imgErr.message ? imgErr.message : 'Lỗi đọc ảnh'}`;
          renderQueueUi();
        }
      }

      if (allRawDumps.length) tdnvState.rawOcrDump = allRawDumps.join('\n\n');

      setTdNvProgress(false, '', 100);
      if ((successContestImgs > 0 || routedRevenueImgs > 0) && window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
        const syncKeys = [];
        if (successContestImgs > 0) syncKeys.push('staffContest');
        if (routedRevenueImgs > 0) syncKeys.push('staffHealth');
        await window.SucKhoeModule.syncNow(syncKeys);
      }

      const expTotal = accData ? accData.programs.filter((p) => p.staff && p.staff.length).length : 0;
      const parts = [];
      if (successContestImgs > 0) parts.push(`${successContestImgs} ảnh Thi đua NV (${expTotal} CT có chi tiết NV)`);
      if (routedRevenueImgs > 0) parts.push(`${routedRevenueImgs} ảnh tự nhận diện → DT QĐ NV`);
      if (totalStitched > 0) parts.push(`tự nối ${totalStitched} dòng NV bị cắt`);
      if (totalDedup > 0) parts.push(`lọc ${totalDedup} dòng trùng`);
      if (failedImgs > 0) parts.push(`${failedImgs} ảnh lỗi`);

      showToastMsg(
        parts.length
          ? `🧠 Tự động phân tích hoàn tất: ${parts.join(' • ')} & đã đồng bộ!`
          : 'Không có dữ liệu mới nào được phân tích.',
        failedImgs > 0 && successContestImgs === 0 && routedRevenueImgs === 0 ? 'error' : 'success'
      );
      return tdnvState.data;
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
      tdnvState.scanning = false;
      renderQueueUi();
      // Nếu người dùng vừa dán thêm ảnh đúng khoảnh khắc đồng bộ kết thúc -> tự quét tiếp ngay
      if (tdnvState.queue.some((q) => q.status === 'pending')) {
        setTimeout(() => { analyzeQueuedImages(false); }, 60);
      }
    }
  }

  async function analyzeStaffContestFile(file) {
    if (!file) return null;
    await enqueueImageFiles([file], 'Ảnh dán', { autoAnalyze: false });
    return await analyzeQueuedImages(false);
  }

  // ---------------- THỐNG KÊ & PHÂN TÍCH DỮ LIỆU THÔNG MINH ----------------
  function inferPerStaffTarget(prog, teamSize) {
    const validTargets = (prog.staff || []).map((st) => st.target).filter((t) => Number.isFinite(t) && t > 0);
    if (validTargets.length) return validTargets[0];
    if (Number.isFinite(prog.target) && prog.target > 0 && teamSize > 0) {
      return prog.unit === 'SL' ? Math.max(1, Math.round(prog.target / teamSize)) : Math.round((prog.target / teamSize) * 100) / 100;
    }
    return null;
  }

  function syncProgramStaffWithRoster(rawStaff, unit, roster, rosterOrderByKey) {
    const list = Array.isArray(rawStaff) ? rawStaff : [];
    const hasRoster = Boolean(roster && Array.isArray(roster.members) && roster.members.length > 0);
    const onlyListed = Boolean(hasRoster && roster.onlyListed !== false);
    const byKey = new Map();
    let hiddenOutside = 0;

    const qualityScore = (st) => {
      let sc = 0;
      if (st.code) sc += 2;
      if (Number.isFinite(st.actual) && st.actual > 0) sc += 4;
      else if (Number.isFinite(st.actual)) sc += 2;
      if (Number.isFinite(st.target) && st.target > 0) sc += 2;
      if (Number.isFinite(st.projPct)) sc += 2;
      if (parseRankNum(st.rank) !== null) sc += 1;
      return sc;
    };

    list.forEach((raw) => {
      if (!raw) return;
      const matched = hasRoster ? matchRosterStaff(raw, roster) : null;
      const inRoster = hasRoster ? Boolean(matched) : true;
      if (onlyListed && !inRoster) {
        hiddenOutside++;
        return;
      }
      const code = (matched && matched.code) ? matched.code : (raw.code || '');
      const name = (matched && matched.name) ? matched.name : (raw.name || '');
      const role = matched ? (matched.role || '') : (raw.role || '');
      const key = staffUniqueKey({ code, name });
      const rOrder = rosterOrderByKey.has(key) ? rosterOrderByKey.get(key) : 9999;

      const synced = {
        ...raw,
        code,
        name,
        role,
        inRoster,
        rosterOrder: rOrder
      };

      if (byKey.has(key)) {
        const prev = byKey.get(key);
        if (qualityScore(synced) >= qualityScore(prev)) {
          byKey.set(key, {
            ...prev,
            ...synced,
            code: synced.code || prev.code,
            name: synced.name || prev.name,
            role: synced.role || prev.role,
            actual: Number.isFinite(synced.actual) ? synced.actual : prev.actual,
            target: Number.isFinite(synced.target) ? synced.target : prev.target,
            cumPct: Number.isFinite(synced.cumPct) ? synced.cumPct : prev.cumPct,
            projPct: Number.isFinite(synced.projPct) ? synced.projPct : prev.projPct,
            rank: parseRankNum(synced.rank) !== null ? synced.rank : prev.rank
          });
        }
      } else {
        byKey.set(key, synced);
      }
    });

    const sorted = Array.from(byKey.values()).sort((a, b) => {
      const ra = parseRankNum(a.rank);
      const rb = parseRankNum(b.rank);
      if (ra !== null && rb !== null && ra !== rb) return ra - rb;
      const pa = Number.isFinite(a.projPct) ? a.projPct : -1;
      const pb = Number.isFinite(b.projPct) ? b.projPct : -1;
      if (pb !== pa) return pb - pa;
      if ((b.actual || 0) !== (a.actual || 0)) return (b.actual || 0) - (a.actual || 0);
      return (a.rosterOrder ?? 9999) - (b.rosterOrder ?? 9999);
    });

    return { staff: sorted, hiddenOutside };
  }

  function computeStats(data) {
    const rawPrograms = (data && Array.isArray(data.programs)) ? data.programs : [];
    const roster = getStaffRoster();
    const rosterCount = Array.isArray(roster.members) ? roster.members.length : 0;
    const hasRoster = rosterCount > 0;
    const onlyListed = Boolean(hasRoster && roster.onlyListed !== false);
    const activeTeam = getActiveStoreTeam();

    const rosterOrderByKey = new Map();
    activeTeam.forEach((m, idx) => {
      rosterOrderByKey.set(staffUniqueKey(m), idx);
    });

    // Đồng bộ trực tiếp danh sách nhân viên trong từng chương trình khớp với Cấu hình DS NV
    let hiddenOutsideKeys = new Set();
    const programs = rawPrograms.map((p) => {
      const hasRawStaff = Boolean(p.staff && p.staff.length > 0);
      if (!hasRawStaff) return { ...p, isExpanded: false, staff: [] };
      const res = syncProgramStaffWithRoster(p.staff, p.unit, roster, rosterOrderByKey);
      if (onlyListed && res.hiddenOutside > 0) {
        (p.staff || []).forEach((st) => {
          if (!matchRosterStaff(st, roster)) hiddenOutsideKeys.add(staffUniqueKey(st));
        });
      }
      return {
        ...p,
        isExpanded: true,
        staff: res.staff
      };
    });
    const hiddenOutsideCount = hiddenOutsideKeys.size;

    const expandedProgs = programs.filter((p) => p.isExpanded);
    const starProgs = programs.filter((p) => p.star);
    const passProgs = programs.filter((p) => p.status === 'pass');
    const nearProgs = programs.filter((p) => p.status === 'near');
    const missProgs = programs.filter((p) => p.status === 'miss');

    // Tính danh sách nhân sự TRẮNG SỐ (0) trong từng chương trình đã mở rộng (khớp 100% Cấu hình DS NV)
    const zeroByProgKey = new Map();
    let totalZeroCells = 0;
    const zeroAlerts = [];

    expandedProgs.forEach((p) => {
      const presentKeys = new Set((p.staff || []).map((st) => staffUniqueKey(st)));
      const perTarget = inferPerStaffTarget(p, activeTeam.length || p.staff.length || 13);
      const missing = activeTeam
        .filter((m) => !presentKeys.has(staffUniqueKey(m)))
        .map((m) => ({
          code: m.code,
          name: m.name,
          role: m.role,
          inRoster: true,
          rosterOrder: m.rosterOrder ?? 9999,
          actual: 0,
          target: perTarget,
          cumPct: 0,
          projPct: 0,
          status: 'miss',
          rank: '0 số',
          isZeroMissing: true
        }));
      zeroByProgKey.set(p.key, missing);
      if (missing.length) {
        totalZeroCells += missing.length;
        zeroAlerts.push({ prog: p, missing });
      }
    });

    // Tổng hợp theo từng nhân viên (đồng bộ chuẩn tên, mã & thứ tự từ Cấu hình DS NV)
    const byStaff = new Map();
    const ensureStaffRec = (st) => {
      const key = staffUniqueKey(st);
      if (!byStaff.has(key)) {
        byStaff.set(key, {
          key,
          code: st.code || '',
          name: st.name || '',
          role: st.role || '',
          inRoster: st.inRoster !== false,
          rosterOrder: rosterOrderByKey.has(key) ? rosterOrderByKey.get(key) : (st.rosterOrder ?? 9999),
          entries: [],
          passCount: 0,
          nearCount: 0,
          missCount: 0,
          zeroCount: 0,
          top1Wins: [],
          weakProgs: [],
          avgProj: 0
        });
      }
      const rec = byStaff.get(key);
      if (!rec.code && st.code) rec.code = st.code;
      if (!rec.role && st.role) rec.role = st.role;
      if (st.inRoster) rec.inRoster = true;
      return rec;
    };

    const nearQuickWins = [];
    let totalEvaluatedCells = 0;
    let totalPassCells = 0;

    expandedProgs.forEach((p) => {
      const rowsToInclude = [...(p.staff || []), ...(zeroByProgKey.get(p.key) || [])];
      rowsToInclude.forEach((st) => {
        const rec = ensureStaffRec(st);
        const gap = (Number.isFinite(st.target) && Number.isFinite(st.actual))
          ? Math.max(0, Math.round((st.target - st.actual) * 100) / 100)
          : null;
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
          rank: st.rank,
          gap,
          isZeroMissing: Boolean(st.isZeroMissing)
        });
        totalEvaluatedCells++;
        if (st.status === 'pass') {
          rec.passCount++;
          totalPassCells++;
        } else if (st.status === 'near') {
          rec.nearCount++;
          nearQuickWins.push({
            staffName: st.name,
            staffCode: st.code,
            progName: p.name,
            unit: p.unit,
            star: p.star,
            projPct: st.projPct,
            gap
          });
        } else {
          rec.missCount++;
          if (st.isZeroMissing || (st.actual || 0) <= 0) rec.zeroCount++;
          if (!Number.isFinite(st.projPct) || st.projPct < 60) {
            rec.weakProgs.push(`${p.name} (${fmtPct(st.projPct)})`);
          }
        }
        if (parseRankNum(st.rank) === 1) {
          rec.top1Wins.push(p.name);
        }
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
    }).sort((a, b) => (b.passCount - a.passCount) || (b.avgProj - a.avgProj) || ((a.rosterOrder ?? 9999) - (b.rosterOrder ?? 9999)));

    nearQuickWins.sort((a, b) => (b.projPct || 0) - (a.projPct || 0));

    // Tìm điểm nghẽn chương trình nặng nhất (ưu tiên ★ trọng điểm và % DK thấp nhất)
    const bottleneckProgs = [...expandedProgs]
      .filter((p) => p.status !== 'pass')
      .map((p) => {
        const zList = zeroByProgKey.get(p.key) || [];
        const missStaff = (p.staff || []).filter((s) => s.status === 'miss').length + zList.length;
        const totalSt = (p.staff ? p.staff.length : 0) + zList.length;
        return { prog: p, missStaff, totalSt, zeroCount: zList.length };
      })
      .sort((a, b) => (Number(b.prog.star) - Number(a.prog.star)) || ((a.prog.projPct || 0) - (b.prog.projPct || 0)));

    // Nhân sự cần kèm cặp ưu tiên (nhiều CT chưa đạt / 0 số nhất, TB % DK thấp nhất)
    const coachingList = [...staffMatrix]
      .filter((rec) => rec.missCount > 0 && rec.passCount < rec.entries.length)
      .sort((a, b) => (b.zeroCount - a.zeroCount) || (a.passRate - b.passRate) || (a.avgProj - b.avgProj));

    // Chương trình chưa có chi tiết NV (gợi ý chụp bổ sung: ưu tiên ★ và Cận đích)
    const unexpandedPriority = programs
      .filter((p) => !p.isExpanded && (p.star || p.status === 'near' || p.status === 'miss'))
      .sort((a, b) => (Number(b.star) - Number(a.star)) || (Number(b.status === 'near') - Number(a.status === 'near')));

    const cellPassRate = totalEvaluatedCells > 0
      ? Math.round(((totalPassCells / totalEvaluatedCells) * 100) * 10) / 10
      : 0;
    const listedStaffCount = hasRoster
      ? staffMatrix.filter((r) => r.inRoster).length
      : staffMatrix.length;

    return {
      programs,
      total: programs.length,
      expandedCount: expandedProgs.length,
      starCount: starProgs.length,
      passCount: passProgs.length,
      nearCount: nearProgs.length,
      missCount: missProgs.length,
      activeTeamCount: activeTeam.length,
      hasRoster,
      rosterCount,
      onlyListed,
      hiddenOutsideCount,
      listedStaffCount,
      zeroByProgKey,
      totalZeroCells,
      zeroAlerts,
      totalEvaluatedCells,
      totalPassCells,
      cellPassRate,
      staffMatrix,
      topStars: staffMatrix.slice(0, 3),
      nearQuickWins,
      bottleneckProgs,
      coachingList,
      unexpandedPriority
    };
  }

  function renderSmartAnalysisPanel(d, stats) {
    if (!stats.expandedCount) return '';

    const topLeader = stats.topStars[0] || null;
    const topBottle = stats.bottleneckProgs[0] || null;
    const meta = d.analysisMeta;

    const starsHtml = stats.topStars.length
      ? stats.topStars.map((rec) =>
        `<strong>${esc(rec.name)}</strong> (đạt ${rec.passCount}/${rec.entries.length} CT • TB ${fmtPct(rec.avgProj)}${rec.top1Wins.length ? ` • #1 ${esc(rec.top1Wins.join(', '))}` : ''})`
      ).join(' • ')
      : 'Chưa đủ dữ liệu nhân viên để xếp hạng.';

    const quickWinsHtml = stats.nearQuickWins.length
      ? stats.nearQuickWins.slice(0, 5).map((q) =>
        `<strong>${esc(q.staffName)}</strong> — ${esc(q.progName)} (<strong>${fmtPct(q.projPct)}</strong>${q.gap !== null ? `, thiếu ${fmtVal(q.gap, q.unit)}` : ''})`
      ).join(' • ')
      : 'Hiện chưa có nhân sự nào nằm ở vùng cận đích 80–99%.';

    const bottleneckHtml = stats.bottleneckProgs.length
      ? stats.bottleneckProgs.slice(0, 3).map((b) =>
        `<strong>${b.prog.star ? '★ ' : ''}${esc(b.prog.name)}</strong> (${fmtPct(b.prog.projPct)} DK • ${b.missStaff}/${b.totalSt} NV &lt; 80%${b.zeroCount > 0 ? ` • <strong>${b.zeroCount} NV 0 số</strong>` : ''})`
      ).join(' • ')
      : 'Tuyệt vời! Tất cả chương trình đã mở rộng đều dự kiến đạt ≥ 100%.';

    const zeroDetailHtml = stats.zeroAlerts.length
      ? stats.zeroAlerts.slice(0, 4).map((za) =>
        `<strong>${esc(za.prog.name)}</strong>: ${za.missing.map((m) => esc(m.name)).join(', ')}`
      ).join(' • ')
      : '';

    const coachingHtml = stats.coachingList.length
      ? stats.coachingList.slice(0, 4).map((rec) =>
        `<strong>${esc(rec.name)}</strong> (đạt ${rec.passCount}/${rec.entries.length} CT • TB ${fmtPct(rec.avgProj)}${rec.zeroCount > 0 ? ` • ${rec.zeroCount} CT 0 số` : ''})`
      ).join(' • ')
      : 'Đội ngũ đang giữ nhịp tốt trên toàn bộ chương trình đã mở rộng.';

    const coverageParts = [];
    if (meta && meta.imageCount > 1) coverageParts.push(`Đã ghép từ <strong>${meta.imageCount} ảnh</strong>`);
    if (meta && meta.stitchedCount > 0) coverageParts.push(`tự nối <strong>${meta.stitchedCount} dòng NV</strong> bị cắt ngang giữa 2 ảnh`);
    if (meta && meta.dedupCount > 0) coverageParts.push(`lọc <strong>${meta.dedupCount} dòng trùng</strong>`);
    const nextSuggest = stats.unexpandedPriority.slice(0, 4).map((p) => `${p.star ? '★ ' : ''}${esc(p.name)} (${fmtPct(p.projPct)})`).join(', ');

    return `
      <div class="sk-tdnv-smart-wrap">
        <div class="sk-tdnv-smart-head">
          <span class="sk-tdnv-smart-title">🧠 Phân Tích Thông Minh Thi Đua Nhân Viên</span>
          <span class="sk-tdnv-smart-tag">${stats.expandedCount}/${stats.total} CT có chi tiết NV${meta && meta.imageCount > 1 ? ` • Ghép ${meta.imageCount} ảnh` : ''}</span>
        </div>

        <div class="sk-tdnv-smart-kpis">
          <div class="sk-tdnv-skpi ${stats.cellPassRate >= 60 ? 'is-pass' : (stats.cellPassRate >= 35 ? 'is-near' : 'is-miss')}">
            <span class="sk-tdnv-skpi-lbl">Tỷ Lệ Đạt Lượt NV</span>
            <span class="sk-tdnv-skpi-val">${fmtPct(stats.cellPassRate)}</span>
            <span class="sk-tdnv-skpi-sub">${stats.totalPassCells}/${stats.totalEvaluatedCells} lượt ≥100%${stats.totalZeroCells > 0 ? ` • ${stats.totalZeroCells} lượt 0 số` : ''}</span>
          </div>
          <div class="sk-tdnv-skpi is-pass">
            <span class="sk-tdnv-skpi-lbl">Ngôi Sao Dẫn Đầu</span>
            <span class="sk-tdnv-skpi-val">${topLeader ? esc(topLeader.name) : '—'}</span>
            <span class="sk-tdnv-skpi-sub">${topLeader ? `Đạt ${topLeader.passCount}/${topLeader.entries.length} CT • TB ${fmtPct(topLeader.avgProj)}` : 'Chưa có dữ liệu'}</span>
          </div>
          <div class="sk-tdnv-skpi ${stats.nearQuickWins.length ? 'is-near' : ''}">
            <span class="sk-tdnv-skpi-lbl">Cơ Hội Kéo Về Đích</span>
            <span class="sk-tdnv-skpi-val">${stats.nearQuickWins.length} lượt (80–99%)</span>
            <span class="sk-tdnv-skpi-sub">${stats.nearQuickWins[0] ? `Gần nhất: ${esc(stats.nearQuickWins[0].staffName)} (${fmtPct(stats.nearQuickWins[0].projPct)})` : 'Không có lượt cận đích'}</span>
          </div>
          <div class="sk-tdnv-skpi ${topBottle ? 'is-miss' : 'is-pass'}">
            <span class="sk-tdnv-skpi-lbl">Điểm Nghẽn Nặng Nhất</span>
            <span class="sk-tdnv-skpi-val">${topBottle ? esc(topBottle.prog.name) : 'Không có'}</span>
            <span class="sk-tdnv-skpi-sub">${topBottle ? `${fmtPct(topBottle.prog.projPct)} DK • ${topBottle.missStaff}/${topBottle.totalSt} NV < 80%` : 'Tất cả CT đều đạt'}</span>
          </div>
        </div>

        <div class="sk-tdnv-smart-insights">
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">🏆</span>
            <div class="sk-insight-body"><strong>Top Ngôi Sao Thi Đua:</strong> ${starsHtml}</div>
          </div>
          <div class="sk-insight-item is-info">
            <span class="sk-insight-ico">⚡</span>
            <div class="sk-insight-body"><strong>Cơ hội vàng cận đích 80–99% (ưu tiên kéo):</strong> ${quickWinsHtml}</div>
          </div>
          <div class="sk-insight-item ${stats.bottleneckProgs.length ? 'is-risk' : 'is-good'}">
            <span class="sk-insight-ico">🚨</span>
            <div class="sk-insight-body">
              <strong>Điểm nghẽn ngành hàng:</strong> ${bottleneckHtml}
              ${zeroDetailHtml ? `<br><strong>NV trắng số (0) theo DS siêu thị:</strong> ${zeroDetailHtml}` : ''}
            </div>
          </div>
          <div class="sk-insight-item ${stats.coachingList.length ? 'is-warn' : 'is-good'}">
            <span class="sk-insight-ico">🎯</span>
            <div class="sk-insight-body">
              <strong>Nhân sự cần kèm cặp ưu tiên:</strong> ${coachingHtml}
              ${nextSuggest ? `<br><strong>Gợi ý dán thêm ảnh CT chưa mở rộng:</strong> ${nextSuggest}` : ''}
              ${coverageParts.length ? `<br><span style="color:#475569;">🔄 ${coverageParts.join(' • ')}.</span>` : ''}
            </div>
          </div>
        </div>
      </div>`;
  }

  function getFilteredPrograms(stats) {
    const q = stripVn(tdnvState.search || '').trim();
    return stats.programs.filter((p) => {
      if (tdnvState.filter === 'expanded' && !p.isExpanded) return false;
      if (tdnvState.filter === 'star' && !p.star) return false;
      if (tdnvState.filter === 'pass' && p.status !== 'pass') return false;
      if (tdnvState.filter === 'near' && p.status !== 'near') return false;
      if (tdnvState.filter === 'miss' && p.status !== 'miss') return false;
      if (q) {
        const progMatch = stripVn(p.name).includes(q);
        const zeroList = stats.zeroByProgKey.get(p.key) || [];
        const staffMatch = [...(p.staff || []), ...(tdnvState.showZeroStaff ? zeroList : [])]
          .some((st) => stripVn(`${st.code} ${st.name} ${st.role}`).includes(q));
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
    renderQueueUi();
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
    const anyExpanded = visibleProgs.some((p) => (p.isExpanded || (p.staff && p.staff.length)) && tdnvState.expandedKeys[p.key]);
    const filteredStaff = stats.staffMatrix.filter((rec) => {
      if (!q) return true;
      return stripVn(`${rec.code} ${rec.name} ${rec.role}`).includes(q)
        || rec.entries.some((e) => stripVn(e.progName).includes(q));
    });
    const exportTargetStaff = (tdnvState.viewMode === 'staff' && q) ? filteredStaff : stats.staffMatrix;

    let bodyHtml = '';

    if (tdnvState.viewMode === 'staff') {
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
                      <strong class="sk-tdnv-staff-name">${esc(rec.name)}</strong>
                      ${(stats.hasRoster && !rec.inRoster) ? '<span class="sk-nv-role-chip is-outside">Ngoài DS</span>' : ''}
                    </div>
                    <div class="sk-tdnv-staff-head-right">
                      <span class="sk-nv-ht-pill ${cardTone}">Đạt ${rec.passCount}/${rec.entries.length} CT</span>
                      <button type="button" class="sk-tdnv-staff-png-btn" data-tdnv-export-staff="${esc(rec.key)}" title="Chụp ảnh riêng ${esc(rec.name)}" aria-label="Chụp ảnh riêng ${esc(rec.name)}">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                          <circle cx="12" cy="13" r="4"></circle>
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div class="sk-tdnv-staff-entries">
                    ${rec.entries.map((e, eIdx) => {
                      const eTone = e.status === 'pass' ? 'is-pass' : (e.status === 'near' ? 'is-near' : 'is-miss');
                      const remTxt = formatRemainingCell(e.actual, e.target, e.unit);
                      return `
                        <div class="sk-tdnv-entry-row${e.isZeroMissing ? ' is-zero-entry' : ''}">
                          <div class="sk-tdnv-entry-name">
                            <span class="sk-tdnv-row-stt">${eIdx + 1}</span>
                            ${e.star ? '<span class="sk-td-star">★</span>' : '<span class="sk-td-dot ' + eTone + '"></span>'}
                            <span>${esc(e.progName)}</span>
                            <span class="sk-td-unit-tag${e.unit === 'SL' ? ' is-sl' : ''}">${esc(e.unit)}</span>
                            ${e.isZeroMissing ? '<span class="sk-tdnv-zero-badge">0 số</span>' : ''}
                          </div>
                          <div class="sk-tdnv-entry-nums">
                            <span class="sk-tdnv-entry-val">${fmtVal(e.actual, e.unit)} / ${fmtVal(e.target, e.unit)}</span>
                            <span class="sk-nv-ht-pill ${eTone}">${fmtPct(e.projPct)}</span>
                            <span class="sk-tdnv-rem-chip${remTxt ? ' is-neg' : ''}" title="${remTxt ? `Còn lại: ${remTxt}` : ''}">${esc(remTxt)}</span>
                          </div>
                        </div>`;
                    }).join('')}
                  </div>
                </article>`;
            }).join('')}
          </div>`
        : `<div class="sk-tdnv-empty-note">Chưa có chương trình nào mở rộng chi tiết nhân viên (hoặc không khớp từ khóa tìm kiếm). Hãy dán nhiều ảnh chụp bảng BC Thi đua đã bấm mở dấu <strong>+</strong> từng chương trình rồi bấm <strong>Phân tích thông minh</strong>.</div>`;
    } else {
      const cardsHtml = visibleProgs.map((p) => {
        const zeroList = stats.zeroByProgKey.get(p.key) || [];
        const hasStaff = Boolean(p.isExpanded || (p.staff && p.staff.length > 0));
        const allStaffForProg = tdnvState.showZeroStaff ? [...(p.staff || []), ...zeroList] : (p.staff || []);
        const staffSearchMatch = q && hasStaff && !stripVn(p.name).includes(q);
        const isOpen = hasStaff && (Boolean(tdnvState.expandedKeys[p.key]) || Boolean(staffSearchMatch));
        const tone = p.status === 'pass' ? 'is-pass' : (p.status === 'near' ? 'is-near' : 'is-miss');
        const visibleStaff = allStaffForProg.filter(
          (st) => !staffSearchMatch || stripVn(`${st.code} ${st.name} ${st.role}`).includes(q)
        );

        let entriesHtml = '';
        if (!hasStaff) {
          entriesHtml = `<div class="sk-tdnv-prog-no-staff">Chưa có chi tiết nhân viên — dán ảnh đã mở rộng ngành hàng này để hiển thị từng NV.</div>`;
        } else if (!isOpen) {
          entriesHtml = `<button type="button" class="sk-tdnv-card-collapsed-bar" data-tdnv-toggle="${esc(p.key)}">🔽 Xem chi tiết ${allStaffForProg.length} nhân viên</button>`;
        } else if (!visibleStaff.length) {
          entriesHtml = `<div class="sk-tdnv-prog-no-staff">Không có nhân viên nào phù hợp từ khóa tìm kiếm.</div>`;
        } else {
          entriesHtml = `<div class="sk-tdnv-staff-entries">
            ${visibleStaff.map((st, sIdx) => {
              const stTone = st.status === 'pass' ? 'is-pass' : (st.status === 'near' ? 'is-near' : 'is-miss');
              const remTxt = formatRemainingCell(st.actual, st.target, p.unit);
              return `
                <div class="sk-tdnv-entry-row${st.isZeroMissing ? ' is-zero-entry' : ''}">
                  <div class="sk-tdnv-entry-name">
                    <span class="sk-tdnv-row-stt">${sIdx + 1}</span>
                    ${st.code ? `<span class="sk-nv-code-pill">${esc(st.code)}</span>` : `<span class="sk-td-dot ${stTone}"></span>`}
                    <span class="sk-tdnv-prog-staff-name">${esc(st.name)}</span>
                    ${(stats.hasRoster && !st.inRoster) ? '<span class="sk-nv-role-chip is-outside">Ngoài DS</span>' : ''}
                    ${st.isZeroMissing ? '<span class="sk-tdnv-zero-badge">0 số</span>' : ''}
                  </div>
                  <div class="sk-tdnv-entry-nums">
                    <span class="sk-tdnv-entry-val">${fmtVal(st.actual, p.unit)} / ${fmtVal(st.target, p.unit)}</span>
                    <span class="sk-nv-ht-pill ${stTone}">${fmtPct(st.projPct)}</span>
                    <span class="sk-tdnv-rem-chip${remTxt ? ' is-neg' : ''}" title="${remTxt ? `Còn lại: ${remTxt}` : ''}">${esc(remTxt)}</span>
                  </div>
                </div>`;
            }).join('')}
          </div>`;
        }

        return `
          <article class="sk-tdnv-staff-card sk-tdnv-prog-card ${tone}${p.star ? ' is-star-card' : ''}${hasStaff ? ' is-expandable' : ''}" data-tdnv-prog="${esc(p.key)}">
            <div class="sk-tdnv-staff-card-head">
              <div class="sk-tdnv-staff-ident">
                ${p.star ? '<span class="sk-td-star" title="Trọng điểm">★</span>' : `<span class="sk-td-dot ${tone}"></span>`}
                <strong class="sk-tdnv-staff-name">${esc(p.name)}</strong>
                <span class="sk-td-unit-tag${p.unit === 'SL' ? ' is-sl' : ''}">${esc(p.unit)}</span>
                ${hasStaff ? `<span class="sk-tdnv-nv-cnt">${p.staff.length} NV${zeroList.length ? ` • ${zeroList.length} 0s` : ''}</span>` : ''}
              </div>
              <div class="sk-tdnv-staff-head-right">
                <span class="sk-tdnv-entry-val">${fmtVal(p.actual, p.unit)} / ${fmtVal(p.target, p.unit)}</span>
                <span class="sk-nv-ht-pill ${tone}">${fmtPct(p.projPct)}</span>
                ${hasStaff ? `<button type="button" class="sk-tdnv-staff-png-btn" data-tdnv-export-one="${esc(p.key)}" title="Chụp ảnh riêng ngành hàng ${esc(p.name)}" aria-label="Chụp ảnh riêng ${esc(p.name)}">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                    <circle cx="12" cy="13" r="4"></circle>
                  </svg>
                </button>` : ''}
                ${hasStaff ? `<button type="button" class="sk-tdnv-card-toggle-btn" data-tdnv-toggle="${esc(p.key)}" title="${isOpen ? 'Thu gọn' : 'Mở rộng'}" aria-label="${isOpen ? 'Thu gọn' : 'Mở rộng'} ${esc(p.name)}">${isOpen ? '▴' : '▾'}</button>` : ''}
              </div>
            </div>
            ${entriesHtml}
          </article>`;
      }).join('');

      bodyHtml = visibleProgs.length
        ? `<div class="sk-tdnv-staff-grid sk-tdnv-prog-grid">${cardsHtml}</div>`
        : `<div class="sk-tdnv-empty-note">Không có ngành hàng hoặc nhân viên nào phù hợp bộ lọc.</div>`;
    }

    host.innerHTML = `
      <section class="sk-td-card sk-tdnv-card">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">🏆 ${/^\s*2\./.test(d.title || '') ? esc(d.title) : `2. ${esc(d.title)}`}</h4>
            <div class="sk-td-sub">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              ${d.capturedAt ? `<span>🕒 Chụp lúc ${esc(d.capturedAt)}</span>` : ''}
              <span>📊 ${stats.total} CT (${stats.expandedCount} CT có chi tiết NV • ${stats.passCount} đạt, ${stats.nearCount} cận đích, ${stats.missCount} chưa đạt)</span>
              ${stats.hasRoster && stats.expandedCount > 0 ? `<span>📋 Khớp Cấu hình NV (${stats.listedStaffCount}/${stats.rosterCount} NV${stats.hiddenOutsideCount > 0 ? ` • ẩn ${stats.hiddenOutsideCount} ngoài DS` : ''})</span>` : ''}
            </div>
          </div>
          <div class="sk-td-header-actions sk-tdnv-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTdNvBtnExportPng">📸 Xuất ảnh Thi đua NV</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnCopyZalo">📋 Copy Zalo</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnToggleAll">${anyExpanded ? '🔼 Thu gọn hết' : '🔽 Mở rộng NV'}</button>
            ${stats.totalZeroCells > 0 ? `<button type="button" class="sk-btn sk-btn-sm${tdnvState.showZeroStaff ? ' sk-btn-paste is-active' : ''}" id="skTdNvBtnToggleZero">${tdnvState.showZeroStaff ? '🙈 Ẩn NV 0 số' : `👁️ Hiện NV 0 số (${stats.totalZeroCells})`}</button>` : ''}
            ${tdnvState.sourceImageUrl ? `<button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnViewSource">🖼️ Ảnh gốc</button>` : ''}
            <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" id="skTdNvBtnClear">🗑️ Xóa bảng</button>
          </div>
        </div>

        ${renderSmartAnalysisPanel(d, stats)}

        <!-- Chuyển chế độ xem: Theo chương trình / Theo nhân viên -->
        <div class="sk-tdnv-view-row">
          <div class="sk-tdnv-mode-tabs" role="tablist">
            <button type="button" class="sk-tdnv-mode-btn${tdnvState.viewMode === 'program' ? ' is-active' : ''}" data-tdnv-view="program">📋 Theo chương trình (${stats.total})</button>
            <button type="button" class="sk-tdnv-mode-btn${tdnvState.viewMode === 'staff' ? ' is-active' : ''}" data-tdnv-view="staff">👤 Theo nhân viên (${stats.staffMatrix.length})</button>
          </div>
          ${(tdnvState.viewMode === 'staff' && exportTargetStaff.length > 0) ? `
          <div class="sk-tdnv-view-right">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-primary sk-tdnv-export-all-btn" id="skTdNvBtnExportAllStaff" title="Xuất ảnh PNG riêng cho từng nhân viên (tải .ZIP, tải từng file PNG hoặc Copy dán Zalo)">📦 Xuất all NV (${exportTargetStaff.length} ảnh)</button>
          </div>` : ''}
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
    host.querySelectorAll('.sk-tdnv-prog-card.is-expandable .sk-tdnv-staff-card-head').forEach((head) => {
      head.addEventListener('click', (e) => {
        if (e.target && e.target.closest('button')) return;
        const card = head.closest('[data-tdnv-prog]');
        const k = card ? card.getAttribute('data-tdnv-prog') : '';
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
    host.querySelectorAll('[data-tdnv-export-staff]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = btn.getAttribute('data-tdnv-export-staff');
        if (k) exportSingleStaffContestPng(k);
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
          if (p.isExpanded || (p.staff && p.staff.length)) tdnvState.expandedKeys[p.key] = nextOpen;
        });
        render();
      });
    }
    const btnToggleZero = document.getElementById('skTdNvBtnToggleZero');
    if (btnToggleZero) {
      btnToggleZero.addEventListener('click', () => {
        tdnvState.showZeroStaff = !tdnvState.showZeroStaff;
        render();
      });
    }
    const btnPng = document.getElementById('skTdNvBtnExportPng');
    if (btnPng) btnPng.addEventListener('click', () => exportStaffContestPng(null));
    const btnExportAllStaff = document.getElementById('skTdNvBtnExportAllStaff');
    if (btnExportAllStaff) {
      btnExportAllStaff.addEventListener('click', () => {
        const keys = (tdnvState.viewMode === 'staff' && q) ? exportTargetStaff.map((r) => r.key) : null;
        exportAllStaffContestPngs(keys);
      });
    }
    const btnCopy = document.getElementById('skTdNvBtnCopyZalo');
    if (btnCopy) btnCopy.addEventListener('click', copyZalo);
    const btnSrc = document.getElementById('skTdNvBtnViewSource');
    if (btnSrc) btnSrc.addEventListener('click', openSourceModal);
    const btnClear = document.getElementById('skTdNvBtnClear');
    if (btnClear) {
      btnClear.addEventListener('click', async () => {
        if (!window.confirm('Xóa toàn bộ dữ liệu Bảng Thi Đua Nhân Viên hiện tại?')) return;
        tdnvState.data = null;
        tdnvState.queue = [];
        tdnvState.expandedKeys = {};
        tdnvState.lastExpandedKey = '';
        tdnvState.sourceImageUrl = '';
        render();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow(['staffContest']);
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
    const numberedTitle = /^\s*2\./.test(d.title || '') ? d.title : `2. ${d.title}`;
    const lines = [
      `🏆 ${numberedTitle}`,
      d.capturedAt ? `🕒 Chụp lúc ${d.capturedAt} • ${stats.expandedCount}/${stats.total} CT có chi tiết NV` : '',
      stats.topStars.length ? `⭐ Top dẫn đầu: ${stats.topStars.map((r) => `${r.name} (${r.passCount}/${r.entries.length} CT)`).join(' • ')}` : '',
      stats.nearQuickWins.length ? `⚡ Cận đích 80–99%: ${stats.nearQuickWins.slice(0, 3).map((q) => `${q.staffName} - ${q.progName} (${fmtPct(q.projPct)})`).join(' • ')}` : '',
      ``
    ].filter((x, idx) => idx === 4 || x);

    targets.forEach((p) => {
      const ico = p.status === 'pass' ? '✅' : (p.status === 'near' ? '🟡' : '🔴');
      const zeros = stats.zeroByProgKey.get(p.key) || [];
      lines.push(`${ico} ${p.star ? '★ ' : ''}${p.name} [${p.unit}]: ${fmtVal(p.actual, p.unit)}/${fmtVal(p.target, p.unit)} → ${fmtPct(p.projPct)} DK`);
      (p.staff || []).forEach((st) => {
        const sIco = st.status === 'pass' ? '✓' : (st.status === 'near' ? '•' : '✕');
        lines.push(`   ${sIco} ${st.code ? `${st.code} - ` : ''}${st.name}: ${fmtVal(st.actual, p.unit)}/${fmtVal(st.target, p.unit)} (${fmtPct(st.projPct)}) — ${st.rank}`);
      });
      if (zeros.length) {
        lines.push(`   ⚠️ Chưa có số (0): ${zeros.map((z) => z.name).join(', ')}`);
      }
      lines.push('');
    });

    const txt = lines.join('\n').trim();
    const ok = () => showToastMsg('Đã copy Bảng Thi Đua Nhân Viên & Phân tích thông minh để dán vào Zalo!', 'success');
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

    const singleProg = onlyProgKey && progsToDraw.length === 1 ? progsToDraw[0] : null;
    const flatRows = [];
    progsToDraw.forEach((p, pIdx) => {
      const includeStaff = Boolean((p.isExpanded || (p.staff && p.staff.length)) && (onlyProgKey || tdnvState.expandedKeys[p.key]));
      const progStt = singleProg ? '' : (includeStaff ? `#${pIdx + 1}` : String(pIdx + 1));
      flatRows.push({ type: 'program', prog: p, sttLabel: progStt, hasChildren: includeStaff });
      if (includeStaff) {
        const zeros = tdnvState.showZeroStaff ? (stats.zeroByProgKey.get(p.key) || []) : [];
        [...(p.staff || []), ...zeros].forEach((st, stIdx) => {
          flatRows.push({ type: 'staff', prog: p, staff: st, sttLabel: String(stIdx + 1) });
        });
      }
    });

    const DPR = 2;
    const padX = 20;
    const tblPadL = 14;
    const tblPadR = 16;
    const mCanvas = document.createElement('canvas');
    const mctx = mCanvas.getContext('2d');
    const measureW = (txt, font) => {
      mctx.font = font;
      return Math.ceil(mctx.measureText(String(txt || '')).width);
    };

    const headFont = `700 13.5px ${FONT}`;
    const sttFont = `700 13.5px ${FONT}`;
    const progFont = `700 15.5px ${FONT}`;
    const staffFont = `700 15px ${FONT}`;
    const codeFont = `700 12.5px ${FONT}`;
    const numFont = `700 15px ${FONT}`;
    const pctFont = `700 15px ${FONT}`;
    const cumFont = `700 11.5px ${FONT}`;
    const footFont = `700 13px ${FONT}`;

    let maxSttW = measureW('STT', headFont);
    let maxNameW = measureW('CHƯƠNG TRÌNH / NHÂN VIÊN', headFont);
    let maxActW = measureW('THỰC HIỆN', headFont);
    let maxTgtW = measureW('TARGET', headFont);
    let maxRankW = measureW('CÒN LẠI', headFont);

    flatRows.forEach((row) => {
      const wStt = measureW(row.sttLabel || '', sttFont);
      if (wStt > maxSttW) maxSttW = wStt;
      if (row.type === 'program') {
        const p = row.prog;
        const wN = 24 + measureW(p.name, progFont) + 34;
        if (wN > maxNameW) maxNameW = wN;
        const wA = measureW(fmtVal(p.actual, p.unit), numFont);
        const wT = measureW(fmtVal(p.target, p.unit), numFont);
        const wR = measureW(formatRemainingCell(p.actual, p.target, p.unit), numFont);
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
        const wR = measureW(formatRemainingCell(st.actual, st.target, row.prog.unit), numFont);
        if (wA > maxActW) maxActW = wA;
        if (wT > maxTgtW) maxTgtW = wT;
        if (wR > maxRankW) maxRankW = wR;
      }
    });

    const colSttW = Math.max(32, maxSttW + 6);
    const colNameW = Math.min(400, Math.max(240, maxNameW));
    const colActW = Math.max(76, maxActW);
    const colTgtW = Math.max(76, maxTgtW);
    const barW = 148;
    const pctValW = 68;
    const colProgW = Math.max(measureW('% DỰ KIẾN HT', headFont), barW + 12 + pctValW);
    const colRankW = Math.max(58, maxRankW);

    const g0 = 12;
    const g1 = 22;
    const g2 = 20;
    const g3 = 22;
    const g4 = 18;

    const tableW = tblPadL + colSttW + g0 + colNameW + g1 + colActW + g2 + colTgtW + g3 + colProgW + g4 + colRankW + tblPadR;
    const W = Math.max(740, tableW + padX * 2);
    const innerW = W - padX * 2;
    const finalColNameW = colNameW + Math.max(0, innerW - tableW);

    const xSttCenter = padX + tblPadL + colSttW / 2;
    const xName = padX + tblPadL + colSttW + g0;
    const xActRight = xName + finalColNameW + g1 + colActW;
    const xTgtRight = xActRight + g2 + colTgtW;
    const xProgLeft = xTgtRight + g3;
    const xProgPctRight = xProgLeft + colProgW;
    const xRankRight = xProgPctRight + g4 + colRankW;

    // Chân trang phân tích nhanh
    const wrapWords = (text, font, maxW) => {
      mctx.font = font;
      const words = String(text || '').split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      words.forEach((w) => {
        const test = cur ? `${cur} ${w}` : w;
        if (mctx.measureText(test).width <= maxW || !cur) cur = test;
        else { lines.push(cur); cur = w; }
      });
      if (cur) lines.push(cur);
      return lines;
    };

    const singleProgZeros = singleProg ? (stats.zeroByProgKey.get(singleProg.key) || []) : [];
    const footNotes = [];
    if (singleProg) {
      if (singleProgZeros.length) {
        footNotes.push({ color: '#dc2626', text: `⚠️ Chưa phát sinh số (0): ${singleProgZeros.map((z) => z.name).join(', ')}` });
      }
    } else {
      if (stats.topStars.length) {
        footNotes.push({ color: '#15803d', text: `🏆 Top dẫn đầu: ${stats.topStars.map((r) => `${r.name} (${r.passCount}/${r.entries.length} CT • TB ${fmtPct(r.avgProj)})`).join('  •  ')}` });
      }
      if (stats.nearQuickWins.length) {
        footNotes.push({ color: '#b45309', text: `⚡ Cận đích 80–99%: ${stats.nearQuickWins.slice(0, 3).map((q) => `${q.staffName} - ${q.progName} (${fmtPct(q.projPct)})`).join('  •  ')}` });
      }
    }
    const wrappedFoot = footNotes.map((fn) => ({ color: fn.color, lines: wrapWords(fn.text, footFont, innerW - 12) }));
    const footLineH = 20;
    const footerH = wrappedFoot.length
      ? 18 + wrappedFoot.reduce((acc, f) => acc + f.lines.length * footLineH + 5, 0) + 12
      : 22;

    const bannerTop = 18;
    const bannerH = 88;
    const headerH = bannerTop + bannerH + 14;
    const tableHeadH = 40;
    const rowHProg = 44;
    const rowHStaff = 40;
    const totalRowsH = flatRows.reduce((acc, r) => acc + (r.type === 'program' ? rowHProg : rowHStaff), 0);
    const H = headerH + tableHeadH + totalRowsH + footerH;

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

    const numberedTitle = /^\s*2\./.test(d.title || '') ? d.title : `2. ${d.title}`;
    const titleStr = singleProg
      ? `🏆 2. THI ĐUA NV · ${singleProg.name.toUpperCase()} [${singleProg.unit}]`
      : `🏆 ${numberedTitle}`;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18.5px ${FONT}`;
    ctx.fillText(titleStr, padX + 20, bannerTop + 36, innerW - 40);

    const singleProgShownCount = singleProg
      ? (singleProg.staff.length + (tdnvState.showZeroStaff ? singleProgZeros.length : 0))
      : 0;
    const subStr = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      d.capturedAt ? `Chụp lúc ${d.capturedAt}` : '',
      singleProg
        ? `TH: ${fmtVal(singleProg.actual, singleProg.unit)} / Target: ${fmtVal(singleProg.target, singleProg.unit)} • DK ${fmtPct(singleProg.projPct)} • ${singleProgShownCount} NV${(tdnvState.showZeroStaff && singleProgZeros.length) ? ` (${singleProgZeros.length} 0s)` : ''}`
        : `${progsToDraw.length} chương trình • Đạt ${fmtPct(stats.cellPassRate)} lượt NV`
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
    ctx.textAlign = 'center';
    ctx.fillText('STT', xSttCenter, tblY + 25);
    ctx.textAlign = 'left';
    ctx.fillText('CHƯƠNG TRÌNH / NHÂN VIÊN', xName, tblY + 25);
    ctx.textAlign = 'right';
    ctx.fillText('THỰC HIỆN', xActRight, tblY + 25);
    ctx.fillText('TARGET', xTgtRight, tblY + 25);
    ctx.textAlign = 'left';
    ctx.fillText('% DỰ KIẾN HT', xProgLeft, tblY + 25);
    ctx.textAlign = 'right';
    ctx.fillText('CÒN LẠI', xRankRight, tblY + 25);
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
      } else if (item.isZeroMissing) {
        ctx.fillStyle = '#fff5f5';
        ctx.fillRect(padX, cy, innerW, rh);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padX, cy);
      ctx.lineTo(W - padX, cy);
      ctx.stroke();

      // Cột STT
      if (row.sttLabel) {
        ctx.textAlign = 'center';
        ctx.font = sttFont;
        ctx.fillStyle = isProg
          ? (row.hasChildren ? '#1e3a8a' : '#334155')
          : (item.isZeroMissing ? '#dc2626' : '#334155');
        ctx.fillText(row.sttLabel, xSttCenter, cy + (isProg ? 28 : 25));
        ctx.textAlign = 'left';
      }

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
        ctx.fillStyle = item.isZeroMissing ? '#b91c1c' : '#000000';
        ctx.font = staffFont;
        ctx.fillText(item.name, nx, cy + 25, Math.max(80, (xName + finalColNameW) - nx));
      }

      ctx.textAlign = 'right';
      ctx.font = numFont;
      ctx.fillStyle = item.isZeroMissing ? '#dc2626' : '#0f172a';
      ctx.fillText(fmtVal(item.actual, p.unit), xActRight, cy + (isProg ? 28 : 25));
      ctx.fillStyle = '#475569';
      ctx.fillText(fmtVal(item.target, p.unit), xTgtRight, cy + (isProg ? 28 : 25));

      const bx = xProgLeft;
      const by = cy + (isProg ? 24 : 22);
      const bh = 8;
      rrect(ctx, bx, by, barW, bh, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      const fillRatio = Math.min(1, Math.max(item.isZeroMissing ? 0 : 0.03, ((item.cumPct || 0) / 100)));
      if (fillRatio > 0) {
        rrect(ctx, bx, by, Math.round(barW * fillRatio), bh, 4);
        ctx.fillStyle = toneColor;
        ctx.fill();
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = cumFont;
      ctx.fillText(item.cumPct !== null ? fmtPct(item.cumPct) : '—', bx, by - 5);

      ctx.textAlign = 'right';
      ctx.fillStyle = toneColor;
      ctx.font = pctFont;
      ctx.fillText(fmtPct(item.projPct), xProgPctRight, cy + (isProg ? 28 : 25));

      const remTxt = formatRemainingCell(item.actual, item.target, p.unit);
      if (remTxt) {
        ctx.fillStyle = '#dc2626';
        ctx.font = numFont;
        ctx.fillText(remTxt, xRankRight, cy + (isProg ? 28 : 25));
      }
      ctx.textAlign = 'left';

      cy += rh;
    });

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (wrappedFoot.length) {
      let fy = tblY + tblH + 22;
      ctx.font = footFont;
      wrappedFoot.forEach((f) => {
        ctx.fillStyle = f.color;
        f.lines.forEach((ln) => {
          ctx.fillText(ln, padX + 6, fy);
          fy += footLineH;
        });
        fy += 5;
      });
    }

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

  // ---------------- XUẤT ẢNH PNG RIÊNG TỪNG NHÂN VIÊN & XUẤT ALL NV (UTM AVO BOLD, CO VỪA DỮ LIỆU) ----------------
  let crc32TableCache = null;
  function getCrc32Table() {
    if (crc32TableCache) return crc32TableCache;
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    crc32TableCache = t;
    return t;
  }

  function computeCrc32(bytes) {
    const tbl = getCrc32Table();
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = tbl[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8Bytes(str) {
    const s = String(str || '');
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let ch = s.charCodeAt(i);
      if (ch < 0x80) out.push(ch);
      else if (ch < 0x800) out.push(0xc0 | (ch >> 6), 0x80 | (ch & 0x3f));
      else out.push(0xe0 | (ch >> 12), 0x80 | ((ch >> 6) & 0x3f), 0x80 | (ch & 0x3f));
    }
    return new Uint8Array(out);
  }

  function buildStoreZipBytes(entries) {
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach((entry) => {
      const nameBytes = encodeUtf8Bytes(entry.name);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : encodeUtf8Bytes(entry.data);
      const crc = computeCrc32(dataBytes);
      const size = dataBytes.length;

      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034b50, true);
      lhv.setUint16(4, 20, true);
      lhv.setUint16(6, 0x0800, true);
      lhv.setUint16(8, 0, true);
      lhv.setUint16(10, dosTime, true);
      lhv.setUint16(12, dosDate, true);
      lhv.setUint32(14, crc, true);
      lhv.setUint32(18, size, true);
      lhv.setUint32(22, size, true);
      lhv.setUint16(26, nameBytes.length, true);
      lhv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);
      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014b50, true);
      chv.setUint16(4, 20, true);
      chv.setUint16(6, 20, true);
      chv.setUint16(8, 0x0800, true);
      chv.setUint16(10, 0, true);
      chv.setUint16(12, dosTime, true);
      chv.setUint16(14, dosDate, true);
      chv.setUint32(16, crc, true);
      chv.setUint32(20, size, true);
      chv.setUint32(24, size, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint16(30, 0, true);
      chv.setUint16(32, 0, true);
      chv.setUint16(34, 0, true);
      chv.setUint16(36, 0, true);
      chv.setUint32(38, 0, true);
      chv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + dataBytes.length;
    });

    const centralOffset = offset;
    let centralSize = 0;
    centralParts.forEach((p) => { centralSize += p.length; });

    const eocd = new Uint8Array(22);
    const eocdv = new DataView(eocd.buffer);
    eocdv.setUint32(0, 0x06054b50, true);
    eocdv.setUint16(4, 0, true);
    eocdv.setUint16(6, 0, true);
    eocdv.setUint16(8, entries.length, true);
    eocdv.setUint16(10, entries.length, true);
    eocdv.setUint32(12, centralSize, true);
    eocdv.setUint32(16, centralOffset, true);
    eocdv.setUint16(20, 0, true);

    const totalLen = centralOffset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    localParts.forEach((p) => { out.set(p, pos); pos += p.length; });
    centralParts.forEach((p) => { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  function dataUrlToUint8Array(dataUrl) {
    const raw = String(dataUrl || '');
    const comma = raw.indexOf(',');
    if (comma < 0) return new Uint8Array(0);
    const bin = atob(raw.slice(comma + 1));
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  function triggerBlobDownload(blob, fileName) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'thi-dua-nv.png';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
      try { URL.revokeObjectURL(url); } catch (e) { }
    }, 2200);
  }

  async function preloadStaffContestFonts(sampleText) {
    if (!document.fonts) return;
    try {
      const sample = sampleText || 'THI ĐUA CÁ NHÂN · Nguyễn Thị Nhạn · Đạt 3/3 CT · 109.5%';
      await Promise.all([
        document.fonts.load('700 12px "UTM Avo"', sample),
        document.fonts.load('700 14px "UTM Avo"', sample),
        document.fonts.load('700 16px "UTM Avo"', sample),
        document.fonts.load('700 19px "UTM Avo"', sample),
        document.fonts.ready
      ]);
    } catch (e) { }
  }

  function renderSingleStaffContestImage(d, rec, storeCode, indexNum = null) {
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    const entries = rec.entries;
    const DPR = 2;
    const padX = 20;
    const tblPadL = 14;
    const tblPadR = 14;
    const mCanvas = document.createElement('canvas');
    const mctx = mCanvas.getContext('2d');
    const measureW = (txt, font) => {
      mctx.font = font;
      return Math.ceil(mctx.measureText(String(txt || '')).width);
    };

    const headFont = `700 12.5px ${FONT}`;
    const sttFont = `700 13.5px ${FONT}`;
    const progFont = `700 14.5px ${FONT}`;
    const unitFont = `700 10.5px ${FONT}`;
    const zeroFont = `700 10.5px ${FONT}`;
    const numFont = `700 14.5px ${FONT}`;
    const cumFont = `700 11px ${FONT}`;
    const pctFont = `700 14.5px ${FONT}`;
    const rankFont = `700 12.5px ${FONT}`;
    const footFont = `700 12.5px ${FONT}`;

    let maxSttW = measureW('STT', headFont);
    let maxNameW = measureW('CHƯƠNG TRÌNH', headFont);
    let maxActW = measureW('THỰC HIỆN', headFont);
    let maxTgtW = measureW('TARGET', headFont);
    let maxRankW = measureW('CÒN LẠI', headFont);

    entries.forEach((e, idx) => {
      const wS = measureW(String(idx + 1), sttFont);
      if (wS > maxSttW) maxSttW = wS;
      const zeroW = e.isZeroMissing ? (measureW('0 số', zeroFont) + 14 + 6) : 0;
      const wN = 18 + measureW(e.progName, progFont) + 8 + 26 + zeroW;
      if (wN > maxNameW) maxNameW = wN;
      const wA = measureW(fmtVal(e.actual, e.unit), numFont);
      const wT = measureW(fmtVal(e.target, e.unit), numFont);
      const wR = measureW(formatRemainingCell(e.actual, e.target, e.unit), numFont);
      if (wA > maxActW) maxActW = wA;
      if (wT > maxTgtW) maxTgtW = wT;
      if (wR > maxRankW) maxRankW = wR;
    });

    const colSttW = Math.max(30, maxSttW + 4);
    const colNameW = Math.min(370, Math.max(200, maxNameW));
    const colActW = Math.max(72, maxActW);
    const colTgtW = Math.max(72, maxTgtW);
    const barW = 128;
    const pctValW = 64;
    const colProgW = Math.max(measureW('% DỰ KIẾN HT', headFont), barW + 10 + pctValW);
    const colRankW = Math.max(60, maxRankW);

    const g0 = 12;
    const g1 = 18;
    const g2 = 16;
    const g3 = 18;
    const g4 = 16;

    const tableW = tblPadL + colSttW + g0 + colNameW + g1 + colActW + g2 + colTgtW + g3 + colProgW + g4 + colRankW + tblPadR;
    const W = Math.max(660, tableW + padX * 2);
    const innerW = W - padX * 2;
    const finalColNameW = colNameW + Math.max(0, innerW - tableW);

    const xSttCenter = padX + tblPadL + colSttW / 2;
    const xName = padX + tblPadL + colSttW + g0;
    const xActRight = xName + finalColNameW + g1 + colActW;
    const xTgtRight = xActRight + g2 + colTgtW;
    const xProgLeft = xTgtRight + g3;
    const xProgPctRight = xProgLeft + colProgW;
    const xRankRight = xProgPctRight + g4 + colRankW;

    const wrapWords = (text, font, maxW) => {
      mctx.font = font;
      const words = String(text || '').split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      words.forEach((w) => {
        const test = cur ? `${cur} ${w}` : w;
        if (mctx.measureText(test).width <= maxW || !cur) cur = test;
        else { lines.push(cur); cur = w; }
      });
      if (cur) lines.push(cur);
      return lines;
    };

    const nearList = entries.filter((e) => e.status === 'near');
    const zeroList = entries.filter((e) => e.isZeroMissing || (e.actual || 0) <= 0);
    const footNotes = [];
    if (rec.passCount === entries.length) {
      footNotes.push({ color: '#15803d', text: `🎉 Xuất sắc! Hoàn thành dự kiến 100% toàn bộ ${entries.length} chương trình thi đua.` });
    } else {
      if (nearList.length) {
        const nearTxt = nearList.map((e) => {
          const gapTxt = (Number.isFinite(e.gap) && e.gap > 0) ? ` — thiếu ${fmtVal(e.gap, e.unit)}` : '';
          return `${e.progName} (${fmtPct(e.projPct)}${gapTxt})`;
        }).join('  •  ');
        footNotes.push({ color: '#b45309', text: `⚡ Cận đích dễ kéo (${nearList.length}): ${nearTxt}` });
      }
      if (zeroList.length) {
        footNotes.push({ color: '#dc2626', text: `⚠️ Chưa phát sinh số (${zeroList.length}): ${zeroList.map((e) => e.progName).join(', ')}` });
      }
    }
    const wrappedFoot = footNotes.map((fn) => ({ color: fn.color, lines: wrapWords(fn.text, footFont, innerW - 12) }));
    const footLineH = 19;
    const footerH = wrappedFoot.length
      ? 16 + wrappedFoot.reduce((acc, f) => acc + f.lines.length * footLineH + 5, 0) + 12
      : 20;

    const bannerTop = 18;
    const bannerH = 84;
    const kpiTop = bannerTop + bannerH + 12;
    const kpiH = 58;
    const tblY = kpiTop + kpiH + 12;
    const tableHeadH = 38;
    const rowH = 42;
    const totalRowsH = entries.length * rowH;
    const H = tblY + tableHeadH + totalRowsH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    // Nền tổng thể
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Banner tiêu đề cá nhân
    const cardTone = rec.passCount === entries.length
      ? 'pass'
      : (rec.passCount > 0 || rec.nearCount > 0 ? 'near' : 'miss');
    const grad = ctx.createLinearGradient(padX, bannerTop, W - padX, bannerTop + bannerH);
    if (cardTone === 'pass') {
      grad.addColorStop(0, '#064e3b');
      grad.addColorStop(0.55, '#047857');
      grad.addColorStop(1, '#0284c7');
    } else if (cardTone === 'near') {
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(0.55, '#1e3a8a');
      grad.addColorStop(1, '#0369a1');
    } else {
      grad.addColorStop(0, '#450a0a');
      grad.addColorStop(0.55, '#991b1b');
      grad.addColorStop(1, '#1e3a8a');
    }
    rrect(ctx, padX, bannerTop, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    // Badge mã NV + Tên nhân viên trên Banner
    let bx = padX + 20;
    const titleY = bannerTop + 35;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18.5px ${FONT}`;
    ctx.fillText('🏆', bx, titleY);
    bx += 28;
    if (rec.code) {
      ctx.font = `700 13px ${FONT}`;
      const cw = Math.max(58, Math.ceil(ctx.measureText(rec.code).width) + 16);
      rrect(ctx, bx, bannerTop + 17, cw, 24, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(rec.code, bx + cw / 2, bannerTop + 33);
      ctx.textAlign = 'left';
      bx += cw + 10;
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18.5px ${FONT}`;
    ctx.fillText(rec.name, bx, titleY, Math.max(120, (padX + innerW - 20) - bx));

    const subStr = [
      'THI ĐUA CÁ NHÂN',
      storeCode ? `MÃ ST: ${storeCode}` : '',
      d.capturedAt ? `Chụp lúc ${d.capturedAt}` : ''
    ].filter(Boolean).join('  •  ');
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 12.5px ${FONT}`;
    ctx.fillText(subStr, padX + 20, bannerTop + 64, innerW - 40);

    // 4 thẻ tóm tắt KPI cá nhân
    const kpiGap = 10;
    const kpiCardW = (innerW - kpiGap * 3) / 4;
    const avgToneColor = rec.avgProj >= 100 ? '#15803d' : (rec.avgProj >= 80 ? '#b45309' : '#dc2626');
    const kpiCards = [
      {
        label: 'ĐẠT ĐÍCH (≥100%)',
        val: `${rec.passCount}/${entries.length} CT (${fmtPct(rec.passRate)})`,
        bg: '#f0fdf4',
        border: '#bbf7d0',
        valColor: '#15803d'
      },
      {
        label: 'CẬN ĐÍCH (80–99%)',
        val: `${rec.nearCount} CT`,
        bg: '#fffbeb',
        border: '#fde68a',
        valColor: '#b45309'
      },
      {
        label: 'CHƯA ĐẠT (<80%)',
        val: rec.zeroCount > 0 ? `${rec.missCount} CT (${rec.zeroCount} 0s)` : `${rec.missCount} CT`,
        bg: '#fef2f2',
        border: '#fecaca',
        valColor: '#dc2626'
      },
      {
        label: 'TB % DỰ KIẾN',
        val: fmtPct(rec.avgProj),
        bg: '#ffffff',
        border: '#cbd5e1',
        valColor: avgToneColor
      }
    ];
    kpiCards.forEach((kc, idx) => {
      const kx = padX + idx * (kpiCardW + kpiGap);
      rrect(ctx, kx, kpiTop, kpiCardW, kpiH, 12);
      ctx.fillStyle = kc.bg;
      ctx.fill();
      ctx.strokeStyle = kc.border;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = `700 10.5px ${FONT}`;
      ctx.fillText(kc.label, kx + 12, kpiTop + 21, kpiCardW - 24);

      ctx.fillStyle = kc.valColor;
      ctx.font = `700 15.5px ${FONT}`;
      ctx.fillText(kc.val, kx + 12, kpiTop + 45, kpiCardW - 24);
    });

    // Bảng chi tiết chương trình của nhân viên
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
    ctx.textAlign = 'center';
    ctx.fillText('STT', xSttCenter, tblY + 24);
    ctx.textAlign = 'left';
    ctx.fillText('CHƯƠNG TRÌNH', xName, tblY + 24);
    ctx.textAlign = 'right';
    ctx.fillText('THỰC HIỆN', xActRight, tblY + 24);
    ctx.fillText('TARGET', xTgtRight, tblY + 24);
    ctx.textAlign = 'left';
    ctx.fillText('% DỰ KIẾN HT', xProgLeft, tblY + 24);
    ctx.textAlign = 'right';
    ctx.fillText('CÒN LẠI', xRankRight, tblY + 24);
    ctx.textAlign = 'left';

    let cy = tblY + tableHeadH;
    entries.forEach((e, idx) => {
      const toneColor = e.status === 'pass' ? '#15803d' : (e.status === 'near' ? '#d97706' : '#dc2626');
      if (e.isZeroMissing) {
        ctx.fillStyle = '#fff5f5';
        ctx.fillRect(padX, cy, innerW, rowH);
      } else if (e.star) {
        ctx.fillStyle = '#fffdf2';
        ctx.fillRect(padX, cy, innerW, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(padX, cy, innerW, rowH);
      }

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, cy);
      ctx.lineTo(W - padX, cy);
      ctx.stroke();

      // STT
      ctx.textAlign = 'center';
      ctx.fillStyle = '#475569';
      ctx.font = sttFont;
      ctx.fillText(String(idx + 1), xSttCenter, cy + 26);
      ctx.textAlign = 'left';

      // Biểu tượng ★ / ● + Tên chương trình + Tag DT/SL + Badge 0 số
      ctx.fillStyle = e.star ? '#d97706' : toneColor;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(e.star ? '★' : '●', xName, cy + 26);

      const zeroBadgeW = e.isZeroMissing ? (measureW('0 số', zeroFont) + 14) : 0;
      const rightReserve = 18 + 8 + 26 + (zeroBadgeW ? zeroBadgeW + 6 : 0);
      const nameMaxW = Math.max(90, finalColNameW - rightReserve);
      ctx.fillStyle = e.isZeroMissing ? '#991b1b' : '#0f172a';
      ctx.font = progFont;
      ctx.fillText(e.progName, xName + 18, cy + 26, nameMaxW);

      const drawnNameW = Math.min(nameMaxW, Math.ceil(ctx.measureText(e.progName).width));
      let tagX = xName + 18 + drawnNameW + 8;
      rrect(ctx, tagX, cy + 12, 26, 18, 5);
      ctx.fillStyle = e.unit === 'SL' ? '#e0f2fe' : '#e2e8f0';
      ctx.fill();
      ctx.fillStyle = e.unit === 'SL' ? '#0369a1' : '#334155';
      ctx.font = unitFont;
      ctx.textAlign = 'center';
      ctx.fillText(e.unit, tagX + 13, cy + 24);
      ctx.textAlign = 'left';
      tagX += 32;

      if (e.isZeroMissing) {
        rrect(ctx, tagX, cy + 12, zeroBadgeW, 18, 9);
        ctx.fillStyle = '#fee2e2';
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.font = zeroFont;
        ctx.textAlign = 'center';
        ctx.fillText('0 số', tagX + zeroBadgeW / 2, cy + 24);
        ctx.textAlign = 'left';
      }

      // Thực hiện & Target
      ctx.textAlign = 'right';
      ctx.font = numFont;
      ctx.fillStyle = e.isZeroMissing ? '#dc2626' : '#0f172a';
      ctx.fillText(fmtVal(e.actual, e.unit), xActRight, cy + 26);
      ctx.fillStyle = '#475569';
      ctx.fillText(fmtVal(e.target, e.unit), xTgtRight, cy + 26);

      // Thanh tiến độ lũy kế + % Dự kiến
      const pbx = xProgLeft;
      const pby = cy + 23;
      const pbh = 8;
      rrect(ctx, pbx, pby, barW, pbh, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      const fillRatio = Math.min(1, Math.max(e.isZeroMissing ? 0 : 0.03, ((e.cumPct || 0) / 100)));
      if (fillRatio > 0) {
        rrect(ctx, pbx, pby, Math.round(barW * fillRatio), pbh, 4);
        ctx.fillStyle = toneColor;
        ctx.fill();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = cumFont;
      ctx.fillText(e.cumPct !== null ? fmtPct(e.cumPct) : '—', pbx, pby - 5);

      ctx.textAlign = 'right';
      ctx.fillStyle = toneColor;
      ctx.font = pctFont;
      ctx.fillText(fmtPct(e.projPct), xProgPctRight, cy + 26);

      // Cột Còn lại: âm hiển thị màu đỏ, dương/đạt ẩn
      const remTxt = formatRemainingCell(e.actual, e.target, e.unit);
      if (remTxt) {
        ctx.fillStyle = '#dc2626';
        ctx.font = numFont;
        ctx.fillText(remTxt, xRankRight, cy + 26);
      }
      ctx.textAlign = 'left';

      cy += rowH;
    });

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Ghi chú hành động phía dưới
    if (wrappedFoot.length) {
      let fy = tblY + tblH + 22;
      ctx.font = footFont;
      wrappedFoot.forEach((f) => {
        ctx.fillStyle = f.color;
        f.lines.forEach((ln) => {
          ctx.fillText(ln, padX + 6, fy);
          fy += footLineH;
        });
        fy += 5;
      });
    }

    const nameSlug = stripVn(rec.name || 'nhan-vien').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'nhan-vien';
    const filePrefix = rec.code ? `${rec.code}-${nameSlug}` : nameSlug;
    const fileName = indexNum !== null
      ? `${String(indexNum).padStart(2, '0')}-${filePrefix}.png`
      : `thi-dua-nv-${filePrefix}.png`;
    const dataUrl = canvas.toDataURL('image/png');
    return { rec, fileName, dataUrl };
  }

  async function exportSingleStaffContestPng(staffKey) {
    if (!tdnvState.data || !tdnvState.data.programs.length || !staffKey) return;
    const d = tdnvState.data;
    const stats = computeStats(d);
    const rec = stats.staffMatrix.find((r) => r.key === staffKey);
    if (!rec || !rec.entries || !rec.entries.length) return;

    await preloadStaffContestFonts(`THI ĐUA CÁ NHÂN · ${rec.name} · Đạt ${rec.passCount}/${rec.entries.length} CT · 109.5%`);

    const storeCode = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? ((window.SucKhoeModule.getState() || {}).storeCode || '')
      : '';
    const rendered = renderSingleStaffContestImage(d, rec, storeCode, null);

    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Ảnh Thi Đua Cá Nhân — ${rec.code ? `${rec.code} · ` : ''}${rec.name}`,
        fileName: rendered.fileName,
        dataUrl: rendered.dataUrl
      });
    }
  }

  let batchExportState = { items: [], storeCode: '', downloading: false };

  function ensureBatchExportModal() {
    let modal = document.getElementById('skTdNvBatchModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'skTdNvBatchModal';
    modal.className = 'sk-modal-backdrop sk-tdnv-batch-modal';
    modal.setAttribute('aria-hidden', 'true');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="sk-modal-card sk-tdnv-batch-card">
        <div class="sk-modal-head">
          <h3 id="skTdNvBatchTitle">📦 XUẤT ALL NHÂN VIÊN</h3>
          <button type="button" class="sk-modal-close" id="skTdNvBatchClose" aria-label="Đóng">✕</button>
        </div>
        <div class="sk-tdnv-batch-toolbar">
          <div class="sk-tdnv-batch-hint" id="skTdNvBatchHint">Mỗi nhân viên 1 ảnh PNG sắc nét (UTM Avo Bold · 2x). Tải cả bộ .ZIP, tải từng file PNG hoặc bấm Copy từng ảnh dán Zalo.</div>
          <div class="sk-tdnv-batch-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-primary" id="skTdNvBatchBtnZip">📦 Tải trọn bộ (.ZIP)</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTdNvBatchBtnDownloadAll">⬇️ Tải từng ảnh PNG</button>
          </div>
        </div>
        <div class="sk-modal-body sk-tdnv-batch-body">
          <div class="sk-tdnv-batch-grid" id="skTdNvBatchGrid"></div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    const closeModal = () => {
      batchExportState.downloading = false;
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    };

    const btnClose = document.getElementById('skTdNvBatchClose');
    if (btnClose) btnClose.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        const previewModal = document.getElementById('skPngPreviewModal');
        if (previewModal && previewModal.classList.contains('is-open')) return;
        closeModal();
      }
    });

    const btnZip = document.getElementById('skTdNvBatchBtnZip');
    if (btnZip) {
      btnZip.addEventListener('click', () => {
        const items = batchExportState.items;
        if (!items.length) return;
        try {
          const usedNames = new Set();
          const zipEntries = items.map((it) => {
            let name = it.fileName;
            if (usedNames.has(name)) {
              const dot = name.lastIndexOf('.');
              let suffix = 2;
              while (usedNames.has(`${name.slice(0, dot)}-${suffix}${name.slice(dot)}`)) suffix++;
              name = `${name.slice(0, dot)}-${suffix}${name.slice(dot)}`;
            }
            usedNames.add(name);
            return { name, data: dataUrlToUint8Array(it.dataUrl) };
          });
          const zipBytes = buildStoreZipBytes(zipEntries);
          const stPart = batchExportState.storeCode ? `-ST${batchExportState.storeCode}` : '';
          const zipName = `thi-dua-all-nv${stPart}-${items.length}-anh.zip`;
          triggerBlobDownload(new Blob([zipBytes], { type: 'application/zip' }), zipName);
          showToastMsg(`Đã tải file .ZIP gồm ${items.length} ảnh PNG riêng lẻ (${zipName})!`, 'success');
        } catch (err) {
          showToastMsg('Không thể tạo file .ZIP: ' + (err && err.message ? err.message : err), 'error');
        }
      });
    }

    const btnDlAll = document.getElementById('skTdNvBatchBtnDownloadAll');
    if (btnDlAll) {
      btnDlAll.addEventListener('click', async () => {
        const items = batchExportState.items;
        if (!items.length || batchExportState.downloading) return;
        batchExportState.downloading = true;
        const origLabel = btnDlAll.textContent;
        btnDlAll.disabled = true;
        try {
          for (let i = 0; i < items.length; i++) {
            if (!batchExportState.downloading) break;
            const it = items[i];
            btnDlAll.textContent = `⏳ Đang tải ${i + 1}/${items.length}...`;
            const bytes = dataUrlToUint8Array(it.dataUrl);
            triggerBlobDownload(new Blob([bytes], { type: 'image/png' }), it.fileName);
            if (i < items.length - 1) {
              await new Promise((r) => setTimeout(r, 280));
            }
          }
          if (batchExportState.downloading) {
            showToastMsg(`Đã tải xong toàn bộ ${items.length} file ảnh PNG riêng lẻ!`, 'success');
          }
        } finally {
          batchExportState.downloading = false;
          btnDlAll.disabled = false;
          btnDlAll.textContent = origLabel;
        }
      });
    }

    return modal;
  }

  async function copyStaffBatchItemPng(item, cardEl, btnEl) {
    const bytes = dataUrlToUint8Array(item.dataUrl);
    const blob = new Blob([bytes], { type: 'image/png' });
    const canCopy = Boolean(
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    );
    if (!canCopy) {
      if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
        window.SucKhoeModule.openPngPreview({
          title: `Ảnh Thi Đua Cá Nhân — ${item.rec.code ? `${item.rec.code} · ` : ''}${item.rec.name}`,
          fileName: item.fileName,
          dataUrl: item.dataUrl
        });
      }
      showToastMsg('Nhấn giữ hoặc chuột phải vào ảnh để sao chép dán Zalo!', 'info');
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      if (cardEl) cardEl.classList.add('is-copied');
      if (btnEl) {
        btnEl.classList.add('is-copied');
        btnEl.textContent = '✅ Đã copy';
      }
      showToastMsg(`Đã copy ảnh ${item.rec.name} — dán vào Zalo ngay!`, 'success');
    } catch (err) {
      if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
        window.SucKhoeModule.openPngPreview({
          title: `Ảnh Thi Đua Cá Nhân — ${item.rec.code ? `${item.rec.code} · ` : ''}${item.rec.name}`,
          fileName: item.fileName,
          dataUrl: item.dataUrl
        });
      }
      showToastMsg('Trình duyệt không cho copy tự động — hãy nhấn giữ / chuột phải vào ảnh để sao chép.', 'info');
    }
  }

  async function exportAllStaffContestPngs(limitKeys = null) {
    if (!tdnvState.data || !tdnvState.data.programs.length) return;
    const d = tdnvState.data;
    const stats = computeStats(d);
    let list = stats.staffMatrix.filter((r) => r && r.entries && r.entries.length);
    if (Array.isArray(limitKeys) && limitKeys.length) {
      const keySet = new Set(limitKeys);
      list = list.filter((r) => keySet.has(r.key));
    }
    if (!list.length) {
      showToastMsg('Chưa có nhân viên nào có chi tiết thi đua để xuất ảnh.', 'info');
      return;
    }

    const triggerBtn = document.getElementById('skTdNvBtnExportAllStaff');
    const origBtnHtml = triggerBtn ? triggerBtn.innerHTML : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = `⏳ Đang tạo ${list.length} ảnh...`;
    }

    try {
      const sampleNames = list.slice(0, 5).map((r) => r.name).join(' · ');
      await preloadStaffContestFonts(`THI ĐUA CÁ NHÂN · ${sampleNames} · Đạt 3/3 CT · 109.5%`);

      const storeCode = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
        ? ((window.SucKhoeModule.getState() || {}).storeCode || '')
        : '';

      const items = [];
      for (let i = 0; i < list.length; i++) {
        items.push(renderSingleStaffContestImage(d, list[i], storeCode, i + 1));
      }

      batchExportState = { items, storeCode, downloading: false };

      const modal = ensureBatchExportModal();
      const titleEl = document.getElementById('skTdNvBatchTitle');
      const btnZip = document.getElementById('skTdNvBatchBtnZip');
      const btnDlAll = document.getElementById('skTdNvBatchBtnDownloadAll');
      const gridEl = document.getElementById('skTdNvBatchGrid');

      if (titleEl) {
        titleEl.textContent = `📦 XUẤT ALL NHÂN VIÊN · ${items.length} HÌNH RIÊNG LẺ${storeCode ? ` (ST ${storeCode})` : ''}`;
      }
      if (btnZip) btnZip.textContent = `📦 Tải trọn bộ (.ZIP · ${items.length} ảnh)`;
      if (btnDlAll) {
        btnDlAll.disabled = false;
        btnDlAll.textContent = `⬇️ Tải từng ảnh PNG (${items.length} file)`;
      }

      if (gridEl) {
        gridEl.innerHTML = items.map((it, idx) => {
          const rec = it.rec;
          const cardTone = rec.passCount === rec.entries.length
            ? 'is-pass'
            : (rec.passCount > 0 || rec.nearCount > 0 ? 'is-near' : 'is-miss');
          return `
            <article class="sk-tdnv-batch-item ${cardTone}" data-batch-idx="${idx}">
              <div class="sk-tdnv-batch-item-head">
                <div class="sk-tdnv-batch-ident">
                  <span class="sk-tdnv-batch-num">#${String(idx + 1).padStart(2, '0')}</span>
                  ${rec.code ? `<span class="sk-nv-code-pill">${esc(rec.code)}</span>` : ''}
                  <strong class="sk-tdnv-batch-name">${esc(rec.name)}</strong>
                </div>
                <span class="sk-nv-ht-pill ${cardTone}">Đạt ${rec.passCount}/${rec.entries.length} CT</span>
              </div>
              <button type="button" class="sk-tdnv-batch-thumb-btn" data-batch-preview="${idx}" title="Bấm xem ảnh kích thước lớn">
                <img class="sk-tdnv-batch-thumb" src="${it.dataUrl}" alt="${esc(rec.name)}" loading="lazy">
              </button>
              <div class="sk-tdnv-batch-item-foot">
                <button type="button" class="sk-btn sk-btn-sm sk-btn-paste sk-tdnv-batch-copy-btn" data-batch-copy="${idx}">📋 Copy ảnh</button>
                <button type="button" class="sk-btn sk-btn-sm sk-tdnv-batch-dl-btn" data-batch-dl="${idx}">⬇️ Tải PNG</button>
              </div>
            </article>`;
        }).join('');

        gridEl.querySelectorAll('[data-batch-preview]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-batch-preview'));
            const it = batchExportState.items[idx];
            if (!it) return;
            if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
              window.SucKhoeModule.openPngPreview({
                title: `Ảnh Thi Đua Cá Nhân — ${it.rec.code ? `${it.rec.code} · ` : ''}${it.rec.name}`,
                fileName: it.fileName,
                dataUrl: it.dataUrl
              });
            }
          });
        });

        gridEl.querySelectorAll('[data-batch-copy]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-batch-copy'));
            const it = batchExportState.items[idx];
            if (!it) return;
            const cardEl = btn.closest('.sk-tdnv-batch-item');
            copyStaffBatchItemPng(it, cardEl, btn);
          });
        });

        gridEl.querySelectorAll('[data-batch-dl]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-batch-dl'));
            const it = batchExportState.items[idx];
            if (!it) return;
            const bytes = dataUrlToUint8Array(it.dataUrl);
            triggerBlobDownload(new Blob([bytes], { type: 'image/png' }), it.fileName);
            showToastMsg(`Đã tải ${it.fileName}!`, 'success');
          });
        });
      }

      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.innerHTML = origBtnHtml;
      }
    }
  }

  // ---------------- DỮ LIỆU MẪU CHUẨN BÁO CÁO THI ĐUA NHÂN VIÊN ----------------
  const SK_SAMPLE_STAFF_CONTEST = {
    title: 'BC THI ĐUA NHÂN VIÊN · THÁNG 12/2026 · LŨY KẾ',
    storePath: 'ĐML_CMA_LVL - 155A Nguyễn Tất Thành',
    capturedAt: '12:24 27/12/2026',
    updatedAt: Date.now(),
    sourceMode: 'sample',
    analysisMeta: { imageCount: 2, stitchedCount: 4, dedupCount: 2, analyzedAt: Date.now() },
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
      },
      { name: 'T12 - Bảo hiểm tổng', unit: 'DT', star: false, actual: 759.16, target: 964.29, cumPct: 78.7, projPct: 92.6, storeRank: '—', staff: [] },
      { name: 'T12 - Tablet & Điện thoại Android', unit: 'DT', star: false, actual: 664.15, target: 861.15, cumPct: 77.1, projPct: 90.7, storeRank: '—', staff: [] }
    ]
  };

  function bindEvents() {
    if (tdnvState.initialized) return;
    tdnvState.initialized = true;

    const fileInp = document.getElementById('skTdNvInputFile');
    const btnPick = document.getElementById('skTdNvBtnPickImg');
    const btnPaste = document.getElementById('skTdNvBtnPasteImg');
    const btnAddMore = document.getElementById('skTdNvQueueAddMore');
    const btnPasteMore = document.getElementById('skTdNvQueuePasteMore');
    const btnClearQueue = document.getElementById('skTdNvQueueClear');
    const btnAnalyzeBatch = document.getElementById('skTdNvBtnAnalyzeBatch');
    const catcher = document.getElementById('skTdNvPasteCatcher');
    const closeBtn = document.getElementById('skTdNvPasteCatcherClose');
    const editable = document.getElementById('skTdNvPasteEditable');
    const uploadCard = document.getElementById('skTdNvUploadCard');

    if (btnPick && fileInp) btnPick.addEventListener('click', () => fileInp.click());
    if (btnAddMore && fileInp) btnAddMore.addEventListener('click', () => fileInp.click());
    if (fileInp) {
      fileInp.addEventListener('change', async (e) => {
        const files = Array.from((e.target && e.target.files) || []);
        if (files.length) await enqueueImageFiles(files, 'Tệp ảnh');
        fileInp.value = '';
      });
    }

    if (btnClearQueue) {
      btnClearQueue.addEventListener('click', () => {
        if (tdnvState.scanning) return;
        tdnvState.queue = [];
        renderQueueUi();
        showToastMsg('Đã xóa khay hàng đợi ảnh.', 'info');
      });
    }

    if (btnAnalyzeBatch) {
      btnAnalyzeBatch.addEventListener('click', () => analyzeQueuedImages(false));
    }

    const clipUtils = window.SucKhoeNhanVienModule && window.SucKhoeNhanVienModule.clipboardUtils;
    if (clipUtils && typeof clipUtils.bindPasteImageControl === 'function') {
      tdnvPasteCtrl = clipUtils.bindPasteImageControl({
        buttons: [btnPaste, btnPasteMore],
        catcher,
        closeBtn,
        editable,
        uploadCard,
        notify: showToastMsg,
        receivedMsg: '',
        onImages: async (files) => {
          await enqueueImageFiles(files, 'Ảnh dán');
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
        if (files.length) await enqueueImageFiles(files, 'Ảnh kéo thả');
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
    mergeContestDataSmart,
    enqueueImageFiles,
    analyzeQueuedImages,
    analyzeStaffContestCanvas,
    analyzeStaffContestFile,
    exportStaffContestPng,
    exportSingleStaffContestPng,
    exportAllStaffContestPngs,
    copyZalo,
    computeStats,
    getQueueCount: () => tdnvState.queue.length,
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
      tdnvState.queue = [];
      tdnvState.expandedKeys = {};
      tdnvState.lastExpandedKey = '';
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
