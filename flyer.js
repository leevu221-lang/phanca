/**
 * ==========================================================================
 * MODULE: QUẢN LÝ & CHIA LỊCH TỜ RƠI (flyer.js)
 * Tương thích 100% - Không thay đổi hay ảnh hưởng đến logic phân ca hành chính
 * Dữ liệu Tờ Rơi được lưu NGAY LẬP TỨC vào Firebase Firestore (doc: flyer_master)
 *
 * Chức năng:
 *  1. Bảng phân lịch tờ rơi 5 cột: STT, Nhân viên, Thời gian & ngày, Địa điểm, Ghi chú
 *  2. Thêm / Xoá / Sửa Nhân viên & PG
 *  3. Chia lịch tờ rơi theo Nhóm, theo Ngày, theo Buổi
 *  4. Đồng bộ Realtime tức thì với Firebase Firestore (hoàn toàn độc lập với schedule_master)
 *  5. Xuất ảnh PNG sắc nét (html2canvas) & Sao chép định dạng Zalo
 * ==========================================================================
 */

// Key lưu trữ localStorage độc lập
const FLYER_STORAGE_STAFF = 'PHANCA_TOROI_STAFF_V1';
const FLYER_STORAGE_GROUPS = 'PHANCA_TOROI_GROUPS_V1';
const FLYER_STORAGE_SCHEDULE = 'PHANCA_TOROI_SCHEDULE_V1';
const FLYER_STORAGE_ASSIGNMENTS = 'PHANCA_TOROI_ASSIGNMENTS_V1';
const FLYER_STORAGE_SELECTED_DATE = 'PHANCA_TOROI_SELECTED_DATE_V1';
const FLYER_STORAGE_DIRTY_SYNC = 'PHANCA_TOROI_DIRTY_SYNC_V1';
const FLYER_STORAGE_BACKUP_HISTORY = 'PHANCA_TOROI_BACKUP_HISTORY_V1';
const FLYER_STORAGE_ACTIVE_TAB = 'PHANCA_CURRENT_APP_TAB';

// Cấu hình Firebase Document độc lập (Tuyệt đối không chạm vào schedule_master)
const FLYER_FIRESTORE_COLLECTION = 'phanca_system';
const FLYER_FIRESTORE_DOC = 'flyer_master';
const FLYER_FIRESTORE_BACKUP_DOC = 'flyer_backup_latest';

// Cấu hình danh mục Buổi mặc định
const FLYER_SHIFTS = [
  { id: 'cangay', name: 'Cả Ngày', time: 'Cả Ngày', icon: 'fa-star', color: '#16a34a' },
  { id: 'sang', name: 'Ca Sáng', time: '7:00', icon: 'fa-sun', color: '#0284c7' },
  { id: 'chieu', name: 'Ca Chiều', time: '15:00', icon: 'fa-cloud-sun', color: '#d97706' },
  { id: 'toi', name: 'Ca Tối', time: '19:00', icon: 'fa-moon', color: '#6366f1' }
];

// Danh sách thứ trong tuần
const FLYER_DAYS = [
  { key: 0, code: 'T2', name: 'Thứ Hai', short: 'T2' },
  { key: 1, code: 'T3', name: 'Thứ Ba', short: 'T3' },
  { key: 2, code: 'T4', name: 'Thứ Tư', short: 'T4' },
  { key: 3, code: 'T5', name: 'Thứ Năm', short: 'T5' },
  { key: 4, code: 'T6', name: 'Thứ Sáu', short: 'T6' },
  { key: 5, code: 'T7', name: 'Thứ Bảy', short: 'T7' },
  { key: 6, code: 'CN', name: 'Chủ Nhật', short: 'CN' }
];

// Nhóm mặc định ban đầu
const DEFAULT_FLYER_GROUPS = [
  { id: 'g1', name: 'TÊN NHÓM 1', location: 'Tuyến Chợ & Khu Dân Cư', color: '#0284c7' },
  { id: 'g2', name: 'NHÓM 2', location: 'Tuyến Trường Học & Công Viên', color: '#059669' },
  { id: 'g3', name: 'Nhóm 3', location: 'Tuyến Ngã Tư & Trung Tâm', color: '#d97706' }
];

// Nhân sự mặc định ban đầu (Khớp danh sách nhân sự chuẩn mẫu theo yêu cầu)
const DEFAULT_FLYER_STAFF = [
  { id: 'nv_1', name: 'NGUYỄN THÚY HOA', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_2', name: 'PHẠM VĂN ĐẠI', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_3', name: 'LÂM THỊ NHƯ Ý', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_4', name: 'NGÔ THỊ BÉ THẮM', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_5', name: 'NGUYỄN DIỄM MY', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_6', name: 'HUỲNH HOÀNG PHÚC', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_7', name: 'VÕ VŨ LINH', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_8', name: 'KHANG HI', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'nv_9', name: 'LÊ THỊ MINH THÙY', role: 'NV', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'pg_1', name: 'LAM (PG)', role: 'PG', group: 'TÊN NHÓM 1', phone: '', note: '' },
  { id: 'pg_2', name: 'NHƯ (PG)', role: 'PG', group: 'TÊN NHÓM 1', phone: '', note: '' }
];

// Trạng thái của Module Tờ Rơi
const FlyerState = {
  activeGroup: 'g1', // 'g1' (TÊN NHÓM 1), 'g2' (NHÓM 2), hoặc 'all' (Tất cả nhóm)
  currentWeek: 'Tuần 1',
  currentMonth: 'THÁNG 10',
  currentView: 'list', // 'list' (Bảng phân lịch chuẩn mẫu), 'matrix' hoặc 'summary'
  tableDateTitle: '22/10', // Tiêu đề ngày hiển thị trên cột 3 (mặc định 22/10 theo mẫu)
  currentDateKey: '2026-10-22', // Khóa ngày chuẩn dạng YYYY-MM-DD
  calYear: 2026,
  calMonth: 9, // 0-based: 9 = Tháng 10
  filterGroup: 'all',
  filterShift: 'all',
  tableSearchQuery: '',
  tableDayFilter: 'all',
  tableShiftFilter: 'all',
  tableRoleFilter: 'all',
  staffList: [],
  groupList: [],
  scheduleData: {},
  assignmentsList: [],
  editingStaffId: null,
  activeCellPicker: null
};

// Biến Firestore nội bộ cho Tờ Rơi
let flyerDb = null;
let isFlyerFirebaseReady = false;
let flyerSaveDebounce = null;
let isFlyerSaving = false;
let pendingFlyerForce = false;
let pendingFlyerSilent = true;
let pendingFlyerSaveAfterInFlight = null;
let unsubscribeFlyerListener = null;
let isInitialFlyerSnapshot = true;
let hasSyncedInitialFlyerSnapshot = false;
const FLYER_CLIENT_ID = 'flyer_client_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);

function recordFlyerQuota(type, count = 1) {
  if (typeof window !== 'undefined' && typeof window.recordQuotaUsage === 'function') {
    window.recordQuotaUsage(type, count);
  }
}

// ==========================================================================
// 0B. TIỆN ÍCH CHUẨN HÓA NGÀY, KHỚP LỊCH & SAO LƯU AN TOÀN CHỐNG MẤT DỮ LIỆU
// ==========================================================================

function parseFlyerDateParts(rawStr, fallbackYear = null) {
  if (!rawStr) return null;
  const clean = String(rawStr).trim();
  if (!clean) return null;

  // Định dạng ISO: YYYY-MM-DD hoặc YYYY/MM/DD
  let m = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    const year = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    const day = parseInt(m[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        day,
        month,
        year,
        norm: `${day}/${month}`,
        dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      };
    }
    return null;
  }

  // Định dạng D/M/YYYY hoặc DD-MM-YYYY
  m = clean.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    const year = parseInt(m[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        day,
        month,
        year,
        norm: `${day}/${month}`,
        dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      };
    }
    return null;
  }

  // Định dạng D/M hoặc DD-MM (không có năm)
  m = clean.match(/^(\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const year = (typeof fallbackYear === 'number' && fallbackYear >= 2000) ? fallbackYear : null;
      return {
        day,
        month,
        year,
        norm: `${day}/${month}`,
        dateKey: year ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : ''
      };
    }
    return null;
  }

  return null;
}

function getFlyerWeekdayInfo(year, monthOneBased, day) {
  const y = (typeof year === 'number' && year >= 2000) ? year : (FlyerState.calYear || new Date().getFullYear());
  const jsDay = new Date(y, monthOneBased - 1, day).getDay();
  const idx = isNaN(jsDay) ? 0 : ((jsDay + 6) % 7);
  return FLYER_DAYS[idx] || FLYER_DAYS[0];
}

function getAssignmentDateMeta(as) {
  const strParts = (as && as.dateStr) ? parseFlyerDateParts(as.dateStr) : null;
  const keyParts = (as && as.dateKey) ? parseFlyerDateParts(as.dateKey) : null;

  if (strParts) {
    const year = strParts.year ||
      (keyParts && keyParts.day === strParts.day && keyParts.month === strParts.month ? keyParts.year : null);
    const dateKey = year
      ? `${year}-${String(strParts.month).padStart(2, '0')}-${String(strParts.day).padStart(2, '0')}`
      : '';
    return {
      day: strParts.day,
      month: strParts.month,
      year,
      norm: strParts.norm,
      dateKey,
      uniqueKey: dateKey || strParts.norm,
      isValidDate: true
    };
  }

  if (keyParts) {
    return {
      day: keyParts.day,
      month: keyParts.month,
      year: keyParts.year,
      norm: keyParts.norm,
      dateKey: keyParts.dateKey,
      uniqueKey: keyParts.dateKey,
      isValidDate: true
    };
  }

  // Fallback tương thích dữ liệu cũ chưa lưu dateStr/dateKey
  const rawStr = as && as.dateStr ? String(as.dateStr).trim() : '';
  if (rawStr) {
    return {
      day: null,
      month: null,
      year: null,
      norm: rawStr,
      dateKey: '',
      uniqueKey: rawStr,
      isValidDate: false
    };
  }

  return {
    day: 22,
    month: 10,
    year: null,
    norm: '22/10',
    dateKey: '',
    uniqueKey: '22/10',
    isValidDate: true
  };
}

function getActiveFlyerTargetDateMeta() {
  const fallbackYear = FlyerState.calYear || new Date().getFullYear() || 2026;
  const strParts = parseFlyerDateParts(FlyerState.tableDateTitle || '22/10');
  const keyParts = parseFlyerDateParts(FlyerState.currentDateKey || '');

  let day = 22;
  let month = 10;
  let year = fallbackYear;

  if (strParts) {
    day = strParts.day;
    month = strParts.month;
    year = strParts.year ||
      (keyParts && keyParts.day === strParts.day && keyParts.month === strParts.month ? keyParts.year : fallbackYear);
  } else if (keyParts) {
    day = keyParts.day;
    month = keyParts.month;
    year = keyParts.year;
  }

  const norm = `${day}/${month}`;
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dayObj = getFlyerWeekdayInfo(year, month, day);

  return {
    day,
    month,
    year,
    norm,
    dateKey,
    uniqueKey: dateKey,
    dayObj
  };
}

function doesAssignmentMatchDate(as, targetDateStr, targetDateKey = '') {
  const asMeta = getAssignmentDateMeta(as);
  const strParts = parseFlyerDateParts(targetDateStr);
  const keyParts = parseFlyerDateParts(targetDateKey);
  const targetParts = strParts || keyParts;

  if (!targetParts) {
    return asMeta.norm === normalizeFlyerDate(targetDateStr);
  }

  if (asMeta.day !== targetParts.day || asMeta.month !== targetParts.month) {
    return false;
  }

  const targetYear = targetParts.year ||
    (keyParts && keyParts.day === targetParts.day && keyParts.month === targetParts.month ? keyParts.year : null);

  // Chỉ đối chiếu năm khi cả 2 cùng có năm hợp lệ (tương thích dữ liệu cũ chưa có dateKey)
  if (asMeta.year && targetYear) {
    return asMeta.year === targetYear;
  }

  return true;
}

function doesAssignmentMatchCalendarDay(as, year, monthZeroBased, day) {
  const meta = getAssignmentDateMeta(as);
  if (!meta.isValidDate) return false;
  if (meta.day !== day || meta.month !== (monthZeroBased + 1)) return false;
  if (meta.year && meta.year !== year) return false;
  return true;
}

function isDemoOnlyAssignments(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  if (list.length > 11) return false;
  return list.every(item => {
    if (!item) return false;
    const isDemoId = /^as_(?:[1-9]|10|11)$/.test(String(item.id || ''));
    const meta = getAssignmentDateMeta(item);
    const hasCustomLoc = Boolean(item.location && String(item.location).trim());
    const hasCustomNote = Boolean(item.note && String(item.note).trim());
    return isDemoId && meta.norm === '22/10' && !hasCustomLoc && !hasCustomNote;
  });
}

function getDistinctScheduledDateKeys(list) {
  const keys = new Set();
  (Array.isArray(list) ? list : []).forEach(as => {
    const meta = getAssignmentDateMeta(as);
    if (meta.isValidDate) {
      keys.add(meta.dateKey || meta.norm);
    }
  });
  return keys;
}

function mergeFlyerAssignmentsByDate(primaryList, secondaryList) {
  const primary = Array.isArray(primaryList) ? primaryList : [];
  const secondary = Array.isArray(secondaryList) ? secondaryList : [];
  const primaryDateNorms = new Set();
  const primaryDateKeys = new Set();

  primary.forEach(as => {
    const meta = getAssignmentDateMeta(as);
    if (meta.isValidDate) {
      primaryDateNorms.add(meta.norm);
      if (meta.dateKey) primaryDateKeys.add(meta.dateKey);
    }
  });

  const extraFromSecondary = secondary.filter(as => {
    const meta = getAssignmentDateMeta(as);
    if (!meta.isValidDate) return false;
    if (meta.dateKey && primaryDateKeys.has(meta.dateKey)) return false;
    if (!meta.dateKey && primaryDateNorms.has(meta.norm)) return false;
    if (meta.dateKey && primaryDateNorms.has(meta.norm)) {
      // Kiểm tra xem primary có dữ liệu cùng ngày (kể cả legacy không năm) hay không
      const sameDayExists = primary.some(p => doesAssignmentMatchDate(p, meta.norm, meta.dateKey));
      if (sameDayExists) return false;
    }
    return true;
  });

  return [...primary, ...extraFromSecondary];
}

function recordFlyerLocalBackup(reason = 'auto', snapshotList = null) {
  try {
    const source = Array.isArray(snapshotList) ? snapshotList : (FlyerState.assignmentsList || []);
    if (source.length === 0) return;

    const raw = localStorage.getItem(FLYER_STORAGE_BACKUP_HISTORY);
    let history = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) history = parsed;
    }

    const dates = Array.from(getDistinctScheduledDateKeys(source));
    history.unshift({
      ts: new Date().toISOString(),
      reason,
      count: source.length,
      dates,
      assignmentsList: JSON.parse(JSON.stringify(source))
    });

    if (history.length > 12) {
      history = history.slice(0, 12);
    }
    localStorage.setItem(FLYER_STORAGE_BACKUP_HISTORY, JSON.stringify(history));
  } catch (e) {}
}

function saveFlyerCloudSafetyBackup(reason, prevAssignmentsList) {
  if (!flyerDb || !isFlyerFirebaseReady) return;
  if (!Array.isArray(prevAssignmentsList) || prevAssignmentsList.length === 0) return;
  try {
    const colName = window.FIRESTORE_COLLECTION || FLYER_FIRESTORE_COLLECTION;
    flyerDb.collection(colName).doc(FLYER_FIRESTORE_BACKUP_DOC).set({
      reason: String(reason || 'safety_backup'),
      backedUpAt: new Date().toISOString(),
      backedUpBy: FLYER_CLIENT_ID,
      count: prevAssignmentsList.length,
      dates: Array.from(getDistinctScheduledDateKeys(prevAssignmentsList)),
      assignmentsList: prevAssignmentsList
    }).catch(err => {
      console.warn('Không thể ghi bản sao lưu an toàn Tờ Rơi:', err);
    });
  } catch (e) {}
}

function getFlyerScheduledDatesSummary(excludeTarget = false) {
  const fallbackYear = FlyerState.calYear || new Date().getFullYear() || 2026;
  const activeMeta = getActiveFlyerTargetDateMeta();
  const buckets = new Map();

  (FlyerState.assignmentsList || []).forEach(as => {
    const meta = getAssignmentDateMeta(as);
    if (!meta.isValidDate || !meta.day || !meta.month) return;

    if (excludeTarget && doesAssignmentMatchDate(as, activeMeta.norm, activeMeta.dateKey)) {
      return;
    }

    const effectiveYear = meta.year || fallbackYear;
    const bucketKey = `${effectiveYear}-${String(meta.month).padStart(2, '0')}-${String(meta.day).padStart(2, '0')}`;

    if (!buckets.has(bucketKey)) {
      const dayObj = getFlyerWeekdayInfo(effectiveYear, meta.month, meta.day);
      buckets.set(bucketKey, {
        uniqueKey: bucketKey,
        dateKey: bucketKey,
        norm: meta.norm,
        day: meta.day,
        month: meta.month,
        year: effectiveYear,
        hasExplicitYear: Boolean(meta.year),
        dayName: dayObj.name,
        dayShort: dayObj.short,
        totalCount: 0,
        counts: { cangay: 0, sang: 0, chieu: 0, toi: 0 },
        staffNames: [],
        sampleLocation: '',
        items: []
      });
    }

    const entry = buckets.get(bucketKey);
    entry.items.push(as);
    entry.totalCount++;
    if (meta.year) entry.hasExplicitYear = true;

    const shiftId = as.shiftId || 'sang';
    if (entry.counts[shiftId] !== undefined) {
      entry.counts[shiftId]++;
    }

    const staffName = String(as.staffName || '').trim().toUpperCase();
    if (staffName && !entry.staffNames.includes(staffName)) {
      entry.staffNames.push(staffName);
    }

    if (!entry.sampleLocation && as.location && String(as.location).trim()) {
      entry.sampleLocation = String(as.location).trim().replace(/\s+/g, ' ');
    }
  });

  return Array.from(buckets.values()).sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    if (b.month !== a.month) return b.month - a.month;
    return b.day - a.day;
  });
}

// ==========================================================================
// 1. KHỞI TẠO FIREBASE FIRESTORE ĐỘC LẬP & ĐỒNG BỘ TỐI ƯU QUOTA
// ==========================================================================

function initFlyerFirebase() {
  try {
    if (typeof firebase !== 'undefined') {
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) {
          firebase.initializeApp(window.FIREBASE_CONFIG);
        }
      }
      flyerDb = firebase.firestore();
      isFlyerFirebaseReady = true;
      console.log('✅ Firebase Cloud Firestore cho Tờ Rơi đã khởi tạo');

      // Chỉ đăng ký 1 listener realtime duy nhất (vừa nhận snapshot đầu tiên = 1 read, vừa lắng nghe thay đổi)
      // Không gọi đồng thời .get() + .onSnapshot() để tránh nhân đôi lượt đọc khi tải trang
      setupFlyerRealtimeListener();
    }
  } catch (err) {
    console.warn('Lỗi kết nối Firebase Tờ Rơi:', err);
    updateFlyerSyncStatus('error');
  }
}

function updateFlyerSyncStatus(status = 'synced') {
  const badge = document.getElementById('flyerSyncStatusBadge');
  const text = document.getElementById('flyerSyncStatusText');
  if (!badge || !text) return;

  badge.className = 'flyer-sync-pill';
  if (status === 'saving') {
    badge.classList.add('saving');
    text.textContent = 'Firebase: Đang lưu...';
  } else if (status === 'error') {
    badge.classList.add('error');
    text.textContent = 'Firebase: Chưa đồng bộ';
  } else {
    text.textContent = 'Firebase: Đã lưu tức thì';
  }
}

let lastSavedFlyerSignature = null;

/**
 * Lấy chữ ký băm (hash signature) đại diện cho toàn bộ dữ liệu Tờ Rơi hiện tại
 * Dùng để Dirty Check: chỉ khi nào dữ liệu thực sự thay đổi mới cho phép ghi lên Firebase
 */
function getFlyerDataSignature(customData = null) {
  try {
    if (customData) {
      return JSON.stringify({
        staff: Array.isArray(customData.staffList) ? customData.staffList : (FlyerState.staffList || []),
        groups: Array.isArray(customData.groupList) ? customData.groupList : (FlyerState.groupList || []),
        sched: customData.scheduleData || FlyerState.scheduleData || {},
        assign: Array.isArray(customData.assignmentsList) ? customData.assignmentsList : (FlyerState.assignmentsList || []),
        title: customData.customTableTitle || FlyerState.customTableTitle || localStorage.getItem('flyer_custom_table_title') || ''
      });
    }
    return JSON.stringify({
      staff: FlyerState.staffList || [],
      groups: FlyerState.groupList || [],
      sched: FlyerState.scheduleData || {},
      assign: FlyerState.assignmentsList || [],
      title: FlyerState.customTableTitle || localStorage.getItem('flyer_custom_table_title') || ''
    });
  } catch (e) {
    return null;
  }
}

/**
 * Thực thi ghi dữ liệu Tờ Rơi lên Firestore (tuần tự, chỉ cập nhật signature sau khi ghi thành công)
 */
async function executeFlyerSaveToFirebase() {
  if (!flyerDb || !isFlyerFirebaseReady) return false;

  const force = pendingFlyerForce;
  const silent = pendingFlyerSilent;
  pendingFlyerForce = false;
  pendingFlyerSilent = true;

  const nowSig = getFlyerDataSignature();
  if (!force && lastSavedFlyerSignature && nowSig === lastSavedFlyerSignature) {
    recordFlyerQuota('avoided', 1);
    updateFlyerSyncStatus('synced');
    return false;
  }

  if (isFlyerSaving) {
    pendingFlyerSaveAfterInFlight = {
      force: (pendingFlyerSaveAfterInFlight && pendingFlyerSaveAfterInFlight.force) || force,
      silent: (pendingFlyerSaveAfterInFlight ? pendingFlyerSaveAfterInFlight.silent : true) && silent
    };
    return false;
  }

  isFlyerSaving = true;
  try {
    const colName = window.FIRESTORE_COLLECTION || FLYER_FIRESTORE_COLLECTION;
    const docRef = flyerDb.collection(colName).doc(FLYER_FIRESTORE_DOC);

    // Chống ghi đè mất dữ liệu Firebase nếu client chưa nhận xong snapshot đầu tiên
    if (!hasSyncedInitialFlyerSnapshot) {
      try {
        const existingSnap = await docRef.get();
        recordFlyerQuota('read', 1);
        if (existingSnap.exists) {
          const remoteData = existingSnap.data();
          if (remoteData && Array.isArray(remoteData.assignmentsList) && remoteData.assignmentsList.length > 0) {
            if (isDemoOnlyAssignments(FlyerState.assignmentsList) || FlyerState.assignmentsList.length === 0) {
              FlyerState.assignmentsList = remoteData.assignmentsList;
            } else {
              FlyerState.assignmentsList = mergeFlyerAssignmentsByDate(
                FlyerState.assignmentsList,
                remoteData.assignmentsList
              );
            }
            saveFlyerAssignments(true);
          }
        }
      } catch (preReadErr) {
        console.warn('Không thể kiểm tra snapshot trước khi lưu Tờ Rơi:', preReadErr);
      }
      hasSyncedInitialFlyerSnapshot = true;
    }

    const payload = {
      staffList: FlyerState.staffList || [],
      groupList: FlyerState.groupList || [],
      scheduleData: FlyerState.scheduleData || {},
      assignmentsList: FlyerState.assignmentsList || [],
      customTableTitle: FlyerState.customTableTitle || localStorage.getItem('flyer_custom_table_title') || 'BẢNG PHÂN LỊCH TỜ RƠI',
      updatedBy: FLYER_CLIENT_ID,
      lastUpdated: new Date().toISOString()
    };

    await docRef.set(payload, { merge: true });
    lastSavedFlyerSignature = getFlyerDataSignature();
    try { localStorage.removeItem(FLYER_STORAGE_DIRTY_SYNC); } catch (err) {}
    recordFlyerQuota('write', 1);
    updateFlyerSyncStatus('synced');

    if (!silent && typeof showToast === 'function') {
      showToast('☁️ Đã lưu dữ liệu lên Firebase Cloud!', 'success');
    }
    return true;
  } catch (e) {
    console.error('Lỗi lưu Firebase Tờ Rơi:', e);
    updateFlyerSyncStatus('error');
    return false;
  } finally {
    isFlyerSaving = false;
    if (pendingFlyerSaveAfterInFlight) {
      const nextReq = pendingFlyerSaveAfterInFlight;
      pendingFlyerSaveAfterInFlight = null;
      if (nextReq.force || getFlyerDataSignature() !== lastSavedFlyerSignature) {
        saveFlyerToFirebase(nextReq.force, nextReq.silent);
      }
    }
  }
}

/**
 * LƯU DỮ LIỆU TỜ RƠI LÊN FIREBASE CLOUD FIRESTORE
 * Có Dirty Check + Debounce 400ms: CHỈ LƯU KHI THAY ĐỔI DỮ LIỆU ĐỂ TRÁNH VƯỢT GÓI QUOTA FIREBASE
 * Mặc định silent = true (không hiện toast gây phiền khi tự động lưu)
 */
async function saveFlyerToFirebase(force = false, silent = true) {
  if (!flyerDb || !isFlyerFirebaseReady) return false;

  const currentSig = getFlyerDataSignature();
  if (!force && lastSavedFlyerSignature && currentSig === lastSavedFlyerSignature) {
    if (flyerSaveDebounce) {
      clearTimeout(flyerSaveDebounce);
      flyerSaveDebounce = null;
      pendingFlyerForce = false;
      pendingFlyerSilent = true;
      updateFlyerSyncStatus('synced');
    }
    recordFlyerQuota('avoided', 1);
    return false;
  }

  pendingFlyerForce = pendingFlyerForce || force;
  pendingFlyerSilent = pendingFlyerSilent && silent;
  updateFlyerSyncStatus('saving');

  if (flyerSaveDebounce) clearTimeout(flyerSaveDebounce);

  return new Promise((resolve) => {
    flyerSaveDebounce = setTimeout(async () => {
      flyerSaveDebounce = null;
      const res = await executeFlyerSaveToFirebase();
      resolve(res);
    }, 400);
  });
}

function flushPendingFlyerSave() {
  if (flyerSaveDebounce) {
    clearTimeout(flyerSaveDebounce);
    flyerSaveDebounce = null;
    executeFlyerSaveToFirebase();
  }
}

function applyFlyerRemoteData(data) {
  if (!data) return false;
  let changed = false;

  if (Array.isArray(data.staffList) && data.staffList.length > 0) {
    FlyerState.staffList = data.staffList;
    saveFlyerStaff(true);
    changed = true;
  }
  if (Array.isArray(data.groupList) && data.groupList.length > 0) {
    FlyerState.groupList = data.groupList;
    saveFlyerGroups(true);
    changed = true;
  }
  if (data.scheduleData) {
    FlyerState.scheduleData = data.scheduleData;
    saveFlyerSchedule(true);
    changed = true;
  }
  if (Array.isArray(data.assignmentsList)) {
    FlyerState.assignmentsList = data.assignmentsList;
    saveFlyerAssignments(true);
    changed = true;
  }
  if (data.customTableTitle) {
    FlyerState.customTableTitle = data.customTableTitle;
    try { localStorage.setItem('flyer_custom_table_title', data.customTableTitle); } catch (e) {}
    changed = true;
  }

  lastSavedFlyerSignature = getFlyerDataSignature();
  if (changed) {
    renderFlyerStats();
    renderFlyerTable();
    renderFlyerCalendar();
    const copyModal = document.getElementById('modalFlyerCopySchedule');
    if (copyModal && !copyModal.classList.contains('hidden')) {
      renderFlyerCopyModalContent();
    }
  }
  updateFlyerSyncStatus('synced');
  return changed;
}

/**
 * Tải dữ liệu Tờ Rơi thủ công từ Firebase Firestore (Chỉ gọi khi người dùng yêu cầu làm mới thủ công)
 */
async function syncFlyerFromFirebase() {
  if (!flyerDb || !isFlyerFirebaseReady) return false;
  try {
    const colName = window.FIRESTORE_COLLECTION || FLYER_FIRESTORE_COLLECTION;
    const docSnap = await flyerDb.collection(colName).doc(FLYER_FIRESTORE_DOC).get();
    recordFlyerQuota('read', 1);
    if (docSnap.exists) {
      applyFlyerRemoteData(docSnap.data());
    } else {
      await saveFlyerToFirebase(true, true);
    }
    return true;
  } catch (err) {
    console.warn('Lỗi đọc Firebase Tờ Rơi:', err);
    updateFlyerSyncStatus('error');
    return false;
  }
}

/**
 * Lắng nghe cập nhật realtime cho Tờ Rơi (Quản lý lifecycle chặt chẽ, chống đăng ký trùng lặp)
 */
function setupFlyerRealtimeListener() {
  if (!flyerDb || !isFlyerFirebaseReady) return;
  try {
    if (unsubscribeFlyerListener) {
      unsubscribeFlyerListener();
      unsubscribeFlyerListener = null;
    }

    isInitialFlyerSnapshot = true;
    const colName = window.FIRESTORE_COLLECTION || FLYER_FIRESTORE_COLLECTION;
    unsubscribeFlyerListener = flyerDb.collection(colName).doc(FLYER_FIRESTORE_DOC).onSnapshot((doc) => {
      if (doc.metadata && doc.metadata.hasPendingWrites) return; // Bỏ qua cập nhật local của chính máy này
      if (flyerSaveDebounce || isFlyerSaving) return; // Không ghi đè khi người dùng đang có thao tác lưu chờ

      const wasInitial = isInitialFlyerSnapshot;
      isInitialFlyerSnapshot = false;
      hasSyncedInitialFlyerSnapshot = true;

      if (doc.exists) {
        const data = doc.data();
        if (!wasInitial && data && data.updatedBy === FLYER_CLIENT_ID) {
          return; // Bỏ qua phản hồi từ chính lần ghi của trình duyệt này
        }

        // Nếu trình duyệt vừa lưu cục bộ (VD: bấm F5 ngay sau khi chỉnh sửa) mà chưa kịp đẩy lên Firebase,
        // chỉ giữ bản cục bộ nếu nó thực sự là thay đổi thật (KHÔNG phải dữ liệu mẫu 22/10 hay cũ hơn Firebase).
        let dirtyRaw = null;
        try {
          dirtyRaw = localStorage.getItem(FLYER_STORAGE_DIRTY_SYNC);
        } catch (err) {}
        if (wasInitial && dirtyRaw) {
          const remoteAssignments = Array.isArray(data.assignmentsList) ? data.assignmentsList : [];
          const localAssignments = Array.isArray(FlyerState.assignmentsList) ? FlyerState.assignmentsList : [];
          const localIsDemoOrEmpty = localAssignments.length === 0 || isDemoOnlyAssignments(localAssignments);

          if (localIsDemoOrEmpty && remoteAssignments.length > 0) {
            // Tuyệt đối không dùng dữ liệu mẫu/trống ghi đè lịch thật trên Firebase
            try { localStorage.removeItem(FLYER_STORAGE_DIRTY_SYNC); } catch (err) {}
            recordFlyerQuota('read', 1);
            applyFlyerRemoteData(data);
            return;
          }

          const dirtyTs = dirtyRaw === '1' ? 0 : (Number(dirtyRaw) || 0);
          const remoteTs = data && data.lastUpdated ? (Date.parse(data.lastUpdated) || 0) : 0;

          if (remoteAssignments.length > 0 && (dirtyTs === 0 || remoteTs > dirtyTs)) {
            // Firebase mới hơn hoặc không có mốc thời gian cục bộ -> gộp an toàn theo ngày để không mất dữ liệu
            const merged = mergeFlyerAssignmentsByDate(remoteAssignments, localAssignments);
            FlyerState.assignmentsList = merged;
            saveFlyerAssignments(true);
            if (Array.isArray(data.staffList) && data.staffList.length > 0 && (!FlyerState.staffList || FlyerState.staffList.length === 0)) {
              FlyerState.staffList = data.staffList;
              saveFlyerStaff(true);
            }
            if (data && data.customTableTitle && !FlyerState.customTableTitle) {
              FlyerState.customTableTitle = data.customTableTitle;
              try { localStorage.setItem('flyer_custom_table_title', data.customTableTitle); } catch (e) {}
            }
            renderFlyerStats();
            renderFlyerTable();
            renderFlyerCalendar();
            pendingFlyerForce = true;
            executeFlyerSaveToFirebase();
            return;
          }

          if (data && data.customTableTitle && !FlyerState.customTableTitle) {
            FlyerState.customTableTitle = data.customTableTitle;
            try { localStorage.setItem('flyer_custom_table_title', data.customTableTitle); } catch (e) {}
          }
          renderFlyerStats();
          renderFlyerTable();
          renderFlyerCalendar();
          pendingFlyerForce = true;
          executeFlyerSaveToFirebase();
          return;
        }

        recordFlyerQuota('read', 1);
        const incomingSig = getFlyerDataSignature(data);
        if (!wasInitial && incomingSig && incomingSig === lastSavedFlyerSignature) {
          return; // Dữ liệu không đổi so với bản hiện tại -> bỏ qua render lại
        }

        applyFlyerRemoteData(data);
      } else if (wasInitial && (!doc.metadata || !doc.metadata.fromCache)) {
        recordFlyerQuota('read', 1);
        // Khởi tạo dữ liệu mẫu 22/10 chỉ khi trên server thực sự chưa có document nào
        if (!Array.isArray(FlyerState.assignmentsList) || FlyerState.assignmentsList.length === 0) {
          initDemoAssignments(true);
          renderFlyerStats();
          renderFlyerTable();
          renderFlyerCalendar();
        }
        saveFlyerToFirebase(true, true);
      }
    }, err => {
      console.warn('Lỗi realtime listener Tờ Rơi:', err);
    });
  } catch (err) {
    console.warn('Lỗi setup listener realtime Tờ Rơi:', err);
  }
}

// ==========================================================================
// 2. KHỞI TẠO VÀ LƯU TRỮ DỮ LIỆU CỤC BỘ
// ==========================================================================

function initFlyerModule() {
  loadFlyerSelectedDate();
  loadFlyerStaff();
  loadFlyerGroups();
  loadFlyerSchedule();
  loadFlyerAssignments();

  // Ghi nhận chữ ký dữ liệu cục bộ ban đầu để chống ghi thừa khi dữ liệu chưa thay đổi
  lastSavedFlyerSignature = getFlyerDataSignature();

  // Đồng bộ tháng hiện tại từ selectMonth nếu có
  const selectMonth = document.getElementById('selectMonth');
  if (selectMonth && selectMonth.value) {
    FlyerState.currentMonth = selectMonth.value;
  }

  setupFlyerNavTabs();
  setupFlyerControls();
  setupFlyerQuickAssign();
  setupFlyerStaffModal();
  setupFlyerCellPicker();
  setupFlyerTableFilters();
  renderFlyerGroupTabs();

  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();
  updateFlyerMonthLabel();

  // Khởi tạo kết nối Firebase riêng biệt
  initFlyerFirebase();
}

function saveFlyerSelectedDate() {
  try {
    localStorage.setItem(FLYER_STORAGE_SELECTED_DATE, JSON.stringify({
      tableDateTitle: FlyerState.tableDateTitle || '22/10',
      currentDateKey: FlyerState.currentDateKey || '2026-10-22',
      calYear: FlyerState.calYear || 2026,
      calMonth: (FlyerState.calMonth !== undefined) ? FlyerState.calMonth : 9
    }));
  } catch (e) {}
}

function loadFlyerSelectedDate() {
  try {
    const raw = localStorage.getItem(FLYER_STORAGE_SELECTED_DATE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.tableDateTitle) {
        FlyerState.tableDateTitle = String(parsed.tableDateTitle).trim();
        FlyerState.currentDateKey = parsed.currentDateKey || generateDateKeyFromStr(FlyerState.tableDateTitle);
        if (typeof parsed.calYear === 'number') FlyerState.calYear = parsed.calYear;
        if (typeof parsed.calMonth === 'number') FlyerState.calMonth = parsed.calMonth;
        const dateInput = document.getElementById('flyerTableDateTitleInput');
        if (dateInput) dateInput.value = FlyerState.tableDateTitle;
      }
    }
  } catch (e) {}
}

function getFlyerWeekKey() {
  return `${FlyerState.currentMonth}_${FlyerState.currentWeek}`;
}

function loadFlyerStaff() {
  try {
    const raw = localStorage.getItem(FLYER_STORAGE_STAFF);
    if (raw) {
      FlyerState.staffList = JSON.parse(raw);
    } else {
      if (typeof ALL_STAFF !== 'undefined' && Array.isArray(ALL_STAFF) && ALL_STAFF.length > 0) {
        FlyerState.staffList = ALL_STAFF.map((name, idx) => ({
          id: 'nv_' + (idx + 1),
          name: name,
          role: 'NV',
          group: (typeof STAFF_GROUP_2 !== 'undefined' && STAFF_GROUP_2.includes(name)) ? 'Nhóm 2' : 'Nhóm 1',
          phone: '',
          note: ''
        }));
        FlyerState.staffList.push(
          { id: 'pg_1', name: 'PG BÍCH TRÂM', role: 'PG', group: 'Nhóm 1', phone: '0901234567', note: 'Chuyên ca sáng/chiều' },
          { id: 'pg_2', name: 'PG MAI LINH', role: 'PG', group: 'Nhóm 2', phone: '0912345678', note: 'Chuyên ca chiều/tối' },
          { id: 'pg_3', name: 'PG NHƯ Ý', role: 'PG', group: 'Nhóm 3', phone: '0987654321', note: 'Chuyên cuối tuần' }
        );
      } else {
        FlyerState.staffList = [...DEFAULT_FLYER_STAFF];
      }
      saveFlyerStaff(true);
    }
  } catch (e) {
    FlyerState.staffList = [...DEFAULT_FLYER_STAFF];
  }
}

function saveFlyerStaff(skipFirebase = false) {
  try {
    localStorage.setItem(FLYER_STORAGE_STAFF, JSON.stringify(FlyerState.staffList));
    if (!skipFirebase) {
      try { localStorage.setItem(FLYER_STORAGE_DIRTY_SYNC, String(Date.now())); } catch (err) {}
      saveFlyerToFirebase();
    }
  } catch (e) {
    console.error('Lỗi lưu FlyerStaff:', e);
  }
}

function loadFlyerGroups() {
  try {
    const raw = localStorage.getItem(FLYER_STORAGE_GROUPS);
    if (raw) {
      FlyerState.groupList = JSON.parse(raw);
    } else {
      FlyerState.groupList = [...DEFAULT_FLYER_GROUPS];
      saveFlyerGroups(true);
    }
  } catch (e) {
    FlyerState.groupList = [...DEFAULT_FLYER_GROUPS];
  }
  ensureDefaultGroups();
}

function ensureDefaultGroups() {
  if (!Array.isArray(FlyerState.groupList)) {
    FlyerState.groupList = [];
  }
  let g1 = FlyerState.groupList.find(g => g.id === 'g1');
  if (!g1) {
    g1 = { id: 'g1', name: 'TÊN NHÓM 1', location: 'Tuyến Chợ & Khu Dân Cư', color: '#0284c7' };
    FlyerState.groupList.unshift(g1);
  }

  let g2 = FlyerState.groupList.find(g => g.id === 'g2');
  if (!g2) {
    g2 = { id: 'g2', name: 'NHÓM 2', location: 'Tuyến Trường Học & Công Viên', color: '#059669' };
    FlyerState.groupList.push(g2);
  }
}

function saveFlyerGroups(skipFirebase = false) {
  try {
    localStorage.setItem(FLYER_STORAGE_GROUPS, JSON.stringify(FlyerState.groupList));
    if (!skipFirebase) {
      try { localStorage.setItem(FLYER_STORAGE_DIRTY_SYNC, String(Date.now())); } catch (err) {}
      saveFlyerToFirebase();
    }
  } catch (e) {
    console.error('Lỗi lưu FlyerGroups:', e);
  }
}

function loadFlyerSchedule() {
  try {
    const raw = localStorage.getItem(FLYER_STORAGE_SCHEDULE);
    if (raw) {
      FlyerState.scheduleData = JSON.parse(raw);
    } else {
      FlyerState.scheduleData = {};
    }
  } catch (e) {
    FlyerState.scheduleData = {};
  }
}

function saveFlyerSchedule(skipFirebase = false) {
  try {
    localStorage.setItem(FLYER_STORAGE_SCHEDULE, JSON.stringify(FlyerState.scheduleData));
    if (!skipFirebase) {
      try { localStorage.setItem(FLYER_STORAGE_DIRTY_SYNC, String(Date.now())); } catch (err) {}
      saveFlyerToFirebase();
    }
  } catch (e) {
    console.error('Lỗi lưu FlyerSchedule:', e);
  }
}

function loadFlyerAssignments() {
  try {
    const raw = localStorage.getItem(FLYER_STORAGE_ASSIGNMENTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        FlyerState.assignmentsList = parsed;
        return;
      }
    }
    // Trình duyệt mới / chưa có cache: giữ mảng rỗng chờ Firebase tải về (KHÔNG tự ghi đè bằng dữ liệu mẫu)
    FlyerState.assignmentsList = [];
    if (typeof firebase === 'undefined') {
      initDemoAssignments(true);
    }
  } catch (e) {
    FlyerState.assignmentsList = [];
  }
}

function saveFlyerAssignments(skipFirebase = false) {
  try {
    localStorage.setItem(FLYER_STORAGE_ASSIGNMENTS, JSON.stringify(FlyerState.assignmentsList));
    if (!skipFirebase) {
      try { localStorage.setItem(FLYER_STORAGE_DIRTY_SYNC, String(Date.now())); } catch (err) {}
      saveFlyerToFirebase();
    }
  } catch (e) {
    console.error('Lỗi lưu FlyerAssignments:', e);
  }
}

/**
 * Tạo bộ dữ liệu mẫu chuẩn cho Ngày 22/10 (KHÔNG bao giờ tác động hay xóa lịch các ngày khác)
 */
function buildSample22Assignments() {
  const weekKey = 'THÁNG 10_Tuần 4';
  const dateStr = '22/10';
  const dateKey = '2026-10-22';
  const dayObj = getFlyerWeekdayInfo(2026, 10, 22);
  const sampleStaff = [
    { id: 'as_1', staffId: 'nv_1', staffName: 'NGUYỄN THÚY HOA', role: 'NV', shiftId: 'sang', shiftName: 'Buổi Sáng', shiftTime: '7:00' },
    { id: 'as_2', staffId: 'nv_2', staffName: 'PHẠM VĂN ĐẠI', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_3', staffId: 'nv_3', staffName: 'LÂM THỊ NHƯ Ý', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_4', staffId: 'nv_4', staffName: 'NGÔ THỊ BÉ THẮM', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_5', staffId: 'nv_5', staffName: 'NGUYỄN DIỄM MY', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_6', staffId: 'nv_6', staffName: 'HUỲNH HOÀNG PHÚC', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_7', staffId: 'nv_7', staffName: 'VÕ VŨ LINH', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_8', staffId: 'nv_8', staffName: 'KHANG HI', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_9', staffId: 'nv_9', staffName: 'LÊ THỊ MINH THÙY', role: 'NV', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_10', staffId: 'pg_1', staffName: 'LAM (PG)', role: 'PG', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' },
    { id: 'as_11', staffId: 'pg_2', staffName: 'NHƯ (PG)', role: 'PG', shiftId: 'chieu', shiftName: 'Buổi Chiều', shiftTime: '15:00' }
  ];

  return sampleStaff.map(item => ({
    id: item.id,
    staffId: item.staffId,
    staffName: item.staffName,
    role: item.role,
    phone: '',
    dayIdx: dayObj.key,
    dayName: dayObj.name,
    dayShort: dayObj.short,
    shiftId: item.shiftId,
    shiftName: item.shiftName,
    shiftTime: item.shiftTime,
    groupId: 'all',
    groupName: 'Chung',
    dateStr,
    dateKey,
    location: '',
    note: '',
    weekKey
  }));
}

/**
 * Khởi tạo dữ liệu mẫu Ngày 22/10 AN TOÀN:
 * - TUYỆT ĐỐI GIỮ NGUYÊN 100% lịch đã sắp của tất cả các ngày khác trong tháng!
 */
function initDemoAssignments(onlyIfDateEmpty = true) {
  const currentList = Array.isArray(FlyerState.assignmentsList) ? FlyerState.assignmentsList : [];
  const existing22 = currentList.filter(as => doesAssignmentMatchDate(as, '22/10', '2026-10-22'));
  if (onlyIfDateEmpty && existing22.length > 0) {
    return existing22;
  }

  const otherDatesItems = currentList.filter(as => !doesAssignmentMatchDate(as, '22/10', '2026-10-22'));
  const sampleItems = buildSample22Assignments();
  FlyerState.assignmentsList = [...otherDatesItems, ...sampleItems];
  saveFlyerAssignments(true);
  return sampleItems;
}

// ==========================================================================
// 3. CHUYỂN ĐỔI TAB & ĐỒNG BỘ GIAO DIỆN
// ==========================================================================

const PHANCA_TAB_META = {
  schedule: {
    slug: 'phanca',
    label: 'PHÂN CA HÀNH CHÍNH',
    headerTitle: 'PHÂN CA HÀNH CHÍNH',
    pageTitle: 'PHÂN CA HÀNH CHÍNH',
    description: 'Phân ca hành chính tự động, xoay tua KHO & TN, xuất ảnh lịch theo tuần và tháng.'
  },
  flyer: {
    slug: 'toroi',
    label: 'TỜ RƠI',
    headerTitle: 'PHÂN LỊCH TỜ RƠI',
    pageTitle: 'PHÂN LỊCH TỜ RƠI',
    description: 'Phân công lịch phát tờ rơi theo ngày/tháng, sao chép lịch nhanh, quản lý tuyến đường và xuất ảnh báo cáo.'
  },
  '8nttt': {
    slug: '8nttt',
    label: '8NTTT',
    headerTitle: '8NTTT — SƠ ĐỒ PHÂN CÔNG',
    pageTitle: '8NTTT - SƠ ĐỒ PHÂN CÔNG',
    description: 'Sơ đồ phân công nhân viên, PG hỗ trợ và quản lý khu vực trực quầy 8NTTT trực quan.'
  },
  lottery: {
    slug: 'phieuboctham',
    label: 'PHIẾU BỐC THĂM',
    headerTitle: 'PHIẾU BỐC THĂM TRÚNG THƯỞNG',
    pageTitle: 'IN PHIẾU BỐC THĂM',
    description: 'Tạo và in phiếu bốc thăm trúng thưởng chuẩn 4 phiếu/trang A4 sắc nét.'
  },
  popup: {
    slug: 'popup',
    label: 'POP-UP',
    headerTitle: 'POP-UP',
    pageTitle: 'IN POP-UP',
    description: 'Tổng hợp tool in Pop-up triển khai của vùng Tây Nam Bộ: Laptop Popup HSSV, Laptop 4 ô KM, Điện Thoại 7×10 cm, Pop-up MLN & Giờ Vàng Giá Sốc.'
  },
  sticker: {
    slug: 'sticker',
    label: 'STICKER',
    headerTitle: 'STICKER',
    pageTitle: 'IN STICKER',
    description: 'In sticker Tết, Giá Sốc, Gạch Giá, Giảm Sốc %, Điện Thoại, Bảng Tên, Tem Chuyển Hàng & Phiếu Bốc Thăm chuẩn khổ giấy A4 sắc nét.'
  },
  tracuuphieumuahang: {
    slug: 'tracuuphieumuahang',
    label: 'TRA CỨU PMH',
    headerTitle: 'TRA CỨU PHIẾU MUA HÀNG',
    pageTitle: 'TRA CỨU PHIẾU MUA HÀNG',
    description: 'Hệ thống tra cứu mã phiếu mua hàng 10 ký tự kết nối trực tiếp Google Sheet & Firebase.'
  },
  trienkhai: {
    slug: 'trienkhai',
    label: 'TRIỂN KHAI',
    headerTitle: 'TRIỂN KHAI',
    pageTitle: 'TRIỂN KHAI',
    description: 'Tổng hợp triển khai & truyền thông khuyến mãi tuần / tháng và chương trình thi đua.'
  },
  suckhoesieuthi: {
    slug: 'suckhoesieuthi',
    label: 'SỨC KHOẺ SIÊU THỊ',
    headerTitle: 'SỨC KHOẺ SIÊU THỊ',
    pageTitle: 'SỨC KHOẺ SIÊU THỊ',
    description: 'Theo dõi chỉ số vận hành & sức khoẻ siêu thị.'
  },
  baocaocvst: {
    slug: 'baocaocvst',
    label: 'BÁO CÁO CVST',
    headerTitle: 'BÁO CÁO CVST',
    pageTitle: 'BÁO CÁO CVST — Công Việc Cuối Ngày',
    description: 'Báo cáo công việc siêu thị cuối ngày BP Kho & BP Thu Ngân — chụp ảnh báo cáo bắt buộc, đồng bộ realtime.'
  },
  baocao8nttt: {
    slug: 'baocao8nttt',
    label: 'BÁO CÁO 8NTTT',
    headerTitle: 'BÁO CÁO 8NTTT',
    pageTitle: 'BÁO CÁO 8NTTT — Báo Cáo Hình Ảnh Hằng Ngày',
    description: 'Báo cáo hình ảnh 8NTTT hằng ngày cho Nhân viên & PG — chụp nhiều ảnh, thêm từ thư viện, chế độ ngày OFF, đồng bộ realtime.'
  },
  baocaotruyenthong: {
    slug: 'baocaotruyenthong',
    label: 'TRUYỀN THÔNG',
    headerTitle: 'BÁO CÁO TRUYỀN THÔNG',
    pageTitle: 'BÁO CÁO TRUYỀN THÔNG — 3 Khung Giờ 9h · 12h · 15h',
    description: 'Báo cáo ảnh Truyền thông theo 3 khung giờ 9h, 12h, 15h — mỗi NV tối đa 3 ảnh, đủ 3 ảnh hoàn tất báo cáo, xuất ảnh từng khung giờ.'
  },
  sosanhgia: {
    slug: 'sosanhgia',
    label: 'SO SÁNH GIÁ',
    headerTitle: 'SO SÁNH GIÁ ĐỐI THỦ',
    pageTitle: 'SO SÁNH GIÁ ĐỐI THỦ — ĐMCL · Nguyễn Kim · FPT · CellphoneS · Viettel',
    description: 'Tra cứu & so sánh giá đúng sản phẩm trên 5 đối thủ: Điện Máy Chợ Lớn, Nguyễn Kim, FPT Shop, CellphoneS, Viettel Store.'
  }
};

const PHANCA_ROOT_META = {
  headerTitle: 'HỆ THỐNG HỖ TRỢ SIÊU THỊ',
  pageTitle: 'Hệ Thống Hỗ Trợ Siêu Thị',
  description: 'Trang chủ tổng hợp công cụ hỗ trợ in ấn (Pop-up, Sticker, Biểu mẫu) và vận hành (Phân ca hành chính, Tờ rơi, 8NTTT, Tra cứu PMH, Triển khai, Sức khoẻ siêu thị, Báo cáo CVST).'
};

let currentPhancaActiveTab = 'home';
let isPhancaSingleTabMode = false;
let lockedPhancaSingleTab = null;

function resolveDirectTabFromUrl(hashStr = '', searchStr = '') {
  try {
    let rawParam = '';
    if (searchStr) {
      const m = String(searchStr).match(/[?&]tab=([^&#]+)/i);
      if (m && m[1]) rawParam = decodeURIComponent(m[1]).trim().toLowerCase();
    }
    const rawHash = String(hashStr || '').replace(/^#/, '').trim().toLowerCase();
    const token = rawParam || rawHash;
    const aliasMap = {
      phanca: 'schedule',
      schedule: 'schedule',
      toroi: 'flyer',
      flyer: 'flyer',
      '8nttt': '8nttt',
      phieuboctham: 'lottery',
      lottery: 'lottery',
      popup: 'popup',
      sticker: 'sticker',
      tracuuphieumuahang: 'tracuuphieumuahang',
      pmh: 'tracuuphieumuahang',
      trienkhai: 'trienkhai',
      suckhoesieuthi: 'suckhoesieuthi',
      baocaocvst: 'baocaocvst',
      cvst: 'baocaocvst',
      baocao8nttt: 'baocao8nttt',
      bc8nttt: 'baocao8nttt',
      baocaotruyenthong: 'baocaotruyenthong',
      truyenthong: 'baocaotruyenthong',
      bctt: 'baocaotruyenthong',
      sosanhgia: 'sosanhgia',
      ssg: 'sosanhgia',
      giadoithu: 'sosanhgia'
    };
    return aliasMap[token] || null;
  } catch (e) {
    return null;
  }
}

function getTabDirectLink(tabName) {
  const key = PHANCA_TAB_META[tabName] ? tabName : 'schedule';
  const slug = PHANCA_TAB_META[key].slug;
  if (typeof window !== 'undefined' && window.location) {
    if (window.location.protocol === 'file:') {
      const baseHref = String(window.location.href || '').split('#')[0].split('?')[0];
      return `${baseHref}#${slug}`;
    }
    const origin = window.location.origin || '';
    const rawRoot = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH)
      ? window.__PHANCA_APP_ROOT_PATH
      : (window.location.pathname || '/')
          .replace(/\/index\.html$/i, '/')
          .replace(/\/(phanca|toroi|8nttt|phieuboctham|popup|sticker|tracuuphieumuahang|trienkhai|suckhoesieuthi|baocaocvst|baocao8nttt|baocaotruyenthong|sosanhgia)\/?$/i, '/');
    const baseDir = rawRoot.endsWith('/') ? rawRoot : `${rawRoot}/`;
    if (origin && origin !== 'null') {
      return `${origin}${baseDir}${slug}/`;
    }
    return `${baseDir}${slug}/`;
  }
  return `./${slug}/`;
}

function setDocumentMetaContent(selector, content) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  const el = document.querySelector(selector);
  if (el && typeof el.setAttribute === 'function') {
    el.setAttribute('content', content);
  }
}

function applySingleTabDocumentState(tabName) {
  const root = document.documentElement;
  const allTabClasses = [
    'single-tab-schedule',
    'single-tab-flyer',
    'single-tab-8nttt',
    'single-tab-lottery',
    'single-tab-popup',
    'single-tab-sticker',
    'single-tab-tracuuphieumuahang',
    'single-tab-trienkhai',
    'single-tab-suckhoesieuthi',
    'single-tab-baocaocvst',
    'single-tab-baocao8nttt',
    'single-tab-baocaotruyenthong',
    'single-tab-sosanhgia'
  ];
  if (root && root.classList) {
    root.classList.remove('single-tab-mode', ...allTabClasses);
    if (tabName && PHANCA_TAB_META[tabName]) {
      root.classList.add('single-tab-mode', `single-tab-${tabName}`);
    }
  }

  const brandTitle = document.querySelector('.brand-title');
  if (tabName && PHANCA_TAB_META[tabName]) {
    const meta = PHANCA_TAB_META[tabName];
    if (brandTitle) brandTitle.textContent = meta.headerTitle;
    if (typeof document !== 'undefined') document.title = meta.pageTitle;
    setDocumentMetaContent('meta[name="description"]', meta.description);
    setDocumentMetaContent('meta[property="og:title"]', meta.pageTitle);
    setDocumentMetaContent('meta[property="og:description"]', meta.description);
  } else {
    if (brandTitle) brandTitle.textContent = PHANCA_ROOT_META.headerTitle;
    if (typeof document !== 'undefined') {
      document.title = PHANCA_ROOT_META.pageTitle;
    }
    setDocumentMetaContent('meta[name="description"]', PHANCA_ROOT_META.description);
    setDocumentMetaContent('meta[property="og:title"]', PHANCA_ROOT_META.pageTitle);
    setDocumentMetaContent('meta[property="og:description"]', PHANCA_ROOT_META.description);
  }
}

function copyCurrentTabDirectLink() {
  const meta = PHANCA_TAB_META[currentPhancaActiveTab] || PHANCA_TAB_META.schedule;
  const directUrl = getTabDirectLink(currentPhancaActiveTab);

  const onCopied = () => {
    const btn = document.getElementById('btnCopyActiveTabLink');
    if (btn) {
      const origHtml = '<i class="fa-solid fa-link"></i><span>Copy link tab này</span>';
      btn.innerHTML = '<i class="fa-solid fa-check"></i><span>Đã copy link!</span>';
      btn.style.background = '#059669';
      btn.style.borderColor = '#059669';
      btn.style.color = '#ffffff';
      setTimeout(() => {
        btn.innerHTML = origHtml;
        btn.style.background = '';
        btn.style.borderColor = '';
        btn.style.color = '';
      }, 1800);
    }
    if (typeof showToast === 'function') {
      showToast(`🔗 Đã sao chép link riêng tab ${meta.label}: ${directUrl}`, 'success');
    }
  };

  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(directUrl).then(onCopied).catch(() => {
      fallbackCopyText(directUrl);
      onCopied();
    });
  } else {
    fallbackCopyText(directUrl);
    onCopied();
  }
}

function fallbackCopyText(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch (e) {}
}

function setupFlyerNavTabs() {
  const tabHome = document.getElementById('tabNavHome');
  const tabSchedule = document.getElementById('tabNavSchedule');
  const tabFlyer = document.getElementById('tabNavFlyer');
  const tab8NTTT = document.getElementById('tabNav8NTTT');
  const tabLottery = document.getElementById('tabNavLottery');
  const tabPopup = document.getElementById('tabNavPopup');
  const tabSticker = document.getElementById('tabNavSticker');
  const sectionHome = document.getElementById('sectionHomePortal');
  const sectionSchedule = document.getElementById('sectionSchedule');
  const sectionFlyer = document.getElementById('sectionFlyer');
  const section8NTTT = document.getElementById('section8NTTT');
  const sectionLottery = document.getElementById('sectionLottery');
  const sectionSticker = document.getElementById('sectionSticker');
  const sectionTraCuuPmh = document.getElementById('sectionTraCuuPmh');
  const sectionTrienKhai = document.getElementById('sectionTrienKhai');
  const sectionSucKhoeSieuThi = document.getElementById('sectionSucKhoeSieuThi');
  const sectionBaoCaoCvst = document.getElementById('sectionBaoCaoCvst');
  const sectionBaoCao8Nttt = document.getElementById('sectionBaoCao8Nttt');
  const sectionBaoCaoTruyenThong = document.getElementById('sectionBaoCaoTruyenThong');
  const sectionSoSanhGia = document.getElementById('sectionSoSanhGia');
  const iframeTraCuuPmh = document.getElementById('iframeTraCuuPmh');
  const navFlyerQuickActions = document.getElementById('navFlyerQuickActions');
  const headerActions = document.querySelector('.header-actions');

  function getPmhForwardQuery(searchStr) {
    try {
      const params = new URLSearchParams(searchStr || '');
      const kept = new URLSearchParams();
      ['s', 'slug', 'branch', 'sheet', 'name'].forEach((k) => {
        const val = params.get(k);
        if (val !== null && val !== '') kept.set(k, val);
      });
      const qs = kept.toString();
      return qs ? `?${qs}` : '';
    } catch (e) {
      return '';
    }
  }

  function ensureTraCuuPmhIframeLoaded() {
    if (!iframeTraCuuPmh) return;
    const isHttp = !!(typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol));
    const rootHref = (isHttp && typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : '';
    const pmhQuery = getPmhForwardQuery(typeof window !== 'undefined' && window.location ? window.location.search : '');
    const targetSrc = `${rootHref}tracuuphieumuahang/app.html${pmhQuery}`;
    if (iframeTraCuuPmh.getAttribute('data-loaded-src') !== targetSrc) {
      iframeTraCuuPmh.setAttribute('data-loaded-src', targetSrc);
      iframeTraCuuPmh.src = targetSrc;
    }
  }

  function updateCopyLinkButtonTitle(tabName) {
    const btn = document.getElementById('btnCopyActiveTabLink');
    if (!btn) return;
    const meta = PHANCA_TAB_META[tabName] || PHANCA_TAB_META.schedule;
    btn.title = `Sao chép link chỉ mở duy nhất tab ${meta.label}: ${getTabDirectLink(tabName)}`;
  }

  function syncActiveBrandHeader(target) {
    const brandTitle = document.querySelector('.brand-title');
    if (target === 'home') {
      if (brandTitle) brandTitle.textContent = PHANCA_ROOT_META.headerTitle;
      if (typeof document !== 'undefined') document.title = PHANCA_ROOT_META.pageTitle;
    } else if (PHANCA_TAB_META[target]) {
      const meta = PHANCA_TAB_META[target];
      if (brandTitle) brandTitle.textContent = meta.headerTitle;
      if (typeof document !== 'undefined') document.title = meta.pageTitle;
    }
    if (headerActions) {
      headerActions.style.display = (target === 'schedule') ? '' : 'none';
    }
  }

  function syncAppBaseHrefForTab(target) {
    try {
      const isHttp = !!(typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol));
      if (!isHttp || !document.head) return;
      const rootHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
        ? window.__PHANCA_APP_ROOT_HREF
        : '';
      if (!rootHref) return;
      const existing = document.head.querySelector('base');
      const needsBase = (target !== 'home' && target !== '8nttt');
      if (needsBase) {
        if (!existing) {
          const baseEl = document.createElement('base');
          baseEl.href = rootHref;
          document.head.appendChild(baseEl);
        } else if (existing.href !== rootHref) {
          existing.href = rootHref;
        }
      } else if (existing && !isPhancaSingleTabMode) {
        existing.remove();
      }
    } catch (e) {}
  }

  function getPreservedQueryForTab(target) {
    try {
      if (typeof window === 'undefined' || !window.location) return '';
      if (target === 'tracuuphieumuahang') {
        return getPmhForwardQuery(window.location.search || '');
      }
      if (target === 'sticker') {
        const params = new URLSearchParams(window.location.search || '');
        const viewParam = String(params.get('view') || '').trim();
        if (viewParam && viewParam !== 'gallery' && viewParam !== 'popup') {
          return `?view=${encodeURIComponent(viewParam)}`;
        }
      }
    } catch (e) { }
    return '';
  }

  function syncDocumentBaseHrefForTab(target) {
    try {
      if (typeof document === 'undefined' || !document.head) return;
      const isHttp = typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol);
      const appRootHref = (typeof window !== 'undefined' && typeof window.__PHANCA_APP_ROOT_HREF === 'string')
        ? window.__PHANCA_APP_ROOT_HREF
        : '';
      if (!isHttp || !appRootHref) return;
      const existing = document.getElementById('phancaAppBaseHref') || document.head.querySelector('base');
      if (target === '8nttt') {
        if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
        return;
      }
      if (existing) {
        if (existing.getAttribute('href') !== appRootHref) existing.setAttribute('href', appRootHref);
        if (document.head.firstChild !== existing) document.head.insertBefore(existing, document.head.firstChild);
      } else {
        const baseEl = document.createElement('base');
        baseEl.id = 'phancaAppBaseHref';
        baseEl.href = appRootHref;
        document.head.insertBefore(baseEl, document.head.firstChild);
      }
    } catch (e) { }
  }

  function updatePortalBrowserUrl(target, historyMode, extraQuery = '') {
    syncDocumentBaseHrefForTab(target);
    if (isPhancaSingleTabMode || !historyMode || historyMode === 'none') return;
    if (typeof window === 'undefined' || !window.location || !window.history) return;
    const fn = historyMode === 'push' ? window.history.pushState : window.history.replaceState;
    if (typeof fn !== 'function') return;

    const isHttp = /^https?:$/i.test(window.location.protocol);
    const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH)
      ? window.__PHANCA_APP_ROOT_PATH
      : '/';

    try {
      if (target === 'home') {
        const nextUrl = isHttp ? rootPath : (window.location.pathname || '');
        fn.call(window.history, { phancaPortalTab: 'home' }, '', nextUrl);
      } else if (PHANCA_TAB_META[target]) {
        const slug = PHANCA_TAB_META[target].slug;
        const q = extraQuery || '';
        const nextUrl = isHttp ? `${rootPath}${slug}/${q}` : `${window.location.pathname || ''}${q}#${slug}`;
        fn.call(window.history, { phancaPortalTab: target }, '', nextUrl);
      }
    } catch (e) {}
  }

  function switchTab(tabName, options = {}) {
    const target = (tabName === 'home') ? 'home' : (PHANCA_TAB_META[tabName] ? tabName : 'home');
    const forceSingle = Boolean(options && options.forceSingle);
    const historyMode = (options && options.historyMode) || 'none';
    const preserveSubView = Boolean(options && options.preserveSubView);

    // Ở chế độ link riêng 1 tab: khóa chặt chỉ cho hiển thị duy nhất tab đó
    if (isPhancaSingleTabMode && lockedPhancaSingleTab && target !== lockedPhancaSingleTab && !forceSingle) {
      return;
    }

    currentPhancaActiveTab = target;
    if (typeof window !== 'undefined') {
      window.__PHANCA_ACTIVE_TAB_SLUG = (target === 'home' || !PHANCA_TAB_META[target]) ? '' : PHANCA_TAB_META[target].slug;
    }
    syncAppBaseHrefForTab(target);

    const root = document.documentElement;
    if (root && root.classList) {
      root.classList.remove('is-portal-subpage');
      root.classList.toggle('is-home-portal', target === 'home' && !isPhancaSingleTabMode);
      root.classList.toggle('is-active-tab-popup', target === 'popup');
      root.classList.toggle('is-active-tab-tracuuphieumuahang', target === 'tracuuphieumuahang');
      root.classList.toggle('is-active-tab-suckhoesieuthi', target === 'suckhoesieuthi');
    }

    if (tabSchedule) tabSchedule.classList.remove('active');
    if (tabFlyer) tabFlyer.classList.remove('active');
    if (tab8NTTT) tab8NTTT.classList.remove('active');
    if (tabLottery) tabLottery.classList.remove('active');
    if (tabPopup) tabPopup.classList.remove('active');
    if (tabSticker) tabSticker.classList.remove('active');

    if (sectionHome) sectionHome.style.display = 'none';
    if (sectionSchedule) sectionSchedule.style.display = 'none';
    if (sectionFlyer) sectionFlyer.style.display = 'none';
    if (section8NTTT) section8NTTT.style.display = 'none';
    if (sectionLottery) sectionLottery.style.display = 'none';
    if (sectionSticker) sectionSticker.style.display = 'none';
    if (sectionTraCuuPmh) sectionTraCuuPmh.style.display = 'none';
    if (sectionTrienKhai) sectionTrienKhai.style.display = 'none';
    if (sectionSucKhoeSieuThi) sectionSucKhoeSieuThi.style.display = 'none';
    if (sectionBaoCaoCvst) sectionBaoCaoCvst.style.display = 'none';
    if (sectionBaoCao8Nttt) sectionBaoCao8Nttt.style.display = 'none';
    if (sectionBaoCaoTruyenThong) sectionBaoCaoTruyenThong.style.display = 'none';
    if (sectionSoSanhGia) sectionSoSanhGia.style.display = 'none';

    if (target === 'home') {
      if (sectionHome) sectionHome.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      syncActiveBrandHeader('home');
      updatePortalBrowserUrl('home', historyMode);
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) {}
      return;
    }

    if (target === 'flyer') {
      if (tabFlyer) tabFlyer.classList.add('active');
      if (sectionFlyer) sectionFlyer.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'flex';

      renderFlyerStats();
      renderFlyerTable();
      renderFlyerCalendar();
      updateFlyerMonthLabel();
    } else if (target === '8nttt') {
      if (tab8NTTT) tab8NTTT.classList.add('active');
      if (section8NTTT) section8NTTT.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';

      if (typeof renderNTTT8AssignmentGrid === 'function') {
        renderNTTT8AssignmentGrid();
      }
    } else if (target === 'lottery') {
      if (tabLottery) tabLottery.classList.add('active');
      else if (tabSticker) tabSticker.classList.add('active');
      if (sectionSticker) sectionSticker.style.display = 'block';
      if (sectionLottery) sectionLottery.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';

      if (window.StickerGalleryHub && typeof window.StickerGalleryHub.openView === 'function') {
        window.StickerGalleryHub.openView('lottery');
      } else if (typeof window.renderLotteryTab === 'function') {
        window.renderLotteryTab();
      }
    } else if (target === 'popup') {
      if (tabPopup) tabPopup.classList.add('active');
      if (sectionSticker) sectionSticker.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';

      if (window.StickerGalleryHub && typeof window.StickerGalleryHub.openView === 'function') {
        window.StickerGalleryHub.openView('popup');
      }
    } else if (target === 'sticker') {
      if (tabSticker) tabSticker.classList.add('active');
      if (sectionSticker) sectionSticker.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';

      let targetStickerView = 'gallery';
      if (preserveSubView) {
        try {
          const sp = new URLSearchParams(window.location.search || '');
          const urlView = String(sp.get('view') || '').trim();
          const savedView = sessionStorage.getItem('PHANCA_STICKER_ACTIVE_VIEW_V1') || '';
          targetStickerView = urlView || savedView || 'gallery';
        } catch (e) { }
      } else {
        try { sessionStorage.removeItem('PHANCA_STICKER_ACTIVE_VIEW_V1'); } catch (e) { }
      }
      if (window.StickerGalleryHub && typeof window.StickerGalleryHub.openView === 'function') {
        window.StickerGalleryHub.openView(targetStickerView, { skipUrlSync: true });
      }
      if (typeof window.renderStickerTab === 'function') {
        window.renderStickerTab();
      }
    } else if (target === 'tracuuphieumuahang') {
      if (sectionTraCuuPmh) sectionTraCuuPmh.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      ensureTraCuuPmhIframeLoaded();
    } else if (target === 'trienkhai') {
      if (sectionTrienKhai) sectionTrienKhai.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      if (window.TrienKhaiModule && typeof window.TrienKhaiModule.onOpen === 'function') {
        window.TrienKhaiModule.onOpen();
      }
    } else if (target === 'suckhoesieuthi') {
      if (sectionSucKhoeSieuThi) sectionSucKhoeSieuThi.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      if (window.SucKhoeModule && typeof window.SucKhoeModule.onOpen === 'function') {
        window.SucKhoeModule.onOpen();
      }
    } else if (target === 'baocaocvst') {
      if (sectionBaoCaoCvst) sectionBaoCaoCvst.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      if (window.BaoCaoCvstModule && typeof window.BaoCaoCvstModule.onOpen === 'function') {
        window.BaoCaoCvstModule.onOpen();
      }
    } else if (target === 'baocao8nttt') {
      if (sectionBaoCao8Nttt) sectionBaoCao8Nttt.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      if (window.BaoCao8NtttModule && typeof window.BaoCao8NtttModule.onOpen === 'function') {
        window.BaoCao8NtttModule.onOpen();
      }
    } else if (target === 'baocaotruyenthong') {
      if (sectionBaoCaoTruyenThong) sectionBaoCaoTruyenThong.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      if (window.BaoCaoTruyenThongModule && typeof window.BaoCaoTruyenThongModule.onOpen === 'function') {
        window.BaoCaoTruyenThongModule.onOpen();
      }
    } else if (target === 'sosanhgia') {
      if (sectionSoSanhGia) sectionSoSanhGia.style.display = 'block';
      if (navFlyerQuickActions) navFlyerQuickActions.style.display = 'none';
      if (window.SoSanhGiaModule && typeof window.SoSanhGiaModule.onOpen === 'function') {
        window.SoSanhGiaModule.onOpen();
      }
    } else {
      if (tabSchedule) tabSchedule.classList.add('active');
      if (sectionSchedule) sectionSchedule.style.display = 'block';
      if (navFlyerQuickActions) {
        navFlyerQuickActions.style.display = 'none';
      }
    }

    syncActiveBrandHeader(target);
    updateCopyLinkButtonTitle(target);
    const preservedQ = preserveSubView ? getPreservedQueryForTab(target) : (target === 'tracuuphieumuahang' ? getPreservedQueryForTab(target) : '');
    updatePortalBrowserUrl(target, historyMode, preservedQ);
    try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) {}
  }

  if (tabHome) {
    tabHome.addEventListener('click', () => switchTab('home', { historyMode: 'push' }));
  }
  const brandGroup = document.querySelector('.brand-group');
  if (brandGroup) {
    brandGroup.addEventListener('click', () => {
      if (!isPhancaSingleTabMode && currentPhancaActiveTab !== 'home') {
        switchTab('home', { historyMode: 'push' });
      }
    });
  }
  function isPortalTabEmpty(targetTab, cardEl) {
    if (cardEl && cardEl.getAttribute('data-portal-empty') === 'true') {
      return true;
    }
    if (targetTab === 'popup') {
      const hub = document.getElementById('stPopupHub');
      if (!hub) return true;
      return hub.querySelectorAll('.st-hub-card').length === 0;
    }
    return false;
  }

  const buildingModal = document.getElementById('portalBuildingModal');
  const buildingModalDesc = document.getElementById('portalBuildingModalDesc');
  const btnCloseBuildingModal = document.getElementById('btnClosePortalBuildingModal');

  function openPortalBuildingModal(label) {
    if (!buildingModal) {
      if (typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert('CHỨC NĂNG ĐANG XÂY DỰNG');
      }
      return;
    }
    if (buildingModalDesc) {
      const cleanLabel = String(label || '').trim();
      buildingModalDesc.textContent = cleanLabel
        ? `Mục ${cleanLabel} hiện chưa có nội dung và đang trong quá trình hoàn thiện. Vui lòng quay lại sau!`
        : 'Mục này hiện chưa có nội dung và đang trong quá trình hoàn thiện. Vui lòng quay lại sau!';
    }
    buildingModal.classList.add('is-open');
    buildingModal.setAttribute('aria-hidden', 'false');
    if (btnCloseBuildingModal && typeof btnCloseBuildingModal.focus === 'function') {
      try { btnCloseBuildingModal.focus(); } catch (e) {}
    }
  }

  function closePortalBuildingModal() {
    if (!buildingModal) return;
    buildingModal.classList.remove('is-open');
    buildingModal.setAttribute('aria-hidden', 'true');
  }

  if (btnCloseBuildingModal) {
    btnCloseBuildingModal.addEventListener('click', closePortalBuildingModal);
  }
  if (buildingModal) {
    buildingModal.addEventListener('click', (e) => {
      if (e.target === buildingModal) closePortalBuildingModal();
    });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('keydown', (e) => {
      if (e && e.key === 'Escape' && buildingModal && buildingModal.classList.contains('is-open')) {
        closePortalBuildingModal();
      }
    });
  }

  document.querySelectorAll('[data-portal-tab]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (typeof e.button === 'number' && e.button !== 0))) {
        return;
      }
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const targetTab = card.getAttribute('data-portal-tab');
      if (targetTab && isPortalTabEmpty(targetTab, card)) {
        const titleEl = card.querySelector('.hp-folder-title');
        const label = (titleEl && titleEl.textContent) || (PHANCA_TAB_META[targetTab] && PHANCA_TAB_META[targetTab].label) || '';
        openPortalBuildingModal(label);
        return;
      }
      if (targetTab && PHANCA_TAB_META[targetTab]) {
        switchTab(targetTab, { historyMode: 'push' });
      }
    });
  });

  if (tabSchedule) {
    tabSchedule.addEventListener('click', () => switchTab('schedule', { historyMode: 'push' }));
  }
  if (tabFlyer) {
    tabFlyer.addEventListener('click', () => switchTab('flyer', { historyMode: 'push' }));
  }
  if (tab8NTTT) {
    tab8NTTT.addEventListener('click', () => switchTab('8nttt', { historyMode: 'push' }));
  }
  if (tabLottery) {
    tabLottery.addEventListener('click', () => switchTab('lottery', { historyMode: 'push' }));
  }
  if (tabPopup) {
    tabPopup.addEventListener('click', () => switchTab('popup', { historyMode: 'push' }));
  }
  if (tabSticker) {
    tabSticker.addEventListener('click', () => switchTab('sticker', { historyMode: 'push' }));
  }

  // Xác định chế độ mở trang:
  // - Nếu F5 ngay trên trang con sau khi đã đi từ đường link gốc (hasRootOrigin === true)
  //   -> Nạp thẳng đúng trang & mục con đó, vẫn giữ nút mũi tên ← trở về Trang Chủ
  // - Mở trực tiếp từ đường link riêng chức năng (hasRootOrigin === false) -> KHÓA CHỈ XEM ĐÚNG CHỨC NĂNG ĐÓ
  // - Mở từ đường link gốc (không kèm chức năng) -> Hiện Trang Chủ Portal
  const initialDirectTab = (typeof window !== 'undefined' && window.__PHANCA_INITIAL_DIRECT_TAB !== undefined)
    ? window.__PHANCA_INITIAL_DIRECT_TAB
    : resolveDirectTabFromUrl(
        typeof window !== 'undefined' && window.location ? window.location.hash : '',
        typeof window !== 'undefined' && window.location ? window.location.search : ''
      );

  const hasRootOriginFlag = Boolean(typeof window !== 'undefined' && window.__PHANCA_HAS_ROOT_ORIGIN);
  const startedFromRootPortal = !(initialDirectTab && PHANCA_TAB_META[initialDirectTab]) || hasRootOriginFlag;

  if (initialDirectTab && PHANCA_TAB_META[initialDirectTab] && !hasRootOriginFlag) {
    isPhancaSingleTabMode = true;
    lockedPhancaSingleTab = initialDirectTab;
    applySingleTabDocumentState(initialDirectTab);
    switchTab(initialDirectTab, { historyMode: 'none', forceSingle: true, preserveSubView: true });
    // Giữ nguyên URL chuẩn /phanca/<slug>/ (kèm ?view=... hoặc ?s=... nếu có) để F5 luôn ở đúng trang đó
    if (
      typeof window !== 'undefined' &&
      window.location &&
      /^https?:$/i.test(window.location.protocol) &&
      window.history &&
      typeof window.history.replaceState === 'function'
    ) {
      const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH)
        ? window.__PHANCA_APP_ROOT_PATH
        : '/';
      const slug = PHANCA_TAB_META[initialDirectTab].slug;
      const preservedQuery = getPreservedQueryForTab(initialDirectTab);
      try {
        window.history.replaceState({ phancaLockedTab: initialDirectTab }, '', `${rootPath}${slug}/${preservedQuery}`);
      } catch (e) {}
    }
  } else if (initialDirectTab && PHANCA_TAB_META[initialDirectTab] && hasRootOriginFlag) {
    // F5 trên trang con sau khi truy cập từ Trang Chủ -> nạp thẳng đúng trang đó & vẫn giữ nút ← quay về
    isPhancaSingleTabMode = false;
    lockedPhancaSingleTab = null;
    applySingleTabDocumentState(null);
    switchTab(initialDirectTab, { historyMode: 'replace', preserveSubView: true });
  } else {
    isPhancaSingleTabMode = false;
    lockedPhancaSingleTab = null;
    applySingleTabDocumentState(null);
    switchTab('home', { historyMode: 'replace' });
  }

  // Hỗ trợ nút Back / Forward trình duyệt CHỈ khi đang truy cập từ đường link gốc
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('popstate', (ev) => {
      if (!startedFromRootPortal || isPhancaSingleTabMode) {
        if (lockedPhancaSingleTab) {
          switchTab(lockedPhancaSingleTab, { historyMode: 'none', forceSingle: true });
        }
        return;
      }
      const stTab = ev && ev.state && ev.state.phancaPortalTab ? ev.state.phancaPortalTab : null;
      if (stTab === 'home') {
        switchTab('home', { historyMode: 'none' });
        return;
      }
      if (stTab && PHANCA_TAB_META[stTab]) {
        switchTab(stTab, { historyMode: 'none' });
        return;
      }
      const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH) ? window.__PHANCA_APP_ROOT_PATH : '/';
      const curPath = String(window.location && window.location.pathname || '');
      const subPath = curPath.startsWith(rootPath) ? curPath.slice(rootPath.length) : '';
      const pathMatch = subPath.match(/^(phanca|toroi|8nttt|phieuboctham|popup|sticker|tracuuphieumuahang|trienkhai|suckhoesieuthi|baocaocvst|baocao8nttt|baocaotruyenthong|sosanhgia)\/?$/i);
      const fromUrl = pathMatch
        ? resolveDirectTabFromUrl('#' + pathMatch[1], '')
        : resolveDirectTabFromUrl(window.location ? window.location.hash : '', window.location ? window.location.search : '');
      switchTab(fromUrl && PHANCA_TAB_META[fromUrl] ? fromUrl : 'home', { historyMode: 'none', preserveSubView: true });
    });

    window.addEventListener('hashchange', () => {
      // Nếu mở trực tiếp từ link chức năng: không cho thoát sang chức năng khác
      if (!startedFromRootPortal || isPhancaSingleTabMode) {
        if (lockedPhancaSingleTab) {
          switchTab(lockedPhancaSingleTab, { historyMode: 'none', forceSingle: true });
        }
        return;
      }
      const nextTab = resolveDirectTabFromUrl(
        window.location ? window.location.hash : '',
        window.location ? window.location.search : ''
      );
      switchTab(nextTab && PHANCA_TAB_META[nextTab] ? nextTab : 'home', { historyMode: 'none' });
    });
  }

  window.openPhancaHomePortal = () => {
    if (startedFromRootPortal && !isPhancaSingleTabMode) {
      switchTab('home', { historyMode: 'push' });
    }
  };

  const selectMonth = document.getElementById('selectMonth');
  if (selectMonth) {
    selectMonth.addEventListener('change', (e) => {
      FlyerState.currentMonth = e.target.value;
      updateFlyerMonthLabel();
      renderFlyerStats();
      renderFlyerTable();
    });
  }
}

function updateFlyerMonthLabel() {
  const el = document.getElementById('flyerCurrentMonthDisplay');
  if (el) el.textContent = FlyerState.currentMonth;
  const bannerMonth = document.getElementById('flyerBannerMonth');
  if (bannerMonth) bannerMonth.textContent = `${FlyerState.currentMonth} - ${FlyerState.currentWeek}`;
  const tableTitle = document.getElementById('flyerScheduleTableTitle');
  if (tableTitle) tableTitle.textContent = `BẢNG PHÂN LỊCH TỜ RƠI • ${FlyerState.currentMonth} - ${FlyerState.currentWeek.toUpperCase()}`;
}

// ==========================================================================
// 4. BỘ LỌC & ĐIỀU KHIỂN
// ==========================================================================

function setupFlyerControls() {
  const weekPills = document.querySelectorAll('.flyer-week-pill');
  weekPills.forEach(pill => {
    pill.addEventListener('click', (e) => {
      weekPills.forEach(p => p.classList.remove('active'));
      e.target.classList.add('active');
      FlyerState.currentWeek = e.target.dataset.week;
      updateFlyerMonthLabel();
      renderFlyerStats();
      renderFlyerTable();
    });
  });

  const btnPrevWeek = document.getElementById('btnFlyerPrevWeek');
  const btnNextWeek = document.getElementById('btnFlyerNextWeek');
  const weeks = ['Tuần 1', 'Tuần 2', 'Tuần 3', 'Tuần 4'];

  if (btnPrevWeek) {
    btnPrevWeek.addEventListener('click', () => {
      let idx = weeks.indexOf(FlyerState.currentWeek);
      idx = (idx - 1 + weeks.length) % weeks.length;
      FlyerState.currentWeek = weeks[idx];
      updateActiveWeekPill();
      renderFlyerStats();
      renderFlyerTable();
      updateFlyerMonthLabel();
    });
  }
  if (btnNextWeek) {
    btnNextWeek.addEventListener('click', () => {
      let idx = weeks.indexOf(FlyerState.currentWeek);
      idx = (idx + 1) % weeks.length;
      FlyerState.currentWeek = weeks[idx];
      updateActiveWeekPill();
      renderFlyerStats();
      renderFlyerTable();
      updateFlyerMonthLabel();
    });
  }

  function updateActiveWeekPill() {
    weekPills.forEach(p => {
      p.classList.toggle('active', p.dataset.week === FlyerState.currentWeek);
    });
  }

  // Bộ lọc Nhóm phía trên
  const groupFilters = document.querySelectorAll('.flyer-filter-group-btn');
  groupFilters.forEach(btn => {
    btn.addEventListener('click', (e) => {
      groupFilters.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      FlyerState.filterGroup = e.target.dataset.group;
      renderFlyerTable();
    });
  });

  // Bộ lọc Buổi phía trên
  const shiftFilters = document.querySelectorAll('.flyer-filter-shift-btn');
  shiftFilters.forEach(btn => {
    btn.addEventListener('click', (e) => {
      shiftFilters.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      FlyerState.filterShift = e.target.dataset.shift;
      renderFlyerTable();
    });
  });

  // Chuyển chế độ xem (Bảng Danh Sách 5 Cột / Bảng Lưới / Tổng Hợp Công)
  const btnViewList = document.getElementById('btnFlyerViewList');
  const btnViewMatrix = document.getElementById('btnFlyerViewMatrix');
  const btnViewSummary = document.getElementById('btnFlyerViewSummary');
  const listWrap = document.getElementById('flyerListViewWrap');
  const matrixWrap = document.getElementById('flyerMatrixViewWrap');
  const summaryWrap = document.getElementById('flyerSummaryViewWrap');

  function setFlyerView(view) {
    FlyerState.currentView = view;
    if (btnViewList) btnViewList.classList.toggle('active', view === 'list');
    if (btnViewMatrix) btnViewMatrix.classList.toggle('active', view === 'matrix');
    if (btnViewSummary) btnViewSummary.classList.toggle('active', view === 'summary');

    if (listWrap) listWrap.style.display = (view === 'list') ? 'block' : 'none';
    if (matrixWrap) matrixWrap.style.display = (view === 'matrix') ? 'block' : 'none';
    if (summaryWrap) summaryWrap.style.display = (view === 'summary') ? 'block' : 'none';

    renderFlyerTable();
  }

  if (btnViewList) btnViewList.addEventListener('click', () => setFlyerView('list'));
  if (btnViewMatrix) btnViewMatrix.addEventListener('click', () => setFlyerView('matrix'));
  if (btnViewSummary) btnViewSummary.addEventListener('click', () => setFlyerView('summary'));

  // Thu gọn / Mở rộng hộp công cụ phân ca nhanh
  const toggleBtn = document.getElementById('btnToggleFlyerHub');
  const hubBody = document.getElementById('flyerHubBody');
  if (toggleBtn && hubBody) {
    toggleBtn.addEventListener('click', () => {
      const isCollapsed = hubBody.classList.toggle('collapsed');
      toggleBtn.innerHTML = isCollapsed
        ? '<i class="fa-solid fa-chevron-down"></i> Mở rộng'
        : '<i class="fa-solid fa-chevron-up"></i> Thu gọn';
    });
  }

  // Nút hành động chính
  const btnOpenStaff = document.getElementById('btnFlyerOpenStaffModal');
  if (btnOpenStaff) btnOpenStaff.addEventListener('click', openFlyerStaffModal);

  const btnAutoSchedule = document.getElementById('btnFlyerAutoSchedule');
  if (btnAutoSchedule) btnAutoSchedule.addEventListener('click', openFlyerAutoScheduleModal);

  const btnExportImage = document.getElementById('btnFlyerExportImage');
  if (btnExportImage) btnExportImage.addEventListener('click', exportFlyerScheduleImage);

  const btnCopyZalo = document.getElementById('btnFlyerCopyZalo');
  if (btnCopyZalo) btnCopyZalo.addEventListener('click', openFlyerZaloModal);

  const btnClearWeek = document.getElementById('btnFlyerClearWeek');
  if (btnClearWeek) btnClearWeek.addEventListener('click', confirmClearFlyerWeek);
}

function normalizeFlyerDate(str) {
  if (!str) return '22/10';
  const parts = parseFlyerDateParts(str);
  if (parts) {
    return parts.norm;
  }
  return String(str).trim();
}

function initFlyerCalendar() {
  document.addEventListener('click', (e) => {
    const popover = document.getElementById('flyerCalendarPopover');
    const trigger = document.getElementById('flyerDateBadgeTrigger');
    if (!popover || popover.classList.contains('hidden')) return;
    if (!popover.contains(e.target) && !trigger?.contains(e.target)) {
      popover.classList.add('hidden');
    }
  });
}

function toggleFlyerCalendar(e) {
  if (e) e.stopPropagation();
  const popover = document.getElementById('flyerCalendarPopover');
  if (!popover) return;
  const isHidden = popover.classList.contains('hidden');
  if (isHidden) {
    const targetMeta = getActiveFlyerTargetDateMeta();
    FlyerState.calYear = targetMeta.year;
    FlyerState.calMonth = targetMeta.month - 1;
    renderFlyerCalendar();
    popover.classList.remove('hidden');
  } else {
    popover.classList.add('hidden');
  }
}

function changeFlyerCalMonth(delta) {
  FlyerState.calMonth = (FlyerState.calMonth !== undefined ? FlyerState.calMonth : 9) + delta;
  if (FlyerState.calMonth < 0) {
    FlyerState.calMonth = 11;
    FlyerState.calYear = (FlyerState.calYear || 2026) - 1;
  } else if (FlyerState.calMonth > 11) {
    FlyerState.calMonth = 0;
    FlyerState.calYear = (FlyerState.calYear || 2026) + 1;
  }
  renderFlyerCalendar();
}

function jumpFlyerCalToMonth(year, monthZeroBased) {
  FlyerState.calYear = year;
  FlyerState.calMonth = monthZeroBased;
  renderFlyerCalendar();
}

function renderFlyerCalendar() {
  const titleElem = document.getElementById('flyerCalMonthYearTitle');
  const gridElem = document.getElementById('flyerCalendarDaysGrid');
  if (!titleElem || !gridElem) return;

  const y = FlyerState.calYear || new Date().getFullYear() || 2026;
  const m = (FlyerState.calMonth !== undefined) ? FlyerState.calMonth : new Date().getMonth();

  titleElem.textContent = `Tháng ${m + 1} / ${y}`;

  // Thứ 2 là 0 .. CN là 6
  const firstDay = new Date(y, m, 1).getDay();
  const startDay = (firstDay + 6) % 7;
  const totalDays = new Date(y, m + 1, 0).getDate();

  const now = new Date();
  const isCurrentMonthNow = (now.getFullYear() === y && now.getMonth() === m);
  const todayDate = now.getDate();

  const activeMeta = getActiveFlyerTargetDateMeta();

  // Tổng hợp số ca theo từng ngày trong tháng đang xem (hỗ trợ cả dateStr lẫn dateKey & lọc đúng năm)
  const dayStatsMap = new Map();
  (FlyerState.assignmentsList || []).forEach(as => {
    const meta = getAssignmentDateMeta(as);
    if (!meta.isValidDate || !meta.day || !meta.month) return;
    if (meta.month !== (m + 1)) return;
    if (meta.year && meta.year !== y) return;

    if (!dayStatsMap.has(meta.day)) {
      dayStatsMap.set(meta.day, { total: 0, cangay: 0, sang: 0, chieu: 0, toi: 0 });
    }
    const stat = dayStatsMap.get(meta.day);
    stat.total++;
    if (as.shiftId && stat[as.shiftId] !== undefined) {
      stat[as.shiftId]++;
    }
  });

  let html = '';
  for (let i = 0; i < startDay; i++) {
    html += `<div class="flyer-cal-day-cell empty"></div>`;
  }

  for (let d = 1; d <= totalDays; d++) {
    const isSelected = (activeMeta.day === d && activeMeta.month === (m + 1) && activeMeta.year === y);
    const dayStat = dayStatsMap.get(d);
    const hasSched = Boolean(dayStat && dayStat.total > 0);
    const isToday = (isCurrentMonthNow && d === todayDate);

    let classes = ['flyer-cal-day-cell'];
    if (isSelected) classes.push('selected');
    if (isToday) classes.push('today');
    if (hasSched) classes.push('has-schedule');

    let tooltip = `Ngày ${d}/${m + 1}/${y}`;
    if (hasSched) {
      const parts = [];
      if (dayStat.cangay) parts.push(`Cả ngày: ${dayStat.cangay}`);
      if (dayStat.sang) parts.push(`Sáng: ${dayStat.sang}`);
      if (dayStat.chieu) parts.push(`Chiều: ${dayStat.chieu}`);
      if (dayStat.toi) parts.push(`Tối: ${dayStat.toi}`);
      tooltip += ` • Đã có lịch (${dayStat.total} lượt${parts.length ? ': ' + parts.join(', ') : ''})`;
    }

    html += `
      <div class="${classes.join(' ')}" onclick="selectFlyerDate(${y}, ${m}, ${d})" title="${tooltip}">
        <span>${d}</span>
        ${hasSched ? '<span class="flyer-cal-day-dot"></span>' : ''}
      </div>
    `;
  }

  gridElem.innerHTML = html;

  // Cập nhật thanh tóm tắt lịch trong tháng đang xem (và gợi ý chuyển nhanh nếu tháng khác đang có lịch)
  const summaryEl = document.getElementById('flyerCalMonthSummary');
  if (summaryEl) {
    const scheduledDaysCount = dayStatsMap.size;
    if (scheduledDaysCount > 0) {
      const sortedDays = Array.from(dayStatsMap.keys()).sort((a, b) => a - b);
      const previewList = sortedDays.slice(0, 6).map(dayNum => `${dayNum}/${m + 1}`).join(', ');
      const suffix = sortedDays.length > 6 ? `, +${sortedDays.length - 6}` : '';
      summaryEl.innerHTML = `
        <div class="flyer-cal-summary-ok">
          <i class="fa-solid fa-calendar-check"></i>
          <span>Tháng ${m + 1}/${y}: <strong>${scheduledDaysCount} ngày có lịch</strong> (${previewList}${suffix})</span>
        </div>
      `;
    } else {
      // Kiểm tra xem có tháng khác đang có lịch hay không để báo rõ
      const allDates = getFlyerScheduledDatesSummary(false);
      const otherMonthsMap = new Map();
      allDates.forEach(item => {
        if (item.year === y && item.month === (m + 1)) return;
        const mk = `${item.year}-${item.month}`;
        if (!otherMonthsMap.has(mk)) {
          otherMonthsMap.set(mk, { year: item.year, month: item.month, count: 0 });
        }
        otherMonthsMap.get(mk).count++;
      });

      if (otherMonthsMap.size > 0) {
        const chipsHtml = Array.from(otherMonthsMap.values())
          .slice(0, 3)
          .map(om => `<button type="button" class="flyer-cal-month-chip" onclick="event.stopPropagation(); jumpFlyerCalToMonth(${om.year}, ${om.month - 1})">T${om.month}/${om.year} (${om.count} ngày)</button>`)
          .join('');
        summaryEl.innerHTML = `
          <div class="flyer-cal-summary-empty">
            <span>Tháng ${m + 1}/${y} chưa có lịch. Tháng có lịch:</span>
            <div class="flyer-cal-month-chips">${chipsHtml}</div>
          </div>
        `;
      } else {
        summaryEl.innerHTML = `
          <div class="flyer-cal-summary-empty">
            <span>Tháng ${m + 1}/${y} chưa có lịch phát tờ rơi nào.</span>
          </div>
        `;
      }
    }
  }
}

function selectFlyerDate(year, month, day) {
  const dayStr = `${day}/${month + 1}`;
  const fullKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  FlyerState.calYear = year;
  FlyerState.calMonth = month;
  FlyerState.tableDateTitle = dayStr;
  FlyerState.currentDateKey = fullKey;
  saveFlyerSelectedDate();

  const dateInput = document.getElementById('flyerTableDateTitleInput');
  if (dateInput) dateInput.value = dayStr;

  const popover = document.getElementById('flyerCalendarPopover');
  if (popover) popover.classList.add('hidden');

  renderFlyerScheduleTable();
  renderFlyerCalendar();
  // Đã tắt lưu Firebase & tắt thông báo khi chuyển ngày để tránh vượt gói quota và không làm phiền người dùng
}

function selectFlyerDateToday() {
  const now = new Date();
  selectFlyerDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function selectFlyerSample22() {
  selectFlyerDate(2026, 9, 22);
}

function generateDateKeyFromStr(dateStr, explicitYear = null) {
  const fallbackYear = (typeof explicitYear === 'number' && explicitYear >= 2000)
    ? explicitYear
    : (FlyerState.calYear || new Date().getFullYear() || 2026);
  const parts = parseFlyerDateParts(dateStr, fallbackYear);
  if (parts && parts.dateKey) {
    return parts.dateKey;
  }
  return '2026-10-22';
}

let flyerCopyModalState = {
  selectedSourceKey: null,
  selectedSourceNorm: '',
  selectedSourceDateKey: '',
  monthFilter: 'all',
  mode: 'replace', // 'replace' | 'merge'
  includeLocation: true
};

function escapeFlyerHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function copyFlyerScheduleFromDate(srcDateStr, options = {}) {
  const opts = (options && typeof options === 'object') ? options : {};
  const mode = opts.mode === 'merge' ? 'merge' : 'replace';
  const includeLocation = opts.includeLocation !== false;

  const targetMeta = getActiveFlyerTargetDateMeta();
  const targetDateStr = targetMeta.norm;
  const targetDateKey = targetMeta.dateKey;

  const parsedSrc = parseFlyerDateParts(srcDateStr || '') || parseFlyerDateParts(opts.srcDateKey || '');
  const srcNorm = parsedSrc ? parsedSrc.norm : normalizeFlyerDate(srcDateStr || '22/10');
  const srcDateKey = opts.srcDateKey || (parsedSrc && parsedSrc.dateKey) || '';

  // Kiểm tra tránh sao chép từ chính ngày đích sang chính nó
  const isSameDay = parsedSrc
    ? (parsedSrc.day === targetMeta.day && parsedSrc.month === targetMeta.month &&
       (!parsedSrc.year || parsedSrc.year === targetMeta.year))
    : (srcNorm === targetDateStr);

  if (isSameDay) {
    if (typeof showToast === 'function') showToast(`Bạn đang ở chính ngày ${targetDateStr}! Hãy chọn một ngày khác để sao chép.`, 'info');
    return false;
  }

  // 1. Tìm toàn bộ ca của Ngày nguồn (tuyệt đối KHÔNG gọi initDemoAssignments làm mất dữ liệu các ngày khác)
  let srcItems = (FlyerState.assignmentsList || []).filter(as => {
    return doesAssignmentMatchDate(as, srcNorm, srcDateKey);
  });

  // Chỉ dùng bộ mẫu 22/10 trong bộ nhớ làm template (KHÔNG ghi đè assignmentsList) nếu người dùng chọn 22/10 mà 22/10 chưa có
  let usedBuiltInSample = false;
  if (srcItems.length === 0 && (srcNorm === '22/10' || srcNorm === '22-10')) {
    srcItems = buildSample22Assignments();
    usedBuiltInSample = true;
  }

  if (srcItems.length === 0) {
    if (typeof showToast === 'function') {
      showToast(`Không tìm thấy lịch đã sắp của ngày ${srcDateStr || srcNorm} để sao chép!`, 'warning');
    }
    return false;
  }

  // Sao lưu an toàn trước khi thay đổi
  const prevSnapshot = JSON.parse(JSON.stringify(FlyerState.assignmentsList || []));
  const existingTargetItems = (FlyerState.assignmentsList || []).filter(as =>
    doesAssignmentMatchDate(as, targetDateStr, targetDateKey)
  );
  if (existingTargetItems.length > 0 && mode === 'replace') {
    recordFlyerLocalBackup(`before_copy_replace_${targetDateKey}`, prevSnapshot);
    saveFlyerCloudSafetyBackup(`before_copy_replace_${targetDateKey}`, prevSnapshot);
  } else if (prevSnapshot.length > 0) {
    recordFlyerLocalBackup(`before_copy_${targetDateKey}`, prevSnapshot);
  }

  // Đảm bảo các ca nguồn (nếu có trong danh sách thật) giữ nguyên 100% không bị biến đổi dateKey
  if (!usedBuiltInSample) {
    srcItems.forEach(it => {
      const m = getAssignmentDateMeta(it);
      if (!it.dateStr && m.isValidDate) it.dateStr = m.norm;
      if (!it.dateKey && m.dateKey) it.dateKey = m.dateKey;
    });
  }

  // Tính thứ trong tuần & weekKey chính xác cho NGÀY ĐÍCH
  const targetDayObj = targetMeta.dayObj || getFlyerWeekdayInfo(targetMeta.year, targetMeta.month, targetMeta.day);
  const targetWeekKey = `THÁNG ${targetMeta.month}_${FlyerState.currentWeek || 'Tuần 1'}`;

  // 2. Xác định danh sách giữ lại
  const baseList = (mode === 'merge')
    ? [...(FlyerState.assignmentsList || [])]
    : (FlyerState.assignmentsList || []).filter(as => !doesAssignmentMatchDate(as, targetDateStr, targetDateKey));

  // Nếu ở chế độ Gộp thêm, lọc bỏ các nhân sự đã có trong cùng ca của ngày đích
  const existingTargetKeys = new Set();
  if (mode === 'merge') {
    existingTargetItems.forEach(it => {
      const k = `${it.shiftId || 'sang'}__${String(it.staffName || '').trim().toUpperCase()}`;
      existingTargetKeys.add(k);
    });
  }

  // 3. Deep-clone độc lập từng ca từ Ngày nguồn sang Ngày đích với ID mới tinh
  const nowTs = Date.now();
  const clonedTargetItems = [];
  let skippedDuplicateCount = 0;

  srcItems.forEach((item, idx) => {
    const dedupKey = `${item.shiftId || 'sang'}__${String(item.staffName || '').trim().toUpperCase()}`;
    if (mode === 'merge' && existingTargetKeys.has(dedupKey)) {
      skippedDuplicateCount++;
      return;
    }
    if (mode === 'merge') existingTargetKeys.add(dedupKey);

    clonedTargetItems.push({
      id: 'as_' + nowTs + '_' + idx + '_' + Math.random().toString(36).substr(2, 6),
      staffId: item.staffId,
      staffName: item.staffName,
      role: item.role || 'NV',
      phone: item.phone || '',
      dayIdx: targetDayObj.key,
      dayName: targetDayObj.name,
      dayShort: targetDayObj.short,
      shiftId: item.shiftId || 'sang',
      shiftName: item.shiftName || 'Buổi Sáng',
      shiftTime: item.shiftTime || '7:00',
      groupId: item.groupId || 'all',
      groupName: item.groupName || 'Chung',
      location: includeLocation ? (item.location || '') : '',
      note: includeLocation ? (item.note || '') : '',
      dateStr: targetDateStr,
      dateKey: targetDateKey,
      weekKey: targetWeekKey
    });
  });

  if (mode === 'merge' && clonedTargetItems.length === 0) {
    if (typeof showToast === 'function') {
      showToast(`Tất cả ${srcItems.length} ca từ ngày ${srcNorm} đều đã tồn tại trong ngày ${targetDateStr}!`, 'info');
    }
    return false;
  }

  // 4. Cập nhật state: Dữ liệu tất cả các ngày khác giữ nguyên 100% + dữ liệu mới của Ngày đích
  FlyerState.assignmentsList = [...baseList, ...clonedTargetItems];
  FlyerState.tableDateTitle = targetDateStr;
  FlyerState.currentDateKey = targetDateKey;
  saveFlyerSelectedDate();

  // Mở lại bộ lọc nếu đang ẩn ca vừa sao chép
  if (FlyerState.tableSearchQuery) {
    FlyerState.tableSearchQuery = '';
    const searchInputEl = document.getElementById('flyerTableSearchInput');
    if (searchInputEl) searchInputEl.value = '';
  }

  // 5. Lưu ngay tức thì vào LocalStorage và Firebase + cập nhật lịch & bảng
  saveFlyerAssignments(false);
  flushPendingFlyerSave();
  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    const modeLabel = mode === 'merge'
      ? `gộp thêm ${clonedTargetItems.length} ca${skippedDuplicateCount > 0 ? ` (bỏ qua ${skippedDuplicateCount} ca trùng)` : ''}`
      : `sao chép ${clonedTargetItems.length} ca`;
    showToast(`✅ Đã ${modeLabel} từ ngày ${srcNorm} sang Ngày ${targetDateStr}! Dữ liệu ngày nguồn vẫn giữ nguyên 100%.`, 'success');
  }
  return true;
}

function promptCopyFromAnyDate() {
  openFlyerCopyDateModal();
}

// ==========================================================================
// 4B. MODAL SAO CHÉP LỊCH TỪ NGÀY TUỲ CHỌN ĐÃ CÓ LỊCH TRƯỚC ĐÓ
// ==========================================================================

function openFlyerCopyDateModal() {
  const modal = document.getElementById('modalFlyerCopySchedule');
  if (!modal) {
    // Fallback an toàn nếu HTML chưa có modal
    const scheduled = getFlyerScheduledDatesSummary(true);
    const listText = scheduled.map(s => s.norm).join(', ');
    const defaultDate = scheduled[0] ? scheduled[0].norm : '22/10';
    const choice = typeof prompt === 'function'
      ? prompt(`Nhập ngày bạn muốn sao chép sang ngày ${FlyerState.tableDateTitle}:\n(Các ngày đang có lịch: ${listText || '22/10'})`, defaultDate)
      : '';
    if (choice && choice.trim()) {
      copyFlyerScheduleFromDate(choice.trim());
    }
    return;
  }

  // Đóng calendar popover nếu đang mở
  const popover = document.getElementById('flyerCalendarPopover');
  if (popover) popover.classList.add('hidden');

  const availableDates = getFlyerScheduledDatesSummary(true);
  const targetMeta = getActiveFlyerTargetDateMeta();
  const targetItems = (FlyerState.assignmentsList || []).filter(as =>
    doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey)
  );

  // Mặc định chọn ngày có lịch gần nhất (nếu có), ưu tiên cùng tháng hoặc mới nhất
  flyerCopyModalState.monthFilter = 'all';
  flyerCopyModalState.mode = targetItems.length > 0 ? 'replace' : 'replace';
  flyerCopyModalState.includeLocation = true;

  if (availableDates.length > 0) {
    flyerCopyModalState.selectedSourceKey = availableDates[0].uniqueKey;
    flyerCopyModalState.selectedSourceNorm = availableDates[0].norm;
    flyerCopyModalState.selectedSourceDateKey = availableDates[0].dateKey;
  } else {
    flyerCopyModalState.selectedSourceKey = null;
    flyerCopyModalState.selectedSourceNorm = '';
    flyerCopyModalState.selectedSourceDateKey = '';
  }

  const includeLocCb = document.getElementById('flyerCopyIncludeLocationCb');
  if (includeLocCb) includeLocCb.checked = true;

  const textInput = document.getElementById('flyerCopySourceDateInput');
  const nativeInput = document.getElementById('flyerCopyDateNativeInput');
  if (textInput) textInput.value = flyerCopyModalState.selectedSourceNorm || '';
  if (nativeInput) nativeInput.value = flyerCopyModalState.selectedSourceDateKey || '';

  renderFlyerCopyModalContent();
  modal.classList.remove('hidden');
}

function closeFlyerCopyDateModal() {
  const modal = document.getElementById('modalFlyerCopySchedule');
  if (modal) modal.classList.add('hidden');
}

function setFlyerCopyMonthFilter(monthKey) {
  flyerCopyModalState.monthFilter = monthKey || 'all';
  renderFlyerCopyModalContent();
}

function setFlyerCopyMode(mode) {
  flyerCopyModalState.mode = mode === 'merge' ? 'merge' : 'replace';
  updateFlyerCopyModeUI();
}

function onFlyerCopyIncludeLocChange(checked) {
  flyerCopyModalState.includeLocation = Boolean(checked);
}

function selectFlyerCopySourceDate(uniqueKey) {
  const availableDates = getFlyerScheduledDatesSummary(true);
  const found = availableDates.find(d => d.uniqueKey === uniqueKey);
  if (!found) return;

  flyerCopyModalState.selectedSourceKey = found.uniqueKey;
  flyerCopyModalState.selectedSourceNorm = found.norm;
  flyerCopyModalState.selectedSourceDateKey = found.dateKey;

  const textInput = document.getElementById('flyerCopySourceDateInput');
  const nativeInput = document.getElementById('flyerCopyDateNativeInput');
  if (textInput) textInput.value = found.norm;
  if (nativeInput) nativeInput.value = found.dateKey;

  renderFlyerCopyModalContent();
}

function onFlyerCopySourceInputChange(rawValue) {
  const clean = String(rawValue || '').trim();
  const parsed = parseFlyerDateParts(clean, FlyerState.calYear || new Date().getFullYear() || 2026);
  const nativeInput = document.getElementById('flyerCopyDateNativeInput');

  if (!parsed) {
    flyerCopyModalState.selectedSourceKey = null;
    flyerCopyModalState.selectedSourceNorm = clean;
    flyerCopyModalState.selectedSourceDateKey = '';
    updateFlyerCopyPreviewAndButton();
    return;
  }

  const availableDates = getFlyerScheduledDatesSummary(true);
  const matched = availableDates.find(d =>
    d.day === parsed.day && d.month === parsed.month && (!parsed.year || d.year === parsed.year)
  );

  if (matched) {
    flyerCopyModalState.selectedSourceKey = matched.uniqueKey;
    flyerCopyModalState.selectedSourceNorm = matched.norm;
    flyerCopyModalState.selectedSourceDateKey = matched.dateKey;
    if (nativeInput) nativeInput.value = matched.dateKey;
  } else {
    flyerCopyModalState.selectedSourceKey = null;
    flyerCopyModalState.selectedSourceNorm = parsed.norm;
    flyerCopyModalState.selectedSourceDateKey = parsed.dateKey || '';
    if (nativeInput && parsed.dateKey) nativeInput.value = parsed.dateKey;
  }

  renderFlyerCopyModalContent();
}

function onFlyerCopyNativeDateChange(isoValue) {
  if (!isoValue) return;
  const parsed = parseFlyerDateParts(isoValue);
  if (!parsed) return;

  const textInput = document.getElementById('flyerCopySourceDateInput');
  if (textInput) textInput.value = parsed.norm;

  onFlyerCopySourceInputChange(isoValue);
}

function updateFlyerCopyModeUI() {
  const btnReplace = document.getElementById('btnFlyerCopyModeReplace');
  const btnMerge = document.getElementById('btnFlyerCopyModeMerge');
  if (btnReplace) btnReplace.classList.toggle('active', flyerCopyModalState.mode === 'replace');
  if (btnMerge) btnMerge.classList.toggle('active', flyerCopyModalState.mode === 'merge');
}

function renderFlyerCopyModalContent() {
  const targetMeta = getActiveFlyerTargetDateMeta();
  const targetItems = (FlyerState.assignmentsList || []).filter(as =>
    doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey)
  );

  // 1. Cập nhật banner ngày đích
  const targetDateLabel = document.getElementById('flyerCopyTargetDateLabel');
  const targetStatusBadge = document.getElementById('flyerCopyTargetStatusBadge');
  const confirmBtnText = document.getElementById('btnConfirmCopyFlyerText');

  if (targetDateLabel) {
    targetDateLabel.textContent = `NGÀY ${targetMeta.norm}/${targetMeta.year} (${targetMeta.dayObj.name})`;
  }
  if (targetStatusBadge) {
    if (targetItems.length > 0) {
      targetStatusBadge.className = 'flyer-copy-target-badge has-data';
      targetStatusBadge.innerHTML = `<i class="fa-solid fa-circle-info"></i> Ngày đích đang có ${targetItems.length} ca`;
    } else {
      targetStatusBadge.className = 'flyer-copy-target-badge is-empty';
      targetStatusBadge.innerHTML = `<i class="fa-regular fa-calendar"></i> Ngày đích chưa có lịch`;
    }
  }
  if (confirmBtnText) {
    confirmBtnText.textContent = `Sao Chép Sang Ngày ${targetMeta.norm}`;
  }

  // 2. Lấy danh sách các ngày đã có lịch (trừ ngày đích)
  const availableDates = getFlyerScheduledDatesSummary(true);

  // 3. Render thanh lọc theo tháng
  const monthTabsEl = document.getElementById('flyerCopyMonthFilterTabs');
  if (monthTabsEl) {
    const monthsMap = new Map();
    availableDates.forEach(item => {
      const mk = `${item.year}-${String(item.month).padStart(2, '0')}`;
      if (!monthsMap.has(mk)) {
        monthsMap.set(mk, { key: mk, label: `Tháng ${item.month}/${item.year}`, count: 0 });
      }
      monthsMap.get(mk).count++;
    });

    if (monthsMap.size > 1) {
      let tabsHtml = `<button type="button" class="flyer-copy-month-pill ${flyerCopyModalState.monthFilter === 'all' ? 'active' : ''}" onclick="setFlyerCopyMonthFilter('all')">Tất cả (${availableDates.length} ngày)</button>`;
      monthsMap.forEach(mItem => {
        const isActive = flyerCopyModalState.monthFilter === mItem.key;
        tabsHtml += `<button type="button" class="flyer-copy-month-pill ${isActive ? 'active' : ''}" onclick="setFlyerCopyMonthFilter('${mItem.key}')">${mItem.label} (${mItem.count})</button>`;
      });
      monthTabsEl.innerHTML = tabsHtml;
      monthTabsEl.style.display = 'flex';
    } else {
      monthTabsEl.innerHTML = '';
      monthTabsEl.style.display = 'none';
    }
  }

  // 4. Render danh sách thẻ các ngày đã có lịch
  const listEl = document.getElementById('flyerCopySourceDatesList');
  if (listEl) {
    const filteredDates = availableDates.filter(item => {
      if (flyerCopyModalState.monthFilter === 'all') return true;
      return `${item.year}-${String(item.month).padStart(2, '0')}` === flyerCopyModalState.monthFilter;
    });

    if (filteredDates.length === 0) {
      listEl.innerHTML = `
        <div class="flyer-copy-empty-dates">
          <div style="font-size: 1.6rem; margin-bottom: 6px;">📭</div>
          <strong>Chưa có ngày nào khác đã sắp lịch trong hệ thống.</strong>
          <p style="margin: 4px 0 10px; font-size: 0.8rem; color: #64748b;">
            Bạn có thể nhập trực tiếp <strong>22/10</strong> hoặc bấm nút bên dưới để dùng lịch mẫu 22/10 (11 nhân sự).
          </p>
          <button type="button" class="btn btn-secondary btn-sm" onclick="onFlyerCopySourceInputChange('22/10')" style="font-weight: 700; color: #0284c7;">
            <i class="fa-solid fa-wand-magic-sparkles"></i> Chọn Lịch Mẫu 22/10
          </button>
        </div>
      `;
    } else {
      listEl.innerHTML = filteredDates.map(item => {
        const isSelected = flyerCopyModalState.selectedSourceKey === item.uniqueKey;
        const shiftBadges = [];
        if (item.counts.cangay > 0) shiftBadges.push(`<span class="flyer-copy-shift-tag tag-cangay">⭐ Cả ngày: ${item.counts.cangay}</span>`);
        if (item.counts.sang > 0) shiftBadges.push(`<span class="flyer-copy-shift-tag tag-sang">🌅 Sáng: ${item.counts.sang}</span>`);
        if (item.counts.chieu > 0) shiftBadges.push(`<span class="flyer-copy-shift-tag tag-chieu">☀️ Chiều: ${item.counts.chieu}</span>`);
        if (item.counts.toi > 0) shiftBadges.push(`<span class="flyer-copy-shift-tag tag-toi">🌙 Tối: ${item.counts.toi}</span>`);

        const staffPreview = item.staffNames.slice(0, 4).join(', ') +
          (item.staffNames.length > 4 ? ` +${item.staffNames.length - 4}` : '');
        const locPreview = item.sampleLocation
          ? `<div class="flyer-copy-card-loc"><i class="fa-solid fa-location-dot"></i> ${escapeFlyerHtml(item.sampleLocation.slice(0, 75))}${item.sampleLocation.length > 75 ? '…' : ''}</div>`
          : '';

        return `
          <button type="button" class="flyer-copy-date-card ${isSelected ? 'selected' : ''}" onclick="selectFlyerCopySourceDate('${item.uniqueKey}')">
            <div class="flyer-copy-card-top">
              <div class="flyer-copy-card-date-wrap">
                <span class="flyer-copy-card-date">${item.norm}/${item.year}</span>
                <span class="flyer-copy-card-weekday">${item.dayName}</span>
              </div>
              <span class="flyer-copy-card-count">${item.totalCount} ca</span>
            </div>
            <div class="flyer-copy-shift-chips">${shiftBadges.join('')}</div>
            <div class="flyer-copy-card-staff"><i class="fa-solid fa-users"></i> ${escapeFlyerHtml(staffPreview)}</div>
            ${locPreview}
          </button>
        `;
      }).join('');
    }
  }

  updateFlyerCopyModeUI();
  updateFlyerCopyPreviewAndButton();
}

function updateFlyerCopyPreviewAndButton() {
  const previewEl = document.getElementById('flyerCopySourcePreview');
  const confirmBtn = document.getElementById('btnConfirmCopyFlyerSchedule');
  const targetMeta = getActiveFlyerTargetDateMeta();

  const srcNorm = flyerCopyModalState.selectedSourceNorm;
  const srcDateKey = flyerCopyModalState.selectedSourceDateKey;

  if (!srcNorm) {
    if (previewEl) {
      previewEl.innerHTML = `<div class="flyer-copy-preview-hint">👆 Chọn một ngày đã có lịch ở danh sách trên hoặc nhập ngày nguồn (VD: <strong>12/12</strong>).</div>`;
    }
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  const parsedSrc = parseFlyerDateParts(srcNorm) || parseFlyerDateParts(srcDateKey);
  const isSameDay = parsedSrc
    ? (parsedSrc.day === targetMeta.day && parsedSrc.month === targetMeta.month &&
       (!parsedSrc.year || parsedSrc.year === targetMeta.year))
    : (normalizeFlyerDate(srcNorm) === targetMeta.norm);

  if (isSameDay) {
    if (previewEl) {
      previewEl.innerHTML = `<div class="flyer-copy-preview-warn"><i class="fa-solid fa-triangle-exclamation"></i> Ngày nguồn trùng với ngày đích (<strong>${targetMeta.norm}</strong>). Vui lòng chọn ngày khác.</div>`;
    }
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  let matchedItems = (FlyerState.assignmentsList || []).filter(as =>
    doesAssignmentMatchDate(as, srcNorm, srcDateKey)
  );
  let isSampleFallback = false;
  if (matchedItems.length === 0 && normalizeFlyerDate(srcNorm) === '22/10') {
    matchedItems = buildSample22Assignments();
    isSampleFallback = true;
  }

  if (matchedItems.length === 0) {
    if (previewEl) {
      previewEl.innerHTML = `<div class="flyer-copy-preview-warn"><i class="fa-solid fa-circle-xmark"></i> Ngày <strong>${escapeFlyerHtml(srcNorm)}</strong> hiện chưa có dữ liệu lịch phát tờ rơi để sao chép.</div>`;
    }
    if (confirmBtn) confirmBtn.disabled = true;
    return;
  }

  // Tạo bản xem trước nhanh theo từng ca
  const shiftLabels = {
    cangay: '⭐ Cả Ngày',
    sang: '🌅 Ca Sáng (7:00)',
    chieu: '☀️ Ca Chiều (15:00)',
    toi: '🌙 Ca Tối (19:00)'
  };
  const shiftLines = ['cangay', 'sang', 'chieu', 'toi'].map(sid => {
    const items = matchedItems.filter(it => it.shiftId === sid);
    if (items.length === 0) return '';
    const names = items.map(it => escapeFlyerHtml(it.staffName)).join(', ');
    return `<div class="flyer-copy-preview-row"><strong>${shiftLabels[sid]} (${items.length}):</strong> <span>${names}</span></div>`;
  }).filter(Boolean).join('');

  if (previewEl) {
    previewEl.innerHTML = `
      <div class="flyer-copy-preview-ready">
        <div class="flyer-copy-preview-head">
          <i class="fa-solid fa-circle-check text-emerald"></i>
          <span>Sẵn sàng sao chép <strong>${matchedItems.length} ca</strong> từ <strong>NGÀY ${escapeFlyerHtml(normalizeFlyerDate(srcNorm))}${isSampleFallback ? ' (Lịch mẫu)' : ''}</strong> → <strong>NGÀY ${targetMeta.norm}</strong></span>
        </div>
        <div class="flyer-copy-preview-shifts">${shiftLines}</div>
      </div>
    `;
  }
  if (confirmBtn) confirmBtn.disabled = false;
}

function confirmFlyerCopyFromModal() {
  const srcNorm = flyerCopyModalState.selectedSourceNorm;
  if (!srcNorm) {
    if (typeof showToast === 'function') showToast('⚠️ Vui lòng chọn một ngày nguồn đã có lịch!', 'warning');
    return;
  }

  const ok = copyFlyerScheduleFromDate(srcNorm, {
    srcDateKey: flyerCopyModalState.selectedSourceDateKey,
    mode: flyerCopyModalState.mode,
    includeLocation: flyerCopyModalState.includeLocation
  });

  if (ok) {
    closeFlyerCopyDateModal();
  }
}

function setupFlyerTableFilters() {
  const searchInput = document.getElementById('flyerTableSearchInput');
  const dateTitleInput = document.getElementById('flyerTableDateTitleInput');
  const shiftFilter = document.getElementById('flyerTableShiftFilter');
  const roleFilter = document.getElementById('flyerTableRoleFilter');

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      FlyerState.tableSearchQuery = e.target.value.trim().toLowerCase();
      renderFlyerScheduleTable();
    });
  }
  if (dateTitleInput) {
    dateTitleInput.addEventListener('input', (e) => {
      FlyerState.tableDateTitle = e.target.value.trim();
      FlyerState.currentDateKey = generateDateKeyFromStr(FlyerState.tableDateTitle);
      saveFlyerSelectedDate();
      renderFlyerScheduleTable();
    });
  }
  if (shiftFilter) {
    shiftFilter.addEventListener('change', (e) => {
      FlyerState.tableShiftFilter = e.target.value;
      renderFlyerScheduleTable();
    });
  }
  if (roleFilter) {
    roleFilter.addEventListener('change', (e) => {
      FlyerState.tableRoleFilter = e.target.value;
      renderFlyerScheduleTable();
    });
  }

  initFlyerCalendar();
}

// ==========================================================================
// 5. HIỂN THỊ THỐNG KÊ (QUICK STATS)
// ==========================================================================

function renderFlyerStats() {
  const statStaff = document.getElementById('statFlyerStaff');
  const statStaffDesc = document.getElementById('statFlyerStaffDesc');
  const statShifts = document.getElementById('statFlyerShifts');
  const statShiftsDesc = document.getElementById('statFlyerShiftsDesc');
  const statGroups = document.getElementById('statFlyerGroups');
  const statTotalFlyers = document.getElementById('statFlyerTotalCount');

  const nvCount = FlyerState.staffList.filter(s => s.role === 'NV').length;
  const pgCount = FlyerState.staffList.filter(s => s.role === 'PG').length;
  if (statStaff) statStaff.textContent = `${FlyerState.staffList.length} Người`;
  if (statStaffDesc) statStaffDesc.textContent = `NV: ${nvCount} • PG: ${pgCount}`;

  // Đếm ca trong tuần đang chọn
  const weekKey = getFlyerWeekKey();
  const weekAssignments = FlyerState.assignmentsList.filter(as => as.weekKey === weekKey || !as.weekKey);

  let morningCount = 0;
  let afternoonCount = 0;
  let eveningCount = 0;

  weekAssignments.forEach(as => {
    if (as.shiftId === 'sang') morningCount++;
    if (as.shiftId === 'chieu') afternoonCount++;
    if (as.shiftId === 'toi') eveningCount++;
  });

  if (statShifts) statShifts.textContent = `${weekAssignments.length} Lượt`;
  if (statShiftsDesc) statShiftsDesc.textContent = `Sáng: ${morningCount} • Chiều: ${afternoonCount} • Tối: ${eveningCount}`;

  if (statGroups) statGroups.textContent = `${FlyerState.groupList.length} Nhóm`;

  const estimatedFlyers = weekAssignments.length * 500;
  if (statTotalFlyers) statTotalFlyers.textContent = `${estimatedFlyers.toLocaleString('vi-VN')} Tờ`;
}

// ==========================================================================
// 6. BẢNG PHÂN LỊCH TỜ RƠI CHUẨN MẪU (VÀNG CHỮ ĐỎ - DÒNG XANH - TUYẾN ĐƯỜNG MERGE)
// ==========================================================================

function renderFlyerTable() {
  renderFlyerScheduleTable();

  if (FlyerState.currentView === 'summary') {
    renderFlyerSummaryTable();
  } else if (FlyerState.currentView === 'matrix') {
    renderFlyerMatrixTable();
  }
}

/**
 * Chuyển tab xem theo Nhóm (g1: TÊN NHÓM 1, g2: NHÓM 2, all: Tất cả nhóm)
 */
function switchFlyerGroup(groupId) {
  FlyerState.activeGroup = groupId;
  renderFlyerGroupTabs();
  renderFlyerScheduleTable();
}

/**
 * Cập nhật hiển thị tên các tab nhóm trên giao diện & trong popup
 */
function renderFlyerGroupTabs() {
  ensureDefaultGroups();
  const g1 = FlyerState.groupList.find(g => g.id === 'g1') || { name: 'TÊN NHÓM 1' };
  const g2 = FlyerState.groupList.find(g => g.id === 'g2') || { name: 'NHÓM 2' };

  const tabName1 = document.getElementById('tabName_g1');
  const tabName2 = document.getElementById('tabName_g2');
  if (tabName1) tabName1.textContent = g1.name;
  if (tabName2) tabName2.textContent = g2.name;

  const modalTab1 = document.getElementById('modalAddGroupName_g1');
  const modalTab2 = document.getElementById('modalAddGroupName_g2');
  if (modalTab1) modalTab1.textContent = g1.name;
  if (modalTab2) modalTab2.textContent = g2.name;

  const singleOpt1 = document.querySelector('#assignSingleGroupSelect option[value="g1"]');
  const singleOpt2 = document.querySelector('#assignSingleGroupSelect option[value="g2"]');
  if (singleOpt1) singleOpt1.textContent = g1.name;
  if (singleOpt2) singleOpt2.textContent = g2.name;

  const cur = FlyerState.activeGroup || 'g1';
  ['g1', 'g2', 'all'].forEach(id => {
    const btn = document.getElementById(`tabGroup_${id}`);
    if (btn) {
      if (id === cur) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    }
  });
}

/**
 * Mở modal đổi tiêu đề bảng (dành cho mobile & desktop, không dùng prompt bị trình duyệt chặn)
 */
function openEditGroupTitleModal() {
  const modal = document.getElementById('modalEditGroupTitle');
  if (!modal) return;
  const curName = FlyerState.customTableTitle || localStorage.getItem('flyer_custom_table_title') || 'BẢNG PHÂN LỊCH TỜ RƠI';
  const input = document.getElementById('editGroupTitleInput');
  if (input) input.value = curName;
  modal.classList.remove('hidden');
  setTimeout(() => {
    if (input) {
      input.focus();
      input.select();
    }
  }, 60);
}

function closeEditGroupTitleModal() {
  const modal = document.getElementById('modalEditGroupTitle');
  if (modal) modal.classList.add('hidden');
}

function setQuickGroupName(name) {
  const input = document.getElementById('editGroupTitleInput');
  if (input) {
    input.value = name;
    input.focus();
  }
}

function confirmSaveGroupTitleModal() {
  const input = document.getElementById('editGroupTitleInput');
  const newTitle = input ? input.value.trim() : '';

  if (!newTitle) {
    if (typeof showToast === 'function') showToast('⚠️ Vui lòng nhập tiêu đề bảng!', 'warning');
    return;
  }

  const trimmed = newTitle.toUpperCase();
  FlyerState.customTableTitle = trimmed;
  try {
    localStorage.setItem('flyer_custom_table_title', trimmed);
    saveFlyerToFirebase();
  } catch (e) {
    console.error(e);
  }

  renderFlyerScheduleTable();
  closeEditGroupTitleModal();

  if (typeof showToast === 'function') {
    showToast(`✅ Đã đổi tiêu đề bảng thành: "${trimmed}"`, 'success');
  }
}

function promptEditCurrentGroupName() {
  openEditGroupTitleModal();
}

function promptEditGroupName() {
  openEditGroupTitleModal();
}

/**
 * Sao chép nhanh toàn bộ lịch phân công từ nhóm này sang nhóm khác
 */
function copyFlyerScheduleFromGroup(srcGroupId = 'g1', targetGroupId = 'g2') {
  const targetMeta = getActiveFlyerTargetDateMeta();
  const dateTitle = targetMeta.norm;

  const srcItems = FlyerState.assignmentsList.filter(as => {
    return doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey) && (as.groupId || 'g1') === srcGroupId;
  });

  if (srcItems.length === 0) {
    if (typeof showToast === 'function') {
      showToast('Chưa có dữ liệu ở nhóm nguồn để sao chép!', 'warning');
    }
    return;
  }

  ensureDefaultGroups();
  const targetGroup = FlyerState.groupList.find(g => g.id === targetGroupId) || { id: targetGroupId, name: targetGroupId === 'g2' ? 'NHÓM 2' : 'TÊN NHÓM 1' };

  // Tạo danh sách nhân sự mới cho targetGroup
  const cloned = srcItems.map((item, idx) => ({
    id: 'as_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).substr(2, 6),
    staffId: item.staffId,
    staffName: item.staffName,
    role: item.role,
    phone: item.phone || '',
    dayIdx: item.dayIdx !== undefined ? item.dayIdx : targetMeta.dayObj.key,
    dayName: item.dayName || targetMeta.dayObj.name,
    dayShort: item.dayShort || targetMeta.dayObj.short,
    shiftId: item.shiftId,
    shiftName: item.shiftName,
    shiftTime: item.shiftTime,
    groupId: targetGroupId,
    groupName: targetGroup.name,
    location: item.location || '',
    note: item.note || '',
    dateStr: dateTitle,
    dateKey: targetMeta.dateKey,
    weekKey: item.weekKey || getFlyerWeekKey()
  }));

  // Bỏ các ca cũ của targetGroup trong ngày này
  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(as => {
    const isSameDate = doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey);
    const isTargetGroup = (as.groupId || 'g1') === targetGroupId;
    return !(isSameDate && isTargetGroup);
  });

  FlyerState.assignmentsList.push(...cloned);
  saveFlyerAssignments(false);
  renderFlyerScheduleTable();
  renderFlyerStats();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`✅ Đã sao chép ${cloned.length} ca sang ${targetGroup.name}!`, 'success');
  }
}

/**
 * Hiển thị chính xác Bảng Phân Lịch Tờ Rơi Chuẩn Mẫu (Vàng chữ đỏ, Dòng xanh, Tuyến đường merge)
 * Hỗ trợ tiêu đề bảng: TÊN NHÓM 1 & NHÓM 2, tự động chụp vào file ảnh khi Xuất
 */
function renderFlyerScheduleTable() {
  const tbody = document.getElementById('flyerScheduleTableBody');
  const dateHeader = document.getElementById('flyerTableDateHeader');
  if (!tbody) return;

  const dateTitle = (FlyerState.tableDateTitle || '22/10').trim();
  if (dateHeader) {
    dateHeader.textContent = `NGÀY ${dateTitle}`;
  }

  // Cập nhật tiêu đề bảng
  const groupPill = document.getElementById('flyerTableGroupPill');
  const groupHeading = document.getElementById('flyerTableGroupHeading');
  const groupSub = document.getElementById('flyerTableGroupSub');

  const customTitle = FlyerState.customTableTitle || localStorage.getItem('flyer_custom_table_title') || 'BẢNG PHÂN LỊCH TỜ RƠI';

  if (groupPill) groupPill.style.display = 'none';
  if (groupHeading) groupHeading.textContent = customTitle;
  if (groupSub) groupSub.textContent = `BẢNG PHÂN LỊCH PHÁT TỜ RƠI CHI TIẾT • NGÀY ${dateTitle}`;

  // Ẩn thanh chọn nhóm
  const switcher = document.getElementById('flyerGroupSwitcherWrapper');
  if (switcher) switcher.style.display = 'none';

  const targetMeta = getActiveFlyerTargetDateMeta();

  // Lấy toàn bộ nhân sự trong ngày đang chọn (chung 1 bảng duy nhất)
  let rawList = (FlyerState.assignmentsList || []).filter(as => {
    return doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey);
  });

  // Áp dụng bộ lọc tìm kiếm, ca, chức vụ
  const q = FlyerState.tableSearchQuery;
  const shiftF = FlyerState.tableShiftFilter;
  const roleF = FlyerState.tableRoleFilter;

  let filteredList = rawList.filter(item => {
    const matchSearch = !q ||
      item.staffName.toLowerCase().includes(q) ||
      (item.location && item.location.toLowerCase().includes(q));

    const matchShift = (shiftF === 'all') || (item.shiftId === shiftF);
    const matchRole = (roleF === 'all') || (item.role === roleF);

    return matchSearch && matchShift && matchRole;
  });

  if (filteredList.length === 0) {
    const isSearching = !!q || shiftF !== 'all' || roleF !== 'all';
    const availableDates = getFlyerScheduledDatesSummary(true);
    const latestOther = availableDates.length > 0 ? availableDates[0] : null;
    const quickCopyBtnHtml = latestOther
      ? `<button type="button" class="btn btn-secondary btn-sm" onclick="copyFlyerScheduleFromDate('${latestOther.norm}', { srcDateKey: '${latestOther.dateKey}' })" style="font-weight: 700; color: #059669; border-color: #a7f3d0; background: #ecfdf5;">
          <i class="fa-solid fa-bolt"></i> Chép Nhanh Từ ${latestOther.norm} (${latestOther.totalCount} ca)
        </button>`
      : `<button type="button" class="btn btn-secondary btn-sm" onclick="copyFlyerScheduleFromDate('22/10', { srcDateKey: '2026-10-22' })" style="font-weight: 700; color: #0284c7;">
          <i class="fa-solid fa-copy"></i> Dùng Lịch Mẫu 22/10
        </button>`;

    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: #64748b; padding: 40px 20px;">
          <div style="font-size: 2.2rem; margin-bottom: 10px;">📅</div>
          <strong style="color: #1e293b; font-size: 1rem;">
            ${isSearching ? 'Không có ca phân lịch nào phù hợp bộ lọc.' : `Chưa có lịch phát tờ rơi cho NGÀY ${dateTitle}`}
          </strong>
          <p style="font-size: 0.82rem; color: #64748b; margin: 6px 0 14px;">
            ${isSearching ? 'Hãy thử chọn lại ca trực hoặc từ khóa tìm kiếm.' : 'Bạn có thể thêm nhân viên mới hoặc sao chép lịch từ bất kỳ ngày nào đã sắp lịch trước đó.'}
          </p>
          <div style="display: flex; gap: 8px; justify-content: center; flex-wrap: wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="openFlyerAssignmentModal()">
              <i class="fa-solid fa-plus"></i> Thêm Nhân Viên Cho Ngày Này
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="openFlyerCopyDateModal()" style="font-weight: 700; color: #0284c7; border-color: #7dd3fc; background: #f0f9ff;">
              <i class="fa-solid fa-copy"></i> Sao Chép Từ Ngày Đã Có Lịch...
            </button>
            ${!isSearching ? quickCopyBtnHtml : ''}
          </div>
        </td>
      </tr>
    `;
    return;
  }

  // Hiển thị chung tất cả nhân viên trong 1 bảng duy nhất
  tbody.innerHTML = renderShiftsHtmlForList(filteredList, dateTitle);
}

/**
 * Tạo HTML hiển thị các ca và ô Tuyến Đường merge rowspan cho một danh sách ca trực
 */
function renderShiftsHtmlForList(itemsList, dateTitle) {
  const shiftKeys = ['cangay', 'sang', 'chieu', 'toi'];
  let html = '';
  let renderedShiftsCount = 0;

  shiftKeys.forEach(shiftId => {
    const shiftItems = itemsList.filter(it => it.shiftId === shiftId);
    if (shiftItems.length === 0) return;

    // Dòng ngăn cách xanh lá giữa các ca
    if (renderedShiftsCount > 0) {
      html += `
        <tr class="flyer-shift-divider">
          <td colspan="5"></td>
        </tr>
      `;
    }
    renderedShiftsCount++;

    let defaultShiftTime = '7:00';
    if (shiftId === 'cangay') defaultShiftTime = 'CẢ NGÀY';
    else if (shiftId === 'sang') defaultShiftTime = '7:00';
    else if (shiftId === 'chieu') defaultShiftTime = '15:00';
    else if (shiftId === 'toi') defaultShiftTime = '19:00';

    // Tuyến đường chung của ca
    const shiftLocation = shiftItems.find(it => it.location && it.location.trim())?.location || '';

    shiftItems.forEach((item, idx) => {
      let displayName = item.staffName.trim().toUpperCase();
      if (item.role === 'PG' && !displayName.includes('(PG)')) {
        displayName += ' (PG)';
      }

      const itemTime = item.shiftTime || defaultShiftTime;
      const timeText = (shiftId === 'cangay' || itemTime.toUpperCase() === 'CẢ NGÀY')
        ? `CẢ NGÀY ${item.dateStr || dateTitle}`
        : `${itemTime} NGÀY ${item.dateStr || dateTitle}`;

      const formattedStaffName = formatFlyerStaffNameHtml(displayName);

      html += `
        <tr>
          <!-- 1. STT: Đếm lại từ 1 cho từng ca y hệt ảnh mẫu -->
          <td class="td-stt"><strong>${idx + 1}</strong></td>

          <!-- 2. NHÂN VIÊN: In hoa đậm (chữ (PG) tô đỏ) -->
          <td class="td-staff"><strong>${formattedStaffName}</strong></td>

          <!-- 3. THỜI GIAN & NGÀY: Căn giữa, in đậm -->
          <td class="td-datetime"><strong>${timeText}</strong></td>
      `;

      // 4. TUYẾN ĐƯỜNG: Ô gộp (rowspan) lớn bên phải
      if (idx === 0) {
        const formattedLoc = formatFlyerLocationHtml(shiftLocation);
        html += `
          <td class="td-location" rowspan="${shiftItems.length}">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
              <strong style="white-space: pre-line; line-height: 1.65; flex: 1; text-align: left;">${formattedLoc}</strong>
              <button type="button" class="btn btn-secondary btn-sm no-export" style="font-size: 0.72rem; padding: 2px 6px; border: 1px solid #cbd5e1; flex-shrink: 0;" title="Chỉnh sửa tuyến đường cho ca này" onclick="openFlyerShiftLocationPrompt('${shiftId}', '${encodeURIComponent(shiftLocation)}')">
                <i class="fa-solid fa-pen text-blue"></i>
              </button>
            </div>
          </td>
        `;
      }

      // 5. THAO TÁC: Nút sửa / xóa (ẩn khi xuất ảnh)
      html += `
          <td class="td-actions no-export">
            <div style="display: flex; gap: 4px; justify-content: center;">
              <button type="button" class="btn btn-secondary btn-sm" style="padding: 2px 6px; font-size: 0.75rem;" title="Sửa ca của ${displayName}" onclick="openFlyerAssignmentModal('${item.id}')">
                <i class="fa-solid fa-pen"></i>
              </button>
              <button type="button" class="btn btn-secondary btn-sm" style="padding: 2px 6px; font-size: 0.75rem; color: #dc2626;" title="Xóa ${displayName} khỏi ca này" onclick="deleteFlyerAssignment('${item.id}')">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    });
  });

  return html;
}

/**
 * Định dạng hiển thị tên nhân viên:
 * Nếu tên nhân viên có (PG) thì tô đỏ chữ (PG)
 */
function formatFlyerStaffNameHtml(name) {
  if (!name) return '';
  const escaped = String(name)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped.replace(/\(\s*PG\s*\)/gi, '<span class="flyer-pg-highlight" style="color: #dc2626 !important; font-weight: 900;">(PG)</span>');
}

/**
 * Định dạng hiển thị tuyến đường:
 * - Hỗ trợ xuống dòng (\n -> <br>)
 * - Tự động tách dòng nếu người dùng nhập dính nhiều buổi (VD: ". 🌅 BUỔI CHIỀU : ")
 */
function formatFlyerLocationHtml(loc) {
  if (!loc) return '';
  let text = String(loc);

  // Tự động ngắt dòng nếu người dùng nhập nhiều buổi trong 1 ô mà quên bấm Enter
  text = text.replace(/([.!?])\s*(?=([🌅☀️🌙⭐📍🛵🏢🏬•\*]\s*)?(BUỔI SÁNG|BUỔI CHIỀU|BUỔI TỐI|CA SÁNG|CA CHIỀU|CA TỐI)\b)/gi, '$1\n');

  // Escape HTML để bảo vệ hiển thị an toàn
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Chuyển ký tự xuống dòng thành <br>
  return escaped.replace(/\r?\n/g, '<br>');
}

function resetFlyerToSample() {
  const confirmMsg = 'Bạn có muốn nạp lại dữ liệu mẫu chuẩn cho riêng NGÀY 22/10 không?\n\n✅ Yên tâm: Lịch đã sắp của tất cả các ngày khác trong tháng vẫn được GIỮ NGUYÊN 100%.';
  if (typeof confirm === 'function' && !confirm(confirmMsg)) {
    return;
  }

  const prevSnapshot = JSON.parse(JSON.stringify(FlyerState.assignmentsList || []));
  recordFlyerLocalBackup('before_reset_sample_22_10', prevSnapshot);
  saveFlyerCloudSafetyBackup('before_reset_sample_22_10', prevSnapshot);

  FlyerState.tableDateTitle = '22/10';
  FlyerState.currentDateKey = '2026-10-22';
  FlyerState.calYear = 2026;
  FlyerState.calMonth = 9;
  saveFlyerSelectedDate();

  const dateInput = document.getElementById('flyerTableDateTitleInput');
  if (dateInput) dateInput.value = '22/10';

  // CHỈ đặt lại riêng ngày 22/10, tuyệt đối KHÔNG xóa các ngày khác!
  initDemoAssignments(false);
  saveFlyerAssignments(false);
  flushPendingFlyerSave();
  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();
  if (typeof showToast === 'function') {
    showToast('✅ Đã nạp lại bảng mẫu riêng cho Ngày 22/10 (lịch các ngày khác vẫn giữ nguyên)!', 'success');
  }
}

// ==========================================================================
// 6B. GIAO DIỆN CHỈNH SỬA TUYẾN ĐƯỜNG & CHỌN ICON ĐẸP
// ==========================================================================

const FLYER_ROUTE_ICONS = [
  '📍', '🗺️', '🛣️', '🏢', '🏬', '🏪', '🛒', '🛵', '🚗', '🚶',
  '🌅', '☀️', '🌙', '⭐', '✨', '🎯', '🚩', '📌', '📢', '🎁',
  '🏫', '🏥', '🏖️', '⚡', '🔔', '🏷️', '📦', '🟢'
];

const FLYER_ROUTE_TEMPLATES = [
  '☀️ BUỔI SÁNG : BỜ KÈ CHỢ P7, ĐƯỜNG TRƯƠNG PHÙNG XUÂN\n🌅 BUỔI CHIỀU : CẢNG CÁ P8, KCN MINH PHÚ, CHỢ P8',
  '📍 Tuyến Chợ & Khu Dân Cư',
  '🛵 Tuyến Trường Học & Công Viên',
  '🏢 Tuyến Ngã Tư & Trung Tâm',
  '🏬 Tuyến Bến Xe & Phố Đi Bộ'
];

function openFlyerShiftLocationPrompt(shiftId, currentLocEncoded) {
  const currentLoc = decodeURIComponent(currentLocEncoded || '');
  openFlyerLocationModal(shiftId, currentLoc);
}

function openFlyerLocationModal(shiftId, currentLoc = '') {
  const modal = document.getElementById('modalFlyerLocationModal');
  const shiftInput = document.getElementById('flyerLocModalShiftId');
  const textarea = document.getElementById('flyerLocModalInput');
  const shiftBadge = document.getElementById('flyerLocModalShiftBadge');
  const dateBadge = document.getElementById('flyerLocModalDateBadge');
  const iconGrid = document.getElementById('flyerIconPickerGrid');
  const sugList = document.getElementById('flyerLocSuggestionsList');

  if (!modal) return;

  const dateTitle = (FlyerState.tableDateTitle || '22/10').trim();

  let shiftName = 'Ca Sáng (7:00)';
  if (shiftId === 'cangay') shiftName = '⭐ CẢ NGÀY';
  else if (shiftId === 'sang') shiftName = '🌅 Ca Sáng (7:00)';
  else if (shiftId === 'chieu') shiftName = '☀️ Ca Chiều (15:00)';
  else if (shiftId === 'toi') shiftName = '🌙 Ca Tối (19:00)';

  if (shiftInput) shiftInput.value = shiftId;
  if (shiftBadge) shiftBadge.textContent = shiftName;
  if (dateBadge) dateBadge.textContent = `NGÀY ${dateTitle}`;

  // Render danh sách Icon Đẹp
  if (iconGrid) {
    iconGrid.innerHTML = FLYER_ROUTE_ICONS.map(icon => `
      <button type="button" class="flyer-icon-btn" onclick="insertIconToFlyerLocation('${icon}')" title="Chèn icon ${icon}">
        ${icon}
      </button>
    `).join('');
  }

  // Render gợi ý mẫu nhanh
  if (sugList) {
    sugList.innerHTML = FLYER_ROUTE_TEMPLATES.map(tpl => `
      <button type="button" class="flyer-template-pill" onclick="applyFlyerLocationTemplate('${tpl}')">
        ${tpl.replace(/\n/g, ' ⤶ ')}
      </button>
    `).join('');
  }

  // Đảm bảo nếu nội dung cũ dính liền buổi sáng & chiều thì tự tách dòng trong textarea
  let initialLoc = currentLoc;
  if (initialLoc && !initialLoc.includes('\n')) {
    initialLoc = initialLoc.replace(/([.!?])\s*(?=([🌅☀️🌙⭐📍🛵🏢🏬•\*]\s*)?(BUỔI SÁNG|BUỔI CHIỀU|BUỔI TỐI|CA SÁNG|CA CHIỀU|CA TỐI)\b)/gi, '$1\n');
  }

  if (textarea) {
    textarea.value = initialLoc;
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }, 120);
  }

  modal.classList.remove('hidden');
}

function closeFlyerLocationModal() {
  const modal = document.getElementById('modalFlyerLocationModal');
  if (modal) modal.classList.add('hidden');
}

function insertIconToFlyerLocation(icon) {
  const textarea = document.getElementById('flyerLocModalInput');
  if (!textarea) return;

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const val = textarea.value;

  const insertText = icon + ' ';
  textarea.value = val.substring(0, start) + insertText + val.substring(end);
  const newPos = start + insertText.length;
  textarea.focus();
  textarea.setSelectionRange(newPos, newPos);
}

function applyFlyerLocationTemplate(text) {
  const textarea = document.getElementById('flyerLocModalInput');
  if (!textarea) return;
  textarea.value = text;
  textarea.focus();
  textarea.setSelectionRange(text.length, text.length);
}

function saveFlyerLocationFromModal() {
  const shiftId = document.getElementById('flyerLocModalShiftId')?.value || 'sang';
  const textarea = document.getElementById('flyerLocModalInput');
  const newLoc = textarea ? textarea.value.trim() : '';

  const targetMeta = getActiveFlyerTargetDateMeta();
  let updatedCount = 0;

  FlyerState.assignmentsList.forEach(item => {
    if (item.shiftId === shiftId && doesAssignmentMatchDate(item, targetMeta.norm, targetMeta.dateKey)) {
      item.location = newLoc;
      updatedCount++;
    }
  });

  saveFlyerAssignments(false);
  flushPendingFlyerSave();
  closeFlyerLocationModal();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`✅ Đã cập nhật tuyến đường (${updatedCount} nhân sự) ngày ${FlyerState.tableDateTitle}!`, 'success');
  }
}

// ==========================================================================
// 7. THAO TÁC THÊM / SỬA / XÓA CA TRỰC (CHỌN NHIỀU NHÂN VIÊN VÀ TỰ ĐỘNG LƯU FIREBASE)
// ==========================================================================

function openFlyerAssignmentModal(editId = null, presetDay = null, presetShift = null, presetLocation = null) {
  const modal = document.getElementById('modalFlyerAssignmentForm');
  const title = document.getElementById('assignmentModalTitle');
  const subtitle = document.getElementById('assignmentModalSubtitle');
  const idInput = document.getElementById('assignmentEditId');
  const multiWrap = document.getElementById('assignMultiStaffWrap');
  const singleWrap = document.getElementById('assignSingleStaffWrap');
  const saveBtnText = document.getElementById('btnSaveAssignmentModalText');

  if (!modal) return;

  // Đóng lịch chọn ngày nếu đang mở để tránh che khuất modal
  const calPopover = document.getElementById('flyerCalendarPopover');
  if (calPopover) calPopover.classList.add('hidden');

  const activeDate = (FlyerState.tableDateTitle || '22/10').trim();

  if (editId) {
    // Chế độ chỉnh sửa 1 ca cụ thể (bấm icon bút chì ở từng dòng)
    const item = FlyerState.assignmentsList.find(as => as.id === editId);
    if (!item) return;

    if (idInput) idInput.value = item.id;
    if (multiWrap) multiWrap.classList.add('hidden');
    if (singleWrap) singleWrap.classList.remove('hidden');

    if (title) title.textContent = '✏️ Chỉnh Sửa Ca Phân Lịch';
    if (subtitle) subtitle.textContent = `Cập nhật thông tin ca trực của nhân sự ngày ${activeDate}`;
    if (saveBtnText) saveBtnText.textContent = 'Lưu Thay Đổi';

    const nameDisplay = document.getElementById('assignSingleStaffNameDisplay');
    const singleShift = document.getElementById('assignSingleShiftSelect');
    const singleLoc = document.getElementById('assignSingleLocationInput');
    const singleNote = document.getElementById('assignSingleNoteInput');

    let displayName = item.staffName;
    if (item.role === 'PG' && !displayName.includes('(PG)')) displayName += ' (PG)';
    if (nameDisplay) nameDisplay.innerHTML = formatFlyerStaffNameHtml(displayName);
    if (singleShift) singleShift.value = item.shiftId || 'sang';
    const singleGroup = document.getElementById('assignSingleGroupSelect');
    if (singleGroup) singleGroup.value = item.groupId || 'g1';
    if (singleLoc) singleLoc.value = item.location || '';
    if (singleNote) singleNote.value = item.note || '';

  } else {
    // Chế độ thêm nhiều nhân viên vào lịch theo checklist (Đúng theo yêu cầu người dùng)
    FlyerState.presetDayIdx = (typeof presetDay === 'number') ? presetDay : null;
    FlyerState.presetGroupId = presetLocation || null;

    if (idInput) idInput.value = '';
    if (multiWrap) multiWrap.classList.remove('hidden');
    if (singleWrap) singleWrap.classList.add('hidden');

    if (title) title.textContent = '👥 Chọn Nhân Viên Thêm Vào Lịch';
    if (subtitle) subtitle.textContent = `Tích chọn nhân viên để thêm nhanh vào Ngày ${activeDate}`;

    // Xác định ca trực mặc định
    let targetShift = presetShift || 'sang';
    if (!presetShift && FlyerState.tableShiftFilter && FlyerState.tableShiftFilter !== 'all') {
      targetShift = FlyerState.tableShiftFilter;
    }

    // Reset ô tìm kiếm và ô thêm nhanh trước khi render
    const searchInput = document.getElementById('assignStaffCheckSearch');
    if (searchInput) searchInput.value = '';
    const quickNameInput = document.getElementById('assignQuickNewStaffName');
    if (quickNameInput) quickNameInput.value = '';

    modal.classList.remove('hidden');
    selectFlyerAddShift(targetShift, false);
    renderMultiStaffChecklist();
    return;
  }

  modal.classList.remove('hidden');
}

function selectFlyerAddGroup(groupId, reRender = true) {
  const input = document.getElementById('assignModalGroupSelect');
  if (input) input.value = groupId;

  const pills = document.querySelectorAll('#flyerAddGroupPills .flyer-group-pill-btn');
  pills.forEach(pill => {
    if (pill.getAttribute('data-group') === groupId) {
      pill.classList.add('active');
    } else {
      pill.classList.remove('active');
    }
  });

  if (reRender) {
    renderMultiStaffChecklist();
  }
}

function selectFlyerAddShift(shiftId, reRender = true) {
  const shiftInput = document.getElementById('assignModalShiftSelect');
  if (shiftInput) shiftInput.value = shiftId;

  // Cập nhật giao diện pills
  const pills = document.querySelectorAll('#flyerAddShiftPills .flyer-shift-pill');
  pills.forEach(pill => {
    if (pill.getAttribute('data-shift') === shiftId) {
      pill.classList.add('active');
    } else {
      pill.classList.remove('active');
    }
  });

  if (reRender) {
    renderMultiStaffChecklist();
  }
}

function renderMultiStaffChecklist(autoCheckIds = []) {
  const container = document.getElementById('assignStaffChecklistContainer');
  if (!container) return;

  const currentShift = document.getElementById('assignModalShiftSelect')?.value || 'sang';
  const targetMeta = getActiveFlyerTargetDateMeta();

  // Tập hợp các nhân sự đã có trong ca này của ngày đang xem (chung cả bảng)
  const staffIdsInThisShift = new Set();
  const staffNamesInThisShift = new Set();
  FlyerState.assignmentsList.forEach(as => {
    if (doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey) &&
        as.shiftId === currentShift) {
      if (as.staffName && String(as.staffName).trim()) {
        staffNamesInThisShift.add(String(as.staffName).trim().toUpperCase());
      } else if (as.staffId) {
        staffIdsInThisShift.add(String(as.staffId));
      }
    }
  });

  if (!Array.isArray(FlyerState.staffList) || FlyerState.staffList.length === 0) {
    FlyerState.staffList = [...DEFAULT_FLYER_STAFF];
  }
  const staffList = FlyerState.staffList;

  if (staffList.length === 0) {
    container.innerHTML = `
      <div style="text-align: center; color: #64748b; padding: 24px 10px; font-size: 0.85rem;">
        Chưa có nhân sự nào trong danh mục. Hãy nhập tên ở ô thêm nhanh phía trên để tạo ngay.
      </div>
    `;
    updateStaffChecklistCount();
    return;
  }

  const autoCheckSet = new Set((autoCheckIds || []).map(id => String(id)));
  const searchQuery = (document.getElementById('assignStaffCheckSearch')?.value || '').toLowerCase().trim();

  let html = '';
  staffList.forEach(s => {
    const normName = String(s.name || '').trim().toUpperCase();
    const isInShift = staffNamesInThisShift.has(normName) || staffIdsInThisShift.has(String(s.id));
    const isAutoChecked = !isInShift && autoCheckSet.has(String(s.id));

    const roleBadge = s.role === 'PG'
      ? '<span class="flyer-badge-role role-pg">PG</span>'
      : '<span class="flyer-badge-role role-nv">NV</span>';

    const groupText = s.group ? `<span class="flyer-staff-check-group">• ${s.group}</span>` : '';
    const inShiftBadge = isInShift
      ? '<span class="flyer-staff-in-shift-badge"><i class="fa-solid fa-check"></i> Đã trong ca</span>'
      : '';

    const isMatch = !searchQuery || s.name.toLowerCase().includes(searchQuery) || (s.group && s.group.toLowerCase().includes(searchQuery));
    const displayStyle = isMatch ? 'display: flex;' : 'display: none;';

    html += `
      <label class="flyer-staff-check-item ${isInShift ? 'in-shift' : ''} ${isAutoChecked ? 'selected' : ''}" style="${displayStyle}" data-id="${s.id}" data-name="${s.name.toLowerCase()}" data-inshift="${isInShift ? '1' : '0'}">
        <input type="checkbox" value="${s.id}" class="flyer-staff-cb" ${isInShift ? 'disabled' : ''} ${isAutoChecked ? 'checked' : ''} onchange="onStaffChecklistChange(this)">
        <div class="flyer-staff-check-info">
          <span class="flyer-staff-check-name">${formatFlyerStaffNameHtml(s.name)}</span>
          ${roleBadge}
          ${groupText}
        </div>
        ${inShiftBadge}
      </label>
    `;
  });

  container.innerHTML = html;
  updateStaffChecklistCount();
}

/**
 * Thêm nhanh nhân viên / PG mới ngay trong popup Chọn Nhân Viên Thêm Vào Lịch
 */
function quickAddStaffInAssignmentModal() {
  const nameInput = document.getElementById('assignQuickNewStaffName');
  const roleSelect = document.getElementById('assignQuickNewStaffRole');
  const rawName = nameInput ? nameInput.value.trim().toUpperCase() : '';
  const role = roleSelect ? roleSelect.value : 'NV';

  if (!rawName) {
    if (typeof showToast === 'function') {
      showToast('⚠️ Vui lòng nhập họ tên nhân viên / PG cần thêm!', 'warning');
    }
    if (nameInput) nameInput.focus();
    return;
  }

  // Giữ lại các nhân sự đang được tick chọn hiện tại
  const currentCheckedIds = Array.from(
    document.querySelectorAll('#assignStaffChecklistContainer input.flyer-staff-cb:checked:not(:disabled)')
  ).map(cb => String(cb.value));

  if (!Array.isArray(FlyerState.staffList)) {
    FlyerState.staffList = [...DEFAULT_FLYER_STAFF];
  }

  let targetStaff = FlyerState.staffList.find(s => String(s.name || '').trim().toUpperCase() === rawName);
  if (!targetStaff) {
    targetStaff = {
      id: (role === 'PG' ? 'pg_' : 'nv_') + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
      name: rawName,
      role: role,
      group: 'TÊN NHÓM 1',
      phone: '',
      note: ''
    };
    FlyerState.staffList.unshift(targetStaff);
    saveFlyerStaff(false);
    renderQuickAssignStaffCheckboxes();
    renderFlyerStats();
  }

  if (nameInput) nameInput.value = '';
  const searchInput = document.getElementById('assignStaffCheckSearch');
  if (searchInput) searchInput.value = '';

  if (!currentCheckedIds.includes(String(targetStaff.id))) {
    currentCheckedIds.push(String(targetStaff.id));
  }

  renderMultiStaffChecklist(currentCheckedIds);

  if (typeof showToast === 'function') {
    showToast(`✅ Đã thêm & tích chọn "${rawName}"! Bấm "Thêm Vào Lịch" để hoàn tất.`, 'success');
  }
}

function onStaffChecklistChange(checkbox) {
  if (checkbox) {
    const item = checkbox.closest('.flyer-staff-check-item');
    if (item) {
      if (checkbox.checked) {
        item.classList.add('selected');
      } else {
        item.classList.remove('selected');
      }
    }
  }
  updateStaffChecklistCount();
}

function updateStaffChecklistCount() {
  const checkedCbs = document.querySelectorAll('#assignStaffChecklistContainer input.flyer-staff-cb:checked:not(:disabled)');
  const count = checkedCbs.length;

  const countBadge = document.getElementById('assignSelectedCountBadge');
  if (countBadge) {
    countBadge.textContent = `Đã chọn: ${count} nhân sự`;
  }

  const saveBtnText = document.getElementById('btnSaveAssignmentModalText');
  if (saveBtnText) {
    saveBtnText.textContent = count > 0 ? `Thêm (${count}) Nhân Viên Vào Lịch` : 'Thêm Vào Lịch';
  }
}

function selectAllStaffChecklist(isSelectAll) {
  const container = document.getElementById('assignStaffChecklistContainer');
  if (!container) return;

  const items = container.querySelectorAll('.flyer-staff-check-item');
  items.forEach(item => {
    // Chỉ chọn những mục đang hiển thị và chưa có trong ca (không bị disabled)
    if (item.style.display !== 'none') {
      const cb = item.querySelector('input.flyer-staff-cb:not(:disabled)');
      if (cb) {
        cb.checked = isSelectAll;
        if (isSelectAll) {
          item.classList.add('selected');
        } else {
          item.classList.remove('selected');
        }
      }
    }
  });

  updateStaffChecklistCount();
}

function filterMultiStaffChecklist() {
  const query = (document.getElementById('assignStaffCheckSearch')?.value || '').toLowerCase().trim();
  const container = document.getElementById('assignStaffChecklistContainer');
  if (!container) return;

  const items = container.querySelectorAll('.flyer-staff-check-item');
  items.forEach(item => {
    const name = item.getAttribute('data-name') || '';
    if (!query || name.includes(query)) {
      item.style.display = 'flex';
    } else {
      item.style.display = 'none';
    }
  });
}

function deleteFlyerGroupShift(groupKey) {
  const itemsToDelete = FlyerState.assignmentsList.filter(item => {
    const locKey = (item.location || item.groupName || '').trim().toLowerCase();
    return `${item.dayIdx}__${item.shiftId}__${locKey}` === groupKey;
  });

  if (itemsToDelete.length === 0) return;

  const count = itemsToDelete.length;
  const shiftName = itemsToDelete[0].shiftName || '';
  const dayName = itemsToDelete[0].dayName || '';
  const confirmMsg = `Bạn có chắc muốn xóa ca trực ${dayName} (${shiftName}) gồm ${count} nhân viên khỏi bảng?`;
  if (typeof confirm === 'function' && !confirm(confirmMsg)) return;

  const idsToDelete = new Set(itemsToDelete.map(it => it.id));
  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(it => !idsToDelete.has(it.id));

  // Lưu cục bộ và LƯU NGAY LẬP TỨC LÊN FIREBASE
  saveFlyerAssignments(false);
  flushPendingFlyerSave();

  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`Đã xóa ca trực ${dayName} (${shiftName})!`, 'info');
  }
}

function closeFlyerAssignmentModal() {
  const modal = document.getElementById('modalFlyerAssignmentForm');
  if (modal) modal.classList.add('hidden');
}

function saveFlyerAssignmentFromModal() {
  const idInput = document.getElementById('assignmentEditId');
  const editId = idInput ? idInput.value : '';

  if (editId) {
    // Cập nhật ca đã có
    const item = FlyerState.assignmentsList.find(as => as.id === editId);
    if (item) {
      const singleShift = document.getElementById('assignSingleShiftSelect');
      const singleLoc = document.getElementById('assignSingleLocationInput');
      const singleNote = document.getElementById('assignSingleNoteInput');

      const shiftId = singleShift ? singleShift.value : item.shiftId;
      const shiftInfo = FLYER_SHIFTS.find(s => s.id === shiftId) || { name: 'Buổi Sáng', time: '07:30 - 09:30' };

      let defaultShiftTime = '7:00';
      if (shiftId === 'cangay') defaultShiftTime = 'CẢ NGÀY';
      else if (shiftId === 'sang') defaultShiftTime = '7:00';
      else if (shiftId === 'chieu') defaultShiftTime = '15:00';
      else if (shiftId === 'toi') defaultShiftTime = '19:00';

      item.shiftId = shiftId;
      item.shiftName = shiftInfo.name;
      item.shiftTime = defaultShiftTime;

      item.groupId = 'all';
      item.groupName = 'Chung';

      if (singleLoc && singleLoc.value.trim()) item.location = singleLoc.value.trim();
      if (singleNote) item.note = singleNote.value.trim();

      saveFlyerAssignments(false);
      closeFlyerAssignmentModal();
      renderFlyerStats();
      renderFlyerTable();
      renderFlyerCalendar();

      if (typeof showToast === 'function') {
        showToast(`✅ Đã cập nhật ca cho ${item.staffName}!`, 'success');
      }
    }
    return;
  }

  // Thêm nhanh nhiều nhân viên đã tích chọn từ checklist
  const checkedCbs = Array.from(document.querySelectorAll('#assignStaffChecklistContainer input.flyer-staff-cb:checked:not(:disabled)'));
  if (checkedCbs.length === 0) {
    if (typeof showToast === 'function') {
      showToast('⚠️ Vui lòng tích chọn ít nhất 1 nhân sự để thêm vào lịch!', 'warning');
    }
    return;
  }

  const shiftSelect = document.getElementById('assignModalShiftSelect');
  const shiftId = shiftSelect ? shiftSelect.value : 'sang';

  const targetMeta = getActiveFlyerTargetDateMeta();
  const dateStr = targetMeta.norm;
  const dateKey = targetMeta.dateKey;
  FlyerState.tableDateTitle = dateStr;
  FlyerState.currentDateKey = dateKey;

  const shiftInfo = FLYER_SHIFTS.find(s => s.id === shiftId) || { name: 'Buổi Sáng', time: '07:30 - 09:30' };
  let defaultShiftTime = '7:00';
  let shiftDisplayName = 'Ca Sáng (7:00)';
  if (shiftId === 'cangay') { defaultShiftTime = 'CẢ NGÀY'; shiftDisplayName = 'CẢ NGÀY'; }
  else if (shiftId === 'sang') { defaultShiftTime = '7:00'; shiftDisplayName = 'Ca Sáng (7:00)'; }
  else if (shiftId === 'chieu') { defaultShiftTime = '15:00'; shiftDisplayName = 'Ca Chiều (15:00)'; }
  else if (shiftId === 'toi') { defaultShiftTime = '19:00'; shiftDisplayName = 'Ca Tối (19:00)'; }

  // Tìm tuyến đường hiện tại của ca này (dùng chung cho toàn bộ nhân sự trong ca)
  const existingShiftItems = FlyerState.assignmentsList.filter(as => {
    return doesAssignmentMatchDate(as, dateStr, dateKey) &&
      as.shiftId === shiftId;
  });
  const defaultLocation = (shiftId === 'chieu' ? 'Tuyến Công Viên & Bến Xe' : 'Tuyến Chợ & Khu Dân Cư');
  const commonLocation = existingShiftItems.find(it => it.location && it.location.trim())?.location || defaultLocation;

  const weekKey = `THÁNG ${targetMeta.month}_${FlyerState.currentWeek || 'Tuần 1'}`;
  const staffPool = (Array.isArray(FlyerState.staffList) && FlyerState.staffList.length > 0)
    ? FlyerState.staffList
    : DEFAULT_FLYER_STAFF;

  // Tính thứ trong tuần theo ngày đang chọn (hoặc theo ô đã chọn từ bảng ma trận)
  const computedDayIdx = (typeof FlyerState.presetDayIdx === 'number' && FlyerState.presetDayIdx >= 0 && FlyerState.presetDayIdx <= 6)
    ? FlyerState.presetDayIdx
    : targetMeta.dayObj.key;
  const dayObj = FLYER_DAYS[computedDayIdx] || targetMeta.dayObj || FLYER_DAYS[0];
  const targetGroupId = FlyerState.presetGroupId || 'all';
  const targetGroupObj = FlyerState.groupList.find(g => g.id === targetGroupId);
  const targetGroupName = targetGroupObj ? targetGroupObj.name : 'Chung';

  let addedCount = 0;

  checkedCbs.forEach(cb => {
    const staffId = cb.value;
    const staff = staffPool.find(s => String(s.id) === String(staffId));
    if (!staff) return;

    // Chống tạo nhân viên trùng lặp trong cùng ca trực & cùng ngày
    const normStaffName = String(staff.name || '').trim().toUpperCase();
    const alreadyExists = FlyerState.assignmentsList.some(as =>
      doesAssignmentMatchDate(as, dateStr, dateKey) &&
      as.shiftId === shiftId &&
      (String(as.staffName || '').trim().toUpperCase() === normStaffName ||
       (!as.staffName && String(as.staffId) === String(staff.id)))
    );
    if (alreadyExists) return;

    const newAssignment = {
      id: 'as_' + Date.now() + '_' + addedCount + '_' + Math.random().toString(36).substr(2, 6),
      staffId: staff.id,
      staffName: staff.name,
      role: staff.role || 'NV',
      phone: staff.phone || '',
      dayIdx: computedDayIdx,
      dayName: dayObj.name,
      dayShort: dayObj.short,
      shiftId,
      shiftName: shiftInfo.name,
      shiftTime: defaultShiftTime,
      groupId: targetGroupId,
      groupName: targetGroupName,
      location: commonLocation,
      note: '500 tờ',
      dateStr,
      dateKey,
      weekKey
    };

    FlyerState.assignmentsList.push(newAssignment);
    addedCount++;
  });

  FlyerState.presetDayIdx = null;
  FlyerState.presetGroupId = null;

  // Nếu bộ lọc hiện tại đang ẩn ca hoặc vai trò vừa thêm, tự động mở bộ lọc để hiển thị nhân viên vừa thêm
  if (FlyerState.tableShiftFilter && FlyerState.tableShiftFilter !== 'all' && FlyerState.tableShiftFilter !== shiftId) {
    FlyerState.tableShiftFilter = 'all';
    const shiftFilterEl = document.getElementById('flyerTableShiftFilter');
    if (shiftFilterEl) shiftFilterEl.value = 'all';
  }
  if (FlyerState.tableRoleFilter && FlyerState.tableRoleFilter !== 'all') {
    FlyerState.tableRoleFilter = 'all';
    const roleFilterEl = document.getElementById('flyerTableRoleFilter');
    if (roleFilterEl) roleFilterEl.value = 'all';
  }
  if (FlyerState.tableSearchQuery) {
    FlyerState.tableSearchQuery = '';
    const searchInputEl = document.getElementById('flyerTableSearchInput');
    if (searchInputEl) searchInputEl.value = '';
  }

  // Tự động lưu ngay lập tức lên Firebase và LocalStorage
  saveFlyerAssignments(false);
  flushPendingFlyerSave();

  closeFlyerAssignmentModal();
  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`✅ Đã thêm thành công ${addedCount} nhân viên vào ${shiftDisplayName} ngày ${dateStr}!`, 'success');
  }
}

function deleteFlyerAssignment(assignmentId) {
  const item = FlyerState.assignmentsList.find(as => as.id === assignmentId);
  if (!item) return;

  const confirmMsg = `Bạn có chắc muốn xóa ca trực của "${item.staffName}" vào ${item.dayName} (${item.shiftName})?`;
  if (typeof confirm === 'function' && !confirm(confirmMsg)) return;

  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(as => as.id !== assignmentId);

  // Lưu cục bộ và LƯU NGAY LẬP TỨC LÊN FIREBASE
  saveFlyerAssignments(false);
  flushPendingFlyerSave();

  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`Đã xóa ca phát tờ rơi của ${item.staffName}!`, 'info');
  }
}

/**
 * Xóa toàn bộ lịch phát tờ rơi của ngày hôm đó
 * Đồng bộ ngay lập tức lên Firebase và LocalStorage
 */
function clearCurrentDayFlyerSchedule() {
  const targetMeta = getActiveFlyerTargetDateMeta();
  const dateTitle = targetMeta.norm;

  // Lấy danh sách các ca của ngày này
  const itemsInDay = FlyerState.assignmentsList.filter(as => {
    return doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey);
  });

  if (itemsInDay.length === 0) {
    if (typeof showToast === 'function') {
      showToast(`Lịch Ngày ${dateTitle} hiện tại chưa có ca nào để xóa!`, 'info');
    }
    return;
  }

  const confirmMsg = `Bạn có chắc chắn muốn XÓA TOÀN BỘ ${itemsInDay.length} ca phân lịch của NGÀY ${dateTitle}?\n\n⚠️ Lưu ý: Thao tác này sẽ đồng bộ ngay lập tức lên Firebase và xóa sạch lịch ngày ${dateTitle} (các ngày khác vẫn giữ nguyên 100%).`;
  if (typeof confirm === 'function' && !confirm(confirmMsg)) {
    return;
  }

  const prevSnapshot = JSON.parse(JSON.stringify(FlyerState.assignmentsList || []));
  recordFlyerLocalBackup(`before_clear_day_${targetMeta.dateKey}`, prevSnapshot);
  saveFlyerCloudSafetyBackup(`before_clear_day_${targetMeta.dateKey}`, prevSnapshot);

  // Giữ lại toàn bộ ca của các ngày khác
  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(as => {
    return !doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey);
  });

  // Tự động lưu ngay lập tức lên Firebase và LocalStorage
  saveFlyerAssignments(false);
  flushPendingFlyerSave();

  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`🗑 Đã xóa sạch ${itemsInDay.length} ca phân lịch của NGÀY ${dateTitle}!`, 'success');
  }
}

// ==========================================================================
// 8. BẢNG MA TRẬN & BẢNG TỔNG HỢP CÔNG
// ==========================================================================

function renderFlyerMatrixTable() {
  const tbody = document.getElementById('flyerMatrixTableBody');
  if (!tbody) return;

  const weekKey = getFlyerWeekKey();
  const weekAssignments = FlyerState.assignmentsList.filter(as => as.weekKey === weekKey || !as.weekKey);

  const now = new Date();
  const todayDayOfWeek = (now.getDay() + 6) % 7;

  let html = '';
  const shiftsToRender = FlyerState.filterShift === 'all'
    ? FLYER_SHIFTS
    : FLYER_SHIFTS.filter(s => s.id === FlyerState.filterShift);

  shiftsToRender.forEach(shift => {
    html += `<tr>`;
    html += `
      <td class="shift-header-cell">
        <div class="flyer-shift-meta">
          <span class="flyer-shift-name" style="color: ${shift.color}">
            <i class="fa-solid ${shift.icon}"></i> ${shift.name}
          </span>
          <span class="flyer-shift-time">${shift.time}</span>
        </div>
      </td>
    `;

    for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
      const isToday = (dayIdx === todayDayOfWeek);
      html += `<td class="${isToday ? 'today-cell' : ''}">`;
      html += `<div class="flyer-cell-content">`;

      const groupsToRender = FlyerState.filterGroup === 'all'
        ? FlyerState.groupList
        : FlyerState.groupList.filter(g => g.id === FlyerState.filterGroup);

      groupsToRender.forEach((group, gIdx) => {
        const slotItems = weekAssignments.filter(as =>
          as.dayIdx === dayIdx &&
          as.shiftId === shift.id &&
          (as.groupId === group.id || (gIdx === 0 && (!as.groupId || as.groupId === 'all')) || (as.location && as.location.includes(group.name)))
        );

        html += `
          <div class="flyer-group-slot">
            <div class="flyer-group-header">
              <span class="flyer-group-tag group-${(gIdx % 4) + 1}" style="color: ${group.color};">
                <i class="fa-solid fa-users-viewfinder"></i> ${group.name}
              </span>
              <button type="button" class="flyer-btn-add-mini" title="Thêm nhanh" onclick="openFlyerAssignmentModal(null, ${dayIdx}, '${shift.id}', '${group.id}')">
                <i class="fa-solid fa-plus"></i>
              </button>
            </div>
            <div class="flyer-assigned-list">
        `;

        if (slotItems.length === 0) {
          html += `<div class="flyer-empty-slot"><i class="fa-regular fa-circle-dot"></i> Trống ca</div>`;
        } else {
          slotItems.forEach(item => {
            const isPG = item.role === 'PG';
            const pillClass = isPG ? 'pill-pg' : 'pill-nv';
            const roleBadge = isPG ? '<span class="flyer-badge-pg">PG</span>' : '<span class="flyer-badge-nv">NV</span>';

            html += `
              <div class="flyer-assigned-pill ${pillClass}">
                <div class="flyer-pill-left">
                  ${roleBadge}
                  <span title="${item.staffName}">${formatFlyerStaffNameHtml(item.staffName)}</span>
                </div>
                <button type="button" class="flyer-pill-remove" title="Xóa ca này" onclick="deleteFlyerAssignment('${item.id}')">
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>
            `;
          });
        }

        html += `</div></div>`;
      });

      html += `</div></td>`;
    }

    html += `</tr>`;
  });

  tbody.innerHTML = html;
}

function renderFlyerSummaryTable() {
  const container = document.getElementById('flyerSummaryTableContainer');
  if (!container) return;

  const weekKey = getFlyerWeekKey();
  const weekAssignments = FlyerState.assignmentsList.filter(as => as.weekKey === weekKey || !as.weekKey);

  const statsMap = {};
  FlyerState.staffList.forEach(s => {
    statsMap[s.id] = {
      staff: s,
      sang: 0,
      chieu: 0,
      toi: 0,
      total: 0
    };
  });

  weekAssignments.forEach(as => {
    if (statsMap[as.staffId]) {
      if (as.shiftId === 'sang') statsMap[as.staffId].sang++;
      if (as.shiftId === 'chieu') statsMap[as.staffId].chieu++;
      if (as.shiftId === 'toi') statsMap[as.staffId].toi++;
      statsMap[as.staffId].total++;
    }
  });

  const staffArray = Object.values(statsMap);
  staffArray.sort((a, b) => b.total - a.total);

  let html = `
    <table class="flyer-summary-table">
      <thead>
        <tr>
          <th>STT</th>
          <th>Nhân Viên / PG</th>
          <th>Vai Trò</th>
          <th>Nhóm Phụ Trách</th>
          <th>🌅 Ca Sáng</th>
          <th>☀️ Ca Chiều</th>
          <th>🌙 Ca Tối</th>
          <th>⭐ Tổng Ca</th>
          <th>📦 Tờ Rơi Dự Kiến</th>
        </tr>
      </thead>
      <tbody>
  `;

  if (staffArray.length === 0) {
    html += `<tr><td colspan="9" style="text-align: center; color: #94a3b8; padding: 20px;">Chưa có dữ liệu nhân sự.</td></tr>`;
  } else {
    staffArray.forEach((item, idx) => {
      const isPG = item.staff.role === 'PG';
      const roleBadge = isPG ? `<span class="flyer-badge-pg">PG</span>` : `<span class="flyer-badge-nv">Nhân viên</span>`;
      const flyers = item.total * 500;

      html += `
        <tr>
          <td>${idx + 1}</td>
          <td><strong>${formatFlyerStaffNameHtml(item.staff.name)}</strong></td>
          <td>${roleBadge}</td>
          <td><span style="color: #0369a1; font-weight: 700;">${item.staff.group || 'Chưa gán'}</span></td>
          <td>${item.sang > 0 ? `<span style="font-weight: 700; color: #0284c7;">${item.sang}</span>` : '0'}</td>
          <td>${item.chieu > 0 ? `<span style="font-weight: 700; color: #d97706;">${item.chieu}</span>` : '0'}</td>
          <td>${item.toi > 0 ? `<span style="font-weight: 700; color: #6366f1;">${item.toi}</span>` : '0'}</td>
          <td><strong style="color: #059669; font-size: 1.05rem;">${item.total} ca</strong></td>
          <td><strong>${flyers.toLocaleString('vi-VN')} tờ</strong></td>
        </tr>
      `;
    });
  }

  html += `</tbody></table>`;
  container.innerHTML = html;
}

// ==========================================================================
// 9. CÔNG CỤ PHÂN CÔNG NHANH & TỰ ĐỘNG CHIA LỊCH
// ==========================================================================

function setupFlyerQuickAssign() {
  updateFlyerGroupDropdowns();

  const dayChips = document.querySelectorAll('.flyer-day-chip');
  dayChips.forEach(chip => {
    chip.addEventListener('click', () => {
      chip.classList.toggle('selected');
    });
  });

  const btnSelectAllDays = document.getElementById('btnFlyerSelectAllDays');
  const btnSelectWeekdays = document.getElementById('btnFlyerSelectWeekdays');
  const btnSelectWeekend = document.getElementById('btnFlyerSelectWeekend');

  if (btnSelectAllDays) {
    btnSelectAllDays.addEventListener('click', () => {
      dayChips.forEach(c => c.classList.add('selected'));
    });
  }
  if (btnSelectWeekdays) {
    btnSelectWeekdays.addEventListener('click', () => {
      dayChips.forEach((c, idx) => c.classList.toggle('selected', idx < 5));
    });
  }
  if (btnSelectWeekend) {
    btnSelectWeekend.addEventListener('click', () => {
      dayChips.forEach((c, idx) => c.classList.toggle('selected', idx >= 5));
    });
  }

  renderQuickAssignStaffCheckboxes();

  const btnApply = document.getElementById('btnApplyQuickFlyerAssign');
  if (btnApply) {
    btnApply.addEventListener('click', handleApplyQuickAssign);
  }
}

function updateFlyerGroupDropdowns() {
  const selects = [
    document.getElementById('quickAssignGroupSelect'),
    document.getElementById('staffGroupSelect')
  ];

  selects.forEach(select => {
    if (!select) return;
    select.innerHTML = FlyerState.groupList.map(g => `<option value="${g.id}">${g.name} (${g.location})</option>`).join('');
  });
}

function renderQuickAssignStaffCheckboxes() {
  const container = document.getElementById('quickAssignStaffList');
  if (!container) return;

  let html = '';
  FlyerState.staffList.forEach(staff => {
    const isPG = staff.role === 'PG';
    const roleBadge = isPG ? `<span class="flyer-badge-pg">PG</span>` : `<span class="flyer-badge-nv">NV</span>`;

    html += `
      <label class="flyer-staff-option">
        <input type="checkbox" name="quickStaff" value="${staff.id}">
        ${roleBadge}
        <span style="font-weight: 700; flex: 1;">${formatFlyerStaffNameHtml(staff.name)}</span>
        <span style="font-size: 0.74rem; color: #64748b;">${staff.group || ''}</span>
      </label>
    `;
  });

  container.innerHTML = html;
}

function handleApplyQuickAssign() {
  const groupSelect = document.getElementById('quickAssignGroupSelect');
  const shiftSelect = document.getElementById('quickAssignShiftSelect');
  const groupId = groupSelect ? groupSelect.value : 'g1';
  const shiftVal = shiftSelect ? shiftSelect.value : 'all';

  const groupInfo = FlyerState.groupList.find(g => g.id === groupId) || { name: 'Nhóm 1', location: 'Tuyến Chợ' };

  const selectedDays = [];
  document.querySelectorAll('.flyer-day-chip.selected').forEach(c => {
    selectedDays.push(parseInt(c.dataset.day, 10));
  });

  if (selectedDays.length === 0) {
    if (typeof showToast === 'function') showToast('Vui lòng chọn ít nhất 1 ngày!', 'warning');
    return;
  }

  const selectedStaffIds = [];
  document.querySelectorAll('input[name="quickStaff"]:checked').forEach(cb => {
    selectedStaffIds.push(cb.value);
  });

  if (selectedStaffIds.length === 0) {
    if (typeof showToast === 'function') showToast('Vui lòng chọn ít nhất 1 nhân viên / PG!', 'warning');
    return;
  }

  const targetShifts = shiftVal === 'all'
    ? FLYER_SHIFTS
    : FLYER_SHIFTS.filter(s => s.id === shiftVal);

  const weekKey = getFlyerWeekKey();
  const dateStr = (FlyerState.tableDateTitle || '22/10').trim();
  const dateKey = FlyerState.currentDateKey || generateDateKeyFromStr(dateStr);
  let addedCount = 0;

  selectedDays.forEach(dayIdx => {
    const dayInfo = FLYER_DAYS[dayIdx];
    targetShifts.forEach(shift => {
      selectedStaffIds.forEach(staffId => {
        const staff = FlyerState.staffList.find(s => s.id === staffId);
        if (!staff) return;

        // Tránh trùng ca cùng người cùng buổi cùng ngày
        const exists = FlyerState.assignmentsList.some(as =>
          as.weekKey === weekKey && as.dayIdx === dayIdx && as.shiftId === shift.id && as.staffId === staff.id
        );

        if (!exists) {
          FlyerState.assignmentsList.push({
            id: 'as_' + Date.now() + '_' + addedCount + '_' + Math.random().toString(36).substr(2, 4),
            staffId: staff.id,
            staffName: staff.name,
            role: staff.role,
            phone: staff.phone || '',
            dayIdx,
            dayName: dayInfo.name,
            dayShort: dayInfo.short,
            shiftId: shift.id,
            shiftName: shift.name,
            shiftTime: shift.time,
            groupId: groupInfo.id,
            groupName: groupInfo.name,
            location: `${groupInfo.name} - ${groupInfo.location}`,
            note: '500 tờ',
            dateStr,
            dateKey,
            weekKey
          });
          addedCount++;
        }
      });
    });
  });

  saveFlyerAssignments(false);
  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`✅ Đã phân công ${addedCount} ca phát tờ rơi & lưu tức thì Firebase!`, 'success');
  }
}

function openFlyerAutoScheduleModal() {
  const modal = document.getElementById('modalFlyerAutoSchedule');
  if (modal) modal.classList.remove('hidden');

  const btnConfirm = document.getElementById('btnConfirmAutoFlyerSchedule');
  const btnClose = document.getElementById('btnCloseAutoFlyerSchedule');

  if (btnClose) {
    btnClose.onclick = () => modal.classList.add('hidden');
  }

  if (btnConfirm) {
    btnConfirm.onclick = () => {
      runAutoBalanceFlyerSchedule();
      modal.classList.add('hidden');
    };
  }
}

function runAutoBalanceFlyerSchedule() {
  const peoplePerShiftSelect = document.getElementById('autoFlyerPeoplePerShift');
  const targetGroupSelect = document.getElementById('autoFlyerTargetGroup');
  const targetShiftSelect = document.getElementById('autoFlyerTargetShift');

  const countPerSlot = peoplePerShiftSelect ? parseInt(peoplePerShiftSelect.value, 10) : 2;
  const targetGroup = targetGroupSelect ? targetGroupSelect.value : 'all';
  const targetShift = targetShiftSelect ? targetShiftSelect.value : 'all';

  const pool = [...FlyerState.staffList];
  if (pool.length === 0) {
    if (typeof showToast === 'function') showToast('Chưa có nhân viên / PG nào để chia lịch!', 'warning');
    return;
  }

  const shiftsToSchedule = targetShift === 'all'
    ? FLYER_SHIFTS
    : FLYER_SHIFTS.filter(s => s.id === targetShift);

  const groupsToSchedule = targetGroup === 'all'
    ? FlyerState.groupList
    : FlyerState.groupList.filter(g => g.id === targetGroup);

  const weekKey = getFlyerWeekKey();
  const dateStr = (FlyerState.tableDateTitle || '22/10').trim();
  const dateKey = FlyerState.currentDateKey || generateDateKeyFromStr(dateStr);

  // Xóa các ca cũ của tuần này nếu chia lại (KHÔNG xóa các ca không có weekKey hoặc thuộc tuần/tháng khác)
  const prevSnapshot = JSON.parse(JSON.stringify(FlyerState.assignmentsList || []));
  recordFlyerLocalBackup(`before_auto_balance_${weekKey}`, prevSnapshot);
  saveFlyerCloudSafetyBackup(`before_auto_balance_${weekKey}`, prevSnapshot);
  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(as => as.weekKey !== weekKey);

  let staffCursor = 0;
  let totalAssigned = 0;

  for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
    const dayInfo = FLYER_DAYS[dayIdx];
    shiftsToSchedule.forEach(shift => {
      groupsToSchedule.forEach(group => {
        for (let i = 0; i < countPerSlot; i++) {
          const staff = pool[staffCursor % pool.length];
          staffCursor++;

          FlyerState.assignmentsList.push({
            id: 'as_' + Date.now() + '_' + totalAssigned + '_' + Math.random().toString(36).substr(2, 4),
            staffId: staff.id,
            staffName: staff.name,
            role: staff.role,
            phone: staff.phone || '',
            dayIdx,
            dayName: dayInfo.name,
            dayShort: dayInfo.short,
            shiftId: shift.id,
            shiftName: shift.name,
            shiftTime: shift.time,
            groupId: group.id,
            groupName: group.name,
            location: `${group.name} - ${group.location}`,
            note: '500 tờ',
            dateStr: dayIdx === 0 ? dateStr : `${dayInfo.short}`,
            dateKey,
            weekKey
          });
          totalAssigned++;
        }
      });
    });
  }

  saveFlyerAssignments(false);
  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast(`⚡ Đã chia đều ${totalAssigned} ca & lưu tức thì lên Firebase!`, 'success');
  }
}

function confirmClearFlyerWeek() {
  const weekKey = getFlyerWeekKey();
  if (typeof confirm === 'function' && !confirm(`Bạn có chắc muốn xóa toàn bộ lịch tờ rơi của "${FlyerState.currentMonth} - ${FlyerState.currentWeek}"?`)) {
    return;
  }

  const prevSnapshot = JSON.parse(JSON.stringify(FlyerState.assignmentsList || []));
  recordFlyerLocalBackup(`before_clear_week_${weekKey}`, prevSnapshot);
  saveFlyerCloudSafetyBackup(`before_clear_week_${weekKey}`, prevSnapshot);

  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(as => as.weekKey !== weekKey);
  FlyerState.scheduleData[weekKey] = {};

  saveFlyerAssignments(true);
  saveFlyerSchedule(false);

  renderFlyerStats();
  renderFlyerTable();
  renderFlyerCalendar();

  if (typeof showToast === 'function') {
    showToast('Đã xóa toàn bộ lịch tuần và cập nhật Firebase.', 'info');
  }
}

// ==========================================================================
// 10. QUẢN LÝ NHÂN VIÊN & PG (THÊM / XOÁ / SỬA)
// ==========================================================================

function setupFlyerStaffModal() {
  const modal = document.getElementById('modalFlyerStaffManager');
  const btnClose = document.getElementById('btnCloseFlyerStaffModal');
  const btnSaveStaff = document.getElementById('btnSaveFlyerStaff');
  const btnSyncFromMain = document.getElementById('btnSyncStaffFromMain');
  const searchInput = document.getElementById('flyerStaffSearch');
  const filterRole = document.getElementById('flyerStaffRoleFilter');

  if (btnClose) btnClose.addEventListener('click', closeFlyerStaffModal);
  if (btnSaveStaff) btnSaveStaff.addEventListener('click', handleSaveStaffForm);
  if (btnSyncFromMain) btnSyncFromMain.addEventListener('click', handleSyncStaffFromMain);
  if (searchInput) searchInput.addEventListener('input', renderFlyerStaffTableModal);
  if (filterRole) filterRole.addEventListener('change', renderFlyerStaffTableModal);
}

function openFlyerStaffModal() {
  const modal = document.getElementById('modalFlyerStaffManager');
  if (!modal) return;
  resetStaffForm();
  renderFlyerStaffTableModal();
  modal.classList.remove('hidden');
}

function closeFlyerStaffModal() {
  const modal = document.getElementById('modalFlyerStaffManager');
  if (modal) modal.classList.add('hidden');
  resetStaffForm();
  renderQuickAssignStaffCheckboxes();
  renderFlyerStats();
  renderFlyerTable();
}

function resetStaffForm() {
  FlyerState.editingStaffId = null;
  const nameInput = document.getElementById('staffNameInput');
  const roleSelect = document.getElementById('staffRoleSelect');
  const groupSelect = document.getElementById('staffGroupSelect');
  const phoneInput = document.getElementById('staffPhoneInput');
  const noteInput = document.getElementById('staffNoteInput');
  const formTitle = document.getElementById('flyerStaffFormTitle');
  const btnSave = document.getElementById('btnSaveFlyerStaff');

  if (nameInput) nameInput.value = '';
  if (roleSelect) roleSelect.value = 'NV';
  if (groupSelect) groupSelect.value = 'g1';
  if (phoneInput) phoneInput.value = '';
  if (noteInput) noteInput.value = '';
  if (formTitle) formTitle.textContent = '➕ Thêm Nhân Viên / PG Mới:';
  if (btnSave) btnSave.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Nhân Sự';
}

function renderFlyerStaffTableModal() {
  const tbody = document.getElementById('flyerStaffTableBody');
  if (!tbody) return;

  const searchInput = document.getElementById('flyerStaffSearch');
  const filterRole = document.getElementById('flyerStaffRoleFilter');
  const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
  const roleVal = filterRole ? filterRole.value : 'all';

  let list = FlyerState.staffList.filter(s => {
    const matchQuery = !query || s.name.toLowerCase().includes(query) || (s.phone && s.phone.includes(query));
    const matchRole = (roleVal === 'all') || (s.role === roleVal);
    return matchQuery && matchRole;
  });

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: #94a3b8; padding: 20px;">Không tìm thấy nhân viên / PG nào phù hợp.</td></tr>`;
    return;
  }

  let html = '';
  list.forEach((staff, idx) => {
    const isPG = staff.role === 'PG';
    const avatarClass = isPG ? 'avatar-pg' : 'avatar-nv';
    const roleBadge = isPG
      ? `<span class="flyer-badge-pg"><i class="fa-solid fa-sparkles"></i> PG</span>`
      : `<span class="flyer-badge-nv"><i class="fa-solid fa-user-tie"></i> Nhân viên</span>`;
    const initial = staff.name.charAt(0).toUpperCase();

    html += `
      <tr>
        <td style="font-weight: 700; color: #64748b;">${idx + 1}</td>
        <td>
          <div style="display: flex; align-items: center;">
            <div class="flyer-staff-avatar ${avatarClass}">${initial}</div>
            <div>
              <strong style="color: #0f172a; font-size: 0.95rem;">${formatFlyerStaffNameHtml(staff.name)}</strong>
              ${staff.note ? `<div style="font-size: 0.75rem; color: #64748b;">${staff.note}</div>` : ''}
            </div>
          </div>
        </td>
        <td>${roleBadge}</td>
        <td><span style="font-weight: 700; color: #0369a1;">${staff.group || 'Chưa gán'}</span></td>
        <td>${staff.phone ? `<span style="font-family: monospace; font-size: 0.85rem;">${staff.phone}</span>` : '<span style="color: #cbd5e1;">-</span>'}</td>
        <td>
          <div style="display: flex; gap: 6px;">
            <button type="button" class="btn btn-secondary btn-sm" title="Sửa thông tin" onclick="editFlyerStaff('${staff.id}')">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" style="color: #e11d48;" title="Xóa nhân sự" onclick="deleteFlyerStaff('${staff.id}')">
              <i class="fa-solid fa-trash-can"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  });

  tbody.innerHTML = html;
}

function handleSaveStaffForm() {
  const nameInput = document.getElementById('staffNameInput');
  const roleSelect = document.getElementById('staffRoleSelect');
  const groupSelect = document.getElementById('staffGroupSelect');
  const phoneInput = document.getElementById('staffPhoneInput');
  const noteInput = document.getElementById('staffNoteInput');

  const name = nameInput ? nameInput.value.trim().toUpperCase() : '';
  const role = roleSelect ? roleSelect.value : 'NV';
  const selectedOpt = (groupSelect && groupSelect.selectedIndex >= 0)
    ? groupSelect.options[groupSelect.selectedIndex]
    : null;
  const groupVal = selectedOpt ? selectedOpt.text.split(' (')[0] : 'Nhóm 1';
  const phone = phoneInput ? phoneInput.value.trim() : '';
  const note = noteInput ? noteInput.value.trim() : '';

  if (!name) {
    if (typeof showToast === 'function') showToast('Vui lòng nhập họ tên nhân viên / PG!', 'warning');
    return;
  }

  const existing = FlyerState.staffList.find(s => s.name === name && s.id !== FlyerState.editingStaffId);
  if (existing) {
    if (typeof showToast === 'function') showToast(`Tên "${name}" đã tồn tại trong danh sách!`, 'warning');
    return;
  }

  if (FlyerState.editingStaffId) {
    const staff = FlyerState.staffList.find(s => s.id === FlyerState.editingStaffId);
    if (staff) {
      staff.name = name;
      staff.role = role;
      staff.group = groupVal;
      staff.phone = phone;
      staff.note = note;

      // Cập nhật tên trong các ca trực
      FlyerState.assignmentsList.forEach(as => {
        if (as.staffId === staff.id) {
          as.staffName = name;
          as.role = role;
          as.phone = phone;
        }
      });
    }
    if (typeof showToast === 'function') showToast(`Đã cập nhật thông tin "${name}" & lưu Firebase!`, 'success');
  } else {
    const newStaff = {
      id: (role === 'PG' ? 'pg_' : 'nv_') + Date.now(),
      name,
      role,
      group: groupVal,
      phone,
      note
    };
    FlyerState.staffList.push(newStaff);
    if (typeof showToast === 'function') showToast(`Đã thêm thành công "${name}" & lưu Firebase!`, 'success');
  }

  saveFlyerStaff(true);
  saveFlyerAssignments(false);
  resetStaffForm();
  renderFlyerStaffTableModal();
}

function editFlyerStaff(staffId) {
  const staff = FlyerState.staffList.find(s => s.id === staffId);
  if (!staff) return;

  FlyerState.editingStaffId = staffId;
  const nameInput = document.getElementById('staffNameInput');
  const roleSelect = document.getElementById('staffRoleSelect');
  const groupSelect = document.getElementById('staffGroupSelect');
  const phoneInput = document.getElementById('staffPhoneInput');
  const noteInput = document.getElementById('staffNoteInput');
  const formTitle = document.getElementById('flyerStaffFormTitle');
  const btnSave = document.getElementById('btnSaveFlyerStaff');

  if (nameInput) nameInput.value = staff.name;
  if (roleSelect) roleSelect.value = staff.role;
  if (phoneInput) phoneInput.value = staff.phone || '';
  if (noteInput) noteInput.value = staff.note || '';

  if (groupSelect) {
    for (let i = 0; i < groupSelect.options.length; i++) {
      if (groupSelect.options[i].text.includes(staff.group)) {
        groupSelect.selectedIndex = i;
        break;
      }
    }
  }

  if (formTitle) formTitle.textContent = `✏️ Chỉnh Sửa Nhân Sự: ${staff.name}`;
  if (btnSave) btnSave.innerHTML = '<i class="fa-solid fa-check"></i> Lưu Thay Đổi';
  if (nameInput) nameInput.focus();
}

function deleteFlyerStaff(staffId) {
  const staff = FlyerState.staffList.find(s => s.id === staffId);
  if (!staff) return;

  const confirmMsg = `Bạn có chắc muốn xóa "${staff.name}" (${staff.role}) khỏi hệ thống tờ rơi?\nThao tác này cũng sẽ xóa người này khỏi các ca trực đã gán.`;
  if (typeof confirm === 'function' && !confirm(confirmMsg)) return;

  FlyerState.staffList = FlyerState.staffList.filter(s => s.id !== staffId);
  FlyerState.assignmentsList = FlyerState.assignmentsList.filter(as => as.staffId !== staffId);

  saveFlyerStaff(true);
  saveFlyerAssignments(false);
  renderFlyerStaffTableModal();

  if (typeof showToast === 'function') showToast(`Đã xóa "${staff.name}" & cập nhật Firebase!`, 'info');
}

function handleSyncStaffFromMain() {
  if (typeof ALL_STAFF === 'undefined' || !Array.isArray(ALL_STAFF) || ALL_STAFF.length === 0) {
    if (typeof showToast === 'function') showToast('Không tìm thấy danh sách nhân viên từ phân ca hành chính!', 'warning');
    return;
  }

  let addedCount = 0;
  ALL_STAFF.forEach(name => {
    const exists = FlyerState.staffList.some(s => s.name.toUpperCase() === name.toUpperCase());
    if (!exists) {
      const isGroup2 = (typeof STAFF_GROUP_2 !== 'undefined' && STAFF_GROUP_2.includes(name));
      FlyerState.staffList.push({
        id: 'nv_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        name: name,
        role: 'NV',
        group: isGroup2 ? 'Nhóm 2' : 'Nhóm 1',
        phone: '',
        note: 'Đồng bộ từ Phân ca hành chính'
      });
      addedCount++;
    }
  });

  saveFlyerStaff(false);
  renderFlyerStaffTableModal();

  if (typeof showToast === 'function') {
    showToast(`Đã đồng bộ thêm ${addedCount} nhân viên & lưu Firebase!`, 'success');
  }
}

// ==========================================================================
// 11. XUẤT ẢNH PNG & SAO CHÉP ZALO
// ==========================================================================

let lastFlyerCanvas = null;
let lastFlyerBlob = null;
let lastFlyerDataUrl = '';

function closeFlyerImagePreviewModal() {
  const modal = document.getElementById('modalFlyerImagePreview');
  if (modal) modal.classList.add('hidden');
}

function updateFlyerCopyStatus(isSuccess) {
  const banner = document.getElementById('flyerCopyStatusBanner');
  const icon = document.getElementById('flyerCopyStatusIcon');
  const text = document.getElementById('flyerCopyStatusText');
  if (!banner || !icon || !text) return;

  if (isSuccess) {
    banner.style.background = '#ecfdf5';
    banner.style.borderColor = '#10b981';
    banner.style.color = '#065f46';
    icon.className = 'fa-solid fa-circle-check';
    icon.style.color = '#10b981';
    text.innerHTML = 'ĐÃ TỰ ĐỘNG SAO CHÉP ẢNH VÀO CLIPBOARD! Mở Zalo và nhấn <strong>Ctrl + V</strong> (hoặc Cmd + V) để gửi ngay.';
  } else {
    banner.style.background = '#fffbeb';
    banner.style.borderColor = '#f59e0b';
    banner.style.color = '#92400e';
    icon.className = 'fa-solid fa-triangle-exclamation';
    icon.style.color = '#f59e0b';
    text.innerHTML = 'Trình duyệt chưa cấp quyền tự copy. Bạn hãy <strong>nhấp chuột phải vào ảnh chọn "Sao chép hình ảnh"</strong> hoặc bấm "Sao chép lại".';
  }
}

async function copyFlyerImageToClipboard() {
  if (!lastFlyerBlob && lastFlyerCanvas) {
    await new Promise((resolve) => {
      lastFlyerCanvas.toBlob(blob => {
        lastFlyerBlob = blob;
        resolve();
      }, 'image/png');
    });
  }

  if (lastFlyerBlob && navigator.clipboard && navigator.clipboard.write) {
    try {
      const item = new ClipboardItem({ 'image/png': lastFlyerBlob });
      await navigator.clipboard.write([item]);
      updateFlyerCopyStatus(true);
      if (typeof showToast === 'function') {
        showToast('📋 Đã sao chép ảnh vào bộ nhớ tạm! Nhấn Ctrl+V để dán.', 'success');
      }
      return true;
    } catch (err) {
      console.warn('Clipboard write error:', err);
    }
  }

  updateFlyerCopyStatus(false);
  if (typeof showToast === 'function') {
    showToast('⚠️ Không thể tự động sao chép. Vui lòng nhấp chuột phải vào ảnh chọn "Sao chép hình ảnh"!', 'warning');
  }
  return false;
}

function downloadFlyerImageManual() {
  if (!lastFlyerDataUrl) return;
  const link = document.createElement('a');
  const safeDate = (FlyerState.tableDateTitle || '22-10').replace(/[\/\\]/g, '-');
  link.download = `Bang_Phan_Lich_To_Roi_Ngay_${safeDate}.png`;
  link.href = lastFlyerDataUrl;
  link.click();
  if (typeof showToast === 'function') {
    showToast('💾 Đã tải file ảnh về máy!', 'success');
  }
}

const FLYER_EXPORT_INLINE_CSS = `
  .flyer-export-stage {
    font-family: 'Plus Jakarta Sans', 'UTM Avo', 'Be Vietnam Pro', Arial, Helvetica, sans-serif !important;
    background: #ffffff !important;
    color: #000000 !important;
    box-sizing: border-box !important;
  }
  .flyer-export-stage * {
    box-sizing: border-box !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting {
    width: 100% !important;
    min-width: 1000px !important;
    max-width: 100% !important;
    border-collapse: collapse !important;
    border: 1.5px solid #334155 !important;
    background-color: #ffffff !important;
    margin: 0 auto !important;
    font-family: 'Plus Jakarta Sans', 'UTM Avo', 'Be Vietnam Pro', Arial, Helvetica, sans-serif !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting .no-export {
    display: none !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting th {
    background-color: #fde047 !important;
    color: #b91c1c !important;
    font-weight: 900 !important;
    font-size: 15.5px !important;
    letter-spacing: 0.4px !important;
    text-transform: uppercase !important;
    padding: 11px 14px !important;
    border: 1px solid #334155 !important;
    vertical-align: middle !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting th.th-group-main-title {
    background-color: #0f172a !important;
    background-image: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%) !important;
    color: #ffffff !important;
    padding: 13px 18px !important;
    border: 1px solid #0f172a !important;
    text-align: left !important;
  }
  .flyer-export-stage .flyer-table-title-container {
    display: flex !important;
    justify-content: space-between !important;
    align-items: center !important;
    gap: 12px !important;
    flex-wrap: wrap !important;
  }
  .flyer-export-stage .flyer-table-title-left {
    display: flex !important;
    flex-direction: row !important;
    align-items: center !important;
    gap: 12px !important;
    flex-wrap: wrap !important;
  }
  .flyer-export-stage .flyer-table-group-pill {
    background: #fde047 !important;
    color: #b91c1c !important;
    font-size: 13px !important;
    font-weight: 900 !important;
    padding: 4px 10px !important;
    border-radius: 6px !important;
    letter-spacing: 0.5px !important;
    text-transform: uppercase !important;
  }
  .flyer-export-stage .flyer-table-group-heading {
    color: #ffffff !important;
    font-size: 19px !important;
    font-weight: 900 !important;
    letter-spacing: 0.5px !important;
    text-transform: uppercase !important;
  }
  .flyer-export-stage .flyer-table-group-sub {
    color: #93c5fd !important;
    font-size: 13.5px !important;
    font-weight: 700 !important;
    letter-spacing: 0.3px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting th.th-stt {
    text-align: center !important;
    width: 62px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting th.th-staff {
    text-align: left !important;
    padding-left: 18px !important;
    width: 290px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting th.th-datetime {
    text-align: center !important;
    width: 205px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting th.th-location {
    text-align: left !important;
    padding-left: 18px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting td {
    border: 1px solid #334155 !important;
    padding: 9px 14px !important;
    font-size: 15.5px !important;
    color: #000000 !important;
    font-weight: 800 !important;
    vertical-align: middle !important;
    background-color: #ffffff !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting td.td-stt {
    text-align: center !important;
    font-weight: 900 !important;
    font-size: 16.5px !important;
    width: 62px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting td.td-staff {
    text-align: left !important;
    padding-left: 18px !important;
    font-weight: 900 !important;
    font-size: 15.5px !important;
    text-transform: uppercase !important;
    letter-spacing: 0.25px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting .flyer-pg-highlight {
    color: #dc2626 !important;
    font-weight: 900 !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting td.td-datetime {
    text-align: center !important;
    font-weight: 900 !important;
    font-size: 15.5px !important;
    text-transform: uppercase !important;
    white-space: nowrap !important;
    letter-spacing: 0.25px !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting td.td-location {
    text-align: left !important;
    padding: 12px 18px !important;
    font-weight: 800 !important;
    font-size: 15.5px !important;
    line-height: 1.65 !important;
    vertical-align: middle !important;
    white-space: pre-line !important;
    word-break: break-word !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting td.td-location strong {
    white-space: pre-line !important;
    display: block !important;
    line-height: 1.65 !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting tr.flyer-shift-divider td {
    background-color: #86efac !important;
    height: 20px !important;
    min-height: 20px !important;
    padding: 0 !important;
    border: 1px solid #334155 !important;
  }
  .flyer-export-stage .flyer-sample-table.is-exporting tr.flyer-group-divider-row td {
    background-color: #f1f5f9 !important;
    padding: 10px 16px !important;
    border: 1px solid #334155 !important;
    color: #0f172a !important;
    font-weight: 900 !important;
  }
`;

function applyInlineStylesToFlyerExportClone(cloneTable) {
  const FONT = "'Plus Jakarta Sans', 'UTM Avo', 'Be Vietnam Pro', Arial, Helvetica, sans-serif";
  cloneTable.style.cssText = `width:100%;min-width:1000px;max-width:100%;border-collapse:collapse;border:1.5px solid #334155;margin:0 auto;background-color:#ffffff;font-family:${FONT};box-sizing:border-box;`;

  // Cập nhật colspan 5 -> 4 sau khi đã xóa cột Thao tác (.no-export)
  cloneTable.querySelectorAll('[colspan="5"]').forEach(el => {
    el.setAttribute('colspan', '4');
  });

  // Tiêu đề chính xanh đậm chữ trắng
  cloneTable.querySelectorAll('th.th-group-main-title').forEach(th => {
    th.style.cssText = 'background-color:#0f172a;background-image:linear-gradient(135deg,#0f172a 0%,#1e3a8a 100%);color:#ffffff;padding:13px 18px;border:1px solid #0f172a;text-align:left;vertical-align:middle;';
  });
  cloneTable.querySelectorAll('.flyer-table-title-container').forEach(el => {
    el.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;';
  });
  cloneTable.querySelectorAll('.flyer-table-title-left').forEach(el => {
    el.style.cssText = 'display:flex;flex-direction:row;align-items:center;gap:12px;flex-wrap:wrap;';
  });
  cloneTable.querySelectorAll('.flyer-table-group-heading').forEach(el => {
    el.style.cssText = 'color:#ffffff;font-size:19px;font-weight:900;letter-spacing:0.5px;text-transform:uppercase;line-height:1.25;';
  });
  cloneTable.querySelectorAll('.flyer-table-group-sub').forEach(el => {
    el.style.cssText = 'color:#93c5fd;font-size:13.5px;font-weight:700;letter-spacing:0.3px;line-height:1.3;';
  });
  cloneTable.querySelectorAll('.flyer-table-group-pill').forEach(el => {
    if (el.style.display !== 'none') {
      el.style.cssText = 'background:#fde047;color:#b91c1c;font-size:13px;font-weight:900;padding:4px 10px;border-radius:6px;letter-spacing:0.5px;text-transform:uppercase;';
    }
  });

  // Tiêu đề cột vàng chữ đỏ đậm
  cloneTable.querySelectorAll('thead th:not(.th-group-main-title)').forEach(th => {
    let extra = '';
    if (th.classList.contains('th-stt')) extra = 'text-align:center;width:62px;';
    else if (th.classList.contains('th-staff')) extra = 'text-align:left;padding-left:18px;width:290px;';
    else if (th.classList.contains('th-datetime')) extra = 'text-align:center;width:205px;';
    else if (th.classList.contains('th-location')) extra = 'text-align:left;padding-left:18px;';
    th.style.cssText = `background-color:#fde047;color:#b91c1c;font-weight:900;font-size:15.5px;letter-spacing:0.4px;text-transform:uppercase;padding:11px 14px;border:1px solid #334155;vertical-align:middle;${extra}`;
  });

  // Các ô dữ liệu viền sắc nét
  cloneTable.querySelectorAll('tbody tr:not(.flyer-shift-divider):not(.flyer-group-divider-row) td').forEach(td => {
    let extra = '';
    if (td.classList.contains('td-stt')) {
      extra = 'text-align:center;font-weight:900;font-size:16.5px;width:62px;';
    } else if (td.classList.contains('td-staff')) {
      extra = 'text-align:left;padding-left:18px;font-weight:900;font-size:15.5px;text-transform:uppercase;letter-spacing:0.25px;';
    } else if (td.classList.contains('td-datetime')) {
      extra = 'text-align:center;font-weight:900;font-size:15.5px;text-transform:uppercase;white-space:nowrap;letter-spacing:0.25px;';
    } else if (td.classList.contains('td-location')) {
      extra = 'text-align:left;padding:12px 18px;font-weight:800;font-size:15.5px;line-height:1.65;white-space:pre-line;word-break:break-word;';
    }
    td.style.cssText = `border:1px solid #334155;padding:9px 14px;font-size:15.5px;color:#000000;font-weight:800;vertical-align:middle;background-color:#ffffff;${extra}`;
  });

  // Dòng phân cách giữa các ca màu xanh lá mint (chống sụp chiều cao 0px trong html2canvas)
  cloneTable.querySelectorAll('tr.flyer-shift-divider td').forEach(td => {
    td.style.cssText = 'background-color:#86efac;height:20px;min-height:20px;padding:0;border:1px solid #334155;';
    if (!td.innerHTML.trim()) {
      td.innerHTML = '<div style="height:20px;line-height:20px;background-color:#86efac;">&nbsp;</div>';
    }
  });

  // Dòng phân nhóm (nếu có)
  cloneTable.querySelectorAll('tr.flyer-group-divider-row td').forEach(td => {
    td.style.cssText = 'background-color:#f1f5f9;padding:10px 16px;border:1px solid #334155;font-size:15px;font-weight:900;color:#0f172a;text-transform:uppercase;';
  });
}

async function exportFlyerScheduleImage() {
  if (typeof html2canvas === 'undefined') {
    if (typeof showToast === 'function') showToast('Không tìm thấy thư viện html2canvas!', 'error');
    return;
  }

  const sourceElement = document.getElementById('flyerScheduleListTable');
  if (!sourceElement) return;

  if (typeof showToast === 'function') {
    showToast('📸 Đang tạo ảnh chuẩn Desktop & tự động sao chép...', 'info');
  }

  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (e) { }
  }

  // 1. Tạo container ẩn giả lập màn hình Desktop chuẩn (rộng 1050px)
  // Dù người dùng đang mở trên điện thoại hay máy tính, ảnh xuất ra luôn ở chế độ Desktop
  const desktopWrapper = document.createElement('div');
  desktopWrapper.className = 'flyer-export-stage';
  desktopWrapper.style.position = 'fixed';
  desktopWrapper.style.left = '-9999px';
  desktopWrapper.style.top = '0';
  desktopWrapper.style.width = '1050px';
  desktopWrapper.style.minWidth = '1050px';
  desktopWrapper.style.maxWidth = '1050px';
  desktopWrapper.style.background = '#ffffff';
  desktopWrapper.style.padding = '24px 20px';
  desktopWrapper.style.boxSizing = 'border-box';
  desktopWrapper.style.zIndex = '-9999';
  desktopWrapper.style.fontFamily = "'Plus Jakarta Sans', 'UTM Avo', 'Be Vietnam Pro', Arial, Helvetica, sans-serif";

  // Nhúng CSS trực tiếp vào wrapper để miễn nhiễm 100% lỗi 404 stylesheet khi URL ở subpath (/phanca/toroi/)
  const inlineStyleEl = document.createElement('style');
  inlineStyleEl.textContent = FLYER_EXPORT_INLINE_CSS;
  desktopWrapper.appendChild(inlineStyleEl);

  // 2. Clone bảng sang desktopWrapper & khóa định dạng inline chuẩn Desktop
  const cloneTable = sourceElement.cloneNode(true);
  cloneTable.removeAttribute('id');
  cloneTable.classList.add('is-exporting');

  // Loại bỏ tất cả nút sửa / xóa trong cột thao tác của clone
  cloneTable.querySelectorAll('.no-export').forEach(el => el.remove());

  applyInlineStylesToFlyerExportClone(cloneTable);

  desktopWrapper.appendChild(cloneTable);
  document.body.appendChild(desktopWrapper);

  try {
    // 3. Render canvas bằng html2canvas với chuẩn kích thước Desktop (windowWidth: 1200)
    const appRootHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : '';
    const canvas = await html2canvas(desktopWrapper, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: 1200,
      width: 1050,
      onclone: (clonedDoc) => {
        try {
          if (appRootHref && clonedDoc && clonedDoc.head) {
            let baseTag = clonedDoc.head.querySelector('base');
            if (!baseTag) {
              baseTag = clonedDoc.createElement('base');
              clonedDoc.head.insertBefore(baseTag, clonedDoc.head.firstChild);
            } else if (clonedDoc.head.firstChild !== baseTag) {
              clonedDoc.head.insertBefore(baseTag, clonedDoc.head.firstChild);
            }
            baseTag.href = appRootHref;

            clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach((lnk) => {
              const rawHref = lnk.getAttribute('href') || '';
              if (rawHref && !/^(?:https?:|data:|\/\/)/i.test(rawHref)) {
                try {
                  lnk.setAttribute('href', new URL(rawHref, appRootHref).href);
                } catch (urlErr) { }
              }
            });
          }
          if (clonedDoc && clonedDoc.head) {
            const st = clonedDoc.createElement('style');
            st.textContent = FLYER_EXPORT_INLINE_CSS;
            clonedDoc.head.appendChild(st);
          }
        } catch (cloneErr) { }
      }
    });

    // Xóa ngay desktopWrapper khỏi DOM sau khi chụp
    if (document.body.contains(desktopWrapper)) {
      document.body.removeChild(desktopWrapper);
    }

    lastFlyerCanvas = canvas;
    lastFlyerDataUrl = canvas.toDataURL('image/png');

    // Hiển thị ảnh vào modal preview
    const previewImg = document.getElementById('flyerPreviewImg');
    if (previewImg) {
      previewImg.src = lastFlyerDataUrl;
    }

    const modal = document.getElementById('modalFlyerImagePreview');
    if (modal) {
      modal.classList.remove('hidden');
    }

    // Tự động sao chép ảnh vào clipboard (KHÔNG tự lưu tải về máy)
    canvas.toBlob(async (blob) => {
      lastFlyerBlob = blob;
      if (blob && navigator.clipboard && navigator.clipboard.write) {
        try {
          const item = new ClipboardItem({ 'image/png': blob });
          await navigator.clipboard.write([item]);
          updateFlyerCopyStatus(true);
          if (typeof showToast === 'function') {
            showToast('📋 Đã tự động sao chép ảnh chuẩn Desktop! Bạn có thể dán (Ctrl+V) vào Zalo ngay.', 'success');
          }
        } catch (clipErr) {
          console.warn('Auto clipboard write prevented:', clipErr);
          updateFlyerCopyStatus(false);
        }
      } else {
        updateFlyerCopyStatus(false);
      }
    }, 'image/png');

  } catch (err) {
    if (document.body.contains(desktopWrapper)) {
      document.body.removeChild(desktopWrapper);
    }
    console.error('Lỗi xuất ảnh:', err);
    if (typeof showToast === 'function') {
      showToast('Lỗi khi tạo ảnh: ' + err.message, 'error');
    }
  }
}

function openFlyerZaloModal() {
  const modal = document.getElementById('modalFlyerZalo');
  const textarea = document.getElementById('flyerZaloContent');
  const btnCopy = document.getElementById('btnCopyZaloText');
  const btnClose = document.getElementById('btnCloseFlyerZalo');

  if (!modal || !textarea) return;

  const text = generateZaloFlyerScheduleText();
  textarea.value = text;
  modal.classList.remove('hidden');

  if (btnClose) btnClose.onclick = () => modal.classList.add('hidden');

  if (btnCopy) {
    btnCopy.onclick = () => {
      navigator.clipboard.writeText(text).then(() => {
        if (typeof showToast === 'function') {
          showToast('📋 Đã sao chép lịch! Bạn có thể dán ngay vào nhóm Zalo.', 'success');
        }
      }).catch(() => {
        textarea.select();
        document.execCommand('copy');
        if (typeof showToast === 'function') {
          showToast('📋 Đã sao chép lịch vào bộ nhớ tạm!', 'success');
        }
      });
    };
  }
}

function generateZaloFlyerScheduleText() {
  const targetMeta = getActiveFlyerTargetDateMeta();
  const dateTitle = targetMeta.norm;
  const dayAssignments = (FlyerState.assignmentsList || []).filter(as =>
    doesAssignmentMatchDate(as, targetMeta.norm, targetMeta.dateKey)
  );
  const weekKey = getFlyerWeekKey();
  const weekAssignments = dayAssignments.length > 0
    ? dayAssignments
    : FlyerState.assignmentsList.filter(as => as.weekKey === weekKey || !as.weekKey);

  let text = `📢 BẢNG PHÂN LỊCH TỜ RƠI • NGÀY ${dateTitle}\n`;
  text += `════════════════════════════════════\n\n`;

  const shiftKeys = ['cangay', 'sang', 'chieu', 'toi'];
  shiftKeys.forEach(shiftId => {
    const shiftItems = weekAssignments.filter(it => it.shiftId === shiftId);
    if (shiftItems.length === 0) return;

    let defaultTime = '7:00';
    let shiftName = 'CA SÁNG';
    if (shiftId === 'cangay') {
      defaultTime = 'CẢ NGÀY';
      shiftName = 'CẢ NGÀY';
    } else if (shiftId === 'sang') {
      defaultTime = '7:00';
      shiftName = 'CA SÁNG';
    } else if (shiftId === 'chieu') {
      defaultTime = '15:00';
      shiftName = 'CA CHIỀU';
    } else if (shiftId === 'toi') {
      defaultTime = '19:00';
      shiftName = 'CA TỐI';
    }

    const timeHeader = shiftId === 'cangay' ? `CẢ NGÀY ${dateTitle}` : `${defaultTime} NGÀY ${dateTitle}`;
    text += `⏰ ${shiftName} (${timeHeader}):\n`;
    shiftItems.forEach((item, idx) => {
      let displayName = item.staffName.trim().toUpperCase();
      if (item.role === 'PG' && !displayName.includes('(PG)')) {
        displayName += ' (PG)';
      }
      text += `  ${idx + 1}. ${displayName}\n`;
    });

    const shiftLoc = shiftItems.find(it => it.location && it.location.trim())?.location;
    if (shiftLoc) {
      text += `  📍 Tuyến đường: ${shiftLoc}\n`;
    }
    text += `\n`;
  });

  text += `════════════════════════════════════\n`;
  text += `👉 Lưu ý: Mọi người có mặt trước 10 phút, kiểm tra số lượng tờ rơi và trang phục chỉnh chu. Chúc cả nhà ngày làm việc hiệu quả! ❤️`;

  return text;
}

function setupFlyerCellPicker() {
  const btnClose = document.getElementById('btnCloseCellPicker');
  const btnDone = document.getElementById('btnDoneCellPicker');
  if (btnClose) btnClose.addEventListener('click', () => {
    const modal = document.getElementById('modalFlyerCellPicker');
    if (modal) modal.classList.add('hidden');
  });
  if (btnDone) btnDone.addEventListener('click', () => {
    const modal = document.getElementById('modalFlyerCellPicker');
    if (modal) modal.classList.add('hidden');
  });
}

// ==========================================================================
// 12. KHỞI CHẠY TỰ ĐỘNG
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
  setTimeout(() => {
    initFlyerModule();
  }, 100);
});

window.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    flushPendingFlyerSave();
  }
});
window.addEventListener('pagehide', flushPendingFlyerSave);

// Cho phép gọi các hàm toàn cục từ HTML onclick
window.flushPendingFlyerSave = flushPendingFlyerSave;
window.syncFlyerFromFirebase = syncFlyerFromFirebase;
window.openFlyerAssignmentModal = openFlyerAssignmentModal;
window.closeFlyerAssignmentModal = closeFlyerAssignmentModal;
window.saveFlyerAssignmentFromModal = saveFlyerAssignmentFromModal;
window.selectFlyerAddShift = selectFlyerAddShift;
window.selectFlyerAddGroup = selectFlyerAddGroup;
window.switchFlyerGroup = switchFlyerGroup;
window.promptEditCurrentGroupName = promptEditCurrentGroupName;
window.promptEditGroupName = promptEditGroupName;
window.openEditGroupTitleModal = openEditGroupTitleModal;
window.closeEditGroupTitleModal = closeEditGroupTitleModal;
if (typeof selectRenameGroupTab === 'function') {
  window.selectRenameGroupTab = selectRenameGroupTab;
}
window.setQuickGroupName = setQuickGroupName;
window.confirmSaveGroupTitleModal = confirmSaveGroupTitleModal;
window.copyFlyerScheduleFromGroup = copyFlyerScheduleFromGroup;
window.renderFlyerGroupTabs = renderFlyerGroupTabs;
window.renderMultiStaffChecklist = renderMultiStaffChecklist;
window.quickAddStaffInAssignmentModal = quickAddStaffInAssignmentModal;
window.onStaffChecklistChange = onStaffChecklistChange;
window.selectAllStaffChecklist = selectAllStaffChecklist;
window.filterMultiStaffChecklist = filterMultiStaffChecklist;
window.deleteFlyerAssignment = deleteFlyerAssignment;
window.deleteFlyerGroupShift = deleteFlyerGroupShift;
window.resetFlyerToSample = resetFlyerToSample;
window.openFlyerShiftLocationPrompt = openFlyerShiftLocationPrompt;
window.openFlyerLocationModal = openFlyerLocationModal;
window.closeFlyerLocationModal = closeFlyerLocationModal;
window.insertIconToFlyerLocation = insertIconToFlyerLocation;
window.applyFlyerLocationTemplate = applyFlyerLocationTemplate;
window.saveFlyerLocationFromModal = saveFlyerLocationFromModal;
window.formatFlyerLocationHtml = formatFlyerLocationHtml;
window.openFlyerStaffModal = openFlyerStaffModal;
window.closeFlyerStaffModal = closeFlyerStaffModal;
window.openFlyerAutoScheduleModal = openFlyerAutoScheduleModal;
window.exportFlyerScheduleImage = exportFlyerScheduleImage;
window.closeFlyerImagePreviewModal = closeFlyerImagePreviewModal;
window.copyFlyerImageToClipboard = copyFlyerImageToClipboard;
window.downloadFlyerImageManual = downloadFlyerImageManual;
window.toggleFlyerCalendar = toggleFlyerCalendar;
window.changeFlyerCalMonth = changeFlyerCalMonth;
window.jumpFlyerCalToMonth = jumpFlyerCalToMonth;
window.selectFlyerDate = selectFlyerDate;
window.selectFlyerDateToday = selectFlyerDateToday;
window.selectFlyerSample22 = selectFlyerSample22;
window.copyFlyerScheduleFromDate = copyFlyerScheduleFromDate;
window.promptCopyFromAnyDate = promptCopyFromAnyDate;
window.openFlyerCopyDateModal = openFlyerCopyDateModal;
window.closeFlyerCopyDateModal = closeFlyerCopyDateModal;
window.selectFlyerCopySourceDate = selectFlyerCopySourceDate;
window.onFlyerCopySourceInputChange = onFlyerCopySourceInputChange;
window.onFlyerCopyNativeDateChange = onFlyerCopyNativeDateChange;
window.setFlyerCopyMonthFilter = setFlyerCopyMonthFilter;
window.setFlyerCopyMode = setFlyerCopyMode;
window.onFlyerCopyIncludeLocChange = onFlyerCopyIncludeLocChange;
window.confirmFlyerCopyFromModal = confirmFlyerCopyFromModal;
window.clearCurrentDayFlyerSchedule = clearCurrentDayFlyerSchedule;
window.saveFlyerToFirebase = saveFlyerToFirebase;
window.copyCurrentTabDirectLink = copyCurrentTabDirectLink;
window.getTabDirectLink = getTabDirectLink;
window.resolveDirectTabFromUrl = resolveDirectTabFromUrl;
window.FlyerState = FlyerState;
