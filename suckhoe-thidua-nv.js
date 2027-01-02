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
    queueCollapsed: false,
    viewMode: 'program', // 'program' | 'staff'
    matrixCollapsed: false,
    matrixSortKey: 'dat', // 'dat' | 'rate' | 'name' | 'code' | 'prog:<key>'
    matrixSortDir: 'desc', // 'asc' | 'desc'
    filter: 'expanded', // 'expanded' | 'all' | 'star' | 'pass' | 'near' | 'miss'
    search: '',
    showZeroStaff: true,
    expandedKeys: {}, // { normName: boolean }
    expandedStaffKeys: {}, // { staffKey: boolean }
    lastExpandedKey: '',
    pendingOrphans: [], // Các nhóm dòng NV mồ côi chờ ghép khi ảnh đến ngược thứ tự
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
    } else if (/^[+-]?\d{1,3}([.,]\d{3})+[.,]\d{1,2}$/.test(s)) {
      // Sửa lỗi OCR đọc dấu phẩy hàng nghìn thành dấu chấm (VD: "1.234.8" -> "1234.8", "30.467.2" -> "30467.2")
      const lastSep = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
      const intPart = s.slice(0, lastSep).replace(/[.,]/g, '');
      const decPart = s.slice(lastSep + 1);
      s = `${intPart}.${decPart}`;
    } else if (/^[+-]?\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function parsePercentNum(raw) {
    if (raw === null || raw === undefined) return null;
    const s = String(raw).trim();
    if (!s) return null;
    // Hỗ trợ đầy đủ số có dấu phẩy/chấm hàng nghìn như "1,234.8%", "1.234.8%", "30,467.2%", "1,111%"
    const pctTokens = s.match(/[+-]?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?(?=\s*%)|[+-]?\d+(?:[.,]\d+)?(?=\s*%)/g);
    if (pctTokens && pctTokens.length >= 2) {
      return parseNum(pctTokens[pctTokens.length - 1]);
    }
    if (pctTokens && pctTokens.length === 1) {
      return parseNum(pctTokens[0]);
    }
    const numTokens = s.match(/[+-]?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|[+-]?\d+(?:[.,]\d+)?/g);
    if (numTokens && numTokens.length >= 2) {
      return parseNum(numTokens[numTokens.length - 1]);
    }
    if (numTokens && numTokens.length === 1) {
      return parseNum(numTokens[0]);
    }
    return parseNum(s);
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

  const CANONICAL_CONTEST_PROGRAMS = [
    { name: 'CE Samsung', unit: 'DT', match: (k, c) => c.includes('cesamsung') || (k.includes('ce') && k.includes('samsung')) },
    { name: 'Điện thoại OPPO', unit: 'DT', match: (k, c) => k.includes('oppo') },
    { name: 'Tivi TCL', unit: 'DT', match: (k, c) => k.includes('tcl') },
    { name: 'Bảo hiểm 1 đổi 1 FE', unit: 'DT', match: (k, c) => (k.includes('bao') || k.includes('hiem')) && (c.includes('1doi1') || c.includes('1d6i1') || (k.includes('doi') && k.includes('fe')) || c.includes('1fe')) },
    { name: 'Bảo hiểm NCC', unit: 'DT', match: (k, c) => (k.includes('bao') || k.includes('hiem')) && k.includes('ncc') },
    { name: 'Bảo hiểm tổng', unit: 'DT', match: (k, c) => (k.includes('bao') || k.includes('hiem')) && k.includes('tong') },
    { name: 'Điện thoại Vivo & Realme', unit: 'DT', match: (k, c) => (k.includes('vivo') || /\bv[i1l]vo\b/.test(k)) && (k.includes('realme') || /\brea[l1i]m[ec]\b/.test(k)) },
    { name: 'Điện thoại realme', unit: 'DT', match: (k, c) => (k.includes('realme') || /\brea[l1i]m[ec]\b/.test(k)) && !(k.includes('vivo') || /\bv[i1l]vo\b/.test(k)) },
    { name: 'Điện thoại vivo', unit: 'DT', match: (k, c) => (k.includes('vivo') || /\bv[i1l]vo\b/.test(k)) && !(k.includes('realme') || /\brea[l1i]m[ec]\b/.test(k)) },
    { name: 'Trả chậm Home Credit', unit: 'DT', match: (k, c) => k.includes('home') && (k.includes('credit') || k.includes('cred')) },
    { name: 'Trả chậm FE, Shinhan, MC, TPBank', unit: 'DT', match: (k, c) => (k.includes('shinhan') || k.includes('shinan') || (!k.includes('vpbank') && !k.includes('mo the') && k.includes('tpbank') && (k.includes('fe') || k.includes('mc') || k.includes('tra') || k.includes('cham')))) },
    { name: 'Trả chậm (Không tính HC) & Ví trả sau', unit: 'DT', match: (k, c) => (k.includes('tra cham') && (k.includes('khong') || k.includes('hc') || k.includes('vi') || c.includes('vitra'))) || c.includes('khongtinhhc') },
    { name: 'Ví trả sau', unit: 'DT', match: (k, c) => c === 'vitrasau' || (k.includes('vi') && k.includes('tra') && k.includes('sau')) },
    { name: 'Mở thẻ tín dụng VPBank, TPBank', unit: 'SL', match: (k, c) => (k.includes('vpbank') || (k.includes('the') && (k.includes('tin') || k.includes('dung')) && k.includes('tpbank'))) },
    { name: 'Vay tiền mặt & Mở thẻ', unit: 'DT', match: (k, c) => k.includes('vay') && k.includes('mo the') },
    { name: 'Vay tiền mặt', unit: 'DT', match: (k, c) => k.includes('vay') && k.includes('tien mat') && !k.includes('mo the') },
    { name: 'Nạp rút tiền', unit: 'SL', match: (k, c) => c.includes('napruttien') || c.includes('naprat') || (k.includes('nap') && (k.includes('rut') || /r[au]t\s*t/.test(k))) },
    { name: 'Sim + VAS', unit: 'DT', match: (k, c) => (k.includes('sim') && (k.includes('vas') || k.includes('va5') || k.includes('va8') || k.includes('vs'))) || c.includes('simvas') },
    { name: 'SIM', unit: 'SL', match: (k, c) => /^s[i1l]m(?:\s+(?:st|sl|s1|si|8t|8l))?$/.test(k) || /^5[i1l]m$/.test(c) || c === 'sim' || c === 'simst' || c === 'sim8t' },
    { name: 'VAS', unit: 'SL', match: (k, c) => /^v[ao]s(?:\s+(?:st|sl|s1|si|8t|8l))?$/.test(k) || c === 'vas' },
    { name: 'Tủ lạnh đặc quyền', unit: 'DT', match: (k, c) => (k.includes('tu lanh') || c.includes('tulanh')) && (k.includes('dac quyen') || c.includes('dacquyen')) },
    { name: 'Tủ đông, Tủ mát Sanaky', unit: 'DT', match: (k, c) => k.includes('sanaky') || ((k.includes('tu dong') || c.includes('tudong')) && (k.includes('tu mat') || c.includes('tumat')) && !k.includes('tu lanh')) },
    { name: 'Tủ lạnh, Tủ đông, Tủ mát', unit: 'DT', match: (k, c) => k.includes('tu lanh') && (k.includes('tu dong') || k.includes('tu mat')) },
    { name: 'Máy giặt đặc quyền', unit: 'DT', match: (k, c) => (k.includes('may giat') || c.includes('maygiat')) && (k.includes('dac quyen') || c.includes('dacquyen')) },
    { name: 'Máy giặt, Máy sấy, Máy rửa chén', unit: 'DT', match: (k, c) => (k.includes('may giat') && (k.includes('say') || k.includes('rua') || k.includes('chen'))) || c.includes('maygiatmaysay') },
    { name: 'Máy sấy, Máy rửa chén', unit: 'DT', match: (k, c) => !k.includes('may giat') && (k.includes('may say') || c.includes('maysay') || k.includes('mav sav') || c.includes('mavsav') || (k.includes('say') && k.includes('rua'))) && (k.includes('rua') || k.includes('chen')) },
    { name: 'Máy nước nóng', unit: 'DT', match: (k, c) => (k.includes('nuoc nong') || c.includes('nuocnong')) },
    { name: 'Nồi cơm, Nồi chiên', unit: 'DT', match: (k, c) => (k.includes('noi com') || c.includes('noicom')) && (k.includes('chien') || k.includes('noi')) },
    { name: 'Gia dụng chung', unit: 'DT', match: (k, c) => (k.includes('gia dung') || c.includes('giadung')) && k.includes('chung') },
    { name: 'Phụ kiện - Đồng hồ', unit: 'DT', match: (k, c) => (k.includes('phu kien') || c.includes('phukien')) && (k.includes('dong') || k.includes('pong') || k.includes('hd') || k.includes('ho')) },
    { name: 'Đồng hồ & Smartwatch', unit: 'DT', match: (k, c) => !k.includes('phu kien') && (k.includes('smartwatch') || c.includes('smartwat') || ((k.includes('dong') || k.includes('ho')) && (k.includes('smart') || k.includes('watch')))) },
    { name: 'Tablet & Điện thoại Android', unit: 'DT', match: (k, c) => (k.includes('tablet') && k.includes('android')) || (k.includes('android') && (k.includes('dien thoai') || k.includes('tab'))) },
    { name: 'Tai nghe', unit: 'DT', match: (k, c) => c === 'tainghe' || /^tai\s*nghe$/.test(k) },
    { name: 'Camera', unit: 'DT', match: (k, c) => c === 'camera' || /^camera$/.test(k) },
    { name: 'Sạc dự phòng', unit: 'DT', match: (k, c) => c.includes('sacduphong') || (k.includes('sac') && k.includes('du') && k.includes('phong')) },
    { name: 'Đèn NLMT', unit: 'DT', flexibleUnit: true, match: (k, c) => k.includes('nlmt') || c.includes('dennlmt') },
    { name: 'Máy lọc nước', unit: 'DT', match: (k, c) => (k.includes('may') && k.includes('loc') && (k.includes('nuoc') || k.includes('nuec') || k.includes('nuo'))) || c.includes('maylocnu') },
    { name: 'Hút bụi / Máy Lọc KK / Hút Ẩm / Tạo Ẩm', unit: 'DT', match: (k, c) => k.includes('hut bui') || (k.includes('loc kk') && (k.includes('hut am') || k.includes('tao am'))) },
    { name: 'Máy Lạnh', unit: 'SL', match: (k, c) => /^may\s*lanh$/.test(k) || c === 'maylanh' },
    { name: 'Điện tử', unit: 'DT', match: (k, c) => /^dien\s*tu$/.test(k) || c === 'dientu' },
    { name: 'Laptop', unit: 'DT', match: (k, c) => /^laptop$/.test(k) || c === 'laptop' },
    { name: 'Loa', unit: 'DT', match: (k, c) => /^loa$/.test(k) || c === 'loa' }
  ];

  function isStoreSubtotalName(rawName) {
    const s = String(rawName || '').trim();
    if (!s) return false;
    // Khớp mã siêu thị dạng ĐML_CMA_LVL, ĐMS3_CMA_VMY, bML_CMA_LVL, DMX_HCM_Q1, TGDD_... (kể cả khi OCR đọc nhầm Đ -> b/D/0/O/8/I)
    if (/(?:[ĐDbB0O8I1]M[LXSM]\d?|TGDD?|TZ|BHX)_[A-Z0-9_]{2,}/i.test(s)) return true;
    if (/\b[A-Za-zĐđ0-9]{2,5}_[A-Za-z0-9]{2,5}_[A-Za-z0-9]{2,5}\b/.test(s)) return true;
    const norm = stripVn(s);
    if (/\b\d{1,4}[a-z]?\s+nguyen\s+t[a-z]{1,3}\s+thanh\b/i.test(norm)) return true;
    return false;
  }

  function lookupStoreContestProgramByNumbers(actual, target) {
    if (!Number.isFinite(actual) || !Number.isFinite(target) || target <= 0) return null;
    try {
      const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
      const tdData = (tdMod && typeof tdMod.getContest === 'function')
        ? tdMod.getContest('cumulative')
        : ((tdMod && typeof tdMod.getData === 'function') ? tdMod.getData() : null);
      const items = (tdData && Array.isArray(tdData.items)) ? tdData.items : [];
      const matches = items.filter((it) =>
        it && Number.isFinite(it.actual) && Number.isFinite(it.target) &&
        Math.abs(it.actual - actual) <= 0.05 && Math.abs(it.target - target) <= 0.05
      );
      if (matches.length === 1) {
        const cleaned = cleanProgramNameAndUnit(matches[0].name, matches[0].unit);
        return { name: cleaned.name, unit: cleaned.unit || matches[0].unit || 'DT' };
      }
    } catch (e) { }
    return null;
  }

  function lookupStoreContestProgramByTarget(targetVal, actualVal, groupId = '') {
    if (!Number.isFinite(targetVal) || targetVal <= 0) return null;
    try {
      const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
      const tdData = (tdMod && typeof tdMod.getContest === 'function')
        ? tdMod.getContest('cumulative')
        : ((tdMod && typeof tdMod.getData === 'function') ? tdMod.getData() : null);
      const items = (tdData && Array.isArray(tdData.items)) ? tdData.items : [];
      if (!items.length) return null;
      const tol = Math.max(0.25, targetVal * 0.015);
      let cands = items.filter((it) => it && Number.isFinite(it.target) && it.target > 0 && Math.abs(it.target - targetVal) <= tol);
      if (cands.length > 1 && groupId) {
        const byGrp = cands.filter((it) => {
          const g = normalizeGroupId(it.group || '') || classifyContestGroupStrict(it.name);
          return g === groupId;
        });
        if (byGrp.length) cands = byGrp;
      }
      if (cands.length > 1 && Number.isFinite(actualVal)) {
        const byAct = cands.filter((it) => Number.isFinite(it.actual) && Math.abs(it.actual - actualVal) <= Math.max(0.15, Math.abs(actualVal) * 0.05));
        if (byAct.length) cands = byAct;
      }
      if (cands.length === 1) {
        const cleaned = cleanProgramNameAndUnit(cands[0].name, cands[0].unit);
        return { name: cleaned.name, unit: cleaned.unit || cands[0].unit || 'DT', star: Boolean(cands[0].star) };
      }
    } catch (e) { }
    return null;
  }

  function splitCodeAndName(rawStr) {
    const cleaned = String(rawStr || '')
      .replace(/^[+\-–—•*·★☆■□|\/\\<>?@#()\[\]{}⊖⊕\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim();
    // Dạng mới trong bảng 6 cột: "Giang Như Ý id: 266798" hoặc "Giang Như Ý ID 266798"
    const trailingId = cleaned.match(/^(.+?)\s+(?:id|m[aã]\s*nv)\s*[:.\-–—]?\s*(\d{3,8})\s*$/i);
    if (trailingId && trailingId[1].trim().length >= 2) {
      return { code: trailingId[2].trim(), name: trailingId[1].trim() };
    }
    const m = cleaned.match(/^(\d{3,8})\s*[-–—:·•|\/]\s*(.+)$/);
    if (m) return { code: m[1].trim(), name: m[2].trim() };
    const m2 = cleaned.match(/^(\d{3,8})\s+([A-Za-zÀ-ỹĐđ].+)$/);
    if (m2) return { code: m2[1].trim(), name: m2[2].trim() };
    return { code: '', name: cleaned };
  }

  function cleanProgramNameAndUnit(rawName, existingUnit = '') {
    let s = String(rawName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    s = s.replace(/^(?:[+\-_*•★☆■□·.#®@©<>?\/\\|()\[\]{}⊖⊕]+\s*|(?:<7\??|S7|57|87|WW)\s+)+/i, '').trim();
    s = s.replace(/^[+\-–—_*•★☆■□·.#®@©<>?\/\\|()\[\]{}⊖⊕\s]+/, '').trim();

    let monthPrefix = '';
    const mPref = s.match(/^(T[0O]{0,2}\d{1,2})\s*[-–—:]?\s*(.+)$/i);
    if (mPref && mPref[2] && mPref[2].trim().length >= 2) {
      const mNum = parseInt(mPref[1].slice(1).replace(/[Oo]/g, '0'), 10);
      if (Number.isFinite(mNum) && mNum >= 1 && mNum <= 12) {
        monthPrefix = `T${String(mNum).padStart(2, '0')}`;
        s = mPref[2].trim();
      }
    }

    let unit = String(existingUnit || '').toUpperCase() === 'SL' ? 'SL' : 'DT';
    let hasExplicitUnit = false;
    const parenUnitMatch = s.match(/(?:\(|\[)\s*(DT|SL|0T|OT|D1|S1|5L|8T|8L)(?:r|i|I|1|l)?\s*(?:\)|\])?\s*$/i);
    if (parenUnitMatch) {
      const uRaw = parenUnitMatch[1].toUpperCase();
      unit = (uRaw === 'SL' || uRaw === 'S1' || uRaw === '5L' || uRaw === '8T' || uRaw === '8L') ? 'SL' : 'DT';
      hasExplicitUnit = true;
      s = s.slice(0, parenUnitMatch.index).trim();
    } else {
      const unitMatch = s.match(/\b(DT|SL)(?:r|i|I|1|l|\)|\])?\s*$/i);
      if (unitMatch) {
        unit = unitMatch[1].toUpperCase();
        hasExplicitUnit = true;
        s = s.slice(0, unitMatch.index).trim();
      } else if (/\bSL\b/.test(s) || /\b(?:si|s1|5l|st|8t|8l)\s*$/i.test(s)) {
        unit = 'SL';
        hasExplicitUnit = true;
        s = s.replace(/\b(?:SL|si|s1|5l|st|8t|8l)\b\s*$/i, '').replace(/\bSL\b/g, '').trim();
      } else {
        for (let pass = 0; pass < 3; pass++) {
          const next = s
            .replace(/(?:\s+|\.)(?:[°©®][a-zA-Z0-9]{0,2}|[DdPp][pbo0°r]{0,2}[iïĩ7]|p[iïĩ]|DT|DTr|DTi|oT|ot|0T|or|br|0r|DI|D1|pr|opr|bot|Dpr|DporT|Dpor|Dpot|porT|DprT|DpT|DorT|Dor|ort|b1|Dr|pt|bt|pT)\s*$/i, '')
            .replace(/(?:\s+|\.)D[pbo0r]{1,3}[tT1I]\s*$/i, '')
            .trim();
          if (next === s) break;
          hasExplicitUnit = true;
          s = next;
        }
      }
    }
    s = s.replace(/[.,\s]+$/, '').replace(/\s{2,}/g, ' ').trim();

    const key = stripVn(s).replace(/[^a-z0-9]+/g, ' ').trim();
    const compact = key.replace(/\s+/g, '');
    const matched = CANONICAL_CONTEST_PROGRAMS.find((entry) => entry.match(key, compact));
    if (matched) {
      s = matched.name;
      if (!matched.flexibleUnit) {
        if (!existingUnit && !hasExplicitUnit) unit = matched.unit;
        else if (matched.unit === 'SL') unit = 'SL';
      } else if (!existingUnit && !hasExplicitUnit) {
        unit = matched.unit;
      }
    } else {
      s = s
        .replace(/\bTủ\s+dong\b/gi, 'Tủ đông')
        .replace(/\bTủ\s+mat\b/gi, 'Tủ mát')
        .replace(/\bMay\s+loc\s+nu[eéôo]c\b/gi, 'Máy lọc nước')
        .replace(/\bMay\s+lanh\b/gi, 'Máy Lạnh')
        .replace(/\bBao\s+hiem\b/gi, 'Bảo hiểm')
        .replace(/\bTra\s+cham\b/gi, 'Trả chậm')
        .replace(/\bH[uú]t\s+Am\b/gi, 'Hút Ẩm')
        .replace(/\(\s*Tao\s+Am\b/gi, '/ Tạo Ẩm')
        .replace(/\bTao\s+Am\b/gi, 'Tạo Ẩm')
        .replace(/\bVi\s*tra\s*sau\b/gi, 'Ví trả sau')
        .replace(/\bĐồng\s+hd\b/gi, 'Đồng hồ')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }

    const finalName = monthPrefix ? `${monthPrefix} - ${s}` : s;
    return { name: finalName, unit, isCanonical: Boolean(matched), hasExplicitUnit };
  }

  function stripMonthPrefixKey(name) {
    return normProgKey(String(name || '').replace(/^\s*T\d{1,2}\s*[-–—:]?\s*/i, ''));
  }

  function diceSimilarity(a, b) {
    const sa = String(a || '').replace(/\s+/g, '');
    const sb = String(b || '').replace(/\s+/g, '');
    if (!sa || !sb) return 0;
    if (sa === sb) return 1;
    if (sa.length < 2 || sb.length < 2) return 0;
    const bigrams = new Map();
    for (let i = 0; i < sa.length - 1; i++) {
      const bg = sa.slice(i, i + 2);
      bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
    }
    let inter = 0;
    for (let i = 0; i < sb.length - 1; i++) {
      const bg = sb.slice(i, i + 2);
      const cnt = bigrams.get(bg) || 0;
      if (cnt > 0) {
        inter++;
        bigrams.set(bg, cnt - 1);
      }
    }
    return (2 * inter) / ((sa.length - 1) + (sb.length - 1));
  }

  function findMatchingProgramKey(byKey, np) {
    const exactKey = np.key || normProgKey(np.name);
    if (byKey.has(exactKey)) return exactKey;

    const npBase = stripMonthPrefixKey(np.name);
    if (!npBase) return exactKey;
    const npClean = cleanProgramNameAndUnit(np.name, np.unit || '');
    const npGid = normalizeGroupId(np.groupId || np.group || '');

    let bestKey = null;
    let bestScore = 0;
    for (const [ek, ep] of byKey.entries()) {
      const epBase = stripMonthPrefixKey(ep.name);
      if (!epBase) continue;
      if (epBase === npBase) return ek;
      // Không bao giờ gộp nhầm 2 chương trình chuẩn khác nhau (VD: Điện thoại realme vs Điện thoại vivo, Bảo hiểm NCC vs Bảo hiểm tổng)
      const epClean = cleanProgramNameAndUnit(ep.name, ep.unit || '');
      if (npClean.isCanonical && epClean.isCanonical) continue;
      const epGid = normalizeGroupId(ep.groupId || ep.group || '');
      if (npGid && epGid && npGid !== epGid) continue;

      const sim = diceSimilarity(npBase, epBase);
      const sameUnit = !ep.unit || !np.unit || ep.unit === np.unit;
      const tgtCompat = (
        !Number.isFinite(ep.target) || !Number.isFinite(np.target) || ep.target <= 0 || np.target <= 0 ||
        Math.abs(ep.target - np.target) <= Math.max(0.5, Math.max(ep.target, np.target) * 0.05)
      );
      if (sameUnit && tgtCompat && sim >= 0.88 && sim > bestScore) {
        bestScore = sim;
        bestKey = ek;
      }
    }
    return bestKey || exactKey;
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
    // Loại bỏ mảnh tên 1 từ không có mã NV sinh ra do tên NV bọc 2 dòng (VD: "Duyên" tách khỏi "Nguyễn Thị Bích")
    if (!code && name.trim().split(/\s+/).filter(Boolean).length < 2) return null;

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
    const keyByNormName = new Map();
    let dedupCount = 0;

    const qualityScore = (st) => {
      let sc = 0;
      if (st.code) sc += 3;
      if (Number.isFinite(st.actual)) sc += 3;
      if (Number.isFinite(st.target) && st.target > 0) sc += 2;
      if (Number.isFinite(st.projPct)) sc += 2;
      // Không cộng điểm cho rank cũ ("1 (ST)") vì ảnh ma trận mới sinh rank='—',
      // tránh dữ liệu tháng cũ có rank ghi đè mất dữ liệu tháng mới!
      return sc;
    };

    const mergeStaffPair = (prev, nextSt) => {
      const winner = qualityScore(nextSt) >= qualityScore(prev) ? nextSt : prev;
      const loser = winner === nextSt ? prev : nextSt;
      return normalizeStaffRow({
        ...loser,
        ...winner,
        code: winner.code || loser.code,
        name: (winner.name && !/^NV\s+\d+$/.test(winner.name)) ? winner.name : (loser.name || winner.name),
        role: winner.role || loser.role,
        actual: Number.isFinite(winner.actual) ? winner.actual : loser.actual,
        target: Number.isFinite(winner.target) ? winner.target : loser.target,
        cumPct: Number.isFinite(winner.cumPct) ? winner.cumPct : loser.cumPct,
        projPct: Number.isFinite(winner.projPct) ? winner.projPct : loser.projPct,
        rank: parseRankNum(winner.rank) !== null ? winner.rank : loser.rank
      }, unit) || winner;
    };

    (staffList || []).forEach((raw) => {
      const st = normalizeStaffRow(raw, unit);
      if (!st) return;
      const k = staffUniqueKey(st);
      const nKey = stripVn(st.name).replace(/[^a-z0-9]+/g, ' ').trim();

      let existingKey = byKey.has(k) ? k : null;
      if (!existingKey && nKey && nKey.length >= 4 && !/^nv \d+$/.test(nKey) && keyByNormName.has(nKey)) {
        const candKey = keyByNormName.get(nKey);
        const cand = byKey.get(candKey);
        // Gộp trùng cùng nhân viên nếu 1 trong 2 ảnh đọc rớt mã NV (hoặc mã trùng nhau)
        if (cand && (!cand.code || !st.code || normCodeKey(cand.code) === normCodeKey(st.code))) {
          existingKey = candKey;
        }
      }

      if (existingKey) {
        dedupCount++;
        const merged = mergeStaffPair(byKey.get(existingKey), st);
        const newKey = staffUniqueKey(merged);
        if (newKey !== existingKey) byKey.delete(existingKey);
        byKey.set(newKey, merged);
        if (nKey && nKey.length >= 4) keyByNormName.set(nKey, newKey);
      } else {
        byKey.set(k, st);
        if (nKey && nKey.length >= 4) keyByNormName.set(nKey, k);
      }
    });

    const sorted = Array.from(byKey.values()).sort((a, b) => {
      const ra = parseRankNum(a.rank);
      const rb = parseRankNum(b.rank);
      if (ra !== null && rb !== null && ra !== rb) return ra - rb;
      const pa = Number.isFinite(a.projPct) ? a.projPct : -999999;
      const pb = Number.isFinite(b.projPct) ? b.projPct : -999999;
      if (pb !== pa) return pb - pa;
      return (b.actual ?? -999999) - (a.actual ?? -999999);
    });

    sorted.forEach((st, idx) => {
      if (!st.rank || st.rank === '—') {
        st.rank = Number.isFinite(st.projPct) ? `${idx + 1} (ST)` : '—';
      }
    });

    return { staff: sorted, dedupCount };
  }

  function normalizeGroupId(rawGrp) {
    const s = stripVn(String(rawGrp || '')).replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (s === 'ict' || /\b[il1]ct\b/.test(s) || /nhom\s*[il1]c/.test(s)) return 'ict';
    if (s === 'service' || /\bdv\b/.test(s) || s.includes('dich vu') || /nhom\s*d[vy]/.test(s)) return 'service';
    if (s === 'cegd' || /\bce\b/.test(s) || s.includes('gia dung') || s.includes('dien may') || /nhom\s*c[ef]/.test(s)) return 'cegd';
    return '';
  }

  function isLikelyStaffNameAsProgram(rawName) {
    const raw = String(rawName || '').trim();
    if (!raw) return false;
    if (classifyContestGroupStrict(raw)) return false;
    const norm = stripVn(raw).replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!norm || /\d/.test(norm)) return false;
    const words = norm.split(' ').filter(Boolean);
    if (words.length < 2 || words.length > 5) return false;
    // Khớp trực tiếp với danh sách NV cấu hình hoặc bảng DT QĐ NV
    try {
      const ros = matchRosterStaff({ code: '', name: raw });
      if (ros) return true;
      const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
      const nvData = (nvMod && typeof nvMod.getData === 'function') ? nvMod.getData() : null;
      if (nvData && Array.isArray(nvData.items)) {
        const hit = nvData.items.some((it) => it && stripVn(it.name || '').replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim() === norm);
        if (hit) return true;
      }
    } catch (e) { }
    // Họ người Việt phổ biến + 2-4 từ thuần chữ cái không chứa từ khóa ngành hàng (chống lọt dòng NV từ bảng DT QĐ)
    const vnSurnames = /^(?:nguyen|tran|le|pham|hoang|huynh|phan|vu|vo|dang|bui|do|ho|ngo|duong|ly|van|hua|thach|lam|giang|to|truong|doan|mai|cao|chau|ta|dinh|thai|trinh|luong|dao|ha|tang|ton|quach|chung|luu|phung|nghiem|diep|kieu)$/;
    return vnSurnames.test(words[0]) && words.every((w) => /^[a-z]{1,8}$/.test(w));
  }

  function isGarbageContestProgramName(name) {
    const raw = String(name || '').trim();
    if (!raw) return true;
    const norm = stripVn(raw).replace(/[^a-z0-9%]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return true;
    // Lọc các cụm chữ bị lọt nhầm từ ảnh thẻ KPI Sức Khoẻ Siêu Thị, bảng DT QĐ NV, cột chưa đọc được tên hoặc dòng tóm tắt
    if (
      /trieu\s*dong|luy\s*ke\s*toi|het\s*ngay|\bgom\s+kho|\bgom\b.*vay|kho[a-z0-9]{1,3}\s*vay|vay\s+q[dpb]|giai\s*ngan|cung\s*cua\s*so|\btb3t\b|cung\s*ky|tinh\s*tren\s*dt|quyen\s*xem|khung\s*gio|dt\s*quy\s*doi|dt\s*du\s*kien|tlpvtc|ty\s*le\s*e\s*bill|ty\s*trong\s*tra\s*cham|combo\s*nh[aaoou]\s*moi|nhan\s*vien\s+i?nganh\s*hang|i?nganh\s*hang\s*bi|nhom\s*hang\s*bi/.test(norm) ||
      /^(?:chuong\s*trinh(?:\s*\d+)?|nganh\s*hang|thuc\s*hien|target|hang\s*vung|stt|tong\s*hop)$/.test(norm) ||
      /^dat\s+\d|target\s+\d/.test(norm) ||
      /^(?:du\s*kien|dukien|du\s*ki[a-z]{1,3})\s*\d*$/.test(norm) ||
      /^ce\s*\d+\s*gd\d*$/.test(norm)
    ) {
      return true;
    }
    // Lọc các dòng chỉ toàn số / phần trăm / ký tự nhiễu quá ngắn (VD: "1.7%", "tu", "` .. mm")
    if (/%/.test(raw) && !/[a-z]{3,}/.test(norm.replace(/%/g, ''))) return true;
    const meaningfulWords = norm.replace(/%/g, '').split(' ').filter((w) => /[a-z]{2,}/.test(w));
    if (!meaningfulWords.length) return true;
    const lettersOnly = norm.replace(/[^a-z]/g, '');
    if (lettersOnly.length <= 2 && !/^(?:tv|ce|dv)$/.test(lettersOnly)) return true;
    if (isLikelyStaffNameAsProgram(raw)) return true;
    return false;
  }

  function sanitizeProgramStaffRows(rawStaff, unit, progActual, progTarget) {
    const list = Array.isArray(rawStaff) ? rawStaff : [];
    if (!list.length) return [];
    const isSL = unit === 'SL';
    const teamSize = Math.max(1, getActiveStoreTeam().length || 13);
    const expectedT = (Number.isFinite(progTarget) && progTarget > 0)
      ? (isSL ? Math.round(progTarget / teamSize) : Math.round((progTarget / teamSize) * 100) / 100)
      : null;

    // Bước A: Tự phục hồi lỗi OCR rớt dấu chấm thập phân trên Thực hiện & Target (VD: 700 -> 7.00, 462 -> 4.62, 5804 -> 58.04)
    let working = list.map((st) => {
      if (!st || typeof st !== 'object') return null;
      let a = (st.actual === null || st.actual === undefined || st.actual === '') ? null : Number(st.actual);
      let t = (st.target === null || st.target === undefined || st.target === '') ? null : Number(st.target);

      if (!isSL && Number.isFinite(a) && Number.isInteger(a) && a >= 100) {
        if (Number.isFinite(progActual) && progActual >= 0 && a > Math.max(progActual * 1.5, 10) && (a / 100) <= progActual + 0.5) {
          a = Math.round((a / 100) * 100) / 100;
        } else if (Number.isFinite(t) && t > 0 && a >= 1000 && (a / t) > 50 && ((a / 100) / t) <= 10) {
          a = Math.round((a / 100) * 100) / 100;
        }
      }
      if (!isSL && expectedT !== null && expectedT > 0 && Number.isFinite(t) && t > 0) {
        if (Math.abs((t / 100) - expectedT) <= Math.max(0.25, expectedT * 0.03)) {
          t = expectedT;
        } else if (Math.abs((t / 10) - expectedT) <= Math.max(0.25, expectedT * 0.03)) {
          t = expectedT;
        }
      }
      return { ...st, actual: a, target: t };
    }).filter(Boolean);

    const isDroppedLeadingDigit = (v, exp) => {
      if (isSL || !Number.isFinite(v) || !Number.isFinite(exp) || exp < 10 || v <= 0 || v >= exp) return false;
      const diff = exp - v;
      return diff >= 9.95 && Math.abs(diff - Math.round(diff / 10) * 10) <= 0.05;
    };

    // Bước B: Lọc bỏ dòng NV cũ từ tháng trước bị trộn lẫn khi tổng Thực hiện NV vượt xa Thực hiện siêu thị
    if (Number.isFinite(progActual)) {
      const sumAct = working.reduce((s, r) => s + (Number.isFinite(r.actual) ? r.actual : 0), 0);
      if (progActual === 0 && Math.abs(sumAct) > 0.5) {
        working = working.filter((r) => !Number.isFinite(r.actual) || r.actual === 0);
      } else if (progActual > 0 && sumAct > progActual * 1.25 + 0.25 && expectedT !== null && expectedT > 0) {
        const tightTol = isSL ? 1 : Math.max(0.08, expectedT * 0.004);
        const looseTol = isSL ? Math.max(1, Math.round(expectedT * 0.15)) : Math.max(0.10, expectedT * 0.08);
        const hasTightMatch = working.some((r) => Number.isFinite(r.target) && Math.abs(r.target - expectedT) <= tightTol);
        // Nếu có cụm tight khớp chính xác target/teamSize (VD: 65.90) đồng thời có cụm lệch rõ trong vùng looseTol (VD: 66.24 từ tháng trước) mang số vượt tổng ST -> dùng ngưỡng chặt!
        const hasDistinctStaleCluster = hasTightMatch && working.filter((r) =>
          Number.isFinite(r.target) && Math.abs(r.target - expectedT) > tightTol && Math.abs(r.target - expectedT) <= looseTol
        ).length >= 2 && working.some((r) =>
          Number.isFinite(r.target) && Math.abs(r.target - expectedT) > tightTol && Math.abs(r.target - expectedT) <= looseTol && Number.isFinite(r.actual) && r.actual > progActual + 0.5
        );
        const targetTol = hasDistinctStaleCluster ? tightTol : looseTol;

        const kept = working.filter((r) => {
          if (Number.isFinite(r.actual) && r.actual > progActual + 0.5) return false;
          if (r.target === null || !Number.isFinite(r.target)) {
            return Number.isFinite(r.actual) && r.actual > 0 && r.actual <= progActual + 0.5;
          }
          if (Math.abs(r.target - expectedT) <= targetTol) return true;
          if (isDroppedLeadingDigit(r.target, expectedT)) return true;
          // Lỗi OCR sai chữ số đầu nhưng Thực hiện rõ ràng thuộc kỳ hiện tại (VD: target=204 thay vì 58.04 khi actual=2.51)
          if (!isSL && Number.isInteger(r.target) && r.target >= expectedT * 2.5 && Number.isFinite(r.actual) && r.actual <= progActual * 0.5) {
            return true;
          }
          return false;
        });

        // Kiểm tra lại các dòng không có target (NV ngoài roster) nếu giữ vào làm vượt tổng siêu thị -> loại bỏ
        const sumTargeted = kept
          .filter((r) => Number.isFinite(r.target))
          .reduce((s, r) => s + (Number.isFinite(r.actual) ? r.actual : 0), 0);
        const finalKept = kept.filter((r) => {
          if (Number.isFinite(r.target)) return true;
          return (sumTargeted + (r.actual || 0)) <= progActual * 1.15 + 0.5;
        });
        if (finalKept.length > 0 || working.every((r) => Number.isFinite(r.target) && Math.abs(r.target - expectedT) > looseTol)) {
          working = finalKept;
        }
      }
    }

    // Bước C: Tự chuẩn hóa các sai số OCR nhỏ trên cột Target NV (VD: 112.37 -> 112.31, 151.89 -> 151.99, 8.04 -> 58.04, 204 -> 58.04)
    if (!isSL && expectedT !== null && expectedT > 0) {
      working = working.map((r) => {
        if (!Number.isFinite(r.target) || r.target <= 0) return r;
        const diff = Math.abs(r.target - expectedT);
        if (diff <= 0.005) return r;
        const isSmallOcrDrift = diff <= Math.max(0.10, expectedT * 0.075);
        const isMissingLead = isDroppedLeadingDigit(r.target, expectedT);
        const isGarbledInt = Number.isInteger(r.target) && r.target >= expectedT * 2.5;
        if (isSmallOcrDrift || isMissingLead || isGarbledInt) {
          return { ...r, target: expectedT };
        }
        return r;
      });
    }

    return working;
  }

  function normalizeProgram(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rawName = String(raw.name || '').trim();
    if (!rawName || isGarbageContestProgramName(rawName)) return null;
    const cleanedMeta = cleanProgramNameAndUnit(rawName, raw.unit || '');
    const name = cleanedMeta.name || rawName;
    if (!name || isGarbageContestProgramName(name)) return null;
    const actual = (raw.actual === null || raw.actual === undefined || raw.actual === '') ? null : Number(raw.actual);
    const rawTarget = (raw.target === null || raw.target === undefined || raw.target === '') ? null : Number(raw.target);
    // Target không thể âm (chặn rác OCR như tgt = -3 trên ảnh ma trận cắt sai header)
    const target = (Number.isFinite(rawTarget) && rawTarget > 0) ? rawTarget : null;
    // Nếu Thực hiện hoặc Target có phần thập phân thực sự (VD: Đèn NLMT T01/2027 act=0.41, tgt=15.03) -> luôn là DT, không ép về SL!
    const hasDecimalMetric = (Number.isFinite(actual) && Math.abs(actual - Math.round(actual)) >= 0.005) ||
      (Number.isFinite(target) && Math.abs(target - Math.round(target)) >= 0.005);
    const unit = (!hasDecimalMetric && (cleanedMeta.unit === 'SL' || String(raw.unit || '').toUpperCase() === 'SL')) ? 'SL' : 'DT';
    let cumPct = (raw.cumPct === null || raw.cumPct === undefined || raw.cumPct === '') ? null : Number(raw.cumPct);
    let projPct = (raw.projPct === null || raw.projPct === undefined || raw.projPct === '') ? null : Number(raw.projPct);

    if (Number.isFinite(actual) && Number.isFinite(target) && target > 0) {
      cumPct = Math.round(((actual / target) * 100) * 10) / 10;
    } else if (!Number.isFinite(cumPct)) {
      cumPct = null;
    }
    if (!Number.isFinite(projPct)) projPct = cumPct;

    const sanitizedRawStaff = sanitizeProgramStaffRows(Array.isArray(raw.staff) ? raw.staff : [], unit, actual, target);
    const { staff } = dedupeAndSortStaff(sanitizedRawStaff, unit);
    // Loại bỏ chương trình hoàn toàn rỗng (không có Thực hiện, không có Target, không có % trực tiếp và không có NV nào)
    if (actual === null && target === null && !Number.isFinite(projPct) && staff.length === 0) return null;
    const hasAnyRealMetric = (Number.isFinite(actual) && actual > 0) ||
      (Number.isFinite(target) && target > 0) ||
      Number.isFinite(projPct) ||
      staff.some((st) => (Number.isFinite(st.actual) && st.actual > 0) || (Number.isFinite(st.target) && st.target > 0) || Number.isFinite(st.projPct));
    if (!hasAnyRealMetric && !classifyContestGroupStrict(name)) return null;
    const rawStoreRank = String(raw.storeRank || raw.rank || '').trim();
    const storeRank = /^\d{1,4}(?:\/\d{1,4})?$/.test(rawStoreRank) ? rawStoreRank : '—';
    const groupId = normalizeGroupId(raw.groupId || raw.group || '') || classifyContestGroupStrict(name);

    return {
      key: normProgKey(name),
      name,
      unit,
      groupId,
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

  function parseDayMonthYear(str) {
    const s = String(str || '').trim();
    if (!s) return null;
    const full = s.match(/(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{2,4})/);
    if (full) {
      const day = parseInt(full[1], 10);
      const month = parseInt(full[2], 10);
      let year = parseInt(full[3], 10);
      if (year < 100) year += 2000;
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) return { day, month, year };
    }
    const dm = s.match(/(?:^|[^0-9])(\d{1,2})\s*\/\s*(\d{1,2})(?!\d)(?!\s*\/\s*\d)/);
    if (dm) {
      const a = parseInt(dm[1], 10);
      const b = parseInt(dm[2], 10);
      if (a >= 1 && a <= 31 && b >= 1 && b <= 12) return { day: a, month: b, year: null };
    }
    return null;
  }

  function parseMonthYearFromTitle(title) {
    const norm = stripVn(String(title || ''));
    const m = norm.match(/thang\s*(\d{1,2})\s*\/\s*(\d{4})/);
    if (m) {
      const month = parseInt(m[1], 10);
      const year = parseInt(m[2], 10);
      if (month >= 1 && month <= 12 && year >= 2020 && year <= 2099) {
        return { month, year };
      }
    }
    return null;
  }

  function isFutureCaptureDate(dmy, nowRef = new Date()) {
    if (!dmy || !dmy.day || !dmy.month || !dmy.year) return false;
    const capTs = new Date(dmy.year, dmy.month - 1, dmy.day).getTime();
    return Number.isFinite(capTs) && capTs > (nowRef.getTime() + 2 * 86400000);
  }

  function resolveContestProjectionInfo(dataLike, programs = []) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;

    const fromTitle = parseMonthYearFromTitle(dataLike && dataLike.title);
    const rawFromCapture = parseDayMonthYear(dataLike && dataLike.capturedAt);
    // Chống lỗi OCR đọc nhầm tháng chụp sang tương lai (VD: 02/01/2027 -> "02/07/2027")
    const captureIsFutureBogus = isFutureCaptureDate(rawFromCapture, now);
    const fromCapture = captureIsFutureBogus ? null : rawFromCapture;

    let storeCur = null;
    try {
      const st = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
        ? window.SucKhoeModule.getState()
        : null;
      storeCur = (st && st.current) ? st.current : null;
    } catch (e) { }
    const fromStore = parseDayMonthYear(storeCur && storeCur.reportDate);
    let fromNv = null;
    try {
      const nvMod = window.SucKhoeNhanVienModule;
      const nvData = (nvMod && typeof nvMod.getData === 'function') ? nvMod.getData() : null;
      fromNv = parseDayMonthYear((nvData && nvData.reportDate) || (nvData && nvData.title));
    } catch (e) { }
    let tdDataRef = null;
    let fromTdTitle = null;
    try {
      const tdMod = window.SucKhoeThiDuaModule;
      tdDataRef = (tdMod && typeof tdMod.getContest === 'function')
        ? tdMod.getContest('cumulative')
        : ((tdMod && typeof tdMod.getData === 'function') ? tdMod.getData('cumulative') : null);
      fromTdTitle = parseMonthYearFromTitle(tdDataRef && tdDataRef.title);
    } catch (e) { }
    const refStoreDate = fromStore || fromNv;

    let month = (fromTitle && fromTitle.month) || (fromCapture && fromCapture.month) || (fromTdTitle && fromTdTitle.month) || (refStoreDate && refStoreDate.month) || curMonth;
    let year = (fromTitle && fromTitle.year) || (fromCapture && fromCapture.year) || (fromTdTitle && fromTdTitle.year) || (refStoreDate && refStoreDate.year) || curYear;
    if (!year || Math.abs(year - curYear) > 2) year = curYear;

    const daysInMonth = new Date(year, month, 0).getDate();

    const rawOverride = dataLike && dataLike.projDaysOverride;
    const hasOverride = rawOverride !== null && rawOverride !== undefined && rawOverride !== '' &&
      Number.isFinite(Number(rawOverride)) && Number(rawOverride) >= 1 && Number(rawOverride) <= daysInMonth;

    // Kiểm tra xem capturedAt có bị lưu cũ từ tháng/năm trước so với tiêu đề báo cáo không (VD: 31/12/2026 nhưng title THÁNG 01/2027)
    const captureIsStaleMonth = Boolean(
      fromCapture && fromCapture.month && (
        (fromCapture.year && fromCapture.year < year) ||
        ((fromCapture.year || year) === year && fromCapture.month < month)
      )
    );

    let elapsedDays = null;
    if (hasOverride) {
      elapsedDays = Math.round(Number(rawOverride));
    } else if (fromCapture && fromCapture.month && !captureIsStaleMonth) {
      const capYear = fromCapture.year || year;
      if (capYear > year || (capYear === year && fromCapture.month > month)) {
        // Ảnh chụp sang tháng sau -> tháng báo cáo đã hoàn tất đủ ngày
        elapsedDays = daysInMonth;
      } else {
        // Báo cáo lũy kế mặc định chốt tới hết ngày hôm trước ngày chụp (khớp Tab 1 & Bảng DT QĐ NV)
        elapsedDays = fromCapture.day > 1 ? (fromCapture.day - 1) : 1;
        // Nếu Tab 1 Sức Khoẻ Siêu Thị / Mục 1 DT QĐ NV chốt cùng tháng với ngày nằm sát ngày chụp (D hoặc D-1), đồng bộ theo đó
        if (refStoreDate && (!refStoreDate.month || refStoreDate.month === month) &&
          (refStoreDate.day === fromCapture.day || refStoreDate.day === fromCapture.day - 1)) {
          elapsedDays = refStoreDate.day;
        }
      }
    } else if (refStoreDate && (!refStoreDate.month || refStoreDate.month === month)) {
      elapsedDays = refStoreDate.day;
    } else {
      elapsedDays = Math.max(1, now.getDate() - 1);
    }

    elapsedDays = Math.max(1, Math.min(daysInMonth, elapsedDays));
    const calendarFactor = daysInMonth / elapsedDays;
    // Đầu tháng (ngày 1-7, đặc biệt lễ/cuối tuần như 01/01) trọng số ngày BI có thể lệch 35%-55% so với tỉ lệ lịch thuần
    const minBiRatio = elapsedDays <= 7
      ? Math.max(0.98, calendarFactor * 0.40)
      : Math.max(0.98, calendarFactor * 0.65);
    const maxBiRatio = elapsedDays <= 7
      ? Math.min(daysInMonth * 1.65, calendarFactor * 1.65)
      : Math.min(daysInMonth * 1.45, calendarFactor * 1.40);

    let dtFactor = calendarFactor;
    let slFactor = calendarFactor;
    let source = hasOverride ? 'manual' : 'calendar';

    // Khi đang ở chế độ tự động: kiểm tra xem Tab 1 BC Thi đua Siêu thị hoặc Sức Khoẻ Siêu Thị có cùng mốc dữ liệu để lấy hệ số BI chuẩn
    if (!hasOverride) {
      let syncedFromContestBi = false;
      try {
        const tdItems = (tdDataRef && Array.isArray(tdDataRef.items)) ? tdDataRef.items : [];
        const med = (arr) => {
          const s = [...arr].sort((a, b) => a - b);
          return s[Math.floor(s.length / 2)];
        };
        if (tdItems.length && Array.isArray(programs) && programs.length) {
          const dtRatios = [];
          const slRatios = [];
          let matchCount = 0;
          programs.forEach((p) => {
            if (!p || !Number.isFinite(p.actual) || !Number.isFinite(p.target) || p.target <= 0) return;
            const pBase = stripMonthPrefixKey(p.name);
            const hit = tdItems.find((it) => {
              if (!it || !Number.isFinite(it.actual) || !Number.isFinite(it.target) || it.target <= 0) return false;
              const nameOk = stripMonthPrefixKey(it.name) === pBase;
              const actOk = Math.abs(it.actual - p.actual) <= Math.max(0.08, Math.abs(p.actual) * 0.005);
              const tgtOk = Math.abs(it.target - p.target) <= Math.max(0.08, Math.abs(p.target) * 0.005);
              return nameOk && actOk && tgtOk;
            });
            if (hit && Number.isFinite(hit.projPct) && hit.projPct >= 5) {
              const exactCum = (hit.actual / hit.target) * 100;
              if (exactCum >= 0.5) {
                const r = hit.projPct / exactCum;
                if (r >= minBiRatio && r <= maxBiRatio) {
                  matchCount++;
                  if (p.unit === 'SL' || hit.unit === 'SL') slRatios.push(r);
                  else dtRatios.push(r);
                }
              }
            }
          });
          if (matchCount >= 2 && (dtRatios.length >= 2 || slRatios.length >= 1)) {
            if (dtRatios.length >= 2) dtFactor = med(dtRatios);
            if (slRatios.length >= 1) slFactor = med(slRatios);
            source = 'store_contest_bi';
            syncedFromContestBi = true;
          }
        }
        // Fallback: nếu Tab 1 BC Thi đua Siêu thị thuộc đúng tháng hiện tại & cùng ngày chốt ST -> lấy trực tiếp trung vị hệ số BI DT/SL từ Tab 1
        if (!syncedFromContestBi && tdItems.length >= 5 && (!fromTdTitle || (fromTdTitle.month === month && fromTdTitle.year === year))) {
          const storeDayMatches = Boolean(fromStore && fromStore.day === elapsedDays && (!fromStore.month || fromStore.month === month));
          if (storeDayMatches) {
            const tdDtRatios = [];
            const tdSlRatios = [];
            tdItems.forEach((it) => {
              if (!it || !Number.isFinite(it.actual) || !Number.isFinite(it.target) || it.target <= 0 || !Number.isFinite(it.projPct) || it.projPct < 5) return;
              const exactCum = (it.actual / it.target) * 100;
              if (exactCum < 0.5) return;
              const r = it.projPct / exactCum;
              if (r >= minBiRatio && r <= maxBiRatio) {
                const hasDec = Math.abs(it.actual - Math.round(it.actual)) >= 0.005 || Math.abs(it.target - Math.round(it.target)) >= 0.005;
                if (!hasDec && it.unit === 'SL') tdSlRatios.push(r);
                else tdDtRatios.push(r);
              }
            });
            if (tdDtRatios.length >= 3) {
              dtFactor = med(tdDtRatios);
              if (tdSlRatios.length >= 1) slFactor = med(tdSlRatios);
              source = 'store_contest_bi';
              syncedFromContestBi = true;
            }
          }
        }
      } catch (e) { }

      if (!syncedFromContestBi && storeCur && Number(storeCur.dtQuyDoi) > 0 && Number(storeCur.dtDuKien) > 0) {
        const biFactor = Number(storeCur.dtDuKien) / Number(storeCur.dtQuyDoi);
        const storeDateMatch = Boolean(
          fromStore && fromStore.day === elapsedDays && (!fromStore.month || fromStore.month === month)
        );
        const withinSanity = biFactor >= minBiRatio && biFactor <= maxBiRatio;
        if (storeDateMatch && withinSanity) {
          dtFactor = biFactor;
          source = 'store_bi';
        }
      }
    }

    const shortLabel = `DK ${elapsedDays}/${daysInMonth} ngày`;
    const factorTxt = `×${dtFactor.toFixed(2)}`;
    const label = source === 'store_contest_bi'
      ? `Tính %HT dự kiến theo BI Thi đua ST (${elapsedDays}/${daysInMonth} ngày • ${factorTxt})`
      : (source === 'store_bi'
        ? `Tính %HT dự kiến theo hệ số ST (${elapsedDays}/${daysInMonth} ngày • ${factorTxt})`
        : `Tính %HT dự kiến (${elapsedDays}/${daysInMonth} ngày • ${factorTxt})`);

    return {
      elapsedDays,
      daysInMonth,
      month,
      year,
      calendarFactor,
      dtFactor,
      slFactor,
      source,
      isManualOverride: hasOverride,
      shortLabel,
      factorTxt,
      label
    };
  }

  function formatContestDisplayTitle(d, opts = {}) {
    const info = (d && d.projInfo) || resolveContestProjectionInfo(d || {}, (d && d.programs) || []);
    const dd = info && info.elapsedDays ? String(info.elapsedDays).padStart(2, '0') : '';
    const mm = info && info.month ? String(info.month).padStart(2, '0') : '';
    const yyyy = info && info.year ? String(info.year) : '';
    const prefix = opts.prefix || '2. BC THI ĐUA NHÂN VIÊN';
    if (mm && yyyy && dd) {
      return `${prefix} · THÁNG ${mm}/${yyyy} · LŨY KẾ ĐẾN NGÀY ${dd}/${mm}`;
    }
    if (mm && yyyy) {
      return `${prefix} · THÁNG ${mm}/${yyyy} · LŨY KẾ`;
    }
    const rawTitle = String((d && d.title) || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ').trim();
    return /^\s*2\./.test(rawTitle) ? rawTitle : `2. ${rawTitle}`;
  }

  function applyMatrixProjections(programs, projInfo) {
    if (!Array.isArray(programs)) return [];
    const info = projInfo || resolveContestProjectionInfo({}, programs);
    return programs.map((p) => {
      if (!p) return null;
      const unit = p.unit === 'SL' ? 'SL' : 'DT';
      const factor = unit === 'SL' ? info.slFactor : info.dtFactor;

      let pCum = Number.isFinite(p.cumPct) ? p.cumPct : null;
      let pProj = Number.isFinite(p.projPct) ? p.projPct : null;
      if (Number.isFinite(p.actual) && Number.isFinite(p.target) && p.target > 0) {
        const exact = (p.actual / p.target) * 100;
        pCum = Math.round(exact * 10) / 10;
        pProj = Math.round((exact * factor) * 10) / 10;
      }

      const nextStaff = (p.staff || []).map((st) => {
        if (!st) return null;
        let sCum = Number.isFinite(st.cumPct) ? st.cumPct : null;
        let sProj = Number.isFinite(st.projPct) ? st.projPct : null;
        if (Number.isFinite(st.actual) && Number.isFinite(st.target) && st.target > 0) {
          const exact = (st.actual / st.target) * 100;
          sCum = Math.round(exact * 10) / 10;
          sProj = Math.round((exact * factor) * 10) / 10;
        }
        return normalizeStaffRow({
          ...st,
          cumPct: sCum,
          projPct: sProj,
          rank: '—'
        }, unit);
      }).filter(Boolean);

      return normalizeProgram({
        ...p,
        cumPct: pCum,
        projPct: pProj,
        staff: nextStaff
      });
    }).filter(Boolean);
  }

  function extractMonthYearKey(dataObj) {
    if (!dataObj || typeof dataObj !== 'object') return '';
    const t = parseMonthYearFromTitle(dataObj.title);
    if (t && t.month && t.year) return `${t.year}-${String(t.month).padStart(2, '0')}`;
    const c = parseDayMonthYear(dataObj.capturedAt);
    if (c && c.month && c.year && !isFutureCaptureDate(c)) return `${c.year}-${String(c.month).padStart(2, '0')}`;
    return '';
  }

  function extractCaptureDateKey(capturedAt) {
    const c = parseDayMonthYear(capturedAt);
    if (!c || !c.day || !c.month || !c.year || isFutureCaptureDate(c)) return '';
    return `${c.year}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`;
  }

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const mappedPrograms = Array.isArray(raw.programs)
      ? raw.programs.map(normalizeProgram).filter(Boolean)
      : [];
    if (!mappedPrograms.length) return null;

    // Gộp trùng tên chương trình sau khi chuẩn hóa chính tả OCR (HỢP NHẤT danh sách NV thay vì bỏ sót 1 trong 2 bản!)
    const dedupMap = new Map();
    const rawPrograms = [];
    mappedPrograms.forEach((p) => {
      const baseK = stripMonthPrefixKey(p.name) || p.key;
      if (dedupMap.has(baseK)) {
        const idx = dedupMap.get(baseK);
        const prev = rawPrograms[idx];
        const prevScore = (prev.staff ? prev.staff.length * 10 : 0) + (Number.isFinite(prev.target) ? 2 : 0) + (Number.isFinite(prev.actual) ? 1 : 0) + (Number.isFinite(prev.projPct) ? 2 : 0);
        const nextScore = (p.staff ? p.staff.length * 10 : 0) + (Number.isFinite(p.target) ? 2 : 0) + (Number.isFinite(p.actual) ? 1 : 0) + (Number.isFinite(p.projPct) ? 2 : 0);
        const winner = nextScore >= prevScore ? p : prev;
        const loser = winner === p ? prev : p;
        const bestUnit = (prev.unit === 'SL' || p.unit === 'SL') ? 'SL' : (winner.unit || loser.unit || 'DT');
        const { staff: mergedStaff } = dedupeAndSortStaff([...(loser.staff || []), ...(winner.staff || [])], bestUnit);
        const combined = normalizeProgram({
          ...loser,
          ...winner,
          name: (/^T\d{1,2}\s*-/i.test(prev.name) && !/^T\d{1,2}\s*-/i.test(p.name)) ? prev.name : winner.name,
          unit: bestUnit,
          groupId: winner.groupId || loser.groupId || '',
          star: Boolean(prev.star || p.star),
          actual: Number.isFinite(winner.actual) ? winner.actual : loser.actual,
          target: Number.isFinite(winner.target) ? winner.target : loser.target,
          cumPct: Number.isFinite(winner.cumPct) ? winner.cumPct : loser.cumPct,
          projPct: Number.isFinite(winner.projPct) ? winner.projPct : loser.projPct,
          staff: mergedStaff
        });
        if (combined) rawPrograms[idx] = combined;
      } else {
        dedupMap.set(baseK, rawPrograms.length);
        rawPrograms.push(p);
      }
    });

    const sourceMode = String(raw.sourceMode || 'ocr');
    const isPctMatrixSource = sourceMode === 'matrix_pct';
    const isMatrixSource = sourceMode === 'matrix' || isPctMatrixSource || Boolean(raw.projCalculated);
    // Luôn tự động tính ngày lũy kế chuẩn theo ngày chụp / Tab 1 (tránh kẹt mốc chọn tay cũ khi đã ẩn bộ chọn ngày)
    const projDaysOverride = null;

    // Loại bỏ capturedAt cũ khác tháng với tiêu đề HOẶC bị OCR đọc lệch sang tương lai (VD: 02/07/2027 thay vì 02/01/2027)
    let cleanCapturedAt = String(raw.capturedAt || '').trim();
    const titleMY = parseMonthYearFromTitle(raw.title);
    const capDMY = parseDayMonthYear(cleanCapturedAt);
    if (isFutureCaptureDate(capDMY)) {
      cleanCapturedAt = '';
    } else if (titleMY && capDMY && capDMY.month && ((capDMY.year && capDMY.year < titleMY.year) || ((capDMY.year || titleMY.year) === titleMY.year && capDMY.month < titleMY.month))) {
      cleanCapturedAt = '';
    }

    let projInfo = null;
    let workingPrograms = rawPrograms;
    const rawMatrixStaff = Array.isArray(raw.matrixStaff) ? raw.matrixStaff : [];
    const matrixStaffMap = new Map();
    rawMatrixStaff.forEach((st) => {
      if (!st || typeof st !== 'object') return;
      const sp = splitCodeAndName(st.code ? `${st.code} - ${st.name || ''}` : (st.name || ''));
      const code = String(st.code || sp.code || '').trim();
      const name = String(sp.name || st.name || '').trim();
      if (!code && (!name || name.split(/\s+/).length < 2)) return;
      const matched = matchRosterStaff({ code, name });
      const cleanRec = {
        code: (matched && matched.code) ? matched.code : code,
        name: (matched && matched.name) ? matched.name : (name || `NV ${code}`),
        role: (matched && matched.role) ? matched.role : String(st.role || '')
      };
      const k = staffUniqueKey(cleanRec);
      if (!matrixStaffMap.has(k)) matrixStaffMap.set(k, cleanRec);
    });
    const matrixStaff = Array.from(matrixStaffMap.values());

    // Đối soát tự động với Tab 1 BC Thi đua cùng tháng để loại bỏ chương trình tháng cũ còn tồn và sửa lệch Tổng thực hiện
    // (Bỏ qua bước đối soát actual/target với ma trận % trực tiếp `matrix_pct` vì ma trận % đọc thẳng %HT dự kiến từ BI)
    if (!isPctMatrixSource) try {
      const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
      const tdData = (tdMod && typeof tdMod.getContest === 'function')
        ? tdMod.getContest('cumulative')
        : ((tdMod && typeof tdMod.getData === 'function') ? tdMod.getData('cumulative') : null);
      const tdItems = (tdData && Array.isArray(tdData.items)) ? tdData.items : [];
      const tdMY = tdData ? parseMonthYearFromTitle(tdData.title) : null;
      const sameMonthContest = Boolean(
        tdItems.length >= 10 &&
        (!titleMY || !tdMY || (titleMY.month === tdMY.month && titleMY.year === tdMY.year))
      );
      if (sameMonthContest) {
        const probeProj = resolveContestProjectionInfo({
          title: raw.title,
          capturedAt: cleanCapturedAt,
          projDaysOverride
        }, workingPrograms);
        const tdByBase = new Map();
        tdItems.forEach((it) => {
          if (!it || !it.name) return;
          const b = stripMonthPrefixKey(cleanProgramNameAndUnit(it.name, it.unit).name || it.name);
          if (!b) return;
          // Nếu Tab 1 có 2 dòng trùng tên, ưu tiên dòng có actual > 0 hoặc target khớp hơn
          const prev = tdByBase.get(b);
          if (!prev || ((it.actual || 0) > (prev.actual || 0))) tdByBase.set(b, it);
        });
        const teamSize = Math.max(1, getActiveStoreTeam().length || 13);

        workingPrograms = workingPrograms.map((p) => {
          const b = stripMonthPrefixKey(p.name);
          const tdHit = tdByBase.get(b);
          if (!tdHit || probeProj.elapsedDays > 5) return p;

          const tdHasTarget = Number.isFinite(tdHit.target) && tdHit.target > 0;
          const pHasTarget = Number.isFinite(p.target) && p.target > 0;
          const targetMatches = Boolean(tdHasTarget && pHasTarget && Math.abs(tdHit.target - p.target) <= Math.max(0.5, p.target * 0.02));
          if (targetMatches) {
            // Khớp cùng chương trình & target nhưng actual trong staffContest còn sót số lớn của tháng trước (VD: Máy Lạnh 111 vs 4)
            if (Number.isFinite(tdHit.actual) && Number.isFinite(p.actual) && tdHit.actual < p.actual * 0.35) {
              return normalizeProgram({ ...p, actual: tdHit.actual, unit: tdHit.unit || p.unit });
            }
            return p;
          }

          const expectedJanStaffT = tdHasTarget ? (tdHit.target / teamSize) : null;
          const hasJanStaff = Boolean(
            expectedJanStaffT && (p.staff || []).some((st) =>
              Number.isFinite(st.target) &&
              Math.abs(st.target - expectedJanStaffT) <= Math.max(0.08, expectedJanStaffT * 0.025) &&
              (!Number.isFinite(st.actual) || !Number.isFinite(tdHit.actual) || st.actual <= tdHit.actual + 0.25)
            )
          );

          // Nếu dòng TỔNG bị mất/nhiễu (actual=null hoặc target nhỏ bất thường) nhưng dòng NV khớp chính xác Target Tab 1 / số NV -> phục hồi TỔNG từ Tab 1!
          if (p.actual === null && hasJanStaff && tdHasTarget) {
            return normalizeProgram({ ...p, actual: tdHit.actual, target: tdHit.target, unit: tdHit.unit || p.unit });
          }

          // Nếu đầu tháng (<= 5 ngày) và cả target lẫn actual đều lệch hoàn toàn với Tab 1 (chương trình còn sót từ tháng trước, VD: Dec vs Jan):
          const pRatio = (Number.isFinite(p.actual) && pHasTarget) ? (p.actual / p.target) : 0;
          const tdRatio = (Number.isFinite(tdHit.actual) && tdHasTarget) ? (tdHit.actual / tdHit.target) : 0;
          const wildlyStaleActual = Boolean(
            Number.isFinite(p.actual) && Number.isFinite(tdHit.actual) && (
              (tdHit.actual === 0 && p.actual > 0.5) ||
              (tdHit.actual > 0 && p.actual > Math.max(tdHit.actual * 2.5 + 1, tdHit.actual + 5) && pRatio >= 0.25 && tdRatio < 0.20)
            )
          );
          if (wildlyStaleActual) {
            if (hasJanStaff) {
              return normalizeProgram({ ...p, actual: tdHit.actual, target: tdHit.target, unit: tdHit.unit || p.unit });
            }
            return null;
          }
          return p;
        }).filter(Boolean);

        // Nếu đang đầu tháng (<= 5 ngày), loại bỏ chương trình KHÔNG có trong BC Thi đua tháng hiện tại mà mang tỷ lệ đầy tháng cũ (>= 35%) hoặc chỉ còn số dư không có target
        if (probeProj.elapsedDays <= 5) {
          const overlapCount = workingPrograms.filter((p) => tdByBase.has(stripMonthPrefixKey(p.name))).length;
          if (overlapCount >= 3) {
            workingPrograms = workingPrograms.filter((p) => {
              const b = stripMonthPrefixKey(p.name);
              if (tdByBase.has(b)) return true;
              const ratio = (Number.isFinite(p.actual) && Number.isFinite(p.target) && p.target > 0) ? (p.actual / p.target) : 0;
              if (ratio >= 0.35) return false;
              if (!Number.isFinite(p.target) && Number.isFinite(p.actual) && p.actual > 0) return false;
              return true;
            });
          }
        }
      }
    } catch (e) { }

    let programs = null;
    if (isPctMatrixSource) {
      const baseProj = resolveContestProjectionInfo({
        title: raw.title,
        capturedAt: cleanCapturedAt,
        projDaysOverride
      }, workingPrograms);
      projInfo = {
        ...baseProj,
        source: 'matrix_pct_direct',
        shortLabel: 'Đọc % trực tiếp từ BI',
        factorTxt: 'Ma trận %',
        label: 'Đọc thẳng %HT dự kiến từ Ma trận BI theo Nhân viên'
      };
      programs = workingPrograms;
    } else if (isMatrixSource) {
      projInfo = resolveContestProjectionInfo({
        title: raw.title,
        capturedAt: cleanCapturedAt,
        projDaysOverride
      }, workingPrograms);
      programs = applyMatrixProjections(workingPrograms, projInfo);
    } else {
      programs = reconcileTreeProjections(workingPrograms);
    }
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
      capturedAt: cleanCapturedAt,
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode,
      projCalculated: isMatrixSource,
      projDaysOverride,
      projInfo,
      matrixStaff: matrixStaff.length ? matrixStaff : undefined,
      analysisMeta: meta,
      programs
    };
  }

  function groupOrphanStaffRuns(orphanStaff) {
    const groups = [];
    let cur = [];
    let curTargets = [];
    let lastRank = null;

    const medianOf = (arr) => {
      if (!arr.length) return null;
      const s = [...arr].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)];
    };

    (orphanStaff || []).forEach((st) => {
      if (!st) return;
      const t = Number(st.target);
      const hasT = Number.isFinite(t) && t > 0;
      const r = parseRankNum(st.rank);
      const medT = medianOf(curTargets);
      const targetChanged = Boolean(hasT && medT !== null && Math.abs(t - medT) > Math.max(0.25, Math.max(t, medT) * 0.12));
      const rankReset = Boolean(r !== null && lastRank !== null && r === 1 && lastRank >= 2);

      if (cur.length && (targetChanged || rankReset)) {
        groups.push(cur);
        cur = [];
        curTargets = [];
        lastRank = null;
      }
      cur.push(st);
      if (hasT) curTargets.push(t);
      if (r !== null) lastRank = r;
    });
    if (cur.length) groups.push(cur);
    return groups;
  }

  function findOwnerProgramForOrphanGroup(group, progList, byKey, lastExpandedProgKey, activeTeamSize, allowLooseFallback) {
    if (!Array.isArray(group) || !group.length || !progList.length) return null;
    const validTargets = group.map((st) => Number(st.target)).filter((t) => Number.isFinite(t) && t > 0);
    validTargets.sort((a, b) => a - b);
    const medTarget = validTargets.length ? validTargets[Math.floor(validTargets.length / 2)] : null;
    const firstRank = group.map((st) => parseRankNum(st.rank)).find((r) => r !== null) ?? null;
    const looksIntegerTarget = medTarget !== null && Math.abs(medTarget - Math.round(medTarget)) < 0.001;

    const staffTargetMatches = (p, t) => Boolean(
      p.staff && p.staff.length && p.staff.some((x) => Number.isFinite(x.target) && Math.abs(x.target - t) <= Math.max(0.08, t * 0.025))
    );
    const ratioTargetMatches = (p, t) => {
      if (!Number.isFinite(p.target) || p.target <= 0) return false;
      const est = p.target / activeTeamSize;
      return Math.abs(est - t) <= Math.max(0.20, est * 0.06);
    };
    const rankContinuesFrom = (p) => {
      if (firstRank === null || !p.staff || !p.staff.length) return false;
      const ranks = p.staff.map((x) => parseRankNum(x.rank)).filter((r) => r !== null);
      if (!ranks.length) return false;
      const maxR = Math.max(...ranks);
      return firstRank >= Math.max(1, maxR - 2) && firstRank <= maxR + 3;
    };

    // Ưu tiên 1: Chương trình đang mở ở mép dưới ảnh ngay trước đó (khớp Target hoặc nối tiếp Rank)
    if (lastExpandedProgKey && byKey.has(lastExpandedProgKey)) {
      const lastP = byKey.get(lastExpandedProgKey);
      if (medTarget === null || staffTargetMatches(lastP, medTarget) || ratioTargetMatches(lastP, medTarget) || rankContinuesFrom(lastP)) {
        return lastP;
      }
    }

    const revProgs = [...progList].reverse();
    if (medTarget !== null) {
      // Ưu tiên 2: Khớp chính xác Target/NV với chương trình đã có nhân viên (ưu tiên chương trình gần nhất)
      const exactMatch = revProgs.find((p) => staffTargetMatches(p, medTarget) && (!looksIntegerTarget || p.unit === 'SL' || !revProgs.some((q) => q.unit === 'SL' && staffTargetMatches(q, medTarget))));
      if (exactMatch) return exactMatch;

      // Ưu tiên 3: Khớp với Target chương trình / số NV siêu thị (ưu tiên CT đã mở hoặc gần nhất)
      const ratioExpanded = revProgs.find((p) => p.staff && p.staff.length && ratioTargetMatches(p, medTarget));
      if (ratioExpanded) return ratioExpanded;
      const ratioAny = revProgs.find((p) => ratioTargetMatches(p, medTarget));
      if (ratioAny) return ratioAny;
    }

    // Ưu tiên 4: Fallback về chương trình đang mở cuối ảnh trước (chỉ dùng cho ảnh đến tuần tự)
    if (allowLooseFallback) {
      if (lastExpandedProgKey && byKey.has(lastExpandedProgKey)) return byKey.get(lastExpandedProgKey);
      const lastWithStaff = revProgs.find((p) => p.staff && p.staff.length);
      if (lastWithStaff) return lastWithStaff;
    }
    return null;
  }

  // Ghép thông minh NHIỀU ảnh chụp:
  // 1) Giữ đúng thứ tự chương trình từ trên xuống dưới qua nhiều ảnh (không đảo ngược)
  // 2) Nhận diện chương trình trùng tên giữa các ảnh (kể cả khi ảnh 1 ghi "T12 - Tivi TCL", ảnh 2 ghi "Tivi TCL" hoặc lệch 1–2 ký tự OCR)
  // 3) Tự nối các dòng NV bị cắt ngang đầu ảnh theo cụm liên tiếp; nếu ảnh đến ngược thứ tự thì giữ vào pendingOrphans để ghép khi ảnh chủ xuất hiện
  // 4) Tự hợp nhất + lọc trùng nhân viên khi 2 ảnh chụp cuộn chồng lấn
  function mergeContestDataSmart(existing, incoming, orphanStaff = [], lastExpandedProgKey = '', pendingOrphansIn = [], opts = {}) {
    const next = normalizeData(incoming);
    let hasExisting = Boolean(existing && Array.isArray(existing.programs) && existing.programs.length);
    const sameBatch = Boolean(opts && opts.sameBatch);

    // Chặn trộn lẫn dữ liệu giữa 2 tháng khác nhau (VD: T12/2026 vs T01/2027),
    // hoặc 2 ngày khác nhau giữa 2 đợt nạp riêng biệt (KHÔNG xóa ảnh trước trong cùng 1 đợt nạp nhiều ảnh chỉ vì OCR lệch 1 chữ số ngày!).
    if (hasExisting && next) {
      const exMY = extractMonthYearKey(existing);
      const nxMY = extractMonthYearKey(next);
      const exDay = extractCaptureDateKey(existing.capturedAt);
      const nxDay = extractCaptureDateKey(next.capturedAt);
      const monthDiff = Boolean(exMY && nxMY && exMY !== nxMY);
      const dayDiffAcrossSessions = Boolean(!sameBatch && exDay && nxDay && exDay !== nxDay);
      const modeConflictAcrossSessions = Boolean(
        !sameBatch &&
        ((existing.sourceMode === 'matrix_pct') !== (next.sourceMode === 'matrix_pct')) &&
        next.programs.length >= 10
      );
      if (monthDiff || dayDiffAcrossSessions || modeConflictAcrossSessions) {
        existing = null;
        hasExisting = false;
        lastExpandedProgKey = '';
        pendingOrphansIn = [];
      }
    }

    const incomingOrphanGroups = groupOrphanStaffRuns(orphanStaff);
    const prevPending = Array.isArray(pendingOrphansIn) ? pendingOrphansIn.filter((g) => Array.isArray(g) && g.length) : [];

    if (!next && !hasExisting) {
      return {
        data: existing,
        stitchedCount: 0,
        dedupCount: 0,
        lastExpandedKey: lastExpandedProgKey,
        pendingOrphans: [...prevPending, ...incomingOrphanGroups]
      };
    }

    const basePrograms = hasExisting
      ? existing.programs
        .filter((p) => p && !isStoreSubtotalName(p.name))
        .map((p) => ({ ...p, staff: [...(p.staff || [])] }))
      : [];
    const byKey = new Map();
    const orderedKeys = [];
    const seen = new Set();

    basePrograms.forEach((p) => {
      const k = p.key || normProgKey(p.name);
      byKey.set(k, p);
      if (!seen.has(k)) {
        orderedKeys.push(k);
        seen.add(k);
      }
    });

    let stitchedCount = 0;
    let totalDedup = 0;
    const activeTeamSize = Math.max(1, getActiveStoreTeam().length || 13);
    const unresolvedFromThisImage = [];

    // 1. Nối cụm NV bị cắt ngang đầu ảnh mới về chương trình đã có ở ảnh trước (nếu chưa có CT chủ -> giữ lại cho ảnh sau, KHÔNG gắn nhầm vào CT nằm phía dưới trong cùng ảnh!)
    if (incomingOrphanGroups.length) {
      if (basePrograms.length) {
        incomingOrphanGroups.forEach((grp) => {
          const owner = findOwnerProgramForOrphanGroup(grp, basePrograms, byKey, lastExpandedProgKey, activeTeamSize, true);
          if (!owner) {
            unresolvedFromThisImage.push(grp);
            return;
          }
          grp.forEach((ost) => {
            const normalizedSt = normalizeStaffRow(ost, owner.unit);
            if (!normalizedSt) return;
            owner.staff.push(normalizedSt);
            stitchedCount++;
          });
        });
      } else {
        incomingOrphanGroups.forEach((grp) => unresolvedFromThisImage.push(grp));
      }
    }

    // 2. Hợp nhất các chương trình từ ảnh mới (giữ nguyên thứ tự gốc: cũ trước, mới nối tiếp sau)
    let newestLastExpanded = lastExpandedProgKey;
    if (next && next.programs.length) {
      next.programs.forEach((np) => {
        const matchedKey = findMatchingProgramKey(byKey, np);
        const prev = byKey.get(matchedKey);
        if (prev) {
          const bestUnit = (prev.unit === 'SL' || np.unit === 'SL') ? 'SL' : (np.unit || prev.unit || 'DT');
          // Phát hiện dữ liệu kỳ mới (đổi target > 3% hoặc lũy kế sụt giảm > 15%): THAY THẾ sạch danh sách NV cũ thay vì trộn
          const targetChanged = Boolean(
            Number.isFinite(prev.target) && Number.isFinite(np.target) && prev.target > 0 && np.target > 0 &&
            Math.abs(np.target - prev.target) > Math.max(0.5, Math.max(np.target, prev.target) * 0.03)
          );
          const actualDropped = Boolean(
            Number.isFinite(prev.actual) && Number.isFinite(np.actual) && prev.actual > 0 &&
            np.actual < prev.actual * 0.85
          );
          const isIncomingPctMatrixAcrossSessions = Boolean(next && next.sourceMode === 'matrix_pct' && !sameBatch);
          const shouldReplaceStaff = targetChanged || actualDropped || isIncomingPctMatrixAcrossSessions;
          const combinedStaff = shouldReplaceStaff
            ? [...(np.staff || [])]
            : [...(prev.staff || []), ...(np.staff || [])];
          const { staff: mergedStaff, dedupCount } = dedupeAndSortStaff(combinedStaff, bestUnit);
          totalDedup += dedupCount;
          const betterName = (/^T\d{1,2}\s*-/i.test(prev.name) && !/^T\d{1,2}\s*-/i.test(np.name))
            ? prev.name
            : (np.name.length >= prev.name.length ? np.name : prev.name);
          const updated = normalizeProgram({
            ...prev,
            ...np,
            name: betterName,
            unit: bestUnit,
            groupId: np.groupId || prev.groupId || '',
            star: Boolean(prev.star || np.star),
            actual: Number.isFinite(np.actual) ? np.actual : (shouldReplaceStaff ? null : prev.actual),
            target: Number.isFinite(np.target) ? np.target : (shouldReplaceStaff ? null : prev.target),
            cumPct: Number.isFinite(np.cumPct) ? np.cumPct : (shouldReplaceStaff ? null : prev.cumPct),
            projPct: Number.isFinite(np.projPct) ? np.projPct : (shouldReplaceStaff ? null : prev.projPct),
            storeRank: np.storeRank !== '—' ? np.storeRank : (shouldReplaceStaff ? '—' : prev.storeRank),
            staff: mergedStaff
          });
          if (updated) {
            if (updated.key !== matchedKey) {
              byKey.delete(matchedKey);
              const idx = orderedKeys.indexOf(matchedKey);
              if (idx !== -1) orderedKeys[idx] = updated.key;
              seen.delete(matchedKey);
              seen.add(updated.key);
            }
            byKey.set(updated.key, updated);
            if (np.staff && np.staff.length) newestLastExpanded = updated.key;
          }
        } else {
          const { staff: cleanStaff, dedupCount } = dedupeAndSortStaff(np.staff || [], np.unit);
          totalDedup += dedupCount;
          const created = normalizeProgram({ ...np, staff: cleanStaff });
          if (created) {
            byKey.set(created.key, created);
            if (!seen.has(created.key)) {
              orderedKeys.push(created.key);
              seen.add(created.key);
            }
            if (cleanStaff.length) newestLastExpanded = created.key;
          }
        }
      });
    }

    // 3. Thử ghép lại các nhóm NV mồ côi từ những ẢNH TRƯỚC ĐÓ vào các chương trình vừa xuất hiện (xử lý chọn/dán ảnh ngược thứ tự)
    const stillPending = [];
    const allCurrentProgs = orderedKeys.map((k) => byKey.get(k)).filter(Boolean);
    prevPending.forEach((grp) => {
      const owner = findOwnerProgramForOrphanGroup(grp, allCurrentProgs, byKey, '', activeTeamSize, false);
      if (!owner) {
        stillPending.push(grp);
        return;
      }
      grp.forEach((ost) => {
        const normalizedSt = normalizeStaffRow(ost, owner.unit);
        if (!normalizedSt) return;
        owner.staff.push(normalizedSt);
        stitchedCount++;
      });
    });
    unresolvedFromThisImage.forEach((grp) => stillPending.push(grp));

    // Chạy lọc trùng & sắp xếp lại cho tất cả chương trình sau khi ghép nối
    orderedKeys.forEach((k) => {
      const p = byKey.get(k);
      if (!p) return;
      const { staff: cleanStaff, dedupCount } = dedupeAndSortStaff(p.staff || [], p.unit);
      totalDedup += dedupCount;
      byKey.set(k, normalizeProgram({ ...p, staff: cleanStaff }));
    });

    const nextSourceMode = ((next && next.sourceMode === 'matrix_pct') || (existing && existing.sourceMode === 'matrix_pct'))
      ? 'matrix_pct'
      : (((next && next.sourceMode === 'matrix') || (existing && existing.sourceMode === 'matrix'))
        ? 'matrix'
        : ((next && next.sourceMode) || (existing && existing.sourceMode) || 'ocr'));
    const rawOrderedProgs = orderedKeys.map((k) => byKey.get(k)).filter(Boolean);
    const finalProgs = (nextSourceMode === 'matrix' || nextSourceMode === 'matrix_pct') ? rawOrderedProgs : reconcileTreeProjections(rawOrderedProgs);
    const mergedTitle = (next && next.title) || (existing && existing.title) || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ';
    let mergedCapturedAt = (next && next.capturedAt) || (existing && existing.capturedAt) || '';
    const mergedTitleMY = parseMonthYearFromTitle(mergedTitle);
    const mergedCapDMY = parseDayMonthYear(mergedCapturedAt);
    if (mergedTitleMY && mergedCapDMY && mergedCapDMY.month &&
      ((mergedCapDMY.year && mergedCapDMY.year < mergedTitleMY.year) ||
        ((mergedCapDMY.year || mergedTitleMY.year) === mergedTitleMY.year && mergedCapDMY.month < mergedTitleMY.month))) {
      mergedCapturedAt = '';
    }
    const mergedMatrixStaff = [
      ...((hasExisting && Array.isArray(existing.matrixStaff)) ? existing.matrixStaff : []),
      ...((next && Array.isArray(next.matrixStaff)) ? next.matrixStaff : [])
    ];
    const mergedData = normalizeData({
      title: mergedTitle,
      storePath: (next && next.storePath) || (existing && existing.storePath) || '',
      capturedAt: mergedCapturedAt,
      updatedAt: Date.now(),
      sourceMode: nextSourceMode,
      projCalculated: nextSourceMode === 'matrix' || nextSourceMode === 'matrix_pct',
      projDaysOverride: (next && next.projDaysOverride) || (existing && existing.projDaysOverride) || null,
      matrixStaff: mergedMatrixStaff.length ? mergedMatrixStaff : undefined,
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
      lastExpandedKey: newestLastExpanded,
      pendingOrphans: stillPending
    };
  }

  // ---------------- PHÁT HIỆN HÌNH HỌC MA TRẬN NHÂN VIÊN (MẪU MỚI: NHÓM DV / CE / ICT · THỰC HIỆN | TARGET) ----------------
  function detectStaffMatrixGeometry(canvas, d, w, h, pxAt) {
    if (!canvas || w < 480 || h < 240) return null;

    // 0. Loại trừ nhanh bảng Doanh thu QĐ Nhân viên (cột tên NV dùng chữ XANH DƯƠNG rõ nét, không phải chữ đen như bảng Ma trận)
    let blueNameRows = 0;
    const bScanX0 = Math.round(w * 0.035);
    const bScanX1 = Math.round(w * 0.275);
    let inBlueRun = false;
    let blueRunH = 0;
    for (let y = Math.round(h * 0.14); y < Math.round(h * 0.94); y += 2) {
      let bc = 0;
      for (let x = bScanX0; x < bScanX1; x += 3) {
        const p = pxAt(x, y);
        if ((p.b - p.r) >= 24 && p.lum < 215) bc++;
      }
      if (bc >= 4) {
        if (!inBlueRun) { inBlueRun = true; blueRunH = 1; }
        else blueRunH++;
      } else if (inBlueRun) {
        if (blueRunH >= 3) blueNameRows++;
        inBlueRun = false;
      }
    }
    if (inBlueRun && blueRunH >= 3) blueNameRows++;
    if (blueNameRows >= 2) return null;

    // 1. Tìm khối tiêu đề bảng nền xám nhạt ở 62% phía trên (hỗ trợ cả siêu thị nhỏ 2–5 NV có ảnh thấp, khối header 3 tầng chiếm 30%–55% chiều cao)
    const xStartH = Math.round(w * 0.20);
    const xEndH = Math.round(w * 0.95);
    const xStepH = Math.max(4, Math.floor((xEndH - xStartH) / 140));
    const maxHdrScanY = Math.min(h - 40, Math.round(h * 0.62));
    const hdrYs = [];
    const sampleLums = [];

    for (let y = 0; y < maxHdrScanY; y++) {
      sampleLums.length = 0;
      let neutralCnt = 0;
      for (let x = xStartH; x < xEndH; x += xStepH) {
        const p = pxAt(x, y);
        sampleLums.push(p.lum);
        if (p.sat <= 18) neutralCnt++;
      }
      if (!sampleLums.length) continue;
      if (neutralCnt / sampleLums.length < 0.72) continue;
      sampleLums.sort((a, b) => a - b);
      const p75 = sampleLums[Math.floor(sampleLums.length * 0.75)];
      if (p75 >= 175 && p75 < 243) hdrYs.push(y);
    }

    const gBands = [];
    hdrYs.forEach((y) => {
      if (!gBands.length || y - gBands[gBands.length - 1][gBands[gBands.length - 1].length - 1] > 3) {
        gBands.push([y]);
      } else {
        gBands[gBands.length - 1].push(y);
      }
    });

    const minHdrH = Math.max(44, Math.round(h * 0.055));
    const maxHdrH = Math.round(h * 0.46);
    let headerBand = null;
    gBands.forEach((b) => {
      const bh = b[b.length - 1] - b[0] + 1;
      if (bh >= minHdrH && bh <= maxHdrH) {
        if (!headerBand || bh > (headerBand[1] - headerBand[0] + 1)) {
          headerBand = [b[0], b[b.length - 1]];
        }
      }
    });
    if (!headerBand) return null;

    const hy0 = headerBand[0];
    const hy1 = headerBand[1];

    // 2. Tìm các đường kẻ dọc đậm ngăn cách từng cột chương trình trong phần thân bảng (hy1+6 .. h-14)
    const bodyY0 = Math.min(h - 12, hy1 + 6);
    const bodyY1 = Math.max(bodyY0 + 12, h - 14);
    const yStep = Math.max(2, Math.floor((bodyY1 - bodyY0) / 180));
    const ys = [];
    for (let y = bodyY0; y < bodyY1; y += yStep) ys.push(y);
    if (ys.length < 10) return null;

    const colMean = new Float32Array(w);
    let coloredBodyPx = 0;
    let bodySampleTot = 0;
    for (let x = 0; x < w; x++) {
      let sLum = 0;
      for (let i = 0; i < ys.length; i++) {
        const p = pxAt(x, ys[i]);
        sLum += p.lum;
        if (x % 6 === 0 && i % 2 === 0 && x >= w * 0.30) {
          bodySampleTot++;
          if (p.sat >= 60 && p.lum < 215) coloredBodyPx++;
        }
      }
      colMean[x] = sLum / ys.length;
    }
    // Bảng ma trận dùng chữ đen thuần (không có thanh tiến độ màu sặc sỡ như bảng cây cổ điển)
    if (bodySampleTot > 0 && (coloredBodyPx / bodySampleTot) > 0.03) return null;

    const nbr = Math.max(4, Math.round(w * 0.0025));
    const strong = [];
    const scanX0 = Math.max(nbr + 2, Math.round(w * 0.10));
    const scanX1 = Math.min(w - nbr - 2, Math.round(w * 0.96));
    for (let x = scanX0; x <= scanX1; x++) {
      const bg = (colMean[x - nbr] + colMean[x + nbr]) / 2;
      if (colMean[x] < 205 && (bg - colMean[x]) > 35) {
        strong.push({ x, lum: colMean[x] });
      }
    }

    const vGap = Math.max(6, Math.round(w * 0.004));
    const vGrps = [];
    strong.forEach((it) => {
      if (!vGrps.length || it.x - vGrps[vGrps.length - 1][vGrps[vGrps.length - 1].length - 1].x > vGap) {
        vGrps.push([it]);
      } else {
        vGrps[vGrps.length - 1].push(it);
      }
    });
    const divs = vGrps.map((g) => g.reduce((best, cur) => (cur.lum < best.lum ? cur : best), g[0]).x);
    if (divs.length < 2 || divs.length > 16) return null;

    const nvRight = divs[0];
    if (nvRight < w * 0.10 || nvRight > w * 0.30) return null;

    const gaps = [];
    for (let i = 0; i < divs.length - 1; i++) gaps.push(divs[i + 1] - divs[i]);
    const sortedGaps = [...gaps].sort((a, b) => a - b);
    const medGap = sortedGaps[Math.floor(sortedGaps.length / 2)];
    if (medGap < Math.max(70, Math.round(w * 0.065))) return null;

    // Tất cả các cột chương trình trong ma trận phải có bề rộng gần bằng nhau (loại hoàn toàn bảng 5–6 cột không đều)
    const maxAllowedDev = Math.max(12, medGap * 0.16);
    if (gaps.some((g) => Math.abs(g - medGap) > maxAllowedDev)) return null;

    const estRight = divs[divs.length - 1] + medGap;
    if (estRight < w * 0.84 || estRight > w * 1.08) return null;

    // Tìm mép phải bảng (đường kẻ dọc nhạt gần estRight)
    let rightEdge = Math.min(w - 2, Math.round(estRight));
    let bestRightFrac = 0;
    const rxStart = Math.max(divs[divs.length - 1] + Math.round(medGap * 0.88), 0);
    const rxEnd = Math.min(w - 2, Math.round(estRight) + 16);
    for (let rx = rxStart; rx <= rxEnd; rx++) {
      let c = 0;
      for (let i = 0; i < ys.length; i++) {
        const p = pxAt(rx, ys[i]);
        if (p.lum >= 195 && p.lum <= 246 && p.sat <= 18) c++;
      }
      const f = c / ys.length;
      if (f > bestRightFrac && f >= 0.55) {
        bestRightFrac = f;
        rightEdge = rx;
      }
    }

    // Tìm đường kẻ dọc phân cách STT | NHÂN VIÊN (đường kẻ nhạt liên tục theo chiều dọc)
    let sttRight = Math.round(nvRight * 0.23);
    let bestSttFrac = 0;
    const sxStart = Math.round(w * 0.018);
    const sxEnd = Math.round(nvRight * 0.42);
    for (let sx = sxStart; sx <= sxEnd; sx++) {
      let c = 0;
      for (let i = 0; i < ys.length; i++) {
        const p = pxAt(sx, ys[i]);
        if (p.lum >= 195 && p.lum <= 246 && p.sat <= 18) c++;
      }
      const f = c / ys.length;
      if (f > bestSttFrac && f >= 0.62) {
        bestSttFrac = f;
        sttRight = sx;
      }
    }

    // 3. Tìm 2 đường kẻ ngang chia 3 tầng bên trong khối tiêu đề xám (Tầng 1 Nhóm | Tầng 2 Tên CT | Tầng 3 THỰC HIỆN/TARGET)
    const hx0 = nvRight + 8;
    const hx1 = rightEdge - 8;
    const hxStep = Math.max(3, Math.floor((hx1 - hx0) / 200));
    const hLineCands = [];
    const hRowLums = [];
    for (let y = hy0 + 10; y <= hy1 - 10; y++) {
      hRowLums.length = 0;
      for (let x = hx0; x < hx1; x += hxStep) {
        hRowLums.push(pxAt(x, y).lum);
      }
      if (hRowLums.length < 10) continue;
      hRowLums.sort((a, b) => a - b);
      const p10 = hRowLums[Math.floor(hRowLums.length * 0.10)];
      const p50 = hRowLums[Math.floor(hRowLums.length * 0.50)];
      if (p50 < 228 && p10 > 170) {
        hLineCands.push({ y, p50 });
      }
    }
    const hLineGrps = [];
    hLineCands.forEach((c) => {
      if (!hLineGrps.length || c.y - hLineGrps[hLineGrps.length - 1][hLineGrps[hLineGrps.length - 1].length - 1].y > 4) {
        hLineGrps.push([c]);
      } else {
        hLineGrps[hLineGrps.length - 1].push(c);
      }
    });
    const hdrLines = hLineGrps.map((g) => g.reduce((b, cur) => (cur.p50 < b.p50 ? cur : b), g[0]).y);
    const hdrH = hy1 - hy0;
    const b1End = hdrLines.length >= 2 ? hdrLines[0] : Math.round(hy0 + hdrH * 0.28);
    const b2End = hdrLines.length >= 2 ? hdrLines[hdrLines.length - 1] : Math.round(hy0 + hdrH * 0.72);

    const band1 = { y0: hy0 + 2, y1: Math.max(hy0 + 8, b1End - 2) };
    const band2 = { y0: b1End + 2, y1: Math.max(b1End + 12, b2End - 2) };
    const band3 = { y0: b2End + 2, y1: Math.max(b2End + 10, hy1 - 2) };

    // 4. Dựng tọa độ từng cột chương trình (mỗi CT chia 2 cột con THỰC HIỆN | TARGET)
    const progCols = divs.map((dx, idx) => {
      const px0 = dx;
      const px1 = idx + 1 < divs.length ? divs[idx + 1] : rightEdge;
      const estMid = Math.round((px0 + px1) / 2);
      let mid = estMid;
      let bestMidFrac = 0;
      for (let mx = Math.max(px0 + 8, estMid - 8); mx <= Math.min(px1 - 8, estMid + 8); mx++) {
        let c = 0;
        for (let i = 0; i < ys.length; i++) {
          const p = pxAt(mx, ys[i]);
          if (p.lum >= 200 && p.lum <= 247 && p.sat <= 18) c++;
        }
        const f = c / ys.length;
        if (f > bestMidFrac && f >= 0.55) {
          bestMidFrac = f;
          mid = mx;
        }
      }
      return {
        index: idx,
        x0: px0,
        x1: px1,
        mid,
        headerRect: { x0: px0 + 3, x1: px1 - 3, y0: band2.y0, y1: band2.y1 },
        actualRect: { x0: px0 + 3, x1: mid - 2 },
        targetRect: { x0: mid + 2, x1: px1 - 3 }
      };
    });

    // 5. Dò các dòng dữ liệu thân bảng (TỔNG + các dòng nhân viên):
    // Ưu tiên bám đúng đường kẻ ngang phân ô của bảng để KHÔNG BAO GIỜ tách tên NV bọc 2 dòng (VD: "Nguyễn Thị Bích" / "Duyên") thành 2 nhân viên riêng!
    const nvX0 = sttRight + 5;
    const nvX1 = nvRight - 5;
    const sttX0 = Math.max(4, Math.round(sttRight * 0.25));
    const sttX1 = Math.max(sttX0 + 6, sttRight - 3);

    const hGridRaw = [];
    const hgx0 = nvRight + 6;
    const hgx1 = rightEdge - 6;
    const hgxStep = Math.max(3, Math.floor((hgx1 - hgx0) / 180));
    const hgxCnt = Math.max(1, Math.ceil((hgx1 - hgx0) / hgxStep));
    for (let y = hy1 + 2; y < h - 2; y++) {
      let gc = 0;
      for (let x = hgx0; x < hgx1; x += hgxStep) {
        const p = pxAt(x, y);
        if (p.lum >= 182 && p.lum <= 243 && p.sat <= 18) gc++;
      }
      if (gc / hgxCnt >= 0.60) hGridRaw.push(y);
    }
    const hGridBands = [];
    hGridRaw.forEach((y) => {
      if (!hGridBands.length || y - hGridBands[hGridBands.length - 1][hGridBands[hGridBands.length - 1].length - 1] > 1) {
        hGridBands.push([y]);
      } else {
        hGridBands[hGridBands.length - 1].push(y);
      }
    });
    const hDivYs = [hy1];
    hGridBands.forEach((gb) => {
      const bh = gb[gb.length - 1] - gb[0] + 1;
      if (bh <= 6) {
        const cy = Math.round((gb[0] + gb[gb.length - 1]) / 2);
        if (cy - hDivYs[hDivYs.length - 1] >= 18) hDivYs.push(cy);
      } else if (bh >= 18 && bh <= 78 && gb[0] <= hy1 + 10) {
        // Dòng TỔNG có nền tô xám/xanh nhạt liền ngay dưới header -> mép dưới của nó là ranh giới với NV #1
        const botY = gb[gb.length - 1];
        if (botY - hDivYs[hDivYs.length - 1] >= 18) hDivYs.push(botY);
      }
    });
    if (h - 2 - hDivYs[hDivYs.length - 1] >= 18) hDivYs.push(h - 2);

    const gridRows = [];
    if (hDivYs.length >= 3) {
      for (let gi = 0; gi < hDivYs.length - 1; gi++) {
        const cellY0 = hDivYs[gi] + 2;
        const cellY1 = hDivYs[gi + 1] - 2;
        const cellH = cellY1 - cellY0;
        if (cellH < 16 || cellH > Math.max(120, Math.round(h * 0.28))) continue;
        let minInkY = cellY1;
        let maxInkY = cellY0;
        let nvDark = 0;
        for (let y = cellY0; y <= cellY1; y++) {
          let dc = 0;
          for (let x = nvX0; x < nvX1; x += 2) {
            if (pxAt(x, y).lum < 150) dc++;
          }
          if (dc >= 3) {
            nvDark += dc;
            if (y < minInkY) minInkY = y;
            if (y > maxInkY) maxInkY = y;
          }
        }
        if (nvDark < 10) continue;
        let sttDark = 0;
        for (let y = cellY0 + 2; y < cellY1 - 2; y++) {
          for (let x = sttX0; x < sttX1; x++) {
            if (pxAt(x, y).lum < 150) sttDark++;
          }
        }
        gridRows.push({
          y0: minInkY,
          y1: maxInkY,
          cellY0,
          cellY1,
          cy: Math.round((cellY0 + cellY1) / 2),
          hasSttInk: sttDark >= 6,
          leftPct: (nvX0 / Math.max(1, w)) * 100,
          star: false,
          barColor: 'none',
          indentLevel: gridRows.length === 0 && sttDark < 6 ? 'program' : 'staff'
        });
      }
    }

    let rows = null;
    if (gridRows.length >= 2 && gridRows.some((r, idx) => idx > 0 && r.hasSttInk)) {
      rows = gridRows;
    } else {
      const inkYs = [];
      for (let y = hy1 + 2; y < h - 4; y++) {
        let dc = 0;
        for (let x = nvX0; x < nvX1; x += 2) {
          if (pxAt(x, y).lum < 150) dc++;
        }
        if (dc >= 3) inkYs.push(y);
      }

      const rBands = [];
      inkYs.forEach((y) => {
        if (!rBands.length || y - rBands[rBands.length - 1][rBands[rBands.length - 1].length - 1] > 4) {
          rBands.push([y]);
        } else {
          rBands[rBands.length - 1].push(y);
        }
      });
      const rawValid = rBands.filter((b) => (b[b.length - 1] - b[0] + 1) >= 6);
      // Gộp dòng chữ bọc thứ 2 của cùng 1 tên NV khi không có số STT và nằm sát dòng trên (<= 14px)
      const validBands = [];
      rawValid.forEach((b) => {
        if (!validBands.length) {
          validBands.push([...b]);
          return;
        }
        const prev = validBands[validBands.length - 1];
        const gap = b[0] - prev[prev.length - 1];
        if (gap <= 14) {
          let sttDarkB = 0;
          for (let y = b[0]; y <= b[b.length - 1]; y++) {
            for (let x = sttX0; x < sttX1; x++) {
              if (pxAt(x, y).lum < 150) sttDarkB++;
            }
          }
          if (sttDarkB < 4) {
            prev.push(...b);
            return;
          }
        }
        validBands.push([...b]);
      });
      if (validBands.length < 2) return null;

      const cys = validBands.map((b) => (b[0] + b[b.length - 1]) / 2);
      const diffs = [];
      for (let i = 0; i < cys.length - 1; i++) diffs.push(cys[i + 1] - cys[i]);
      diffs.sort((a, b) => a - b);
      const rowStep = diffs.length ? diffs[Math.floor(diffs.length / 2)] : 42;

      rows = validBands.map((b, idx) => {
        const cy = cys[idx];
        const cellY0 = idx === 0 ? (hy1 + 2) : Math.round((cys[idx - 1] + cy) / 2) + 1;
        const cellY1 = idx === validBands.length - 1
          ? Math.min(h - 2, Math.round(cy + rowStep / 2) - 1)
          : Math.round((cy + cys[idx + 1]) / 2) - 1;

        let sttDark = 0;
        for (let y = cellY0 + 2; y < cellY1 - 2; y++) {
          for (let x = sttX0; x < sttX1; x++) {
            if (pxAt(x, y).lum < 150) sttDark++;
          }
        }
        return {
          y0: b[0],
          y1: b[b.length - 1],
          cellY0,
          cellY1,
          cy: Math.round(cy),
          hasSttInk: sttDark >= 6,
          leftPct: (nvX0 / Math.max(1, w)) * 100,
          star: false,
          barColor: 'none',
          indentLevel: idx === 0 && sttDark < 6 ? 'program' : 'staff'
        };
      });
    }

    return {
      layout: 'matrix_staff',
      width: w,
      height: h,
      hasHeaderBand: true,
      headerTopY: hy0,
      headerBottomY: hy1,
      band1,
      band2,
      band3,
      sttRight,
      nvRight,
      rightEdge,
      progCols,
      rows,
      coloredBarRows: 0,
      staffIndentRows: Math.max(0, rows.length - 1),
      programIndentRows: progCols.length,
      colMap: {
        name: { x0: nvX0, x1: nvX1 }
      }
    };
  }

  // ---------------- PHÁT HIỆN HÌNH HỌC MA TRẬN % NHÂN VIÊN GỌN (MẪU MỚI: 1–3 NHÓM CE/DV/ICT · 1 CỘT %/CT) ----------------
  function detectCompactPctMatrixGeometry(canvas, d, w, h, pxAt) {
    if (!canvas || w < 640 || h < 180) return null;

    // 0. Loại trừ bảng Doanh thu QĐ NV (tên NV chữ xanh dương)
    let blueNameRows = 0;
    const bScanX0 = Math.round(w * 0.02);
    const bScanX1 = Math.round(w * 0.22);
    let inBlue = false;
    let blueH = 0;
    for (let y = Math.round(h * 0.14); y < Math.round(h * 0.94); y += 2) {
      let bc = 0;
      for (let x = bScanX0; x < bScanX1; x += 3) {
        const p = pxAt(x, y);
        if ((p.b - p.r) >= 24 && p.lum < 215) bc++;
      }
      if (bc >= 4) {
        if (!inBlue) { inBlue = true; blueH = 1; } else blueH++;
      } else if (inBlue) {
        if (blueH >= 3) blueNameRows++;
        inBlue = false;
      }
    }
    if (inBlue && blueH >= 3) blueNameRows++;
    if (blueNameRows >= 2) return null;

    // 1. Tìm khối tiêu đề bảng nền xám trung tính 2 tầng (Tầng 1 Nhóm CE/DV/ICT | Tầng 2 Tên CT (DT/SL))
    const xStartH = Math.round(w * 0.10);
    const xEndH = Math.round(w * 0.95);
    const xStepH = Math.max(4, Math.floor((xEndH - xStartH) / 140));
    const maxHdrScanY = Math.min(h - 40, Math.round(h * 0.50));
    const hdrYs = [];
    const sampleLums = [];
    for (let y = 0; y < maxHdrScanY; y++) {
      sampleLums.length = 0;
      let neutralCnt = 0;
      for (let x = xStartH; x < xEndH; x += xStepH) {
        const p = pxAt(x, y);
        sampleLums.push(p.lum);
        if (p.sat <= 12) neutralCnt++;
      }
      if (!sampleLums.length || (neutralCnt / sampleLums.length) < 0.80) continue;
      sampleLums.sort((a, b) => a - b);
      const p75 = sampleLums[Math.floor(sampleLums.length * 0.75)];
      if (p75 >= 175 && p75 <= 241) hdrYs.push(y);
    }
    const gBands = [];
    hdrYs.forEach((y) => {
      if (!gBands.length || y - gBands[gBands.length - 1][gBands[gBands.length - 1].length - 1] > 3) gBands.push([y]);
      else gBands[gBands.length - 1].push(y);
    });
    const minHdrH = Math.max(36, Math.round(h * 0.08));
    const maxHdrH = Math.round(h * 0.42);
    let headerBand = null;
    gBands.forEach((b) => {
      const bh = b[b.length - 1] - b[0] + 1;
      if (bh >= minHdrH && bh <= maxHdrH) {
        if (!headerBand || bh > (headerBand[1] - headerBand[0] + 1)) headerBand = [b[0], b[b.length - 1]];
      }
    });
    if (!headerBand) return null;
    const hy0 = headerBand[0];
    const hy1 = headerBand[1];

    // 2. Tìm các đường kẻ dọc ĐẬM ngăn cách NHÂN VIÊN | Nhóm CE | Nhóm DV | Nhóm ICT
    const bodyY0 = Math.min(h - 12, hy1 + 8);
    const bodyY1 = Math.max(bodyY0 + 16, h - 10);
    const yStep = Math.max(2, Math.floor((bodyY1 - bodyY0) / 140));
    const ys = [];
    for (let y = bodyY0; y < bodyY1; y += yStep) ys.push(y);
    if (ys.length < 10) return null;

    const colMean = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      let sLum = 0;
      for (let i = 0; i < ys.length; i++) sLum += pxAt(x, ys[i]).lum;
      colMean[x] = sLum / ys.length;
    }

    const nbr = Math.max(4, Math.round(w * 0.0025));
    const strong = [];
    for (let x = Math.max(nbr + 2, Math.round(w * 0.05)); x <= Math.min(w - nbr - 2, Math.round(w * 0.96)); x++) {
      const bg = (colMean[x - nbr] + colMean[x + nbr]) / 2;
      if (colMean[x] < 215 && (bg - colMean[x]) > 20) {
        strong.push({ x, lum: colMean[x] });
      }
    }
    const vGap = Math.max(6, Math.round(w * 0.004));
    const vGrps = [];
    strong.forEach((it) => {
      if (!vGrps.length || it.x - vGrps[vGrps.length - 1][vGrps[vGrps.length - 1].length - 1].x > vGap) vGrps.push([it]);
      else vGrps[vGrps.length - 1].push(it);
    });
    const groupDivs = vGrps.map((g) => g.reduce((best, cur) => (cur.lum < best.lum ? cur : best), g[0]).x);
    if (!groupDivs.length || groupDivs.length > 5) return null;

    const nvRight = groupDivs[0];
    if (nvRight < w * 0.045 || nvRight > w * 0.28) return null;

    // Tìm mép phải bảng (đường viền xám đậm nhất nằm ngay trước vùng nền trắng bên trong bảng, bỏ qua lề xám nhạt ngoài trang)
    let rightEdge = w - 4;
    let seenOuterBorder = false;
    let bestRightLum = 255;
    for (let x = w - 3; x >= Math.round(w * 0.86); x--) {
      const m = colMean[x];
      if (!seenOuterBorder) {
        if (m < bestRightLum) {
          bestRightLum = m;
          rightEdge = x;
        }
        if (m >= 249 && bestRightLum <= 244) {
          seenOuterBorder = true;
          break;
        }
      }
    }
    if (!seenOuterBorder && bestRightLum > 244) {
      rightEdge = w - 4;
    }
    if (rightEdge - nvRight < w * 0.50) return null;

    // Tìm đường kẻ dọc phân cách STT | NHÂN VIÊN
    let sttRight = Math.round(nvRight * 0.23);
    let bestSttFrac = 0;
    for (let sx = Math.max(8, Math.round(w * 0.01)); sx <= Math.round(nvRight * 0.42); sx++) {
      let c = 0;
      for (let i = 0; i < ys.length; i++) {
        const p = pxAt(sx, ys[i]);
        if (p.lum >= 185 && p.lum <= 248 && p.sat <= 22) c++;
      }
      const f = c / ys.length;
      if (f > bestSttFrac && f >= 0.50) {
        bestSttFrac = f;
        sttRight = sx;
      }
    }

    // 3. Dò đường kẻ dọc nhạt giữa các cột chương trình để xác định bước rộng cột đơn baseColW
    const faintRaw = [];
    for (let x = nvRight; x <= rightEdge + 1; x++) {
      let c = 0;
      for (let i = 0; i < ys.length; i++) {
        const p = pxAt(x, ys[i]);
        if (p.lum >= 170 && p.lum <= 248 && p.sat <= 25) c++;
      }
      if (c / ys.length >= 0.52) faintRaw.push(x);
    }
    const faintGrps = [];
    faintRaw.forEach((x) => {
      if (!faintGrps.length || x - faintGrps[faintGrps.length - 1][faintGrps[faintGrps.length - 1].length - 1] > 4) faintGrps.push([x]);
      else faintGrps[faintGrps.length - 1].push(x);
    });
    const faintCenters = faintGrps.map((g) => Math.round(g.reduce((a, b) => a + b, 0) / g.length));

    const faintGaps = [];
    for (let i = 0; i < faintCenters.length - 1; i++) {
      const g = faintCenters[i + 1] - faintCenters[i];
      if (g >= 24 && g <= Math.round(w * 0.14)) faintGaps.push(g);
    }
    if (!faintGaps.length) return null;
    faintGaps.sort((a, b) => a - b);
    const minG = faintGaps[0];
    const baseCluster = faintGaps.filter((g) => g <= minG * 1.24);
    const baseColW = baseCluster[Math.floor(baseCluster.length / 2)];
    if (!Number.isFinite(baseColW) || baseColW < 24 || baseColW > Math.round(w * 0.14)) return null;

    // Dựng danh sách nhóm (VD: CE | DV | ICT) & chia đều chính xác số cột trong mỗi nhóm theo baseColW
    const groupEdges = [...groupDivs];
    if (rightEdge - groupEdges[groupEdges.length - 1] >= baseColW * 0.75) {
      groupEdges.push(rightEdge);
    }
    if (groupEdges.length < 2) return null;

    // Tìm đường kẻ ngang chia Tầng 1 (Nhóm CE/DV/ICT) và Tầng 2 (Tên chương trình) bên trong khối header
    const hdrH = hy1 - hy0 + 1;
    let b1End = Math.round(hy0 + hdrH * 0.30);
    let bestHScore = 255;
    const hScanX0 = nvRight + 8;
    const hScanX1 = rightEdge - 8;
    const hScanStep = Math.max(4, Math.floor((hScanX1 - hScanX0) / 180));
    const hRowLums = [];
    for (let y = hy0 + Math.max(10, Math.round(hdrH * 0.18)); y <= hy0 + Math.round(hdrH * 0.45); y++) {
      hRowLums.length = 0;
      for (let x = hScanX0; x < hScanX1; x += hScanStep) hRowLums.push(pxAt(x, y).lum);
      if (hRowLums.length < 10) continue;
      hRowLums.sort((a, b) => a - b);
      const p50 = hRowLums[Math.floor(hRowLums.length * 0.50)];
      const p10 = hRowLums[Math.floor(hRowLums.length * 0.10)];
      if (p50 < bestHScore && p10 > 180 && p50 < 232) {
        bestHScore = p50;
        b1End = y;
      }
    }
    const band1 = { y0: hy0 + 1, y1: Math.max(hy0 + 8, b1End - 1) };
    const band2 = { y0: b1End + 1, y1: Math.max(b1End + 12, hy1 - 1) };

    const groupSpans = [];
    const progCols = [];
    for (let gi = 0; gi < groupEdges.length - 1; gi++) {
      const gx0 = groupEdges[gi];
      const gx1 = groupEdges[gi + 1];
      const spanW = gx1 - gx0;
      const nCols = Math.max(1, Math.round(spanW / baseColW));
      const actualCW = spanW / nCols;
      if (Math.abs(actualCW - baseColW) > Math.max(6, baseColW * 0.16)) return null;
      const colStart = progCols.length;
      for (let k = 0; k < nCols; k++) {
        const cx0 = Math.round(gx0 + k * actualCW);
        const cx1 = Math.round(gx0 + (k + 1) * actualCW);
        progCols.push({
          index: progCols.length,
          groupIdx: gi,
          x0: cx0,
          x1: cx1,
          headerRect: { x0: cx0 + 2, x1: cx1 - 2, y0: band2.y0, y1: band2.y1 }
        });
      }
      groupSpans.push({
        groupIdx: gi,
        x0: gx0,
        x1: gx1,
        colStart,
        colEnd: progCols.length - 1,
        headerRect: { x0: gx0 + 4, x1: gx1 - 4, y0: band1.y0, y1: band1.y1 }
      });
    }
    if (progCols.length < 4) return null;

    // 4. Dò toàn bộ các dòng dữ liệu (dòng TỔNG + 1..N dòng nhân viên) qua dải chữ cột NHÂN VIÊN
    const nvX0 = sttRight + 2;
    const nvX1 = nvRight - 2;
    const sttX0 = Math.max(2, Math.round(sttRight * 0.15));
    const sttX1 = Math.max(sttX0 + 4, sttRight - 2);

    const inkYs = [];
    for (let y = hy1 + 1; y < h - 2; y++) {
      let dc = 0;
      for (let x = nvX0; x < nvX1; x++) {
        if (pxAt(x, y).lum < 165) dc++;
      }
      if (dc >= 4) inkYs.push(y);
    }
    const rBands = [];
    inkYs.forEach((y) => {
      if (!rBands.length || y - rBands[rBands.length - 1][rBands[rBands.length - 1].length - 1] > 3) rBands.push([y]);
      else rBands[rBands.length - 1].push(y);
    });
    const validBands = rBands.filter((b) => (b[b.length - 1] - b[0] + 1) >= 4);
    if (validBands.length < 2) return null;

    const cys = validBands.map((b) => (b[0] + b[b.length - 1]) / 2);
    const rDiffs = [];
    for (let i = 0; i < cys.length - 1; i++) rDiffs.push(cys[i + 1] - cys[i]);
    rDiffs.sort((a, b) => a - b);
    const rowStep = rDiffs.length ? rDiffs[Math.floor(rDiffs.length / 2)] : 21;

    const rows = validBands.map((b, idx) => {
      const cy = cys[idx];
      const cellY0 = idx === 0 ? (hy1 + 1) : (Math.round((cys[idx - 1] + cy) / 2) + 1);
      const cellY1 = idx === validBands.length - 1
        ? Math.min(h - 2, Math.round(cy + rowStep / 2))
        : (Math.round((cy + cys[idx + 1]) / 2) - 1);
      let sttDark = 0;
      for (let y = Math.max(cellY0, b[0] - 1); y <= Math.min(cellY1, b[b.length - 1] + 1); y++) {
        for (let x = sttX0; x < sttX1; x++) {
          if (pxAt(x, y).lum < 165) sttDark++;
        }
      }
      return {
        y0: b[0],
        y1: b[b.length - 1],
        cellY0,
        cellY1,
        cy: Math.round(cy),
        hasSttInk: sttDark >= 3,
        leftPct: (nvX0 / Math.max(1, w)) * 100,
        star: false,
        barColor: 'none',
        indentLevel: idx === 0 && sttDark < 3 ? 'program' : 'staff'
      };
    });

    // 5. Cổng xác thực: dòng TỔNG (Row 0) phải có >= 50% số cột chứa chữ % có màu (đỏ / xanh lá) tách rõ khỏi nền ô & watermark!
    let coloredTongCols = 0;
    const r0 = rows[0];
    const rsTmp = [];
    const gsTmp = [];
    const bsTmp = [];
    for (let ci = 0; ci < progCols.length; ci++) {
      const pc = progCols[ci];
      const cx0 = pc.x0 + 2;
      const cx1 = pc.x1 - 2;
      const cy0 = r0.cellY0 + 1;
      const cy1 = r0.cellY1 - 1;
      if (cx1 - cx0 < 8 || cy1 - cy0 < 6) continue;
      rsTmp.length = 0;
      gsTmp.length = 0;
      bsTmp.length = 0;
      for (let y = cy0; y <= cy1; y++) {
        for (let x = cx0; x <= cx1; x++) {
          const p = pxAt(x, y);
          rsTmp.push(p.r);
          gsTmp.push(p.g);
          bsTmp.push(p.b);
        }
      }
      rsTmp.sort((a, b) => a - b);
      gsTmp.sort((a, b) => a - b);
      bsTmp.sort((a, b) => a - b);
      const n = rsTmp.length;
      if (!n) continue;
      const bgR = rsTmp[Math.floor(n * 0.75)];
      const bgG = gsTmp[Math.floor(n * 0.75)];
      const bgB = bsTmp[Math.floor(n * 0.75)];
      let colorTextPx = 0;
      for (let y = cy0; y <= cy1; y++) {
        for (let x = cx0; x <= cx1; x++) {
          const p = pxAt(x, y);
          const dr = bgR - p.r;
          const dg = bgG - p.g;
          const db = bgB - p.b;
          const dist = Math.max(dr, dg, db);
          const cdrop = dist - Math.min(dr, dg, db);
          if (cdrop >= 22 && dist >= 28) colorTextPx++;
        }
      }
      if (colorTextPx >= 6) coloredTongCols++;
    }
    if (coloredTongCols < Math.max(4, Math.floor(progCols.length * 0.50))) return null;

    return {
      layout: 'matrix_pct_staff',
      width: w,
      height: h,
      hasHeaderBand: true,
      headerTopY: hy0,
      headerBottomY: hy1,
      band1,
      band2,
      sttRight,
      nvRight,
      rightEdge,
      groupSpans,
      progCols,
      rows,
      coloredBarRows: coloredTongCols,
      staffIndentRows: Math.max(0, rows.length - 1),
      programIndentRows: progCols.length,
      colMap: {
        name: { x0: nvX0, x1: nvX1 }
      }
    };
  }

  // ---------------- PHÁT HIỆN HÌNH HỌC BẢNG THI ĐUA NHÂN VIÊN (HỖ TRỢ MA TRẬN MỚI, LƯỚI KẺ Ô 5–6 CỘT & CÂY THANH TIẾN ĐỘ) ----------------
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

    // -1a. Ưu tiên kiểm tra Ma trận % gọn mới (1–3 nhóm CE/DV/ICT · mỗi CT 1 cột % màu trực tiếp)
    const compactPctMatrix = detectCompactPctMatrixGeometry(canvas, d, w, h, pxAt);
    if (compactPctMatrix) return compactPctMatrix;

    // -1b. Kiểm tra Ma trận theo Nhân viên mẫu 2 cột con (THỰC HIỆN | TARGET)
    const matrixGeom = detectStaffMatrixGeometry(canvas, d, w, h, pxAt);
    if (matrixGeom) return matrixGeom;

    function classifyRelativeIndents(rowList) {
      const allLefts = rowList.map((r) => r.leftPct).filter((v) => Number.isFinite(v));
      const nonStarLefts = rowList.filter((r) => !r.star).map((r) => r.leftPct).filter((v) => Number.isFinite(v));
      const minLeft = allLefts.length ? Math.min(...allLefts) : 0;
      const maxNonStar = nonStarLefts.length ? Math.max(...nonStarLefts) : minLeft;
      const spread = maxNonStar - minLeft;

      let staffIndentRows = 0;
      let programIndentRows = 0;

      const classified = rowList.map((r) => {
        let indentLevel = 'program';
        if (r.star) {
          indentLevel = 'program';
          programIndentRows++;
        } else if (spread >= 2.0) {
          const delta = r.leftPct - minLeft;
          if (delta >= 3.2 || (r.leftPct >= 6.4 && delta >= 2.0)) {
            indentLevel = 'staff';
            staffIndentRows++;
          } else if (delta >= 1.3) {
            indentLevel = 'store';
          } else {
            indentLevel = 'program';
            programIndentRows++;
          }
        } else if (r.leftPct >= 6.4) {
          // Ảnh chụp toàn bộ cùng 1 lề rộng (VD: ảnh cuộn chỉ toàn dòng NV, hoặc bảng phẳng cắt rộng lề)
          indentLevel = 'uniform';
          staffIndentRows++;
        } else {
          indentLevel = 'program';
          programIndentRows++;
        }
        return { ...r, indentLevel };
      });
      return { rows: classified, staffIndentRows, programIndentRows };
    }

    // 0. Kiểm tra cấu trúc Bảng Kẻ Ô (6 cột: CHƯƠNG TRÌNH | THỰC HIỆN | TARGET | % HT | % HT DỰ KIẾN | HẠNG VÙNG, hoặc 5 cột)
    const vRaw = [];
    const yV0 = Math.round(h * 0.08);
    const yV1 = Math.round(h * 0.94);
    const yVStep = Math.max(2, Math.floor((yV1 - yV0) / 260));
    const yVCount = Math.max(1, Math.ceil((yV1 - yV0) / yVStep));
    for (let x = Math.round(w * 0.22); x < Math.round(w * 0.995); x++) {
      let gCnt = 0;
      for (let y = yV0; y < yV1; y += yVStep) {
        const p = pxAt(x, y);
        if (p.lum >= 192 && p.lum <= 248 && p.sat <= 16) gCnt++;
      }
      if (gCnt / yVCount >= 0.65) vRaw.push(x);
    }
    const vLines = [];
    vRaw.forEach((x) => {
      if (!vLines.length || x - vLines[vLines.length - 1][vLines[vLines.length - 1].length - 1] > 6) vLines.push([x]);
      else vLines[vLines.length - 1].push(x);
    });
    const vCenters = vLines.map((c) => Math.round(c.reduce((a, b) => a + b, 0) / c.length));

    const hRaw = [];
    const xH0 = Math.round(w * 0.03);
    const xH1 = Math.round(w * 0.97);
    const xHStep = Math.max(2, Math.floor((xH1 - xH0) / 220));
    const xHCount = Math.max(1, Math.ceil((xH1 - xH0) / xHStep));
    for (let y = 0; y < h; y++) {
      let gCnt = 0;
      for (let x = xH0; x < xH1; x += xHStep) {
        const p = pxAt(x, y);
        if (p.lum >= 192 && p.lum <= 248 && p.sat <= 16) gCnt++;
      }
      if (gCnt / xHCount >= 0.65) hRaw.push(y);
    }
    const hLines = [];
    hRaw.forEach((y) => {
      // Tách cụm theo từng dải liền nhau (gap > 1) để KHÔNG gộp nhầm viền đôi <thead>/<tbody> (cách nhau 2–4px) thành 1 khối dày rồi loại nhầm!
      if (!hLines.length || y - hLines[hLines.length - 1][hLines[hLines.length - 1].length - 1] > 1) hLines.push([y]);
      else hLines[hLines.length - 1].push(y);
    });
    // Giữ các đường kẻ ngang thực sự (cao <= 14px), tránh nhầm nền tô xám cả dòng dữ liệu (cao >= 30px) là đường kẻ
    const hCenters = hLines
      .filter((c) => (c[c.length - 1] - c[0] + 1) <= 14)
      .map((c) => Math.round(c.reduce((a, b) => a + b, 0) / c.length));
    // Nếu tiêu đề bảng ở đầu ảnh có nền xám dính liền viền dưới (cao > 14px), vẫn giữ mép dưới làm ranh giới tách dòng #1!
    hLines.forEach((c) => {
      const bandH = c[c.length - 1] - c[0] + 1;
      const bottomY = c[c.length - 1];
      if (bandH > 14 && c[0] <= h * 0.14 && bottomY <= h * 0.22) {
        if (!hCenters.some((hc) => Math.abs(hc - bottomY) <= 10)) {
          hCenters.push(bottomY);
        }
      }
    });
    hCenters.sort((a, b) => a - b);

    const innerV6 = vCenters.filter((x) => x >= w * 0.28 && x <= w * 0.94);
    if (innerV6.length >= 4 && hCenters.length >= 3) {
      const is6Col = innerV6.length >= 5 &&
        innerV6[0] >= w * 0.28 && innerV6[0] <= w * 0.44 &&
        innerV6[4] >= w * 0.80 && innerV6[4] <= w * 0.94;
      const is5Col = !is6Col && innerV6.length >= 4 &&
        innerV6[0] >= w * 0.28 && innerV6[0] <= w * 0.46 &&
        innerV6[3] >= w * 0.78 && innerV6[3] <= w * 0.94;

      if (is6Col || is5Col) {
        const v0 = innerV6[0], v1 = innerV6[1], v2 = innerV6[2], v3 = innerV6[3];
        const v4 = is6Col ? innerV6[4] : null;
        const rightEdge = vCenters[vCenters.length - 1] > (is6Col ? v4 : v3) + 20 ? vCenters[vCenters.length - 1] - 2 : w - 4;
        const nameLeftX = Math.round(w * 0.052);
        // Với bảng 5 cột kẻ ô (CHƯƠNG TRÌNH | THỰC HIỆN | TARGET | % DỰ KIẾN HOÀN THÀNH [thanh tiến độ + số %] | HẠNG VÙNG):
        // Cột thứ 4 (v2..v3) rất rộng vì chứa cả thanh tiến độ + % lũy kế nhỏ lẫn % dự kiến bên phải!
        // Phải tách riêng vùng chữ % dự kiến ở phần bên phải (sau khe trắng cuối thanh tiến độ) để KHÔNG bao giờ dính % lũy kế vào % dự kiến!
        let proj5ColRect = { x0: v2 + 2, x1: v3 - 2 };
        if (is5Col && (v3 - v2) >= Math.round(w * 0.18)) {
          const innerW = v3 - v2;
          const scan0 = v2 + Math.round(innerW * 0.56);
          const scan1 = v3 - 2;
          const rowSampleY0 = hCenters.length ? Math.min(h - 10, hCenters[0] + 6) : Math.round(h * 0.06);
          const rowSampleY1 = Math.round(h * 0.96);
          const yStep5 = Math.max(2, Math.floor((rowSampleY1 - rowSampleY0) / 260));
          const colInk5 = new Uint16Array(w);
          const colCol5 = new Uint16Array(w);
          for (let x = scan0; x <= scan1; x++) {
            let ic = 0, cc = 0;
            for (let y = rowSampleY0; y < rowSampleY1; y += yStep5) {
              const p = pxAt(x, y);
              if (p.sat >= 30 && p.lum <= 224) { cc++; ic++; }
              else if (p.lum <= 165) ic++;
            }
            colInk5[x] = ic;
            colCol5[x] = cc;
          }
          // Tìm khe trắng rộng nhất giữa thanh tiến độ (bên trái) và cụm số % dự kiến (bên phải)
          let bestGapStart = -1, bestGapLen = 0, curGapStart = -1, curGapLen = 0;
          const gapSearchEnd = v2 + Math.round(innerW * 0.88);
          for (let x = scan0; x <= gapSearchEnd; x++) {
            if (colInk5[x] <= 2) {
              if (curGapStart === -1) curGapStart = x;
              curGapLen++;
              if (curGapLen > bestGapLen) {
                bestGapLen = curGapLen;
                bestGapStart = curGapStart;
              }
            } else {
              curGapStart = -1;
              curGapLen = 0;
            }
          }
          if (bestGapStart !== -1 && bestGapLen >= Math.max(4, Math.round(w * 0.008))) {
            proj5ColRect = { x0: Math.max(v2 + Math.round(innerW * 0.64), bestGapStart + bestGapLen - 3), x1: v3 - 2 };
          } else {
            // Dự phòng an toàn: lấy 28% bên phải của cột % Dự kiến hoàn thành (nằm hoàn toàn bên phải thanh tiến độ & mũi tên »)
            proj5ColRect = { x0: v2 + Math.round(innerW * 0.72), x1: v3 - 2 };
          }
        }

        const colMap = is6Col
          ? {
            name: { x0: nameLeftX, x1: v0 - 2 },
            actual: { x0: v0 + 2, x1: v1 - 2 },
            target: { x0: v1 + 2, x1: v2 - 2 },
            cumPct: { x0: v2 + 2, x1: v3 - 2 },
            projected: { x0: v3 + 2, x1: v4 - 2 },
            rank: { x0: v4 + 2, x1: rightEdge }
          }
          : {
            name: { x0: nameLeftX, x1: v0 - 2 },
            actual: { x0: v0 + 2, x1: v1 - 2 },
            target: { x0: v1 + 2, x1: v2 - 2 },
            projected: proj5ColRect,
            rank: { x0: v3 + 2, x1: rightEdge }
          };

        // Bao gồm cả dải phía trên hCenters[0] (nếu ảnh cắt giữa bảng) và phía dưới hCenters[last]
        const cellBounds = [];
        if (hCenters[0] >= 24) cellBounds.push([2, hCenters[0] - 2]);
        for (let i = 0; i < hCenters.length - 1; i++) {
          cellBounds.push([hCenters[i] + 2, hCenters[i + 1] - 2]);
        }
        if (h - hCenters[hCenters.length - 1] >= 24) {
          cellBounds.push([hCenters[hCenters.length - 1] + 2, h - 2]);
        }

        const gridRows = [];
        let coloredBarRows = 0;
        const pctRect = colMap.projected;

        cellBounds.forEach(([cellY0, cellY1]) => {
          if (cellY1 - cellY0 < 18) return;
          let darkNamePx = 0;
          let leftX = w;
          let goldPx = 0;
          let greenPx = 0;
          let amberPx = 0;
          let redPx = 0;
          let coloredAnyPx = 0;

          for (let y = cellY0 + 3; y < cellY1 - 3; y += 2) {
            for (let x = nameLeftX; x < colMap.name.x1 - 4; x += 2) {
              const p = pxAt(x, y);
              if (p.lum < 155) {
                darkNamePx++;
                if (x < leftX) leftX = x;
              }
              if (x < Math.round(w * 0.14) && p.r > 185 && p.g > 130 && p.b < 95) goldPx++;
            }
            for (let x = pctRect.x0 + 2; x < pctRect.x1 - 2; x += 2) {
              const p = pxAt(x, y);
              if (p.sat < 30 || p.lum > 228) continue;
              coloredAnyPx++;
              if (p.g > p.r + 16 && p.g > p.b + 10) greenPx++;
              else if (p.r > 155 && p.g > 95 && p.g < 215 && p.b < 115 && (p.r - p.b) >= 35) amberPx++;
              else if (p.r > 145 && (p.r - p.g) >= 22 && (p.r - p.b) >= 22) redPx++;
            }
          }
          if (darkNamePx < 6) return;

          const barColor = (greenPx >= amberPx && greenPx >= redPx && greenPx >= 4)
            ? 'green'
            : ((amberPx >= redPx && amberPx >= 4) ? 'amber' : ((redPx >= 4 || coloredAnyPx >= 10) ? 'red' : 'none'));
          if (barColor !== 'none') coloredBarRows++;

          gridRows.push({
            y0: cellY0,
            y1: cellY1,
            cellY0,
            cellY1,
            cy: Math.round((cellY0 + cellY1) / 2),
            leftPct: (leftX / Math.max(1, w)) * 100,
            star: goldPx >= Math.max(8, Math.round(w * 0.008)),
            barColor
          });
        });

        if (gridRows.length >= 2) {
          const { rows: classifiedRows, staffIndentRows, programIndentRows } = classifyRelativeIndents(gridRows);
          const hasHeaderBand = hCenters[0] < h * 0.14;
          return {
            layout: is6Col ? 'bordered_6col' : 'bordered_5col',
            width: w,
            height: h,
            hasHeaderBand,
            headerBottomY: hasHeaderBand ? hCenters[1] || hCenters[0] : 0,
            rows: classifiedRows,
            coloredBarRows,
            staffIndentRows,
            programIndentRows,
            colMap
          };
        }
      }
    }

    // 1. Bố cục cổ điển (thanh tiến độ màu, không kẻ khung dọc)
    // Tìm thanh tiêu đề bảng xám nhạt — CHỐNG nhầm dòng chương trình/siêu thị có nền xám nhạt ở ảnh chụp cuộn #2, #3, #4!
    const yStartScan = Math.max(12, Math.round(w * 0.03));
    const yEndScan = Math.min(h - 10, Math.round(w * 0.24));
    let inGray = false;
    let grayStart = 0;
    let headerBand = null;

    const bandHasProgressBar = (yA, yB) => {
      let cPx = 0;
      for (let y = Math.max(0, yA); y < Math.min(h, yB); y += 2) {
        for (let x = Math.round(w * 0.58); x < Math.round(w * 0.80); x += 4) {
          const p = pxAt(x, y);
          if (p.sat >= 62 && p.lum < 215) cPx++;
        }
      }
      return cPx >= 6;
    };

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
        if (y - grayStart >= Math.max(14, Math.round(w * 0.018))) {
          // Chỉ nhận là header bảng nếu bản thân nó KHÔNG chứa thanh tiến độ màu VÀ phía trên nó KHÔNG có dòng dữ liệu (thanh màu)
          if (!bandHasProgressBar(grayStart, y) && !bandHasProgressBar(2, Math.max(2, grayStart - 4))) {
            headerBand = [grayStart, y];
            break;
          }
        }
        inGray = false;
      }
    }
    if (!headerBand && inGray && (yEndScan - grayStart >= 14)) {
      if (!bandHasProgressBar(grayStart, yEndScan) && !bandHasProgressBar(2, Math.max(2, grayStart - 4))) {
        headerBand = [grayStart, yEndScan];
      }
    }

    const hasHeaderBand = Boolean(headerBand);
    const tableStartY = headerBand ? (headerBand[1] + 2) : 4;

    // 2. Quét các dải chữ đậm (lọc sạch watermark lum > 155) ở cột tên bên trái x = 1.5%..36%
    // Đồng thời quét dải chữ số bên phải (x = 37%..60%) để KHÔNG BAO GIỜ gộp nhầm 2 dòng NV sát nhau thành 1 dòng!
    const xL0 = Math.round(w * 0.015);
    const xL1 = Math.round(w * 0.36);
    const xN0 = Math.round(w * 0.37);
    const xN1 = Math.round(w * 0.60);
    const darkCounts = new Uint16Array(h);
    const numCounts = new Uint16Array(h);
    for (let y = tableStartY; y < h - 2; y++) {
      let cnt = 0;
      for (let x = xL0; x < xL1; x += 2) {
        if (pxAt(x, y).lum < 155) cnt++;
      }
      darkCounts[y] = cnt;
      let ncnt = 0;
      for (let x = xN0; x < xN1; x += 3) {
        if (pxAt(x, y).lum < 155) ncnt++;
      }
      numCounts[y] = ncnt;
    }

    const rawBands = [];
    let inB = false;
    let s = 0;
    for (let y = tableStartY; y < h - 2; y++) {
      if (darkCounts[y] >= 2 && !inB) {
        inB = true;
        s = y;
      } else if (darkCounts[y] < 2 && inB) {
        rawBands.push([s, y]);
        inB = false;
      }
    }
    if (inB) rawBands.push([s, h - 2]);

    const bandHeights = rawBands.map((b) => b[1] - b[0]).filter((bh) => bh >= 6 && bh <= 36).sort((a, b) => a - b);
    const medianLineH = bandHeights.length ? bandHeights[Math.floor(bandHeights.length / 2)] : 14;
    // Khoảng gộp chặt giữa 2 dòng chữ bọc trong CÙNG 1 tên chương trình (<= 55% chiều cao chữ, tối đa 9px)
    const tightWrapGap = Math.max(4, Math.min(9, Math.round(medianLineH * 0.55)));

    const hasSeparateNumericLines = (prevB, nextB) => {
      let topNum = 0;
      for (let y = Math.max(tableStartY, prevB[0]); y < Math.min(h - 2, prevB[1]); y++) {
        if (numCounts[y] >= 2) topNum++;
      }
      if (topNum < 4) return false;
      let botNum = 0;
      for (let y = Math.max(tableStartY, nextB[0]); y < Math.min(h - 2, nextB[1]); y++) {
        if (numCounts[y] >= 2) botNum++;
      }
      if (botNum < 4) return false;
      // Chỉ coi là 2 dòng số riêng biệt khi có khe trắng cắt ngang vùng số giữa 2 dòng (không phải 1 số căn giữa chung của dòng bọc 2 hàng!)
      const gA = Math.max(tableStartY, prevB[1] - 1);
      const gB = Math.min(h - 2, nextB[0] + 1);
      let gapWhiteRows = 0;
      for (let y = gA; y <= gB; y++) {
        if (numCounts[y] < 2) gapWhiteRows++;
      }
      return gapWhiteRows >= 2;
    };
    const hasDividerBetween = (yA, yB) => hCenters.some((hy) => hy >= yA && hy <= yB);

    const merged = [];
    rawBands.forEach((b) => {
      if (!merged.length) {
        merged.push([b[0], b[1]]);
        return;
      }
      const prev = merged[merged.length - 1];
      const gap = b[0] - prev[1];
      // Chỉ gộp khi 2 dải cực sát nhau (cùng 1 tên CT xuống dòng), KHÔNG có đường kẻ ngang ngăn cách,
      // và KHÔNG phải 2 dòng có 2 hàng số tách biệt nhau!
      const canMergeWrap = gap <= tightWrapGap &&
        !hasDividerBetween(prev[1], b[0]) &&
        !hasSeparateNumericLines(prev, b);
      if (canMergeWrap) {
        prev[1] = b[1];
      } else {
        merged.push([b[0], b[1]]);
      }
    });

    const minRowTextH = Math.max(5, Math.round(w * 0.005));
    const maxRowTextH = Math.max(78, Math.round(w * 0.10));
    const candidateRows = merged
      .filter((b) => (b[1] - b[0]) >= minRowTextH && (b[1] - b[0]) <= maxRowTextH)
      .map((b) => ({ y0: b[0], y1: b[1], cy: Math.round((b[0] + b[1]) / 2) }));

    // 3. Đo độ thụt lề trái leftX (%), sao vàng ★, màu thanh tiến độ (58%..78%)
    let coloredBarRows = 0;
    const rawRows = candidateRows.map((rc) => {
      let leftX = w;
      let goldPx = 0;
      let greenPx = 0;
      let amberPx = 0;
      let redPx = 0;
      let trackPx = 0;
      let trackWhiteBgPx = 0;
      let pctGreenPx = 0;
      let pctAmberPx = 0;
      let pctRedPx = 0;
      const yA = Math.max(tableStartY, rc.y0 - 4);
      const yB = Math.min(h - 1, rc.y1 + 6);

      for (let y = yA; y <= yB; y++) {
        for (let x = xL0; x < xL1; x++) {
          const p = pxAt(x, y);
          if (p.lum < 155 && x < leftX) leftX = x;
          if (x < w * 0.11 && p.r > 185 && p.g > 130 && p.b < 95) goldPx++;
        }
      }
      for (let y = Math.max(0, rc.cy - 10); y <= Math.min(h - 1, rc.cy + 14); y += 2) {
        for (let x = Math.round(w * 0.58); x < Math.round(w * 0.78); x += 3) {
          const p = pxAt(x, y);
          if (p.lum >= 195 && p.lum <= 245 && p.sat <= 16) trackPx++;
          else if (p.lum >= 247 && p.sat <= 12) trackWhiteBgPx++;
          if (p.sat < 62) continue;
          if (p.g > p.r + 22 && p.g > p.b + 12) greenPx++;
          else if (p.r > 180 && p.g > 105 && p.g < 215 && p.b < 85) amberPx++;
          else if (p.r > 170 && p.g < 105 && p.b < 115) redPx++;
        }
        for (let x = Math.round(w * 0.79); x < Math.round(w * 0.90); x += 2) {
          const p = pxAt(x, y);
          if (p.sat < 30 || p.lum > 228) continue;
          if (p.g > p.r + 16 && p.g > p.b + 10) pctGreenPx++;
          else if (p.r > 155 && p.g > 95 && p.g < 215 && p.b < 115 && (p.r - p.b) >= 35) pctAmberPx++;
          else if (p.r > 145 && (p.r - p.g) >= 22 && (p.r - p.b) >= 22) pctRedPx++;
        }
      }

      let barColor = (greenPx >= amberPx && greenPx >= redPx && greenPx >= 5)
        ? 'green'
        : ((amberPx >= redPx && amberPx >= 5) ? 'amber' : (redPx >= 5 ? 'red' : 'none'));
      if (barColor === 'none' && trackPx >= 10 && trackWhiteBgPx >= 16) {
        if (pctGreenPx >= pctAmberPx && pctGreenPx >= pctRedPx && pctGreenPx >= 4) barColor = 'green';
        else if (pctAmberPx >= pctRedPx && pctAmberPx >= 4) barColor = 'amber';
        else if (pctRedPx >= 4) barColor = 'red';
      }
      if (barColor !== 'none') coloredBarRows++;

      return {
        ...rc,
        leftPct: (leftX / Math.max(1, w)) * 100,
        star: goldPx >= Math.max(8, Math.round(w * 0.008)),
        barColor
      };
    });

    const { rows: classifiedRows, staffIndentRows, programIndentRows } = classifyRelativeIndents(rawRows);

    const colMap = {
      name: { x0: Math.round(w * 0.015), x1: Math.round(w * 0.368) },
      actual: { x0: Math.round(w * 0.368), x1: Math.round(w * 0.482) },
      target: { x0: Math.round(w * 0.482), x1: Math.round(w * 0.585) },
      projected: { x0: Math.round(w * 0.788), x1: Math.round(w * 0.896) },
      rank: { x0: Math.round(w * 0.896), x1: Math.round(w * 0.995) }
    };

    // Tự căn chỉnh cột % Dự kiến nếu vị trí thanh tiến độ dịch nhẹ trên màn hình rộng/hẹp
    if (classifiedRows.length >= 3 && coloredBarRows >= 2) {
      const scanStartX = Math.round(w * 0.64);
      const scanEndX = Math.round(w * 0.94);
      const barOrInk = new Uint16Array(w);
      const txtInk = new Uint16Array(w);
      for (let x = scanStartX; x <= scanEndX; x++) {
        let bCnt = 0;
        let tCnt = 0;
        for (let rIdx = 0; rIdx < classifiedRows.length; rIdx++) {
          const rc = classifiedRows[rIdx];
          let trackPx = 0;
          let hasTxt = false;
          for (let y = Math.max(0, rc.y0 - 4); y <= Math.min(h - 1, rc.y1 + 4); y += 2) {
            const p = pxAt(x, y);
            const isCol = p.sat >= 28 && p.lum <= 224;
            const isDk = p.lum <= 165;
            const isTrk = p.lum >= 195 && p.lum <= 246 && p.sat <= 16;
            if (isCol || isDk) { hasTxt = true; trackPx += 2; }
            else if (isTrk) trackPx++;
          }
          if (trackPx >= 3) bCnt++;
          if (hasTxt) tCnt++;
        }
        barOrInk[x] = bCnt;
        txtInk[x] = tCnt;
      }
      const gutterMinW = Math.max(4, Math.round(w * 0.005));
      const barThresh = Math.max(2, Math.floor(classifiedRows.length * 0.45));
      const gutterMax = Math.max(1, Math.floor(classifiedRows.length * 0.15));
      let seenBar = false, lastBarX = 0, barRightX = 0, runEmpty = 0;
      for (let x = scanStartX; x <= Math.round(w * 0.85); x++) {
        if (barOrInk[x] >= barThresh) { seenBar = true; lastBarX = x; runEmpty = 0; }
        else if (seenBar && x >= Math.round(w * 0.70) && barOrInk[x] <= gutterMax) {
          runEmpty++;
          if (runEmpty >= gutterMinW) { barRightX = lastBarX; break; }
        } else runEmpty = 0;
      }
      const cSearch0 = barRightX >= Math.round(w * 0.68) ? barRightX + gutterMinW : Math.round(w * 0.74);
      const mergeGapX = Math.max(8, Math.round(w * 0.012));
      const clusters = [];
      let cur = null;
      for (let x = cSearch0; x <= scanEndX; x++) {
        if (txtInk[x] >= 1) {
          if (!cur) cur = { x0: x, x1: x, peak: txtInk[x] };
          else if (x - cur.x1 <= mergeGapX) { cur.x1 = x; if (txtInk[x] > cur.peak) cur.peak = txtInk[x]; }
          else { clusters.push(cur); cur = { x0: x, x1: x, peak: txtInk[x] }; }
        }
      }
      if (cur) clusters.push(cur);
      const minPeak = Math.max(2, Math.ceil(classifiedRows.length * 0.5));
      const projClIdx = clusters.findIndex((cl) => (
        cl.x0 > cSearch0 && cl.peak >= minPeak &&
        cl.x0 >= Math.round(w * 0.73) && cl.x0 <= Math.round(w * 0.87) &&
        cl.x1 <= Math.round(w * 0.945) && (cl.x1 - cl.x0) >= Math.round(w * 0.025) && (cl.x1 - cl.x0) <= Math.round(w * 0.16)
      ));
      if (projClIdx !== -1) {
        const cl = clusters[projClIdx];
        const nextCl = clusters[projClIdx + 1] || null;
        const padX = Math.max(5, Math.round(w * 0.006));
        const leftLim = barRightX >= Math.round(w * 0.68) ? (barRightX + 2) : Math.round(w * 0.73);
        const rightLim = nextCl ? Math.max(cl.x1 + 2, Math.floor((cl.x1 + nextCl.x0) / 2)) : Math.min(w - 2, Math.round(w * 0.945));
        const rx0 = Math.max(leftLim, cl.x0 - padX);
        const rx1 = Math.min(rightLim, cl.x1 + padX);
        if (rx1 - rx0 >= Math.round(w * 0.032)) {
          colMap.projected = { x0: rx0, x1: rx1 };
          colMap.rank = { x0: Math.max(rx1, Math.round(w * 0.885)), x1: Math.round(w * 0.995) };
        }
      }
    }

    return {
      layout: 'classic_bar',
      width: w,
      height: h,
      hasHeaderBand,
      headerBottomY: tableStartY,
      rows: classifiedRows,
      coloredBarRows,
      staffIndentRows,
      programIndentRows,
      colMap
    };
  }

  function isStaffContestImage(canvas) {
    if (!canvas) return false;
    const geom = detectStaffContestGeometry(canvas);
    if (geom.layout === 'matrix_staff' || geom.layout === 'matrix_pct_staff') return true;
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
    const isBordered = geom.layout === 'bordered_6col' || geom.layout === 'bordered_5col';
    const maxAllowedBaseLeft = isBordered ? 9.5 : 5.2;
    const hasMultiLevelIndent = (maxNonStarLeft - minNonStarLeft) >= 2.0 && minLeft <= maxAllowedBaseLeft;
    const hasParentAndStaff = geom.programIndentRows >= 1 && (maxNonStarLeft - minLeft) >= 2.4 && minLeft <= (isBordered ? 9.0 : 4.6);
    return hasMultiLevelIndent || hasParentAndStaff;
  }

  // ---------------- DỰNG ẢNH SẠCH WATERMARK (BATCH TÊN + Ô SỐ RIÊNG PSM-7 CHỐNG RỚT DÒNG) ----------------
  function buildSlotStripForBatch(srcCanvas, rowBatch, colRect, opts = {}) {
    const scale = opts.scale || 2.2;
    const stripGoldStars = Boolean(opts.stripGoldStars);
    const padX = 18;
    const padY = 16;
    const maxSrcH = rowBatch.reduce((acc, rm) => {
      const y0 = rm.cellY0 !== undefined ? rm.cellY0 : Math.max(0, rm.y0 - 4);
      const y1 = rm.cellY1 !== undefined ? rm.cellY1 : Math.min(srcCanvas.height, rm.y1 + 5);
      return Math.max(acc, Math.max(8, y1 - y0));
    }, 18);
    // Không bao giờ nén chữ dòng bọc 2–3 dòng: nâng slotH động theo chiều cao thực tế của dòng cao nhất trong lô!
    const slotH = opts.slotH
      ? Math.max(opts.slotH, Math.round(maxSrcH * Math.min(scale, 2.0)) + 16)
      : Math.max(54, Math.round(maxSrcH * Math.min(scale, 2.0)) + 16);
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
      const srcY0 = rm.cellY0 !== undefined ? rm.cellY0 : Math.max(0, rm.y0 - 4);
      const srcY1 = rm.cellY1 !== undefined ? rm.cellY1 : Math.min(srcCanvas.height, rm.y1 + 5);
      const sh = Math.max(8, srcY1 - srcY0);
      const fitScale = Math.min(scale, (slotH - 10) / sh);
      const drawH = Math.max(10, Math.round(sh * fitScale));
      const drawW = Math.min(outW - padX * 2, Math.round(sw * fitScale));
      const dy = padY + idx * slotH + Math.floor((slotH - drawH) / 2);
      ctx.drawImage(srcCanvas, colRect.x0, srcY0, sw, sh, padX, dy, drawW, drawH);
    });

    const img = ctx.getImageData(0, 0, outW, outH);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isGoldStar = stripGoldStars && r > 125 && g > 70 && b < 120 && (r - b) >= 40;
      const isColoredInk = !isGoldStar && sat >= 42 && lum <= 212;
      const isDarkInk = !isGoldStar && lum <= 168;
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

  function renderSingleNameCellCanvas(srcCanvas, rm, colRect, opts = {}) {
    const srcY0 = rm.cellY0 !== undefined ? rm.cellY0 : Math.max(0, rm.y0 - 3);
    const srcY1 = rm.cellY1 !== undefined ? rm.cellY1 : Math.min(srcCanvas.height, rm.y1 + 4);
    const sw = Math.max(10, Math.round(colRect.x1 - colRect.x0));
    const sh = Math.max(8, srcY1 - srcY0);
    const boldOnly = Boolean(opts && opts.boldOnly);

    const rawC = document.createElement('canvas');
    rawC.width = sw;
    rawC.height = sh;
    const rawCtx = rawC.getContext('2d', { willReadFrequently: true });
    rawCtx.fillStyle = '#ffffff';
    rawCtx.fillRect(0, 0, sw, sh);
    rawCtx.drawImage(srcCanvas, colRect.x0, srcY0, sw, sh, 0, 0, sw, sh);

    const img = rawCtx.getImageData(0, 0, sw, sh);
    const d = img.data;
    const lumThresh = boldOnly ? 142 : 182;

    // 1. Tẩy nền, watermark chéo & sao vàng ★ thành nền trắng tinh, chữ đen sắc nét
    const colInkCounts = new Int32Array(sw);
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const isGoldStar = r > 125 && g > 70 && b < 120 && (r - b) >= 40;
        const isColoredInk = !isGoldStar && sat >= 42 && lum <= 212;
        const isDarkInk = !isGoldStar && lum <= lumThresh;
        let v = 255;
        if (isColoredInk) {
          v = 18;
        } else if (isDarkInk) {
          v = boldOnly
            ? Math.max(0, Math.min(255, Math.round((lum - 35) * 2.25)))
            : Math.max(0, Math.min(255, Math.round((lum - 42) * 1.9)));
        }
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
        if (v < 210) colInkCounts[x]++;
      }
    }

    // 2. Xóa nút tròn ⊖ / ⊕ (hoặc cạnh bị cắt sát mép trái x < 42px) nếu ngăn cách với chữ chính bởi khoảng trắng >= 12px
    let eraseUntilX = 0;
    let x = 0;
    const maxIconScanX = Math.min(sw, 56);
    while (x < maxIconScanX && colInkCounts[x] === 0) x++;
    if (x < 28) {
      const iconStart = x;
      while (x < maxIconScanX && colInkCounts[x] > 0) x++;
      const iconEnd = x;
      let gap = 0;
      while (x < sw && colInkCounts[x] === 0) {
        gap++;
        x++;
      }
      const iconW = iconEnd - iconStart;
      if (iconW > 0 && iconW <= 38 && gap >= 12 && x < sw - 20) {
        eraseUntilX = iconEnd;
      }
    }
    if (eraseUntilX > 0) {
      for (let y = 0; y < sh; y++) {
        for (let ex = 0; ex < eraseUntilX; ex++) {
          const i = (y * sw + ex) * 4;
          d[i] = d[i + 1] = d[i + 2] = 255;
        }
      }
    }

    // 3. Cắt sát khung mực thực tế để tránh khoảng trắng khổng lồ làm Tesseract PSM-6 bỏ sót dòng!
    let minX = sw, minY = sh, maxX = -1, maxY = -1, inkPx = 0;
    for (let y = 0; y < sh; y++) {
      for (let xx = eraseUntilX; xx < sw; xx++) {
        const v = d[(y * sw + xx) * 4];
        if (v < 210) {
          inkPx++;
          if (xx < minX) minX = xx;
          if (xx > maxX) maxX = xx;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    rawCtx.putImageData(img, 0, 0);

    if (inkPx < 16 || maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false, inkHeight: 0 };
    }

    const cropX0 = Math.max(0, minX - 4);
    const cropY0 = Math.max(0, minY - 4);
    const cropX1 = Math.min(sw, maxX + 5);
    const cropY1 = Math.min(sh, maxY + 5);
    const cw = Math.max(8, cropX1 - cropX0);
    const ch = Math.max(8, cropY1 - cropY0);

    // Tự co tỉ lệ tối ưu cho Tesseract LSTM (1 dòng cao ~46px, 2–3 dòng giữ scale 1.6–2.3)
    const scale = ch <= 32 ? Math.min(2.8, Math.max(2.0, 50 / ch)) : Math.min(2.3, Math.max(1.6, 130 / ch));
    const pad = 20;
    const outW = Math.round(cw * scale) + pad * 2;
    const outH = Math.round(ch * scale) + pad * 2;

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rawC, cropX0, cropY0, cw, ch, pad, pad, Math.round(cw * scale), Math.round(ch * scale));

    return { canvas: c, hasInk: true, inkHeight: ch };
  }

  async function ocrNameCell(srcCanvas, rm, colRect, workerVie) {
    if (!colRect || !workerVie) return '';
    const isUsableText = (txt) => {
      const t = String(txt || '').trim();
      if (!t || t.length < 2) return false;
      const alnum = stripVn(t).replace(/[^a-z0-9]/g, '');
      if (alnum.length < 2) return false;
      if (/^(?:dt|sl|ot|or|br)$/i.test(alnum)) return false;
      return true;
    };
    const readTextFromRes = (res) => (res && res.data && res.data.text)
      ? res.data.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(' ')
      : '';

    const cell1 = renderSingleNameCellCanvas(srcCanvas, rm, colRect, { boldOnly: false });
    if (!cell1.hasInk || !cell1.canvas) return '';
    try {
      const r1 = await workerVie.recognize(cell1.canvas);
      const t1 = readTextFromRes(r1);
      if (isUsableText(t1)) return t1;

      // Lượt dự phòng 2: chỉ giữ chữ đen đậm (tẩy sạch khung pill/dòng id mờ) để đọc sắc nét dòng chính
      const cell2 = renderSingleNameCellCanvas(srcCanvas, rm, colRect, { boldOnly: true });
      if (cell2.hasInk && cell2.canvas) {
        const r2 = await workerVie.recognize(cell2.canvas);
        const t2 = readTextFromRes(r2);
        if (isUsableText(t2)) return t2;

        // Lượt dự phòng 3: đổi tạm PSM-7 (single line) cho dòng ngắn như "Sim + VAS DT"
        if (typeof workerVie.setParameters === 'function') {
          try {
            await workerVie.setParameters({ tessedit_pageseg_mode: '7' });
            const r3 = await workerVie.recognize(cell2.canvas);
            const t3 = readTextFromRes(r3);
            await workerVie.setParameters({ tessedit_pageseg_mode: '6' });
            if (isUsableText(t3)) return t3;
          } catch (e2) {
            try { await workerVie.setParameters({ tessedit_pageseg_mode: '6' }); } catch (e3) { }
          }
        }
      }
      return t1;
    } catch (e) {
      return '';
    }
  }

  function renderCleanNumericCellCanvas(srcCanvas, rect, opts = {}) {
    const sw = Math.max(4, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(4, Math.round(rect.y1 - rect.y0));
    const highContrast = Boolean(opts && opts.highContrast);

    const rawC = document.createElement('canvas');
    rawC.width = sw;
    rawC.height = sh;
    const rawCtx = rawC.getContext('2d', { willReadFrequently: true });
    rawCtx.fillStyle = '#ffffff';
    rawCtx.fillRect(0, 0, sw, sh);
    rawCtx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, 0, 0, sw, sh);

    const img = rawCtx.getImageData(0, 0, sw, sh);
    const d = img.data;
    let minX = sw, minY = sh, maxX = -1, maxY = -1, inkPx = 0;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC - minC;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        const isColoredInk = sat >= 26 && lum <= 228;
        const isDarkInk = lum <= 172;
        let v = 255;
        if (isColoredInk) {
          v = highContrast
            ? Math.max(0, Math.min(255, Math.round((minC - 68) * 1.65)))
            : Math.max(0, Math.min(255, Math.round((minC - 48) * 1.38)));
        } else if (isDarkInk) {
          v = highContrast
            ? Math.max(0, Math.min(255, Math.round((lum - 55) * 2.0)))
            : Math.max(0, Math.min(255, Math.round((lum - 45) * 1.75)));
        }
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
        if (v < 228) {
          inkPx++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    rawCtx.putImageData(img, 0, 0);

    if (inkPx < 4 || maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false, isDashOnly: false };
    }

    const inkW = maxX - minX + 1;
    const inkH = maxY - minY + 1;
    // Bỏ qua gạch ngang "—" trống (chiều cao <= 4px, tỉ lệ rộng/cao >= 2.2) để không chạy OCR vô ích
    const isDashOnly = inkH <= 4 && inkW >= inkH * 2.2;
    if (isDashOnly) {
      return { canvas: null, hasInk: false, isDashOnly: true };
    }

    const cropX0 = Math.max(0, minX - 2);
    const cropY0 = Math.max(0, minY - 2);
    const cropX1 = Math.min(sw, maxX + 3);
    const cropY1 = Math.min(sh, maxY + 3);
    const cw = Math.max(4, cropX1 - cropX0);
    const ch = Math.max(4, cropY1 - cropY0);

    const targetH = Math.max(44, Math.min(64, Math.round(ch * 3.1)));
    const scale = targetH / ch;
    const pad = 16;
    const outW = Math.round(cw * scale) + pad * 2;
    const outH = Math.round(ch * scale) + pad * 2;

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(rawC, cropX0, cropY0, cw, ch, pad, pad, Math.round(cw * scale), Math.round(ch * scale));

    return { canvas: out, hasInk: true, isDashOnly: false };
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
    const calcExactCum = (actual, target, cumPct) => {
      if (Number.isFinite(actual) && Number.isFinite(target) && target > 0) {
        return (actual / target) * 100;
      }
      return (Number.isFinite(cumPct) && cumPct > 0) ? cumPct : null;
    };

    const collectRatioInto = (arr, actual, target, cumPct, projPct, weight = 1) => {
      const exactCum = calcExactCum(actual, target, cumPct);
      if (exactCum && exactCum > 3 && Number.isFinite(projPct) && projPct > 3) {
        const r = projPct / exactCum;
        if (r >= 0.95 && r <= 3.5) {
          for (let k = 0; k < weight; k++) arr.push(r);
        }
      }
    };

    // Tìm hệ số dự kiến chuẩn (tỷ lệ projPct / cumPct) bằng cụm đồng thuận dày nhất (±0.025),
    // ưu tiên cụm r > 1.02 nếu cùng tồn tại nhiều dòng bị đọc nhầm % lũy kế (r ≈ 1.00)
    const findConsensusRatio = (arr) => {
      if (!arr.length) return { ratio: null, count: 0 };
      const sorted = [...arr].sort((a, b) => a - b);
      let best = { ratio: sorted[Math.floor(sorted.length / 2)], count: 1 };
      let bestAboveOne = { ratio: null, count: 0 };

      for (let i = 0; i < sorted.length; i++) {
        const center = sorted[i];
        let cnt = 0;
        let sum = 0;
        for (let j = 0; j < sorted.length; j++) {
          if (Math.abs(sorted[j] - center) <= 0.025) {
            cnt++;
            sum += sorted[j];
          }
        }
        const avg = sum / cnt;
        if (cnt > best.count) {
          best = { ratio: avg, count: cnt };
        }
        if (avg > 1.02 && cnt > bestAboveOne.count) {
          bestAboveOne = { ratio: avg, count: cnt };
        }
      }
      // Nếu cụm r > 1.02 có ít nhất 2 mẫu đồng thuận (kể cả khi nhiều dòng NV đọc nhầm r ≈ 1.00) -> luôn ưu tiên cụm dự kiến thật!
      if (bestAboveOne.count >= 2 && Math.abs(best.ratio - 1) <= 0.025) {
        return bestAboveOne;
      }
      return best;
    };

    const ratiosByUnit = { DT: [], SL: [] };
    programs.forEach((p) => {
      const unit = p.unit === 'SL' ? 'SL' : 'DT';
      collectRatioInto(ratiosByUnit[unit], p.actual, p.target, p.cumPct, p.projPct, 2);
      (p.staff || []).forEach((st) => collectRatioInto(ratiosByUnit[unit], st.actual, st.target, st.cumPct, st.projPct, 1));
    });

    const globalDT = findConsensusRatio(ratiosByUnit.DT);
    const globalSL = ratiosByUnit.SL.length ? findConsensusRatio(ratiosByUnit.SL) : globalDT;

    const fixProj = (ratioInfo, actual, target, cumPct, projPct) => {
      // Nếu Thực hiện = 0 -> % Dự kiến phải là 0% (tránh đọc nhầm watermark thành 40%)
      if (Number.isFinite(actual) && actual === 0) {
        return 0;
      }
      const exactCum = calcExactCum(actual, target, cumPct);
      if (!exactCum || exactCum <= 0) {
        if (Number.isFinite(projPct) && Math.abs(projPct) > 5000) return 0;
        return projPct;
      }
      const med = ratioInfo && ratioInfo.ratio;
      const confident = Boolean(ratioInfo && ratioInfo.count >= 3 && med && med >= 0.95);
      const expected = (med && med >= 0.95) ? (Math.round(exactCum * med * 10) / 10) : null;
      if (projPct === null || projPct === undefined) return expected !== null ? expected : Math.round(exactCum * 10) / 10;

      // Dấu âm vô lý khi thực hiện > 0 (do dính gạch thanh tiến độ màu đỏ vào số, VD: -25.1% thay vì 25.1%)
      let p = Number(projPct);
      if (p < 0 && exactCum > 0) {
        const absP = Math.abs(p);
        if (expected !== null && Math.abs(absP - expected) <= Math.max(8, expected * 0.18)) {
          return absP;
        }
        return expected !== null ? expected : absP;
      }

      if (expected === null) return p;

      // Sửa lỗi mất dấu thập phân (VD: 1095 thay vì 109.5)
      if (Math.abs(p / 10 - expected) <= 3.5 && Math.abs(p - expected) > 15) {
        return Math.round((p / 10) * 10) / 10;
      }

      // Khi đã có hệ số dự kiến đồng thuận cao (>= 3 mẫu cùng tỷ lệ ngày):
      // 1) Bắt lỗi OCR đọc nhầm % lũy kế thay vì % dự kiến (VD: 98.3% thay vì 110.3%, 120.1% thay vì 134.8%, 17.1% thay vì 19.2%)
      if (confident && med >= 1.03 && Math.abs(p - exactCum) <= 0.7 && (expected - exactCum) >= 0.8) {
        return expected;
      }

      // 2) Chống lỗi OCR dính % lũy kế + % dự kiến thành số khổng lồ (VD: 93104.5% -> 104.5%, 85796.2% -> 96.2%, 1297145% -> 145%, 269.7% -> 69.7%)
      //    hoặc sai lệch phi lý so với quy luật tỷ lệ ngày của chính chương trình đó (VD: 44.8% thay vì 48.3%)
      const devTol = confident ? Math.max(2.5, expected * 0.065) : Math.max(18, expected * 0.30);
      const isWildHigh = p > expected + devTol;
      const isImpossibleLow = confident ? (p < expected - devTol) : (p < exactCum * 0.90 - 2);
      if (isWildHigh || isImpossibleLow) {
        // Thử tách phần đuôi số thật nếu bị dính prefix (VD: "93104.5" chứa hậu tố "104.5" khớp expected 104.5!)
        const pStr = String(Math.abs(p));
        const dotIdx = pStr.indexOf('.');
        const intPart = dotIdx >= 0 ? pStr.slice(0, dotIdx) : pStr;
        const fracPart = dotIdx >= 0 ? pStr.slice(dotIdx) : '';
        for (let cut = 1; cut < intPart.length; cut++) {
          const tailVal = Number(intPart.slice(cut) + fracPart);
          if (Number.isFinite(tailVal) && tailVal > 0 && Math.abs(tailVal - expected) <= Math.max(2.5, expected * 0.06)) {
            return Math.round(tailVal * 10) / 10;
          }
        }
        return expected;
      }
      return p;
    };

    return programs.map((p) => {
      const unit = p.unit === 'SL' ? 'SL' : 'DT';
      const progRatios = [];
      collectRatioInto(progRatios, p.actual, p.target, p.cumPct, p.projPct, 2);
      (p.staff || []).forEach((st) => collectRatioInto(progRatios, st.actual, st.target, st.cumPct, st.projPct, 1));
      const progConsensus = findConsensusRatio(progRatios);
      const globalConsensus = unit === 'SL' ? globalSL : globalDT;
      // Chỉ dùng hệ số riêng của chương trình khi chính nó có cụm dự kiến thật (r > 1.02, >= 3 mẫu).
      // TUYỆT ĐỐI không để 1 chương trình bị lỗi r ≈ 1.00 (% lũy kế) đè lên hệ số dự kiến chuẩn của toàn báo cáo!
      const progIsValidOwnDay = Boolean(progConsensus.count >= 3 && progConsensus.ratio && progConsensus.ratio > 1.02);
      const globalHasProj = Boolean(globalConsensus.count >= 2 && globalConsensus.ratio && globalConsensus.ratio > 1.02);
      const ratioInfo = progIsValidOwnDay
        ? progConsensus
        : (globalHasProj ? globalConsensus : (progConsensus.count >= 3 ? progConsensus : globalConsensus));

      const fixedP = fixProj(ratioInfo, p.actual, p.target, p.cumPct, p.projPct);
      const fixedStaff = (p.staff || []).map((st) => {
        const fp = fixProj(ratioInfo, st.actual, st.target, st.cumPct, st.projPct);
        return normalizeStaffRow({ ...st, projPct: fp }, unit);
      }).filter(Boolean);
      return normalizeProgram({ ...p, projPct: fixedP, staff: fixedStaff });
    }).filter(Boolean);
  }

  function isTableHeaderRow(rawName, actual, target, projPct) {
    const n = stripVn(rawName || '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!n) return false;
    if (/^chuong\s*trinh$/.test(n)) return true;
    const isHeaderText = (
      (n.includes('chuong trinh') && (actual === null && target === null)) ||
      ((n.includes('thuc hien') || n.includes('target') || n.includes('hang vung')) && actual === null && target === null && projPct === null)
    );
    return isHeaderText;
  }

  function buildTreeFromOcrRows({ headerText, rowMeta, nameArr, actualArr, targetArr, cumArr, projArr, rankArr }) {
    const head = parseContestHeader(headerText);
    const programs = [];
    const orphanStaff = []; // Các dòng NV xuất hiện ở đầu ảnh chụp cuộn trước dòng tên CT đầu tiên
    let currentProg = null;
    const roster = getStaffRoster();

    for (let i = 0; i < rowMeta.length; i++) {
      const rm = rowMeta[i];
      const rawName = String(nameArr[i] || '').trim();
      const rawRank = String(rankArr[i] || '').trim();
      const actual = parseNum(actualArr[i]);
      const target = parseNum(targetArr[i]);
      const cumPct = Array.isArray(cumArr) ? parsePercentNum(cumArr[i]) : null;
      const projPct = parsePercentNum(projArr[i]);
      if (!rawName && actual === null && target === null && projPct === null) continue;
      if (isTableHeaderRow(rawName, actual, target, projPct)) continue;

      const hasStRank = /\(\s*ST\s*\)/i.test(rawRank);
      const sp = splitCodeAndName(rawName);
      const cleanedProgProbe = cleanProgramNameAndUnit(rawName);
      const hasStoreCode = isStoreSubtotalName(rawName);
      const nextRawName = (i + 1 < rowMeta.length) ? String(nameArr[i + 1] || '').trim() : '';
      const nextIsStoreRow = isStoreSubtotalName(nextRawName);
      const rosterHit = (!cleanedProgProbe.isCanonical && !rm.star && !hasStoreCode && !nextIsStoreRow && (sp.code || rawName.split(/\s+/).length >= 2))
        ? matchRosterStaff({ code: sp.code, name: sp.name || rawName }, roster)
        : null;

      // Dòng có sao ★, dòng nằm ngay trước dòng tổng siêu thị (ĐML_...), hoặc khớp trực tiếp tên ngành hàng chuẩn / thẻ [DT]/[SL] -> luôn là Chương trình!
      const clearlyProgram = Boolean(
        !hasStRank &&
        !(sp.code && sp.code.length >= 4 && !hasStoreCode) &&
        !hasStoreCode &&
        !rosterHit &&
        (rm.star || nextIsStoreRow || cleanedProgProbe.isCanonical || cleanedProgProbe.hasExplicitUnit)
      );

      const looksLikeStaff = Boolean(
        !clearlyProgram && !hasStoreCode && (
          hasStRank ||
          (sp.code && sp.code.length >= 4) ||
          Boolean(rosterHit) ||
          rm.indentLevel === 'staff'
        )
      );

      const matchesParentNums = Boolean(
        currentProg &&
        actual !== null && currentProg.actual !== null && Math.abs(actual - currentProg.actual) < 0.02 &&
        target !== null && currentProg.target !== null && Math.abs(target - currentProg.target) < 0.02
      );
      const looksLikeStore = Boolean(
        !looksLikeStaff && !clearlyProgram && (
          hasStoreCode ||
          (matchesParentNums && !rm.star) ||
          (rm.indentLevel === 'store' && !cleanedProgProbe.isCanonical && /sieu thi|nguyen|tran|le loi|duong|quan|huyen|xa|phuong|thi tran|\d{1,4}[a-z]?\s+[a-z]/i.test(stripVn(rawName)))
        )
      );

      if (looksLikeStore) {
        // Nếu dòng tên chương trình ngay phía trên bị thiếu nhưng dòng tổng siêu thị có (Thực hiện, Target) khớp bảng BC Thi Đua Siêu thị -> tự khôi phục tên ngành hàng!
        if (!currentProg && actual !== null && target !== null) {
          const recovered = lookupStoreContestProgramByNumbers(actual, target);
          if (recovered && recovered.name) {
            const recProg = normalizeProgram({
              name: recovered.name,
              unit: recovered.unit,
              star: false,
              actual,
              target,
              cumPct,
              projPct,
              storeRank: rawRank,
              staff: []
            });
            if (recProg) {
              programs.push(recProg);
              currentProg = recProg;
            }
          }
        }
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
          cumPct,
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
      const { name, unit } = cleanedProgProbe;
      if (!name || name.length < 2) continue;
      const prog = normalizeProgram({
        name,
        unit,
        star: Boolean(rm.star),
        actual,
        target,
        cumPct,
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

  async function ocrNumericCell(srcCanvas, rm, colRect, workerNum, isPercent = false) {
    if (!colRect || !workerNum) return '';
    const y0 = rm.cellY0 !== undefined ? rm.cellY0 : Math.max(0, rm.y0 - 5);
    const y1 = rm.cellY1 !== undefined ? rm.cellY1 : Math.min(srcCanvas.height, rm.y1 + 6);
    const rect = { x0: colRect.x0, x1: colRect.x1, y0, y1 };
    const cell1 = renderCleanNumericCellCanvas(srcCanvas, rect, { highContrast: false });
    if (!cell1.hasInk || !cell1.canvas) return '';
    try {
      const res1 = await workerNum.recognize(cell1.canvas);
      const txt1 = (res1 && res1.data && res1.data.text) ? res1.data.text.replace(/\s+/g, ' ').trim() : '';
      if (txt1 && /\d/.test(txt1)) {
        const val = isPercent ? parsePercentNum(txt1) : parseNum(txt1);
        if (val !== null && (!isPercent || Math.abs(val) <= 3000)) return txt1;
      }
      // Thử lại độ tương phản cao nếu lượt đầu chưa đọc được chữ số hợp lệ
      const cell2 = renderCleanNumericCellCanvas(srcCanvas, rect, { highContrast: true });
      if (cell2.hasInk && cell2.canvas) {
        const res2 = await workerNum.recognize(cell2.canvas);
        const txt2 = (res2 && res2.data && res2.data.text) ? res2.data.text.replace(/\s+/g, ' ').trim() : '';
        if (txt2 && /\d/.test(txt2)) return txt2;
      }
      return txt1;
    } catch (e) {
      return '';
    }
  }

  // ---------------- BỘ ĐỌC OCR MA TRẬN NHÂN VIÊN (NHÓM DV / CE / ICT) ----------------
  function detectBand2LeadingStar(srcCanvas, rect) {
    const sw = Math.max(8, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(8, Math.round(rect.y1 - rect.y0));
    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, 0, 0, sw, sh);
    const d = ctx.getImageData(0, 0, sw, sh).data;

    let goldPx = 0;
    const rowInk = new Uint16Array(sh);
    for (let y = 0; y < sh; y++) {
      let rc = 0;
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 140) rc++;
        if (x < sw * 0.45 && r > 185 && g > 130 && b < 95) goldPx++;
      }
      rowInk[y] = rc;
    }

    // Tìm dòng chữ đầu tiên trong tiêu đề ngành hàng
    let ly0 = -1;
    for (let y = 0; y < sh; y++) {
      if (rowInk[y] >= 2) { ly0 = y; break; }
    }
    if (ly0 === -1) return { hasStar: goldPx >= 6, eraseBox: null };
    let ly1 = ly0;
    while (ly1 < sh && rowInk[ly1] >= 1) ly1++;

    const colInk = new Uint16Array(sw);
    for (let x = 0; x < sw; x++) {
      let cc = 0;
      for (let y = ly0; y < ly1; y++) {
        const i = (y * sw + x) * 4;
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum < 140) cc++;
      }
      colInk[x] = cc;
    }

    let gx0 = -1;
    for (let x = 0; x < sw; x++) {
      if (colInk[x] >= 1) { gx0 = x; break; }
    }
    if (gx0 === -1) return { hasStar: goldPx >= 6, eraseBox: null };
    let gx1 = gx0;
    while (gx1 < sw && colInk[gx1] >= 1) gx1++;

    let gapEnd = gx1;
    while (gapEnd < sw && colInk[gapEnd] === 0) gapEnd++;

    const gw = gx1 - gx0;
    const gh = ly1 - ly0;
    const gapAfter = gapEnd < sw ? (gapEnd - gx1) : 0;
    let glyphPx = 0;
    for (let x = gx0; x < gx1; x++) glyphPx += colInk[x];
    const fill = glyphPx / Math.max(1, gw * gh);

    let symMatch = 0;
    let symTot = 0;
    for (let dy = 0; dy < gh; dy++) {
      for (let dx = 0; dx < gw; dx++) {
        const i1 = ((ly0 + dy) * sw + (gx0 + dx)) * 4;
        const i2 = ((ly0 + dy) * sw + (gx1 - 1 - dx)) * 4;
        const k1 = (0.299 * d[i1] + 0.587 * d[i1 + 1] + 0.114 * d[i1 + 2]) < 140;
        const k2 = (0.299 * d[i2] + 0.587 * d[i2 + 1] + 0.114 * d[i2 + 2]) < 140;
        if (k1 || k2) {
          symTot++;
          if (k1 === k2) symMatch++;
        }
      }
    }
    const sym = symMatch / Math.max(1, symTot);

    const isBlackStar = Boolean(
      gapAfter >= Math.max(4, Math.round(gh * 0.28)) &&
      gw >= gh * 0.65 && gw <= gh * 1.40 &&
      fill >= 0.34 && fill <= 0.68 &&
      sym >= 0.72
    );

    if (isBlackStar || goldPx >= 6) {
      return {
        hasStar: true,
        eraseBox: isBlackStar ? { x0: Math.max(0, gx0 - 1), y0: Math.max(0, ly0 - 1), x1: Math.min(sw, gx1 + 1), y1: Math.min(sh, ly1 + 1) } : null
      };
    }
    return { hasStar: false, eraseBox: null };
  }

  function renderMatrixTextCellCanvas(srcCanvas, rect, opts = {}) {
    const sw = Math.max(6, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(6, Math.round(rect.y1 - rect.y0));
    const lumThresh = opts.lumThresh || 165;
    const eraseBox = opts.eraseBox || null;

    const rawC = document.createElement('canvas');
    rawC.width = sw;
    rawC.height = sh;
    const rawCtx = rawC.getContext('2d', { willReadFrequently: true });
    rawCtx.fillStyle = '#ffffff';
    rawCtx.fillRect(0, 0, sw, sh);
    rawCtx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, 0, 0, sw, sh);

    const img = rawCtx.getImageData(0, 0, sw, sh);
    const d = img.data;
    let minX = sw, minY = sh, maxX = -1, maxY = -1, inkPx = 0;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        if (eraseBox && x >= eraseBox.x0 && x < eraseBox.x1 && y >= eraseBox.y0 && y < eraseBox.y1) {
          d[i] = d[i + 1] = d[i + 2] = 255;
          d[i + 3] = 255;
          continue;
        }
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        let v = 255;
        if (lum <= lumThresh) {
          v = Math.max(0, Math.min(255, Math.round((lum - 32) * 1.95)));
        }
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
        if (v < 215) {
          inkPx++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    rawCtx.putImageData(img, 0, 0);

    if (inkPx < 8 || maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false };
    }

    const cropX0 = Math.max(0, minX - 4);
    const cropY0 = Math.max(0, minY - 4);
    const cropX1 = Math.min(sw, maxX + 5);
    const cropY1 = Math.min(sh, maxY + 5);
    const cw = Math.max(6, cropX1 - cropX0);
    const ch = Math.max(6, cropY1 - cropY0);

    const scale = opts.scale || (ch <= 24 ? Math.min(3.0, Math.max(2.2, 48 / ch)) : Math.min(2.6, Math.max(1.9, 95 / ch)));
    const pad = 20;
    const outW = Math.round(cw * scale) + pad * 2;
    const outH = Math.round(ch * scale) + pad * 2;

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(rawC, cropX0, cropY0, cw, ch, pad, pad, Math.round(cw * scale), Math.round(ch * scale));

    return { canvas: out, hasInk: true };
  }

  function prepareMatrixNumericCell(srcCanvas, rect, opts = {}) {
    const sw = Math.max(4, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(4, Math.round(rect.y1 - rect.y0));
    const highContrast = Boolean(opts && opts.highContrast);

    const rawC = document.createElement('canvas');
    rawC.width = sw;
    rawC.height = sh;
    const rawCtx = rawC.getContext('2d', { willReadFrequently: true });
    rawCtx.fillStyle = '#ffffff';
    rawCtx.fillRect(0, 0, sw, sh);
    rawCtx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, 0, 0, sw, sh);

    const img = rawCtx.getImageData(0, 0, sw, sh);
    const d = img.data;

    // 1. Cổng lọc pixel 0ms: gạch ngang "—" (lum >= 164) & watermark (lum >= 159) có 0 pixel <= 135;
    //    ngay cả chữ số nhỏ nhất ("1") có >= 14 pixel <= 120!
    //    Giữ ngưỡng mực 178/170 và đường cong êm hơn để dấu chấm thập phân "." chống rớt nét!
    let strongDarkPx = 0;
    let minX = sw, minY = sh, maxX = -1, maxY = -1;
    const inkThresh = highContrast ? 170 : 178;
    const origLums = new Float32Array(sw * sh);

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idxPx = y * sw + x;
        const i = idxPx * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        origLums[idxPx] = lum;
        if (lum <= 135) strongDarkPx++;
        let v = 255;
        if (lum <= inkThresh) {
          v = highContrast
            ? Math.max(0, Math.min(255, Math.round((lum - 52) * 1.78)))
            : Math.max(0, Math.min(255, Math.round((lum - 46) * 1.55)));
        }
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
        if (lum <= 165) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (strongDarkPx < 6 || maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false };
    }

    const inkW = maxX - minX + 1;
    const inkH = maxY - minY + 1;
    if (inkH <= 4 && inkW >= inkH * 2.2) {
      return { canvas: null, hasInk: false };
    }

    // Tăng đậm dấu chấm thập phân "." ở vùng chân chữ (35% dưới của khung mực) giữa các chữ số để Tesseract không bỏ sót (VD: 7.00, 4.62, 58.04)
    if (inkW >= 10 && inkH >= 7) {
      const dotY0 = minY + Math.floor(inkH * 0.62);
      const dotY1 = Math.min(sh - 1, maxY + 1);
      for (let x = minX + 2; x <= maxX - 2; x++) {
        // Kiểm tra cột x trống ở nửa trên (không thuộc nét dọc chữ số) nhưng có cụm tối ở chân chữ
        let upperDark = 0;
        for (let y = minY; y < dotY0; y++) {
          if (origLums[y * sw + x] <= 160) upperDark++;
        }
        if (upperDark > 0) continue;
        for (let y = dotY0; y <= dotY1; y++) {
          const lum = origLums[y * sw + x];
          if (lum <= 194) {
            const i = (y * sw + x) * 4;
            const boosted = Math.max(0, Math.min(d[i], Math.round((lum - 85) * 1.1)));
            d[i] = d[i + 1] = d[i + 2] = boosted;
          }
        }
      }
    }

    // Dấu âm bên trái (VD: "-16.29"): kiểm tra cụm mực nhỏ nằm bên trái chỉ chiếm vùng giữa theo chiều dọc
    let hasLeftMinus = false;
    if (inkW >= 14 && inkH >= 8) {
      const midY0 = minY + Math.floor(inkH * 0.30);
      const midY1 = minY + Math.ceil(inkH * 0.75);
      let leftMidInk = 0;
      let leftTopBotInk = 0;
      const probeW = Math.min(5, Math.max(3, Math.floor(inkH * 0.45)));
      for (let x = minX; x < Math.min(sw, minX + probeW); x++) {
        for (let y = minY; y <= maxY; y++) {
          const v = d[(y * sw + x) * 4];
          if (v < 210) {
            if (y >= midY0 && y <= midY1) leftMidInk++;
            else leftTopBotInk++;
          }
        }
      }
      if (leftMidInk >= 3 && leftTopBotInk === 0) hasLeftMinus = true;
    }

    // Chữ ký bitmap nhị phân kích thước thật của khung mực để gom cụm TARGET giống nhau tuyệt đối
    let bits = null;
    if (opts && opts.withSignature) {
      bits = new Uint8Array(inkW * inkH);
      for (let dy = 0; dy < inkH; dy++) {
        for (let dx = 0; dx < inkW; dx++) {
          bits[dy * inkW + dx] = d[((minY + dy) * sw + (minX + dx)) * 4] < 190 ? 1 : 0;
        }
      }
    }

    rawCtx.putImageData(img, 0, 0);

    const cropX0 = Math.max(0, minX - 3);
    const cropY0 = Math.max(0, minY - 3);
    const cropX1 = Math.min(sw, maxX + 4);
    const cropY1 = Math.min(sh, maxY + 4);
    const cw = Math.max(4, cropX1 - cropX0);
    const ch = Math.max(4, cropY1 - cropY0);

    const targetH = highContrast ? 58 : 50;
    const scale = Math.max(2.4, Math.min(4.8, targetH / ch));
    const pad = 18;
    const outW = Math.round(cw * scale) + pad * 2;
    const outH = Math.round(ch * scale) + pad * 2;

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(rawC, cropX0, cropY0, cw, ch, pad, pad, Math.round(cw * scale), Math.round(ch * scale));

    return { canvas: out, hasInk: true, inkW, inkH, bits, hasLeftMinus };
  }

  function binaryInkIoU(a, b) {
    if (!a || !b || !a.bits || !b.bits) return 0;
    if (Math.abs(a.inkW - b.inkW) > 1 || Math.abs(a.inkH - b.inkH) > 1) return 0;
    const minW = Math.min(a.inkW, b.inkW);
    const minH = Math.min(a.inkH, b.inkH);
    let bestIoU = 0;
    for (let oy = 0; oy <= Math.abs(a.inkH - b.inkH); oy++) {
      for (let ox = 0; ox <= Math.abs(a.inkW - b.inkW); ox++) {
        let inter = 0;
        let union = 0;
        for (let y = 0; y < minH; y++) {
          const ya = a.inkH > b.inkH ? y + oy : y;
          const yb = b.inkH > a.inkH ? y + oy : y;
          for (let x = 0; x < minW; x++) {
            const xa = a.inkW > b.inkW ? x + ox : x;
            const xb = b.inkW > a.inkW ? x + ox : x;
            const va = a.bits[ya * a.inkW + xa];
            const vb = b.bits[yb * b.inkW + xb];
            if (va && vb) inter++;
            if (va || vb) union++;
          }
        }
        const iou = union > 0 ? (inter / union) : 0;
        if (iou > bestIoU) bestIoU = iou;
      }
    }
    return bestIoU;
  }

  async function runParallelPool(tasks, pool, onDoneOne) {
    const workers = (Array.isArray(pool) ? pool : [pool]).filter(Boolean);
    if (!tasks.length || !workers.length) return;
    let cursor = 0;
    let done = 0;
    const total = tasks.length;
    const runners = workers.map(async (w) => {
      while (true) {
        const idx = cursor++;
        if (idx >= total) break;
        try {
          await tasks[idx](w);
        } catch (e) { }
        done++;
        if (typeof onDoneOne === 'function') onDoneOne(done, total);
      }
    });
    await Promise.all(runners);
  }

  async function ocrMatrixNumericOnce(workerNum, prepared) {
    if (!workerNum || !prepared || !prepared.hasInk || !prepared.canvas) return { text: '', val: null };
    try {
      const res = await workerNum.recognize(prepared.canvas);
      const txt = (res && res.data && res.data.text) ? res.data.text.replace(/\s+/g, ' ').trim() : '';
      let val = parseNum(txt);
      if (val !== null && val > 0 && prepared.hasLeftMinus && !/^\s*-/.test(txt)) {
        // Giữ nguyên val trước, checksum tổng sẽ xác minh thêm nếu cần
      }
      return { text: txt, val };
    } catch (e) {
      return { text: '', val: null };
    }
  }

  async function scanMatrixCanvasWithWorkers(srcCanvas, geom, workerVie, numPool, onStep) {
    const workers = (Array.isArray(numPool) ? numPool : [numPool]).filter(Boolean);
    const primaryNum = workers[0];
    const emitStep = (stepIdx, totalSteps) => {
      if (typeof onStep === 'function') onStep(stepIdx, totalSteps, geom.rows.length);
    };

    // 1. Đọc tiêu đề phía trên (trái: tên báo cáo + siêu thị, phải: Chụp lúc HH:MM DD/MM/YYYY)
    emitStep(1, 10);
    let headerText = '';
    if (geom.headerTopY > 24) {
      const topLeft = renderMatrixTextCellCanvas(srcCanvas, {
        x0: 4,
        x1: Math.round(geom.width * 0.76),
        y0: 2,
        y1: geom.headerTopY - 2
      }, { lumThresh: 172, scale: 2.0 });
      const topRight = renderMatrixTextCellCanvas(srcCanvas, {
        x0: Math.round(geom.width * 0.72),
        x1: geom.width - 4,
        y0: 2,
        y1: geom.headerTopY - 2
      }, { lumThresh: 178, scale: 2.4 });
      const parts = [];
      if (topLeft.hasInk && topLeft.canvas) {
        const rL = await workerVie.recognize(topLeft.canvas);
        if (rL && rL.data && rL.data.text) parts.push(rL.data.text.trim());
      }
      if (topRight.hasInk && topRight.canvas) {
        const rR = await workerVie.recognize(topRight.canvas);
        if (rR && rR.data && rR.data.text) parts.push(rR.data.text.trim());
      }
      headerText = parts.join('\n');
    }
    const head = parseContestHeader(headerText);

    // 2. Đọc tầng tiêu đề 1: Tên nhóm (Nhóm DV / Nhóm CE / Nhóm ICT)
    let detectedGroupId = '';
    let band1Text = '';
    const b1Cell = renderMatrixTextCellCanvas(srcCanvas, {
      x0: geom.nvRight + 6,
      x1: geom.rightEdge - 6,
      y0: geom.band1.y0,
      y1: geom.band1.y1
    }, { lumThresh: 162, scale: 2.5 });
    if (b1Cell.hasInk && b1Cell.canvas) {
      const rB1 = await workerVie.recognize(b1Cell.canvas);
      band1Text = (rB1 && rB1.data && rB1.data.text) ? rB1.data.text.replace(/\s+/g, ' ').trim() : '';
      detectedGroupId = normalizeGroupId(band1Text);
    }

    // 3. Đọc tầng tiêu đề 2: Tên từng chương trình + phát hiện dấu sao ★ (đen hoặc vàng)
    emitStep(2, 10);
    const progMeta = [];
    for (let ci = 0; ci < geom.progCols.length; ci++) {
      const pc = geom.progCols[ci];
      const starProbe = detectBand2LeadingStar(srcCanvas, pc.headerRect);
      const hdrCell = renderMatrixTextCellCanvas(srcCanvas, pc.headerRect, {
        lumThresh: 165,
        eraseBox: starProbe.eraseBox
      });
      let rawHdr = '';
      if (hdrCell.hasInk && hdrCell.canvas) {
        const rH = await workerVie.recognize(hdrCell.canvas);
        rawHdr = (rH && rH.data && rH.data.text)
          ? rH.data.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(' ')
          : '';
      }
      const hasStarTxt = /[★☆⭐*]/.test(rawHdr);
      const cleaned = cleanProgramNameAndUnit(rawHdr);
      const finalName = cleaned.name || rawHdr || `Chương trình ${ci + 1}`;
      const strictGid = detectedGroupId || classifyContestGroupStrict(finalName);
      progMeta.push({
        colIndex: ci,
        rawHeader: rawHdr,
        name: finalName,
        unit: cleaned.unit || 'DT',
        star: Boolean(starProbe.hasStar || hasStarTxt),
        groupId: strictGid
      });
    }
    // Nếu tiêu đề tầng 1 (Nhóm DV / CE / ICT) đọc thiếu -> bầu chọn theo nhóm chiếm đa số trong chính ảnh ma trận này
    let majorityGid = detectedGroupId;
    if (!majorityGid) {
      const cnts = { ict: 0, service: 0, cegd: 0 };
      progMeta.forEach((pm) => { if (pm.groupId && cnts[pm.groupId] !== undefined) cnts[pm.groupId]++; });
      const ranked = Object.entries(cnts).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] > 0) majorityGid = ranked[0][0];
    }
    progMeta.forEach((pm) => {
      pm.groupId = majorityGid || pm.groupId || classifyContestGroup(pm.name);
    });

    // 4. Đọc cột NHÂN VIÊN (lô 1 lần siêu nhanh + dự phòng từng ô nếu dòng nào ngắn/rớt mã NV)
    emitStep(3, 10);
    const rowCount = geom.rows.length;
    const staffNamesRaw = new Array(rowCount).fill('');
    const nameStrip = buildSlotStripForBatch(srcCanvas, geom.rows, geom.colMap.name, { scale: 2.5, stripGoldStars: false });
    const rNames = await workerVie.recognize(nameStrip.canvas);
    const mappedNames = mapOcrLinesToSlots(rNames && rNames.data && rNames.data.lines, rowCount, nameStrip.slotH, nameStrip.padY);

    let summaryRowIdx = -1;
    for (let r = 0; r < rowCount; r++) {
      let txt = String(mappedNames[r] || '').trim();
      const isLikelyTong = r === 0 && !geom.rows[r].hasSttInk;
      const sp = splitCodeAndName(txt);
      const needFallback = !txt || txt.length < 3 || (!isLikelyTong && (!sp.code || sp.code.length < 4));
      if (needFallback) {
        const singleTxt = await ocrNameCell(srcCanvas, geom.rows[r], geom.colMap.name, workerVie);
        if (singleTxt && (singleTxt.length >= txt.length || splitCodeAndName(singleTxt).code.length > sp.code.length)) {
          txt = singleTxt;
        }
      }
      staffNamesRaw[r] = txt;
      const normTxt = stripVn(txt).replace(/[^a-z0-9]/g, '');
      if (summaryRowIdx === -1 && (isLikelyTong || /^t[o0]ng$/.test(normTxt))) {
        summaryRowIdx = r;
      }
    }

    // 5. Quét toàn bộ ô số THỰC HIỆN & TARGET (bỏ qua 100% ô "—"/trống bằng cổng pixel, gom cụm TARGET trùng bitmap & chạy song song)
    const numProgs = progMeta.length;
    const thGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(null));
    const tgGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(null));
    const thRawGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(''));
    const tgRawGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(''));
    const thMetaGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(null));

    const ocrTasks = [];
    const targetClustersByCol = Array.from({ length: numProgs }, () => []);

    for (let ci = 0; ci < numProgs; ci++) {
      const pc = geom.progCols[ci];
      const clusters = targetClustersByCol[ci];

      for (let r = 0; r < rowCount; r++) {
        const rm = geom.rows[r];
        const y0 = rm.cellY0 + 1;
        const y1 = rm.cellY1 - 1;

        // 5a. THỰC HIỆN
        const thRect = { x0: pc.actualRect.x0, x1: pc.actualRect.x1, y0, y1 };
        const prepTh = prepareMatrixNumericCell(srcCanvas, thRect, { highContrast: false });
        if (prepTh.hasInk) {
          thMetaGrid[ci][r] = { rect: thRect, hasLeftMinus: prepTh.hasLeftMinus };
          ocrTasks.push(async (wNum) => {
            const res = await ocrMatrixNumericOnce(wNum, prepTh);
            let txt = res.text;
            let val = res.val;
            if (val === null) {
              const p2 = prepareMatrixNumericCell(srcCanvas, thRect, { highContrast: true });
              const res2 = await ocrMatrixNumericOnce(wNum, p2);
              if (res2.val !== null) { txt = res2.text; val = res2.val; }
            }
            thRawGrid[ci][r] = txt;
            thGrid[ci][r] = val;
          });
        }

        // 5b. TARGET (với dòng NV r !== summaryRowIdx: gom cụm bitmap y hệt trong cùng cột để tăng tốc 4x + tăng độ chính xác bằng đồng thuận 2 mẫu!)
        const tgRect = { x0: pc.targetRect.x0, x1: pc.targetRect.x1, y0, y1 };
        const isStaffRow = r !== summaryRowIdx;
        const prepTg = prepareMatrixNumericCell(srcCanvas, tgRect, { highContrast: false, withSignature: isStaffRow });
        if (prepTg.hasInk) {
          if (!isStaffRow) {
            ocrTasks.push(async (wNum) => {
              const res = await ocrMatrixNumericOnce(wNum, prepTg);
              let txt = res.text;
              let val = res.val;
              if (val === null) {
                const p2 = prepareMatrixNumericCell(srcCanvas, tgRect, { highContrast: true });
                const res2 = await ocrMatrixNumericOnce(wNum, p2);
                if (res2.val !== null) { txt = res2.text; val = res2.val; }
              }
              tgRawGrid[ci][r] = txt;
              tgGrid[ci][r] = val;
            });
          } else {
            let matchedCl = null;
            for (let k = 0; k < clusters.length; k++) {
              if (binaryInkIoU(prepTg, clusters[k].rep) >= 0.93) {
                matchedCl = clusters[k];
                break;
              }
            }
            if (matchedCl) {
              matchedCl.items.push({ r, rect: tgRect, prep: prepTg });
            } else {
              clusters.push({ rep: prepTg, items: [{ r, rect: tgRect, prep: prepTg }] });
            }
          }
        }
      }

      // Tạo tác vụ OCR cho từng cụm TARGET của cột ci
      clusters.forEach((cl) => {
        if (cl.items.length <= 2) {
          cl.items.forEach((it) => {
            ocrTasks.push(async (wNum) => {
              const res = await ocrMatrixNumericOnce(wNum, it.prep);
              let txt = res.text;
              let val = res.val;
              if (val === null) {
                const p2 = prepareMatrixNumericCell(srcCanvas, it.rect, { highContrast: true });
                const res2 = await ocrMatrixNumericOnce(wNum, p2);
                if (res2.val !== null) { txt = res2.text; val = res2.val; }
              }
              tgRawGrid[ci][it.r] = txt;
              tgGrid[ci][it.r] = val;
            });
          });
        } else {
          ocrTasks.push(async (wNum) => {
            const first = cl.items[0];
            const mid = cl.items[Math.floor(cl.items.length / 2)];
            const r1 = await ocrMatrixNumericOnce(wNum, first.prep);
            const r2 = await ocrMatrixNumericOnce(wNum, mid.prep);
            if (r1.val !== null && r2.val !== null && Math.abs(r1.val - r2.val) <= 0.005) {
              cl.items.forEach((it) => {
                tgRawGrid[ci][it.r] = r1.text;
                tgGrid[ci][it.r] = r1.val;
              });
              return;
            }
            // Nếu 2 mẫu lệch nhau -> đọc thêm mẫu thứ 3 lấy đa số, hoặc đọc từng ô
            const last = cl.items[cl.items.length - 1];
            const r3 = await ocrMatrixNumericOnce(wNum, last.prep);
            const vals = [r1, r2, r3].filter((x) => x.val !== null);
            let consensus = null;
            for (let a = 0; a < vals.length; a++) {
              for (let b = a + 1; b < vals.length; b++) {
                if (Math.abs(vals[a].val - vals[b].val) <= 0.005) {
                  consensus = vals[a];
                  break;
                }
              }
              if (consensus) break;
            }
            if (consensus) {
              cl.items.forEach((it) => {
                tgRawGrid[ci][it.r] = consensus.text;
                tgGrid[ci][it.r] = consensus.val;
              });
            } else {
              for (let k = 0; k < cl.items.length; k++) {
                const it = cl.items[k];
                const p2 = prepareMatrixNumericCell(srcCanvas, it.rect, { highContrast: true });
                const rx = await ocrMatrixNumericOnce(wNum, p2);
                tgRawGrid[ci][it.r] = rx.text;
                tgGrid[ci][it.r] = rx.val;
              }
            }
          });
        }
      });
    }

    await runParallelPool(ocrTasks, workers, (done, total) => {
      const stepNow = 3 + Math.round((done / Math.max(1, total)) * 5);
      emitStep(Math.min(8, stepNow), 10);
    });

    // 6. Hậu kiểm & tự sửa lỗi OCR bằng checksum hàng TỔNG và đồng thuận cột TARGET!
    emitStep(9, 10);
    for (let ci = 0; ci < numProgs; ci++) {
      const pm = progMeta[ci];
      const pc = geom.progCols[ci];
      const isSL = pm.unit === 'SL';

      // 6a. Đồng thuận cột TARGET (phát hiện & tự sửa rớt dấu chấm thập phân 5804->58.04, rớt chữ số đầu 8.04->58.04, lệch 1 chữ số 112.37->112.31)
      const activeTeamSz = Math.max(1, getActiveStoreTeam().length || 13);
      const tongTargetRaw = summaryRowIdx !== -1 && Number.isFinite(tgGrid[ci][summaryRowIdx]) ? tgGrid[ci][summaryRowIdx] : null;
      const staffTgs = [];
      for (let r = 0; r < rowCount; r++) {
        if (r === summaryRowIdx) continue;
        if (Number.isFinite(tgGrid[ci][r]) && tgGrid[ci][r] > 0) staffTgs.push(tgGrid[ci][r]);
      }
      let refTarget = null;
      let refStrong = false;
      if (staffTgs.length >= 2) {
        let bestT = staffTgs[0];
        let bestCnt = 0;
        staffTgs.forEach((v) => {
          const cnt = staffTgs.filter((x) => Math.abs(x - v) <= Math.max(0.02, v * 0.01)).length;
          if (cnt > bestCnt) { bestCnt = cnt; bestT = v; }
        });
        if (bestCnt >= 2) {
          refTarget = bestT;
          refStrong = true;
        }
      }
      // Nếu chỉ có 1-2 dòng NV hoặc chưa đủ đồng thuận nhưng có TỔNG TARGET -> suy ra Target chuẩn/NV từ TỔNG TARGET / số NV
      if (tongTargetRaw !== null && tongTargetRaw > 0) {
        // Kiểm tra rớt dấu thập phân trên ô TỔNG TARGET trước
        if (!isSL && refTarget !== null && tongTargetRaw > refTarget * 80) {
          const div100 = Math.round((tongTargetRaw / 100) * 100) / 100;
          const ratio100 = div100 / refTarget;
          if (ratio100 >= 2 && ratio100 <= 50 && Math.abs(ratio100 - Math.round(ratio100)) <= 0.15) {
            tgGrid[ci][summaryRowIdx] = div100;
          }
        }
        const tongTargetClean = tgGrid[ci][summaryRowIdx];
        const estT = isSL
          ? Math.round(tongTargetClean / activeTeamSz)
          : Math.round((tongTargetClean / activeTeamSz) * 100) / 100;
        if (refTarget === null && estT > 0) {
          refTarget = estT;
        } else if (!isSL && refTarget !== null && Math.abs(refTarget - estT) <= Math.max(0.05, estT * 0.01)) {
          refTarget = estT;
          refStrong = true;
        }
      }

      if (refTarget !== null && refTarget > 0) {
        for (let r = 0; r < rowCount; r++) {
          if (r === summaryRowIdx) continue;
          const v = tgGrid[ci][r];
          if (!Number.isFinite(v)) continue;
          if (Math.abs(v - refTarget) > Math.max(0.04, refTarget * 0.015)) {
            if (!isSL && (Math.abs(v / 100 - refTarget) <= Math.max(0.08, refTarget * 0.02) || Math.abs(v / 10 - refTarget) <= Math.max(0.08, refTarget * 0.02))) {
              tgGrid[ci][r] = refTarget;
            } else {
              let healed = false;
              if (primaryNum) {
                const rm = geom.rows[r];
                const tgRect = { x0: pc.targetRect.x0, x1: pc.targetRect.x1, y0: rm.cellY0 + 1, y1: rm.cellY1 - 1 };
                const pHi = prepareMatrixNumericCell(srcCanvas, tgRect, { highContrast: true });
                const re = await ocrMatrixNumericOnce(primaryNum, pHi);
                if (re.val !== null && Math.abs(re.val - refTarget) <= Math.max(0.04, refTarget * 0.02)) {
                  tgGrid[ci][r] = re.val;
                  tgRawGrid[ci][r] = re.text;
                  healed = true;
                }
              }
              // Nếu re-OCR vẫn lỗi rõ ràng (rớt số đầu 8.04 vs 58.04, sai chữ số 112.37 vs 112.31, hoặc đồng thuận mạnh) -> ép về Target chuẩn cột!
              if (!healed && !isSL) {
                const diff = refTarget - v;
                const droppedLead = refTarget >= 10 && v > 0 && v < refTarget && diff >= 9.95 && Math.abs(diff - Math.round(diff / 10) * 10) <= 0.05;
                const smallDrift = Math.abs(v - refTarget) <= Math.max(0.30, refTarget * 0.075);
                const wildInt = Number.isInteger(v) && v >= refTarget * 2.5;
                if (droppedLead || smallDrift || wildInt || refStrong) {
                  tgGrid[ci][r] = refTarget;
                }
              }
            }
          }
        }
      }

      // 6b. Checksum cột THỰC HIỆN so với dòng TỔNG (tự bắt rớt dấu chấm thập phân đơn/đa dòng, rớt dấu âm "-", hoặc đọc nhầm chữ số!)
      if (summaryRowIdx !== -1 && Number.isFinite(thGrid[ci][summaryRowIdx])) {
        const calcStaffSum = () => {
          let s = 0;
          for (let r = 0; r < rowCount; r++) {
            if (r !== summaryRowIdx && Number.isFinite(thGrid[ci][r])) s += thGrid[ci][r];
          }
          return Math.round(s * 100) / 100;
        };
        const tol = isSL ? 0.5 : Math.max(0.22, Math.abs(thGrid[ci][summaryRowIdx]) * 0.003);

        // Trước hết kiểm tra dấu âm "-" bị Tesseract bỏ sót trên ô có dấu trừ bên trái (VD: -16.29 đọc thành 16.29)
        let curSum = calcStaffSum();
        if (Math.abs(curSum - thGrid[ci][summaryRowIdx]) > tol) {
          for (let r = 0; r < rowCount; r++) {
            if (r === summaryRowIdx || !Number.isFinite(thGrid[ci][r]) || thGrid[ci][r] <= 0) continue;
            const meta = thMetaGrid[ci][r];
            if (meta && meta.hasLeftMinus) {
              const flippedSum = Math.round((curSum - 2 * thGrid[ci][r]) * 100) / 100;
              if (Math.abs(flippedSum - thGrid[ci][summaryRowIdx]) <= tol) {
                thGrid[ci][r] = -thGrid[ci][r];
                curSum = flippedSum;
                break;
              }
            }
          }
        }

        // Kiểm tra rớt dấu chấm thập phân trên TỔNG hoặc 1 / NHIỀU dòng NV cùng lúc (VD: 700, 462, 210 -> 7.00, 4.62, 2.10)
        if (!isSL && Math.abs(curSum - thGrid[ci][summaryRowIdx]) > tol) {
          const tVal = thGrid[ci][summaryRowIdx];
          if (Math.abs(curSum - tVal / 100) <= tol) {
            thGrid[ci][summaryRowIdx] = Math.round((tVal / 100) * 100) / 100;
          } else if (Math.abs(curSum - tVal / 10) <= tol) {
            thGrid[ci][summaryRowIdx] = Math.round((tVal / 10) * 100) / 100;
          } else {
            // 1) Fix đồng loạt mọi dòng số nguyên vượt quá TỔNG mà chia 100 nằm gọn trong TỔNG
            const obvious100Rows = [];
            for (let r = 0; r < rowCount; r++) {
              if (r === summaryRowIdx || !Number.isFinite(thGrid[ci][r])) continue;
              const v = thGrid[ci][r];
              if (Number.isInteger(v) && v >= 100 && v > Math.max(tVal, 1) && (v / 100) <= Math.max(tVal, 0) + tol) {
                obvious100Rows.push(r);
              }
            }
            if (obvious100Rows.length) {
              const backup = obvious100Rows.map((r) => thGrid[ci][r]);
              obvious100Rows.forEach((r) => { thGrid[ci][r] = Math.round((thGrid[ci][r] / 100) * 100) / 100; });
              const nextS = calcStaffSum();
              if (Math.abs(nextS - tVal) < Math.abs(curSum - tVal)) {
                curSum = nextS;
              } else {
                obvious100Rows.forEach((r, idx) => { thGrid[ci][r] = backup[idx]; });
              }
            }
            // 2) Thử từng dòng đơn lẻ (/100 hoặc /10)
            if (Math.abs(curSum - tVal) > tol) {
              for (let r = 0; r < rowCount; r++) {
                if (r === summaryRowIdx || !Number.isFinite(thGrid[ci][r])) continue;
                const v = thGrid[ci][r];
                for (const div of [100, 10]) {
                  const cand = Math.round((v / div) * 100) / 100;
                  const nextS = Math.round((curSum - v + cand) * 100) / 100;
                  if (Math.abs(nextS - tVal) <= tol) {
                    thGrid[ci][r] = cand;
                    curSum = nextS;
                    break;
                  }
                }
                if (Math.abs(curSum - tVal) <= tol) break;
              }
            }
            // 3) Thử tổ hợp tối đa 8 dòng số nguyên nghi rớt dấu chấm (/100)
            if (Math.abs(curSum - tVal) > tol && curSum > tVal + tol) {
              const suspectRows = [];
              for (let r = 0; r < rowCount; r++) {
                if (r === summaryRowIdx || !Number.isFinite(thGrid[ci][r])) continue;
                const v = thGrid[ci][r];
                if (Number.isInteger(v) && v >= 10 && (v / 100) <= Math.max(tVal, 0) + tol) {
                  suspectRows.push(r);
                }
              }
              if (suspectRows.length >= 2 && suspectRows.length <= 8) {
                const nSub = suspectRows.length;
                const totalMasks = 1 << nSub;
                let bestMask = 0;
                let bestDiff = Math.abs(curSum - tVal);
                for (let mask = 1; mask < totalMasks; mask++) {
                  let sTest = curSum;
                  for (let bit = 0; bit < nSub; bit++) {
                    if (mask & (1 << bit)) {
                      const v = thGrid[ci][suspectRows[bit]];
                      sTest += Math.round((v / 100) * 100) / 100 - v;
                    }
                  }
                  const d = Math.abs(sTest - tVal);
                  if (d < bestDiff) {
                    bestDiff = d;
                    bestMask = mask;
                    if (d <= tol) break;
                  }
                }
                if (bestMask && bestDiff <= tol) {
                  for (let bit = 0; bit < nSub; bit++) {
                    if (bestMask & (1 << bit)) {
                      const r = suspectRows[bit];
                      thGrid[ci][r] = Math.round((thGrid[ci][r] / 100) * 100) / 100;
                    }
                  }
                  curSum = calcStaffSum();
                }
              }
            }
          }
        }

        // Nếu vẫn lệch checksum -> quét lại độ tương phản cao các ô THỰC HIỆN trong cột này để tìm ô đọc lệch
        curSum = calcStaffSum();
        if (primaryNum && Math.abs(curSum - thGrid[ci][summaryRowIdx]) > tol) {
          const reOcrCands = [];
          for (let r = 0; r < rowCount; r++) {
            const meta = thMetaGrid[ci][r];
            if (!meta) continue;
            const pHi = prepareMatrixNumericCell(srcCanvas, meta.rect, { highContrast: true });
            const re = await ocrMatrixNumericOnce(primaryNum, pHi);
            let nextVal = re.val;
            if (nextVal !== null && nextVal > 0 && meta.hasLeftMinus && !/^\s*-/.test(re.text)) {
              const testNegSum = r !== summaryRowIdx ? (curSum - (thGrid[ci][r] || 0) - nextVal) : curSum;
              if (Math.abs(testNegSum - thGrid[ci][summaryRowIdx]) <= tol) nextVal = -nextVal;
            }
            if (nextVal !== null && Math.abs(nextVal - (thGrid[ci][r] ?? NaN)) > 0.005) {
              reOcrCands.push({ r, val: nextVal, text: re.text });
            }
          }
          // Thử áp dụng từng ứng viên đơn lẻ nếu nó làm khớp checksum tuyệt đối
          let fixedBySingle = false;
          for (let k = 0; k < reOcrCands.length; k++) {
            const cand = reOcrCands[k];
            const prev = thGrid[ci][cand.r];
            thGrid[ci][cand.r] = cand.val;
            const sTest = calcStaffSum();
            if (Math.abs(sTest - thGrid[ci][summaryRowIdx]) <= tol) {
              thRawGrid[ci][cand.r] = cand.text;
              fixedBySingle = true;
              break;
            }
            thGrid[ci][cand.r] = prev;
          }
          // Nếu nhiều ô cùng sửa mới khớp checksum -> thử áp dụng toàn bộ reOcrCands
          if (!fixedBySingle && reOcrCands.length >= 2) {
            const backup = reOcrCands.map((c) => thGrid[ci][c.r]);
            reOcrCands.forEach((c) => { thGrid[ci][c.r] = c.val; });
            const sAll = calcStaffSum();
            if (Math.abs(sAll - thGrid[ci][summaryRowIdx]) <= Math.abs(curSum - thGrid[ci][summaryRowIdx])) {
              reOcrCands.forEach((c) => { thRawGrid[ci][c.r] = c.text; });
            } else {
              reOcrCands.forEach((c, idx) => { thGrid[ci][c.r] = backup[idx]; });
            }
          }
        }
      }
    }

    // 7. Đóng gói dữ liệu chuẩn theo từng chương trình & tính %HT dự kiến
    emitStep(10, 10);
    const parsedStaffMeta = staffNamesRaw.map((raw, r) => {
      if (r === summaryRowIdx) return { isSummary: true, code: '', name: 'TỔNG' };
      const sp = splitCodeAndName(raw);
      return { isSummary: false, code: sp.code, name: sp.name || raw };
    });

    const programs = progMeta.map((pm, ci) => {
      const tongActual = summaryRowIdx !== -1 ? thGrid[ci][summaryRowIdx] : null;
      const tongTarget = summaryRowIdx !== -1 ? tgGrid[ci][summaryRowIdx] : null;
      const staff = [];

      for (let r = 0; r < rowCount; r++) {
        if (r === summaryRowIdx) continue;
        const sm = parsedStaffMeta[r];
        if (!sm || (!sm.code && !sm.name)) continue;
        const act = thGrid[ci][r];
        const tgt = tgGrid[ci][r];
        // Ô "— / —" -> không đưa vào staff để zeroByProgKey tự gắn nhãn "0 số" cho NV trong đội bán hàng
        if (act === null && tgt === null) continue;
        // Dòng không giao target và thực hiện = 0.00 (NV hỗ trợ ngoài target) -> bỏ qua tránh rác
        if (tgt === null && act === 0) continue;

        staff.push({
          code: sm.code,
          name: sm.name,
          actual: act !== null ? act : 0,
          target: tgt,
          cumPct: null,
          projPct: null,
          rank: '—'
        });
      }

      // Nếu tiêu đề tầng 2 bị mờ/cắt tạo tên rác ("Chương trình 8", "tu", "` .. mm") -> tự khôi phục tên chương trình chuẩn qua Target Tab 1!
      let finalProgName = pm.name;
      let finalProgUnit = pm.unit;
      let finalProgStar = pm.star;
      if (isGarbageContestProgramName(finalProgName)) {
        const activeTeamSz = Math.max(1, getActiveStoreTeam().length || 13);
        const validStaffT = staff.map((s) => s.target).filter((t) => Number.isFinite(t) && t > 0);
        const estStoreT = (Number.isFinite(tongTarget) && tongTarget > 0)
          ? tongTarget
          : (validStaffT.length ? (validStaffT[0] * activeTeamSz) : null);
        const recovered = estStoreT ? lookupStoreContestProgramByTarget(estStoreT, tongActual, pm.groupId) : null;
        if (recovered && recovered.name) {
          finalProgName = recovered.name;
          finalProgUnit = recovered.unit || finalProgUnit;
          if (recovered.star) finalProgStar = true;
        }
      }

      return {
        name: finalProgName,
        unit: finalProgUnit,
        groupId: pm.groupId,
        star: finalProgStar,
        actual: tongActual,
        target: tongTarget,
        cumPct: null,
        projPct: null,
        storeRank: '—',
        staff
      };
    });

    const data = programs.length
      ? normalizeData({
        title: head.title || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ',
        storePath: head.storePath,
        capturedAt: head.capturedAt,
        updatedAt: Date.now(),
        sourceMode: 'matrix',
        projCalculated: true,
        programs
      })
      : null;

    const rawDumpLines = [
      `[MATRIX] Group="${band1Text}" (${detectedGroupId || 'auto'}) | Captured="${head.capturedAt}" | Programs=${progMeta.length} | Rows=${rowCount}`,
      ...progMeta.map((pm, ci) =>
        `  CT #${ci + 1}: ${pm.star ? '★ ' : ''}${pm.name} [${pm.unit}] (${pm.groupId}) | TỔNG TH=${summaryRowIdx !== -1 ? thGrid[ci][summaryRowIdx] : '—'} / TG=${summaryRowIdx !== -1 ? tgGrid[ci][summaryRowIdx] : '—'}`
      ),
      ...parsedStaffMeta.map((sm, r) => {
        if (sm.isSummary) return `  [TỔNG] ${progMeta.map((_, ci) => `${thGrid[ci][r] ?? '—'}/${tgGrid[ci][r] ?? '—'}`).join(' | ')}`;
        return `  [${r}] ${sm.code ? `${sm.code} - ` : ''}${sm.name}: ${progMeta.map((_, ci) => `${thGrid[ci][r] ?? '—'}/${tgGrid[ci][r] ?? '—'}`).join(' | ')}`;
      })
    ];

    return { data, orphanStaff: [], geom, rawDump: rawDumpLines.join('\n') };
  }

  // Tách sạch chữ % màu đỏ/xanh lá khỏi cả nền hồng/xanh nhạt lẫn watermark xám (43751 Linh Võ Vũ)
  function prepareCompactPctMatrixCell(srcCanvas, rect, opts = {}) {
    const highContrast = Boolean(opts && opts.highContrast);
    const sw = Math.max(4, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(4, Math.round(rect.y1 - rect.y0));
    const rawC = document.createElement('canvas');
    rawC.width = sw;
    rawC.height = sh;
    const rawCtx = rawC.getContext('2d', { willReadFrequently: true });
    rawCtx.fillStyle = '#ffffff';
    rawCtx.fillRect(0, 0, sw, sh);
    rawCtx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, 0, 0, sw, sh);

    const img = rawCtx.getImageData(0, 0, sw, sh);
    const d = img.data;
    const nPx = sw * sh;
    const rs = new Uint8Array(nPx);
    const gs = new Uint8Array(nPx);
    const bs = new Uint8Array(nPx);
    for (let i = 0, j = 0; i < nPx; i++, j += 4) {
      rs[i] = d[j];
      gs[i] = d[j + 1];
      bs[i] = d[j + 2];
    }
    rs.sort();
    gs.sort();
    bs.sort();
    const bgIdx = Math.min(nPx - 1, Math.floor(nPx * 0.75));
    const bgR = rs[bgIdx];
    const bgG = gs[bgIdx];
    const bgB = bs[bgIdx];

    let minX = sw;
    let maxX = -1;
    let minY = sh;
    let maxY = -1;
    let inkPx = 0;
    let greenScore = 0;
    let redScore = 0;

    const minColorDrop = highContrast ? 16 : 20;
    const minDist = highContrast ? 22 : 26;

    // Bước 1: Cổng lọc chặt tách ô có chữ màu thật (đỏ / xanh lá) khỏi ô trắng, viền màu ô kế bên & watermark xám
    let p1MinX = sw;
    let p1MaxX = -1;
    let p1MinY = sh;
    let p1MaxY = -1;
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 2; x < sw - 2; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const dr = bgR - r;
        const dg = bgG - g;
        const db = bgB - b;
        const dist = Math.max(dr, dg, db);
        const minCh = Math.min(dr, dg, db);
        const cdrop = dist - minCh;
        if (cdrop >= minColorDrop && dist >= minDist) {
          inkPx++;
          if (x < p1MinX) p1MinX = x;
          if (x > p1MaxX) p1MaxX = x;
          if (y < p1MinY) p1MinY = y;
          if (y > p1MaxY) p1MaxY = y;
          const relGreen = (g - bgG) - (r - bgR);
          const relRed = (r - bgR) - (g - bgG);
          if (relGreen > 14) greenScore += relGreen;
          else if (relRed > 14) redScore += relRed;
        }
      }
    }

    if (inkPx < 6 || p1MaxX < p1MinX || p1MaxY < p1MinY || (p1MaxX - p1MinX + 1) < 4 || (p1MaxY - p1MinY + 1) < 4) {
      return { canvas: null, hasInk: false, textColor: 'none' };
    }
    const textColor = greenScore > redScore * 1.2 ? 'green' : (redScore > greenScore * 1.2 ? 'red' : 'unknown');

    // Bước 2: Dùng tín hiệu màu có hướng làm mặt nạ chặn watermark xám, NHƯNG trích độ đậm nét từ LUMINANCE 1:1 (tránh nhòe khối màu 4:2:0 JPEG & giữ sắc nét 100% dấu chấm "." và dấu phẩy ","!)
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
    const sigMask = highContrast ? 4.0 : 5.5;
    const minLumDrop = highContrast ? 8 : 11;
    const lumGain = highContrast ? 3.2 : 2.6;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const dr = bgR - r;
        const dg = bgG - g;
        const db = bgB - b;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const lumDrop = bgLum - lum;
        const dist = Math.max(dr, dg, db);
        const cdrop = dist - Math.min(dr, dg, db);

        let sig = 0;
        if (textColor === 'green') {
          sig = (dr + db) * 0.5 - dg;
        } else if (textColor === 'red') {
          sig = (dg + db) * 0.5 - dr;
        } else {
          sig = cdrop;
        }

        let v = 255;
        if (sig >= sigMask && lumDrop >= minLumDrop) {
          // Nhân nhẹ trọng số theo độ sắc màu để mép JPEG chroma mờ xung quanh chữ không bị đậm lây
          const chromaW = Math.min(1, Math.max(0.45, (sig - (sigMask - 1.5)) / 14));
          v = Math.max(0, Math.min(255, Math.round(255 - (lumDrop - 5) * lumGain * chromaW)));
          if (v < 235) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
    }

    if (maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false, textColor: 'none' };
    }
    const inkW = maxX - minX + 1;
    const inkH = maxY - minY + 1;
    if (inkH < 4 || inkW < 4) {
      return { canvas: null, hasInk: false, textColor: 'none' };
    }

    rawCtx.putImageData(img, 0, 0);

    const cropX0 = Math.max(0, minX - 2);
    const cropY0 = Math.max(0, minY - 2);
    const cropX1 = Math.min(sw, maxX + 3);
    const cropY1 = Math.min(sh, maxY + 3);
    const cw = Math.max(4, cropX1 - cropX0);
    const ch = Math.max(4, cropY1 - cropY0);

    const targetH = highContrast ? 64 : 56;
    const scale = Math.max(3.5, Math.min(6.5, targetH / ch));
    const pad = 22;
    const outW = Math.round(cw * scale) + pad * 2;
    const outH = Math.round(ch * scale) + pad * 2;

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(rawC, cropX0, cropY0, cw, ch, pad, pad, Math.round(cw * scale), Math.round(ch * scale));

    return { canvas: out, hasInk: true, inkW, inkH, textColor };
  }

  function buildCompactNameStrip(srcCanvas, rows, colRect, opts = {}) {
    const scale = opts.scale || 3.4;
    const padX = 20;
    const padY = 18;
    const sw = Math.max(10, Math.round(colRect.x1 - colRect.x0));
    const maxSrcH = rows.reduce((acc, rm) => {
      const y0 = rm.cellY0 !== undefined ? rm.cellY0 : Math.max(0, rm.y0 - 2);
      const y1 = rm.cellY1 !== undefined ? rm.cellY1 : Math.min(srcCanvas.height, rm.y1 + 2);
      return Math.max(acc, Math.max(8, y1 - y0));
    }, 18);
    const slotH = Math.max(68, Math.round(maxSrcH * scale) + 14);
    const outW = Math.round(sw * scale) + padX * 2;
    const outH = rows.length * slotH + padY * 2;

    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, outW, outH);
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';

    const lumThresh = opts.lumThresh || 198;
    rows.forEach((rm, idx) => {
      const srcY0 = rm.cellY0 !== undefined ? rm.cellY0 : Math.max(0, rm.y0 - 2);
      const srcY1 = rm.cellY1 !== undefined ? rm.cellY1 : Math.min(srcCanvas.height, rm.y1 + 2);
      const sh = Math.max(8, srcY1 - srcY0);

      // Tăng tương phản chữ mảnh ở ĐỘ PHÂN GIẢI GỐC trước khi phóng to 3.4× để nét mảnh không bị tẩy trắng!
      const rawC = document.createElement('canvas');
      rawC.width = sw;
      rawC.height = sh;
      const rctx = rawC.getContext('2d', { willReadFrequently: true });
      rctx.fillStyle = '#ffffff';
      rctx.fillRect(0, 0, sw, sh);
      rctx.drawImage(srcCanvas, colRect.x0, srcY0, sw, sh, 0, 0, sw, sh);
      const img = rctx.getImageData(0, 0, sw, sh);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let v = 255;
        if (lum <= lumThresh) {
          v = Math.max(0, Math.min(255, Math.round((lum - 52) * 1.72)));
        }
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      rctx.putImageData(img, 0, 0);

      const drawH = Math.min(slotH - 10, Math.round(sh * scale));
      const drawW = Math.min(outW - padX * 2, Math.round(sw * (drawH / sh)));
      const dy = padY + idx * slotH + Math.floor((slotH - drawH) / 2);
      octx.drawImage(rawC, 0, 0, sw, sh, padX, dy, drawW, drawH);
    });

    return { canvas: out, slotH, padY };
  }

  async function scanCompactPctMatrixWithWorkers(srcCanvas, geom, workerVie, numPool, onStep) {
    const workers = (Array.isArray(numPool) ? numPool : [numPool]).filter(Boolean);
    const emitStep = (stepIdx, totalSteps) => {
      if (typeof onStep === 'function') onStep(stepIdx, totalSteps, geom.rows.length);
    };

    // 1. Đọc tiêu đề phía trên (trái: tên báo cáo + mã ST, phải: Chụp lúc HH:MM DD/MM/YYYY)
    emitStep(1, 10);
    let headerText = '';
    if (geom.headerTopY > 20) {
      const topLeft = renderMatrixTextCellCanvas(srcCanvas, {
        x0: 4,
        x1: Math.round(geom.width * 0.72),
        y0: 2,
        y1: geom.headerTopY - 2
      }, { lumThresh: 175, scale: 3.0 });
      const topRight = renderMatrixTextCellCanvas(srcCanvas, {
        x0: Math.round(geom.width * 0.76),
        x1: geom.width - 4,
        y0: 2,
        y1: geom.headerTopY - 2
      }, { lumThresh: 182, scale: 3.2 });
      const parts = [];
      if (topLeft.hasInk && topLeft.canvas) {
        const rL = await workerVie.recognize(topLeft.canvas);
        if (rL && rL.data && rL.data.text) parts.push(rL.data.text.trim());
      }
      if (topRight.hasInk && topRight.canvas) {
        const rR = await workerVie.recognize(topRight.canvas);
        if (rR && rR.data && rR.data.text) parts.push(rR.data.text.trim());
      }
      headerText = parts.join('\n');
    }
    const head = parseContestHeader(headerText);

    // 2. Đọc tên từng nhóm (Nhóm CE / Nhóm DV / Nhóm ICT) từ tầng tiêu đề 1
    const groupIdBySpan = [];
    const groupTextBySpan = [];
    for (let gi = 0; gi < geom.groupSpans.length; gi++) {
      const gs = geom.groupSpans[gi];
      const gCell = renderMatrixTextCellCanvas(srcCanvas, gs.headerRect, { lumThresh: 170, scale: 3.2 });
      let gTxt = '';
      if (gCell.hasInk && gCell.canvas) {
        const rG = await workerVie.recognize(gCell.canvas);
        gTxt = (rG && rG.data && rG.data.text) ? rG.data.text.replace(/\s+/g, ' ').trim() : '';
      }
      groupTextBySpan.push(gTxt);
      groupIdBySpan.push(normalizeGroupId(gTxt));
    }

    // 3. Đọc tầng tiêu đề 2: Tên toàn bộ N chương trình (phóng to 4.0× để chữ 8px cực kỳ sắc nét)
    emitStep(2, 10);
    const progMeta = [];
    for (let ci = 0; ci < geom.progCols.length; ci++) {
      const pc = geom.progCols[ci];
      const starProbe = detectBand2LeadingStar(srcCanvas, pc.headerRect);
      const hdrCell = renderMatrixTextCellCanvas(srcCanvas, pc.headerRect, {
        lumThresh: 172,
        scale: 4.0,
        eraseBox: starProbe.eraseBox
      });
      let rawHdr = '';
      if (hdrCell.hasInk && hdrCell.canvas) {
        const rH = await workerVie.recognize(hdrCell.canvas);
        rawHdr = (rH && rH.data && rH.data.text)
          ? rH.data.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(' ')
          : '';
      }
      const hasStarTxt = /[★☆⭐*]/.test(rawHdr);
      const cleaned = cleanProgramNameAndUnit(rawHdr);
      const finalName = cleaned.name || rawHdr || `Chương trình ${ci + 1}`;
      const spanGid = groupIdBySpan[pc.groupIdx] || '';
      const strictGid = spanGid || classifyContestGroupStrict(finalName) || classifyContestGroup(finalName);
      progMeta.push({
        colIndex: ci,
        rawHeader: rawHdr,
        name: finalName,
        unit: cleaned.unit || 'DT',
        star: Boolean(starProbe.hasStar || hasStarTxt),
        groupId: strictGid
      });
    }

    // Bổ sung bầu chọn nhóm cho span nào lỡ đọc thiếu tầng 1
    geom.groupSpans.forEach((gs, gi) => {
      if (groupIdBySpan[gi]) return;
      const cnts = { ict: 0, service: 0, cegd: 0 };
      for (let ci = gs.colStart; ci <= gs.colEnd; ci++) {
        const g = progMeta[ci] && progMeta[ci].groupId;
        if (g && cnts[g] !== undefined) cnts[g]++;
      }
      const ranked = Object.entries(cnts).sort((a, b) => b[1] - a[1]);
      if (ranked[0][1] > 0) {
        for (let ci = gs.colStart; ci <= gs.colEnd; ci++) {
          if (progMeta[ci]) progMeta[ci].groupId = ranked[0][0];
        }
      }
    });

    // 4. Đọc cột NHÂN VIÊN (dòng TỔNG + toàn bộ nhân viên: tăng tương phản ở độ phân giải gốc trước khi phóng 3.4× để chữ nhỏ 8px đen nét tuyệt đối)
    emitStep(3, 10);
    const rowCount = geom.rows.length;
    const staffNamesRaw = new Array(rowCount).fill('');
    const nameStrip = buildCompactNameStrip(srcCanvas, geom.rows, geom.colMap.name, { scale: 3.4 });
    const rNames = await workerVie.recognize(nameStrip.canvas);
    const mappedNames = mapOcrLinesToSlots(rNames && rNames.data && rNames.data.lines, rowCount, nameStrip.slotH, nameStrip.padY);

    let summaryRowIdx = -1;
    for (let r = 0; r < rowCount; r++) {
      let txt = String(mappedNames[r] || '').trim();
      const isLikelyTong = r === 0 && !geom.rows[r].hasSttInk;
      const sp = splitCodeAndName(txt);
      const needFallback = !txt || txt.length < 3 || (!isLikelyTong && (!sp.code || sp.code.length < 4));
      if (needFallback) {
        const rm = geom.rows[r];
        const singleCell = renderMatrixTextCellCanvas(srcCanvas, {
          x0: geom.colMap.name.x0,
          x1: geom.colMap.name.x1,
          y0: Math.max(0, rm.cellY0 - 1),
          y1: Math.min(geom.height, rm.cellY1 + 1)
        }, { lumThresh: 196, scale: 4.0 });
        if (singleCell.hasInk && singleCell.canvas) {
          const rSingle = await workerVie.recognize(singleCell.canvas);
          const singleTxt = (rSingle && rSingle.data && rSingle.data.text)
            ? rSingle.data.text.replace(/\s+/g, ' ').trim()
            : '';
          if (singleTxt && (singleTxt.length >= txt.length || splitCodeAndName(singleTxt).code.length > sp.code.length)) {
            txt = singleTxt;
          }
        }
      }
      staffNamesRaw[r] = txt;
      const normTxt = stripVn(txt).replace(/[^a-z0-9]/g, '');
      if (summaryRowIdx === -1 && (isLikelyTong || /^t[o0]ng$/.test(normTxt))) {
        summaryRowIdx = r;
      }
    }

    // 5. Quét song song CHỈ các ô có chữ % màu (bỏ qua ~85% ô trống cực nhanh & không dính watermark!)
    const numProgs = progMeta.length;
    const pctGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(null));
    const pctRawGrid = Array.from({ length: numProgs }, () => new Array(rowCount).fill(''));
    const ocrTasks = [];

    for (let ci = 0; ci < numProgs; ci++) {
      const pc = geom.progCols[ci];
      for (let r = 0; r < rowCount; r++) {
        const rm = geom.rows[r];
        const cellRect = { x0: pc.x0 + 2, x1: pc.x1 - 2, y0: rm.cellY0 + 1, y1: rm.cellY1 - 1 };
        const prep = prepareCompactPctMatrixCell(srcCanvas, cellRect, { highContrast: false });
        if (!prep.hasInk || !prep.canvas) continue;

        ocrTasks.push(async (wNum) => {
          const readOnce = async (pObj) => {
            const res = await wNum.recognize(pObj.canvas);
            const txt = (res && res.data && res.data.text) ? res.data.text.replace(/\s+/g, ' ').trim() : '';
            const val = parsePercentNum(txt);
            return { txt, val };
          };
          let { txt, val } = await readOnce(prep);
          const colorMismatch = (val === null) ||
            (prep.textColor === 'red' && val >= 100) ||
            (prep.textColor === 'green' && val > 0 && val < 100);
          if (colorMismatch) {
            const p2 = prepareCompactPctMatrixCell(srcCanvas, cellRect, { highContrast: true });
            if (p2.hasInk && p2.canvas) {
              const r2 = await readOnce(p2);
              const r2Better = r2.val !== null && (
                val === null ||
                (prep.textColor === 'red' && r2.val < 100) ||
                (prep.textColor === 'green' && r2.val >= 100)
              );
              if (r2Better) {
                txt = r2.txt;
                val = r2.val;
              }
            }
          }
          // Tự sửa lỗi OCR rớt dấu chấm thập phân bằng màu chữ thật (Đỏ luôn < 100%, Xanh lá luôn >= 100%)
          if (val !== null) {
            if (prep.textColor === 'red' && val >= 100 && val < 1000) {
              val = Math.round((val / 10) * 10) / 10;
            } else if (prep.textColor === 'green' && val > 0 && val < 100) {
              const x10 = Math.round((val * 10) * 10) / 10;
              if (x10 >= 100) val = x10;
            }
          }
          pctRawGrid[ci][r] = txt;
          pctGrid[ci][r] = val;
        });
      }
    }

    await runParallelPool(ocrTasks, workers, (done, total) => {
      const stepNow = 3 + Math.round((done / Math.max(1, total)) * 6);
      emitStep(Math.min(9, stepNow), 10);
    });

    // 6. Đóng gói dữ liệu chuẩn với sourceMode: 'matrix_pct' (giữ nguyên 100% %HT dự kiến đọc trực tiếp từ BI)
    emitStep(10, 10);
    const parsedStaffMeta = staffNamesRaw.map((raw, r) => {
      if (r === summaryRowIdx) return { isSummary: true, code: '', name: 'TỔNG' };
      const sp = splitCodeAndName(raw);
      return { isSummary: false, code: sp.code, name: sp.name || raw };
    });

    const programs = progMeta.map((pm, ci) => {
      const tongPct = summaryRowIdx !== -1 && Number.isFinite(pctGrid[ci][summaryRowIdx]) ? pctGrid[ci][summaryRowIdx] : 0;
      const staff = [];
      for (let r = 0; r < rowCount; r++) {
        if (r === summaryRowIdx) continue;
        const sm = parsedStaffMeta[r];
        if (!sm || (!sm.code && !sm.name)) continue;
        const pVal = pctGrid[ci][r];
        if (!Number.isFinite(pVal)) continue;
        staff.push({
          code: sm.code,
          name: sm.name,
          actual: null,
          target: null,
          cumPct: null,
          projPct: pVal,
          rank: '—'
        });
      }
      return {
        name: pm.name,
        unit: pm.unit,
        groupId: pm.groupId,
        star: pm.star,
        actual: null,
        target: null,
        cumPct: null,
        projPct: tongPct,
        storeRank: '—',
        staff
      };
    });

    const matrixStaff = parsedStaffMeta
      .filter((sm) => sm && !sm.isSummary && (sm.code || (sm.name && sm.name.split(/\s+/).length >= 2)))
      .map((sm) => ({ code: sm.code || '', name: sm.name || '' }));

    const data = programs.length
      ? normalizeData({
        title: head.title || 'BC THI ĐUA NHÂN VIÊN · LŨY KẾ',
        storePath: head.storePath,
        capturedAt: head.capturedAt,
        updatedAt: Date.now(),
        sourceMode: 'matrix_pct',
        projCalculated: true,
        matrixStaff,
        programs
      })
      : null;

    const rawDumpLines = [
      `[MATRIX_PCT] Groups=${groupTextBySpan.join(' | ')} | Captured="${head.capturedAt}" | Programs=${progMeta.length} | Rows=${rowCount} | CellsOCR=${ocrTasks.length}`,
      ...progMeta.map((pm, ci) =>
        `  CT #${ci + 1}: ${pm.star ? '★ ' : ''}${pm.name} [${pm.unit}] (${pm.groupId}) | TỔNG=${summaryRowIdx !== -1 && pctGrid[ci][summaryRowIdx] !== null ? `${pctGrid[ci][summaryRowIdx]}%` : '—'}`
      ),
      ...parsedStaffMeta.map((sm, r) => {
        if (sm.isSummary) return `  [TỔNG] ${progMeta.map((_, ci) => `${pctGrid[ci][r] ?? '—'}%`).join(' | ')}`;
        const vals = progMeta.map((pm, ci) => pctGrid[ci][r] !== null ? `${pm.name}:${pctGrid[ci][r]}%` : null).filter(Boolean);
        return `  [${r}] ${sm.code ? `${sm.code} - ` : ''}${sm.name}: ${vals.join(' • ') || '(0 số)'}`;
      })
    ];

    return { data, orphanStaff: [], geom, rawDump: rawDumpLines.join('\n') };
  }

  async function scanSingleCanvasWithWorkers(srcCanvas, workerVie, workerNum, onStep, workerRank = null, numPool = null) {
    const geom = detectStaffContestGeometry(srcCanvas);
    if (!geom.rows.length) {
      throw new Error('Không phát hiện được dòng dữ liệu trong ảnh.');
    }

    if (geom.layout === 'matrix_pct_staff') {
      const pool = (Array.isArray(numPool) && numPool.length) ? numPool : [workerNum];
      return await scanCompactPctMatrixWithWorkers(srcCanvas, geom, workerVie, pool, onStep);
    }

    if (geom.layout === 'matrix_staff') {
      const pool = (Array.isArray(numPool) && numPool.length) ? numPool : [workerNum];
      return await scanMatrixCanvasWithWorkers(srcCanvas, geom, workerVie, pool, onStep);
    }

    let headerText = '';
    if (geom.hasHeaderBand && geom.headerBottomY > 18) {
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

    const BATCH_SIZE = 12;
    const totalRows = geom.rows.length;
    const nameArr = new Array(totalRows).fill('');
    const actualArr = new Array(totalRows).fill('');
    const targetArr = new Array(totalRows).fill('');
    const cumArr = geom.colMap.cumPct ? new Array(totalRows).fill('') : null;
    const projArr = new Array(totalRows).fill('');
    const rankArr = new Array(totalRows).fill('');

    const isBorderedLayout = geom.layout === 'bordered_6col' || geom.layout === 'bordered_5col';
    const totalBatches = Math.ceil(totalRows / BATCH_SIZE);
    for (let b = 0; b < totalBatches; b++) {
      const startIdx = b * BATCH_SIZE;
      const batch = geom.rows.slice(startIdx, startIdx + BATCH_SIZE);
      if (typeof onStep === 'function') onStep(b + 1, totalBatches, totalRows);

      // 1. Với bảng kẻ ô 5–6 cột: quét RIÊNG từng ô tên đã cắt sát mực & tẩy icon ⊖ (CHỐNG 100% rớt dòng Sim + VAS DT & Nguyễn Tuấn Mi!)
      //    Với bảng thanh tiến độ cổ điển: quét theo lô rồi tự đọc riêng nếu ô nào bị rớt / quá ngắn.
      let mName = null;
      if (!isBorderedLayout) {
        const sName = buildSlotStripForBatch(srcCanvas, batch, geom.colMap.name, { scale: 2.2, stripGoldStars: true });
        const rName = await workerVie.recognize(sName.canvas);
        mName = mapOcrLinesToSlots(rName && rName.data && rName.data.lines, batch.length, sName.slotH, sName.padY);
      }

      for (let j = 0; j < batch.length; j++) {
        const rowIdx = startIdx + j;
        const rm = batch[j];
        let nm = mName ? String(mName[j] || '').trim() : '';
        if (isBorderedLayout || nm.length < 3 || /^(?:dt|sl|ot|or|br)$/i.test(stripVn(nm).replace(/[^a-z0-9]/g, ''))) {
          const cellTxt = await ocrNameCell(srcCanvas, rm, geom.colMap.name, workerVie);
          if (cellTxt && cellTxt.length >= nm.length) nm = cellTxt;
        }
        nameArr[rowIdx] = nm;

        // 2. Quét riêng từng ô số bằng PSM-7 tuần tự (KHÔNG bao giờ rớt số ngắn, lệch dòng hay xung đột worker)
        actualArr[rowIdx] = await ocrNumericCell(srcCanvas, rm, geom.colMap.actual, workerNum, false);
        targetArr[rowIdx] = await ocrNumericCell(srcCanvas, rm, geom.colMap.target, workerNum, false);
        if (cumArr && geom.colMap.cumPct) {
          cumArr[rowIdx] = await ocrNumericCell(srcCanvas, rm, geom.colMap.cumPct, workerNum, true);
        }
        projArr[rowIdx] = await ocrNumericCell(srcCanvas, rm, geom.colMap.projected, workerNum, true);
        rankArr[rowIdx] = await ocrNumericCell(srcCanvas, rm, geom.colMap.rank, workerRank || workerNum, false);
      }
    }

    const rawDump = geom.rows.map((rm, idx) =>
      `[${idx + 1}|${geom.layout}|${rm.indentLevel}|x=${rm.leftPct.toFixed(1)}%] ${nameArr[idx]} | TH=${actualArr[idx]} | TG=${targetArr[idx]}${cumArr ? ` | HT=${cumArr[idx]}` : ''} | DK=${projArr[idx]} | R=${rankArr[idx]}`
    ).join('\n');

    const built = buildTreeFromOcrRows({
      headerText,
      rowMeta: geom.rows,
      nameArr,
      actualArr,
      targetArr,
      cumArr,
      projArr,
      rankArr
    });

    return { ...built, geom, rawDump };
  }

  async function createStaffContestWorkers(Tesseract, onLangProgress) {
    const workerVie = await Tesseract.createWorker('vie+eng', 1, {
      logger: (m) => {
        if (m && m.status === 'loading language traineddata' && typeof m.progress === 'number' && typeof onLangProgress === 'function') {
          onLangProgress(m.progress);
        }
      }
    });
    if (typeof workerVie.setParameters === 'function') {
      try { await workerVie.setParameters({ tessedit_pageseg_mode: '6' }); } catch (e) { }
    }
    const makeNumWorker = async () => {
      const w = await Tesseract.createWorker('eng');
      if (typeof w.setParameters === 'function') {
        try {
          await w.setParameters({
            tessedit_pageseg_mode: '7',
            tessedit_char_whitelist: '0123456789.,+-% '
          });
        } catch (e) { }
      }
      return w;
    };
    const [workerNum, workerNum2, workerNum3] = await Promise.all([
      makeNumWorker(),
      makeNumWorker().catch(() => null),
      makeNumWorker().catch(() => null)
    ]);
    const numPool = [workerNum, workerNum2, workerNum3].filter(Boolean);
    let workerRank = null;
    try {
      workerRank = await Tesseract.createWorker('eng');
      if (typeof workerRank.setParameters === 'function') {
        await workerRank.setParameters({
          tessedit_pageseg_mode: '7',
          tessedit_char_whitelist: '0123456789()ST/ -'
        });
      }
    } catch (e) {
      workerRank = null;
    }
    return { workerVie, workerNum, workerRank, numPool };
  }

  async function terminateWorkers(workers) {
    if (!workers) return;
    const seen = new Set();
    const list = [workers.workerVie, workers.workerNum, workers.workerRank, ...(Array.isArray(workers.numPool) ? workers.numPool : [])];
    for (const w of list) {
      if (w && !seen.has(w) && typeof w.terminate === 'function') {
        seen.add(w);
        try { await w.terminate(); } catch (e) { }
      }
    }
  }

  async function analyzeStaffContestCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = opts.ensureTesseract || (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) throw new Error('Thiếu bộ nạp OCR Tesseract.');

    tdnvState.sourceImageUrl = dataUrl || '';
    onProgress('Đang khởi tạo bộ đọc OCR...', 12);
    const Tesseract = await ensureTesseract();

    let workers = null;
    try {
      workers = await createStaffContestWorkers(Tesseract, (p) => {
        onProgress('Đang tải gói Tiếng Việt OCR...', 14 + Math.round(p * 10));
      });

      const scanned = await scanSingleCanvasWithWorkers(srcCanvas, workers.workerVie, workers.workerNum, (b, tot) => {
        onProgress(`Đang quét lô ${b}/${tot}...`, 26 + Math.round((b / tot) * 66));
      }, workers.workerRank, workers.numPool);
      tdnvState.rawOcrDump = scanned.rawDump;

      if (!scanned.data && !scanned.orphanStaff.length) {
        throw new Error('Không đọc được chương trình hoặc nhân viên nào từ ảnh.');
      }

      const prevExpandedCount = tdnvState.data
        ? tdnvState.data.programs.filter((p) => p.staff && p.staff.length).length
        : 0;
      const mergedRes = mergeContestDataSmart(
        tdnvState.data,
        scanned.data,
        scanned.orphanStaff,
        tdnvState.lastExpandedKey || '',
        tdnvState.pendingOrphans
      );
      tdnvState.data = mergedRes.data;
      tdnvState.lastExpandedKey = mergedRes.lastExpandedKey;
      tdnvState.pendingOrphans = mergedRes.pendingOrphans || [];
      if (tdnvState.data) {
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
      await terminateWorkers(workers);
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
    const toggleBtn = document.getElementById('skTdNvQueueToggle');
    if (!total) {
      tdnvState.queueCollapsed = false;
      wrap.classList.remove('is-collapsed');
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', 'true');
        toggleBtn.title = 'Thu gọn danh sách ảnh trong khay';
      }
      grid.innerHTML = '';
      if (btnRun) btnRun.style.display = 'none';
      return;
    }

    wrap.classList.toggle('is-collapsed', Boolean(tdnvState.queueCollapsed));
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-expanded', tdnvState.queueCollapsed ? 'false' : 'true');
      toggleBtn.title = tdnvState.queueCollapsed ? 'Mở rộng danh sách ảnh trong khay' : 'Thu gọn danh sách ảnh trong khay';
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

  function buildImageSig(w, h, dataUrl) {
    const s = String(dataUrl || '');
    const n = s.length;
    const p1 = Math.floor(n * 0.33);
    const p2 = Math.floor(n * 0.66);
    return `${w}x${h}|${n}|${s.slice(0, 48)}|${s.slice(p1, p1 + 48)}|${s.slice(p2, p2 + 48)}|${s.slice(Math.max(0, n - 48))}`;
  }

  function sortBatchInputFiles(files) {
    const arr = Array.from(files || []).filter((f) => f && (!f.type || String(f.type).startsWith('image/')));
    if (arr.length <= 1) return arr;
    const distinctNames = new Set(arr.map((f) => String(f.name || '').trim()).filter(Boolean));
    if (distinctNames.size === arr.length && !arr.every((f) => /^image\.png$/i.test(f.name || ''))) {
      return [...arr].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { numeric: true, sensitivity: 'base' }));
    }
    if (arr.some((f) => Number(f.lastModified) > 0)) {
      return [...arr].sort((a, b) => (Number(a.lastModified) || 0) - (Number(b.lastModified) || 0));
    }
    return arr;
  }

  async function enqueueImageFiles(files, sourcePrefix = '', opts = {}) {
    const autoAnalyze = opts.autoAnalyze !== false;
    const list = sortBatchInputFiles(files);
    if (!list.length) return 0;

    let added = 0;
    let requeued = 0;
    let skippedDup = 0;
    let failedRead = 0;
    const nowTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      try {
        const { img, dataUrl } = await fileToLoadedImage(f);
        const sig = buildImageSig(img.naturalWidth, img.naturalHeight, dataUrl);
        const existingItem = tdnvState.queue.find((q) => q.sig === sig);
        if (existingItem) {
          // Nếu ảnh trước đó bị lỗi hoặc dữ liệu tương ứng đã bị xóa -> cho phép dán/chọn lại để quét lại ngay!
          const nvMod = window.SucKhoeNhanVienModule;
          const tgMod = window.SucKhoeTraGopModule;
          const isTgRouted = existingItem.status === 'routed' && /Trả Góp/i.test(existingItem.detail || '');
          const hasRoutedData = existingItem.status === 'routed' && (
            isTgRouted
              ? Boolean(tgMod && typeof tgMod.getData === 'function' && tgMod.getData())
              : Boolean(nvMod && typeof nvMod.getData === 'function' && nvMod.getData())
          );
          const hasContestData = existingItem.status === 'done' && Boolean(tdnvState.data && tdnvState.data.programs && tdnvState.data.programs.length);
          if (existingItem.status === 'error' || (!hasRoutedData && !hasContestData)) {
            existingItem.status = 'pending';
            existingItem.detail = `⏳ Đang quét lại (${img.naturalWidth}×${img.naturalHeight})`;
            requeued++;
          } else {
            skippedDup++;
          }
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
      } catch (e) {
        failedRead++;
      }
    }

    const workCount = added + requeued;
    if (workCount > 0) tdnvState.queueCollapsed = false;
    renderQueueUi();
    const wrap = document.getElementById('skTdNvQueueWrap');
    if (workCount > 0 && wrap) {
      try { wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { }
    }
    if (workCount > 0) {
      if (autoAnalyze) {
        if (tdnvState.scanning) {
          showToastMsg(`🖼️ Đã nối thêm ${workCount} ảnh — hệ thống sẽ tự động phân tích tiếp ngay!`, 'info');
        } else {
          showToastMsg(
            requeued > 0 && added === 0
              ? `🔄 Đang tự động quét lại ${requeued} ảnh vừa dán...`
              : `⚡ Đã thêm ${workCount} ảnh — đang tự động phân tích thông minh...`,
            'info'
          );
          if (autoAnalyzeTimer) clearTimeout(autoAnalyzeTimer);
          autoAnalyzeTimer = setTimeout(() => {
            autoAnalyzeTimer = null;
            analyzeQueuedImages(false);
          }, 80);
        }
      }
    } else if (skippedDup > 0) {
      showToastMsg('Ảnh này đã phân tích sẵn trong khay hàng đợi (xóa ảnh cũ hoặc bấm Quét lại nếu cần).', 'info');
    } else if (failedRead > 0) {
      showToastMsg('Không đọc được định dạng ảnh vừa dán. Hãy chụp lại màn hình hoặc chọn tệp ảnh trực tiếp.', 'error');
    }
    return workCount;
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
      tdnvState.pendingOrphans = [];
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

    const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
    const sessionCtx = (skMod && typeof skMod.getSessionContext === 'function') ? skMod.getSessionContext() : null;
    const stillSameSession = () => !sessionCtx || !sessionCtx.storeCode || !skMod || typeof skMod.isSessionCurrent !== 'function' || skMod.isSessionCurrent(sessionCtx);

    tdnvState.scanning = true;
    renderQueueUi();
    setTdNvProgress(true, `Đang khởi tạo bộ đọc OCR cho ${initialPending} ảnh...`, 8);

    let workers = null;
    const allRawDumps = [];
    const hadPriorCompletedQueue = tdnvState.queue.some((q) => q.status === 'done');
    let accData = reanalyzeAll ? null : tdnvState.data;
    const hadPreBatchData = Boolean(accData && Array.isArray(accData.programs) && accData.programs.length);
    let checkedFreshSessionReset = !hadPreBatchData || reanalyzeAll || hadPriorCompletedQueue;
    const existingTgMod = window.SucKhoeTraGopModule;
    let accInstallmentData = (!reanalyzeAll && existingTgMod && typeof existingTgMod.getData === 'function')
      ? (existingTgMod.getData() || null)
      : null;
    let lastExpandedKey = reanalyzeAll ? '' : (tdnvState.lastExpandedKey || '');
    let pendingOrphans = reanalyzeAll ? [] : [...(tdnvState.pendingOrphans || [])];
    let totalStitched = 0;
    let totalDedup = 0;
    let successContestImgs = 0;
    let routedRevenueImgs = 0;
    let routedInstallmentImgs = 0;
    let failedImgs = 0;
    let processedCount = 0;

    try {
      const Tesseract = await ensureTesseract();

      // Vòng lặp động: tự động nhận diện loại báo cáo (DT QĐ NV, Tỷ Trọng Trả Góp hay BC Thi đua NV) & quét nối tiếp mọi ảnh mới
      while (true) {
        if (!stillSameSession()) break;
        const qItem = tdnvState.queue.find((q) => q.status === 'pending');
        if (!qItem) break;

        processedCount++;
        const remainingAfter = tdnvState.queue.filter((q) => q.status === 'pending').length - 1;
        const liveTotal = processedCount + Math.max(0, remainingAfter);

        qItem.status = 'scanning';
        qItem.detail = `⚙️ Đang nhận diện ảnh ${processedCount}/${liveTotal}...`;
        renderQueueUi();

        const basePct = 14 + Math.round(((processedCount - 1) / Math.max(1, liveTotal)) * 80);
        const spanPct = Math.max(8, Math.round(80 / Math.max(1, liveTotal)));
        setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal}: Đang tự nhận diện loại báo cáo...`, basePct);

        try {
          const im = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Không tải được ảnh từ hàng đợi.'));
            img.src = qItem.dataUrl;
          });

          const srcCanvas = document.createElement('canvas');
          const maxW = 3200;
          const scale = im.naturalWidth > maxW ? (maxW / im.naturalWidth) : 1;
          srcCanvas.width = Math.round(im.naturalWidth * scale);
          srcCanvas.height = Math.round(im.naturalHeight * scale);
          srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, srcCanvas.width, srcCanvas.height);

          // Tự phân loại thông minh 3 luồng: DT QĐ NV (Mục 1) • BC Thi đua NV (Mục 2 & 3) • Tỷ Trọng Trả Góp (Mục 4)
          const nvMod = window.SucKhoeNhanVienModule;
          const tgMod = window.SucKhoeTraGopModule;
          const preGeom = detectStaffContestGeometry(srcCanvas);
          const isMatrixLayout = preGeom.layout === 'matrix_staff' || preGeom.layout === 'matrix_pct_staff';
          if (!isMatrixLayout && window.SucKhoeModule && typeof window.SucKhoeModule.detectKpiCardBoxes === 'function') {
            try {
              const kpiBoxes = window.SucKhoeModule.detectKpiCardBoxes(srcCanvas);
              const kpiCols = new Set(kpiBoxes.map((b) => b.col)).size;
              if (kpiCols >= 2 && kpiBoxes.length >= 6) {
                throw new Error('Ảnh này là KPI Sức Khoẻ Siêu Thị — hãy nạp ở Tab 1 (Sức Khoẻ Siêu Thị).');
              }
            } catch (kpiChkErr) {
              if (kpiChkErr && /KPI Sức Khoẻ Siêu Thị/.test(String(kpiChkErr.message || ''))) throw kpiChkErr;
            }
          }
          const isRevLayout = Boolean(!isMatrixLayout && nvMod && typeof nvMod.isStaffRevenueTableImage === 'function' && nvMod.isStaffRevenueTableImage(srcCanvas));
          const isContestLayout = !isRevLayout && (isMatrixLayout || preGeom.layout === 'bordered_6col' || preGeom.layout === 'bordered_5col' || isStaffContestImage(srcCanvas));
          if (tgMod && typeof tgMod.isInstallmentShareTableImage === 'function' && !isContestLayout && !isRevLayout && tgMod.isInstallmentShareTableImage(srcCanvas)) {
            qItem.detail = '⚙️ Tự nhận diện → Tỷ Trọng Trả Góp...';
            renderQueueUi();
            let tgCanvas = srcCanvas;
            if (im.naturalWidth > 1400) {
              const tgScale = 1400 / im.naturalWidth;
              tgCanvas = document.createElement('canvas');
              tgCanvas.width = Math.round(im.naturalWidth * tgScale);
              tgCanvas.height = Math.round(im.naturalHeight * tgScale);
              tgCanvas.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, tgCanvas.width, tgCanvas.height);
            }
            const parsedTg = await tgMod.analyzeInstallmentTableCanvas(tgCanvas, qItem.dataUrl, {
              ensureTesseract,
              onProgress: (msg, p) => setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal} (Tỷ Trọng Trả Góp): ${msg}`, basePct + Math.round((p / 100) * spanPct))
            });
            if (!stillSameSession()) break;
            accInstallmentData = accInstallmentData
              ? tgMod.mergeInstallmentData(accInstallmentData, parsedTg)
              : parsedTg;
            tgMod.setData(accInstallmentData);
            const tgCnt = parsedTg && Array.isArray(parsedTg.items) ? parsedTg.items.length : 0;
            qItem.status = 'routed';
            qItem.detail = tgCnt > 0 ? `✓ Tỷ Trọng Trả Góp • ${tgCnt} NV` : '✓ Tự nhận diện → Tỷ Trọng Trả Góp';
            routedInstallmentImgs++;
            renderQueueUi();
            continue;
          }
          if (isRevLayout) {
            qItem.detail = '⚙️ Tự nhận diện → DT QĐ NV...';
            renderQueueUi();
            let revCanvas = srcCanvas;
            if (im.naturalWidth > 1600) {
              const revScale = 1600 / im.naturalWidth;
              revCanvas = document.createElement('canvas');
              revCanvas.width = Math.round(im.naturalWidth * revScale);
              revCanvas.height = Math.round(im.naturalHeight * revScale);
              revCanvas.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, revCanvas.width, revCanvas.height);
            }
            const parsedRev = await nvMod.analyzeStaffTableCanvas(revCanvas, qItem.dataUrl, {
              ensureTesseract,
              sessionCtx,
              mergeWithExisting: routedRevenueImgs > 0,
              onProgress: (msg, p) => setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal} (DT QĐ NV): ${msg}`, basePct + Math.round((p / 100) * spanPct))
            });
            if (!stillSameSession()) break;
            const revCnt = parsedRev && Array.isArray(parsedRev.items) ? parsedRev.items.length : 0;
            qItem.status = 'routed';
            qItem.detail = revCnt > 0 ? `✓ DT QĐ NV • ${revCnt} NV` : '✓ Tự nhận diện → DT QĐ NV';
            routedRevenueImgs++;
            renderQueueUi();
            continue;
          }

          // Chỉ khởi tạo cụm worker Thi đua NV khi có ảnh Thi đua NV cần quét (tiết kiệm thời gian khi chỉ tải ảnh DT QĐ NV)
          if (!workers) {
            setTdNvProgress(true, 'Đang khởi tạo bộ đọc OCR Ma trận Thi đua NV...', Math.max(12, basePct));
            workers = await createStaffContestWorkers(Tesseract, (p) => {
              setTdNvProgress(true, 'Đang tải gói Tiếng Việt OCR...', 12 + Math.round(p * 10));
            });
          }

          const scanned = await scanSingleCanvasWithWorkers(srcCanvas, workers.workerVie, workers.workerNum, (b, tot) => {
            const pNow = basePct + Math.round((b / tot) * spanPct);
            setTdNvProgress(true, `Ảnh ${processedCount}/${liveTotal}: ${isMatrixLayout ? `Quét ma trận ${b}/${tot}` : `Quét lô ${b}/${tot}`}...`, pNow);
          }, workers.workerRank, workers.numPool);
          if (!stillSameSession()) break;

          allRawDumps.push(`=== ẢNH #${processedCount}: ${qItem.name} ===\n${scanned.rawDump}`);
          tdnvState.sourceImageUrl = qItem.dataUrl;

          if (!scanned.data && !scanned.orphanStaff.length) {
            throw new Error('Không tìm thấy dữ liệu Thi đua NV trong ảnh này.');
          }

          // Nếu đây là đợt nạp ảnh mới (khay hàng đợi trước đó trống) trong khi accData đang giữ dữ liệu cũ từ Firestore
          // và ảnh mới có dấu hiệu đổi tháng / đổi ngày / đổi Target (>3%) hoặc lũy kế sụt giảm (>15%) -> tự xóa sạch dữ liệu cũ!
          if (!checkedFreshSessionReset && accData && scanned.data && Array.isArray(scanned.data.programs) && scanned.data.programs.length) {
            checkedFreshSessionReset = true;
            const exMY = extractMonthYearKey(accData);
            const nxMY = extractMonthYearKey(scanned.data);
            const exDay = extractCaptureDateKey(accData.capturedAt);
            const nxDay = extractCaptureDateKey(scanned.data.capturedAt);
            let periodConflict = Boolean((exMY && nxMY && exMY !== nxMY) || (exDay && nxDay && exDay !== nxDay));
            if (!periodConflict && Array.isArray(accData.programs) && accData.programs.length) {
              const exByBase = new Map();
              accData.programs.forEach((p) => { if (p) exByBase.set(stripMonthPrefixKey(p.name), p); });
              for (const np of scanned.data.programs) {
                const ep = exByBase.get(stripMonthPrefixKey(np.name));
                if (!ep) continue;
                const tgtDiff = Number.isFinite(ep.target) && Number.isFinite(np.target) && ep.target > 0 && np.target > 0 &&
                  Math.abs(np.target - ep.target) > Math.max(0.5, Math.max(np.target, ep.target) * 0.03);
                const actDrop = Number.isFinite(ep.actual) && Number.isFinite(np.actual) && ep.actual > 0 && np.actual < ep.actual * 0.85;
                if (tgtDiff || actDrop) {
                  periodConflict = true;
                  break;
                }
              }
            }
            if (periodConflict) {
              accData = null;
              lastExpandedKey = '';
              pendingOrphans = [];
            }
          }

          // Nếu là ảnh ma trận tổng hợp đủ nhiều nhóm (>= 2 nhóm & >= 15 CT) nạp đè đợt cũ -> thay mới sạch để không trộn data cũ
          const isFullMultiGroupMatrix = Boolean(
            preGeom.layout === 'matrix_pct_staff' &&
            scanned.data &&
            Array.isArray(scanned.data.programs) &&
            scanned.data.programs.length >= 15 &&
            new Set(scanned.data.programs.map((p) => p && p.groupId).filter(Boolean)).size >= 2
          );
          if (isFullMultiGroupMatrix && successContestImgs === 0 && accData && (!hadPriorCompletedQueue || accData.sourceMode !== 'matrix_pct')) {
            accData = null;
            lastExpandedKey = '';
            pendingOrphans = [];
            checkedFreshSessionReset = true;
          }

          const mergedRes = mergeContestDataSmart(accData, scanned.data, scanned.orphanStaff, lastExpandedKey, pendingOrphans, {
            sameBatch: successContestImgs > 0
          });
          accData = mergedRes.data;
          lastExpandedKey = mergedRes.lastExpandedKey;
          pendingOrphans = mergedRes.pendingOrphans || [];
          tdnvState.lastExpandedKey = lastExpandedKey;
          tdnvState.pendingOrphans = pendingOrphans;
          totalStitched += mergedRes.stitchedCount;
          totalDedup += mergedRes.dedupCount;
          successContestImgs++;

          const newExpCnt = scanned.data ? scanned.data.programs.filter((p) => p.staff && p.staff.length).length : 0;
          const newProgCnt = scanned.data ? scanned.data.programs.length : 0;
          const newStaffCnt = (scanned.data ? scanned.data.programs.reduce((a, p) => a + (p.staff ? p.staff.length : 0), 0) : 0) + scanned.orphanStaff.length;
          const isPctMxDone = preGeom.layout === 'matrix_pct_staff';
          const mxStaffCount = (isPctMxDone && scanned.data && Array.isArray(scanned.data.matrixStaff)) ? scanned.data.matrixStaff.length : 0;
          qItem.status = 'done';
          const ctLabel = isPctMxDone
            ? `${newProgCnt} CT`
            : (newExpCnt > 0 ? `${newExpCnt} CT` : (newProgCnt > 0 ? `${newProgCnt} CT` : (scanned.orphanStaff.length ? 'Nối CT' : '0 CT')));
          qItem.detail = isPctMxDone
            ? `✓ Ma trận % • ${ctLabel} • ${mxStaffCount || newStaffCnt} NV`
            : (mergedRes.stitchedCount > 0
              ? `✓ ${ctLabel} • ${newStaffCnt} NV (+nối ${mergedRes.stitchedCount})`
              : `✓ ${ctLabel} • ${newStaffCnt} NV`);

          // Hiển thị kết quả tăng dần ngay sau mỗi ảnh xong để người dùng xem tức thì
          if (accData) {
            tdnvState.data = accData;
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

      if (!stillSameSession()) {
        setTdNvProgress(false, '', 0);
        return null;
      }

      if (allRawDumps.length) tdnvState.rawOcrDump = allRawDumps.join('\n\n');

      setTdNvProgress(false, '', 100);
      if ((successContestImgs > 0 || routedRevenueImgs > 0 || routedInstallmentImgs > 0) && skMod && typeof skMod.syncNow === 'function') {
        const syncKeys = [];
        if (successContestImgs > 0) syncKeys.push('staffContest');
        if (routedRevenueImgs > 0) syncKeys.push('staffHealth');
        if (routedInstallmentImgs > 0) syncKeys.push('staffInstallment');
        await skMod.syncNow(syncKeys, sessionCtx ? sessionCtx.storeCode : undefined);
      }

      const expTotal = accData ? accData.programs.filter((p) => p.staff && p.staff.length).length : 0;
      const pendingOrphanStaff = pendingOrphans.reduce((sum, g) => sum + (Array.isArray(g) ? g.length : ((g && g.staff) ? g.staff.length : 0)), 0);
      const parts = [];
      if (successContestImgs > 0) parts.push(`${successContestImgs} ảnh Thi đua NV (${expTotal} CT có chi tiết NV)`);
      if (routedRevenueImgs > 0) parts.push(`${routedRevenueImgs} ảnh tự nhận diện → DT QĐ NV`);
      if (routedInstallmentImgs > 0) {
        const tgTotal = accInstallmentData && Array.isArray(accInstallmentData.items) ? accInstallmentData.items.length : 0;
        parts.push(`${routedInstallmentImgs} ảnh tự nhận diện → Tỷ Trọng Trả Góp${tgTotal ? ` (${tgTotal} NV)` : ''}`);
      }
      if (totalStitched > 0) parts.push(`tự nối ${totalStitched} dòng NV bị cắt`);
      if (totalDedup > 0) parts.push(`lọc ${totalDedup} dòng trùng`);
      if (failedImgs > 0) parts.push(`${failedImgs} ảnh lỗi`);

      if (routedInstallmentImgs > 0 && successContestImgs === 0 && routedRevenueImgs === 0) {
        const tgEl = document.getElementById('skTgCardBox') || document.getElementById('skTgDashboardHost');
        if (tgEl && typeof tgEl.scrollIntoView === 'function') {
          try { tgEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { }
        }
      }

      if (successContestImgs > 0 && !accData && pendingOrphanStaff > 0) {
        showToastMsg(`⏳ Đã đọc ${pendingOrphanStaff} dòng NV nhưng ảnh chưa có dòng tên chương trình — hãy dán thêm ảnh có tên ngành hàng để tự ghép!`, 'info');
      } else {
        showToastMsg(
          parts.length
            ? `🧠 Tự động phân tích hoàn tất: ${parts.join(' • ')} & đã đồng bộ!`
            : 'Không có dữ liệu mới nào được phân tích.',
          failedImgs > 0 && successContestImgs === 0 && routedRevenueImgs === 0 && routedInstallmentImgs === 0 ? 'error' : 'success'
        );
      }
      return tdnvState.data;
    } finally {
      await terminateWorkers(workers);
      tdnvState.scanning = false;
      renderQueueUi();
      // Nếu người dùng vừa dán thêm ảnh đúng khoảnh khắc đồng bộ kết thúc (và vẫn cùng mã ST) -> tự quét tiếp ngay
      if (stillSameSession() && tdnvState.queue.some((q) => q.status === 'pending')) {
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
    let activeTeam = getActiveStoreTeam();

    // Khi chưa cấu hình DS NV và đang đọc bảng Ma trận: suy ra đội bán hàng có giao Target (>0) hoặc từ danh sách dòng NV của Ma trận % để tự phát hiện NV 0 số
    if (!activeTeam.length && rawPrograms.length) {
      const targetTeamMap = new Map();
      let seq = 0;
      if (data && Array.isArray(data.matrixStaff) && data.matrixStaff.length) {
        data.matrixStaff.forEach((st) => {
          if (!st || (!st.code && !st.name)) return;
          const k = staffUniqueKey(st);
          if (!targetTeamMap.has(k)) {
            targetTeamMap.set(k, {
              code: st.code || '',
              name: st.name || '',
              role: st.role || '',
              targetEnabled: true,
              inRoster: true,
              rosterOrder: seq++
            });
          }
        });
      }
      rawPrograms.forEach((p) => {
        (p && p.staff ? p.staff : []).forEach((st) => {
          if (!st) return;
          const hasValidMetric = (Number.isFinite(st.target) && st.target > 0) ||
            (Boolean(data && data.sourceMode === 'matrix_pct') && Number.isFinite(st.projPct));
          if (!hasValidMetric) return;
          const k = staffUniqueKey(st);
          if (!targetTeamMap.has(k)) {
            targetTeamMap.set(k, {
              code: st.code || '',
              name: st.name || '',
              role: st.role || '',
              targetEnabled: true,
              inRoster: true,
              rosterOrder: seq++
            });
          }
        });
      });
      activeTeam = Array.from(targetTeamMap.values());
    }

    const rosterOrderByKey = new Map();
    activeTeam.forEach((m, idx) => {
      rosterOrderByKey.set(staffUniqueKey(m), idx);
    });

    // Đồng bộ trực tiếp danh sách nhân viên trong từng chương trình khớp với Cấu hình DS NV
    const isPctMatrixData = Boolean(data && data.sourceMode === 'matrix_pct');
    const isMatrixData = Boolean(data && (data.sourceMode === 'matrix' || isPctMatrixData || data.projCalculated));
    let hiddenOutsideKeys = new Set();
    const programs = rawPrograms.map((p) => {
      const hasRawStaff = Boolean(p.staff && p.staff.length > 0);
      if (!hasRawStaff) {
        // Với ảnh Ma trận: cột đã quét (Target > 0 & Thực hiện = 0, hoặc ma trận % có cột 0%) vẫn tính là ngành đã quét (0% cho mọi NV)
        const isZeroMatrixCol = Boolean(
          (isPctMatrixData && Number.isFinite(p.projPct)) ||
          (isMatrixData && Number.isFinite(p.target) && p.target > 0 && p.actual === 0)
        );
        return { ...p, isExpanded: isZeroMatrixCol, staff: [] };
      }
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
          actual: isPctMatrixData ? null : 0,
          target: isPctMatrixData ? null : perTarget,
          cumPct: isPctMatrixData ? null : 0,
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
        const hasTargetEval = Number.isFinite(st.projPct) || Boolean(st.isZeroMissing);
        if (hasTargetEval) {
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
            const isZeroPerf = Boolean(st.isZeroMissing) || (
              Number.isFinite(st.actual) ? st.actual <= 0 : (!Number.isFinite(st.projPct) || st.projPct <= 0)
            );
            if (isZeroPerf) rec.zeroCount++;
            if (!Number.isFinite(st.projPct) || st.projPct < 60) {
              rec.weakProgs.push(`${p.name} (${fmtPct(st.projPct)})`);
            }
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
      <div class="sk-tdnv-smart-wrap" hidden style="display:none;">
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

  const MATRIX_GROUP_DEFS = [
    { id: 'ict', label: 'NHÓM ICT', icon: '📱' },
    { id: 'service', label: 'NHÓM DỊCH VỤ', icon: '⚙️' },
    { id: 'cegd', label: 'NHÓM CE & GD', icon: '🛒' }
  ];

  function classifyContestGroupStrict(progName) {
    const k = stripVn(String(progName || '')).replace(/[^a-z0-9]+/g, ' ').trim();
    const c = k.replace(/\s+/g, '');
    if (!k) return '';
    // 1. NHÓM DỊCH VỤ (kiểm tra trước để "Trả chậm Điện máy & Gia dụng" hay "Bảo hiểm" không bị lọt vào CE & GD)
    if (
      (k.includes('sim') && (k.includes('vas') || k.includes('dmx') || k.includes('so') || k.includes('st'))) ||
      c.includes('simvas') ||
      c.includes('simst') ||
      c.includes('simdmx') ||
      /\bsim\b/.test(k) ||
      /\bvas\b/.test(k) ||
      k.includes('bao hiem') ||
      c.includes('baohiem') ||
      k.includes('bao hanh') ||
      c.includes('baohanh') ||
      k.includes('gia han') ||
      c.includes('giahan') ||
      c.includes('1doi1') ||
      k.includes('1 doi 1') ||
      /\bncc\b/.test(k) ||
      k.includes('nap rut') ||
      c.includes('naprut') ||
      k.includes('vay tien') ||
      c.includes('vaytien') ||
      k.includes('mo the') ||
      c.includes('mothe') ||
      k.includes('the tin dung') ||
      c.includes('thetindung') ||
      k.includes('vpbank') ||
      k.includes('tpbank') ||
      k.includes('shinhan') ||
      k.includes('tra cham') ||
      c.includes('tracham') ||
      k.includes('tra gop') ||
      c.includes('tragop') ||
      k.includes('khong tinh hc') ||
      c.includes('khongtinhhc') ||
      k.includes('home credit') ||
      c.includes('homecredit') ||
      k.includes('fe credit') ||
      c.includes('fecredit') ||
      k.includes('vi tra sau') ||
      c.includes('vitrasau') ||
      /\bott\b/.test(k) ||
      k.includes('mango') ||
      k.includes('icallme') ||
      k.includes('dich vu') ||
      c.includes('dichvu') ||
      k.includes('thu ho') ||
      c.includes('thuho') ||
      k.includes('tai chinh') ||
      c.includes('taichinh')
    ) {
      return 'service';
    }
    // 2. NHÓM ICT
    if (
      k.includes('dien thoai') ||
      c.includes('dienthoai') ||
      /\bdtdd\b/.test(k) ||
      k.includes('oppo') ||
      k.includes('vivo') ||
      k.includes('realme') ||
      k.includes('iphone') ||
      k.includes('apple') ||
      k.includes('xiaomi') ||
      k.includes('redmi') ||
      k.includes('honor') ||
      k.includes('tecno') ||
      k.includes('tablet') ||
      k.includes('ipad') ||
      k.includes('android') ||
      k.includes('laptop') ||
      k.includes('macbook') ||
      k.includes('camera') ||
      k.includes('tai nghe') ||
      c.includes('tainghe') ||
      k.includes('cap sac') ||
      c.includes('capsac') ||
      k.includes('sac du phong') ||
      c.includes('sacduphong') ||
      c.includes('duphong') ||
      k.includes('dong ho') ||
      c.includes('dongho') ||
      k.includes('dong hd') ||
      c.includes('donghd') ||
      k.includes('smartwatch') ||
      k.includes('phu kien') ||
      c.includes('phukien') ||
      k.includes('topzone') ||
      k.includes('man hinh') ||
      c.includes('manhinh') ||
      k.includes('chuot') ||
      k.includes('ban phim') ||
      c.includes('banphim') ||
      k.includes('router') ||
      k.includes('wifi') ||
      k.includes('may in') ||
      c.includes('mayin') ||
      /\bloa\b/.test(k) ||
      k.includes('nlmt') ||
      k.includes('nang luong mat') ||
      c.includes('nangluongmat') ||
      /\bden\b/.test(k)
    ) {
      return 'ict';
    }
    // 3. NHÓM CE & GD
    if (
      c.includes('cesamsung') ||
      /\bce\b/.test(k) ||
      k.includes('tivi') ||
      /\btv\b/.test(k) ||
      k.includes('tcl') ||
      k.includes('samsung') ||
      k.includes('sanaky') ||
      k.includes('dien tu') ||
      c.includes('dientu') ||
      k.includes('dien lanh') ||
      c.includes('dienlanh') ||
      k.includes('dien may') ||
      c.includes('dienmay') ||
      k.includes('may loc nuoc') ||
      c.includes('maylocnuoc') ||
      k.includes('loc nuoc') ||
      c.includes('locnuoc') ||
      k.includes('may giat') ||
      c.includes('maygiat') ||
      k.includes('may say') ||
      c.includes('maysay') ||
      k.includes('rua chen') ||
      c.includes('ruachen') ||
      k.includes('tu lanh') ||
      c.includes('tulanh') ||
      k.includes('tu dong') ||
      c.includes('tudong') ||
      k.includes('tu mat') ||
      c.includes('tumat') ||
      k.includes('hut bui') ||
      c.includes('hutbui') ||
      k.includes('loc kk') ||
      c.includes('lockk') ||
      k.includes('khong khi') ||
      c.includes('khongkhi') ||
      k.includes('hut am') ||
      c.includes('hutam') ||
      k.includes('tao am') ||
      c.includes('taoam') ||
      k.includes('nuoc nong') ||
      c.includes('nuocnong') ||
      k.includes('noi com') ||
      c.includes('noicom') ||
      k.includes('noi chien') ||
      c.includes('noichien') ||
      k.includes('noi ') ||
      k.includes('quat') ||
      k.includes('may lanh') ||
      c.includes('maylanh') ||
      k.includes('dieu hoa') ||
      c.includes('dieuhoa') ||
      k.includes('gia dung') ||
      c.includes('giadung') ||
      k.includes('bep') ||
      k.includes('vi song') ||
      c.includes('visong') ||
      k.includes('lo nuong') ||
      c.includes('lonuong') ||
      k.includes('may xay') ||
      c.includes('mayxay') ||
      k.includes('may ep') ||
      c.includes('mayep') ||
      k.includes('ban ui') ||
      c.includes('banui') ||
      k.includes('am dun') ||
      c.includes('amdun') ||
      k.includes('binh dun') ||
      c.includes('binhdun') ||
      k.includes('xe dap') ||
      c.includes('xedap') ||
      k.includes('cay nuoc') ||
      c.includes('caynuoc')
    ) {
      return 'cegd';
    }
    return '';
  }

  function classifyContestGroup(progName) {
    return classifyContestGroupStrict(progName) || 'cegd';
  }

  function buildSummaryMatrixModel(stats, searchQuery = '') {
    const expandedProgs = (stats && Array.isArray(stats.programs))
      ? stats.programs.filter((p) => p && (p.isExpanded || (p.staff && p.staff.length > 0)))
      : [];
    if (!expandedProgs.length || !stats.staffMatrix || !stats.staffMatrix.length) {
      return { groups: [], columns: [], rows: [], totalCols: 0 };
    }

    const bucketMap = { ict: [], service: [], cegd: [] };
    expandedProgs.forEach((p) => {
      const explicitGid = normalizeGroupId(p.groupId || p.group || '');
      const gid = (explicitGid && bucketMap[explicitGid]) ? explicitGid : classifyContestGroup(p.name);
      (bucketMap[gid] || bucketMap.cegd).push(p);
    });

    const groups = [];
    const columns = [];
    MATRIX_GROUP_DEFS.forEach((def) => {
      const list = bucketMap[def.id] || [];
      if (!list.length) return;
      groups.push({ ...def, programs: list });
      list.forEach((p) => columns.push({ ...p, groupId: def.id }));
    });

    const q = stripVn(searchQuery || '').trim();
    const rows = stats.staffMatrix
      .filter((rec) => !q || stripVn(`${rec.code} ${rec.name} ${rec.role}`).includes(q))
      .map((rec) => {
        const entryByProgKey = new Map();
        (rec.entries || []).forEach((e) => {
          entryByProgKey.set(e.progKey, e);
        });
        let passCount = 0;
        let evalCount = 0;
        const cells = columns.map((col) => {
          const entry = entryByProgKey.get(col.key) || null;
          if (!entry) {
            return { progKey: col.key, progName: col.name, unit: col.unit, projPct: null, actual: null, target: null, cumPct: null, tone: 'empty', text: '—', entry: null };
          }
          evalCount++;
          const pct = Number.isFinite(entry.projPct) ? entry.projPct : null;
          if (pct !== null && pct >= 100) passCount++;
          let tone = 'empty';
          if (pct === null) tone = 'empty';
          else if (pct >= 100) tone = 'pass';
          else if (pct >= 80) tone = 'near';
          else if (pct > 0) tone = 'miss';
          else tone = 'zero';
          const text = pct === null ? '—' : (Math.abs(pct - Math.round(pct)) < 0.05 ? `${Math.round(pct)}%` : `${pct.toFixed(1)}%`);
          return {
            progKey: col.key,
            progName: col.name,
            unit: col.unit,
            projPct: pct,
            actual: entry.actual,
            target: entry.target,
            cumPct: entry.cumPct,
            tone,
            text,
            entry
          };
        });
        const denom = columns.length;
        const rate = denom > 0 ? Math.round(((passCount / denom) * 100) * 10) / 10 : 0;
        return {
          key: rec.key,
          code: rec.code || '',
          name: rec.name || '',
          role: rec.role || '',
          inRoster: rec.inRoster,
          rosterOrder: rec.rosterOrder,
          passCount,
          totalCols: denom,
          evalCount,
          rate,
          avgProj: rec.avgProj || 0,
          cells
        };
      });

    const sortKey = tdnvState.matrixSortKey || 'dat';
    const dir = tdnvState.matrixSortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sortKey === 'name') {
        return dir * stripVn(a.name).localeCompare(stripVn(b.name));
      }
      if (sortKey === 'code') {
        return dir * String(a.code).localeCompare(String(b.code), undefined, { numeric: true });
      }
      if (sortKey === 'rate') {
        return dir * ((a.rate - b.rate) || (a.passCount - b.passCount) || (a.avgProj - b.avgProj));
      }
      if (sortKey.startsWith('prog:')) {
        const pk = sortKey.slice(5);
        const ca = a.cells.find((c) => c.progKey === pk);
        const cb = b.cells.find((c) => c.progKey === pk);
        const va = (ca && Number.isFinite(ca.projPct)) ? ca.projPct : -999999;
        const vb = (cb && Number.isFinite(cb.projPct)) ? cb.projPct : -999999;
        if (va !== vb) return dir * (va - vb);
        return (b.passCount - a.passCount) || (b.avgProj - a.avgProj);
      }
      // Mặc định: sắp theo ĐẠT (số ngành) -> Tỷ lệ -> TB % DK -> thứ tự DS
      return dir * ((a.passCount - b.passCount) || (a.rate - b.rate) || (a.avgProj - b.avgProj)) || ((a.rosterOrder ?? 9999) - (b.rosterOrder ?? 9999));
    });

    return { groups, columns, rows, totalCols: columns.length };
  }

  function renderSummaryMatrixSection(d, stats, searchQuery = '') {
    const model = buildSummaryMatrixModel(stats, searchQuery);
    if (!model.columns.length || !model.rows.length) return '';

    const sortKey = tdnvState.matrixSortKey || 'dat';
    const sortArrow = (k) => (sortKey === k ? `<span class="sk-tdnv-mx-sort-ico">${tdnvState.matrixSortDir === 'asc' ? '▲' : '▼'}</span>` : '');

    const grpHeaderCells = model.groups.map((g) => {
      const grpLbl = g.programs.length === 1
        ? `${g.icon} ${esc(g.label)} (1)`
        : `${g.icon} ${esc(g.label)} (${g.programs.length} NGÀNH HÀNG)`;
      return `<th colspan="${g.programs.length}" class="sk-tdnv-mx-grp is-${g.id}">${grpLbl}</th>`;
    }).join('');

    const colGroupCols = `
      <colgroup>
        <col class="sk-tdnv-mx-col-stt">
        <col class="sk-tdnv-mx-col-code">
        <col class="sk-tdnv-mx-col-name">
        <col class="sk-tdnv-mx-col-dat">
        <col class="sk-tdnv-mx-col-rate">
        ${model.columns.map(() => '<col class="sk-tdnv-mx-col-prog">').join('')}
      </colgroup>`;

    const progHeaderCells = model.columns.map((p) => {
      const sk = `prog:${p.key}`;
      const isSorted = sortKey === sk;
      const grpCls = `is-${esc(p.groupId || 'other')}`;
      return `
        <th class="sk-tdnv-mx-th-prog ${grpCls}${isSorted ? ' is-sorted' : ''}" data-tdnv-mx-sort="${esc(sk)}" title="Bấm để sắp xếp theo ${esc(p.name)} (${esc(p.unit)})">
          <span class="sk-tdnv-mx-prog-lbl">${esc(p.name)}</span>
          <span class="sk-tdnv-mx-prog-meta">
            ${p.star ? '<span class="sk-td-star">★</span>' : ''}
            <span class="sk-td-unit-tag${p.unit === 'SL' ? ' is-sl' : ''}">${esc(p.unit)}</span>
            ${sortArrow(sk)}
          </span>
        </th>`;
    }).join('');

    const bodyRowsHtml = model.rows.map((row, idx) => {
      const rankCls = idx === 0 ? ' is-r1' : (idx === 1 ? ' is-r2' : (idx === 2 ? ' is-r3' : ''));
      const rateTone = row.rate >= 80 ? 'is-pass' : (row.rate >= 40 ? 'is-near' : 'is-miss');
      const cellsHtml = row.cells.map((cell) => {
        const hasActTgt = cell.actual !== null || cell.target !== null;
        const tip = cell.entry
          ? (hasActTgt
            ? `${row.name} • ${cell.progName}: TH ${fmtVal(cell.actual, cell.unit)} / Target ${fmtVal(cell.target, cell.unit)} • DK ${cell.text}`
            : `${row.name} • ${cell.progName}: Dự kiến ${cell.text}`)
          : `${row.name} • ${cell.progName}: Chưa có dữ liệu`;
        return `<td class="sk-tdnv-mx-cell is-${cell.tone}" title="${esc(tip)}">${esc(cell.text)}</td>`;
      }).join('');

      return `
        <tr>
          <td class="sk-tdnv-mx-col-stt"><span class="sk-tdnv-mx-rank${rankCls}">${idx + 1}</span></td>
          <td class="sk-tdnv-mx-col-code">${row.code ? `<span class="sk-nv-code-pill">${esc(row.code)}</span>` : '—'}</td>
          <td class="sk-tdnv-mx-col-name">${esc(row.name)}</td>
          <td class="sk-tdnv-mx-col-dat">${row.passCount}/${row.totalCols}</td>
          <td class="sk-tdnv-mx-col-rate"><span class="sk-tdnv-mx-rate-pill ${rateTone}">${row.rate.toFixed(1)}%</span></td>
          ${cellsHtml}
        </tr>`;
    }).join('');

    return `
      <div class="sk-tdnv-mx-card" id="skTdNvMatrixCard">
        <div class="sk-tdnv-mx-head">
          <div class="sk-tdnv-mx-head-left">
            <h5 class="sk-tdnv-mx-title">📊 BẢNG TỔNG HỢP THI ĐUA NHÂN VIÊN (${model.rows.length} NV × ${model.totalCols} NGÀNH HÀNG)</h5>
            <span class="sk-tdnv-mx-sub">Hiển thị % HT dự kiến từng nhân viên theo nhóm ICT • DỊCH VỤ • CE &amp; GD (bấm tiêu đề cột để sắp xếp)</span>
          </div>
          <div class="sk-tdnv-mx-head-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTdNvBtnExportMatrixPng">📸 Xuất ảnh tổng hợp</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnToggleMatrix">${tdnvState.matrixCollapsed ? '🔽 Mở bảng tổng hợp' : '🔼 Thu gọn'}</button>
          </div>
        </div>
        ${tdnvState.matrixCollapsed ? '' : `
        <div class="sk-tdnv-mx-scroll">
          <table class="sk-tdnv-mx-table">
            ${colGroupCols}
            <thead>
              <tr>
                <th rowspan="2" class="sk-tdnv-mx-th-fixed sk-tdnv-mx-col-stt" data-tdnv-mx-sort="dat">STT</th>
                <th rowspan="2" class="sk-tdnv-mx-th-fixed sk-tdnv-mx-col-code" data-tdnv-mx-sort="code">MÃ NV${sortArrow('code')}</th>
                <th rowspan="2" class="sk-tdnv-mx-th-fixed sk-tdnv-mx-col-name" data-tdnv-mx-sort="name">NHÂN VIÊN${sortArrow('name')}</th>
                <th rowspan="2" class="sk-tdnv-mx-th-fixed sk-tdnv-mx-col-dat" data-tdnv-mx-sort="dat">ĐẠT${sortArrow('dat')}<span class="sk-tdnv-mx-th-sub">(Số ngành)</span></th>
                <th rowspan="2" class="sk-tdnv-mx-th-fixed sk-tdnv-mx-col-rate" data-tdnv-mx-sort="rate">TỶ LỆ${sortArrow('rate')}<span class="sk-tdnv-mx-th-sub">(% Số ngành)</span></th>
                ${grpHeaderCells}
              </tr>
              <tr>
                ${progHeaderCells}
              </tr>
            </thead>
            <tbody>
              ${bodyRowsHtml}
            </tbody>
          </table>
        </div>
        <div class="sk-tdnv-mx-legend">
          <span>CHÚ THÍCH MÀU SẮC:</span>
          <span class="sk-tdnv-mx-leg-item"><span class="sk-tdnv-mx-swatch is-pass"></span>≥ 100% (Đạt tốt)</span>
          <span class="sk-tdnv-mx-leg-item"><span class="sk-tdnv-mx-swatch is-near"></span>80% – &lt; 100% (Gần đạt)</span>
          <span class="sk-tdnv-mx-leg-item"><span class="sk-tdnv-mx-swatch is-miss"></span>&lt; 80% (Chưa đạt)</span>
          <span class="sk-tdnv-mx-leg-item"><span class="sk-tdnv-mx-swatch is-zero"></span>0%</span>
          <span class="sk-tdnv-mx-leg-item"><span class="sk-tdnv-mx-swatch is-empty"></span>Không có dữ liệu</span>
        </div>`}
      </div>`;
  }

  async function exportSummaryMatrixPng() {
    if (!tdnvState.data || !tdnvState.data.programs.length) return null;
    const d = tdnvState.data;
    const stats = computeStats(d);
    const model = buildSummaryMatrixModel(stats, '');
    if (!model.columns.length || !model.rows.length) {
      showToastMsg('Chưa có chương trình mở rộng chi tiết nhân viên để xuất bảng tổng hợp.', 'info');
      return null;
    }

    const fontStack = '"UTM Avo", "Be Vietnam Pro", "Montserrat", sans-serif';
    if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
      const sample = 'BẢNG TỔNG HỢP THI ĐUA NHÂN VIÊN NHÓM ICT DỊCH VỤ CE GD MÃ NV ĐẠT TỶ LỆ 0123456789%';
      try {
        await Promise.all([
          document.fonts.load('700 14px "UTM Avo"', sample),
          document.fonts.load('700 18px "UTM Avo"', sample),
          document.fonts.load('700 28px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const storeCode = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? ((window.SucKhoeModule.getState() || {}).storeCode || '')
      : '';

    const PAD = 28;
    const wStt = 52;
    const wCode = 84;
    const wName = 210;
    const wDat = 84;
    const wRate = 92;
    const leftW = wStt + wCode + wName + wDat + wRate;
    // Độ rộng mỗi cột ngành hàng CỐ ĐỊNH bằng đúng cột ĐẠT (wDat = 84px); tên ngành dài tự xuống dòng!
    const effProgColW = wDat;
    const tableW = leftW + model.columns.length * effProgColW;
    const W = Math.round(tableW + PAD * 2);

    // Tạo context tạm để đo & tự xuống dòng tên ngành, tiêu đề nhóm và chú thích trước khi tính chiều cao canvas
    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = 4;
    measureCanvas.height = 4;
    const mCtx = measureCanvas.getContext('2d');

    const wrapLinesWithCtx = (targetCtx, txt, maxW, maxLines = 8) => {
      const words = String(txt || '').split(/\s+/).filter(Boolean);
      const out = [];
      let cur = '';
      const pushOrBreakWord = (word) => {
        if (targetCtx.measureText(word).width <= maxW) {
          cur = word;
          return;
        }
        // Tự bẻ từ quá dài (không có khoảng trắng) thay vì tràn cột
        let piece = '';
        for (let ci = 0; ci < word.length; ci++) {
          const next = piece + word[ci];
          if (targetCtx.measureText(next).width > maxW && piece) {
            out.push(piece);
            piece = word[ci];
          } else {
            piece = next;
          }
        }
        cur = piece;
      };
      for (let i = 0; i < words.length; i++) {
        const wWord = words[i];
        const cand = cur ? `${cur} ${wWord}` : wWord;
        if (targetCtx.measureText(cand).width <= maxW) {
          cur = cand;
        } else {
          if (cur) out.push(cur);
          if (out.length >= maxLines - 1) {
            const rest = [wWord, ...words.slice(i + 1)].join(' ');
            let trimmed = rest;
            while (trimmed.length > 3 && targetCtx.measureText(trimmed + '…').width > maxW) trimmed = trimmed.slice(0, -1);
            out.push(trimmed === rest ? rest : `${trimmed}…`);
            return out;
          }
          pushOrBreakWord(wWord);
        }
      }
      if (cur) out.push(cur);
      return out.length ? out : ['—'];
    };

    // 1. Đo số dòng của từng tên ngành hàng trong bề rộng cố định (wDat - 10)
    const progFontSize = 11;
    const progLineH = 14.5;
    mCtx.font = `700 ${progFontSize}px ${fontStack}`;
    const colWrappedLines = model.columns.map((col) => wrapLinesWithCtx(mCtx, col.name, effProgColW - 10, 8));
    const maxProgLines = Math.max(1, ...colWrappedLines.map((ls) => ls.length));
    const SUB_H = Math.max(66, Math.round(maxProgLines * progLineH + 34));

    // 2. Đo tiêu đề nhóm (tự xuống dòng khi nhóm chỉ có 1 cột rộng 84px)
    const grpLineH = 14.5;
    const grpLayouts = model.groups.map((g) => {
      const gw = g.programs.length * effProgColW;
      const maxGrpW = Math.max(40, gw - 10);
      const isSingleCol = g.programs.length === 1;
      const fullTxt = isSingleCol ? `${g.label} (1)` : `${g.label} (${g.programs.length} NGÀNH HÀNG)`;
      const fSize = isSingleCol ? 11 : 12.5;
      mCtx.font = `700 ${fSize}px ${fontStack}`;
      let lines = wrapLinesWithCtx(mCtx, fullTxt, maxGrpW, 3);
      if (!isSingleCol && lines.length > 2) {
        lines = wrapLinesWithCtx(mCtx, `${g.label} (${g.programs.length})`, maxGrpW, 2);
      }
      return { g, gw, fSize, lines };
    });
    const maxGrpLines = Math.max(1, ...grpLayouts.map((gl) => gl.lines.length));
    const GRP_H = Math.max(38, Math.round(maxGrpLines * grpLineH + 14));

    // 3. Đo & tự xuống dòng thanh chú thích màu sắc khi bảng gọn (ít cột)
    const legItems = [
      { label: '≥ 100% (Đạt tốt)', bg: '#dcfce7' },
      { label: '80% – < 100% (Gần đạt)', bg: '#fef9c3' },
      { label: '< 80% (Chưa đạt)', bg: '#fee2e2' },
      { label: '0%', bg: '#fff1f2' },
      { label: 'Không có dữ liệu', bg: '#f8fafc' }
    ];
    mCtx.font = `700 12px ${fontStack}`;
    const legPrefix = 'CHÚ THÍCH MÀU SẮC:';
    const legPrefixW = mCtx.measureText(legPrefix).width + 14;
    const legMaxX = tableW - 16;
    const legRows = [];
    let curLegRow = [];
    let curLegX = 16 + legPrefixW;
    legItems.forEach((li) => {
      const itemW = 22 + mCtx.measureText(li.label).width + 18;
      if (curLegRow.length && curLegX + itemW > legMaxX) {
        legRows.push(curLegRow);
        curLegRow = [];
        curLegX = 16;
      }
      curLegRow.push({ ...li, x: curLegX });
      curLegX += itemW;
    });
    if (curLegRow.length) legRows.push(curLegRow);
    const LEGEND_ROW_H = 24;
    const LEGEND_H = Math.max(46, 18 + legRows.length * LEGEND_ROW_H);

    const HERO_H = 104;
    const ROW_H = 44;
    const H = Math.round(PAD + HERO_H + 16 + GRP_H + SUB_H + model.rows.length * ROW_H + LEGEND_H + PAD);

    const scale = W > 2600 ? 1.5 : 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    const rRect = (x, y, rw, rh, rad) => {
      const r = Math.min(rad, rw / 2, rh / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + rw, y, x + rw, y + rh, r);
      ctx.arcTo(x + rw, y + rh, x, y + rh, r);
      ctx.arcTo(x, y + rh, x, y, r);
      ctx.arcTo(x, y, x + rw, y, r);
      ctx.closePath();
    };

    // Nền trang
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Banner xanh đậm chuẩn web hiện tại (tự co chữ vừa khít khi bảng gọn ít cột)
    let y = PAD;
    const grad = ctx.createLinearGradient(PAD, y, PAD + tableW, y + HERO_H);
    grad.addColorStop(0, '#0f2854');
    grad.addColorStop(0.55, '#074587');
    grad.addColorStop(1, '#0284c7');
    ctx.save();
    rRect(PAD, y, tableW, HERO_H, 18);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const heroTitle = `🏆 ${formatContestDisplayTitle(d, { prefix: 'TỔNG HỢP THI ĐUA NHÂN VIÊN' })}`;
    let heroTitleSize = 26;
    ctx.font = `700 ${heroTitleSize}px ${fontStack}`;
    while (heroTitleSize > 15 && ctx.measureText(heroTitle).width > tableW - 48) {
      heroTitleSize -= 1;
      ctx.font = `700 ${heroTitleSize}px ${fontStack}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(heroTitle, PAD + 24, y + 46);

    const metaParts = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      `${model.rows.length} NV`,
      `${model.totalCols} ngành hàng`,
      d.projInfo ? `${d.projInfo.shortLabel} (${d.projInfo.factorTxt})` : '',
      d.capturedAt ? `Cập nhật: ${d.capturedAt}` : ''
    ].filter(Boolean).join('  •  ');
    let metaSize = 15;
    ctx.font = `700 ${metaSize}px ${fontStack}`;
    while (metaSize > 11 && ctx.measureText(metaParts).width > tableW - 48) {
      metaSize -= 0.5;
      ctx.font = `700 ${metaSize}px ${fontStack}`;
    }
    ctx.fillStyle = '#dbeafe';
    ctx.fillText(metaParts, PAD + 24, y + 78);

    y += HERO_H + 16;

    // Khung bảng trắng bo góc
    const tableH = GRP_H + SUB_H + model.rows.length * ROW_H + LEGEND_H;
    ctx.save();
    rRect(PAD, y, tableW, tableH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    // Header 5 cột trái cố định
    const headH = GRP_H + SUB_H;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(PAD, y, leftW, headH);

    const fixedCols = [
      { label: 'STT', sub: '', w: wStt, align: 'center' },
      { label: 'MÃ NV', sub: '', w: wCode, align: 'center' },
      { label: 'NHÂN VIÊN', sub: '', w: wName, align: 'left' },
      { label: 'ĐẠT', sub: '(Số ngành)', w: wDat, align: 'center' },
      { label: 'TỶ LỆ', sub: '(% Số ngành)', w: wRate, align: 'center' }
    ];
    let cx = PAD;
    fixedCols.forEach((fc) => {
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 13px ${fontStack}`;
      ctx.textAlign = fc.align;
      const tx = fc.align === 'left' ? cx + 12 : cx + fc.w / 2;
      ctx.fillText(fc.label, tx, y + (fc.sub ? headH / 2 - 2 : headH / 2 + 5));
      if (fc.sub) {
        ctx.font = `700 10.5px ${fontStack}`;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(fc.sub, tx, y + headH / 2 + 15);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx + fc.w, y);
      ctx.lineTo(cx + fc.w, y + headH);
      ctx.stroke();
      cx += fc.w;
    });

    // Header nhóm (ICT / DỊCH VỤ / CE & GD / KHÁC) — tự xuống dòng đẹp khi nhóm chỉ có 1 cột
    const grpColors = {
      ict: { bg: '#f59e0b', fg: '#0f172a' },
      service: { bg: '#10b981', fg: '#052e16' },
      cegd: { bg: '#2563eb', fg: '#ffffff' },
      other: { bg: '#475569', fg: '#ffffff' }
    };
    let gx = PAD + leftW;
    grpLayouts.forEach(({ g, gw, fSize, lines }) => {
      const palette = grpColors[g.id] || grpColors.other;
      ctx.fillStyle = palette.bg;
      ctx.fillRect(gx, y, gw, GRP_H);
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx + 3, y, Math.max(8, gw - 6), GRP_H);
      ctx.clip();
      ctx.fillStyle = palette.fg;
      ctx.textAlign = 'center';
      ctx.font = `700 ${fSize}px ${fontStack}`;
      const blockH = lines.length * grpLineH;
      const startGY = y + (GRP_H - blockH) / 2 + grpLineH - 3;
      lines.forEach((ln, li) => {
        ctx.fillText(ln, gx + gw / 2, startGY + li * grpLineH);
      });
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(gx + gw, y);
      ctx.lineTo(gx + gw, y + GRP_H);
      ctx.stroke();
      gx += gw;
    });

    // Header từng cột ngành hàng (màu nền & chữ đồng bộ tương đồng theo màu nhóm cha ICT / DỊCH VỤ / CE & GD / KHÁC)
    const progSubColors = {
      ict: { bg: '#fde68a', fg: '#78350f', border: '#f59e0b', tag: '#92400e', star: '#b45309' },
      service: { bg: '#a7f3d0', fg: '#064e3b', border: '#34d399', tag: '#065f46', star: '#b45309' },
      cegd: { bg: '#bfdbfe', fg: '#1e3a8a', border: '#60a5fa', tag: '#1d4ed8', star: '#b45309' },
      other: { bg: '#cbd5e1', fg: '#0f172a', border: '#94a3b8', tag: '#334155', star: '#b45309' }
    };
    let px = PAD + leftW;
    model.columns.forEach((col, colIdx) => {
      const subPal = progSubColors[col.groupId] || progSubColors.other;
      ctx.fillStyle = subPal.bg;
      ctx.fillRect(px, y + GRP_H, effProgColW, SUB_H);
      ctx.strokeStyle = subPal.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(px, y + GRP_H, effProgColW, SUB_H);

      ctx.font = `700 ${progFontSize}px ${fontStack}`;
      ctx.fillStyle = subPal.fg;
      ctx.textAlign = 'center';
      const lines = colWrappedLines[colIdx];
      const textAreaH = SUB_H - 24;
      const startTextY = y + GRP_H + Math.max(16, (textAreaH - lines.length * progLineH) / 2 + progLineH - 2);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, px + effProgColW / 2, startTextY + li * progLineH);
      });
      // Nhãn ★ DT / SL nhỏ dưới tên ngành
      const unitTag = col.unit === 'SL' ? 'SL' : 'DT';
      const badgeText = col.star ? `★ ${unitTag}` : unitTag;
      ctx.font = `700 10px ${fontStack}`;
      ctx.fillStyle = col.unit === 'SL' ? '#6d28d9' : (col.star ? subPal.star : subPal.tag);
      ctx.fillText(badgeText, px + effProgColW / 2, y + GRP_H + SUB_H - 9);
      px += effProgColW;
    });

    // Các dòng nhân viên
    const cellColors = {
      pass: { bg: '#dcfce7', fg: '#15803d' },
      near: { bg: '#fef9c3', fg: '#a16207' },
      miss: { bg: '#fee2e2', fg: '#dc2626' },
      zero: { bg: '#fff1f2', fg: '#e11d48' },
      empty: { bg: '#f8fafc', fg: '#94a3b8' }
    };

    let ry = y + headH;
    model.rows.forEach((row, rIdx) => {
      ctx.fillStyle = rIdx % 2 === 0 ? '#ffffff' : '#fafcff';
      ctx.fillRect(PAD, ry, leftW, ROW_H);

      // STT
      let rx = PAD;
      const rankBg = rIdx === 0 ? '#f59e0b' : (rIdx === 1 ? '#94a3b8' : (rIdx === 2 ? '#d97706' : '#f1f5f9'));
      const rankFg = rIdx < 3 ? '#ffffff' : '#334155';
      rRect(rx + (wStt - 26) / 2, ry + (ROW_H - 26) / 2, 26, 26, 7);
      ctx.fillStyle = rankBg;
      ctx.fill();
      ctx.fillStyle = rankFg;
      ctx.font = `700 13px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(rIdx + 1), rx + wStt / 2, ry + ROW_H / 2 + 5);
      rx += wStt;

      // MÃ NV
      ctx.fillStyle = '#1d4ed8';
      ctx.font = `700 12.5px ${fontStack}`;
      ctx.fillText(row.code || '—', rx + wCode / 2, ry + ROW_H / 2 + 5);
      rx += wCode;

      // NHÂN VIÊN
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 13.5px ${fontStack}`;
      ctx.textAlign = 'left';
      ctx.fillText(row.name, rx + 12, ry + ROW_H / 2 + 5);
      rx += wName;

      // ĐẠT
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 13.5px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${row.passCount}/${row.totalCols}`, rx + wDat / 2, ry + ROW_H / 2 + 5);
      rx += wDat;

      // TỶ LỆ pill
      const rTone = row.rate >= 80 ? cellColors.pass : (row.rate >= 40 ? cellColors.near : cellColors.miss);
      rRect(rx + 12, ry + 9, wRate - 24, ROW_H - 18, 12);
      ctx.fillStyle = rTone.bg;
      ctx.fill();
      ctx.fillStyle = rTone.fg;
      ctx.font = `700 12.5px ${fontStack}`;
      ctx.fillText(`${row.rate.toFixed(1)}%`, rx + wRate / 2, ry + ROW_H / 2 + 4);
      rx += wRate;

      // Các ô % HT dự kiến theo ngành hàng (tự co chữ nhẹ nếu số quá dài vượt cột 84px)
      row.cells.forEach((cell) => {
        const pal = cellColors[cell.tone] || cellColors.empty;
        ctx.fillStyle = pal.bg;
        ctx.fillRect(rx, ry, effProgColW, ROW_H);
        ctx.fillStyle = pal.fg;
        let cellFs = 12.5;
        ctx.font = `700 ${cellFs}px ${fontStack}`;
        while (cellFs > 10 && ctx.measureText(cell.text).width > effProgColW - 8) {
          cellFs -= 0.5;
          ctx.font = `700 ${cellFs}px ${fontStack}`;
        }
        ctx.textAlign = 'center';
        ctx.fillText(cell.text, rx + effProgColW / 2, ry + ROW_H / 2 + 5);
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry, effProgColW, ROW_H);
        rx += effProgColW;
      });

      // Đường kẻ ngang phần cột cố định
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(PAD, ry + ROW_H);
      ctx.lineTo(PAD + leftW, ry + ROW_H);
      ctx.stroke();

      ry += ROW_H;
    });

    // Thanh chú thích cuối bảng (tự xuống dòng khi bảng gọn ít cột)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(PAD, ry, tableW, LEGEND_H);
    ctx.font = `700 12px ${fontStack}`;
    ctx.textAlign = 'left';
    legRows.forEach((rowItems, lrIdx) => {
      const baseY = ry + 26 + lrIdx * LEGEND_ROW_H;
      if (lrIdx === 0) {
        ctx.fillStyle = '#334155';
        ctx.fillText(legPrefix, PAD + 16, baseY);
      }
      rowItems.forEach((li) => {
        const ix = PAD + li.x;
        rRect(ix, baseY - 12, 15, 15, 4);
        ctx.fillStyle = li.bg;
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.fillText(li.label, ix + 20, baseY);
      });
    });

    ctx.restore();
    // Viền ngoài bảng
    ctx.save();
    rRect(PAD, y, tableW, tableH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const fileName = `tong-hop-thi-dua-nv${storeCode ? `-ST${storeCode}` : ''}.png`;
    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Tổng Hợp Thi Đua Nhân Viên (${model.rows.length} NV × ${model.totalCols} ngành)`,
        fileName,
        dataUrl
      });
    } else if (typeof triggerBlobDownload === 'function' && typeof dataUrlToUint8Array === 'function') {
      const bytes = dataUrlToUint8Array(dataUrl);
      triggerBlobDownload(new Blob([bytes], { type: 'image/png' }), fileName);
      showToastMsg(`Đã tải ảnh tổng hợp (${fileName})!`, 'success');
    }
    return { dataUrl, width: W, height: H, model };
  }

  function render() {
    const uploadCard = document.getElementById('skTdNvUploadCard') || document.getElementById('skNvUploadCard');
    const host = document.getElementById('skTdNvDashboardHost');
    renderQueueUi();
    if (!host) return;

    if (!tdnvState.data || !tdnvState.data.programs.length) {
      const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
      const hasRevData = Boolean(nvMod && typeof nvMod.getData === 'function' && nvMod.getData() && nvMod.getData().items && nvMod.getData().items.length);
      const tgMod = typeof window !== 'undefined' ? window.SucKhoeTraGopModule : null;
      const hasTgData = Boolean(tgMod && typeof tgMod.getData === 'function' && tgMod.getData() && tgMod.getData().items && tgMod.getData().items.length);
      if (uploadCard) uploadCard.classList.toggle('is-compact', hasRevData || hasTgData);
      host.classList.remove('is-visible');
      host.innerHTML = '';
      if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
        window.SucKhoeTongHopNhanVienModule.render();
      }
      if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.renderStaff === 'function') {
        window.SucKhoeThuongModule.renderStaff();
      }
      return;
    }

    if (uploadCard) uploadCard.classList.add('is-compact');
    host.classList.add('is-visible');

    // Tự đồng bộ lại hệ số dự kiến BI nếu Tab 1 (Sức Khoẻ Siêu Thị / BC Thi đua) vừa tải hoặc cập nhật sau
    // (Không tính lại với ma trận % trực tiếp `matrix_pct` vì %HT dự kiến đã đọc thẳng từ BI)
    if (tdnvState.data && tdnvState.data.sourceMode !== 'matrix_pct' && (tdnvState.data.sourceMode === 'matrix' || tdnvState.data.projCalculated)) {
      const curProj = tdnvState.data.projInfo;
      const freshProj = resolveContestProjectionInfo(tdnvState.data, tdnvState.data.programs);
      const projChanged = !curProj ||
        curProj.elapsedDays !== freshProj.elapsedDays ||
        curProj.source !== freshProj.source ||
        Math.abs((curProj.dtFactor || 0) - (freshProj.dtFactor || 0)) > 0.005 ||
        Math.abs((curProj.slFactor || 0) - (freshProj.slFactor || 0)) > 0.005;
      if (projChanged) {
        tdnvState.data = {
          ...tdnvState.data,
          projInfo: freshProj,
          programs: applyMatrixProjections(tdnvState.data.programs, freshProj)
        };
      }
    }

    const d = tdnvState.data;
    const stats = computeStats(d);
    const storeCode = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? ((window.SucKhoeModule.getState() || {}).storeCode || '')
      : '';

    const visibleProgs = getFilteredPrograms(stats);
    const q = stripVn(tdnvState.search || '').trim();
    const filteredStaff = stats.staffMatrix.filter((rec) => {
      if (!q) return true;
      return stripVn(`${rec.code} ${rec.name} ${rec.role}`).includes(q)
        || rec.entries.some((e) => stripVn(e.progName).includes(q));
    });
    const anyExpanded = tdnvState.viewMode === 'staff'
      ? filteredStaff.some((rec) => rec.entries && rec.entries.length && tdnvState.expandedStaffKeys[rec.key])
      : visibleProgs.some((p) => (p.isExpanded || (p.staff && p.staff.length)) && tdnvState.expandedKeys[p.key]);
    const exportTargetStaff = (tdnvState.viewMode === 'staff' && q) ? filteredStaff : stats.staffMatrix;

    let bodyHtml = '';

    if (tdnvState.viewMode === 'staff') {
      bodyHtml = filteredStaff.length
        ? `<div class="sk-tdnv-staff-grid">
            ${filteredStaff.map((rec) => {
              const cardTone = rec.passCount === rec.entries.length
                ? 'is-pass'
                : (rec.passCount > 0 || rec.nearCount > 0 ? 'is-near' : 'is-miss');
              const hasEntries = Boolean(rec.entries && rec.entries.length > 0);
              const progSearchMatch = Boolean(q && !stripVn(`${rec.code} ${rec.name} ${rec.role}`).includes(q));
              const isOpen = hasEntries && (Boolean(tdnvState.expandedStaffKeys[rec.key]) || progSearchMatch);
              const entriesHtml = isOpen
                ? `<div class="sk-tdnv-staff-entries">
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
                            ${(e.actual !== null || e.target !== null) ? `<span class="sk-tdnv-entry-val">${fmtVal(e.actual, e.unit)} / ${fmtVal(e.target, e.unit)}</span>` : ''}
                            <span class="sk-nv-ht-pill ${eTone}">${fmtPct(e.projPct)}</span>
                            <span class="sk-tdnv-rem-chip${remTxt ? ' is-neg' : ''}" title="${remTxt ? `Còn lại: ${remTxt}` : ''}">${esc(remTxt)}</span>
                          </div>
                        </div>`;
                    }).join('')}
                  </div>`
                : '';
              return `
                <article class="sk-tdnv-staff-card ${cardTone}${hasEntries ? ' is-expandable' : ''}${!isOpen ? ' is-collapsed' : ''}" data-tdnv-staff="${esc(rec.key)}">
                  <div class="sk-tdnv-staff-card-head" title="${hasEntries ? (isOpen ? 'Bấm để thu gọn' : 'Bấm để xem chi tiết') : ''}">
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
                      ${hasEntries ? `<button type="button" class="sk-tdnv-card-toggle-btn" data-tdnv-toggle-staff="${esc(rec.key)}" title="${isOpen ? 'Thu gọn' : 'Mở rộng'}" aria-label="${isOpen ? 'Thu gọn' : 'Mở rộng'} ${esc(rec.name)}">${isOpen ? '▴' : '▾'}</button>` : ''}
                    </div>
                  </div>
                  ${entriesHtml}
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
        if (isOpen) {
          if (!visibleStaff.length) {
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
                    ${(st.actual !== null || st.target !== null) ? `<span class="sk-tdnv-entry-val">${fmtVal(st.actual, p.unit)} / ${fmtVal(st.target, p.unit)}</span>` : ''}
                    <span class="sk-nv-ht-pill ${stTone}">${fmtPct(st.projPct)}</span>
                    <span class="sk-tdnv-rem-chip${remTxt ? ' is-neg' : ''}" title="${remTxt ? `Còn lại: ${remTxt}` : ''}">${esc(remTxt)}</span>
                  </div>
                </div>`;
            }).join('')}
          </div>`;
          }
        }

        return `
          <article class="sk-tdnv-staff-card sk-tdnv-prog-card ${tone}${p.star ? ' is-star-card' : ''}${hasStaff ? ' is-expandable' : ''}${!isOpen ? ' is-collapsed' : ''}" data-tdnv-prog="${esc(p.key)}">
            <div class="sk-tdnv-staff-card-head" title="${hasStaff ? (isOpen ? 'Bấm để thu gọn' : `Bấm để xem chi tiết ${allStaffForProg.length} nhân viên`) : ''}">
              <div class="sk-tdnv-staff-ident">
                ${p.star ? '<span class="sk-td-star" title="Trọng điểm">★</span>' : `<span class="sk-td-dot ${tone}"></span>`}
                <strong class="sk-tdnv-staff-name">${esc(p.name)}</strong>
                <span class="sk-td-unit-tag${p.unit === 'SL' ? ' is-sl' : ''}">${esc(p.unit)}</span>
                ${hasStaff ? `<span class="sk-tdnv-nv-cnt">${p.staff.length} NV${zeroList.length ? ` • ${zeroList.length} 0s` : ''}</span>` : ''}
              </div>
              <div class="sk-tdnv-staff-head-right">
                ${(p.actual !== null || p.target !== null) ? `<span class="sk-tdnv-entry-val">${fmtVal(p.actual, p.unit)} / ${fmtVal(p.target, p.unit)}</span>` : ''}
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

    const projInfo = (d.sourceMode === 'matrix_pct') ? null : (d.projInfo || null);
    const projControlHtml = projInfo ? (() => {
      const daysOpts = [`<option value="auto"${!d.projDaysOverride ? ' selected' : ''}>Tự động (${projInfo.elapsedDays}/${projInfo.daysInMonth} ngày)</option>`];
      for (let dayOpt = 1; dayOpt <= projInfo.daysInMonth; dayOpt++) {
        const isSel = Boolean(d.projDaysOverride && Number(d.projDaysOverride) === dayOpt);
        daysOpts.push(`<option value="${dayOpt}"${isSel ? ' selected' : ''}>Chốt ngày ${dayOpt}/${projInfo.daysInMonth}</option>`);
      }
      return `
        <span class="sk-tdnv-proj-pill" title="${esc(projInfo.label)}">
          <span>📈 %HT DK:</span>
          <select id="skTdNvProjDaysSelect" class="sk-tdnv-proj-select" aria-label="Chọn số ngày lũy kế tính %HT dự kiến">
            ${daysOpts.join('')}
          </select>
          <span class="sk-tdnv-proj-factor">${esc(projInfo.factorTxt)}</span>
        </span>`;
    })() : '';

    host.innerHTML = `
      <section class="sk-td-card sk-tdnv-card" id="skTdNvSummaryCard">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">🏆 ${esc(formatContestDisplayTitle(d))}</h4>
            <div class="sk-td-sub" hidden style="display:none;">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              ${d.capturedAt ? `<span>🕒 Chụp lúc ${esc(d.capturedAt)}</span>` : ''}
              ${projControlHtml}
              <span>📊 ${stats.total} CT (${stats.expandedCount} CT có chi tiết NV • ${stats.passCount} đạt, ${stats.nearCount} cận đích, ${stats.missCount} chưa đạt)</span>
              ${stats.hasRoster && stats.expandedCount > 0 ? `<span>📋 Khớp Cấu hình NV (${stats.listedStaffCount}/${stats.rosterCount} NV${stats.hiddenOutsideCount > 0 ? ` • ẩn ${stats.hiddenOutsideCount} ngoài DS` : ''})</span>` : ''}
            </div>
          </div>
          <div class="sk-td-header-actions sk-tdnv-header-actions" hidden style="display:none;">
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnCopyZalo" hidden style="display:none;">📋 Copy Zalo</button>
            ${tdnvState.sourceImageUrl ? `<button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnViewSource" hidden style="display:none;">🖼️ Ảnh gốc</button>` : ''}
            <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" id="skTdNvBtnClear" hidden style="display:none;">🗑️ Xóa bảng</button>
          </div>
        </div>

        ${renderSmartAnalysisPanel(d, stats)}

        ${renderSummaryMatrixSection(d, stats, tdnvState.search)}
      </section>

      <!-- MỤC 3: CHI TIẾT NGÀNH HÀNG (THEO CHƯƠNG TRÌNH / THEO NHÂN VIÊN) -->
      <section class="sk-td-card sk-tdnv-card sk-tdnv-detail-card" id="skTdNvDetailCard">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">📋 3. CHI TIẾT NGÀNH HÀNG</h4>
            <div class="sk-td-sub">
              <span>📊 ${stats.total} ngành hàng (${stats.passCount} đạt, ${stats.nearCount} cận đích, ${stats.missCount} chưa đạt)</span>
              <span>👤 ${stats.staffMatrix.length} nhân viên</span>
            </div>
          </div>
          <div class="sk-td-header-actions sk-tdnv-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTdNvBtnExportPng">📸 Xuất ảnh Chi tiết</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdNvBtnToggleAll">${anyExpanded ? '🔼 Thu gọn hết' : '🔽 Mở rộng hết'}</button>
            ${stats.totalZeroCells > 0 ? `<button type="button" class="sk-btn sk-btn-sm${tdnvState.showZeroStaff ? ' sk-btn-paste is-active' : ''}" id="skTdNvBtnToggleZero">${tdnvState.showZeroStaff ? '🙈 Ẩn NV 0 số' : `👁️ Hiện NV 0 số (${stats.totalZeroCells})`}</button>` : ''}
          </div>
        </div>

        <!-- Chuyển chế độ xem: Theo chương trình / Theo nhân viên -->
        <div class="sk-tdnv-view-row">
          <div class="sk-tdnv-mode-tabs" role="tablist">
            <button type="button" class="sk-tdnv-mode-btn${tdnvState.viewMode === 'program' ? ' is-active' : ''}" data-tdnv-view="program">📋 Theo chương trình <span class="sk-tdnv-mode-cnt">${stats.total}</span></button>
            <button type="button" class="sk-tdnv-mode-btn${tdnvState.viewMode === 'staff' ? ' is-active' : ''}" data-tdnv-view="staff">👤 Theo nhân viên <span class="sk-tdnv-mode-cnt">${stats.staffMatrix.length}</span></button>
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

    host.querySelectorAll('[data-tdnv-mx-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const nextKey = th.getAttribute('data-tdnv-mx-sort') || 'dat';
        if (tdnvState.matrixSortKey === nextKey) {
          tdnvState.matrixSortDir = tdnvState.matrixSortDir === 'desc' ? 'asc' : 'desc';
        } else {
          tdnvState.matrixSortKey = nextKey;
          tdnvState.matrixSortDir = (nextKey === 'name' || nextKey === 'code') ? 'asc' : 'desc';
        }
        render();
      });
    });

    const btnToggleMatrix = document.getElementById('skTdNvBtnToggleMatrix');
    if (btnToggleMatrix) {
      btnToggleMatrix.addEventListener('click', () => {
        tdnvState.matrixCollapsed = !tdnvState.matrixCollapsed;
        render();
      });
    }

    const btnExportMatrixPng = document.getElementById('skTdNvBtnExportMatrixPng');
    if (btnExportMatrixPng) {
      btnExportMatrixPng.addEventListener('click', async () => {
        const origText = btnExportMatrixPng.textContent;
        btnExportMatrixPng.disabled = true;
        btnExportMatrixPng.textContent = '⏳ Đang xuất...';
        try {
          await exportSummaryMatrixPng();
        } catch (err) {
          showToastMsg('Không thể xuất ảnh tổng hợp: ' + (err && err.message ? err.message : err), 'error');
        } finally {
          btnExportMatrixPng.disabled = false;
          btnExportMatrixPng.textContent = origText;
        }
      });
    }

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
    host.querySelectorAll('[data-tdnv-toggle-staff]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const k = btn.getAttribute('data-tdnv-toggle-staff');
        if (!k) return;
        tdnvState.expandedStaffKeys[k] = !tdnvState.expandedStaffKeys[k];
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
    host.querySelectorAll('.sk-tdnv-staff-card[data-tdnv-staff].is-expandable .sk-tdnv-staff-card-head').forEach((head) => {
      head.addEventListener('click', (e) => {
        if (e.target && e.target.closest('button')) return;
        const card = head.closest('[data-tdnv-staff]');
        const k = card ? card.getAttribute('data-tdnv-staff') : '';
        if (!k) return;
        tdnvState.expandedStaffKeys[k] = !tdnvState.expandedStaffKeys[k];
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

    const projSel = document.getElementById('skTdNvProjDaysSelect');
    if (projSel) {
      projSel.addEventListener('change', async () => {
        if (!tdnvState.data) return;
        const val = projSel.value;
        const nextOverride = (val === 'auto' || !val) ? null : Number(val);
        tdnvState.data = normalizeData({
          ...tdnvState.data,
          sourceMode: 'matrix',
          projCalculated: true,
          projDaysOverride: Number.isFinite(nextOverride) ? nextOverride : null,
          updatedAt: Date.now()
        });
        render();
        if (tdnvState.data && tdnvState.data.projInfo) {
          showToastMsg(`📈 Đã tính lại %HT dự kiến theo ${tdnvState.data.projInfo.shortLabel} (${tdnvState.data.projInfo.factorTxt})!`, 'success');
        }
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow(['staffContest']);
        }
      });
    }

    const btnToggleAll = document.getElementById('skTdNvBtnToggleAll');
    if (btnToggleAll) {
      btnToggleAll.addEventListener('click', () => {
        const nextOpen = !anyExpanded;
        if (tdnvState.viewMode === 'staff') {
          stats.staffMatrix.forEach((rec) => {
            if (rec && rec.entries && rec.entries.length) tdnvState.expandedStaffKeys[rec.key] = nextOpen;
          });
        } else {
          stats.programs.forEach((p) => {
            if (p.isExpanded || (p.staff && p.staff.length)) tdnvState.expandedKeys[p.key] = nextOpen;
          });
        }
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
        tdnvState.expandedStaffKeys = {};
        tdnvState.lastExpandedKey = '';
        tdnvState.pendingOrphans = [];
        tdnvState.sourceImageUrl = '';
        render();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow(['staffContest']);
        }
        showToastMsg('Đã xóa Bảng Thi Đua Nhân Viên.', 'info');
      });
    }
    if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
      window.SucKhoeTongHopNhanVienModule.render();
    }
    if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.renderStaff === 'function') {
      window.SucKhoeThuongModule.renderStaff();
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
    const numberedTitle = formatContestDisplayTitle(d);
    const lines = [
      `🏆 ${numberedTitle}`,
      d.capturedAt ? `🕒 Chụp lúc ${d.capturedAt}${d.projInfo ? ` • ${d.projInfo.shortLabel} (${d.projInfo.factorTxt})` : ''} • ${stats.expandedCount}/${stats.total} CT có chi tiết NV` : '',
      stats.topStars.length ? `⭐ Top dẫn đầu: ${stats.topStars.map((r) => `${r.name} (${r.passCount}/${r.entries.length} CT)`).join(' • ')}` : '',
      stats.nearQuickWins.length ? `⚡ Cận đích 80–99%: ${stats.nearQuickWins.slice(0, 3).map((q) => `${q.staffName} - ${q.progName} (${fmtPct(q.projPct)})`).join(' • ')}` : '',
      ``
    ].filter((x, idx) => idx === 4 || x);

    targets.forEach((p) => {
      const ico = p.status === 'pass' ? '✅' : (p.status === 'near' ? '🟡' : '🔴');
      const zeros = stats.zeroByProgKey.get(p.key) || [];
      const pMetric = (p.actual !== null || p.target !== null) ? `${fmtVal(p.actual, p.unit)}/${fmtVal(p.target, p.unit)} → ${fmtPct(p.projPct)} DK` : `${fmtPct(p.projPct)} DK`;
      lines.push(`${ico} ${p.star ? '★ ' : ''}${p.name} [${p.unit}]: ${pMetric}`);
      (p.staff || []).forEach((st) => {
        const sIco = st.status === 'pass' ? '✓' : (st.status === 'near' ? '•' : '✕');
        const sMetric = (st.actual !== null || st.target !== null) ? `${fmtVal(st.actual, p.unit)}/${fmtVal(st.target, p.unit)} (${fmtPct(st.projPct)})` : `${fmtPct(st.projPct)}`;
        lines.push(`   ${sIco} ${st.code ? `${st.code} - ` : ''}${st.name}: ${sMetric} — ${st.rank}`);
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

    const numberedTitle = formatContestDisplayTitle(d);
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
      d.projInfo ? `${d.projInfo.shortLabel} (${d.projInfo.factorTxt})` : '',
      singleProg
        ? `${(singleProg.actual !== null || singleProg.target !== null) ? `TH: ${fmtVal(singleProg.actual, singleProg.unit)} / Target: ${fmtVal(singleProg.target, singleProg.unit)} • ` : ''}DK ${fmtPct(singleProg.projPct)} • ${singleProgShownCount} NV${(tdnvState.showZeroStaff && singleProgZeros.length) ? ` (${singleProgZeros.length} 0s)` : ''}`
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
      const barPctVal = Number.isFinite(item.cumPct) ? item.cumPct : (Number.isFinite(item.projPct) ? item.projPct : 0);
      const fillRatio = Math.min(1, Math.max(item.isZeroMissing || barPctVal <= 0 ? 0 : 0.03, barPctVal / 100));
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
    const zeroList = entries.filter((e) => e.isZeroMissing || (Number.isFinite(e.actual) ? e.actual <= 0 : (!Number.isFinite(e.projPct) || e.projPct <= 0)));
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
      d.projInfo ? `${d.projInfo.shortLabel} (${d.projInfo.factorTxt})` : '',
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
      const barPctVal = Number.isFinite(e.cumPct) ? e.cumPct : (Number.isFinite(e.projPct) ? e.projPct : 0);
      const fillRatio = Math.min(1, Math.max(e.isZeroMissing || barPctVal <= 0 ? 0 : 0.03, barPctVal / 100));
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
    const unifiedFileInp = fileInp || document.getElementById('skNvInputFile');
    const btnPick = document.getElementById('skTdNvBtnPickImg');
    const btnPaste = document.getElementById('skTdNvBtnPasteImg');
    const btnAddMore = document.getElementById('skTdNvQueueAddMore');
    const btnPasteMore = document.getElementById('skTdNvQueuePasteMore');
    const btnClearQueue = document.getElementById('skTdNvQueueClear');
    const btnQueueToggle = document.getElementById('skTdNvQueueToggle');
    const btnAnalyzeBatch = document.getElementById('skTdNvBtnAnalyzeBatch');
    const catcher = document.getElementById('skTdNvPasteCatcher');
    const closeBtn = document.getElementById('skTdNvPasteCatcherClose');
    const editable = document.getElementById('skTdNvPasteEditable');
    const uploadCard = document.getElementById('skTdNvUploadCard');

    if (btnPick && unifiedFileInp && String(btnPick.tagName || '').toUpperCase() !== 'LABEL') {
      btnPick.addEventListener('click', () => unifiedFileInp.click());
    }
    if (btnAddMore && unifiedFileInp) {
      if (String(btnAddMore.tagName || '').toUpperCase() !== 'LABEL') {
        btnAddMore.addEventListener('click', () => unifiedFileInp.click());
      } else {
        btnAddMore.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            unifiedFileInp.click();
          }
        });
      }
    }
    if (fileInp) {
      fileInp.addEventListener('change', async (e) => {
        const files = Array.from((e.target && e.target.files) || []);
        try { fileInp.value = ''; } catch (err) { }
        if (files.length) await enqueueImageFiles(files, 'Tệp ảnh');
      });
    }

    if (btnQueueToggle) {
      btnQueueToggle.addEventListener('click', () => {
        tdnvState.queueCollapsed = !tdnvState.queueCollapsed;
        renderQueueUi();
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
    if (catcher && clipUtils && typeof clipUtils.bindPasteImageControl === 'function') {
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
    detectStaffMatrixGeometry,
    isStaffContestImage,
    resolveContestProjectionInfo,
    applyMatrixProjections,
    buildTreeFromOcrRows,
    mergeContestDataSmart,
    enqueueImageFiles,
    analyzeQueuedImages,
    analyzeStaffContestCanvas,
    analyzeStaffContestFile,
    exportStaffContestPng,
    exportSummaryMatrixPng,
    buildSummaryMatrixModel,
    classifyContestGroup,
    exportSingleStaffContestPng,
    exportAllStaffContestPngs,
    copyZalo,
    computeStats,
    buildSummaryMatrixModel,
    getQueueCount: () => tdnvState.queue.length,
    isScanning: () => Boolean(tdnvState.scanning),
    closePasteCatcher: () => {
      if (tdnvPasteCtrl) tdnvPasteCtrl.closeCatcher();
      else if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.closePasteCatcher === 'function') {
        window.SucKhoeNhanVienModule.closePasteCatcher();
      }
    },
    flashUploadCard: () => {
      if (tdnvPasteCtrl) tdnvPasteCtrl.flashCard();
      else if (window.SucKhoeNhanVienModule && typeof window.SucKhoeNhanVienModule.flashUploadCard === 'function') {
        window.SucKhoeNhanVienModule.flashUploadCard();
      }
    },
    render,
    setData: (raw) => {
      const prevData = tdnvState.data;
      const next = normalizeData(raw);
      tdnvState.data = next;
      if (next) {
        // Mặc định thu gọn toàn bộ thẻ ngành hàng trong mục 3; chỉ giữ trạng thái đang mở
        // nếu người dùng đã chủ động bấm mở rộng trên cùng bộ dữ liệu trước đó.
        if (!prevData) {
          tdnvState.expandedKeys = {};
          tdnvState.expandedStaffKeys = {};
        } else {
          const validKeys = new Set(next.programs.map((p) => p.key));
          Object.keys(tdnvState.expandedKeys).forEach((k) => {
            if (!validKeys.has(k)) delete tdnvState.expandedKeys[k];
          });
        }
        tdnvState.filter = next.programs.some((p) => p.staff && p.staff.length) ? 'expanded' : 'all';
      } else {
        tdnvState.expandedKeys = {};
        tdnvState.expandedStaffKeys = {};
      }
      render();
      return tdnvState.data;
    },
    clearData: () => {
      tdnvState.data = null;
      tdnvState.queue = [];
      tdnvState.expandedKeys = {};
      tdnvState.expandedStaffKeys = {};
      tdnvState.lastExpandedKey = '';
      tdnvState.pendingOrphans = [];
      tdnvState.sourceImageUrl = '';
      render();
    },
    loadSample: () => {
      const next = normalizeData({ ...SK_SAMPLE_STAFF_CONTEST, updatedAt: Date.now() });
      tdnvState.data = next;
      tdnvState.expandedKeys = {};
      tdnvState.expandedStaffKeys = {};
      tdnvState.filter = 'expanded';
      tdnvState.viewMode = 'program';
      tdnvState.search = '';
      render();
      return tdnvState.data;
    },
    getData: () => tdnvState.data
  };
})();
