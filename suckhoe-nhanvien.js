/* ==========================================================================
   MODULE PHỤ TRỢ: DOANH THU QUY ĐỔI NHÂN VIÊN — TAB SỨC KHOẺ NHÂN VIÊN
   (suckhoe-nhanvien.js)
   - Tự phát hiện ảnh báo cáo "Doanh thu hợp nhất · Nhân viên · DT quy đổi"
     (phân biệt chuẩn xác với ảnh 11 ô KPI và ảnh bảng BC Thi đua)
   - Lọc sạch watermark chéo (lum >= 195 -> trắng tuyệt đối) và tách chữ xanh
     cột Mã NV - Họ tên (b - r >= 18) -> tách đúng 100% số dòng bảng
   - Dựng dải ảnh chuẩn hóa slot cố định cho 5 cột chính (Tên NV | Số lượng |
     Doanh thu QĐ | DT QĐ Khoản vay | % Tỉ trọng) và ánh xạ tọa độ Y từng dòng
     để không bao giờ bị lệch dòng khi OCR
   - Tự kiểm tra chéo % Tỉ trọng (dtQd / tổng DT QĐ) & tự tính Giá trị TB/SP
   - Áp dụng chuẩn hiển thị doanh thu: < 1000 là tr, >= 1000 là X,XXX tỷ
   - Xuất ảnh PNG 1600px sắc nét (UTM Avo Bold) mở khung xem trước dán Zalo
   ========================================================================== */

(function () {
  'use strict';

  const SK_SAMPLE_STAFF = {
    title: 'DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ (TỚI 26/12) · DT QUY ĐỔI',
    subtitle: 'Toàn công ty · trang 1/1 (20 nhân viên)',
    reportDate: 'Tới 26/12',
    capturedAt: '07:45 27/12/2026',
    updatedAt: Date.now(),
    sourceMode: 'sample',
    items: [
      { code: '266798', name: 'Giang Như Ý', qty: 232, dtQd: 918, loanQd: 0, sharePct: 14.3, effTraCham: '—', effDtQd: '—' },
      { code: '38834', name: 'Ngô Thị Bé Thắm', qty: 198, dtQd: 657, loanQd: 0, sharePct: 10.2, effTraCham: '—', effDtQd: '—' },
      { code: '12803', name: 'Nguyễn Thị Nhạn', qty: 173, dtQd: 627, loanQd: 0, sharePct: 9.8, effTraCham: '—', effDtQd: '—' },
      { code: '38847', name: 'Nguyễn Hùng Mạnh', qty: 166, dtQd: 581, loanQd: 0, sharePct: 9.0, effTraCham: '—', effDtQd: '—' },
      { code: '58638', name: 'Phạm Ngọc Anh', qty: 123, dtQd: 563, loanQd: 0, sharePct: 8.8, effTraCham: '—', effDtQd: '—' },
      { code: '163662', name: 'Lê Thị Minh Thùy', qty: 147, dtQd: 435, loanQd: 0, sharePct: 6.8, effTraCham: '—', effDtQd: '—' },
      { code: '97734', name: 'Huỳnh Hoàng Phúc', qty: 142, dtQd: 401, loanQd: 0, sharePct: 6.2, effTraCham: '—', effDtQd: '—' },
      { code: '191664', name: 'Phạm Văn Đại', qty: 119, dtQd: 369, loanQd: 0, sharePct: 5.8, effTraCham: '—', effDtQd: '—' },
      { code: '157597', name: 'Nguyễn Tuấn Mi', qty: 124, dtQd: 362, loanQd: 0, sharePct: 5.6, effTraCham: '—', effDtQd: '—' },
      { code: '266797', name: 'Trần Huỳnh Đức Tài', qty: 105, dtQd: 343, loanQd: 0, sharePct: 5.3, effTraCham: '—', effDtQd: '—' },
      { code: '46944', name: 'Nguyễn Diễm My', qty: 94, dtQd: 316, loanQd: 2, sharePct: 4.9, effTraCham: '—', effDtQd: '—' },
      { code: '43751', name: 'Võ Vũ Linh', qty: 40, dtQd: 313, loanQd: 0, sharePct: 4.9, effTraCham: '—', effDtQd: '—' },
      { code: '175338', name: 'Dương Thành Được', qty: 99, dtQd: 285, loanQd: 0, sharePct: 4.4, effTraCham: '—', effDtQd: '—' },
      { code: '303350', name: 'Võ Khang Hi', qty: 82, dtQd: 245, loanQd: 0, sharePct: 3.8, effTraCham: '—', effDtQd: '—' },
      { code: '23506', name: 'Tô Diệu Hiền', qty: 1, dtQd: 10, loanQd: 0, sharePct: 0.1, effTraCham: '—', effDtQd: '—' },
      { code: '7721', name: 'Nguyễn Thúy Hoa', qty: 3, dtQd: 2, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '153086', name: 'Hà Thu Trang', qty: 0, dtQd: 0, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '38849', name: 'Lê Văn Kỳ', qty: -1, dtQd: -1, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '71132', name: 'Thạch Vũ', qty: -1, dtQd: -2, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '21964', name: 'Lâm Thị Như Ý', qty: -1, dtQd: -2, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' }
    ]
  };

  const SK_ROSTER_ROLES = ['TVBH', 'Quản lý', 'Thu ngân', 'Kho', 'PG', 'Khác'];

  const nvState = {
    data: null,
    realtimeData: null,
    rtSourceImageUrl: '',
    rtRawOcrDump: '',
    rtFilter: 'all', // 'all' | 'pass' | 'near' | 'miss' | 'zero'
    rtSortBy: 'dt_desc', // 'dt_desc' | 'ht_desc' | 'ht_asc' | 'qty_desc' | 'default'
    rtSearch: '',
    rtShowAllOutside: false,
    roster: {
      onlyListed: true,
      updatedAt: 0,
      members: []
    },
    sourceImageUrl: '',
    rawOcrDump: '',
    filter: 'all', // 'all' | 'pass' | 'near' | 'miss' | 'none'
    sortBy: 'dt_desc', // 'dt_desc' | 'ht_desc' | 'ht_asc' | 'target_desc' | 'default'
    search: '',
    scanning: false,
    editDraftItems: [],
    allocDraftItems: [],
    allocFallbackTarget: null,
    allocSearch: '',
    rosterDraftMembers: [],
    rosterDraftOnlyListed: true,
    rosterSearch: '',
    initialized: false
  };

  function normalizeRoleLabel(raw) {
    const s = stripVn(String(raw || '').trim());
    if (!s) return 'TVBH';
    if (s.includes('quan ly') || s === 'ql' || s.includes('sieu thi truong') || s.includes('stt') || s.includes('pho')) return 'Quản lý';
    if (s.includes('thu ngan') || s === 'tn') return 'Thu ngân';
    if (s.includes('kho') || s.includes('giao nhan') || s.includes('lap dat')) return 'Kho';
    if (s === 'pg' || s.includes('pb') || s.includes('hang')) return 'PG';
    if (s.includes('tvbh') || s.includes('tu van') || s.includes('ban hang')) return 'TVBH';
    const clean = String(raw || '').trim();
    return SK_ROSTER_ROLES.includes(clean) ? clean : 'Khác';
  }

  function getRoleChipClass(role) {
    const r = normalizeRoleLabel(role);
    if (r === 'Quản lý') return 'is-ql';
    if (r === 'TVBH') return 'is-tvbh';
    if (r === 'Thu ngân') return 'is-tn';
    if (r === 'Kho') return 'is-kho';
    if (r === 'PG') return 'is-pg';
    return '';
  }

  function normalizeCodeKey(code) {
    const digits = String(code || '').replace(/\D+/g, '');
    if (!digits) return '';
    return digits.replace(/^0+(?=\d)/, '');
  }

  function normalizeRosterMember(raw) {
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
    const role = normalizeRoleLabel(raw.role);
    const targetEnabled = typeof raw.targetEnabled === 'boolean'
      ? raw.targetEnabled
      : (role !== 'PG');
    return { code, name, role, targetEnabled };
  }

  function normalizeRoster(raw) {
    if (!raw || typeof raw !== 'object') {
      return { onlyListed: true, updatedAt: 0, members: [] };
    }
    const seen = new Set();
    const members = [];
    const list = Array.isArray(raw.members) ? raw.members : [];
    list.forEach((m) => {
      const norm = normalizeRosterMember(m);
      if (!norm) return;
      const key = norm.code ? `c:${normalizeCodeKey(norm.code)}` : `n:${stripVn(norm.name)}`;
      if (seen.has(key)) return;
      seen.add(key);
      members.push(norm);
    });
    return {
      onlyListed: typeof raw.onlyListed === 'boolean' ? raw.onlyListed : true,
      updatedAt: Number(raw.updatedAt) || 0,
      members
    };
  }

  function editDistanceLimited(a, b, maxDist = 2) {
    const s1 = String(a || '');
    const s2 = String(b || '');
    const len1 = s1.length;
    const len2 = s2.length;
    if (Math.abs(len1 - len2) > maxDist) return maxDist + 1;
    let prev = new Array(len2 + 1);
    for (let j = 0; j <= len2; j++) prev[j] = j;
    for (let i = 1; i <= len1; i++) {
      const cur = [i];
      let rowMin = i;
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
        cur[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > maxDist) return maxDist + 1;
      prev = cur;
    }
    return prev[len2];
  }

  function codesConflict(codeA, codeB) {
    const a = normalizeCodeKey(codeA);
    const b = normalizeCodeKey(codeB);
    if (!a || !b || a.length < 4 || b.length < 4) return false;
    if (a === b) return false;
    return editDistanceLimited(a, b, 1) > 1;
  }

  function findRosterMatch(item, roster) {
    const members = (roster && Array.isArray(roster.members)) ? roster.members : [];
    if (!members.length || !item) return null;
    const itemCodeKey = normalizeCodeKey(item.code);
    if (itemCodeKey) {
      const byCode = members.find((m) => normalizeCodeKey(m.code) === itemCodeKey);
      if (byCode) return byCode;
    }
    const itemNameKey = stripVn(item.name || '').replace(/\s+/g, ' ').trim();
    if (itemNameKey) {
      const byName = members.find((m) => stripVn(m.name || '').replace(/\s+/g, ' ').trim() === itemNameKey);
      if (byName) return byName;

      const itemWords = itemNameKey.split(' ').filter((w) => w.length >= 2);
      const itemAllWords = itemNameKey.split(' ').filter(Boolean);
      const itemLastWord = itemAllWords[itemAllWords.length - 1] || '';

      // 1) Khớp mã gần đúng (OCR nhầm đúng 1 chữ số trên mã ≥ 5 chữ số) + trùng ít nhất 1 từ tên
      if (itemCodeKey && itemCodeKey.length >= 5) {
        const byNearCode = members.find((m) => {
          const mCode = normalizeCodeKey(m.code);
          if (!mCode || mCode.length !== itemCodeKey.length) return false;
          if (editDistanceLimited(itemCodeKey, mCode, 1) > 1) return false;
          const mAll = stripVn(m.name || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
          return itemAllWords.some((w) => w.length >= 2 && mAll.includes(w));
        });
        if (byNearCode) return byNearCode;
      }

      // 2) Khớp mềm nếu OCR đọc sai 1-2 ký tự tên (chặn ghép nhầm giữa 2 mã NV khác hẳn nhau)
      if (itemWords.length >= 2) {
        const fuzzy = members.find((m) => {
          if (codesConflict(item.code, m.code)) return false;
          const mNameKey = stripVn(m.name || '').replace(/\s+/g, ' ').trim();
          const mWords = mNameKey.split(' ').filter((w) => w.length >= 2);
          if (mWords.length < 2) return false;
          const common = itemWords.filter((w) => mWords.includes(w)).length;
          if (common >= Math.max(2, Math.ceil(Math.max(itemWords.length, mWords.length) * 0.75))) return true;
          const mAll = mNameKey.split(' ').filter(Boolean);
          const mLastWord = mAll[mAll.length - 1] || '';
          const lastClose = itemLastWord && mLastWord && itemLastWord[0] === mLastWord[0]
            && editDistanceLimited(itemLastWord, mLastWord, 1) <= 1;
          if (common >= 2 && lastClose) return true;
          if (itemNameKey.length >= 8 && lastClose && editDistanceLimited(itemNameKey, mNameKey, 2) <= 2) return true;
          return false;
        });
        if (fuzzy) return fuzzy;
      }
    }
    return null;
  }

  function enrichItemsWithRoster(items, roster) {
    const list = Array.isArray(items) ? items : [];
    const hasRoster = Boolean(roster && Array.isArray(roster.members) && roster.members.length > 0);
    return list.map((it, origIdx) => {
      const matched = hasRoster ? findRosterMatch(it, roster) : null;
      return {
        ...it,
        origIdx,
        code: (matched && matched.code) ? matched.code : (it.code || ''),
        name: (matched && matched.name) ? matched.name : (it.name || ''),
        role: matched ? matched.role : (it.role || ''),
        inRoster: hasRoster ? Boolean(matched) : true,
        rosterTargetDefault: matched ? matched.targetEnabled : null
      };
    });
  }

  function getStoreTargetInfo() {
    const st = (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? window.SucKhoeModule.getState()
      : null;
    const cur = st && st.current ? st.current : null;
    const rawTarget = (cur && cur.targetDt !== null && cur.targetDt !== undefined && Number.isFinite(Number(cur.targetDt)) && Number(cur.targetDt) > 0)
      ? Math.round(Number(cur.targetDt))
      : null;
    const rawOrig = cur ? (cur.origTargetDt !== undefined ? cur.origTargetDt : cur.originalTargetDt) : null;
    const origTarget = (rawOrig !== null && rawOrig !== undefined && Number.isFinite(Number(rawOrig)) && Number(rawOrig) > 0)
      ? Math.round(Number(rawOrig))
      : null;
    const dtQuyDoi = (cur && cur.dtQuyDoi !== null && cur.dtQuyDoi !== undefined && Number.isFinite(Number(cur.dtQuyDoi)) && Number(cur.dtQuyDoi) > 0)
      ? Number(cur.dtQuyDoi)
      : null;
    const dtDuKien = (cur && cur.dtDuKien !== null && cur.dtDuKien !== undefined && Number.isFinite(Number(cur.dtDuKien)) && Number(cur.dtDuKien) > 0)
      ? Number(cur.dtDuKien)
      : null;
    const reportDate = (cur && cur.reportDate) ? String(cur.reportDate).trim() : '';
    const isAdjusted = Boolean(rawTarget !== null && origTarget !== null && rawTarget !== origTarget);
    return {
      targetDt: rawTarget,
      originalTargetDt: origTarget,
      dtQuyDoi,
      dtDuKien,
      reportDate,
      isAdjusted,
      storeCode: (st && st.storeCode) ? st.storeCode : ''
    };
  }

  function parseDayMonthText(str) {
    const s = String(str || '').trim();
    if (!s) return null;
    const m = s.match(/(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{2,4}))?/);
    if (m) {
      const day = parseInt(m[1], 10);
      const month = parseInt(m[2], 10);
      let year = m[3] ? parseInt(m[3], 10) : null;
      if (year !== null && year < 100) year += 2000;
      if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
        return { day, month, year };
      }
    }
    const dayOnly = stripVn(s).match(/(?:ngay|toi|den)\s+(\d{1,2})\b/);
    if (dayOnly) {
      const day = parseInt(dayOnly[1], 10);
      if (day >= 1 && day <= 31) return { day, month: null, year: null };
    }
    return null;
  }

  function resolveProjectionInfo(data, storeInfo) {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth() + 1;

    const fromReport = parseDayMonthText(data && data.reportDate) || parseDayMonthText(data && data.title);
    const fromCapture = parseDayMonthText(data && data.capturedAt);
    const fromStore = parseDayMonthText(storeInfo && storeInfo.reportDate);

    let day = null;
    let month = null;
    let year = null;
    let hasExplicitStaffDate = false;

    if (fromReport) {
      day = fromReport.day;
      month = fromReport.month || (fromCapture && fromCapture.month) || (fromStore && fromStore.month) || curMonth;
      year = fromReport.year || (fromCapture && fromCapture.year) || curYear;
      hasExplicitStaffDate = true;
    } else if (fromCapture && fromCapture.month) {
      // Báo cáo lũy kế thường chốt tới hết ngày hôm trước ngày chụp
      day = fromCapture.day > 1 ? (fromCapture.day - 1) : 1;
      month = fromCapture.month;
      year = fromCapture.year || curYear;
    } else if (fromStore) {
      day = fromStore.day;
      month = fromStore.month || curMonth;
      year = fromStore.year || curYear;
    } else {
      day = Math.max(1, now.getDate() - 1);
      month = curMonth;
      year = curYear;
    }

    // Tránh lỗi OCR đọc lệch năm (VD 2026 -> 2021) ảnh hưởng tháng 2 năm nhuận
    if (!year || Math.abs(year - curYear) > 1) year = curYear;
    const daysInMonth = new Date(year, month, 0).getDate();
    const elapsedDays = Math.max(1, Math.min(daysInMonth, day));
    const calendarFactor = daysInMonth / elapsedDays;

    let factor = calendarFactor;
    let source = 'calendar';

    // Nếu Tab 1 Sức Khoẻ Siêu Thị cùng mốc ngày và có DT dự kiến / DT quy đổi hợp lệ, dùng đúng hệ số BI của siêu thị
    if (storeInfo && storeInfo.dtQuyDoi > 0 && storeInfo.dtDuKien > 0) {
      const biFactor = storeInfo.dtDuKien / storeInfo.dtQuyDoi;
      const storeDateMatch = !hasExplicitStaffDate
        || !fromStore
        || (fromStore.day === elapsedDays && (!fromStore.month || fromStore.month === month));
      // Đầu tháng (ngày 1-7, đặc biệt ngày lễ/cuối tuần như 01/01) hệ số trọng số ngày của BI
      // có thể chênh 35%-55% so với tỉ lệ lịch thuần (VD: 20.27 so với 31.0)
      const minBi = elapsedDays <= 7
        ? Math.max(1.0, calendarFactor * 0.40)
        : Math.max(1.0, calendarFactor * 0.65);
      const maxBi = elapsedDays <= 7
        ? Math.min(daysInMonth * 1.65, calendarFactor * 1.65)
        : Math.min(daysInMonth * 1.45, calendarFactor * 1.40);
      const withinSanity = biFactor >= minBi && biFactor <= maxBi;
      if (storeDateMatch && withinSanity) {
        factor = biFactor;
        source = 'store_bi';
      }
    }

    const shortLabel = `DK ${elapsedDays}/${daysInMonth} ngày`;
    const label = source === 'store_bi'
      ? `Dự kiến tháng (${elapsedDays}/${daysInMonth} ngày • hệ số ST ×${factor.toFixed(2)})`
      : `Dự kiến tháng (${elapsedDays}/${daysInMonth} ngày • ×${factor.toFixed(2)})`;

    return {
      factor,
      calendarFactor,
      elapsedDays,
      daysInMonth,
      month,
      year,
      source,
      shortLabel,
      label
    };
  }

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
      .replace(/(tỷ|ty|triệu|trieu|tr|%)/gi, '');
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

  // Quy tắc hiển thị doanh thu nhất quán: |n| < 1000 -> "999 tr", |n| >= 1000 -> "1,000 tỷ"
  function fmtRev(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n));
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs < 1000) return `${sign}${abs} tr`;
    const whole = Math.floor(abs / 1000);
    const frac = String(abs % 1000).padStart(3, '0');
    return `${sign}${whole.toLocaleString('en-US')},${frac} tỷ`;
  }

  function fmtRemainingRev(actual, target) {
    if (actual === null || actual === undefined || target === null || target === undefined) return '';
    const a = Number(actual);
    const t = Number(target);
    if (!Number.isFinite(a) || !Number.isFinite(t) || t <= 0) return '';
    const diff = Math.round(a) - Math.round(t);
    if (diff >= 0) return '';
    return fmtRev(diff);
  }

  // Hiển thị doanh thu/target Realtime: giữ tối đa 2 chữ số thập phân khi nhỏ hơn 1000 (VD: 10.08 tr, 15 tr, -120 tr)
  function fmtRtRev(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    const abs = Math.abs(num);
    if (abs >= 1000) return fmtRev(num);
    const rounded2 = Math.round(num * 100) / 100;
    if (Math.abs(rounded2 - Math.round(rounded2)) < 0.005) {
      return `${Math.round(rounded2)} tr`;
    }
    const fixed = rounded2.toFixed(2).replace(/\.?0+$/, '');
    return `${fixed} tr`;
  }

  function getStoreRealtimeTargetInfo() {
    const st = (typeof window !== 'undefined' && window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
      ? window.SucKhoeModule.getState()
      : null;
    const rt = st && st.realtimeCurrent ? st.realtimeCurrent : null;
    const rawTarget = (rt && rt.targetDt !== null && rt.targetDt !== undefined && Number.isFinite(Number(rt.targetDt)) && Number(rt.targetDt) > 0)
      ? Math.round(Number(rt.targetDt) * 100) / 100
      : null;
    const rawOrig = rt ? (rt.origTargetDt !== undefined ? rt.origTargetDt : rt.originalTargetDt) : null;
    const origTarget = (rawOrig !== null && rawOrig !== undefined && Number.isFinite(Number(rawOrig)) && Number(rawOrig) > 0)
      ? Math.round(Number(rawOrig) * 100) / 100
      : null;
    const dtQuyDoi = (rt && rt.dtQuyDoi !== null && rt.dtQuyDoi !== undefined && Number.isFinite(Number(rt.dtQuyDoi)))
      ? Number(rt.dtQuyDoi)
      : null;
    return {
      targetDt: rawTarget,
      originalTargetDt: origTarget,
      isAdjusted: Boolean(rawTarget !== null && origTarget !== null && Math.abs(rawTarget - origTarget) >= 0.5),
      dtQuyDoi,
      reportDate: (rt && rt.reportDate) ? String(rt.reportDate).trim() : '',
      storeCode: (st && st.storeCode) ? st.storeCode : ''
    };
  }

  function fmtInt(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return Math.round(Number(n)).toLocaleString('en-US');
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n) * 10) / 10;
    if (Math.abs(num) < 0.05) return '0.0%';
    return `${num.toFixed(1)}%`;
  }

  function fmtDec(n, digits = 2) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return Number(n).toFixed(digits);
  }

  function splitCodeAndName(rawStr) {
    const cleaned = String(rawStr || '')
      .replace(/^[+\-•*]+\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const m = cleaned.match(/^(\d{3,8})\s*[-–—:]\s*(.+)$/);
    if (m) return { code: m[1].trim(), name: m[2].trim() };
    const m2 = cleaned.match(/^(\d{3,8})\s+([A-Za-zÀ-ỹĐđ].+)$/);
    if (m2) return { code: m2[1].trim(), name: m2[2].trim() };
    return { code: '', name: cleaned };
  }

  function isStaffFooterOrHeaderNoise(code, name) {
    if (String(code || '').trim()) return false;
    const norm = stripVn(String(name || '')).replace(/[^a-z0-9:/\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return true;
    return /(?:^|\b)(?:don\s*vi|vi\s*:\s*trieu|trieu\s*dong|nhan\s*vien\s*\/|nganh\s*hang\s*bi|nhom\s*hang\s*bi|chup\s*luc|trang\s*\d+\s*\/\s*\d+|so\s*luong\s+doanh\s*thu|doanh\s*thu\s*qd\s+dt\s*qd)/.test(norm);
  }

  function normalizeStaffItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    let code = String(raw.code || '').trim();
    let name = String(raw.name || '').trim();
    if (!code && name) {
      const sp = splitCodeAndName(name);
      code = sp.code;
      name = sp.name;
    }
    if (!name && !code) return null;
    if (isStaffFooterOrHeaderNoise(code, name)) return null;
    if (!name) name = `NV ${code}`;

    // Tương thích ngược nếu cache cũ lưu trường actual
    const rawDt = raw.dtQd !== undefined ? raw.dtQd : raw.actual;
    const qty = (raw.qty === null || raw.qty === undefined || raw.qty === '') ? null : Math.round(Number(raw.qty));
    const dtQd = (rawDt === null || rawDt === undefined || rawDt === '') ? null : Math.round(Number(rawDt) * 100) / 100;
    const loanQd = (raw.loanQd === null || raw.loanQd === undefined || raw.loanQd === '') ? 0 : Math.round(Number(raw.loanQd) * 100) / 100;
    const sharePct = (raw.sharePct === null || raw.sharePct === undefined || raw.sharePct === '') ? null : Math.round(Number(raw.sharePct) * 10) / 10;
    const targetEnabled = typeof raw.targetEnabled === 'boolean' ? raw.targetEnabled : null;
    const rawCustom = (raw.customTarget === null || raw.customTarget === undefined || raw.customTarget === '') ? null : Number(raw.customTarget);
    const customTarget = (rawCustom !== null && Number.isFinite(rawCustom) && rawCustom > 0) ? Math.round(rawCustom) : null;

    return {
      code,
      name,
      qty: Number.isFinite(qty) ? qty : null,
      dtQd: Number.isFinite(dtQd) ? dtQd : 0,
      loanQd: Number.isFinite(loanQd) ? loanQd : 0,
      sharePct: Number.isFinite(sharePct) ? sharePct : null,
      targetEnabled,
      customTarget,
      effTraCham: String(raw.effTraCham || '—').trim() || '—',
      effDtQd: String(raw.effDtQd || '—').trim() || '—'
    };
  }

  function normalizeStaffData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const items = Array.isArray(raw.items) ? raw.items.map(normalizeStaffItem).filter(Boolean) : [];
    if (!items.length) return null;

    // Tự tính tổng DT QĐ và kiểm tra chéo / điền khuyết % Tỉ trọng
    const totalDt = items.reduce((acc, it) => acc + (Number.isFinite(it.dtQd) ? it.dtQd : 0), 0);
    const hasMainSellers = totalDt >= 200 && items.some((it) => (it.dtQd || 0) >= 20);
    const hasPositive = items.some((it) => (it.dtQd || 0) > 0);
    items.forEach((it) => {
      if (totalDt > 0) {
        const calcShare = Math.round(((it.dtQd / totalDt) * 100) * 10) / 10;
        if (it.sharePct === null || Math.abs(it.sharePct - calcShare) > 0.6) {
          it.sharePct = Math.abs(calcShare) < 0.05 ? 0 : calcShare;
        }
      } else if (it.sharePct === null) {
        it.sharePct = 0;
      }
      it.avgPerUnit = (it.qty !== null && it.qty > 0 && it.dtQd > 0)
        ? Math.round((it.dtQd / it.qty) * 100) / 100
        : null;
      if (it.targetEnabled === null) {
        if (hasMainSellers) it.targetEnabled = (it.dtQd || 0) >= 20;
        else if (hasPositive) it.targetEnabled = (it.dtQd || 0) > 0;
        else it.targetEnabled = true;
      }
    });

    const rawFb = (raw.fallbackStoreTarget === null || raw.fallbackStoreTarget === undefined || raw.fallbackStoreTarget === '')
      ? null
      : Number(raw.fallbackStoreTarget);
    const fallbackStoreTarget = (rawFb !== null && Number.isFinite(rawFb) && rawFb > 0) ? Math.round(rawFb) : null;

    return {
      title: String(raw.title || 'DOANH THU HỢP NHẤT · NHÂN VIÊN · DT QUY ĐỔI').trim().toLocaleUpperCase('vi-VN'),
      subtitle: String(raw.subtitle || `Tổng hợp ${items.length} nhân viên`).trim(),
      reportDate: String(raw.reportDate || '').trim(),
      capturedAt: String(raw.capturedAt || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      fallbackStoreTarget,
      items
    };
  }

  function resolveTargetAllocations(items, effectiveStoreTarget, projInfo = null) {
    const list = Array.isArray(items) ? items : [];
    const projFactor = (projInfo && Number.isFinite(Number(projInfo.factor)) && Number(projInfo.factor) > 0)
      ? Number(projInfo.factor)
      : 1;
    const enabledItems = list.filter((it) => it.targetEnabled !== false);
    const fixedItems = enabledItems.filter((it) => it.customTarget !== null && Number(it.customTarget) > 0);
    const autoItems = enabledItems.filter((it) => !(it.customTarget !== null && Number(it.customTarget) > 0));
    const fixedSum = Math.round(fixedItems.reduce((acc, it) => acc + Number(it.customTarget || 0), 0));
    const autoCount = autoItems.length;
    const storeT = (effectiveStoreTarget !== null && Number(effectiveStoreTarget) > 0) ? Math.round(Number(effectiveStoreTarget)) : null;
    const remaining = storeT !== null ? Math.max(0, storeT - fixedSum) : null;
    const autoTargetPerStaff = (remaining !== null && autoCount > 0) ? Math.round(remaining / autoCount) : null;

    const resolvedItems = list.map((it) => {
      const enabled = it.targetEnabled !== false;
      let targetQd = null;
      let isCustomTarget = false;
      if (enabled) {
        if (it.customTarget !== null && Number(it.customTarget) > 0) {
          targetQd = Math.round(Number(it.customTarget));
          isCustomTarget = true;
        } else if (autoTargetPerStaff !== null && autoTargetPerStaff > 0) {
          targetQd = autoTargetPerStaff;
        }
      }
      const dtVal = it.dtQd || 0;
      const dtQdProjected = Math.round((dtVal * projFactor) * 100) / 100;
      const cumHtPct = (targetQd !== null && targetQd > 0)
        ? Math.round(((dtVal / targetQd) * 100) * 10) / 10
        : null;
      const htTargetPct = (targetQd !== null && targetQd > 0)
        ? Math.round((((dtVal * projFactor) / targetQd) * 100) * 10) / 10
        : null;
      const targetStatus = htTargetPct === null
        ? 'none'
        : (htTargetPct >= 100 ? 'pass' : (htTargetPct >= 80 ? 'near' : 'miss'));
      return {
        ...it,
        targetEnabled: enabled,
        targetQd,
        isCustomTarget,
        dtQdProjected,
        cumHtPct,
        htTargetPct,
        targetStatus
      };
    });

    const totalAllocated = Math.round(resolvedItems.reduce((acc, it) => acc + (it.targetQd || 0), 0));
    const diffVsStore = storeT !== null ? (totalAllocated - storeT) : null;
    const avgEnabledTarget = enabledItems.length > 0 && totalAllocated > 0
      ? Math.round(totalAllocated / enabledItems.length)
      : null;

    return {
      resolvedItems,
      enabledCount: enabledItems.length,
      fixedCount: fixedItems.length,
      autoCount,
      fixedSum,
      remaining,
      autoTargetPerStaff,
      avgEnabledTarget,
      totalAllocated,
      diffVsStore,
      effectiveStoreTarget: storeT,
      projFactor
    };
  }

  function computeStaffAnalytics(data) {
    const rawItems = (data && Array.isArray(data.items)) ? data.items : [];
    const roster = nvState.roster || { onlyListed: true, members: [] };
    const rosterCount = Array.isArray(roster.members) ? roster.members.length : 0;
    const hasRoster = rosterCount > 0;
    const onlyListed = Boolean(hasRoster && roster.onlyListed);

    const enrichedAll = enrichItemsWithRoster(rawItems, roster);
    const listedItems = hasRoster ? enrichedAll.filter((it) => it.inRoster) : enrichedAll;
    const outsideItems = hasRoster ? enrichedAll.filter((it) => !it.inRoster) : [];
    const activeSourceItems = onlyListed ? listedItems : enrichedAll;
    const hiddenOutsideCount = onlyListed ? outsideItems.length : 0;

    const storeInfo = getStoreTargetInfo();
    const projInfo = resolveProjectionInfo(data, storeInfo);
    const effectiveStoreTarget = storeInfo.targetDt !== null
      ? storeInfo.targetDt
      : (data && data.fallbackStoreTarget > 0 ? data.fallbackStoreTarget : null);
    const targetSource = storeInfo.targetDt !== null
      ? 'store'
      : (data && data.fallbackStoreTarget > 0 ? 'fallback' : 'none');

    const alloc = resolveTargetAllocations(activeSourceItems, effectiveStoreTarget, projInfo);
    const items = alloc.resolvedItems;

    const totalReportStaff = enrichedAll.length;
    const totalStaff = items.length;
    const totalDt = Math.round(items.reduce((a, i) => a + (i.dtQd || 0), 0) * 100) / 100;
    const totalDtProjected = Math.round((totalDt * projInfo.factor) * 100) / 100;
    const totalLoan = Math.round(items.reduce((a, i) => a + (i.loanQd || 0), 0) * 100) / 100;
    const totalQty = items.reduce((a, i) => a + (Number.isFinite(i.qty) ? i.qty : 0), 0);

    const activeSelling = items.filter((i) => (i.dtQd || 0) >= 20);
    const positiveStaff = items.filter((i) => (i.dtQd || 0) > 0);
    const zeroOrNegStaff = items.filter((i) => (i.dtQd || 0) <= 0);

    const passList = items.filter((i) => i.targetStatus === 'pass');
    const nearList = items.filter((i) => i.targetStatus === 'near');
    const missList = items.filter((i) => i.targetStatus === 'miss');
    const noneList = items.filter((i) => i.targetStatus === 'none');
    const targetedCount = passList.length + nearList.length + missList.length;
    const passRate = targetedCount > 0 ? Math.round(((passList.length / targetedCount) * 100) * 10) / 10 : null;
    const storeCumPct = effectiveStoreTarget > 0 ? Math.round(((totalDt / effectiveStoreTarget) * 100) * 10) / 10 : null;
    const storeProjPct = effectiveStoreTarget > 0 ? Math.round((((totalDt * projInfo.factor) / effectiveStoreTarget) * 100) * 10) / 10 : null;

    const avgPerActive = activeSelling.length ? Math.round(totalDt / activeSelling.length) : (totalStaff ? Math.round(totalDt / totalStaff) : 0);
    const avgPerAll = totalStaff ? Math.round(totalDt / totalStaff) : 0;

    const ranked = [...items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const top3 = ranked.filter((i) => (i.dtQd || 0) > 0).slice(0, 3);
    const top5 = ranked.filter((i) => (i.dtQd || 0) > 0).slice(0, 5);
    const top5Dt = Math.round(top5.reduce((a, i) => a + (i.dtQd || 0), 0));
    const top5Share = totalDt > 0 ? Math.round(((top5Dt / totalDt) * 100) * 10) / 10 : 0;
    const top3Share = totalDt > 0 ? Math.round(((top3.reduce((a, i) => a + (i.dtQd || 0), 0) / totalDt) * 100) * 10) / 10 : 0;

    const topHt = [...items]
      .filter((i) => i.htTargetPct !== null)
      .sort((a, b) => (b.htTargetPct || 0) - (a.htTargetPct || 0))
      .slice(0, 3);
    const needPush = [...missList].sort((a, b) => (a.htTargetPct || 0) - (b.htTargetPct || 0));
    const nearPush = [...nearList].sort((a, b) => (b.htTargetPct || 0) - (a.htTargetPct || 0));

    const maxDt = Math.max(...items.map((i) => Math.max(0, i.dtQd || 0)), 1);
    const maxShare = Math.max(...items.map((i) => Math.max(0, i.sharePct || 0)), 1);

    return {
      items,
      enrichedAll,
      hasRoster,
      rosterCount,
      onlyListed,
      totalReportStaff,
      listedCount: listedItems.length,
      outsideCount: outsideItems.length,
      hiddenOutsideCount,
      storeInfo,
      projInfo,
      effectiveStoreTarget,
      targetSource,
      enabledCount: alloc.enabledCount,
      fixedCount: alloc.fixedCount,
      autoCount: alloc.autoCount,
      autoTargetPerStaff: alloc.autoTargetPerStaff,
      avgEnabledTarget: alloc.avgEnabledTarget,
      totalAllocated: alloc.totalAllocated,
      diffVsStore: alloc.diffVsStore,
      storeCumPct,
      storeProjPct,
      totalStaff,
      activeCount: activeSelling.length,
      positiveCount: positiveStaff.length,
      totalDt,
      totalDtProjected,
      totalLoan,
      totalQty,
      avgPerActive,
      avgPerAll,
      passCount: passList.length,
      nearCount: nearList.length,
      missCount: missList.length,
      noneCount: noneList.length,
      targetedCount,
      passRate,
      top3,
      top5,
      top5Dt,
      top5Share,
      top3Share,
      topHt,
      needPush,
      nearPush,
      zeroOrNegStaff,
      maxDt,
      maxShare
    };
  }

  // ---------------- NHẬN DIỆN ẢNH BẢNG DT QUY ĐỔI NHÂN VIÊN & TÁCH DÒNG CHỮ XANH ----------------
  function detectStaffTableGeometry(canvas) {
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

    // 1. Tìm dải thanh tiêu đề bảng xám nhạt (hỗ trợ cả siêu thị nhỏ 2–5 NV có ảnh thấp, header nằm ở 22%..48% chiều cao)
    const yScan0 = Math.round(h * 0.03);
    const yScan1 = Math.min(h - 32, Math.round(h * 0.50));
    const grayYs = [];
    for (let y = yScan0; y <= yScan1; y++) {
      let grayCnt = 0;
      let tot = 0;
      for (let x = Math.round(w * 0.03); x < Math.round(w * 0.97); x += 6) {
        tot++;
        const p = pxAt(x, y);
        if (p.lum >= 220 && p.lum <= 249 && p.sat <= 15) grayCnt++;
      }
      if ((grayCnt / Math.max(1, tot)) > 0.52) grayYs.push(y);
    }
    // Gộp các dải xám thuộc cùng 1 thanh tiêu đề (chữ đen đậm giữa thanh tiêu đề có thể làm ngắt tỉ lệ xám 6–12px khi thu nhỏ 1600px)
    const grayBands = [];
    grayYs.forEach((y) => {
      if (!grayBands.length || y - grayBands[grayBands.length - 1][1] > 12) {
        grayBands.push([y, y]);
      } else {
        grayBands[grayBands.length - 1][1] = y;
      }
    });
    const headerBand = grayBands.find((b) => (b[1] - b[0] + 1) >= 16) || null;

    const tableStartY = headerBand ? (headerBand[1] + 2) : Math.round(h * 0.11);
    const tableEndY = Math.round(h * 0.965);

    // 2. Quét dòng chữ XANH DƯƠNG đặc trưng của cột "NHÂN VIÊN" (x = 3.5%..27.5%)
    const xL0 = Math.round(w * 0.035);
    const xL1 = Math.round(w * 0.275);
    const blueCounts = new Uint16Array(h);
    const darkCounts = new Uint16Array(h);
    for (let y = tableStartY; y < tableEndY; y++) {
      let bc = 0;
      let dc = 0;
      for (let x = xL0; x < xL1; x += 2) {
        const p = pxAt(x, y);
        if (p.blueExcess >= 22 && p.lum < 215) bc++;
        if (p.lum < 155) dc++;
      }
      blueCounts[y] = bc;
      darkCounts[y] = dc;
    }

    function extractBands(counts, minCnt) {
      const raw = [];
      let inB = false;
      let s = 0;
      for (let y = tableStartY; y < tableEndY; y++) {
        if (counts[y] >= minCnt && !inB) {
          inB = true;
          s = y;
        } else if (counts[y] < minCnt && inB) {
          raw.push([s, y]);
          inB = false;
        }
      }
      if (inB) raw.push([s, tableEndY]);
      const merged = [];
      raw.forEach((b) => {
        if (merged.length && b[0] - merged[merged.length - 1][1] <= 12) {
          merged[merged.length - 1][1] = b[1];
        } else {
          merged.push([b[0], b[1]]);
        }
      });
      return merged.filter((b) => (b[1] - b[0]) >= 7);
    }

    const blueBands = extractBands(blueCounts, 4);
    const chosenBands = blueBands.length >= 2 ? blueBands : extractBands(darkCounts, 4);

    // 3. Kiểm tra xem có thanh tiến độ màu (xanh/cam/đỏ) của bảng BC Thi đua ở x = 58%..80% không
    let barColorPx = 0;
    let barSampleTot = 0;
    for (let y = tableStartY; y < tableEndY; y += 6) {
      for (let x = Math.round(w * 0.58); x < Math.round(w * 0.80); x += 6) {
        barSampleTot++;
        const p = pxAt(x, y);
        if (p.sat >= 75 && p.lum < 220) barColorPx++;
      }
    }
    const barColorRatio = barColorPx / Math.max(1, barSampleTot);

    const rowCenters = chosenBands.map((b) => Math.round((b[0] + b[1]) / 2));
    let avgPitch = 48;
    if (rowCenters.length >= 2) {
      const diffs = [];
      for (let i = 1; i < rowCenters.length; i++) diffs.push(rowCenters[i] - rowCenters[i - 1]);
      diffs.sort((a, b) => a - b);
      avgPitch = diffs[Math.floor(diffs.length / 2)];
    }

    return {
      w,
      h,
      headerBand,
      tableStartY,
      blueRowCount: blueBands.length,
      barColorRatio,
      rowBands: chosenBands,
      rowCenters,
      avgPitch
    };
  }

  function isStaffRevenueTableImage(canvas) {
    if (!canvas || canvas.width < 400 || canvas.height < 220) return false;
    const aspect = canvas.width / canvas.height;
    if (aspect < 0.8) return false;
    const geo = detectStaffTableGeometry(canvas);
    if (!geo.headerBand || geo.blueRowCount < 2 || geo.barColorRatio >= 0.008) return false;
    // Loại trừ ảnh lưới thẻ KPI: dải header bảng thật luôn mảnh gọn theo bề rộng (<= 9% width, <= 30% height cho ảnh ngắn 2–5 NV)
    const hdrH = geo.headerBand[1] - geo.headerBand[0] + 1;
    const maxHdrH = Math.min(Math.round(canvas.width * 0.095), Math.max(96, Math.round(canvas.height * 0.30)));
    if (hdrH < 16 || hdrH > maxHdrH) return false;
    const heights = (geo.rowBands || []).map((b) => b[1] - b[0]).sort((a, b) => a - b);
    const medRowH = heights.length ? heights[Math.floor(heights.length / 2)] : 0;
    const maxRowH = Math.min(Math.round(canvas.width * 0.045), Math.max(46, Math.round(canvas.height * 0.12)));
    if (medRowH < 7 || medRowH > maxRowH) return false;
    return true;
  }

  // Tạo dải ảnh cột siêu nét, lọc sạch 100% watermark chéo (lum >= 195 -> trắng tuyệt đối)
  // Mỗi dòng đặt đúng vào khe (slotH px) cố định để ánh xạ ngược 1-1 theo tọa độ Y không bao giờ lệch dòng!
  function buildSlotColumnStripCanvas(srcCanvas, x0Frac, x1Frac, rowCenters, avgPitch, mode = 'dark') {
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const sx = Math.max(0, Math.round(sw * x0Frac));
    const sx2 = Math.min(sw, Math.round(sw * x1Frac));
    const cropW = Math.max(10, sx2 - sx);
    const cropHalfH = Math.max(11, Math.min(20, Math.round(avgPitch * 0.36)));
    const cropH = cropHalfH * 2;
    const scale = mode === 'blue' ? 2.4 : 2.8;
    const slotH = Math.round(cropH * scale) + 28;
    const padX = 24;

    const out = document.createElement('canvas');
    out.width = Math.round(cropW * scale) + padX * 2;
    out.height = Math.max(slotH, rowCenters.length * slotH);
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);

    // Tạm vẽ từng ô gốc ra canvas nhỏ để lọc watermark theo pixel chính xác trước khi phóng nét
    const tmp = document.createElement('canvas');
    tmp.width = cropW;
    tmp.height = cropH;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });

    rowCenters.forEach((cy, idx) => {
      const sy = Math.max(0, Math.min(sh - cropH, cy - cropHalfH));
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, cropW, cropH);
      tctx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

      const imgData = tctx.getImageData(0, 0, cropW, cropH);
      const px = imgData.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const blueEx = b - r;

        let v = 255;
        if (mode === 'blue') {
          // Chữ xanh nhân viên (b - r >= 16) hoặc chữ tối (< 170) -> nét đen sắc nét; watermark xám nhạt -> trắng tinh
          if (blueEx >= 16 && lum < 222) {
            const strength = Math.min(1, (blueEx - 12) / 60 + Math.max(0, (215 - lum) / 150));
            v = Math.max(0, Math.round(255 * (1 - strength * 1.15)));
          } else if (lum < 168 && Math.abs(b - r) < 18) {
            v = Math.max(0, Math.min(255, Math.round((lum - 40) * (255 / 130))));
          } else {
            v = 255;
          }
        } else {
          // Cột số liệu: watermark min lum = 217 -> cắt gắt ở lum >= 192 thành trắng tinh!
          if (lum >= 192) {
            v = 255;
          } else {
            v = Math.max(0, Math.min(255, Math.round((lum - 45) * (255 / 145))));
          }
        }
        px[i] = v;
        px[i + 1] = v;
        px[i + 2] = v;
        px[i + 3] = 255;
      }
      tctx.putImageData(imgData, 0, 0);

      const destY = idx * slotH + 14;
      octx.imageSmoothingEnabled = true;
      octx.drawImage(tmp, 0, 0, cropW, cropH, padX, destY, Math.round(cropW * scale), Math.round(cropH * scale));
    });

    return { canvas: out, slotH };
  }

  function buildHeaderStripCanvas(srcCanvas, headerBottomY) {
    const sw = srcCanvas.width;
    const ch = Math.max(50, Math.min(srcCanvas.height, headerBottomY));
    const scale = 1.6;
    const out = document.createElement('canvas');
    out.width = Math.round(sw * scale);
    out.height = Math.round(ch * scale);
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(srcCanvas, 0, 0, sw, ch, 0, 0, out.width, out.height);
    const imgData = octx.getImageData(0, 0, out.width, out.height);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = lum >= 195 ? 255 : Math.max(0, Math.min(255, Math.round((lum - 40) * (255 / 150))));
      px[i] = v; px[i + 1] = v; px[i + 2] = v; px[i + 3] = 255;
    }
    octx.putImageData(imgData, 0, 0);
    return out;
  }

  // Ánh xạ chính xác từng dòng OCR từ res.data.lines về đúng chỉ số dòng 0..rowCount-1 qua bbox.y!
  function mapOcrResultToSlots(res, rowCount, slotH) {
    const slots = new Array(rowCount).fill('');
    const lines = (res && res.data && Array.isArray(res.data.lines)) ? res.data.lines : [];
    if (lines.length) {
      lines.forEach((ln) => {
        const txt = String(ln && ln.text || '').trim();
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

  function parseHeaderMetadata(headerText, rowCount) {
    const text = String(headerText || '').replace(/\s+/g, ' ').trim();
    const capM = text.match(/(\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4})/);
    const dateM = text.match(/(?:hết ngày|tới|đến)\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i);
    const title = dateM
      ? `DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ (TỚI ${dateM[1]}) · DT QUY ĐỔI`
      : 'DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ · DT QUY ĐỔI';
    return {
      title,
      subtitle: `Toàn công ty · ${rowCount} nhân viên`,
      reportDate: dateM ? `Tới ${dateM[1]}` : '',
      capturedAt: capM ? capM[1] : ''
    };
  }

  function parseRealtimeHeaderMetadata(headerText, rowCount) {
    const text = String(headerText || '').replace(/\s+/g, ' ').trim();
    const capM = text.match(/(\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4})/);
    const dayM = text.match(/(?:trong\s*ng[aà]y|ng[aà]y)\s*(\d{1,2}\/\d{1,2})/i);
    const updM = text.match(/(?:c[aậ]p\s*nh[aậ]t|l[uú]c)\s*(\d{1,2}:\d{2})/i);
    const tagParts = [];
    if (dayM) tagParts.push(dayM[1]);
    if (updM) tagParts.push(updM[1]);
    const reportDate = tagParts.join(' · ') || (capM ? capM[1].split(' ')[0] : 'Hôm nay');
    const title = tagParts.length
      ? `DOANH THU NHÂN VIÊN · REALTIME (${tagParts.join(' · ')})`
      : 'DOANH THU NHÂN VIÊN · REALTIME';
    return {
      title,
      subtitle: `Toàn công ty · ${rowCount} nhân viên`,
      reportDate,
      capturedAt: capM ? capM[1] : ''
    };
  }

  // Cắt sạch 1 ô số trong bảng nhân viên (lọc triệt để watermark lum >= 188, phát hiện dấu âm "-" trực tiếp trên pixel cho -9, -120)
  function renderStaffNumericCellCanvas(srcCanvas, x0Frac, x1Frac, cy, avgPitch) {
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const sx = Math.max(0, Math.round(sw * x0Frac));
    const sx2 = Math.min(sw, Math.round(sw * x1Frac));
    const cropW = Math.max(8, sx2 - sx);
    const halfH = Math.max(11, Math.min(20, Math.round((avgPitch || 48) * 0.36)));
    const sy = Math.max(0, Math.min(sh - halfH * 2, Math.round(cy - halfH)));
    const cropH = Math.min(sh - sy, halfH * 2);
    if (cropW < 4 || cropH < 4) return { canvas: null, hasInk: false, hasLeadingMinus: false };

    const rawC = document.createElement('canvas');
    rawC.width = cropW;
    rawC.height = cropH;
    const rctx = rawC.getContext('2d', { willReadFrequently: true });
    rctx.fillStyle = '#ffffff';
    rctx.fillRect(0, 0, cropW, cropH);
    rctx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

    const img = rctx.getImageData(0, 0, cropW, cropH);
    const d = img.data;
    let minX = cropW, maxX = -1, minY = cropH, maxY = -1, inkPx = 0;

    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        const i = (y * cropW + x) * 4;
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let v = 255;
        if (lum < 188) {
          v = Math.max(0, Math.min(255, Math.round((lum - 45) * (255 / 140))));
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
    rctx.putImageData(img, 0, 0);

    if (inkPx < 4 || maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false, hasLeadingMinus: false };
    }
    const inkW = maxX - minX + 1;
    const inkH = maxY - minY + 1;
    // Bỏ qua gạch ngang "—" trống
    if (inkH <= 4 && inkW >= inkH * 2.2) {
      return { canvas: null, hasInk: false, hasLeadingMinus: false };
    }

    // Kiểm tra hình học dấu âm "-" đứng đầu số (VD: -9, -120)
    let hasLeadingMinus = false;
    const colMinY = new Int32Array(cropW).fill(cropH);
    const colMaxY = new Int32Array(cropW).fill(-1);
    const colCnt = new Int32Array(cropW);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (d[(y * cropW + x) * 4] < 205) {
          colCnt[x]++;
          if (y < colMinY[x]) colMinY[x] = y;
          if (y > colMaxY[x]) colMaxY[x] = y;
        }
      }
    }
    const runs = [];
    let inR = false, r0 = 0;
    for (let x = minX; x <= maxX; x++) {
      if (colCnt[x] > 0 && !inR) { inR = true; r0 = x; }
      else if (colCnt[x] === 0 && inR) { runs.push([r0, x - 1]); inR = false; }
    }
    if (inR) runs.push([r0, maxX]);
    if (runs.length >= 2) {
      const stats = runs.map(([x0, x1]) => {
        let mnY = cropH, mxY = -1, cnt = 0;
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
      const restTall = stats.slice(1).filter((s) => s.h >= Math.max(7, inkH * 0.65));
      if (restTall.length && stats[1].h >= Math.max(7, inkH * 0.65)) {
        const dTop = Math.min(...restTall.map((s) => s.minY));
        const dBot = Math.max(...restTall.map((s) => s.maxY));
        const dH = Math.max(1, dBot - dTop + 1);
        const relMid = (first.midY - dTop) / dH;
        const gap = stats[1].x0 - first.x1;
        hasLeadingMinus = (
          first.w >= Math.max(3, dH * 0.24) &&
          first.w <= dH * 0.95 &&
          first.h >= 1 &&
          first.h <= Math.max(3, dH * 0.34) &&
          first.w / first.h >= 1.5 &&
          first.fill >= 0.55 &&
          relMid >= 0.25 && relMid <= 0.78 &&
          gap >= 1 && gap <= dH * 0.95
        );
      }
    }

    const cx0 = Math.max(0, minX - 2);
    const cy0 = Math.max(0, minY - 2);
    const cx1 = Math.min(cropW, maxX + 3);
    const cy1 = Math.min(cropH, maxY + 3);
    const cw = Math.max(4, cx1 - cx0);
    const ch = Math.max(4, cy1 - cy0);
    const scale = Math.min(4.2, Math.max(3.0, 48 / ch));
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
    octx.drawImage(rawC, cx0, cy0, cw, ch, pad, pad, Math.round(cw * scale), Math.round(ch * scale));

    return { canvas: out, hasInk: true, hasLeadingMinus };
  }

  async function ocrStaffNumericCell(srcCanvas, x0Frac, x1Frac, cy, avgPitch, workerNum) {
    const cell = renderStaffNumericCellCanvas(srcCanvas, x0Frac, x1Frac, cy, avgPitch);
    if (!cell.hasInk || !cell.canvas || !workerNum) return '';
    try {
      const res = await workerNum.recognize(cell.canvas);
      let txt = (res && res.data && res.data.text) ? res.data.text.replace(/\s+/g, ' ').trim() : '';
      if (txt && /\d/.test(txt) && cell.hasLeadingMinus) {
        if (/^[.,]\s*\d/.test(txt)) txt = `-${txt.replace(/^[.,]\s*/, '')}`;
        else if (!/^[+\-−–—]/.test(txt)) txt = `-${txt}`;
      }
      return txt;
    } catch (e) {
      return '';
    }
  }

  function normalizeRealtimeStaffData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const list = Array.isArray(raw.items) ? raw.items : [];
    const items = list.map((it) => {
      if (!it || typeof it !== 'object') return null;
      let code = String(it.code || '').trim();
      let name = String(it.name || '').trim();
      if (!code && name) {
        const sp = splitCodeAndName(name);
        code = sp.code;
        name = sp.name;
      }
      if (!name && !code) return null;
      if (isStaffFooterOrHeaderNoise(code, name)) return null;
      if (!name) name = `NV ${code}`;
      const qty = (it.qty === null || it.qty === undefined || it.qty === '') ? 0 : Math.round(Number(it.qty) || 0);
      const dtQd = (it.dtQd === null || it.dtQd === undefined || it.dtQd === '') ? 0 : Math.round((Number(it.dtQd) || 0) * 100) / 100;
      const loanQd = (it.loanQd === null || it.loanQd === undefined || it.loanQd === '') ? 0 : Math.round((Number(it.loanQd) || 0) * 100) / 100;
      const sharePct = (it.sharePct === null || it.sharePct === undefined || it.sharePct === '' || !Number.isFinite(Number(it.sharePct)))
        ? null
        : Math.round(Number(it.sharePct) * 10) / 10;
      return {
        code,
        name,
        role: String(it.role || '').trim(),
        qty,
        dtQd,
        loanQd,
        sharePct
      };
    }).filter(Boolean);
    if (!items.length) return null;
    // Tự kiểm tra chéo & tự sửa lỗi OCR cột % Tỉ trọng (VD: 11.7% bị đọc rớt số 1 thành 1.7%)
    const totalDt = items.reduce((acc, it) => acc + (Number.isFinite(it.dtQd) ? it.dtQd : 0), 0);
    items.forEach((it) => {
      if (totalDt > 0) {
        const calcShare = Math.round(((it.dtQd / totalDt) * 100) * 10) / 10;
        if (it.sharePct === null || Math.abs(it.sharePct - calcShare) > 0.6) {
          it.sharePct = Math.abs(calcShare) < 0.05 ? 0 : calcShare;
        }
      } else if (it.sharePct === null) {
        it.sharePct = 0;
      }
    });
    return {
      period: 'realtime',
      title: String(raw.title || 'DOANH THU NHÂN VIÊN · REALTIME').trim().toLocaleUpperCase('vi-VN'),
      subtitle: String(raw.subtitle || `Toàn công ty · ${items.length} nhân viên`).trim(),
      reportDate: String(raw.reportDate || '').trim(),
      capturedAt: String(raw.capturedAt || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      items
    };
  }

  async function analyzeRealtimeStaffCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = typeof opts.ensureTesseract === 'function'
      ? opts.ensureTesseract
      : (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) throw new Error('Chưa sẵn sàng thư viện OCR.');

    nvState.rtSourceImageUrl = dataUrl || '';
    const geo = detectStaffTableGeometry(srcCanvas);
    const rowCount = geo.rowCenters.length;
    if (rowCount < 1) {
      throw new Error('Không phát hiện được dòng nhân viên trong ảnh Realtime.');
    }

    onProgress(`Đã tách ${rowCount} nhân viên (Realtime) • Khởi tạo OCR...`, 16);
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
      if (typeof workerNum.setParameters === 'function') {
        try {
          await workerNum.setParameters({
            tessedit_pageseg_mode: '7',
            tessedit_char_whitelist: '0123456789.,+-% '
          });
        } catch (e) { }
      }

      onProgress('Đang đọc tiêu đề & khung giờ Realtime...', 24);
      const headerCanvas = buildHeaderStripCanvas(srcCanvas, geo.headerBand ? geo.headerBand[0] : Math.round(geo.h * 0.09));
      const headRes = await workerVie.recognize(headerCanvas);
      const headerText = (headRes && headRes.data && headRes.data.text) ? headRes.data.text.trim() : '';

      onProgress(`Đang đọc tên ${rowCount} nhân viên...`, 38);
      const nameStrip = buildSlotColumnStripCanvas(srcCanvas, 0.036, 0.292, geo.rowCenters, geo.avgPitch, 'blue');
      const nameRes = await workerVie.recognize(nameStrip.canvas);
      const nameSlots = mapOcrResultToSlots(nameRes, rowCount, nameStrip.slotH);

      const dumpLines = [];
      const items = [];
      const hasRoster = Boolean(nvState.roster && nvState.roster.members && nvState.roster.members.length > 0);

      for (let i = 0; i < rowCount; i++) {
        const pctNow = 42 + Math.round(((i + 1) / rowCount) * 52);
        onProgress(`Đang đọc số liệu Realtime NV ${i + 1}/${rowCount}...`, pctNow);
        const cy = geo.rowCenters[i];
        const rawName = nameSlots[i] || `Nhân viên ${i + 1}`;
        const sp = splitCodeAndName(rawName);
        const qtyStr = await ocrStaffNumericCell(srcCanvas, 0.300, 0.392, cy, geo.avgPitch, workerNum);
        const dtStr = await ocrStaffNumericCell(srcCanvas, 0.396, 0.515, cy, geo.avgPitch, workerNum);
        const loanStr = await ocrStaffNumericCell(srcCanvas, 0.520, 0.642, cy, geo.avgPitch, workerNum);
        const shareStr = await ocrStaffNumericCell(srcCanvas, 0.646, 0.740, cy, geo.avgPitch, workerNum);

        const qty = parseNum(qtyStr);
        const dtQd = parseNum(dtStr);
        const loanQd = parseNum(loanStr);
        const sharePct = parseNum(shareStr);
        const ros = hasRoster ? findRosterMatch({ code: sp.code, name: sp.name || rawName }, nvState.roster) : null;

        dumpLines.push(`#${i + 1}: ${rawName} | SL=${qtyStr} | DT=${dtStr} | Vay=${loanStr} | %=${shareStr}`);
        items.push({
          code: (ros && ros.code) ? ros.code : sp.code,
          name: (ros && ros.name) ? ros.name : (sp.name || rawName),
          role: ros ? ros.role : '',
          qty: qty !== null ? Math.round(qty) : 0,
          dtQd: dtQd !== null ? dtQd : 0,
          loanQd: loanQd !== null ? loanQd : 0,
          sharePct
        });
      }

      nvState.rtRawOcrDump = `=== HEADER REALTIME ===\n${headerText}\n\n=== ${rowCount} DÒNG NV REALTIME ===\n${dumpLines.join('\n')}`;
      const meta = parseRealtimeHeaderMetadata(headerText, items.length);
      const normalized = normalizeRealtimeStaffData({
        ...meta,
        updatedAt: Date.now(),
        sourceMode: 'ocr',
        items
      });
      const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
      if (opts && opts.sessionCtx && skMod && typeof skMod.isSessionCurrent === 'function' && !skMod.isSessionCurrent(opts.sessionCtx)) {
        return null;
      }
      nvState.realtimeData = normalized;
      nvState.rtFilter = 'all';
      nvState.rtSortBy = 'dt_desc';
      nvState.rtSearch = '';
      renderRealtime();
      return normalized;
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }
  }

  async function analyzeRealtimeStaffFile(file) {
    if (!file || nvState.scanning) return null;
    const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
    const sessionCtx = (skMod && typeof skMod.getSessionContext === 'function') ? skMod.getSessionContext() : null;
    const stillSameSession = () => !sessionCtx || !sessionCtx.storeCode || !skMod || typeof skMod.isSessionCurrent !== 'function' || skMod.isSessionCurrent(sessionCtx);
    nvState.scanning = true;
    const setStoreProg = (vis, text, pct) => {
      const box = document.getElementById('skProgressBox');
      const lbl = document.getElementById('skProgressLabel');
      const pctEl = document.getElementById('skProgressPct');
      const fill = document.getElementById('skProgressFill');
      if (!box) return;
      box.classList.toggle('is-visible', Boolean(vis));
      if (lbl && text !== undefined) lbl.textContent = text;
      const cl = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      if (pctEl) pctEl.textContent = `${cl}%`;
      if (fill) fill.style.width = `${cl}%`;
    };
    setStoreProg(true, 'Đang nạp ảnh bảng Doanh thu Nhân viên Realtime...', 8);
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
      if (!stillSameSession()) {
        setStoreProg(false, '', 0);
        return null;
      }
      const srcCanvas = document.createElement('canvas');
      const maxW = 1600;
      const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
      srcCanvas.width = Math.round(img.naturalWidth * scale);
      srcCanvas.height = Math.round(img.naturalHeight * scale);
      srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

      const parsed = await analyzeRealtimeStaffCanvas(srcCanvas, dataUrl, {
        sessionCtx,
        onProgress: (msg, pct) => setStoreProg(true, msg, pct)
      });
      setStoreProg(false, '', 100);
      if (!parsed || !stillSameSession()) return null;
      if (skMod && typeof skMod.syncNow === 'function') {
        await skMod.syncNow(['realtimeStaffHealth'], sessionCtx ? sessionCtx.storeCode : undefined);
      }
      if (skMod && typeof skMod.setStorePeriod === 'function') {
        skMod.setStorePeriod('realtime', false);
      }
      showToastMsg(`Phân tích xong Bảng Doanh thu NV ⚡ REALTIME (${parsed.items.length} NV) & đã đồng bộ!`, 'success');
      return parsed;
    } catch (err) {
      setStoreProg(false, '', 0);
      showToastMsg('Lỗi phân tích ảnh DT NV Realtime: ' + (err && err.message ? err.message : err), 'error');
      return null;
    } finally {
      nvState.scanning = false;
    }
  }

  function computeRealtimeStaffAnalytics(data) {
    const rawItems = (data && Array.isArray(data.items)) ? data.items : [];
    const storeInfo = getStoreRealtimeTargetInfo();
    const roster = nvState.roster || { onlyListed: true, members: [] };
    const rosterMembers = Array.isArray(roster.members) ? roster.members.filter((m) => m && ((m.name || '').trim() || (m.code || '').trim())) : [];
    const hasRoster = rosterMembers.length > 0;

    // Nhân viên đã cấu hình nhận Target ngày (ưu tiên các NV bật giao Target trong Cấu hình DS NV; nếu tất cả tắt thì lấy toàn bộ DS)
    const targetRosterMembers = hasRoster
      ? (rosterMembers.some((m) => m.targetEnabled !== false)
        ? rosterMembers.filter((m) => m.targetEnabled !== false)
        : rosterMembers)
      : [];

    const configuredCount = hasRoster ? targetRosterMembers.length : rawItems.length;
    const storeTargetDay = storeInfo.targetDt;
    const perStaffTarget = (storeTargetDay !== null && storeTargetDay > 0 && configuredCount > 0)
      ? Math.round((storeTargetDay / configuredCount) * 100) / 100
      : null;

    const matchedRosterKeys = new Set();
    const listedItems = [];
    const outsideItems = [];

    rawItems.forEach((raw, idx) => {
      const matched = hasRoster ? findRosterMatch(raw, roster) : null;
      const inRoster = hasRoster ? Boolean(matched) : true;
      const inTargetPool = hasRoster
        ? Boolean(matched && (targetRosterMembers.some((tm) => (tm.code && matched.code && normalizeCodeKey(tm.code) === normalizeCodeKey(matched.code)) || stripVn(tm.name) === stripVn(matched.name))))
        : true;
      if (matched) {
        const mk = matched.code ? `c:${normalizeCodeKey(matched.code)}` : `n:${stripVn(matched.name)}`;
        matchedRosterKeys.add(mk);
      }
      const itemTarget = inTargetPool ? perStaffTarget : null;
      const dtQd = Number(raw.dtQd) || 0;
      const qty = Math.round(Number(raw.qty) || 0);
      const htPct = (itemTarget !== null && itemTarget > 0)
        ? Math.round(((dtQd / itemTarget) * 100) * 10) / 10
        : null;
      const diff = (itemTarget !== null)
        ? Math.round((dtQd - itemTarget) * 100) / 100
        : null;
      const status = htPct === null
        ? 'none'
        : (htPct >= 100 ? 'pass' : (htPct >= 80 ? 'near' : 'miss'));

      const enriched = {
        ...raw,
        origIdx: idx,
        code: (matched && matched.code) ? matched.code : (raw.code || ''),
        name: (matched && matched.name) ? matched.name : (raw.name || ''),
        role: matched ? (matched.role || '') : (raw.role || ''),
        inRoster,
        inTargetPool,
        qty,
        dtQd,
        loanQd: Number(raw.loanQd) || 0,
        targetQd: itemTarget,
        htPct,
        diff,
        status
      };
      if (inRoster) listedItems.push(enriched);
      else outsideItems.push(enriched);
    });

    // Bổ sung các NV đã cấu hình trong DS nhưng chưa xuất hiện trong ảnh chụp với số 0
    if (hasRoster) {
      targetRosterMembers.forEach((m, mIdx) => {
        const mk = m.code ? `c:${normalizeCodeKey(m.code)}` : `n:${stripVn(m.name)}`;
        if (matchedRosterKeys.has(mk)) return;
        const itemTarget = perStaffTarget;
        const htPct = (itemTarget !== null && itemTarget > 0) ? 0 : null;
        listedItems.push({
          origIdx: rawItems.length + mIdx,
          code: m.code || '',
          name: m.name || '',
          role: m.role || '',
          inRoster: true,
          inTargetPool: true,
          qty: 0,
          dtQd: 0,
          loanQd: 0,
          targetQd: itemTarget,
          htPct,
          diff: itemTarget !== null ? -itemTarget : null,
          status: htPct === null ? 'none' : 'miss'
        });
      });
    }

    const activeItems = (hasRoster && !nvState.rtShowAllOutside) ? listedItems : [...listedItems, ...outsideItems];
    const targetedItems = activeItems.filter((it) => it.inTargetPool && it.targetQd !== null && it.targetQd > 0);
    const passCount = targetedItems.filter((it) => it.status === 'pass').length;
    const nearCount = targetedItems.filter((it) => it.status === 'near').length;
    const missCount = targetedItems.filter((it) => it.status === 'miss').length;
    const zeroOrNegCount = activeItems.filter((it) => (it.dtQd || 0) <= 0).length;
    const totalDt = Math.round(activeItems.reduce((acc, it) => acc + (Number(it.dtQd) || 0), 0) * 100) / 100;
    const totalQty = activeItems.reduce((acc, it) => acc + (Math.round(Number(it.qty) || 0)), 0);
    const totalAllDt = Math.round(rawItems.reduce((acc, it) => acc + (Number(it.dtQd) || 0), 0) * 100) / 100;

    return {
      items: activeItems,
      listedCount: listedItems.length,
      outsideCount: outsideItems.length,
      totalReportCount: rawItems.length,
      hasRoster,
      rosterCount: rosterMembers.length,
      configuredCount,
      storeInfo,
      storeTargetDay,
      perStaffTarget,
      totalDt,
      totalAllDt,
      totalQty,
      targetedCount: targetedItems.length,
      passCount,
      nearCount,
      missCount,
      zeroOrNegCount
    };
  }

  function renderRealtime() {
    const host = document.getElementById('skRealtimeStaffHost');
    if (!host) return;
    const period = (window.SucKhoeModule && typeof window.SucKhoeModule.getStorePeriod === 'function')
      ? window.SucKhoeModule.getStorePeriod()
      : 'cumulative';
    if (period !== 'realtime') {
      host.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }

    host.classList.add('is-visible');
    const storeInfo = getStoreRealtimeTargetInfo();
    const roster = nvState.roster || { members: [] };
    const rosterMembers = Array.isArray(roster.members) ? roster.members.filter((m) => m && ((m.name || '').trim() || (m.code || '').trim())) : [];
    const targetRoster = rosterMembers.some((m) => m.targetEnabled !== false)
      ? rosterMembers.filter((m) => m.targetEnabled !== false)
      : rosterMembers;
    const d = nvState.realtimeData;

    const pasteCatcherHtml = `
      <div class="sk-paste-catcher" id="skRtStaffPasteCatcher" aria-live="polite" style="margin-top:10px;">
        <div class="sk-paste-catcher-top">
          <span>📋 <strong>Dán ảnh Doanh thu NV Realtime:</strong> nhấn <strong>Ctrl+V / Cmd+V</strong> (máy tính) hoặc <strong>chạm giữ vào ô bên dưới → chọn Dán</strong> (điện thoại).</span>
          <button type="button" class="sk-paste-catcher-close" id="skRtStaffPasteClose" aria-label="Đóng ô dán ảnh">✕</button>
        </div>
        <div class="sk-paste-editable" id="skRtStaffPasteEditable" contenteditable="true" role="textbox"
          aria-label="Khung dán ảnh Doanh thu Nhân viên Realtime"
          data-placeholder="Chạm vào đây rồi nhấn Ctrl+V (hoặc chạm giữ → chọn Dán ảnh)..."></div>
      </div>`;

    const bindRtPasteControl = (cardEl) => {
      const btnPaste = document.getElementById('skRtStaffBtnPaste');
      const catcher = document.getElementById('skRtStaffPasteCatcher');
      const closeBtn = document.getElementById('skRtStaffPasteClose');
      const editable = document.getElementById('skRtStaffPasteEditable');
      if (!btnPaste) return;
      bindPasteImageControl({
        buttons: [btnPaste],
        catcher,
        closeBtn,
        editable,
        uploadCard: cardEl || host.querySelector('.sk-td-card'),
        notify: showToastMsg,
        onImages: async (files) => {
          if (files && files[0]) await analyzeRealtimeStaffFile(files[0]);
        }
      });
    };

    if (!d || !Array.isArray(d.items) || !d.items.length) {
      const previewTarget = (storeInfo.targetDt && targetRoster.length > 0)
        ? `Target ngày <strong>${fmtRtRev(storeInfo.targetDt)}</strong> / <strong>${targetRoster.length} NV</strong> đã cấu hình = <strong>${fmtRtRev(storeInfo.targetDt / targetRoster.length)}/NV</strong>`
        : (storeInfo.targetDt
          ? `Target ngày hiện tại: <strong>${fmtRtRev(storeInfo.targetDt)}</strong> — hãy bấm <strong>Cấu hình DS NV</strong> để tự động chia đều target.`
          : 'Tải hoặc dán ảnh bảng <strong>Doanh thu hợp nhất · Nhân viên · Realtime</strong> để tự chia đều Target ngày theo DS NV đã cấu hình.');
      host.innerHTML = `
        <section class="sk-td-card sk-rt-staff-empty-card" id="skRtStaffCardBox">
          <div class="sk-td-header">
            <div class="sk-td-header-left">
              <h4 class="sk-td-title">⚡ Doanh Thu Nhân Viên · Realtime</h4>
              <div class="sk-td-sub"><span>${previewTarget}</span></div>
            </div>
            <div class="sk-td-header-actions">
              <label class="sk-btn sk-btn-sm sk-btn-primary sk-file-trigger" id="skRtStaffBtnPick" for="skRtStaffInputFile" role="button" tabindex="0">
                <span>📷 Chọn ảnh DT NV Realtime</span>
                <input type="file" id="skRtStaffInputFile" class="sk-file-overlay" accept="image/*" aria-label="Chọn ảnh DT NV Realtime">
              </label>
              <button type="button" class="sk-btn sk-btn-sm sk-btn-paste" id="skRtStaffBtnPaste" hidden style="display:none;" title="Bấm để dán ảnh trực tiếp từ bộ nhớ tạm">📋 Dán ảnh</button>
              <button type="button" class="sk-btn sk-btn-sm" id="skRtStaffBtnRoster">⚙️ Cấu hình DS NV${rosterMembers.length ? ` (${rosterMembers.length})` : ''}</button>
            </div>
          </div>
          ${pasteCatcherHtml}
        </section>`;
      const inp = document.getElementById('skRtStaffInputFile');
      const btnPick = document.getElementById('skRtStaffBtnPick');
      const btnRos = document.getElementById('skRtStaffBtnRoster');
      if (btnPick && inp && String(btnPick.tagName || '').toUpperCase() !== 'LABEL') {
        btnPick.addEventListener('click', () => inp.click());
      }
      if (inp) {
        inp.addEventListener('change', async (e) => {
          const f = e.target && e.target.files && e.target.files[0];
          try { inp.value = ''; } catch (err) { }
          if (f) await analyzeRealtimeStaffFile(f);
        });
      }
      if (btnRos) btnRos.addEventListener('click', openRosterModal);
      bindRtPasteControl(document.getElementById('skRtStaffCardBox'));
      return;
    }

    const stats = computeRealtimeStaffAnalytics(d);
    const q = stripVn(nvState.rtSearch || '').trim();
    const filtered = stats.items.filter((it) => {
      if (nvState.rtFilter === 'pass' && it.status !== 'pass') return false;
      if (nvState.rtFilter === 'near' && it.status !== 'near') return false;
      if (nvState.rtFilter === 'miss' && it.status !== 'miss') return false;
      if (nvState.rtFilter === 'zero' && (it.dtQd || 0) > 0) return false;
      if (q && !stripVn(`${it.code} ${it.name} ${it.role}`).includes(q)) return false;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (nvState.rtSortBy === 'ht_desc') return (b.htPct ?? -99999) - (a.htPct ?? -99999) || (b.dtQd - a.dtQd);
      if (nvState.rtSortBy === 'ht_asc') return (a.htPct ?? 99999) - (b.htPct ?? 99999) || (a.dtQd - b.dtQd);
      if (nvState.rtSortBy === 'qty_desc') return (b.qty - a.qty) || (b.dtQd - a.dtQd);
      if (nvState.rtSortBy === 'default') return a.origIdx - b.origIdx;
      return (b.dtQd - a.dtQd) || (b.qty - a.qty);
    });

    const totSeg = Math.max(1, stats.targetedCount);
    const passPct = (stats.passCount / totSeg) * 100;
    const nearPct = (stats.nearCount / totSeg) * 100;
    const missPct = (stats.missCount / totSeg) * 100;

    const targetBannerHtml = (stats.storeTargetDay !== null && stats.perStaffTarget !== null)
      ? `<div class="sk-nv-target-link-banner sk-rt-target-banner">
          <div>
            🎯 <strong>Target ngày: ${fmtRtRev(stats.storeTargetDay)}</strong>${stats.storeInfo.isAdjusted ? ` (đã chỉnh từ ${fmtRtRev(stats.storeInfo.originalTargetDt)})` : ''}
            / <strong>${stats.configuredCount} NV ${stats.hasRoster ? 'đã cấu hình' : 'trong bảng'}</strong>
            = <strong class="sk-rt-target-unit">${fmtRtRev(stats.perStaffTarget)} / NV</strong>
            • Tổng DT nhóm: <strong class="${stats.totalDt < 0 ? 'is-negative' : ''}">${fmtRtRev(stats.totalDt)}</strong>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${stats.hasRoster && stats.outsideCount > 0 ? `<button type="button" class="sk-btn sk-btn-sm" id="skRtStaffBtnToggleOutside" hidden style="display:none;">${nvState.rtShowAllOutside ? `📋 Chỉ DS cấu hình (${stats.listedCount})` : `👁️ Hiện đủ (${stats.totalReportCount} NV)`}</button>` : ''}
            <button type="button" class="sk-btn sk-btn-sm" id="skRtStaffBtnRoster">⚙️ Cấu hình DS NV</button>
          </div>
        </div>`
      : `<div class="sk-nv-target-link-banner is-warn">
          <div>
            ⚠️ <strong>Chưa có mốc "Target ngày" từ ảnh KPI Realtime.</strong> Hãy dán thêm ảnh KPI Realtime (hoặc bấm <strong>Điều chỉnh Target</strong>) để tự chia đều cho <strong>${stats.configuredCount} NV</strong>.
          </div>
          <button type="button" class="sk-btn sk-btn-sm" id="skRtStaffBtnRoster">⚙️ Cấu hình DS NV</button>
        </div>`;

    const rowsHtml = sorted.map((it, idx) => {
      const rank = idx + 1;
      const rankCls = rank === 1 ? 'is-top1' : (rank === 2 ? 'is-top2' : (rank === 3 ? 'is-top3' : ''));
      const rankTxt = rank <= 3 ? (rank === 1 ? '🥇' : (rank === 2 ? '🥈' : '🥉')) : String(rank);
      const tone = it.status === 'pass' ? 'is-pass' : (it.status === 'near' ? 'is-near' : (it.status === 'miss' ? 'is-miss' : 'is-none'));
      const dtClass = it.dtQd < 0 ? 'is-negative' : (it.dtQd === 0 ? 'is-zero' : '');
      const roleChip = (stats.hasRoster && !it.inRoster) ? '<span class="sk-nv-role-chip is-outside">Ngoài DS</span>' : '';
      const targetHtml = it.targetQd !== null ? fmtRtRev(it.targetQd) : '<span class="sk-nv-muted">—</span>';
      const htHtml = it.htPct !== null
        ? `<span class="sk-nv-ht-pill ${tone}">${fmtPct(it.htPct)}</span>`
        : '<span class="sk-nv-muted">—</span>';

      return `
        <tr class="${it.dtQd < 0 ? 'is-rt-neg-row' : (!it.inTargetPool ? 'is-no-target' : '')}">
          <td class="sk-nv-td-rank"><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-nv-td-name">
            <div class="sk-td-prog-cell">
              <span class="sk-nv-rank-badge sk-nv-rank-mob ${rankCls}">${rankTxt}</span>
              <span class="sk-nv-meta-pills">
                ${it.code ? `<span class="sk-nv-code-pill">${esc(it.code)}</span>` : `<span class="sk-td-dot ${tone}"></span>`}
                ${roleChip}
              </span>
              <span class="sk-td-prog-name">${esc(it.name)}</span>
            </div>
          </td>
          <td class="sk-td-num sk-nv-td-target" data-label="Target ngày">${targetHtml}</td>
          <td class="sk-td-num sk-nv-td-dt ${dtClass}" data-label="DT QĐ">${fmtRtRev(it.dtQd)}</td>
          <td class="sk-td-num sk-nv-td-ht" data-label="% HT ngày">${htHtml}</td>
        </tr>`;
    }).join('');

    host.innerHTML = `
      <section class="sk-td-card sk-rt-staff-card" id="skRtStaffCardBox">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">⚡ ${esc(d.title)}</h4>
            <div class="sk-td-sub">
              ${stats.storeInfo.storeCode ? `<span>🏬 MÃ ST: ${esc(stats.storeInfo.storeCode)}</span>` : ''}
              ${d.capturedAt ? `<span>🕒 Chụp lúc ${esc(d.capturedAt)}</span>` : (d.reportDate ? `<span>🕒 ${esc(d.reportDate)}</span>` : '')}
              <span>👤 ${stats.items.length} NV${stats.hasRoster ? ` (DS cấu hình: ${stats.configuredCount} NV)` : ''}</span>
            </div>
          </div>
          <div class="sk-td-header-actions">
            <label class="sk-btn sk-btn-sm sk-file-trigger" id="skRtStaffBtnPick" for="skRtStaffInputFile" role="button" tabindex="0">
              <span>📷 Chọn ảnh</span>
              <input type="file" id="skRtStaffInputFile" class="sk-file-overlay" accept="image/*" aria-label="Chọn ảnh DT NV Realtime">
            </label>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-paste" id="skRtStaffBtnPaste" hidden style="display:none;" title="Bấm để dán ảnh trực tiếp từ bộ nhớ tạm">📋 Dán ảnh</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skRtStaffBtnExportPng">📸 Xuất ảnh PNG</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" id="skRtStaffBtnClear">🗑️ Xóa</button>
          </div>
        </div>

        ${pasteCatcherHtml}
        ${targetBannerHtml}

        ${stats.targetedCount > 0 ? `
        <div class="sk-td-seg-wrap">
          <div class="sk-td-seg-bar">
            <div class="sk-td-seg is-pass" style="width:${passPct.toFixed(1)}%;" title="Đạt ≥ 100%: ${stats.passCount} NV"></div>
            <div class="sk-td-seg is-near" style="width:${nearPct.toFixed(1)}%;" title="Cận đích 80–99%: ${stats.nearCount} NV"></div>
            <div class="sk-td-seg is-miss" style="width:${missPct.toFixed(1)}%;" title="Chưa đạt < 80%: ${stats.missCount} NV"></div>
          </div>
          <div class="sk-td-seg-legend">
            <span class="is-pass">● Đạt ≥ 100%: ${stats.passCount} NV</span>
            <span class="is-near">● Cận đích 80–99%: ${stats.nearCount} NV</span>
            <span class="is-miss">● Chưa đạt &lt; 80%: ${stats.missCount} NV</span>
          </div>
        </div>` : ''}

        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${nvState.rtFilter === 'all' ? ' is-active' : ''}" data-rt-nv-filter="all">Tất cả (${stats.items.length})</button>
            <button type="button" class="sk-td-pill is-pass${nvState.rtFilter === 'pass' ? ' is-active' : ''}" data-rt-nv-filter="pass">✓ Đạt ≥ 100% (${stats.passCount})</button>
            <button type="button" class="sk-td-pill is-near${nvState.rtFilter === 'near' ? ' is-active' : ''}" data-rt-nv-filter="near">● Cận đích (${stats.nearCount})</button>
            <button type="button" class="sk-td-pill is-miss${nvState.rtFilter === 'miss' ? ' is-active' : ''}" data-rt-nv-filter="miss">✕ Chưa đạt (${stats.missCount})</button>
            ${stats.zeroOrNegCount > 0 ? `<button type="button" class="sk-td-pill${nvState.rtFilter === 'zero' ? ' is-active' : ''}" data-rt-nv-filter="zero">0 / Âm (${stats.zeroOrNegCount})</button>` : ''}
          </div>
          <div class="sk-nv-toolbar-right">
            <input type="search" id="skRtStaffSearchInput" class="sk-input sk-ta-search" value="${esc(nvState.rtSearch)}" placeholder="🔍 Tìm mã NV hoặc tên...">
            <select id="skRtStaffSortSelect" class="sk-td-sort" aria-label="Sắp xếp doanh thu nhân viên realtime">
              <option value="dt_desc"${nvState.rtSortBy === 'dt_desc' ? ' selected' : ''}>DT QĐ: Cao → Thấp</option>
              <option value="ht_desc"${nvState.rtSortBy === 'ht_desc' ? ' selected' : ''}>% HT ngày: Cao → Thấp</option>
              <option value="ht_asc"${nvState.rtSortBy === 'ht_asc' ? ' selected' : ''}>% HT ngày: Thấp → Cao</option>
              <option value="default"${nvState.rtSortBy === 'default' ? ' selected' : ''}>Thứ tự ảnh gốc</option>
            </select>
          </div>
        </div>

        <div class="sk-td-table-scroll sk-nv-table-scroll">
          <table class="sk-td-table sk-nv-table sk-rt-staff-table">
            <thead>
              <tr>
                <th class="sk-nv-th-rank"><span class="sk-th-desk">HẠNG</span><span class="sk-th-mob">#</span></th>
                <th class="sk-nv-th-name"><span class="sk-th-desk">MÃ NV &amp; HỌ TÊN</span><span class="sk-th-mob">NHÂN VIÊN</span></th>
                <th class="sk-td-num sk-nv-th-target"><span class="sk-th-desk">TARGET NGÀY</span><span class="sk-th-mob">TARGET</span></th>
                <th class="sk-td-num sk-nv-th-dt"><span class="sk-th-desk">DT QUY ĐỔI</span><span class="sk-th-mob">DT QĐ</span></th>
                <th class="sk-td-num sk-nv-th-ht"><span class="sk-th-desk">% HT NGÀY</span><span class="sk-th-mob">% HT</span></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="5" style="text-align:center;padding:24px;color:#64748b;">Không có nhân viên nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>`;

    host.querySelectorAll('[data-rt-nv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        nvState.rtFilter = btn.getAttribute('data-rt-nv-filter') || 'all';
        renderRealtime();
      });
    });
    const sortSel = document.getElementById('skRtStaffSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        nvState.rtSortBy = sortSel.value || 'dt_desc';
        renderRealtime();
      });
    }
    const searchInp = document.getElementById('skRtStaffSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        nvState.rtSearch = searchInp.value || '';
        const caret = searchInp.selectionStart;
        renderRealtime();
        const nextInp = document.getElementById('skRtStaffSearchInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }
    const inp = document.getElementById('skRtStaffInputFile');
    const btnPick = document.getElementById('skRtStaffBtnPick');
    const btnRos = document.getElementById('skRtStaffBtnRoster');
    const btnToggleOut = document.getElementById('skRtStaffBtnToggleOutside');
    const btnPng = document.getElementById('skRtStaffBtnExportPng');
    const btnClear = document.getElementById('skRtStaffBtnClear');
    if (btnPick && inp && String(btnPick.tagName || '').toUpperCase() !== 'LABEL') {
      btnPick.addEventListener('click', () => inp.click());
    }
    if (inp) {
      inp.addEventListener('change', async (e) => {
        const f = e.target && e.target.files && e.target.files[0];
        try { inp.value = ''; } catch (err) { }
        if (f) await analyzeRealtimeStaffFile(f);
      });
    }
    if (btnRos) btnRos.addEventListener('click', openRosterModal);
    bindRtPasteControl(document.getElementById('skRtStaffCardBox'));
    if (btnToggleOut) {
      btnToggleOut.addEventListener('click', () => {
        nvState.rtShowAllOutside = !nvState.rtShowAllOutside;
        renderRealtime();
      });
    }
    if (btnPng) btnPng.addEventListener('click', exportRealtimeStaffPng);
    if (btnClear) {
      btnClear.addEventListener('click', async () => {
        if (!window.confirm('Xóa bảng Doanh thu Nhân viên Realtime hiện tại?')) return;
        nvState.realtimeData = null;
        nvState.rtSourceImageUrl = '';
        nvState.rtRawOcrDump = '';
        renderRealtime();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow(['realtimeStaffHealth']);
        }
        showToastMsg('Đã xóa bảng Doanh thu Nhân viên Realtime.', 'info');
      });
    }
  }

  async function exportRealtimeStaffPng() {
    if (!nvState.realtimeData || !nvState.realtimeData.items.length) return;
    const d = nvState.realtimeData;
    const stats = computeRealtimeStaffAnalytics(d);
    const items = [...stats.items].sort((a, b) => (b.dtQd - a.dtQd) || (b.qty - a.qty));
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        await Promise.all([
          document.fonts.load('700 14px "UTM Avo"', 'DOANH THU NHÂN VIÊN REALTIME · Phạm Ngọc Anh · 10.08 tr'),
          document.fonts.load('700 18px "UTM Avo"', 'DOANH THU NHÂN VIÊN REALTIME · -120 tr'),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const DPR = 2;
    const padX = 24;
    const W = 860;
    const innerW = W - padX * 2;
    const bannerTop = 20;
    const bannerH = 92;
    const tblY = bannerTop + bannerH + 14;
    const headH = 40;
    const rowH = 42;
    const tblH = headH + items.length * rowH;
    const H = tblY + tblH + 28;

    const canvas = document.createElement('canvas');
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    const drawRR = (x, y, rw, rh, r) => {
      const rr = Math.min(r, rw / 2, rh / 2);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.arcTo(x + rw, y, x + rw, y + rh, rr);
      ctx.arcTo(x + rw, y + rh, x, y + rh, rr);
      ctx.arcTo(x, y + rh, x, y, rr);
      ctx.arcTo(x, y, x + rw, y, rr);
      ctx.closePath();
    };

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Header Banner Realtime
    const grad = ctx.createLinearGradient(padX, bannerTop, W - padX, bannerTop + bannerH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1e293b');
    grad.addColorStop(1, '#9a3412');
    drawRR(padX, bannerTop, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`⚡ ${d.title}`, padX + 20, bannerTop + 38, innerW - 40);

    const targetSub = stats.storeTargetDay !== null && stats.perStaffTarget !== null
      ? `Target ngày: ${fmtRtRev(stats.storeTargetDay)} / ${stats.configuredCount} NV = ${fmtRtRev(stats.perStaffTarget)}/NV`
      : `${stats.items.length} nhân viên`;
    const subParts = [
      stats.storeInfo.storeCode ? `MÃ ST: ${stats.storeInfo.storeCode}` : '',
      targetSub,
      `Tổng DT: ${fmtRtRev(stats.totalDt)}`,
      `Đạt ≥100%: ${stats.passCount}/${stats.targetedCount} NV`
    ].filter(Boolean).join('  •  ');
    ctx.fillStyle = '#fed7aa';
    ctx.font = `700 13.5px ${FONT}`;
    ctx.fillText(subParts, padX + 20, bannerTop + 69, innerW - 40);

    // Table Card
    ctx.save();
    drawRR(padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(padX, tblY, innerW, headH);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 13.5px ${FONT}`;
    const xRank = padX + 34;
    const xName = padX + 68;
    const xTgt = padX + innerW - 266;
    const xDt = padX + innerW - 142;
    const xHt = padX + innerW - 18;

    ctx.textAlign = 'center';
    ctx.fillText('#', xRank, tblY + 25);
    ctx.textAlign = 'left';
    ctx.fillText('MÃ NV & HỌ TÊN', xName, tblY + 25);
    ctx.textAlign = 'right';
    ctx.fillText('TARGET NGÀY', xTgt, tblY + 25);
    ctx.fillText('DT QUY ĐỔI', xDt, tblY + 25);
    ctx.fillText('% HT NGÀY', xHt, tblY + 25);
    ctx.textAlign = 'left';

    items.forEach((it, idx) => {
      const y = tblY + headH + idx * rowH;
      if (it.dtQd < 0) {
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

      ctx.textAlign = 'center';
      ctx.fillStyle = idx < 3 ? '#b45309' : '#475569';
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(String(idx + 1), xRank, y + 26);

      ctx.textAlign = 'left';
      let nx = xName;
      if (it.code) {
        ctx.font = `700 12.5px ${FONT}`;
        const cw = Math.max(60, Math.ceil(ctx.measureText(it.code).width) + 12);
        drawRR(nx, y + 10, cw, 22, 5);
        ctx.fillStyle = '#eff6ff';
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.textAlign = 'center';
        ctx.fillText(it.code, nx + cw / 2, y + 25);
        ctx.textAlign = 'left';
        nx += cw + 8;
      }
      ctx.fillStyle = it.dtQd < 0 ? '#991b1b' : '#000000';
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(it.name, nx, y + 26, Math.max(120, xTgt - 110 - nx));

      ctx.textAlign = 'right';
      ctx.font = `700 14.5px ${FONT}`;
      ctx.fillStyle = '#1e3a8a';
      ctx.fillText(it.targetQd !== null ? fmtRtRev(it.targetQd) : '—', xTgt, y + 26);

      ctx.fillStyle = it.dtQd < 0 ? '#dc2626' : (it.dtQd === 0 ? '#94a3b8' : '#0f172a');
      ctx.fillText(fmtRtRev(it.dtQd), xDt, y + 26);

      const htCol = it.status === 'pass' ? '#15803d' : (it.status === 'near' ? '#b45309' : (it.status === 'miss' ? '#dc2626' : '#94a3b8'));
      ctx.fillStyle = htCol;
      ctx.fillText(it.htPct !== null ? fmtPct(it.htPct) : '—', xHt, y + 26);
      ctx.textAlign = 'left';
    });

    ctx.restore();
    drawRR(padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Doanh Thu NV Realtime${stats.storeInfo.storeCode ? ` — ST ${stats.storeInfo.storeCode}` : ''}`,
        fileName: 'doanh-thu-nhan-vien-realtime.png',
        dataUrl
      });
    }
  }

  async function analyzeStaffTableCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = typeof opts.ensureTesseract === 'function'
      ? opts.ensureTesseract
      : (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) throw new Error('Chưa sẵn sàng thư viện OCR.');

    nvState.sourceImageUrl = dataUrl || '';
    const geo = detectStaffTableGeometry(srcCanvas);
    const rowCount = geo.rowCenters.length;
    if (rowCount < 1) {
      throw new Error('Không phát hiện được dòng nhân viên trong ảnh.');
    }

    onProgress(`Đã tách ${rowCount} nhân viên • Khởi tạo bộ đọc OCR...`, 16);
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
      if (typeof workerNum.setParameters === 'function') {
        try {
          await workerNum.setParameters({
            tessedit_pageseg_mode: '7',
            tessedit_char_whitelist: '0123456789.,+-% '
          });
        } catch (e) { }
      }

      // 1. Header
      onProgress('Đang đọc tiêu đề & thời điểm báo cáo...', 24);
      const headerCanvas = buildHeaderStripCanvas(srcCanvas, geo.headerBand ? geo.headerBand[0] : Math.round(geo.h * 0.09));
      const headRes = await workerVie.recognize(headerCanvas);
      const headerText = (headRes && headRes.data && headRes.data.text) ? headRes.data.text.trim() : '';

      // 2. Cột 1: Mã NV - Họ tên (chữ xanh)
      onProgress(`Đang đọc tên ${rowCount} nhân viên...`, 36);
      const nameStrip = buildSlotColumnStripCanvas(srcCanvas, 0.036, 0.292, geo.rowCenters, geo.avgPitch, 'blue');
      const nameRes = await workerVie.recognize(nameStrip.canvas);
      const nameSlots = mapOcrResultToSlots(nameRes, rowCount, nameStrip.slotH);

      // 3-6. Quét từng ô số với PSM 7, cắt khít mực và nhận diện dấu âm hình học (chống rớt dấu "-" & lệch số)
      const dumpLines = [];
      const items = [];
      for (let i = 0; i < rowCount; i++) {
        const pctNow = 40 + Math.round(((i + 1) / rowCount) * 54);
        onProgress(`Đang đọc số liệu NV ${i + 1}/${rowCount}...`, pctNow);
        const cy = geo.rowCenters[i];
        const rawName = nameSlots[i] || `Nhân viên ${i + 1}`;
        const sp = splitCodeAndName(rawName);
        const qtyStr = await ocrStaffNumericCell(srcCanvas, 0.300, 0.392, cy, geo.avgPitch, workerNum);
        const dtStr = await ocrStaffNumericCell(srcCanvas, 0.396, 0.515, cy, geo.avgPitch, workerNum);
        const loanStr = await ocrStaffNumericCell(srcCanvas, 0.520, 0.642, cy, geo.avgPitch, workerNum);
        const shareStr = await ocrStaffNumericCell(srcCanvas, 0.646, 0.740, cy, geo.avgPitch, workerNum);

        const qty = parseNum(qtyStr);
        const dtQd = parseNum(dtStr);
        const loanQd = parseNum(loanStr);
        const sharePct = parseNum(shareStr);

        dumpLines.push(`#${i + 1}: ${rawName} | SL=${qtyStr} | DT=${dtStr} | Vay=${loanStr} | %=${shareStr}`);
        items.push({
          code: sp.code,
          name: sp.name || rawName,
          qty: qty !== null ? Math.round(qty) : 0,
          dtQd: dtQd !== null ? dtQd : 0,
          loanQd: loanQd !== null ? loanQd : 0,
          sharePct,
          effTraCham: '—',
          effDtQd: '—'
        });
      }

      nvState.rawOcrDump = `=== HEADER ===\n${headerText}\n\n=== ${rowCount} DÒNG TÁCH Ô ===\n${dumpLines.join('\n')}`;
      const meta = parseHeaderMetadata(headerText, items.length);

      // Khớp danh sách cấu hình (chuẩn hóa Họ tên có dấu, Bộ phận, Target mặc định) + giữ cấu hình Target riêng trước đó
      const prevByKey = new Map();
      if (nvState.data && Array.isArray(nvState.data.items)) {
        nvState.data.items.forEach((p) => {
          if (p.code) prevByKey.set(`c:${normalizeCodeKey(p.code)}`, p);
          if (p.name) prevByKey.set(`n:${stripVn(p.name)}`, p);
        });
      }
      const hasRoster = Boolean(nvState.roster && nvState.roster.members && nvState.roster.members.length > 0);
      const mergedItems = items.map((it) => {
        const ros = hasRoster ? findRosterMatch(it, nvState.roster) : null;
        const code = (ros && ros.code) ? ros.code : it.code;
        const name = (ros && ros.name) ? ros.name : it.name;
        const prev = (code && prevByKey.get(`c:${normalizeCodeKey(code)}`)) || prevByKey.get(`n:${stripVn(name)}`);
        let targetEnabled = null;
        if (prev && typeof prev.targetEnabled === 'boolean') targetEnabled = prev.targetEnabled;
        else if (ros) targetEnabled = Boolean(ros.targetEnabled);
        else if (hasRoster) targetEnabled = false;
        return {
          ...it,
          code,
          name,
          role: ros ? ros.role : '',
          targetEnabled,
          customTarget: prev && prev.customTarget ? prev.customTarget : null
        };
      });

      let finalItems = mergedItems;
      if (opts && opts.mergeWithExisting && nvState.data && Array.isArray(nvState.data.items) && nvState.data.items.length) {
        const byStaffK = new Map();
        const combinedList = [];
        const addItem = (item) => {
          if (!item) return;
          const ck = item.code ? `c:${normalizeCodeKey(item.code)}` : '';
          const nk = item.name ? `n:${stripVn(item.name)}` : '';
          const hitIdx = (ck && byStaffK.has(ck)) ? byStaffK.get(ck) : ((nk && byStaffK.has(nk)) ? byStaffK.get(nk) : -1);
          if (hitIdx !== -1) {
            combinedList[hitIdx] = { ...combinedList[hitIdx], ...item };
            if (ck) byStaffK.set(ck, hitIdx);
            if (nk) byStaffK.set(nk, hitIdx);
          } else {
            const idx = combinedList.length;
            combinedList.push(item);
            if (ck) byStaffK.set(ck, idx);
            if (nk) byStaffK.set(nk, idx);
          }
        };
        nvState.data.items.forEach(addItem);
        mergedItems.forEach(addItem);
        finalItems = combinedList;
      }

      const normalized = normalizeStaffData({
        ...meta,
        subtitle: `Tổng hợp ${finalItems.length} nhân viên`,
        updatedAt: Date.now(),
        sourceMode: 'ocr',
        fallbackStoreTarget: nvState.data ? nvState.data.fallbackStoreTarget : null,
        items: finalItems
      });
      const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
      if (opts && opts.sessionCtx && skMod && typeof skMod.isSessionCurrent === 'function' && !skMod.isSessionCurrent(opts.sessionCtx)) {
        return null;
      }
      nvState.data = normalized;
      nvState.filter = 'all';
      nvState.sortBy = 'dt_desc';
      nvState.search = '';
      render();
      return normalized;
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }
  }

  function setNvProgress(visible, text, pct) {
    const box = document.getElementById('skNvProgressBox');
    const lbl = document.getElementById('skNvProgressLabel');
    const pctEl = document.getElementById('skNvProgressPct');
    const fill = document.getElementById('skNvProgressFill');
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

  async function analyzeStaffImageFile(file) {
    if (!file || nvState.scanning) return;
    const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
    const sessionCtx = (skMod && typeof skMod.getSessionContext === 'function') ? skMod.getSessionContext() : null;
    const stillSameSession = () => !sessionCtx || !sessionCtx.storeCode || !skMod || typeof skMod.isSessionCurrent !== 'function' || skMod.isSessionCurrent(sessionCtx);
    nvState.scanning = true;
    setNvProgress(true, 'Đang nạp ảnh bảng Doanh thu Quy đổi Nhân viên...', 8);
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
      if (!stillSameSession()) {
        setNvProgress(false, '', 0);
        return null;
      }

      const srcCanvas = document.createElement('canvas');
      const maxW = 1600;
      const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
      srcCanvas.width = Math.round(img.naturalWidth * scale);
      srcCanvas.height = Math.round(img.naturalHeight * scale);
      srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

      // Tự nhận diện nếu là ảnh Tỷ Trọng Trả Góp (bảng 2 cột Nhân viên | Tỷ trọng trả chậm %)
      const tgMod = typeof window !== 'undefined' ? window.SucKhoeTraGopModule : null;
      if (tgMod && typeof tgMod.isInstallmentShareTableImage === 'function' && !isStaffRevenueTableImage(srcCanvas) && tgMod.isInstallmentShareTableImage(srcCanvas)) {
        setNvProgress(false, '', 0);
        nvState.scanning = false;
        return await tgMod.analyzeInstallmentImageFile(file);
      }

      // Tự nhận diện nếu người dùng dán ảnh Bảng Thi Đua Nhân Viên (mở rộng chi tiết NV hoặc bảng lưới 5–6 cột) -> đưa vào khay nhiều ảnh Thi đua NV
      const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
      const tdnvGeom = (tdnvMod && typeof tdnvMod.detectStaffContestGeometry === 'function')
        ? tdnvMod.detectStaffContestGeometry(srcCanvas)
        : null;
      const isBorderedContest = Boolean(tdnvGeom && (tdnvGeom.layout === 'bordered_6col' || tdnvGeom.layout === 'bordered_5col' || tdnvGeom.layout === 'matrix_staff' || tdnvGeom.layout === 'matrix_pct_staff'));
      const isContestImg = Boolean(
        tdnvMod && (
          (typeof tdnvMod.isStaffContestImage === 'function' && tdnvMod.isStaffContestImage(srcCanvas)) ||
          (isBorderedContest && !isStaffRevenueTableImage(srcCanvas))
        )
      );
      if (isContestImg) {
        setNvProgress(false, '', 0);
        nvState.scanning = false;
        if (typeof tdnvMod.enqueueImageFiles === 'function') {
          await tdnvMod.enqueueImageFiles([file], 'Ảnh dán');
          return null;
        }
        return await tdnvMod.analyzeStaffContestFile(file);
      }

      const parsed = await analyzeStaffTableCanvas(srcCanvas, dataUrl, {
        sessionCtx,
        onProgress: (msg, pct) => setNvProgress(true, msg, pct)
      });
      setNvProgress(false, '', 100);
      if (!parsed || !stillSameSession()) return null;
      if (skMod && typeof skMod.syncNow === 'function') {
        await skMod.syncNow(['staffHealth'], sessionCtx ? sessionCtx.storeCode : undefined);
      }
      showToastMsg(`Phân tích xong Doanh thu QĐ Nhân viên (${parsed.items.length} NV) & đã đồng bộ!`, 'success');
      return parsed;
    } catch (err) {
      setNvProgress(false, '', 0);
      showToastMsg('Lỗi phân tích ảnh bảng NV: ' + (err && err.message ? err.message : err), 'error');
      return null;
    } finally {
      nvState.scanning = false;
    }
  }

  // ---------------- DỰNG DASHBOARD DOANH THU QUY ĐỔI NHÂN VIÊN ----------------
  function updateTabBadgeCount() {
    const badge = document.getElementById('skTabStaffCount');
    if (badge) {
      let cnt = 0;
      if (nvState.data && Array.isArray(nvState.data.items) && nvState.data.items.length) {
        const st = computeStaffAnalytics(nvState.data);
        cnt = st.totalStaff;
      }
      if (cnt > 0) {
        badge.textContent = String(cnt);
        badge.style.display = 'inline-flex';
      } else {
        badge.textContent = '0';
        badge.style.display = 'none';
      }
    }
    const rosBadge = document.getElementById('skNvRosterBtnBadge');
    if (rosBadge) {
      const rCnt = (nvState.roster && Array.isArray(nvState.roster.members)) ? nvState.roster.members.length : 0;
      if (rCnt > 0) {
        rosBadge.textContent = String(rCnt);
        rosBadge.style.display = 'inline-flex';
      } else {
        rosBadge.textContent = '0';
        rosBadge.style.display = 'none';
      }
    }
    if (window.SucKhoeModule && typeof window.SucKhoeModule.updateStaffSectionBar === 'function') {
      window.SucKhoeModule.updateStaffSectionBar();
    }
  }

  function getDisplayRows(stats) {
    const items = (stats && Array.isArray(stats.items)) ? stats.items.map((it, idx) => ({ ...it, dispIdx: idx })) : [];
    const byDt = [...items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const rankMap = new Map();
    byDt.forEach((it, i) => rankMap.set(it.dispIdx, i + 1));

    let list = items.map((it) => ({ ...it, rank: rankMap.get(it.dispIdx) || (it.dispIdx + 1) }));
    if (nvState.filter === 'pass') {
      list = list.filter((it) => it.targetStatus === 'pass');
    } else if (nvState.filter === 'near') {
      list = list.filter((it) => it.targetStatus === 'near');
    } else if (nvState.filter === 'miss') {
      list = list.filter((it) => it.targetStatus === 'miss');
    } else if (nvState.filter === 'none') {
      list = list.filter((it) => it.targetStatus === 'none');
    }

    const q = stripVn(nvState.search || '').trim();
    if (q) {
      list = list.filter((it) => stripVn(`${it.code} ${it.name} ${it.role || ''}`).includes(q));
    }

    if (nvState.sortBy === 'dt_desc') list.sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    else if (nvState.sortBy === 'ht_desc') list.sort((a, b) => (b.htTargetPct ?? -9999) - (a.htTargetPct ?? -9999));
    else if (nvState.sortBy === 'ht_asc') list.sort((a, b) => (a.htTargetPct ?? 99999) - (b.htTargetPct ?? 99999));
    else if (nvState.sortBy === 'target_desc') list.sort((a, b) => (b.targetQd ?? -1) - (a.targetQd ?? -1));
    return list;
  }

  function render() {
    updateTabBadgeCount();
    const uploadCard = document.getElementById('skNvUploadCard');
    const emptyEl = document.getElementById('skNvEmptyState');
    const host = document.getElementById('skNvDashboardHost');
    if (!host) return;

    if (!nvState.data || !nvState.data.items.length) {
      const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
      const hasContestData = Boolean(tdnvMod && typeof tdnvMod.getData === 'function' && tdnvMod.getData() && tdnvMod.getData().programs && tdnvMod.getData().programs.length);
      const tgMod = typeof window !== 'undefined' ? window.SucKhoeTraGopModule : null;
      const hasTgData = Boolean(tgMod && typeof tgMod.getData === 'function' && tgMod.getData() && tgMod.getData().items && tgMod.getData().items.length);
      if (uploadCard) uploadCard.classList.toggle('is-compact', hasContestData || hasTgData);
      if (emptyEl) emptyEl.style.display = 'flex';
      host.classList.remove('is-visible');
      host.innerHTML = '';
      if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
        window.SucKhoeTongHopNhanVienModule.render();
      }
      return;
    }

    if (uploadCard) uploadCard.classList.add('is-compact');
    if (emptyEl) emptyEl.style.display = 'none';
    host.classList.add('is-visible');

    const d = nvState.data;
    const stats = computeStaffAnalytics(d);
    const rows = getDisplayRows(stats);
    const storeCode = stats.storeInfo.storeCode || '';

    const passBarPct = stats.totalStaff ? ((stats.passCount / stats.totalStaff) * 100).toFixed(1) : '0';
    const nearBarPct = stats.totalStaff ? ((stats.nearCount / stats.totalStaff) * 100).toFixed(1) : '0';
    const missBarPct = stats.totalStaff ? ((stats.missCount / stats.totalStaff) * 100).toFixed(1) : '0';
    const noneBarPct = stats.totalStaff ? ((stats.noneCount / stats.totalStaff) * 100).toFixed(1) : '0';

    const rowsHtml = rows.map((it) => {
      const rankCls = it.rank === 1 ? 'is-top1' : (it.rank === 2 ? 'is-top2' : (it.rank === 3 ? 'is-top3' : ''));
      const rankTxt = it.rank === 1 ? '🥇 1' : (it.rank === 2 ? '🥈 2' : (it.rank === 3 ? '🥉 3' : `#${it.rank}`));
      const isNeg = (it.dtQd || 0) < 0;
      const isZero = (it.dtQd || 0) === 0;
      const barTone = it.targetStatus === 'pass'
        ? 'is-pass'
        : (it.targetStatus === 'near' ? 'is-near' : (it.targetStatus === 'miss' ? 'is-miss' : ((it.dtQd || 0) > 0 ? 'is-near' : 'is-miss')));
      const barW = (it.dtQd || 0) > 0
        ? Math.min(100, Math.max(4, ((it.dtQd || 0) / stats.maxDt) * 100))
        : 0;

      const dtClass = isNeg ? 'sk-nv-neg' : (isZero ? 'sk-td-gap-muted' : '');
      const targetHtml = it.targetQd !== null
        ? `${fmtRev(it.targetQd)}${it.isCustomTarget ? `<span class="sk-nv-custom-tag" title="Target QĐ chỉnh riêng">Riêng</span>` : ''}`
        : `<span class="sk-td-gap-muted">—</span>`;
      const htTone = it.targetStatus === 'pass'
        ? 'is-pass'
        : (it.targetStatus === 'near' ? 'is-near' : (it.targetStatus === 'miss' ? 'is-miss' : 'is-none'));
      const htTooltip = it.htTargetPct !== null
        ? `DT QĐ dự kiến cuối tháng: ${fmtRev(it.dtQdProjected)} • Lũy kế: ${fmtPct(it.cumHtPct)} (${stats.projInfo.label})`
        : '';
      const htHtml = it.htTargetPct !== null
        ? `<span class="sk-nv-ht-pill ${htTone}" title="${esc(htTooltip)}">${fmtPct(it.htTargetPct)}</span>`
        : `<span class="sk-nv-ht-pill is-none">—</span>`;

      const roleChipHtml = (stats.hasRoster && !it.inRoster)
        ? `<span class="sk-nv-role-chip is-outside">Ngoài DS</span>`
        : '';
      const remTxt = fmtRemainingRev(it.dtQd, it.targetQd);

      return `
        <tr class="${isNeg ? 'is-neg-row' : ''}">
          <td class="sk-nv-td-rank"><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-td-col-name sk-nv-td-name">
            <div class="sk-td-prog-cell">
              <span class="sk-nv-rank-badge sk-nv-rank-mob ${rankCls}">${rankTxt}</span>
              <span class="sk-nv-meta-pills">
                ${it.code ? `<span class="sk-nv-code-pill">${esc(it.code)}</span>` : `<span class="sk-td-dot ${barTone}"></span>`}
                ${roleChipHtml}
              </span>
              <span class="sk-td-prog-name">${esc(it.name)}</span>
            </div>
          </td>
          <td class="sk-td-num sk-nv-td-target" data-label="Target QĐ">${targetHtml}</td>
          <td class="sk-td-num sk-nv-td-dt ${dtClass}" data-label="Doanh thu QĐ">${fmtRev(it.dtQd)}</td>
          <td class="sk-td-num sk-nv-td-ht" data-label="% HT Dự kiến">${htHtml}</td>
          <td class="sk-td-num sk-nv-td-rem${remTxt ? ' is-neg' : ''}" data-label="Còn lại">${esc(remTxt)}</td>
        </tr>`;
    }).join('');

    const targetPerVal = stats.autoTargetPerStaff !== null
      ? fmtRev(stats.autoTargetPerStaff)
      : (stats.avgEnabledTarget !== null ? `TB ${fmtRev(stats.avgEnabledTarget)}` : 'Chưa có');
    const targetPerSub = stats.targetSource === 'store'
      ? `${stats.enabledCount}/${stats.totalStaff} NV nhận Target • Từ Sức Khoẻ ST${stats.fixedCount > 0 ? ` (${stats.fixedCount} riêng)` : ''}`
      : (stats.targetSource === 'fallback'
        ? `${stats.enabledCount}/${stats.totalStaff} NV nhận Target • Target nhập tay`
        : 'Tải KPI Sức Khoẻ ST hoặc nhấn Phân bổ');

    const dtCardTone = stats.storeProjPct !== null
      ? (stats.storeProjPct >= 100 ? 'is-pass' : (stats.storeProjPct >= 80 ? 'is-near' : 'is-miss'))
      : 'is-pass';
    const dtCardSub = stats.effectiveStoreTarget !== null
      ? `Target ST${stats.storeInfo.isAdjusted ? ' (đã chỉnh)' : ''}: ${fmtRev(stats.effectiveStoreTarget)} • Dự kiến ${fmtRev(stats.totalDtProjected)} (${fmtPct(stats.storeProjPct)})`
      : `Dự kiến tháng: ${fmtRev(stats.totalDtProjected)} • TB (${stats.activeCount} NV): ${fmtRev(stats.avgPerActive)}`;

    const htCardTone = stats.targetedCount > 0
      ? (stats.passCount >= Math.ceil(stats.targetedCount * 0.5) ? 'is-pass' : 'is-near')
      : '';
    const htCardVal = stats.targetedCount > 0 ? `${stats.passCount} / ${stats.targetedCount} NV` : '—';
    const htCardSub = stats.targetedCount > 0
      ? `${fmtPct(stats.passRate)} đạt DK • ${stats.nearCount} cận đích • ${stats.missCount} < 80%`
      : 'Cần có Target DT siêu thị để tính % HT dự kiến';

    const linkBannerHtml = stats.targetSource === 'store'
      ? `<div class="sk-nv-target-link-banner">
          <div>
            🔗 <strong>Target QĐ đang lấy trực tiếp từ tab Sức Khoẻ Siêu Thị:</strong>
            <strong>${fmtRev(stats.effectiveStoreTarget)}</strong>${stats.storeInfo.isAdjusted ? ` (đã điều chỉnh từ ${fmtRev(stats.storeInfo.originalTargetDt)})` : ''}
            • Giao cho <strong>${stats.enabledCount}/${stats.totalStaff} NV</strong>${stats.autoTargetPerStaff !== null ? ` (tự động chia đều <strong>${fmtRev(stats.autoTargetPerStaff)}/NV</strong>)` : ''}${stats.fixedCount > 0 ? ` • ${stats.fixedCount} NV đặt riêng` : ''}.
          </div>
          <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnLinkAlloc">🎯 Chỉnh phân bổ</button>
        </div>`
      : (stats.targetSource === 'fallback'
        ? `<div class="sk-nv-target-link-banner">
            <div>
              🎯 <strong>Đang dùng Target DT nhập tạm:</strong> <strong>${fmtRev(stats.effectiveStoreTarget)}</strong> cho <strong>${stats.enabledCount}/${stats.totalStaff} NV</strong>. Tải ảnh KPI bên tab Sức Khoẻ Siêu Thị để tự động đồng bộ.
            </div>
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnLinkAlloc">🎯 Chỉnh phân bổ</button>
          </div>`
        : `<div class="sk-nv-target-link-banner is-warn">
            <div>
              ⚠️ <strong>Chưa có Target DT từ tab Sức Khoẻ Siêu Thị.</strong> Hãy nạp dữ liệu KPI ở tab Sức Khoẻ Siêu Thị hoặc nhấn <strong>Phân bổ Target NV</strong> để nhập nhanh Target QĐ.
            </div>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-primary" id="skNvBtnLinkAlloc">🎯 Phân bổ Target NV</button>
          </div>`);

    const rosterBarHtml = stats.hasRoster
      ? `<div class="sk-nv-roster-bar${stats.onlyListed ? '' : ' is-showing-all'}" hidden style="display:none;">
          <div>
            ${stats.onlyListed
              ? `✅ <strong>Đang lọc theo danh sách nhân viên siêu thị (${stats.rosterCount} NV):</strong> hiển thị <strong>${stats.totalStaff}/${stats.totalReportStaff} NV</strong>${stats.hiddenOutsideCount > 0 ? ` • đang ẩn <strong>${stats.hiddenOutsideCount} NV</strong> ngoài danh sách (nghỉ việc / vãng lai).` : '.'}`
              : `👁️ <strong>Đang xem đủ tất cả ${stats.totalReportStaff} NV từ báo cáo</strong> (${stats.listedCount} NV thuộc danh sách • ${stats.outsideCount} NV ngoài danh sách).`}
          </div>
          <div class="sk-nv-roster-bar-actions">
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnToggleRosterFilter">
              ${stats.onlyListed ? `👁️ Hiện đủ tất cả (${stats.totalReportStaff})` : `📋 Chỉ hiện DS NV (${stats.listedCount})`}
            </button>
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnBarRoster">⚙️ Cấu hình DS</button>
          </div>
        </div>`
      : '';

    const topHtHtml = stats.topHt.length
      ? stats.topHt.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.htTargetPct)} • ${fmtRev(i.dtQd)} / ${fmtRev(i.targetQd)})`).join(' • ')
      : (stats.top3.length ? stats.top3.map((i) => `<strong>${esc(i.name)}</strong> (${fmtRev(i.dtQd)} • ${fmtPct(i.sharePct)})`).join(' • ') : 'Chưa có dữ liệu xếp hạng.');
    const nearPushHtml = stats.nearPush.length
      ? stats.nearPush.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.htTargetPct)} — thiếu ${fmtRev(Math.max(0, (i.targetQd || 0) - (i.dtQd || 0)))})`).join(' • ')
      : 'Không có nhân sự ở nhóm cận đích 80–99%.';
    const needPushHtml = stats.needPush.length
      ? stats.needPush.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.htTargetPct)} — ${fmtRev(i.dtQd)} / ${fmtRev(i.targetQd)})`).join(' • ')
      : (stats.targetedCount > 0 ? 'Tuyệt vời! Không có nhân sự nhận Target nào dưới 80%.' : 'Chưa có Target QĐ để đánh giá nhóm cần thúc đẩy.');
    const paretoHtml = `Top 5 nhân sự đóng góp <strong>${fmtRev(stats.top5Dt)}</strong> (<strong>${fmtPct(stats.top5Share)}</strong> tổng DT QĐ). Trung bình nhóm bán chính (${stats.activeCount} NV): <strong>${fmtRev(stats.avgPerActive)}/NV</strong>${stats.zeroOrNegStaff.length ? ` • <strong>${stats.zeroOrNegStaff.length} NV</strong> phát sinh 0/âm.` : '.'}`;

    host.innerHTML = `
      <section class="sk-td-card">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">👥 ${/^\s*1\./.test(d.title || '') ? esc(d.title) : `1. ${esc(d.title)}`}</h4>
            <div class="sk-td-sub">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              ${d.capturedAt ? `<span>🕒 Chụp lúc ${esc(d.capturedAt)}</span>` : (d.reportDate ? `<span>📅 ${esc(d.reportDate)}</span>` : '')}
              <span>👤 ${stats.totalStaff} nhân viên (${stats.enabledCount} nhận Target)</span>
              <span title="${esc(stats.projInfo.label)}">📈 ${esc(stats.projInfo.shortLabel)}</span>
              ${d.sourceMode === 'sample' ? `<span>⚡ Dữ liệu mẫu</span>` : ''}
            </div>
          </div>
          <div class="sk-td-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skNvBtnExportPng">📸 Xuất ảnh DT QĐ NV</button>
          </div>
        </div>

        <!-- 4 Ô Tổng Quan Doanh Thu QĐ & Target Nhân Viên (đang ẩn theo yêu cầu) -->
        <div class="sk-td-summary-grid sk-nv-summary-grid" hidden style="display:none;">
          <div class="sk-td-stat ${dtCardTone}">
            <span class="sk-td-stat-lbl">Tổng Doanh Thu QĐ</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${fmtRev(stats.totalDt)}</span>
            <span class="sk-td-stat-sub">${dtCardSub}</span>
          </div>
          <div class="sk-td-stat">
            <span class="sk-td-stat-lbl">Target QĐ / NV</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;color:#1d4ed8;">${targetPerVal}</span>
            <span class="sk-td-stat-sub">${targetPerSub}</span>
          </div>
          <div class="sk-td-stat ${htCardTone}">
            <span class="sk-td-stat-lbl">NV Dự Kiến Đạt ≥ 100%</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${htCardVal}</span>
            <span class="sk-td-stat-sub">${htCardSub}</span>
          </div>
          <div class="sk-td-stat ${stats.zeroOrNegStaff.length > 0 ? 'is-near' : 'is-pass'}">
            <span class="sk-td-stat-lbl">Top 5 Đóng Góp</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${fmtPct(stats.top5Share)}</span>
            <span class="sk-td-stat-sub">${fmtRev(stats.top5Dt)} • ${stats.zeroOrNegStaff.length} NV bằng 0/âm</span>
          </div>
        </div>

        ${rosterBarHtml}
        ${linkBannerHtml}

        <!-- Thanh phân bổ tình trạng hoàn thành Target QĐ -->
        <div class="sk-td-seg-wrap">
          <div class="sk-td-seg-bar">
            <div class="sk-td-seg is-pass" style="width:${passBarPct}%;" title="Đạt ≥ 100% Target: ${stats.passCount} NV"></div>
            <div class="sk-td-seg is-near" style="width:${nearBarPct}%;" title="Cận đích 80–99%: ${stats.nearCount} NV"></div>
            <div class="sk-td-seg is-miss" style="width:${missBarPct}%;" title="Chưa đạt < 80%: ${stats.missCount} NV"></div>
            <div class="sk-td-seg is-muted" style="width:${noneBarPct}%;" title="Không giao Target: ${stats.noneCount} NV"></div>
          </div>
          <div class="sk-td-seg-legend">
            <span class="is-pass">● Đạt ≥ 100%: ${stats.passCount} NV</span>
            <span class="is-near">● Cận đích 80–99%: ${stats.nearCount} NV</span>
            <span class="is-miss">● Chưa đạt &lt; 80%: ${stats.missCount} NV</span>
            ${stats.noneCount > 0 ? `<span class="is-muted">● Không giao Target: ${stats.noneCount} NV</span>` : ''}
          </div>
        </div>

        <!-- Bộ lọc, tìm kiếm & sắp xếp -->
        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${nvState.filter === 'all' ? ' is-active' : ''}" data-nv-filter="all">Tất cả (${stats.totalStaff})</button>
            <button type="button" class="sk-td-pill is-pass${nvState.filter === 'pass' ? ' is-active' : ''}" data-nv-filter="pass">✓ Đạt ≥ 100% (${stats.passCount})</button>
            <button type="button" class="sk-td-pill is-near${nvState.filter === 'near' ? ' is-active' : ''}" data-nv-filter="near">● Cận đích (${stats.nearCount})</button>
            <button type="button" class="sk-td-pill is-miss${nvState.filter === 'miss' ? ' is-active' : ''}" data-nv-filter="miss">✕ Chưa đạt (${stats.missCount})</button>
            ${stats.noneCount > 0 ? `<button type="button" class="sk-td-pill${nvState.filter === 'none' ? ' is-active' : ''}" data-nv-filter="none">— Không giao (${stats.noneCount})</button>` : ''}
          </div>
          <div class="sk-nv-toolbar-right">
            <input type="search" id="skNvSearchInput" class="sk-input sk-ta-search"
              value="${esc(nvState.search)}" placeholder="🔍 Tìm mã NV hoặc tên...">
            <select id="skNvSortSelect" class="sk-td-sort" aria-label="Sắp xếp doanh thu nhân viên">
              <option value="dt_desc"${nvState.sortBy === 'dt_desc' ? ' selected' : ''}>DT QĐ: Cao → Thấp</option>
              <option value="ht_desc"${nvState.sortBy === 'ht_desc' ? ' selected' : ''}>% HT Dự kiến: Cao → Thấp</option>
              <option value="ht_asc"${nvState.sortBy === 'ht_asc' ? ' selected' : ''}>% HT Dự kiến: Thấp → Cao</option>
              <option value="target_desc"${nvState.sortBy === 'target_desc' ? ' selected' : ''}>Target QĐ: Cao → Thấp</option>
              <option value="default"${nvState.sortBy === 'default' ? ' selected' : ''}>Thứ tự gốc</option>
            </select>
          </div>
        </div>

        <!-- Bảng chi tiết Doanh thu Quy đổi & Target QĐ từng nhân viên -->
        <div class="sk-td-table-scroll sk-nv-table-scroll">
          <table class="sk-td-table sk-nv-table">
            <thead>
              <tr>
                <th class="sk-nv-th-rank"><span class="sk-th-desk">HẠNG</span><span class="sk-th-mob">#</span></th>
                <th class="sk-nv-th-name"><span class="sk-th-desk">MÃ NV &amp; HỌ TÊN</span><span class="sk-th-mob">NHÂN VIÊN</span></th>
                <th class="sk-td-num sk-nv-th-target"><span class="sk-th-desk">TARGET QĐ</span><span class="sk-th-mob">TARGET</span></th>
                <th class="sk-td-num sk-nv-th-dt"><span class="sk-th-desk">DOANH THU QĐ</span><span class="sk-th-mob">DT QĐ</span></th>
                <th class="sk-td-num sk-nv-th-ht" title="${esc(stats.projInfo.label)}"><span class="sk-th-desk">% HT DỰ KIẾN</span><span class="sk-th-mob">% HT DK</span></th>
                <th class="sk-td-num sk-nv-th-rem"><span class="sk-th-desk">CÒN LẠI</span><span class="sk-th-mob">CÒN LẠI</span></th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="6" style="text-align:center;padding:24px;color:#64748b;">Không có nhân viên nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>

        <!-- Phân tích nhanh đội ngũ theo Target QĐ (đã ẩn theo yêu cầu) -->
        <div class="sk-insights-list" hidden style="display:none;margin-top:4px;">
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">🏆</span>
            <div class="sk-insight-body"><strong>Top dẫn đầu % HT dự kiến (${esc(stats.projInfo.shortLabel)}):</strong> ${topHtHtml}</div>
          </div>
          <div class="sk-insight-item is-info">
            <span class="sk-insight-ico">⚡</span>
            <div class="sk-insight-body"><strong>Nhóm cận đích 80–99% dự kiến (ưu tiên kéo về đích):</strong> ${nearPushHtml}</div>
          </div>
          <div class="sk-insight-item ${stats.needPush.length ? 'is-risk' : 'is-good'}">
            <span class="sk-insight-ico">🎯</span>
            <div class="sk-insight-body"><strong>Nhóm chưa đạt &lt; 80% dự kiến cần kèm cặp:</strong> ${needPushHtml}</div>
          </div>
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">📊</span>
            <div class="sk-insight-body"><strong>Cơ cấu đóng góp đội ngũ:</strong> ${paretoHtml}</div>
          </div>
        </div>
      </section>`;

    host.querySelectorAll('[data-nv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        nvState.filter = btn.getAttribute('data-nv-filter') || 'all';
        render();
      });
    });
    const sortSel = document.getElementById('skNvSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        nvState.sortBy = sortSel.value || 'dt_desc';
        render();
      });
    }
    const searchInp = document.getElementById('skNvSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        nvState.search = searchInp.value || '';
        const caret = searchInp.selectionStart;
        render();
        const nextInp = document.getElementById('skNvSearchInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }
    const btnDashRos = document.getElementById('skNvDashBtnRoster');
    const btnBarRos = document.getElementById('skNvBtnBarRoster');
    const btnToggleRos = document.getElementById('skNvBtnToggleRosterFilter');
    const btnAlloc = document.getElementById('skNvBtnAllocTarget');
    const btnLinkAlloc = document.getElementById('skNvBtnLinkAlloc');
    const btnPng = document.getElementById('skNvBtnExportPng');
    const btnCopy = document.getElementById('skNvBtnCopyZalo');
    const btnEditAll = document.getElementById('skNvBtnEditAll');
    const btnSrc = document.getElementById('skNvBtnViewSource');
    if (btnDashRos) btnDashRos.addEventListener('click', openRosterModal);
    if (btnBarRos) btnBarRos.addEventListener('click', openRosterModal);
    if (btnToggleRos) {
      btnToggleRos.addEventListener('click', async () => {
        nvState.roster.onlyListed = !nvState.roster.onlyListed;
        nvState.roster.updatedAt = Date.now();
        render();
        if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.render === 'function') {
          window.SucKhoeThiDuaNhanVienModule.render();
        }
        if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.render === 'function') {
          window.SucKhoeTraGopModule.render();
        }
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow(['staffRoster']);
        }
      });
    }
    if (btnAlloc) btnAlloc.addEventListener('click', openTargetAllocModal);
    if (btnLinkAlloc) btnLinkAlloc.addEventListener('click', openTargetAllocModal);
    if (btnPng) btnPng.addEventListener('click', exportStaffPng);
    if (btnCopy) btnCopy.addEventListener('click', copyStaffZalo);
    if (btnEditAll) btnEditAll.addEventListener('click', openEditModal);
    if (btnSrc) btnSrc.addEventListener('click', openSourceModal);
    if (window.SucKhoeTongHopNhanVienModule && typeof window.SucKhoeTongHopNhanVienModule.render === 'function') {
      window.SucKhoeTongHopNhanVienModule.render();
    }
  }

  // ---------------- COPY ZALO & XUẤT ẢNH PNG SẮC NÉT (1600px, XEM TRƯỚC DÁN ZALO) ----------------
  function copyStaffZalo() {
    if (!nvState.data || !nvState.data.items.length) return;
    const d = nvState.data;
    const s = computeStaffAnalytics(d);
    const ranked = [...s.items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const numberedTitle = /^\s*1\./.test(d.title || '') ? d.title : `1. ${d.title}`;
    const lines = [
      `👥 ${numberedTitle}`,
      `📊 Tổng DT QĐ: ${fmtRev(s.totalDt)}${s.effectiveStoreTarget ? ` / Target ST: ${fmtRev(s.effectiveStoreTarget)} (Dự kiến ${fmtPct(s.storeProjPct)} • ${s.projInfo.shortLabel})` : ` (Dự kiến ${fmtRev(s.totalDtProjected)} • ${s.projInfo.shortLabel})`}`,
      s.targetedCount > 0
        ? `🎯 Target QĐ/NV: ${s.autoTargetPerStaff !== null ? fmtRev(s.autoTargetPerStaff) : `TB ${fmtRev(s.avgEnabledTarget)}`} (${s.enabledCount} NV) • Dự kiến đạt ≥100%: ${s.passCount}/${s.targetedCount} NV`
        : `🏆 Top 5 đóng góp: ${fmtRev(s.top5Dt)} (${fmtPct(s.top5Share)})`,
      ``
    ];
    ranked.forEach((it, idx) => {
      const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `${idx + 1}.`));
      const codeStr = it.code ? `${it.code} - ` : '';
      const targetPart = it.targetQd !== null
        ? ` / Target ${fmtRev(it.targetQd)} → ${fmtPct(it.htTargetPct)} DK`
        : '';
      lines.push(`${medal} ${codeStr}${it.name}: ${fmtRev(it.dtQd)}${targetPart}`);
    });
    const txt = lines.join('\n');
    const ok = () => showToastMsg('Đã copy bảng Doanh thu QĐ & Target NV để dán vào Zalo!', 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(txt).then(ok).catch(() => ok());
    } else ok();
  }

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

  async function exportStaffPng() {
    if (!nvState.data || !nvState.data.items.length) return;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        const sample = 'DOANH THU HỢP NHẤT · Nguyễn Thị Nhạn · Đạt 100.0%';
        await Promise.all([
          document.fonts.load('700 14px "UTM Avo"', sample),
          document.fonts.load('700 16.5px "UTM Avo"', sample),
          document.fonts.load('700 19.5px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }
    const d = nvState.data;
    const s = computeStaffAnalytics(d);
    const ranked = [...s.items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const storeCode = s.storeInfo.storeCode || '';

    const DPR = 2;
    const padX = 20;
    const tblPadL = 18;
    const tblPadR = 18;

    // Đo chính xác độ rộng nội dung từng cột để co bảng vừa khít dữ liệu (không còn khoảng trắng thừa)
    const mCanvas = document.createElement('canvas');
    const mctx = mCanvas.getContext('2d');
    const measureW = (txt, font) => {
      mctx.font = font;
      return Math.ceil(mctx.measureText(String(txt || '')).width);
    };

    const headFont = `700 14px ${FONT}`;
    const nameFont = `700 16.5px ${FONT}`;
    const numFont = `700 16.5px ${FONT}`;
    const codeFont = `700 13.5px ${FONT}`;
    const roleFont = `700 12px ${FONT}`;
    const pillFont = `700 15px ${FONT}`;

    let maxRankW = measureW('HẠNG', headFont);
    let maxCodePillW = 0;
    let maxNameContentW = measureW('MÃ NV & HỌ TÊN', headFont);
    let maxTargetW = measureW('TARGET QĐ', headFont);
    let maxDtW = measureW('DOANH THU QĐ', headFont);
    const htHeadW = measureW('% HT DỰ KIẾN', headFont);
    let maxHtValW = measureW('—', pillFont);
    let maxRemW = measureW('CÒN LẠI', headFont);

    ranked.forEach((it) => {
      if (it.code) {
        const cw = measureW(it.code, codeFont) + 14;
        if (cw > maxCodePillW) maxCodePillW = cw;
      }
    });
    const uniformCodePillW = Math.min(maxCodePillW, 78);

    ranked.forEach((it, idx) => {
      const rwRank = measureW(`#${idx + 1}`, numFont);
      if (rwRank > maxRankW) maxRankW = rwRank;

      let rowNameW = 0;
      if (it.code) {
        rowNameW += Math.max(uniformCodePillW, measureW(it.code, codeFont) + 14) + 8;
      }
      const rTxt = (s.hasRoster && !it.inRoster) ? 'Ngoài DS' : '';
      if (rTxt) rowNameW += measureW(rTxt, roleFont) + 14 + 8;
      rowNameW += measureW(it.name, nameFont);
      if (rowNameW > maxNameContentW) maxNameContentW = rowNameW;

      const tTxt = it.targetQd !== null ? `${fmtRev(it.targetQd)}${it.isCustomTarget ? '*' : ''}` : '—';
      const tw = measureW(tTxt, numFont);
      if (tw > maxTargetW) maxTargetW = tw;

      const dw = measureW(fmtRev(it.dtQd), numFont);
      if (dw > maxDtW) maxDtW = dw;

      const htTxt = it.htTargetPct !== null ? fmtPct(it.htTargetPct) : '—';
      const hw = measureW(htTxt, pillFont);
      if (hw > maxHtValW) maxHtValW = hw;

      const remTxt = fmtRemainingRev(it.dtQd, it.targetQd);
      if (remTxt) {
        const remW = measureW(remTxt, numFont);
        if (remW > maxRemW) maxRemW = remW;
      }
    });

    const pillW = Math.max(88, Math.min(132, maxHtValW + 24));
    const colRankW = Math.max(46, maxRankW);
    const colNameW = Math.min(460, maxNameContentW);
    const colTargetW = maxTargetW;
    const colDtW = maxDtW;
    const colHtW = Math.max(pillW, htHeadW);
    const colRemW = Math.max(76, maxRemW);

    const gapRankName = 20;
    const gapNameTarget = 28;
    const gapTargetDt = 24;
    const gapDtHt = 24;
    const gapHtRem = 20;

    const tableW = tblPadL + colRankW + gapRankName + colNameW + gapNameTarget + colTargetW + gapTargetDt + colDtW + gapDtHt + colHtW + gapHtRem + colRemW + tblPadR;
    const W = Math.max(600, tableW + padX * 2);
    const innerW = W - padX * 2;
    const finalColNameW = colNameW + Math.max(0, innerW - tableW);

    const xRank = padX + tblPadL;
    const xRankCenter = xRank + colRankW / 2;
    const xName = xRank + colRankW + gapRankName;
    const xTargetRight = xName + finalColNameW + gapNameTarget + colTargetW;
    const xDtRight = xTargetRight + gapTargetDt + colDtW;
    const xHtRight = xDtRight + gapDtHt + colHtW;
    const xRemRight = xHtRight + gapHtRem + colRemW;

    const wrapWords = (text, font, maxW) => {
      mctx.font = font;
      const words = String(text || '').split(/\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      words.forEach((w) => {
        const test = cur ? `${cur} ${w}` : w;
        if (mctx.measureText(test).width <= maxW || !cur) {
          cur = test;
        } else {
          lines.push(cur);
          cur = w;
        }
      });
      if (cur) lines.push(cur);
      return lines;
    };

    const wrapSegments = (segments, sep, font, maxW) => {
      mctx.font = font;
      const cleanSegs = segments.map((seg) => String(seg || '').trim()).filter(Boolean);
      const lines = [];
      let cur = '';
      cleanSegs.forEach((seg) => {
        const test = cur ? `${cur}${sep}${seg}` : seg;
        if (mctx.measureText(test).width <= maxW) {
          cur = test;
        } else if (!cur) {
          const split = wrapWords(seg, font, maxW);
          lines.push(...split.slice(0, -1));
          cur = split[split.length - 1] || '';
        } else {
          lines.push(cur);
          if (mctx.measureText(seg).width <= maxW) {
            cur = seg;
          } else {
            const split = wrapWords(seg, font, maxW);
            lines.push(...split.slice(0, -1));
            cur = split[split.length - 1] || '';
          }
        }
      });
      if (cur) lines.push(cur);
      return lines;
    };

    const bannerPadX = 22;
    const bannerTextMaxW = innerW - bannerPadX * 2;
    const numberedTitle = /^\s*1\./.test(d.title || '') ? d.title : `1. ${d.title}`;
    const fullTitle = `👥 ${numberedTitle}`;
    let titleFont = `700 19.5px ${FONT}`;
    let titleLines;
    if (measureW(fullTitle, titleFont) <= bannerTextMaxW) {
      titleLines = [fullTitle];
    } else if (measureW(fullTitle, `700 18px ${FONT}`) <= bannerTextMaxW) {
      titleFont = `700 18px ${FONT}`;
      titleLines = [fullTitle];
    } else {
      const titleParts = fullTitle.split(/\s*·\s*/);
      titleLines = titleParts.length > 1
        ? wrapSegments(titleParts, ' · ', titleFont, bannerTextMaxW)
        : wrapWords(fullTitle, titleFont, bannerTextMaxW);
    }

    let subFont = `700 13.5px ${FONT}`;
    const subParts = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      d.capturedAt ? `Chụp lúc ${d.capturedAt}` : (d.reportDate || ''),
      `${s.totalStaff} NV (${s.enabledCount} nhận Target)`,
      s.effectiveStoreTarget ? `Target ST: ${fmtRev(s.effectiveStoreTarget)}` : '',
      s.projInfo ? s.projInfo.shortLabel : ''
    ].filter(Boolean);
    const subJoined = subParts.join('  •  ');
    if (measureW(subJoined, subFont) > bannerTextMaxW && measureW(subJoined, `700 12.5px ${FONT}`) <= bannerTextMaxW) {
      subFont = `700 12.5px ${FONT}`;
    }
    const subLines = wrapSegments(subParts, '  •  ', subFont, bannerTextMaxW);

    const footFont = `700 13.5px ${FONT}`;
    const footMaxW = innerW - 12;
    const topTipSegs = s.topHt.length
      ? s.topHt.map((i, idx) => `${idx === 0 ? '🏆 Top % HT dự kiến: ' : ''}${i.name} (${fmtPct(i.htTargetPct)} • ${fmtRev(i.dtQd)}/${fmtRev(i.targetQd)})`)
      : [`👥 Tổng hợp ${s.totalStaff} nhân sự siêu thị.`];
    const secondTip = s.needPush.length
      ? {
        color: '#dc2626',
        segs: s.needPush.slice(0, 4).map((i, idx) => `${idx === 0 ? '🎯 Cần kèm cặp (< 80% DK): ' : ''}${i.name} (${fmtPct(i.htTargetPct)})`)
      }
      : (s.nearPush.length
        ? {
          color: '#b45309',
          segs: s.nearPush.slice(0, 4).map((i, idx) => `${idx === 0 ? '⚡ Cận đích 80–99% DK: ' : ''}${i.name} (${fmtPct(i.htTargetPct)})`)
        }
        : null);

    const topTipLines = wrapSegments(topTipSegs, '  •  ', footFont, footMaxW);
    const secondTipLines = secondTip ? wrapSegments(secondTip.segs, '  •  ', footFont, footMaxW) : [];

    const rowH = 44;
    const bannerTop = 20;
    const bannerPadTop = 20;
    const titleLineH = 26;
    const subGap = 6;
    const subLineH = 20;
    const bannerPadBot = 16;
    const bannerH = bannerPadTop + titleLines.length * titleLineH + subGap + subLines.length * subLineH + bannerPadBot;
    const headerH = bannerTop + bannerH + 14;
    const tableHeadH = 42;
    const footLineH = 21;
    const footerH = 20 + topTipLines.length * footLineH + (secondTipLines.length ? (6 + secondTipLines.length * footLineH) : 0) + 16;
    const H = headerH + tableHeadH + ranked.length * rowH + footerH;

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

    ctx.fillStyle = '#ffffff';
    ctx.font = titleFont;
    let ty = bannerTop + bannerPadTop + 18;
    titleLines.forEach((ln) => {
      ctx.fillText(ln, padX + bannerPadX, ty);
      ty += titleLineH;
    });
    ctx.fillStyle = '#cbd5e1';
    ctx.font = subFont;
    ty += subGap - 3;
    subLines.forEach((ln) => {
      ctx.fillText(ln, padX + bannerPadX, ty);
      ty += subLineH;
    });

    // Table
    const tblY = headerH;
    const tblH = tableHeadH + ranked.length * rowH;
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
    ctx.fillText('HẠNG', xRankCenter, tblY + 26);
    ctx.textAlign = 'left';
    ctx.fillText('MÃ NV & HỌ TÊN', xName, tblY + 26);
    ctx.textAlign = 'right';
    ctx.fillText('TARGET QĐ', xTargetRight, tblY + 26);
    ctx.fillText('DOANH THU QĐ', xDtRight, tblY + 26);
    ctx.fillText('% HT DỰ KIẾN', xHtRight, tblY + 26);
    ctx.fillText('CÒN LẠI', xRemRight, tblY + 26);
    ctx.textAlign = 'left';

    ranked.forEach((it, idx) => {
      const y = tblY + tableHeadH + idx * rowH;
      if ((it.dtQd || 0) < 0) {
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

      // Mã NV + Bộ phận + Họ tên
      let nx = xName;
      if (it.code) {
        ctx.font = codeFont;
        const cw = Math.max(uniformCodePillW, Math.ceil(ctx.measureText(it.code).width) + 14);
        rrect(ctx, nx, y + 10, cw, 24, 6);
        ctx.fillStyle = '#eff6ff';
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.textAlign = 'center';
        ctx.fillText(it.code, nx + cw / 2, y + 27);
        ctx.textAlign = 'left';
        nx += cw + 8;
      }
      const roleTagTxt = (s.hasRoster && !it.inRoster) ? 'Ngoài DS' : '';
      if (roleTagTxt) {
        ctx.font = roleFont;
        const rw = Math.ceil(ctx.measureText(roleTagTxt).width) + 14;
        rrect(ctx, nx, y + 11, rw, 22, 6);
        ctx.fillStyle = '#fff7ed';
        ctx.fill();
        ctx.fillStyle = '#c2410c';
        ctx.fillText(roleTagTxt, nx + 7, y + 26);
        nx += rw + 8;
      }
      ctx.fillStyle = '#000000';
      ctx.font = nameFont;
      ctx.fillText(it.name, nx, y + 28, Math.max(80, (xName + finalColNameW) - nx));

      // Cột TARGET QĐ
      ctx.textAlign = 'right';
      ctx.font = numFont;
      if (it.targetQd !== null) {
        ctx.fillStyle = it.isCustomTarget ? '#1d4ed8' : '#1e3a8a';
        ctx.fillText(`${fmtRev(it.targetQd)}${it.isCustomTarget ? '*' : ''}`, xTargetRight, y + 28);
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('—', xTargetRight, y + 28);
      }

      // Cột DOANH THU QĐ
      ctx.fillStyle = (it.dtQd || 0) < 0 ? '#dc2626' : ((it.dtQd || 0) === 0 ? '#94a3b8' : '#0f172a');
      ctx.fillText(fmtRev(it.dtQd), xDtRight, y + 28);

      // Pill % HT TARGET QĐ
      const pillH = 26;
      const pillX = xHtRight - pillW;
      const pillY = y + 9;
      const pillBg = it.targetStatus === 'pass'
        ? '#dcfce7'
        : (it.targetStatus === 'near' ? '#fef3c7' : (it.targetStatus === 'miss' ? '#fee2e2' : '#f1f5f9'));
      const pillFg = it.targetStatus === 'pass'
        ? '#15803d'
        : (it.targetStatus === 'near' ? '#b45309' : (it.targetStatus === 'miss' ? '#dc2626' : '#94a3b8'));
      rrect(ctx, pillX, pillY, pillW, pillH, 13);
      ctx.fillStyle = pillBg;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = pillFg;
      ctx.font = pillFont;
      ctx.fillText(it.htTargetPct !== null ? fmtPct(it.htTargetPct) : '—', pillX + pillW / 2, y + 27);

      // Cột CÒN LẠI (âm hiển thị màu đỏ, dương/đạt ẩn)
      const remTxt = fmtRemainingRev(it.dtQd, it.targetQd);
      if (remTxt) {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#dc2626';
        ctx.font = numFont;
        ctx.fillText(remTxt, xRemRight, y + 28);
      }
      ctx.textAlign = 'left';
    });
    ctx.restore();

    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    let fy = tblY + tblH + 24;
    ctx.fillStyle = '#15803d';
    ctx.font = footFont;
    topTipLines.forEach((ln) => {
      ctx.fillText(ln, padX + 6, fy);
      fy += footLineH;
    });

    if (secondTip && secondTipLines.length) {
      fy += 5;
      ctx.fillStyle = secondTip.color;
      ctx.font = footFont;
      secondTipLines.forEach((ln) => {
        ctx.fillText(ln, padX + 6, fy);
        fy += footLineH;
      });
    }

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Doanh Thu & Target QĐ NV${storeCode ? ` — ST ${storeCode}` : ''}`,
        fileName: 'doanh-thu-target-qd-nhan-vien.png',
        dataUrl
      });
    }
  }

  function openSourceModal() {
    const modal = document.getElementById('skSourceModal');
    const imgEl = document.getElementById('skSourceImgEl');
    const rawEl = document.getElementById('skOcrRawText');
    if (!modal) return;
    if (imgEl) imgEl.src = nvState.sourceImageUrl || '';
    if (rawEl) rawEl.textContent = nvState.rawOcrDump || 'Chưa có dữ liệu OCR bảng nhân viên.';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  // ---------------- DÁN EXCEL & MODAL CHỈNH SỬA BẢNG DOANH THU QĐ NV ----------------
  function parsePastedStaffLines(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((line) => {
      let cols = line.includes('\t')
        ? line.split('\t')
        : (line.includes('|') ? line.split('|') : line.split(';'));
      cols = cols.map((c) => c.trim()).filter((c) => c !== '');

      if (cols.length >= 2) {
        const firstLow = stripVn(cols[0]);
        if ((firstLow.includes('nhan vien') || firstLow.includes('ho ten')) && parseNum(cols[1]) === null && parseNum(cols[2]) === null) {
          return;
        }
        // Dạng: [Mã NV | Họ tên | SL | DT QĐ | Khoản vay | % Tỉ trọng] HOẶC [266798 - Giang Như Ý | SL | DT QĐ | Vay | %]
        let code = '';
        let name = '';
        let numStartIdx = 1;
        if (/^\d{3,8}$/.test(cols[0]) && cols.length >= 3 && parseNum(cols[1]) === null) {
          code = cols[0];
          name = cols[1];
          numStartIdx = 2;
        } else {
          const sp = splitCodeAndName(cols[0]);
          code = sp.code;
          name = sp.name;
          numStartIdx = 1;
        }

        const numCols = [];
        for (let i = numStartIdx; i < cols.length; i++) {
          const isPct = /%$/.test(cols[i]);
          const val = parseNum(cols[i]);
          if (val !== null) numCols.push({ val, isPct });
        }
        if (!name && !code) return;
        let qty = 0, dtQd = 0, loanQd = 0, sharePct = null;
        if (numCols.length === 1) {
          dtQd = numCols[0].val;
        } else if (numCols.length >= 2) {
          qty = Math.round(numCols[0].val);
          dtQd = numCols[1].val;
          if (numCols[2] && !numCols[2].isPct) loanQd = numCols[2].val;
          else if (numCols[2] && numCols[2].isPct) sharePct = numCols[2].val;
          if (numCols[3]) sharePct = numCols[3].val;
        }
        out.push({ code, name, qty, dtQd, loanQd, sharePct });
      }
    });
    return out;
  }

  function renderEditRows() {
    const listEl = document.getElementById('skNvEditRows');
    if (!listEl) return;
    listEl.innerHTML = nvState.editDraftItems.map((it, idx) => `
      <div class="sk-nv-ed-row" data-nv-ed-idx="${idx}">
        <input type="text" class="sk-input" data-nv-f="code" value="${esc(it.code)}" placeholder="Mã NV">
        <input type="text" class="sk-input" data-nv-f="name" value="${esc(it.name)}" placeholder="Họ tên nhân viên">
        <input type="text" inputmode="numeric" class="sk-input" data-nv-f="qty" value="${it.qty ?? ''}" placeholder="SL">
        <input type="text" inputmode="decimal" class="sk-input" data-nv-f="dtQd" value="${it.dtQd ?? ''}" placeholder="DT QĐ (tr)">
        <input type="text" inputmode="decimal" class="sk-input" data-nv-f="loanQd" value="${it.loanQd ?? 0}" placeholder="Vay QĐ">
        <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" data-nv-ed-del="${idx}" title="Xóa dòng">✕</button>
      </div>`).join('');

    listEl.querySelectorAll('[data-nv-ed-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        collectEditDraftFromDom();
        const i = Number(btn.getAttribute('data-nv-ed-del'));
        nvState.editDraftItems.splice(i, 1);
        renderEditRows();
      });
    });
  }

  function collectEditDraftFromDom() {
    const rows = document.querySelectorAll('#skNvEditRows .sk-nv-ed-row');
    if (!rows.length) return;
    const prev = nvState.editDraftItems || [];
    const out = [];
    rows.forEach((row, idx) => {
      const orig = prev[idx] || {};
      out.push({
        code: String(row.querySelector('[data-nv-f="code"]').value || '').trim(),
        name: String(row.querySelector('[data-nv-f="name"]').value || '').trim(),
        qty: parseNum(row.querySelector('[data-nv-f="qty"]').value),
        dtQd: parseNum(row.querySelector('[data-nv-f="dtQd"]').value),
        loanQd: parseNum(row.querySelector('[data-nv-f="loanQd"]').value),
        targetEnabled: typeof orig.targetEnabled === 'boolean' ? orig.targetEnabled : null,
        customTarget: orig.customTarget || null
      });
    });
    nvState.editDraftItems = out;
  }

  function openEditModal() {
    const modal = document.getElementById('skStaffEditModal');
    if (!modal) return;
    const d = nvState.data;
    const tIn = document.getElementById('skNvEdTitle');
    const dtIn = document.getElementById('skNvEdDate');
    const pasteEl = document.getElementById('skNvPasteArea');
    if (tIn) tIn.value = (d && d.title) || 'DOANH THU HỢP NHẤT · NHÂN VIÊN · DT QUY ĐỔI';
    if (dtIn) dtIn.value = (d && (d.capturedAt || d.reportDate)) || `Tới ${new Date().toLocaleDateString('vi-VN')}`;
    if (pasteEl) pasteEl.value = '';
    nvState.editDraftItems = (d && d.items.length)
      ? d.items.map((x) => ({ ...x }))
      : [{ code: '', name: '', qty: '', dtQd: '', loanQd: 0 }];
    renderEditRows();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeEditModal() {
    const modal = document.getElementById('skStaffEditModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitEditModal() {
    collectEditDraftFromDom();
    const title = String((document.getElementById('skNvEdTitle') || {}).value || 'DOANH THU HỢP NHẤT · NHÂN VIÊN · DT QUY ĐỔI').trim();
    const dateTxt = String((document.getElementById('skNvEdDate') || {}).value || '').trim();
    const next = normalizeStaffData({
      title,
      reportDate: dateTxt,
      capturedAt: /\d{1,2}:\d{2}/.test(dateTxt) ? dateTxt : '',
      updatedAt: Date.now(),
      sourceMode: 'edited',
      fallbackStoreTarget: nvState.data ? nvState.data.fallbackStoreTarget : null,
      items: nvState.editDraftItems
    });
    if (!next) {
      showToastMsg('Vui lòng nhập ít nhất 1 nhân viên có họ tên hợp lệ.', 'error');
      return;
    }
    nvState.data = next;
    render();
    closeEditModal();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      await window.SucKhoeModule.syncNow(['staffHealth']);
    }
    showToastMsg(`Đã lưu & đồng bộ bảng Doanh thu QĐ Nhân viên (${next.items.length} NV)!`, 'success');
  }

  // ---------------- MODAL PHÂN BỔ TARGET QĐ NHÂN VIÊN (LIÊN KẾT TAB 1 SỨC KHOẺ ST) ----------------
  function getAllocEffectiveTarget() {
    const storeInfo = getStoreTargetInfo();
    if (storeInfo.targetDt !== null) return storeInfo.targetDt;
    return (nvState.allocFallbackTarget !== null && nvState.allocFallbackTarget > 0)
      ? Math.round(nvState.allocFallbackTarget)
      : null;
  }

  function refreshTargetAllocLiveUi(skipFullRowsRebuild = false) {
    const storeInfo = getStoreTargetInfo();
    const projInfo = resolveProjectionInfo(nvState.data, storeInfo);
    const effTarget = getAllocEffectiveTarget();
    const alloc = resolveTargetAllocations(nvState.allocDraftItems, effTarget, projInfo);

    const summaryBox = document.getElementById('skNvAllocSummaryBox');
    if (summaryBox) {
      const storeValTxt = effTarget !== null ? fmtRev(effTarget) : 'Chưa có';
      const storeSubTxt = storeInfo.targetDt !== null
        ? (storeInfo.isAdjusted ? `Đồng bộ Tab 1 (gốc ${fmtRev(storeInfo.originalTargetDt)})` : 'Đồng bộ tự động từ Tab 1')
        : (nvState.allocFallbackTarget ? 'Đang dùng Target nhập tạm' : 'Chưa có KPI ở Tab 1');
      const autoValTxt = alloc.autoTargetPerStaff !== null
        ? `${fmtRev(alloc.autoTargetPerStaff)} / NV`
        : (alloc.avgEnabledTarget !== null ? `TB ${fmtRev(alloc.avgEnabledTarget)}` : '—');
      summaryBox.innerHTML = `
        <div class="sk-nv-alloc-stat is-primary">
          <span class="sk-nv-alloc-stat-lbl">Target DT Siêu Thị</span>
          <span class="sk-nv-alloc-stat-val">${storeValTxt}</span>
          <span class="sk-nv-alloc-stat-sub">${storeSubTxt}</span>
        </div>
        <div class="sk-nv-alloc-stat is-blue">
          <span class="sk-nv-alloc-stat-lbl">Số NV Nhận Target</span>
          <span class="sk-nv-alloc-stat-val">${alloc.enabledCount} / ${nvState.allocDraftItems.length} NV</span>
          <span class="sk-nv-alloc-stat-sub">${alloc.autoCount} chia đều • ${alloc.fixedCount} đặt riêng</span>
        </div>
        <div class="sk-nv-alloc-stat">
          <span class="sk-nv-alloc-stat-lbl">Mức Chia Đều Còn Lại</span>
          <span class="sk-nv-alloc-stat-val">${autoValTxt}</span>
          <span class="sk-nv-alloc-stat-sub">${alloc.fixedSum > 0 ? `Đã đặt riêng: ${fmtRev(alloc.fixedSum)}` : 'Tất cả nhận đều theo Target ST'}</span>
        </div>`;
    }

    const fbWrap = document.getElementById('skNvAllocFallbackWrap');
    const fbPrev = document.getElementById('skNvAllocFallbackPreview');
    if (fbWrap) fbWrap.style.display = storeInfo.targetDt !== null ? 'none' : 'flex';
    if (fbPrev) fbPrev.textContent = nvState.allocFallbackTarget ? `= ${fmtRev(nvState.allocFallbackTarget)}` : '';

    const balEl = document.getElementById('skNvAllocBalancePill');
    if (balEl) {
      balEl.className = 'sk-nv-alloc-balance';
      if (effTarget === null) {
        balEl.textContent = alloc.totalAllocated > 0
          ? `Tổng Target đặt riêng: ${fmtRev(alloc.totalAllocated)}`
          : 'Chưa có Target DT siêu thị';
        balEl.classList.add('is-warn');
      } else if (Math.abs(alloc.diffVsStore || 0) <= Math.max(5, alloc.enabledCount)) {
        balEl.textContent = `✓ Tổng giao: ${fmtRev(alloc.totalAllocated)} (Khớp Target ST ${fmtRev(effTarget)})`;
      } else if ((alloc.diffVsStore || 0) > 0) {
        balEl.textContent = `⚠️ Tổng giao ${fmtRev(alloc.totalAllocated)} vượt Target ST +${fmtRev(alloc.diffVsStore)}`;
        balEl.classList.add('is-warn');
      } else {
        balEl.textContent = `⚠️ Tổng giao ${fmtRev(alloc.totalAllocated)} còn thiếu ${fmtRev(Math.abs(alloc.diffVsStore))} so với Target ST`;
        balEl.classList.add('is-bad');
      }
    }

    const tbody = document.getElementById('skNvAllocRows');
    if (!tbody) return;

    if (skipFullRowsRebuild) {
      // Cập nhật tại chỗ để không làm mất focus ô đang gõ
      alloc.resolvedItems.forEach((it, idx) => {
        const tr = tbody.querySelector(`tr[data-alloc-idx="${idx}"]`);
        if (!tr) return;
        tr.classList.toggle('is-excluded', !it.targetEnabled);
        tr.classList.toggle('is-row-changed', Boolean(it.targetEnabled && it.isCustomTarget));
        const inp = tr.querySelector('.sk-nv-alloc-inp');
        if (inp) {
          inp.disabled = !it.targetEnabled;
          inp.classList.toggle('is-modified', Boolean(it.targetEnabled && it.isCustomTarget));
          inp.placeholder = !it.targetEnabled
            ? '—'
            : (alloc.autoTargetPerStaff !== null ? `${alloc.autoTargetPerStaff}` : 'Nhập');
        }
        const htCell = tr.querySelector('[data-alloc-ht]');
        if (htCell) {
          const htTone = it.targetStatus === 'pass' ? 'is-pass' : (it.targetStatus === 'near' ? 'is-near' : (it.targetStatus === 'miss' ? 'is-miss' : 'is-none'));
          htCell.innerHTML = it.htTargetPct !== null
            ? `<span class="sk-nv-ht-pill ${htTone}">${fmtPct(it.htTargetPct)}</span>`
            : `<span class="sk-nv-ht-pill is-none">—</span>`;
        }
      });
      return;
    }

    const q = stripVn(nvState.allocSearch || '').trim();
    const rowsHtml = alloc.resolvedItems.map((it, idx) => {
      if (q && !stripVn(`${it.code} ${it.name}`).includes(q)) return '';
      const htTone = it.targetStatus === 'pass' ? 'is-pass' : (it.targetStatus === 'near' ? 'is-near' : (it.targetStatus === 'miss' ? 'is-miss' : 'is-none'));
      const ph = !it.targetEnabled
        ? '—'
        : (alloc.autoTargetPerStaff !== null ? `${alloc.autoTargetPerStaff}` : 'Nhập');
      return `
        <tr data-alloc-idx="${idx}" class="${!it.targetEnabled ? 'is-excluded' : (it.isCustomTarget ? 'is-row-changed' : '')}">
          <td style="text-align:center;">
            <input type="checkbox" class="sk-nv-alloc-chk" data-alloc-chk="${idx}" ${it.targetEnabled ? 'checked' : ''} aria-label="Giao Target cho ${esc(it.name)}">
          </td>
          <td>
            <div class="sk-td-prog-cell">
              ${it.code ? `<span class="sk-nv-code-pill">${esc(it.code)}</span>` : ''}
              <span class="sk-td-prog-name">${esc(it.name)}</span>
            </div>
          </td>
          <td class="sk-td-num">${fmtRev(it.dtQd)}</td>
          <td class="sk-td-num">
            <input type="text" inputmode="numeric" class="sk-input sk-nv-alloc-inp${it.targetEnabled && it.isCustomTarget ? ' is-modified' : ''}"
              data-alloc-inp="${idx}"
              value="${it.customTarget !== null && it.customTarget > 0 ? it.customTarget : ''}"
              placeholder="${esc(ph)}"
              ${!it.targetEnabled ? 'disabled' : ''}>
          </td>
          <td class="sk-td-num" data-alloc-ht="${idx}">
            ${it.htTargetPct !== null ? `<span class="sk-nv-ht-pill ${htTone}">${fmtPct(it.htTargetPct)}</span>` : `<span class="sk-nv-ht-pill is-none">—</span>`}
          </td>
        </tr>`;
    }).join('');

    tbody.innerHTML = rowsHtml || `<tr><td colspan="5" style="text-align:center;padding:18px;color:#64748b;">Không tìm thấy nhân viên nào khớp từ khóa.</td></tr>`;

    tbody.querySelectorAll('[data-alloc-chk]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const i = Number(chk.getAttribute('data-alloc-chk'));
        if (!nvState.allocDraftItems[i]) return;
        nvState.allocDraftItems[i].targetEnabled = Boolean(chk.checked);
        refreshTargetAllocLiveUi(true);
      });
    });

    tbody.querySelectorAll('[data-alloc-inp]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = Number(inp.getAttribute('data-alloc-inp'));
        if (!nvState.allocDraftItems[i]) return;
        const val = parseNum(inp.value);
        nvState.allocDraftItems[i].customTarget = (val !== null && val > 0) ? Math.round(val) : null;
        refreshTargetAllocLiveUi(true);
      });
    });
  }

  function openTargetAllocModal() {
    if (!nvState.data || !nvState.data.items.length) {
      showToastMsg('Chưa có danh sách nhân viên để phân bổ Target QĐ.', 'error');
      return;
    }
    const modal = document.getElementById('skStaffTargetModal');
    if (!modal) return;
    const stats = computeStaffAnalytics(nvState.data);
    nvState.allocDraftItems = stats.items.map((x) => ({
      ...x,
      origIdx: x.origIdx,
      targetEnabled: x.targetEnabled !== false,
      customTarget: x.customTarget || null
    }));
    nvState.allocFallbackTarget = nvState.data.fallbackStoreTarget || null;
    nvState.allocSearch = '';

    const searchEl = document.getElementById('skNvAllocSearch');
    const fbInp = document.getElementById('skNvAllocFallbackInput');
    if (searchEl) searchEl.value = '';
    if (fbInp) fbInp.value = nvState.allocFallbackTarget ? String(nvState.allocFallbackTarget) : '';

    refreshTargetAllocLiveUi(false);
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeTargetAllocModal() {
    const modal = document.getElementById('skStaffTargetModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitTargetAllocModal() {
    if (!nvState.data || !nvState.allocDraftItems.length) return;
    const nextItems = nvState.data.items.map((x) => ({ ...x }));
    nvState.allocDraftItems.forEach((draft) => {
      if (typeof draft.origIdx === 'number' && nextItems[draft.origIdx]) {
        nextItems[draft.origIdx].targetEnabled = Boolean(draft.targetEnabled);
        nextItems[draft.origIdx].customTarget = (draft.customTarget !== null && draft.customTarget > 0)
          ? Math.round(draft.customTarget)
          : null;
      }
    });
    nvState.data = normalizeStaffData({
      ...nvState.data,
      updatedAt: Date.now(),
      fallbackStoreTarget: nvState.allocFallbackTarget,
      items: nextItems
    });
    render();
    closeTargetAllocModal();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      await window.SucKhoeModule.syncNow(['staffHealth']);
    }
    const stats = computeStaffAnalytics(nvState.data);
    showToastMsg(`Đã lưu & đồng bộ Target QĐ cho ${stats.enabledCount}/${stats.totalStaff} nhân viên!`, 'success');
  }

  // ---------------- MODAL CẤU HÌNH DANH SÁCH NHÂN VIÊN SIÊU THỊ ----------------
  function parsePastedRosterLines(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((line) => {
      let cols = line.includes('\t')
        ? line.split('\t')
        : (line.includes('|') ? line.split('|') : line.split(';'));
      cols = cols.map((c) => c.trim()).filter((c) => c !== '');
      if (!cols.length) return;
      const firstLow = stripVn(cols[0]);
      if ((firstLow.includes('ma nv') || firstLow.includes('nhan vien') || firstLow.includes('ho ten')) && !/\d{3,}/.test(cols[0])) {
        return;
      }
      let code = '';
      let name = '';
      let role = 'TVBH';
      if (/^\d{3,8}$/.test(cols[0]) && cols.length >= 2) {
        code = cols[0];
        name = cols[1];
        if (cols[2]) role = normalizeRoleLabel(cols[2]);
      } else {
        const sp = splitCodeAndName(cols[0]);
        code = sp.code;
        name = sp.name;
        if (cols[1] && !/^-?\d+([.,]\d+)?%?$/.test(cols[1])) role = normalizeRoleLabel(cols[1]);
      }
      if (!name && !code) return;
      out.push({ code, name, role, targetEnabled: role !== 'PG' });
    });
    return out;
  }

  function collectRosterDraftFromDom() {
    const rows = document.querySelectorAll('#skNvRosRows .sk-nv-ros-row');
    if (!rows.length) return;
    rows.forEach((row) => {
      const idx = Number(row.getAttribute('data-ros-idx'));
      if (!Number.isFinite(idx) || !nvState.rosterDraftMembers[idx]) return;
      const codeEl = row.querySelector('[data-ros-f="code"]');
      const nameEl = row.querySelector('[data-ros-f="name"]');
      const roleEl = row.querySelector('[data-ros-f="role"]');
      const tgtEl = row.querySelector('[data-ros-f="target"]');
      nvState.rosterDraftMembers[idx] = {
        code: String(codeEl ? codeEl.value : '').trim(),
        name: String(nameEl ? nameEl.value : '').trim(),
        role: normalizeRoleLabel(roleEl ? roleEl.value : 'TVBH'),
        targetEnabled: Boolean(tgtEl ? tgtEl.checked : true)
      };
    });
  }

  function updateRosterModalStats() {
    const valid = nvState.rosterDraftMembers.filter((m) => (m.name || '').trim() || (m.code || '').trim());
    const tgtCnt = valid.filter((m) => m.targetEnabled !== false).length;
    const stEl = document.getElementById('skNvRosStatsLabel');
    const footEl = document.getElementById('skNvRosFootSummary');
    if (stEl) stEl.textContent = `${valid.length} nhân viên`;
    if (footEl) {
      footEl.className = 'sk-nv-alloc-balance';
      footEl.textContent = valid.length
        ? `✓ ${valid.length} nhân viên trong danh sách (${tgtCnt} giao Target mặc định)`
        : 'Chưa có nhân viên nào (tắt lọc danh sách)';
      if (!valid.length) footEl.classList.add('is-warn');
    }
  }

  function renderRosterDraftRows() {
    const listEl = document.getElementById('skNvRosRows');
    if (!listEl) return;
    const q = stripVn(nvState.rosterSearch || '').trim();
    const roleOpts = (selected) => SK_ROSTER_ROLES
      .map((r) => `<option value="${esc(r)}"${r === selected ? ' selected' : ''}>${esc(r)}</option>`)
      .join('');

    const html = nvState.rosterDraftMembers.map((m, idx) => {
      if (q && !stripVn(`${m.code} ${m.name} ${m.role}`).includes(q)) return '';
      return `
        <div class="sk-nv-ros-row" data-ros-idx="${idx}">
          <input type="text" class="sk-input" data-ros-f="code" value="${esc(m.code)}" placeholder="Mã NV">
          <input type="text" class="sk-input" data-ros-f="name" value="${esc(m.name)}" placeholder="Họ tên chuẩn có dấu">
          <select class="sk-input" data-ros-f="role" aria-label="Bộ phận">${roleOpts(normalizeRoleLabel(m.role))}</select>
          <label class="sk-nv-ros-target-lbl" title="Mặc định có giao Target QĐ không">
            <input type="checkbox" class="sk-nv-alloc-chk" data-ros-f="target" ${m.targetEnabled !== false ? 'checked' : ''}>
            <span>Target</span>
          </label>
          <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" data-ros-del="${idx}" title="Xóa khỏi danh sách">✕</button>
        </div>`;
    }).join('');

    listEl.innerHTML = html || `<div class="sk-nv-ros-empty">Chưa có nhân viên nào trong danh sách cấu hình. Hãy bấm <strong>"⚡ Lấy NV bán chính từ bảng"</strong>, <strong>"+ Thêm nhân viên"</strong> hoặc dán danh sách từ Excel.</div>`;

    listEl.querySelectorAll('[data-ros-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        collectRosterDraftFromDom();
        const i = Number(btn.getAttribute('data-ros-del'));
        nvState.rosterDraftMembers.splice(i, 1);
        renderRosterDraftRows();
      });
    });

    listEl.querySelectorAll('[data-ros-f]').forEach((el) => {
      el.addEventListener('change', () => {
        collectRosterDraftFromDom();
        updateRosterModalStats();
      });
      if (el.tagName === 'INPUT' && el.type === 'text') {
        el.addEventListener('input', () => {
          collectRosterDraftFromDom();
          updateRosterModalStats();
        });
      }
    });

    updateRosterModalStats();
  }

  function openRosterModal() {
    const modal = document.getElementById('skStaffRosterModal');
    if (!modal) return;
    nvState.rosterDraftMembers = (nvState.roster && Array.isArray(nvState.roster.members))
      ? nvState.roster.members.map((m) => ({ ...m }))
      : [];
    nvState.rosterDraftOnlyListed = nvState.roster ? nvState.roster.onlyListed !== false : true;
    nvState.rosterSearch = '';

    const chk = document.getElementById('skNvRosOnlyListed');
    const searchEl = document.getElementById('skNvRosSearch');
    const pasteEl = document.getElementById('skNvRosPasteArea');
    if (chk) chk.checked = nvState.rosterDraftOnlyListed;
    if (searchEl) searchEl.value = '';
    if (pasteEl) pasteEl.value = '';

    renderRosterDraftRows();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeRosterModal() {
    const modal = document.getElementById('skStaffRosterModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function importCurrentReportIntoRoster(mainOnly = true) {
    if (!nvState.data || !nvState.data.items.length) {
      showToastMsg('Chưa có bảng báo cáo doanh thu nhân viên hiện tại để nạp.', 'error');
      return;
    }
    collectRosterDraftFromDom();
    const existingKeys = new Set();
    nvState.rosterDraftMembers.forEach((m) => {
      if (m.code) existingKeys.add(`c:${normalizeCodeKey(m.code)}`);
      if (m.name) existingKeys.add(`n:${stripVn(m.name)}`);
    });
    const source = mainOnly
      ? nvState.data.items.filter((it) => (it.dtQd || 0) >= 20)
      : nvState.data.items;
    let added = 0;
    source.forEach((it) => {
      const ck = it.code ? `c:${normalizeCodeKey(it.code)}` : '';
      const nk = it.name ? `n:${stripVn(it.name)}` : '';
      if ((ck && existingKeys.has(ck)) || (nk && existingKeys.has(nk))) return;
      if (ck) existingKeys.add(ck);
      if (nk) existingKeys.add(nk);
      nvState.rosterDraftMembers.push({
        code: it.code || '',
        name: it.name || '',
        role: it.role ? normalizeRoleLabel(it.role) : 'TVBH',
        targetEnabled: (it.dtQd || 0) >= 20
      });
      added++;
    });
    renderRosterDraftRows();
    showToastMsg(
      added > 0
        ? `Đã nạp thêm ${added} nhân viên từ bảng báo cáo hiện tại!`
        : 'Tất cả nhân viên từ bảng báo cáo đã có trong danh sách.',
      added > 0 ? 'success' : 'info'
    );
  }

  async function submitRosterModal() {
    collectRosterDraftFromDom();
    const chk = document.getElementById('skNvRosOnlyListed');
    const onlyListed = chk ? Boolean(chk.checked) : true;
    const nextRoster = normalizeRoster({
      onlyListed,
      updatedAt: Date.now(),
      members: nvState.rosterDraftMembers
    });
    nvState.roster = nextRoster;

    // Cập nhật ngay tên chuẩn, bộ phận & trạng thái giao Target lên báo cáo hiện tại nếu đang có
    if (nvState.data && Array.isArray(nvState.data.items) && nvState.data.items.length) {
      const hasRoster = nextRoster.members.length > 0;
      const syncedItems = nvState.data.items.map((it) => {
        if (!hasRoster) return { ...it };
        const matched = findRosterMatch(it, nextRoster);
        if (matched) {
          return {
            ...it,
            code: matched.code || it.code,
            name: matched.name || it.name,
            role: matched.role,
            targetEnabled: Boolean(matched.targetEnabled)
          };
        }
        return {
          ...it,
          targetEnabled: false
        };
      });
      nvState.data = normalizeStaffData({
        ...nvState.data,
        updatedAt: Date.now(),
        items: syncedItems
      });
    }

    render();
    renderRealtime();
    if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.render === 'function') {
      window.SucKhoeThiDuaNhanVienModule.render();
    }
    if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.render === 'function') {
      window.SucKhoeTraGopModule.render();
    }
    closeRosterModal();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      await window.SucKhoeModule.syncNow(['staffRoster']);
    }
    showToastMsg(
      nextRoster.members.length
        ? `Đã lưu & đồng bộ danh sách ${nextRoster.members.length} nhân viên của siêu thị!`
        : 'Đã xóa danh sách cấu hình nhân viên — đang hiển thị toàn bộ báo cáo.',
      'success'
    );
  }

  // ---------------- HỖ TRỢ DÁN ẢNH TRỰC TIẾP TỪ BỘ NHỚ TẠM (MÁY TÍNH & ĐIỆN THOẠI) ----------------
  function dataUrlToImageFile(dataUrl, baseName) {
    try {
      const m = String(dataUrl || '').match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
      if (!m) return null;
      const mime = m[1].toLowerCase();
      const bin = atob(m[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const ext = (mime.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
      const name = `${baseName || 'pasted-image'}.${ext}`;
      if (typeof File === 'function') {
        return new File([bytes], name, { type: mime });
      }
      const blob = new Blob([bytes], { type: mime });
      blob.name = name;
      return blob;
    } catch (e) {
      return null;
    }
  }

  function isImageLikeFile(file) {
    if (!file) return false;
    if (file.type && String(file.type).toLowerCase().startsWith('image/')) return true;
    return /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(String(file.name || ''));
  }

  function extractImagesFromClipboardData(clipboardData) {
    if (!clipboardData) return [];
    const out = [];
    const seen = new Set();
    const pushFile = (f) => {
      if (!isImageLikeFile(f)) return;
      const key = `${f.name || ''}|${f.size || 0}|${f.type || ''}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(f);
    };

    const items = clipboardData.items;
    if (items && items.length) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it) continue;
        if ((it.type && it.type.startsWith('image/')) || it.kind === 'file') {
          try {
            const f = it.getAsFile();
            if (f) pushFile(f);
          } catch (e) { }
        }
      }
    }

    const files = clipboardData.files;
    if (files && files.length) {
      for (let i = 0; i < files.length; i++) {
        pushFile(files[i]);
      }
    }

    if (!out.length && typeof clipboardData.getData === 'function') {
      try {
        const html = clipboardData.getData('text/html') || '';
        const re = /<img[^>]+src=["'](data:image\/[^"']+)["']/gi;
        let match;
        let idx = 0;
        while ((match = re.exec(html)) !== null) {
          const f = dataUrlToImageFile(match[1], `pasted-html-${++idx}`);
          if (f) pushFile(f);
        }
      } catch (e) { }
    }

    return out;
  }

  async function extractImagesFromEditableDom(el) {
    if (!el) return [];
    const imgs = Array.from(el.querySelectorAll('img'));
    const out = [];
    for (let i = 0; i < imgs.length; i++) {
      const imgEl = imgs[i];
      const src = String(imgEl.getAttribute('src') || imgEl.src || '');
      if (!src) continue;
      if (src.startsWith('data:image/')) {
        const f = dataUrlToImageFile(src, `pasted-dom-${i + 1}`);
        if (f) { out.push(f); continue; }
      }
      if (src.startsWith('blob:') || /^https?:\/\//i.test(src)) {
        const f = await fetchImageUrlAsFile(src, `pasted-dom-${i + 1}`);
        if (f) { out.push(f); continue; }
      }
      // Dự phòng vẽ trực tiếp từ <img> đã nạp (hỗ trợ webkit-fake-url:// trên Safari/macOS/Zalo)
      try {
        if (!imgEl.complete) {
          await new Promise((res) => {
            imgEl.onload = res;
            imgEl.onerror = res;
            setTimeout(res, 600);
          });
        }
        if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
          const c = document.createElement('canvas');
          c.width = imgEl.naturalWidth;
          c.height = imgEl.naturalHeight;
          c.getContext('2d').drawImage(imgEl, 0, 0);
          const url = c.toDataURL('image/png');
          const f = dataUrlToImageFile(url, `pasted-img-${i + 1}`);
          if (f) out.push(f);
        }
      } catch (e) { }
    }
    el.innerHTML = '';
    return out;
  }

  async function fetchImageUrlAsFile(src, namePrefix = 'clipboard-url') {
    if (!src) return null;
    if (src.startsWith('data:image/')) {
      return dataUrlToImageFile(src, namePrefix);
    }
    if (src.startsWith('blob:') || /^https?:\/\//i.test(src)) {
      try {
        const resp = await fetch(src, { mode: 'cors' });
        if (!resp || !resp.ok) return null;
        const blob = await resp.blob();
        if (blob && blob.type && blob.type.startsWith('image/') && blob.size > 0) {
          const ext = (blob.type.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
          return typeof File === 'function' ? new File([blob], `${namePrefix}.${ext}`, { type: blob.type }) : blob;
        }
      } catch (e) { }
    }
    return null;
  }

  async function extractImageFilesFromHtmlString(html, prefix = 'clipboard-html') {
    const out = [];
    if (!html) return out;
    const srcs = [];
    const seen = new Set();
    const addSrc = (s) => {
      const clean = String(s || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      srcs.push(clean);
    };
    try {
      if (typeof DOMParser === 'function') {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        doc.querySelectorAll('img[src]').forEach((img) => addSrc(img.getAttribute('src')));
      }
    } catch (e) { }
    if (!srcs.length) {
      const re = /<img[^>]+src=["']([^"']+)["']/gi;
      let m;
      while ((m = re.exec(html)) !== null) addSrc(m[1]);
    }
    for (let i = 0; i < srcs.length; i++) {
      const f = await fetchImageUrlAsFile(srcs[i], `${prefix}-${i + 1}`);
      if (f) out.push(f);
    }
    return out;
  }

  async function readImagesFromSystemClipboard() {
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      return { status: 'unsupported', files: [] };
    }
    try {
      const clipItems = await navigator.clipboard.read();
      const files = [];
      const preferredOrder = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/bmp'];

      for (let i = 0; i < clipItems.length; i++) {
        const item = clipItems[i];
        const types = item && item.types ? Array.from(item.types) : [];
        const imgCandidates = [
          ...preferredOrder.filter((t) => types.includes(t)),
          ...types.filter((t) => String(t).startsWith('image/') && !preferredOrder.includes(t))
        ];

        let gotImg = false;
        for (let tIdx = 0; tIdx < imgCandidates.length; tIdx++) {
          const imgType = imgCandidates[tIdx];
          try {
            const blob = await item.getType(imgType);
            if (blob && blob.size > 0) {
              const mime = (blob.type && blob.type.startsWith('image/')) ? blob.type : imgType;
              const ext = (mime.split('/')[1] || 'png').replace(/[^a-z0-9]/gi, '') || 'png';
              files.push(typeof File === 'function' ? new File([blob], `clipboard-${i + 1}.${ext}`, { type: mime }) : blob);
              gotImg = true;
              break;
            }
          } catch (e) { }
        }
        if (gotImg) continue;

        if (types.includes('text/html')) {
          try {
            const htmlBlob = await item.getType('text/html');
            const html = await htmlBlob.text();
            const htmlFiles = await extractImageFilesFromHtmlString(html, `clipboard-html-${i + 1}`);
            if (htmlFiles.length) {
              files.push(...htmlFiles);
              continue;
            }
          } catch (e) { }
        }

        if (types.includes('text/plain')) {
          try {
            const txtBlob = await item.getType('text/plain');
            const txt = String(await txtBlob.text() || '').trim();
            if (txt.startsWith('data:image/')) {
              const f = dataUrlToImageFile(txt, `clipboard-text-${i + 1}`);
              if (f) files.push(f);
            } else if (/^https?:\/\/\S+\.(?:png|jpe?g|webp|gif|bmp)(?:\?\S*)?$/i.test(txt)) {
              const f = await fetchImageUrlAsFile(txt, `clipboard-url-${i + 1}`);
              if (f) files.push(f);
            }
          } catch (e) { }
        }
      }
      return files.length ? { status: 'ok', files } : { status: 'empty', files: [] };
    } catch (err) {
      const name = err && err.name ? String(err.name) : '';
      const isDenied = name === 'NotAllowedError' || name === 'SecurityError';
      return { status: isDenied ? 'denied' : 'fallback', files: [], error: err };
    }
  }

  function trySilentExecCommandPaste() {
    return new Promise((resolve) => {
      if (typeof document === 'undefined' || typeof document.execCommand !== 'function' || !document.body) {
        resolve([]);
        return;
      }
      let settled = false;
      const prevFocus = document.activeElement;
      const trap = document.createElement('div');
      trap.contentEditable = 'true';
      trap.setAttribute('aria-hidden', 'true');
      trap.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;';
      document.body.appendChild(trap);

      const finish = (files) => {
        if (settled) return;
        settled = true;
        try { trap.remove(); } catch (e) { }
        try { if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus({ preventScroll: true }); } catch (e) { }
        resolve(files || []);
      };

      trap.addEventListener('paste', (e) => {
        e.stopPropagation();
        const direct = extractImagesFromClipboardData(e.clipboardData);
        if (direct.length) {
          e.preventDefault();
          finish(direct);
          return;
        }
        setTimeout(async () => {
          const domFiles = await extractImagesFromEditableDom(trap);
          finish(domFiles);
        }, 60);
      }, { once: true });

      try {
        trap.focus({ preventScroll: true });
        const ok = document.execCommand('paste');
        if (!ok) {
          setTimeout(async () => {
            if (settled) return;
            const domFiles = await extractImagesFromEditableDom(trap);
            finish(domFiles);
          }, 50);
          return;
        }
        setTimeout(async () => {
          if (settled) return;
          const domFiles = await extractImagesFromEditableDom(trap);
          finish(domFiles);
        }, 120);
      } catch (e) {
        finish([]);
      }
    });
  }

  function bindPasteImageControl(opts) {
    const buttons = (opts.buttons || []).filter(Boolean);
    const catcher = opts.catcher || null;
    const closeBtn = opts.closeBtn || null;
    const editable = opts.editable || null;
    const uploadCard = opts.uploadCard || null;
    const onImages = opts.onImages;
    const notify = opts.notify || showToastMsg;
    let handlingDom = false;
    let pastingNow = false;

    const flashCard = () => {
      if (!uploadCard) return;
      uploadCard.classList.add('is-pasted');
      setTimeout(() => uploadCard.classList.remove('is-pasted'), 750);
    };

    const closeCatcher = () => {
      if (catcher) catcher.classList.remove('is-open');
      buttons.forEach((b) => b.classList.remove('is-active'));
      if (editable) editable.innerHTML = '';
    };

    const openCatcher = () => {
      if (catcher) {
        catcher.classList.add('is-open');
        try { catcher.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) { }
      }
      buttons.forEach((b) => b.classList.add('is-active'));
      if (editable) {
        editable.innerHTML = '';
        setTimeout(() => {
          try { editable.focus({ preventScroll: true }); } catch (e) { try { editable.focus(); } catch (e2) { } }
        }, 30);
      }
    };

    const processFiles = async (files) => {
      if (!files || !files.length || typeof onImages !== 'function') return;
      closeCatcher();
      flashCard();
      const msg = opts.receivedMsg !== undefined ? opts.receivedMsg : '📋 Đã nhận ảnh dán — đang phân tích...';
      if (msg) notify(msg, 'info');
      await onImages(files);
    };

    buttons.forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (pastingNow) return;
        pastingNow = true;
        // Gọi navigator.clipboard.read() NGAY LẬP TỨC trong click gesture để trình duyệt tự động dán ảnh 1 chạm
        const readPromise = readImagesFromSystemClipboard();
        btn.classList.add('is-busy');
        try {
          const res = await readPromise;
          if (res.status === 'ok' && res.files.length) {
            await processFiles(res.files);
            return;
          }

          // Khi navigator.clipboard.read() không thấy image/png (VD: copy file ảnh từ Finder/Zalo/Safari
          // hoặc trình duyệt chặn quyền), luôn thử fallback execCommand('paste') trước rồi mở ô dán trực tiếp
          const silentFiles = await trySilentExecCommandPaste();
          if (silentFiles.length) {
            await processFiles(silentFiles);
            return;
          }

          let permState = '';
          try {
            if (navigator.permissions && typeof navigator.permissions.query === 'function') {
              const p = await navigator.permissions.query({ name: 'clipboard-read' });
              permState = p && p.state ? p.state : '';
            }
          } catch (e) { }

          openCatcher();
          if (permState === 'denied') {
            notify('🔒 Trình duyệt đang chặn quyền đọc Clipboard. Bấm biểu tượng ổ khóa trên thanh địa chỉ → Cho phép Clipboard, hoặc nhấn Ctrl+V / Cmd+V vào ô bên dưới.', 'info');
          } else if (res.status === 'empty') {
            notify('📋 Chưa đọc tự động được ảnh từ bộ nhớ tạm — hãy nhấn Ctrl+V / Cmd+V (hoặc chạm giữ → chọn Dán) ngay vào ô bên dưới.', 'info');
          } else {
            notify('Nhấn Ctrl+V / Cmd+V (hoặc chạm giữ vào khung bên dưới → chọn Dán) để dán ảnh trực tiếp.', 'info');
          }
        } finally {
          pastingNow = false;
          btn.classList.remove('is-busy');
        }
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', closeCatcher);
    }

    if (editable) {
      editable.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeCatcher();
        }
      });
      editable.addEventListener('paste', async (e) => {
        e.stopPropagation();
        const directFiles = extractImagesFromClipboardData(e.clipboardData);
        if (directFiles.length) {
          e.preventDefault();
          editable.innerHTML = '';
          await processFiles(directFiles);
          return;
        }
        const htmlStr = (e.clipboardData && typeof e.clipboardData.getData === 'function')
          ? (e.clipboardData.getData('text/html') || '')
          : '';
        if (htmlStr && /<img\b[^>]+src=["']data:image\//i.test(htmlStr)) {
          e.preventDefault();
          editable.innerHTML = '';
          const htmlFiles = await extractImageFilesFromHtmlString(htmlStr, 'pasted-html');
          if (htmlFiles.length) {
            await processFiles(htmlFiles);
            return;
          }
        }
        handlingDom = true;
        setTimeout(async () => {
          try {
            let domFiles = await extractImagesFromEditableDom(editable);
            if (!domFiles.length && htmlStr && /<img\b/i.test(htmlStr)) {
              domFiles = await extractImageFilesFromHtmlString(htmlStr, 'pasted-html');
            }
            if (domFiles.length) {
              await processFiles(domFiles);
            } else {
              editable.innerHTML = '';
              notify('Nội dung vừa dán không phải hình ảnh. Hãy sao chép ảnh chụp màn hình trước khi dán.', 'error');
            }
          } finally {
            handlingDom = false;
          }
        }, 120);
      });
      editable.addEventListener('input', () => {
        if (handlingDom) return;
        if (editable.querySelector('img')) {
          handlingDom = true;
          setTimeout(async () => {
            try {
              const domFiles = await extractImagesFromEditableDom(editable);
              if (domFiles.length) await processFiles(domFiles);
            } finally {
              handlingDom = false;
            }
          }, 60);
        }
      });
    }

    return { openCatcher, closeCatcher, flashCard, processFiles };
  }

  let nvPasteCtrl = null;

  function bindEvents() {
    if (nvState.initialized) return;
    nvState.initialized = true;

    const fileInp = document.getElementById('skNvInputFile');
    const btnPick = document.getElementById('skNvBtnPickImg');
    const btnPaste = document.getElementById('skNvBtnPasteImg');
    const btnEmptyPaste = document.getElementById('skNvBtnEmptyPaste');
    const pasteCatcher = document.getElementById('skNvPasteCatcher');
    const pasteCatcherClose = document.getElementById('skNvPasteCatcherClose');
    const pasteEditable = document.getElementById('skNvPasteEditable');
    const btnOpenRos = document.getElementById('skNvBtnOpenRoster');
    const btnEmptyRos = document.getElementById('skNvBtnEmptyRoster');
    const btnOpenEd = document.getElementById('skNvBtnOpenEditor');
    const btnSample = document.getElementById('skNvBtnLoadSample');
    const btnEmptyEd = document.getElementById('skNvBtnEmptyEditor');
    const btnEmptySample = document.getElementById('skNvBtnEmptySample');
    const uploadCard = document.getElementById('skNvUploadCard');

    const btnQueuePasteMore = document.getElementById('skTdNvQueuePasteMore');

    const handleUnifiedStaffFiles = async (files, sourcePrefix = 'Tệp ảnh') => {
      const list = Array.from(files || []).filter((f) => f && (!f.type || String(f.type).startsWith('image/')));
      if (!list.length) return;
      const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
      if (tdnvMod && typeof tdnvMod.enqueueImageFiles === 'function') {
        await tdnvMod.enqueueImageFiles(list, sourcePrefix);
        return;
      }
      await analyzeStaffImageFile(list[0]);
    };

    nvPasteCtrl = bindPasteImageControl({
      buttons: [btnPaste, btnEmptyPaste, btnQueuePasteMore],
      catcher: pasteCatcher,
      closeBtn: pasteCatcherClose,
      editable: pasteEditable,
      uploadCard,
      notify: showToastMsg,
      receivedMsg: '',
      onImages: async (files) => {
        if (files && files.length) await handleUnifiedStaffFiles(files, 'Ảnh dán');
      }
    });

    const loadSampleFn = async () => {
      const hasRoster = Boolean(nvState.roster && nvState.roster.members && nvState.roster.members.length > 0);
      const sampleItems = SK_SAMPLE_STAFF.items.map((it) => {
        if (!hasRoster) return { ...it };
        const matched = findRosterMatch(it, nvState.roster);
        if (matched) return { ...it, code: matched.code || it.code, name: matched.name || it.name, role: matched.role, targetEnabled: Boolean(matched.targetEnabled) };
        return { ...it, targetEnabled: false };
      });
      nvState.data = normalizeStaffData({ ...SK_SAMPLE_STAFF, items: sampleItems, updatedAt: Date.now(), sourceMode: 'sample' });
      nvState.filter = 'all';
      nvState.sortBy = 'dt_desc';
      nvState.search = '';
      render();
      if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
        await window.SucKhoeModule.syncNow();
      }
      showToastMsg('Đã nạp dữ liệu mẫu Doanh thu QĐ Nhân viên (20 nhân sự)!', 'success');
    };

    if (btnPick && fileInp) {
      if (String(btnPick.tagName || '').toUpperCase() !== 'LABEL') {
        btnPick.addEventListener('click', () => fileInp.click());
      } else {
        btnPick.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInp.click();
          }
        });
      }
    }
    if (fileInp) {
      fileInp.addEventListener('change', async (e) => {
        const files = Array.from((e.target && e.target.files) || []);
        try { fileInp.value = ''; } catch (err) { }
        if (files.length) await handleUnifiedStaffFiles(files, 'Tệp ảnh');
      });
    }
    if (btnOpenRos) btnOpenRos.addEventListener('click', openRosterModal);
    if (btnEmptyRos) btnEmptyRos.addEventListener('click', openRosterModal);
    if (btnOpenEd) btnOpenEd.addEventListener('click', openEditModal);
    if (btnEmptyEd) btnEmptyEd.addEventListener('click', openEditModal);
    if (btnSample) btnSample.addEventListener('click', loadSampleFn);
    if (btnEmptySample) btnEmptySample.addEventListener('click', loadSampleFn);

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
        if (files.length) await handleUnifiedStaffFiles(files, 'Ảnh kéo thả');
      });
    }

    const modal = document.getElementById('skStaffEditModal');
    const btnClose = document.getElementById('skNvBtnCloseEdit');
    const btnCancel = document.getElementById('skNvBtnCancelEdit');
    const btnSave = document.getElementById('skNvBtnSaveEdit');
    const btnAddRow = document.getElementById('skNvBtnAddRow');
    const btnParsePaste = document.getElementById('skNvBtnParsePaste');

    if (btnClose) btnClose.addEventListener('click', closeEditModal);
    if (btnCancel) btnCancel.addEventListener('click', closeEditModal);
    if (btnSave) btnSave.addEventListener('click', submitEditModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeEditModal();
      });
    }
    if (btnAddRow) {
      btnAddRow.addEventListener('click', () => {
        collectEditDraftFromDom();
        nvState.editDraftItems.push({ code: '', name: '', qty: '', dtQd: '', loanQd: 0 });
        renderEditRows();
      });
    }
    if (btnParsePaste) {
      btnParsePaste.addEventListener('click', () => {
        const ta = document.getElementById('skNvPasteArea');
        const parsed = parsePastedStaffLines(ta ? ta.value : '');
        if (!parsed.length) {
          showToastMsg('Không nhận diện được dòng nhân viên nào từ nội dung dán.', 'error');
          return;
        }
        collectEditDraftFromDom();
        const existingNonEmpty = nvState.editDraftItems.filter((x) => x.name || x.code);
        nvState.editDraftItems = existingNonEmpty.concat(parsed);
        renderEditRows();
        if (ta) ta.value = '';
        showToastMsg(`Đã đưa ${parsed.length} nhân viên vào danh sách bên dưới!`, 'success');
      });
    }

    // Modal Phân Bổ Target QĐ Nhân Viên
    const allocModal = document.getElementById('skStaffTargetModal');
    const allocClose = document.getElementById('skNvAllocBtnClose');
    const allocCancel = document.getElementById('skNvAllocBtnCancel');
    const allocSave = document.getElementById('skNvAllocBtnSave');
    const allocMainBtn = document.getElementById('skNvAllocBtnMainSellers');
    const allocAllBtn = document.getElementById('skNvAllocBtnSelectAll');
    const allocResetBtn = document.getElementById('skNvAllocBtnResetCustom');
    const allocSearch = document.getElementById('skNvAllocSearch');
    const allocFbInp = document.getElementById('skNvAllocFallbackInput');

    if (allocClose) allocClose.addEventListener('click', closeTargetAllocModal);
    if (allocCancel) allocCancel.addEventListener('click', closeTargetAllocModal);
    if (allocSave) allocSave.addEventListener('click', submitTargetAllocModal);
    if (allocModal) {
      allocModal.addEventListener('click', (e) => {
        if (e.target === allocModal) closeTargetAllocModal();
      });
    }
    if (allocMainBtn) {
      allocMainBtn.addEventListener('click', () => {
        nvState.allocDraftItems.forEach((it) => {
          it.targetEnabled = (it.dtQd || 0) >= 20;
        });
        refreshTargetAllocLiveUi(false);
      });
    }
    if (allocAllBtn) {
      allocAllBtn.addEventListener('click', () => {
        nvState.allocDraftItems.forEach((it) => {
          it.targetEnabled = true;
        });
        refreshTargetAllocLiveUi(false);
      });
    }
    if (allocResetBtn) {
      allocResetBtn.addEventListener('click', () => {
        nvState.allocDraftItems.forEach((it) => {
          it.customTarget = null;
        });
        refreshTargetAllocLiveUi(false);
      });
    }
    if (allocSearch) {
      allocSearch.addEventListener('input', () => {
        nvState.allocSearch = allocSearch.value || '';
        refreshTargetAllocLiveUi(false);
      });
    }
    if (allocFbInp) {
      allocFbInp.addEventListener('input', () => {
        const val = parseNum(allocFbInp.value);
        nvState.allocFallbackTarget = (val !== null && val > 0) ? Math.round(val) : null;
        refreshTargetAllocLiveUi(true);
      });
    }

    // Modal Cấu Hình Danh Sách Nhân Viên Siêu Thị
    const rosModal = document.getElementById('skStaffRosterModal');
    const rosClose = document.getElementById('skNvRosBtnClose');
    const rosCancel = document.getElementById('skNvRosBtnCancel');
    const rosSave = document.getElementById('skNvRosBtnSave');
    const rosImpMain = document.getElementById('skNvRosBtnImportMain');
    const rosImpAll = document.getElementById('skNvRosBtnImportAll');
    const rosAddBtn = document.getElementById('skNvRosBtnAddRow');
    const rosClearBtn = document.getElementById('skNvRosBtnClearAll');
    const rosSearch = document.getElementById('skNvRosSearch');
    const rosPasteBtn = document.getElementById('skNvRosBtnParsePaste');

    if (rosClose) rosClose.addEventListener('click', closeRosterModal);
    if (rosCancel) rosCancel.addEventListener('click', closeRosterModal);
    if (rosSave) rosSave.addEventListener('click', submitRosterModal);
    if (rosModal) {
      rosModal.addEventListener('click', (e) => {
        if (e.target === rosModal) closeRosterModal();
      });
    }
    if (rosImpMain) rosImpMain.addEventListener('click', () => importCurrentReportIntoRoster(true));
    if (rosImpAll) rosImpAll.addEventListener('click', () => importCurrentReportIntoRoster(false));
    if (rosAddBtn) {
      rosAddBtn.addEventListener('click', () => {
        collectRosterDraftFromDom();
        nvState.rosterDraftMembers.unshift({ code: '', name: '', role: 'TVBH', targetEnabled: true });
        nvState.rosterSearch = '';
        if (rosSearch) rosSearch.value = '';
        renderRosterDraftRows();
        const firstInp = document.querySelector('#skNvRosRows .sk-nv-ros-row [data-ros-f="code"]');
        if (firstInp) firstInp.focus();
      });
    }
    if (rosClearBtn) {
      rosClearBtn.addEventListener('click', () => {
        nvState.rosterDraftMembers = [];
        renderRosterDraftRows();
      });
    }
    if (rosSearch) {
      rosSearch.addEventListener('input', () => {
        collectRosterDraftFromDom();
        nvState.rosterSearch = rosSearch.value || '';
        renderRosterDraftRows();
      });
    }
    if (rosPasteBtn) {
      rosPasteBtn.addEventListener('click', () => {
        const ta = document.getElementById('skNvRosPasteArea');
        const parsed = parsePastedRosterLines(ta ? ta.value : '');
        if (!parsed.length) {
          showToastMsg('Không nhận diện được dòng nhân viên nào từ nội dung dán.', 'error');
          return;
        }
        collectRosterDraftFromDom();
        const existingKeys = new Set();
        nvState.rosterDraftMembers.forEach((m) => {
          if (m.code) existingKeys.add(`c:${normalizeCodeKey(m.code)}`);
          if (m.name) existingKeys.add(`n:${stripVn(m.name)}`);
        });
        let added = 0;
        parsed.forEach((p) => {
          const ck = p.code ? `c:${normalizeCodeKey(p.code)}` : '';
          const nk = p.name ? `n:${stripVn(p.name)}` : '';
          if ((ck && existingKeys.has(ck)) || (nk && existingKeys.has(nk))) return;
          if (ck) existingKeys.add(ck);
          if (nk) existingKeys.add(nk);
          nvState.rosterDraftMembers.push(p);
          added++;
        });
        renderRosterDraftRows();
        if (ta) ta.value = '';
        showToastMsg(`Đã đưa ${added} nhân viên vào danh sách cấu hình!`, 'success');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEvents);
  } else {
    bindEvents();
  }

  window.SucKhoeNhanVienModule = {
    SK_SAMPLE_STAFF,
    detectStaffTableGeometry,
    isStaffRevenueTableImage,
    buildSlotColumnStripCanvas,
    renderStaffNumericCellCanvas,
    analyzeStaffTableCanvas,
    analyzeStaffImageFile,
    analyzeRealtimeStaffCanvas,
    analyzeRealtimeStaffFile,
    isScanning: () => Boolean(nvState.scanning),
    normalizeStaffData,
    normalizeRealtimeStaffData,
    computeStaffAnalytics,
    computeRealtimeStaffAnalytics,
    parsePastedStaffLines,
    exportStaffPng,
    exportRealtimeStaffPng,
    copyStaffZalo,
    openEditModal,
    closeEditModal,
    openTargetAllocModal,
    closeTargetAllocModal,
    openRosterModal,
    closeRosterModal,
    parsePastedRosterLines,
    findRosterMatch,
    resolveProjectionInfo,
    resolveTargetAllocations,
    clipboardUtils: {
      dataUrlToImageFile,
      extractImagesFromClipboardData,
      extractImagesFromEditableDom,
      extractImageFilesFromHtmlString,
      fetchImageUrlAsFile,
      readImagesFromSystemClipboard,
      bindPasteImageControl
    },
    closePasteCatcher: () => { if (nvPasteCtrl) nvPasteCtrl.closeCatcher(); },
    flashUploadCard: () => { if (nvPasteCtrl) nvPasteCtrl.flashCard(); },
    render,
    renderRealtime,
    getRoster: () => nvState.roster,
    setRoster: (raw) => {
      nvState.roster = normalizeRoster(raw);
      render();
      renderRealtime();
      if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.render === 'function') {
        window.SucKhoeThiDuaNhanVienModule.render();
      }
      if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.render === 'function') {
        window.SucKhoeTraGopModule.render();
      }
      return nvState.roster;
    },
    clearRoster: () => {
      nvState.roster = { onlyListed: true, updatedAt: 0, members: [] };
      render();
      renderRealtime();
      if (window.SucKhoeThiDuaNhanVienModule && typeof window.SucKhoeThiDuaNhanVienModule.render === 'function') {
        window.SucKhoeThiDuaNhanVienModule.render();
      }
      if (window.SucKhoeTraGopModule && typeof window.SucKhoeTraGopModule.render === 'function') {
        window.SucKhoeTraGopModule.render();
      }
    },
    loadSample: () => {
      nvState.data = normalizeStaffData({ ...SK_SAMPLE_STAFF, updatedAt: Date.now(), sourceMode: 'sample' });
      nvState.filter = 'all';
      nvState.sortBy = 'dt_desc';
      nvState.search = '';
      render();
      return nvState.data;
    },
    setData: (raw) => {
      nvState.data = normalizeStaffData(raw);
      render();
      return nvState.data;
    },
    clearData: () => {
      nvState.data = null;
      nvState.sourceImageUrl = '';
      nvState.rawOcrDump = '';
      nvState.filter = 'all';
      nvState.search = '';
      render();
    },
    getData: () => nvState.data,
    setRealtimeData: (raw) => {
      nvState.realtimeData = normalizeRealtimeStaffData(raw);
      renderRealtime();
      return nvState.realtimeData;
    },
    clearRealtimeData: () => {
      nvState.realtimeData = null;
      nvState.rtSourceImageUrl = '';
      nvState.rtRawOcrDump = '';
      nvState.rtFilter = 'all';
      nvState.rtSearch = '';
      renderRealtime();
    },
    getRealtimeData: () => nvState.realtimeData
  };
})();
