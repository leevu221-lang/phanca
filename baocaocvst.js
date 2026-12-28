/* ==========================================================================
   MODULE: BÁO CÁO CVST — CÔNG VIỆC CUỐI NGÀY (baocaocvst.js)
   - Nhân viên mở link -> chọn tên mình để đăng nhập (lưu phiên trong tab + gợi ý
     1 chạm tên gần nhất, hỗ trợ Đổi nhân viên bất kỳ lúc nào).
   - 2 nhóm công việc chuẩn theo bảng Điện máy XANH:
     1. BP KHO (3 hạng mục)
     2. BP THU NGÂN (3 hạng mục, nhấn mạnh mục đồng kiểm đếm tiền)
   - Chụp ảnh báo cáo BẮT BUỘC (tối thiểu 1 ảnh, tối đa 6 ảnh/lượt, hỗ trợ mở
     camera trực tiếp, chọn từ thư viện & dán Ctrl+V); Ghi chú KHÔNG BẮT BUỘC.
   - Đồng bộ Firebase Firestore realtime đa thiết bị:
     * phanca_system/baocaocvst_config           (DS nhân viên, hạng mục, PIN)
     * phanca_system/baocaocvst_day_YYYY-MM-DD   (reportsMap gộp key an toàn)
     * phanca_system/baocaocvst_img_<photoId>    (ảnh nén tách doc < 600KB)
   ========================================================================== */

(function () {
  'use strict';

  const CVST_CONFIG_DOC_ID = 'baocaocvst_config';
  const CVST_DAY_DOC_PREFIX = 'baocaocvst_day_';
  const CVST_IMG_DOC_PREFIX = 'baocaocvst_img_';

  const CVST_ACTIVE_STAFF_SESSION_KEY = 'PHANCA_CVST_ACTIVE_STAFF_V1';
  const CVST_LAST_STAFF_LOCAL_KEY = 'PHANCA_CVST_LAST_STAFF_V1';
  const CVST_CONFIG_CACHE_KEY = 'PHANCA_CVST_CONFIG_CACHE_V1';
  const CVST_DAY_CACHE_PREFIX = 'PHANCA_CVST_DAY_CACHE_V1_';
  const CVST_ADMIN_SESSION_KEY = 'PHANCA_CVST_ADMIN_SESSION_V1';

  const CVST_DEFAULT_PIN = '43751';
  const CVST_MAX_PHOTOS_PER_REPORT = 6;
  const CVST_MAX_IMAGE_DATA_BYTES = 620 * 1024;

  const CVST_GROUPS = [
    {
      id: 'kho',
      order: 1,
      code: '1. BP KHO',
      shortLabel: 'BP KHO',
      iconSvg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M3 10.5L12 4L21 10.5V20H3V10.5Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><rect x="8" y="13" width="8" height="7" rx="1" stroke="currentColor" stroke-width="2"/></svg>'
    },
    {
      id: 'thungan',
      order: 2,
      code: '2. BP THU NGÂN',
      shortLabel: 'BP THU NGÂN',
      iconSvg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><rect x="4" y="4" width="16" height="7" rx="2" stroke="currentColor" stroke-width="2.1"/><path d="M3 15H21V19C21 20.1 20.1 21 19 21H5C3.9 21 3 20.1 3 19V15Z" stroke="currentColor" stroke-width="2.1"/><path d="M7 11V15M17 11V15" stroke="currentColor" stroke-width="2.1"/></svg>'
    }
  ];

  const CVST_DEFAULT_TASKS = [
    {
      id: 'kho_3',
      group: 'kho',
      order: 1,
      title: 'Kiểm tra lệnh CK online, GHTK, lostsale.',
      important: false,
      active: true
    },
    {
      id: 'kho_1',
      group: 'kho',
      order: 2,
      title: 'Chuyển all hàng lỗi và jobcard về kho bảo hành.',
      important: false,
      active: true
    },
    {
      id: 'kho_2',
      group: 'kho',
      order: 3,
      title: 'Up hình máy cũ.',
      important: false,
      active: true,
      schedule: null
    },
    {
      id: 'kho_4',
      group: 'kho',
      order: 4,
      title: 'Báo cáo xuất chuyển PK lỗi về kho 16.',
      important: false,
      active: true,
      schedule: { type: 'weekdays', days: [1, 4] }
    },
    {
      id: 'tn_1',
      group: 'thungan',
      order: 1,
      title: 'Kiểm tra giao dịch lỗi.',
      important: false,
      active: true,
      schedule: null
    },
    {
      id: 'tn_2',
      group: 'thungan',
      order: 2,
      title: 'Tạo biên bản kiểm quỹ.',
      important: false,
      active: true,
      schedule: null
    },
    {
      id: 'tn_3',
      group: 'thungan',
      order: 3,
      title: 'Bắt buộc kết ca có QL hoặc TCA đồng kiểm đếm tiền.',
      important: true,
      active: true,
      schedule: null
    },
    {
      id: 'tn_4',
      group: 'thungan',
      order: 4,
      title: 'Chuyển hoá đơn về cho kế toán.',
      important: false,
      active: true,
      schedule: { type: 'monthdays', days: [1, 16] }
    }
  ];

  const CVST_DEFAULT_STAFF = [
    { id: 'nv_266798', code: '266798', name: 'Giang Như Ý', role: 'NV siêu thị' },
    { id: 'nv_153086', code: '153086', name: 'Hà Thu Trang', role: 'NV siêu thị' },
    { id: 'nv_97734', code: '97734', name: 'Huỳnh Hoàng Phúc', role: 'NV siêu thị' },
    { id: 'nv_21964', code: '21964', name: 'Lâm Thị Như Ý', role: 'NV siêu thị' },
    { id: 'nv_163662', code: '163662', name: 'Lê Thị Minh Thùy', role: 'NV siêu thị' },
    { id: 'nv_38849', code: '38849', name: 'Lê Văn Kỳ', role: 'NV siêu thị' },
    { id: 'nv_38834', code: '38834', name: 'Ngô Thị Bé Thắm', role: 'NV siêu thị' },
    { id: 'nv_46944', code: '46944', name: 'Nguyễn Diễm My', role: 'NV siêu thị' },
    { id: 'nv_38847', code: '38847', name: 'Nguyễn Hùng Mạnh', role: 'NV siêu thị' },
    { id: 'nv_12803', code: '12803', name: 'Nguyễn Thị Nhạn', role: 'NV siêu thị' },
    { id: 'nv_7721', code: '7721', name: 'Nguyễn Thúy Hoa', role: 'NV siêu thị' },
    { id: 'nv_157597', code: '157597', name: 'Nguyễn Tuấn Mi', role: 'NV siêu thị' },
    { id: 'nv_58638', code: '58638', name: 'Phạm Ngọc Anh', role: 'NV siêu thị' },
    { id: 'nv_191664', code: '191664', name: 'Phạm Văn Đại', role: 'NV siêu thị' },
    { id: 'nv_71132', code: '71132', name: 'Thạch Vũ', role: 'NV siêu thị' },
    { id: 'nv_23506', code: '23506', name: 'Tô Diệu Hiền', role: 'NV siêu thị' },
    { id: 'nv_266797', code: '266797', name: 'Trần Huỳnh Đức Tài', role: 'NV siêu thị' },
    { id: 'nv_175338', code: '175338', name: 'Dương Thành Được', role: 'NV siêu thị' },
    { id: 'nv_303350', code: '303350', name: 'Võ Khang Hi', role: 'NV siêu thị' },
    { id: 'nv_43751', code: '43751', name: 'Võ Vũ Linh', role: 'Quản lý' }
  ];

  // ========================================================================
  // HELPERS
  // ========================================================================
  function hashPin(rawPin) {
    const str = 'phanca_cvst_pin_v1::' + String(rawPin || '').trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i * 31);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `cvsth_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}`;
  }

  const CVST_DEFAULT_PIN_HASH = hashPin(CVST_DEFAULT_PIN);

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getTodayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function shiftIsoDate(isoDate, deltaDays) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const dt = m
      ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
      : new Date();
    dt.setDate(dt.getDate() + Number(deltaDays || 0));
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function parseIsoDateLocal(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return new Date();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function getWeekdayLabelVn(isoDate) {
    const dow = parseIsoDateLocal(isoDate).getDay();
    return dow === 0 ? 'Chủ nhật' : `Thứ ${dow + 1}`;
  }

  function formatDateVn(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(isoDate || '');
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function normalizeTaskSchedule(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const type = String(raw.type || '').trim().toLowerCase();
    if (type === 'weekdays') {
      const days = Array.isArray(raw.days)
        ? Array.from(new Set(raw.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))).sort((a, b) => a - b)
        : [];
      return days.length ? { type: 'weekdays', days } : null;
    }
    if (type === 'monthdays') {
      const days = Array.isArray(raw.days)
        ? Array.from(new Set(raw.days.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 31))).sort((a, b) => a - b)
        : [];
      return days.length ? { type: 'monthdays', days } : null;
    }
    return null;
  }

  function formatScheduleLabel(schedule) {
    const sc = normalizeTaskSchedule(schedule);
    if (!sc) return '';
    if (sc.type === 'weekdays') {
      const order = [1, 2, 3, 4, 5, 6, 0];
      const sorted = [...sc.days].sort((a, b) => order.indexOf(a) - order.indexOf(b));
      const names = sorted.map((d) => (d === 0 ? 'CN' : `Thứ ${d + 1}`));
      return `Định kỳ: ${names.join(' & ')}`;
    }
    if (sc.type === 'monthdays') {
      return `Định kỳ: Ngày ${sc.days.join(' & ')} hàng tháng`;
    }
    return '';
  }

  function isTaskVisibleOnDate(task, isoDate) {
    if (!task || task.active === false) return false;
    const sc = normalizeTaskSchedule(task.schedule);
    if (!sc) return true;
    const dt = parseIsoDateLocal(isoDate);
    if (sc.type === 'weekdays') {
      return sc.days.includes(dt.getDay());
    }
    if (sc.type === 'monthdays') {
      return sc.days.includes(dt.getDate());
    }
    return true;
  }

  function getActiveTasksForDate(isoDate) {
    return state.tasks.filter((t) => isTaskVisibleOnDate(t, isoDate));
  }

  function formatTimeHm(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '--:--';
    const dt = new Date(n);
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  }

  function stripVn(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  }

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'NV';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[parts.length - 2].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
  }

  function genId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function getGivenNameSortKey(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    const given = parts[parts.length - 1];
    return `${stripVn(given)} ${stripVn(fullName)}`;
  }

  function normalizeStaffItem(raw, idx = 0) {
    if (!raw) return null;
    const name = String(typeof raw === 'string' ? raw : (raw.name || '')).trim();
    if (!name) return null;
    const code = typeof raw === 'object' ? String(raw.code || '').trim() : '';
    const role = typeof raw === 'object' ? String(raw.role || 'NV siêu thị').trim() : 'NV siêu thị';
    const id = (typeof raw === 'object' && raw.id)
      ? String(raw.id).trim()
      : (code ? `nv_${code}` : `nv_${stripVn(name).replace(/[^a-z0-9]+/g, '_')}_${idx}`);
    return { id, code, name, role: role || 'NV siêu thị' };
  }

  function normalizeStaffList(list) {
    const src = Array.isArray(list) && list.length ? list : CVST_DEFAULT_STAFF;
    const seen = new Set();
    const out = [];
    src.forEach((raw, idx) => {
      const item = normalizeStaffItem(raw, idx);
      if (!item) return;
      const key = item.code ? `c:${item.code}` : `n:${stripVn(item.name)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(item);
    });
    out.sort((a, b) => getGivenNameSortKey(a.name).localeCompare(getGivenNameSortKey(b.name)));
    return out;
  }

  function normalizeTaskItem(raw, idx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    const title = String(raw.title || '').trim();
    if (!title) return null;
    const group = raw.group === 'thungan' ? 'thungan' : 'kho';
    const id = String(raw.id || `${group}_${idx + 1}`).trim();
    const order = Number.isFinite(Number(raw.order)) ? Number(raw.order) : (idx + 1);
    const defaultMatch = CVST_DEFAULT_TASKS.find((d) => d.id === id);
    const schedule = raw.schedule !== undefined
      ? normalizeTaskSchedule(raw.schedule)
      : (defaultMatch ? normalizeTaskSchedule(defaultMatch.schedule) : null);
    return {
      id,
      group,
      order,
      title,
      important: Boolean(raw.important),
      active: raw.active !== false,
      schedule
    };
  }

  function normalizeTaskList(list, deletedTaskIds = []) {
    const src = Array.isArray(list) && list.length ? list : CVST_DEFAULT_TASKS;
    const deletedSet = new Set(Array.isArray(deletedTaskIds) ? deletedTaskIds.map(String) : []);
    const seen = new Set();
    const out = [];
    src.forEach((raw, idx) => {
      const item = normalizeTaskItem(raw, idx);
      if (!item || seen.has(item.id)) return;
      seen.add(item.id);
      out.push(item);
    });
    // Tự bổ sung các mục định kỳ chuẩn mới (kho_4: Thứ 2 & Thứ 5; tn_4: Ngày 1 & 16) nếu cấu hình cũ chưa có và Admin chưa chủ động xóa
    ['kho_4', 'tn_4'].forEach((seedId) => {
      if (!seen.has(seedId) && !deletedSet.has(seedId)) {
        const def = CVST_DEFAULT_TASKS.find((d) => d.id === seedId);
        if (def) {
          seen.add(seedId);
          out.push(normalizeTaskItem(def, out.length));
        }
      }
    });
    // Nâng cấp tự động thứ tự mặc định cũ của BP KHO (kho_3 lên số 1) mà vẫn giữ nguyên ID để không lệch báo cáo đã nộp
    const k1 = out.find((t) => t.id === 'kho_1');
    const k2 = out.find((t) => t.id === 'kho_2');
    const k3 = out.find((t) => t.id === 'kho_3');
    if (k1 && k2 && k3 && k1.order === 1 && k2.order === 2 && k3.order === 3) {
      k3.order = 1;
      k1.order = 2;
      k2.order = 3;
    }
    out.sort((a, b) => {
      if (a.group !== b.group) return a.group === 'kho' ? -1 : 1;
      return (a.order || 0) - (b.order || 0);
    });
    return out;
  }

  function normalizeReportRecord(raw, fallbackId = '') {
    if (!raw || typeof raw !== 'object' || raw.deleted === true) return null;
    const id = String(raw.id || fallbackId || '').trim();
    const taskId = String(raw.taskId || '').trim();
    const staffName = String(raw.staffName || '').trim();
    const photoIds = Array.isArray(raw.photoIds)
      ? raw.photoIds.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
    if (!id || !taskId || !staffName || !photoIds.length) return null;
    return {
      id,
      taskId,
      group: raw.group === 'thungan' ? 'thungan' : 'kho',
      staffId: String(raw.staffId || '').trim(),
      staffCode: String(raw.staffCode || '').trim(),
      staffName,
      note: String(raw.note || '').trim(),
      photoIds,
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || Date.now()
    };
  }

  function reportsMapToArray(reportsMap) {
    if (!reportsMap || typeof reportsMap !== 'object') return [];
    const list = [];
    Object.keys(reportsMap).forEach((k) => {
      const rec = normalizeReportRecord(reportsMap[k], k);
      if (rec) list.push(rec);
    });
    list.sort((a, b) => b.createdAt - a.createdAt);
    return list;
  }

  function validateReportSubmission(draft) {
    const photos = draft && Array.isArray(draft.photos) ? draft.photos : [];
    const staffName = draft && draft.staffName ? String(draft.staffName).trim() : '';
    const taskId = draft && draft.taskId ? String(draft.taskId).trim() : '';
    if (!staffName) {
      return { ok: false, error: 'Vui lòng chọn tên nhân viên trước khi gửi báo cáo.' };
    }
    if (!taskId) {
      return { ok: false, error: 'Không xác định được hạng mục công việc.' };
    }
    if (photos.length === 0) {
      return { ok: false, error: 'Bắt buộc chụp hoặc chọn ít nhất 1 ảnh báo cáo trước khi gửi!' };
    }
    if (photos.length > CVST_MAX_PHOTOS_PER_REPORT) {
      return { ok: false, error: `Mỗi lượt báo cáo tối đa ${CVST_MAX_PHOTOS_PER_REPORT} ảnh.` };
    }
    return { ok: true, error: '' };
  }

  function showCvstToast(msg, type = 'info') {
    if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  // ========================================================================
  // STATE
  // ========================================================================
  const state = {
    initialized: false,
    opened: false,
    syncStatus: 'connecting', // 'connecting' | 'online' | 'syncing' | 'offline' | 'error'
    syncMessage: 'Đang kết nối Firebase...',
    selectedDate: getTodayIso(),
    filter: 'all', // 'all' | 'kho' | 'thungan' | 'done' | 'pending' | 'mine'
    loginSearch: '',
    currentStaff: null, // { id, code, name, role }
    lastStaff: null,
    isAdmin: false,
    adminPinHash: '',
    staffList: normalizeStaffList(CVST_DEFAULT_STAFF),
    tasks: normalizeTaskList(CVST_DEFAULT_TASKS),
    deletedTaskIds: [],
    reportsMap: {}, // { [reportId]: ReportRecord }
    imageCache: new Map(), // photoId -> dataUrl
    imageLoading: new Set(),
    // Modal báo cáo
    reportModalOpen: false,
    reportModalTaskId: '',
    reportModalEditId: '',
    reportDraftPhotos: [], // [{ photoId, dataUrl, isExisting, sizeBytes }]
    reportDraftNote: '',
    reportDraftError: '',
    reportSubmitting: false,
    // Lightbox
    lightboxOpen: false,
    lightboxItems: [], // [{ photoId, dataUrl, caption }]
    lightboxIndex: 0,
    // Modal Admin
    adminModalOpen: false,
    adminTab: 'staff', // 'staff' | 'tasks' | 'pin'
    // Modal PIN
    pinModalOpen: false,
    pinError: '',
    pinPurpose: 'admin_panel', // 'admin_panel' | 'admin_login'
    pendingAdminStaff: null,
    // Modal Xuất ảnh PNG
    exportModalOpen: false,
    exportingPng: false,
    exportDataUrl: '',
    exportBlob: null,
    exportFileName: '',
    exportBannerText: '',
    exportBannerTone: 'info'
  };

  let cvstDb = null;
  let unsubConfig = null;
  let unsubDay = null;
  let subscribedDayKey = '';
  let rootHostEl = null;

  // ========================================================================
  // STORAGE (SESSION + LOCAL CACHE)
  // ========================================================================
  function isAdminStaffAccount(staffObj) {
    if (!staffObj || typeof staffObj !== 'object') return false;
    if (staffObj.isAdmin === true) return true;
    const roleNorm = stripVn(staffObj.role || '');
    return roleNorm.includes('quan ly') || roleNorm.includes('quan tri') || roleNorm === 'admin';
  }

  function loadSavedStaffState() {
    try {
      const rawSession = sessionStorage.getItem(CVST_ACTIVE_STAFF_SESSION_KEY);
      if (rawSession) {
        const parsed = normalizeStaffItem(JSON.parse(rawSession));
        if (parsed) state.currentStaff = parsed;
      }
    } catch (e) { }
    try {
      const rawLast = localStorage.getItem(CVST_LAST_STAFF_LOCAL_KEY);
      if (rawLast) {
        const parsed = normalizeStaffItem(JSON.parse(rawLast));
        if (parsed) state.lastStaff = parsed;
      }
    } catch (e) { }
    try {
      state.isAdmin = sessionStorage.getItem(CVST_ADMIN_SESSION_KEY) === '1';
    } catch (e) {
      state.isAdmin = false;
    }
    // Nếu không có phiên NV đang đăng nhập thì luôn tắt quyền Admin để tránh rò quyền
    if (!state.currentStaff) {
      state.isAdmin = false;
      try { sessionStorage.removeItem(CVST_ADMIN_SESSION_KEY); } catch (e) { }
    }
  }

  function requestStaffLogin(staffObj) {
    const clean = normalizeStaffItem(staffObj);
    if (!clean) return false;
    // Tài khoản Quản trị (VD: Quản lý) bắt buộc xác thực PIN trước khi cấp toàn quyền
    if (isAdminStaffAccount(clean)) {
      state.pinPurpose = 'admin_login';
      state.pendingAdminStaff = clean;
      state.pinError = '';
      state.pinModalOpen = true;
      renderPinModal();
      return false;
    }
    return setLoggedInStaff(clean, { grantAdmin: false });
  }

  function setLoggedInStaff(staffObj, opts = {}) {
    const clean = normalizeStaffItem(staffObj);
    if (!clean) return false;
    const grantAdmin = Boolean(opts && opts.grantAdmin === true);
    state.currentStaff = clean;
    state.lastStaff = clean;
    state.isAdmin = grantAdmin;
    try {
      sessionStorage.setItem(CVST_ACTIVE_STAFF_SESSION_KEY, JSON.stringify(clean));
    } catch (e) { }
    try {
      localStorage.setItem(CVST_LAST_STAFF_LOCAL_KEY, JSON.stringify(clean));
    } catch (e) { }
    try {
      if (grantAdmin) sessionStorage.setItem(CVST_ADMIN_SESSION_KEY, '1');
      else sessionStorage.removeItem(CVST_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll();
    showCvstToast(
      grantAdmin
        ? `👑 Đã đăng nhập Quản trị: ${clean.name} (Toàn quyền sửa/xóa)`
        : `👋 Xin chào ${clean.name}! Sẵn sàng báo cáo CVST.`,
      'success'
    );
    return true;
  }

  function logoutCurrentStaff() {
    state.currentStaff = null;
    state.loginSearch = '';
    // Khi đổi nhân viên luôn khóa quyền Quản trị để không rò quyền sang tài khoản NV khác
    state.isAdmin = false;
    state.adminModalOpen = false;
    try {
      sessionStorage.removeItem(CVST_ACTIVE_STAFF_SESSION_KEY);
      sessionStorage.removeItem(CVST_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll({ forceModals: true });
  }

  function setAdminSession(active) {
    state.isAdmin = Boolean(active);
    try {
      if (state.isAdmin) sessionStorage.setItem(CVST_ADMIN_SESSION_KEY, '1');
      else sessionStorage.removeItem(CVST_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll();
  }

  function readConfigCache() {
    try {
      const raw = localStorage.getItem(CVST_CONFIG_CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.staffList) && parsed.staffList.length) {
        state.staffList = normalizeStaffList(parsed.staffList);
      }
      if (parsed && Array.isArray(parsed.deletedTaskIds)) {
        state.deletedTaskIds = parsed.deletedTaskIds.map(String);
      }
      if (parsed && Array.isArray(parsed.tasks) && parsed.tasks.length) {
        state.tasks = normalizeTaskList(parsed.tasks, state.deletedTaskIds);
      }
      if (parsed && typeof parsed.adminPinHash === 'string') {
        state.adminPinHash = parsed.adminPinHash;
      }
    } catch (e) { }
  }

  function writeConfigCache() {
    try {
      localStorage.setItem(CVST_CONFIG_CACHE_KEY, JSON.stringify({
        staffList: state.staffList,
        tasks: state.tasks,
        deletedTaskIds: state.deletedTaskIds,
        adminPinHash: state.adminPinHash,
        cachedAt: Date.now()
      }));
    } catch (e) { }
  }

  function readDayCache(isoDate) {
    try {
      const raw = localStorage.getItem(CVST_DAY_CACHE_PREFIX + isoDate);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return (parsed && parsed.reportsMap && typeof parsed.reportsMap === 'object') ? parsed.reportsMap : {};
    } catch (e) {
      return {};
    }
  }

  function writeDayCache(isoDate, reportsMap) {
    try {
      localStorage.setItem(CVST_DAY_CACHE_PREFIX + isoDate, JSON.stringify({
        date: isoDate,
        reportsMap: reportsMap || {},
        cachedAt: Date.now()
      }));
    } catch (e) { }
  }

  // ========================================================================
  // FIREBASE FIRESTORE SYNC
  // ========================================================================
  function getCollectionName() {
    return (typeof window !== 'undefined' && window.FIRESTORE_COLLECTION)
      ? window.FIRESTORE_COLLECTION
      : 'phanca_system';
  }

  function getDb() {
    if (cvstDb) return cvstDb;
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) {
          firebase.initializeApp(window.FIREBASE_CONFIG);
        } else {
          return null;
        }
      }
      cvstDb = firebase.firestore();
      return cvstDb;
    } catch (e) {
      return null;
    }
  }

  function setSyncIndicator(status, message) {
    state.syncStatus = status;
    state.syncMessage = message;
    const dot = document.getElementById('cvstSyncDot');
    const txt = document.getElementById('cvstSyncText');
    if (dot) {
      dot.className = 'cvst-sync-dot' +
        (status === 'online' ? ' is-online' : (status === 'syncing' ? ' is-syncing' : (status === 'error' ? ' is-error' : '')));
    }
    if (txt) {
      txt.textContent = message;
    }
  }

  function subscribeConfigDoc() {
    const db = getDb();
    if (!db || unsubConfig) return;
    try {
      const docRef = db.collection(getCollectionName()).doc(CVST_CONFIG_DOC_ID);
      unsubConfig = docRef.onSnapshot(
        (snap) => {
          if (snap && snap.exists) {
            const data = snap.data() || {};
            if (Array.isArray(data.staffList) && data.staffList.length) {
              state.staffList = normalizeStaffList(data.staffList);
            }
            if (Array.isArray(data.deletedTaskIds)) {
              state.deletedTaskIds = data.deletedTaskIds.map(String);
            }
            if (Array.isArray(data.tasks) && data.tasks.length) {
              state.tasks = normalizeTaskList(data.tasks, state.deletedTaskIds);
            }
            if (typeof data.adminPinHash === 'string') {
              state.adminPinHash = data.adminPinHash;
            }
            writeConfigCache();
            renderAll();
          }
        },
        (err) => {
          console.warn('[BaoCaoCvst] Config listener error:', err);
        }
      );
    } catch (e) {
      console.warn('[BaoCaoCvst] subscribeConfigDoc error:', e);
    }
  }

  function subscribeDayDoc(isoDate, force = false) {
    const targetDate = String(isoDate || getTodayIso());
    if (!force && subscribedDayKey === targetDate && unsubDay) return;

    if (typeof unsubDay === 'function') {
      try { unsubDay(); } catch (e) { }
      unsubDay = null;
    }
    subscribedDayKey = targetDate;
    state.reportsMap = readDayCache(targetDate);
    renderAll();

    const db = getDb();
    if (!db) {
      setSyncIndicator('offline', 'Chế độ cục bộ (chưa kết nối Firebase)');
      return;
    }

    setSyncIndicator('syncing', 'Đang đồng bộ báo cáo...');
    try {
      const docRef = db.collection(getCollectionName()).doc(CVST_DAY_DOC_PREFIX + targetDate);
      unsubDay = docRef.onSnapshot(
        (snap) => {
          if (targetDate !== state.selectedDate) return;
          const data = (snap && snap.exists) ? (snap.data() || {}) : {};
          const incoming = (data.reportsMap && typeof data.reportsMap === 'object') ? data.reportsMap : {};
          state.reportsMap = incoming;
          writeDayCache(targetDate, incoming);
          setSyncIndicator('online', 'Đã đồng bộ realtime');
          renderAll();
          prefetchVisiblePhotos();
        },
        (err) => {
          console.warn('[BaoCaoCvst] Day listener error:', err);
          setSyncIndicator('error', 'Lỗi đồng bộ — đang dùng bản lưu tạm');
        }
      );
    } catch (e) {
      console.warn('[BaoCaoCvst] subscribeDayDoc error:', e);
      setSyncIndicator('error', 'Không kết nối được Firebase');
    }
  }

  async function saveConfigToFirebase() {
    writeConfigCache();
    const db = getDb();
    if (!db) {
      showCvstToast('Đã lưu cấu hình cục bộ (chưa có Firebase).', 'info');
      return false;
    }
    setSyncIndicator('syncing', 'Đang lưu cấu hình...');
    try {
      await db.collection(getCollectionName()).doc(CVST_CONFIG_DOC_ID).set({
        staffList: state.staffList,
        tasks: state.tasks,
        deletedTaskIds: state.deletedTaskIds,
        adminPinHash: state.adminPinHash || CVST_DEFAULT_PIN_HASH,
        updatedAt: Date.now()
      }, { merge: true });
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      console.error('[BaoCaoCvst] saveConfigToFirebase failed:', err);
      setSyncIndicator('error', 'Lỗi lưu cấu hình lên Firebase');
      showCvstToast('Không lưu được cấu hình lên Firebase!', 'error');
      return false;
    }
  }

  async function fetchPhotoFromFirebase(photoId) {
    if (!photoId) return '';
    if (state.imageCache.has(photoId)) return state.imageCache.get(photoId);
    const db = getDb();
    if (!db) return '';
    if (state.imageLoading.has(photoId)) return '';
    state.imageLoading.add(photoId);
    try {
      const snap = await db.collection(getCollectionName()).doc(CVST_IMG_DOC_PREFIX + photoId).get();
      const data = (snap && snap.exists) ? (snap.data() || {}) : {};
      const url = typeof data.dataUrl === 'string' ? data.dataUrl : '';
      if (url) {
        state.imageCache.set(photoId, url);
        updatePhotoElementsInDom(photoId, url);
      }
      return url;
    } catch (err) {
      console.warn('[BaoCaoCvst] fetchPhotoFromFirebase failed:', photoId, err);
      return '';
    } finally {
      state.imageLoading.delete(photoId);
    }
  }

  function updatePhotoElementsInDom(photoId, dataUrl) {
    if (typeof document === 'undefined' || !photoId || !dataUrl) return;
    const nodes = document.querySelectorAll(`[data-cvst-photo-id="${photoId}"]`);
    nodes.forEach((btn) => {
      btn.innerHTML = `<img class="cvst-thumb-img" src="${dataUrl}" alt="Ảnh báo cáo CVST">`;
    });
    if (state.lightboxOpen) {
      const active = state.lightboxItems[state.lightboxIndex];
      if (active && active.photoId === photoId) {
        active.dataUrl = dataUrl;
        renderLightbox();
      }
    }
  }

  function prefetchVisiblePhotos() {
    const reports = reportsMapToArray(state.reportsMap);
    const toFetch = [];
    reports.forEach((rep) => {
      rep.photoIds.forEach((pid) => {
        if (!state.imageCache.has(pid) && !state.imageLoading.has(pid)) {
          toFetch.push(pid);
        }
      });
    });
    toFetch.forEach((pid) => {
      fetchPhotoFromFirebase(pid);
    });
  }

  // ========================================================================
  // NÉN ẢNH CHỤP TỪ CAMERA / THƯ VIỆN
  // ========================================================================
  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('Không có tệp ảnh.'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      reader.onload = () => {
        const srcDataUrl = String(reader.result || '');
        if (!srcDataUrl.startsWith('data:image/')) {
          reject(new Error('Tệp không phải định dạng ảnh hợp lệ.'));
          return;
        }
        const img = new Image();
        img.onerror = () => reject(new Error('Không giải mã được ảnh.'));
        img.onload = () => {
          try {
            const presets = [
              { maxEdge: 1400, quality: 0.80 },
              { maxEdge: 1180, quality: 0.72 },
              { maxEdge: 960, quality: 0.65 },
              { maxEdge: 780, quality: 0.58 }
            ];
            let finalUrl = '';
            for (let i = 0; i < presets.length; i++) {
              const { maxEdge, quality } = presets[i];
              const w0 = img.naturalWidth || img.width || 1000;
              const h0 = img.naturalHeight || img.height || 1000;
              const scale = Math.min(1, maxEdge / Math.max(w0, h0));
              const w = Math.max(1, Math.round(w0 * scale));
              const h = Math.max(1, Math.round(h0 * scale));
              const canvas = document.createElement('canvas');
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, w, h);
              ctx.drawImage(img, 0, 0, w, h);
              const candidate = canvas.toDataURL('image/jpeg', quality);
              finalUrl = candidate;
              if (candidate.length <= CVST_MAX_IMAGE_DATA_BYTES) {
                break;
              }
            }
            resolve({
              photoId: genId('img'),
              dataUrl: finalUrl,
              isExisting: false,
              sizeBytes: finalUrl.length
            });
          } catch (err) {
            reject(err);
          }
        };
        img.src = srcDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleAddDraftFiles(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && /^image\//i.test(f.type || 'image/jpeg'));
    if (!files.length) return;
    const remaining = CVST_MAX_PHOTOS_PER_REPORT - state.reportDraftPhotos.length;
    if (remaining <= 0) {
      state.reportDraftError = `Đã đạt tối đa ${CVST_MAX_PHOTOS_PER_REPORT} ảnh cho 1 lượt báo cáo.`;
      renderReportModal();
      return;
    }
    const batch = files.slice(0, remaining);
    state.reportDraftError = '';
    for (let i = 0; i < batch.length; i++) {
      try {
        const compressed = await compressImageFile(batch[i]);
        state.reportDraftPhotos.push(compressed);
        state.imageCache.set(compressed.photoId, compressed.dataUrl);
      } catch (err) {
        state.reportDraftError = `Không xử lý được ảnh: ${err && err.message ? err.message : 'lỗi đọc tệp'}`;
      }
    }
    renderReportModal();
  }

  // ========================================================================
  // GỬI / CẬP NHẬT / XÓA BÁO CÁO
  // ========================================================================
  async function submitCurrentReport() {
    if (state.reportSubmitting) return false;
    const task = state.tasks.find((t) => t.id === state.reportModalTaskId);
    const staff = state.currentStaff;
    const check = validateReportSubmission({
      staffName: staff ? staff.name : '',
      taskId: task ? task.id : '',
      photos: state.reportDraftPhotos
    });
    if (!check.ok) {
      state.reportDraftError = check.error;
      renderReportModal();
      return false;
    }

    state.reportSubmitting = true;
    state.reportDraftError = '';
    renderReportModal();

    const db = getDb();
    const dateKey = state.selectedDate;
    const now = Date.now();
    const isEdit = Boolean(state.reportModalEditId && state.reportsMap[state.reportModalEditId]);
    const existingRec = isEdit ? state.reportsMap[state.reportModalEditId] : null;
    if (isEdit && !canModifyReport(existingRec)) {
      state.reportSubmitting = false;
      state.reportDraftError = 'Chỉ người báo cáo hoặc tài khoản Quản trị mới có quyền sửa báo cáo này.';
      renderReportModal();
      showCvstToast('⛔ Bạn không có quyền sửa báo cáo của nhân viên khác!', 'error');
      return false;
    }
    const reportId = isEdit ? state.reportModalEditId : genId('rep');

    const photoIds = state.reportDraftPhotos.map((p) => p.photoId);
    const newPhotos = state.reportDraftPhotos.filter((p) => !p.isExisting && p.dataUrl);

    // Khi Quản trị chỉnh sửa giúp báo cáo của NV khác: giữ nguyên tên/mã người báo gốc
    const keepOriginalAuthor = Boolean(isEdit && existingRec);
    const record = {
      id: reportId,
      taskId: task.id,
      group: task.group,
      staffId: keepOriginalAuthor ? (existingRec.staffId || '') : (staff.id || ''),
      staffCode: keepOriginalAuthor ? (existingRec.staffCode || '') : (staff.code || ''),
      staffName: keepOriginalAuthor ? existingRec.staffName : staff.name,
      note: String(state.reportDraftNote || '').trim(),
      photoIds,
      createdAt: existingRec ? (Number(existingRec.createdAt) || now) : now,
      updatedAt: now
    };

    try {
      if (db) {
        setSyncIndicator('syncing', 'Đang tải ảnh & gửi báo cáo...');
        const col = db.collection(getCollectionName());
        for (let i = 0; i < newPhotos.length; i++) {
          const ph = newPhotos[i];
          await col.doc(CVST_IMG_DOC_PREFIX + ph.photoId).set({
            photoId: ph.photoId,
            date: dateKey,
            taskId: task.id,
            staffName: staff.name,
            dataUrl: ph.dataUrl,
            sizeBytes: ph.sizeBytes || ph.dataUrl.length,
            createdAt: now
          });
          state.imageCache.set(ph.photoId, ph.dataUrl);
        }
        // Gộp riêng từng key reportId để nhiều nhân viên báo cáo cùng lúc KHÔNG ghi đè nhau
        await col.doc(CVST_DAY_DOC_PREFIX + dateKey).set({
          date: dateKey,
          updatedAt: now,
          reportsMap: {
            [reportId]: record
          }
        }, { merge: true });
        setSyncIndicator('online', 'Đã đồng bộ realtime');
      }

      // Cập nhật ngay state cục bộ & cache
      state.reportsMap = Object.assign({}, state.reportsMap, { [reportId]: record });
      writeDayCache(dateKey, state.reportsMap);

      state.reportSubmitting = false;
      state.reportModalOpen = false;
      state.reportModalTaskId = '';
      state.reportModalEditId = '';
      state.reportDraftPhotos = [];
      state.reportDraftNote = '';
      state.reportDraftError = '';
      renderAll();
      showCvstToast(isEdit ? '✅ Đã cập nhật báo cáo CVST!' : '✅ Đã gửi báo cáo CVST thành công!', 'success');
      return true;
    } catch (err) {
      console.error('[BaoCaoCvst] submitCurrentReport failed:', err);
      state.reportSubmitting = false;
      state.reportDraftError = 'Lỗi khi gửi báo cáo lên Firebase. Vui lòng kiểm tra mạng và thử lại.';
      setSyncIndicator('error', 'Lỗi gửi báo cáo');
      renderReportModal();
      return false;
    }
  }

  async function deleteReportById(reportId) {
    const rec = state.reportsMap[reportId];
    if (!rec) return false;
    const canDelete = canModifyReport(rec);
    if (!canDelete) {
      showCvstToast('Bạn chỉ có thể xóa báo cáo do chính mình gửi (hoặc mở Quản trị).', 'error');
      return false;
    }
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const ok = window.confirm(`Xóa báo cáo của "${rec.staffName}" lúc ${formatTimeHm(rec.createdAt)}?`);
      if (!ok) return false;
    }

    const dateKey = state.selectedDate;
    const db = getDb();
    try {
      if (db) {
        setSyncIndicator('syncing', 'Đang xóa báo cáo...');
        const col = db.collection(getCollectionName());
        const delVal = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldValue && firebase.firestore.FieldValue.delete)
          ? firebase.firestore.FieldValue.delete()
          : { deleted: true, updatedAt: Date.now() };
        await col.doc(CVST_DAY_DOC_PREFIX + dateKey).set({
          date: dateKey,
          updatedAt: Date.now(),
          reportsMap: {
            [reportId]: delVal
          }
        }, { merge: true });
        setSyncIndicator('online', 'Đã đồng bộ realtime');
      }
      const nextMap = Object.assign({}, state.reportsMap);
      delete nextMap[reportId];
      state.reportsMap = nextMap;
      writeDayCache(dateKey, state.reportsMap);
      renderAll();
      showCvstToast('🗑️ Đã xóa báo cáo.', 'info');
      return true;
    } catch (err) {
      console.error('[BaoCaoCvst] deleteReportById failed:', err);
      setSyncIndicator('error', 'Lỗi xóa báo cáo');
      showCvstToast('Không xóa được báo cáo trên Firebase!', 'error');
      return false;
    }
  }

  function isOwnReport(rec) {
    if (!rec || !state.currentStaff) return false;
    if (rec.staffCode && state.currentStaff.code) {
      return String(rec.staffCode).trim() === String(state.currentStaff.code).trim();
    }
    if (rec.staffId && state.currentStaff.id) {
      return String(rec.staffId).trim() === String(state.currentStaff.id).trim();
    }
    return stripVn(rec.staffName) === stripVn(state.currentStaff.name);
  }

  function canModifyReport(rec) {
    if (!rec) return false;
    if (state.isAdmin) return true;
    return isOwnReport(rec);
  }

  // ========================================================================
  // XUẤT ẢNH PNG BÁO CÁO CVST (CANVAS 2D — FONT UTM AVO BOLD) & COPY LINK
  // ========================================================================
  const CVST_CANVAS_FONT = '"UTM Avo", "Be Vietnam Pro", "Montserrat", sans-serif';

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const raw = String(text || '').trim();
    if (!raw) return [];
    const paragraphs = raw.split(/\r?\n/);
    const lines = [];
    paragraphs.forEach((para) => {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) {
        lines.push('');
        return;
      }
      let cur = words[0];
      for (let i = 1; i < words.length; i++) {
        const next = `${cur} ${words[i]}`;
        if (ctx.measureText(next).width <= maxWidth) {
          cur = next;
        } else {
          lines.push(cur);
          cur = words[i];
        }
      }
      lines.push(cur);
    });
    return lines;
  }

  function loadImageFromDataUrl(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof Image === 'undefined') {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  function drawCoverImageRounded(ctx, img, x, y, w, h, r) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.clip();
    if (img && img.width > 0 && img.height > 0) {
      const imgRatio = img.width / img.height;
      const boxRatio = w / h;
      let sx = 0;
      let sy = 0;
      let sw = img.width;
      let sh = img.height;
      if (imgRatio > boxRatio) {
        sw = img.height * boxRatio;
        sx = (img.width - sw) / 2;
      } else {
        sh = img.width / boxRatio;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#64748b';
      ctx.font = `700 13px ${CVST_CANVAS_FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ảnh minh chứng', x + w / 2, y + h / 2);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
    ctx.save();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#cbd5e1';
    ctx.stroke();
    ctx.restore();
  }

  function dataUrlToPngBlob(dataUrl) {
    try {
      const parts = String(dataUrl || '').split(',');
      if (parts.length < 2) return null;
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'image/png';
      const bin = atob(parts[1]);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: mime });
    } catch (e) {
      return null;
    }
  }

  async function renderDailyReportCanvas() {
    if (typeof document === 'undefined') {
      throw new Error('Không hỗ trợ xuất ảnh trong môi trường hiện tại.');
    }

    // 1. Nạp font chuẩn UTM Avo Bold (700) trước khi đo & vẽ
    if (document.fonts && typeof document.fonts.load === 'function') {
      const sample = 'BÁO CÁO CVST CÔNG VIỆC CUỐI NGÀY BP KHO THU NGÂN Đã báo cáo Chưa báo cáo 0123456789%';
      try {
        await Promise.all([
          document.fonts.load('700 16px "UTM Avo"', sample),
          document.fonts.load('700 20px "UTM Avo"', sample),
          document.fonts.load('700 32px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const activeTasks = getActiveTasksForDate(state.selectedDate);
    const reports = reportsMapToArray(state.reportsMap);
    const byTask = new Map();
    const allPhotoIds = [];
    reports.forEach((r) => {
      if (!byTask.has(r.taskId)) byTask.set(r.taskId, []);
      byTask.get(r.taskId).push(r);
      r.photoIds.forEach((pid) => allPhotoIds.push(pid));
    });

    // 2. Tải toàn bộ ảnh minh chứng chưa có trong cache từ Firebase
    const uniquePhotoIds = Array.from(new Set(allPhotoIds));
    await Promise.all(uniquePhotoIds.map((pid) => fetchPhotoFromFirebase(pid)));
    const decodedImages = new Map();
    await Promise.all(uniquePhotoIds.map(async (pid) => {
      const url = state.imageCache.get(pid) || '';
      const img = await loadImageFromDataUrl(url);
      if (img) decodedImages.set(pid, img);
    }));

    // 3. Đo bố cục chính xác trước khi tạo Canvas
    const W = 1400;
    const PAD = 32;
    const CONTENT_W = W - PAD * 2;
    const HERO_H = 148;
    const GROUP_HEAD_H = 62;
    const THUMB_SIZE = 158;
    const THUMB_GAP = 14;
    const MAX_THUMBS_PER_ROW = 6;

    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = W;
    measureCanvas.height = 100;
    const mctx = measureCanvas.getContext('2d');

    const khoTasks = activeTasks.filter((t) => t.group === 'kho');
    const tnTasks = activeTasks.filter((t) => t.group === 'thungan');
    const khoDone = khoTasks.filter((t) => (byTask.get(t.id) || []).length > 0).length;
    const tnDone = tnTasks.filter((t) => (byTask.get(t.id) || []).length > 0).length;
    const totalDone = khoDone + tnDone;
    const totalCount = activeTasks.length;
    const pct = totalCount ? Math.round((totalDone / totalCount) * 100) : 0;

    const groupLayouts = CVST_GROUPS.map((grp) => {
      const grpTasks = activeTasks.filter((t) => t.group === grp.id);
      const grpDone = grpTasks.filter((t) => (byTask.get(t.id) || []).length > 0).length;
      const taskLayouts = grpTasks.map((task, idx) => {
        const list = byTask.get(task.id) || [];
        mctx.font = `700 20px ${CVST_CANVAS_FONT}`;
        const schedBadge = formatScheduleLabel(task.schedule);
        const titleLines = wrapCanvasText(mctx, schedBadge ? `${task.title} (${schedBadge})` : task.title, CONTENT_W - 280);
        const topRowH = Math.max(46, titleLines.length * 28 + 14);

        const repLayouts = list.map((rep) => {
          mctx.font = `700 16px ${CVST_CANVAS_FONT}`;
          const noteLines = rep.note ? wrapCanvasText(mctx, `Ghi chú: ${rep.note}`, CONTENT_W - 120) : [];
          const noteH = noteLines.length ? (noteLines.length * 22 + 18) : 0;
          const thumbRows = Math.max(1, Math.ceil(rep.photoIds.length / MAX_THUMBS_PER_ROW));
          const thumbsH = thumbRows * THUMB_SIZE + (thumbRows - 1) * THUMB_GAP;
          const cardH = 14 + 28 + (noteH ? (noteH + 10) : 0) + 10 + thumbsH + 14;
          return { rep, noteLines, noteH, thumbsH, cardH };
        });

        let totalReportsH = 0;
        if (repLayouts.length) {
          totalReportsH = 12 + repLayouts.reduce((s, r) => s + r.cardH, 0) + (repLayouts.length - 1) * 10;
        }
        const taskH = 16 + topRowH + totalReportsH + 16;
        return { task, idx, list, titleLines, topRowH, repLayouts, taskH };
      });

      const bodyH = taskLayouts.length
        ? (16 + taskLayouts.reduce((s, tl) => s + tl.taskH, 0) + (taskLayouts.length - 1) * 14 + 16)
        : 64;
      return {
        grp,
        grpDone,
        grpTotal: grpTasks.length,
        taskLayouts,
        cardH: GROUP_HEAD_H + bodyH
      };
    });

    const FOOTER_H = 44;
    const totalHeight = PAD + HERO_H + 22 + groupLayouts.reduce((s, g) => s + g.cardH, 0) + (groupLayouts.length - 1) * 20 + FOOTER_H + PAD;

    // 4. Vẽ Canvas sắc nét
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = Math.max(480, Math.round(totalHeight));
    const ctx = canvas.getContext('2d');

    // Nền tổng
    ctx.fillStyle = '#eef5ff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let y = PAD;

    // Banner Hero Điện máy XANH
    const heroGrad = ctx.createLinearGradient(PAD, y, PAD + CONTENT_W, y + HERO_H);
    heroGrad.addColorStop(0, '#003688');
    heroGrad.addColorStop(0.58, '#0066cc');
    heroGrad.addColorStop(1, '#0284c7');
    ctx.save();
    roundRectPath(ctx, PAD, y, CONTENT_W, HERO_H, 22);
    ctx.fillStyle = heroGrad;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();
    ctx.restore();

    // 3 thẻ chỉ số bên phải Banner (tính trước tọa độ để vùng tiêu đề bên trái KHÔNG BAO GIỜ chạm tràn)
    const statBoxW = 174;
    const statBoxH = 88;
    const statGap = 10;
    const statsBlockW = statBoxW * 3 + statGap * 2;
    const statsStartX = PAD + CONTENT_W - 22 - statsBlockW;
    const statsY = y + 30;
    const leftX = PAD + 26;
    const leftMaxW = Math.max(420, statsStartX - leftX - 24);

    // Tiêu đề chính trên Banner (tự co cỡ chữ nếu vượt quá vùng bên trái)
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const titlePrefix = 'BÁO CÁO CVST — CÔNG VIỆC ';
    const titleSuffix = 'CUỐI NGÀY';
    let titleFontSize = 27;
    while (titleFontSize > 19) {
      ctx.font = `700 ${titleFontSize}px ${CVST_CANVAS_FONT}`;
      if (ctx.measureText(titlePrefix + titleSuffix).width <= leftMaxW) break;
      titleFontSize -= 1;
    }
    ctx.font = `700 ${titleFontSize}px ${CVST_CANVAS_FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(titlePrefix, leftX, y + 56);
    const prefixW = ctx.measureText(titlePrefix).width;
    ctx.fillStyle = '#fde047';
    ctx.fillText(titleSuffix, leftX + prefixW, y + 56);

    // Dòng phụ ngày & thời gian xuất (tự co cỡ chữ nếu vượt quá vùng bên trái)
    const exportedHm = formatTimeHm(Date.now());
    const subText = `${getWeekdayLabelVn(state.selectedDate)}, ngày ${formatDateVn(state.selectedDate)}  •  Tổng số lượt báo cáo: ${reports.length}  •  Xuất ảnh lúc ${exportedHm}`;
    let subFontSize = 16.5;
    while (subFontSize > 12.5) {
      ctx.font = `700 ${subFontSize}px ${CVST_CANVAS_FONT}`;
      if (ctx.measureText(subText).width <= leftMaxW) break;
      subFontSize -= 0.5;
    }
    ctx.font = `700 ${subFontSize}px ${CVST_CANVAS_FONT}`;
    ctx.fillStyle = '#dbeafe';
    ctx.fillText(subText, leftX, y + 90);

    // Thanh tiến độ trong Banner (vừa khít cột trái)
    const barX = leftX;
    const barY = y + 111;
    const barW = Math.min(620, leftMaxW);
    const barH = 12;
    roundRectPath(ctx, barX, barY, barW, barH, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fill();
    if (pct > 0) {
      const fillW = Math.max(14, Math.round((barW * pct) / 100));
      const pGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
      pGrad.addColorStop(0, '#fde047');
      pGrad.addColorStop(1, '#4ade80');
      roundRectPath(ctx, barX, barY, fillW, barH, 6);
      ctx.fillStyle = pGrad;
      ctx.fill();
    }

    const statItems = [
      { label: 'TỔNG TIẾN ĐỘ', value: `${totalDone}/${totalCount} (${pct}%)`, color: totalDone === totalCount && totalCount > 0 ? '#86efac' : '#fde047' },
      { label: '1. BP KHO', value: `${khoDone}/${khoTasks.length}`, color: khoDone === khoTasks.length && khoTasks.length > 0 ? '#86efac' : '#ffffff' },
      { label: '2. BP THU NGÂN', value: `${tnDone}/${tnTasks.length}`, color: tnDone === tnTasks.length && tnTasks.length > 0 ? '#86efac' : '#ffffff' }
    ];
    statItems.forEach((st, idx) => {
      const sx = statsStartX + idx * (statBoxW + statGap);
      roundRectPath(ctx, sx, statsY, statBoxW, statBoxH, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.stroke();

      ctx.font = `700 12.5px ${CVST_CANVAS_FONT}`;
      ctx.fillStyle = '#dbeafe';
      ctx.fillText(st.label, sx + 14, statsY + 30);

      let valFontSize = 22;
      while (valFontSize > 16) {
        ctx.font = `700 ${valFontSize}px ${CVST_CANVAS_FONT}`;
        if (ctx.measureText(st.value).width <= statBoxW - 28) break;
        valFontSize -= 1;
      }
      ctx.font = `700 ${valFontSize}px ${CVST_CANVAS_FONT}`;
      ctx.fillStyle = st.color;
      ctx.fillText(st.value, sx + 14, statsY + 66);
    });

    y += HERO_H + 22;

    // 5. Vẽ từng nhóm (1. BP KHO & 2. BP THU NGÂN)
    groupLayouts.forEach((gl) => {
      const cardX = PAD;
      const cardY = y;
      const cardW = CONTENT_W;
      const cardH = gl.cardH;

      // Khung nhóm
      ctx.save();
      roundRectPath(ctx, cardX, cardY, cardW, cardH, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#93c5fd';
      ctx.stroke();
      ctx.restore();

      // Header vàng-xanh của nhóm
      ctx.save();
      roundRectPath(ctx, cardX, cardY, cardW, cardH, 20);
      ctx.clip();
      const headGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
      headGrad.addColorStop(0, '#facc15');
      headGrad.addColorStop(0.5, '#fde047');
      headGrad.addColorStop(1, '#eff6ff');
      ctx.fillStyle = headGrad;
      ctx.fillRect(cardX, cardY, cardW, GROUP_HEAD_H);
      ctx.fillStyle = '#bfdbfe';
      ctx.fillRect(cardX, cardY + GROUP_HEAD_H - 2, cardW, 2);
      ctx.restore();

      // Tên nhóm
      ctx.font = `700 24px ${CVST_CANVAS_FONT}`;
      ctx.fillStyle = '#002b6b';
      ctx.fillText(gl.grp.code, cardX + 24, cardY + 40);

      // Badge tiến độ nhóm
      const allGrpDone = gl.grpTotal > 0 && gl.grpDone === gl.grpTotal;
      const badgeText = allGrpDone ? `HOÀN THÀNH ${gl.grpDone}/${gl.grpTotal}` : `TIẾN ĐỘ ${gl.grpDone}/${gl.grpTotal}`;
      ctx.font = `700 15px ${CVST_CANVAS_FONT}`;
      const badgeW = Math.max(150, ctx.measureText(badgeText).width + 32);
      const badgeX = cardX + cardW - badgeW - 22;
      const badgeY = cardY + 14;
      roundRectPath(ctx, badgeX, badgeY, badgeW, 34, 17);
      ctx.fillStyle = allGrpDone ? '#dcfce7' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = allGrpDone ? '#16a34a' : '#1d4ed8';
      ctx.stroke();
      ctx.fillStyle = allGrpDone ? '#15803d' : '#1d4ed8';
      ctx.textAlign = 'center';
      ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 23);
      ctx.textAlign = 'left';

      // Danh sách hạng mục trong nhóm
      let ty = cardY + GROUP_HEAD_H + 16;
      gl.taskLayouts.forEach((tl) => {
        const tx = cardX + 18;
        const tw = cardW - 36;
        const isDone = tl.list.length > 0;
        const isImp = Boolean(tl.task.important);

        roundRectPath(ctx, tx, ty, tw, tl.taskH, 16);
        if (isDone) {
          ctx.fillStyle = isImp ? '#f4fdf7' : '#f4fdf7';
          ctx.strokeStyle = '#86efac';
        } else if (isImp) {
          ctx.fillStyle = '#fff5f5';
          ctx.strokeStyle = '#ef4444';
        } else {
          ctx.fillStyle = '#f8fbff';
          ctx.strokeStyle = '#dbeafe';
        }
        ctx.fill();
        ctx.lineWidth = isImp && !isDone ? 2.5 : 1.8;
        ctx.stroke();

        // Ô biểu tượng trạng thái (✓ / ! / số thứ tự)
        const iconX = tx + 16;
        const iconY = ty + 16;
        const iconS = 34;
        roundRectPath(ctx, iconX, iconY, iconS, iconS, isImp && !isDone ? 17 : 10);
        ctx.fillStyle = isDone ? '#16a34a' : (isImp ? '#dc2626' : '#cbd5e1');
        ctx.fill();
        ctx.font = `700 20px ${CVST_CANVAS_FONT}`;
        ctx.fillStyle = isDone || isImp ? '#ffffff' : '#334155';
        ctx.textAlign = 'center';
        ctx.fillText(isDone ? '✓' : (isImp ? '!' : String(tl.idx + 1)), iconX + iconS / 2, iconY + 24);
        ctx.textAlign = 'left';

        // Nội dung hạng mục
        ctx.font = `700 20px ${CVST_CANVAS_FONT}`;
        ctx.fillStyle = isImp && !isDone ? '#991b1b' : '#000000';
        const schedBadge = formatScheduleLabel(tl.task.schedule);
        const titleWithSched = schedBadge ? `${tl.task.title} (${schedBadge})` : tl.task.title;
        const finalTitleLines = wrapCanvasText(ctx, titleWithSched, CONTENT_W - 280);
        finalTitleLines.forEach((line, lIdx) => {
          ctx.fillText(line, iconX + iconS + 14, ty + 40 + lIdx * 28);
        });

        // Badge phải của hạng mục
        const stLabel = isDone ? `ĐÃ BÁO CÁO (${tl.list.length})` : (isImp ? 'BẮT BUỘC · CHƯA LÀM' : 'CHƯA BÁO CÁO');
        ctx.font = `700 13.5px ${CVST_CANVAS_FONT}`;
        const stW = Math.max(136, ctx.measureText(stLabel).width + 26);
        const stX = tx + tw - stW - 16;
        const stY = ty + 17;
        roundRectPath(ctx, stX, stY, stW, 30, 15);
        ctx.fillStyle = isDone ? '#dcfce7' : (isImp ? '#dc2626' : '#fef3c7');
        ctx.fill();
        ctx.fillStyle = isDone ? '#15803d' : (isImp ? '#ffffff' : '#92400e');
        ctx.textAlign = 'center';
        ctx.fillText(stLabel, stX + stW / 2, stY + 20);
        ctx.textAlign = 'left';

        // Các lượt báo cáo + ảnh minh chứng thực tế
        if (tl.repLayouts.length) {
          let ry = ty + 16 + tl.topRowH + 12;
          tl.repLayouts.forEach((rl) => {
            const rx = tx + 16;
            const rw = tw - 32;
            roundRectPath(ctx, rx, ry, rw, rl.cardH, 13);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = '#e2e8f0';
            ctx.stroke();

            // Dòng thông tin nhân viên & giờ báo cáo
            const codePart = rl.rep.staffCode ? ` (${rl.rep.staffCode})` : '';
            ctx.font = `700 16px ${CVST_CANVAS_FONT}`;
            ctx.fillStyle = '#0f172a';
            ctx.fillText(`NV: ${rl.rep.staffName}${codePart}`, rx + 16, ry + 32);

            const metaRight = `Lúc ${formatTimeHm(rl.rep.createdAt)}  •  ${rl.rep.photoIds.length} ảnh`;
            ctx.font = `700 14.5px ${CVST_CANVAS_FONT}`;
            ctx.fillStyle = '#0369a1';
            ctx.textAlign = 'right';
            ctx.fillText(metaRight, rx + rw - 16, ry + 32);
            ctx.textAlign = 'left';

            let innerY = ry + 44;

            // Ghi chú (nếu có)
            if (rl.noteLines.length) {
              roundRectPath(ctx, rx + 14, innerY, rw - 28, rl.noteH, 9);
              ctx.fillStyle = '#f8fafc';
              ctx.fill();
              ctx.fillStyle = '#0284c7';
              ctx.fillRect(rx + 14, innerY, 4, rl.noteH);

              ctx.font = `700 15.5px ${CVST_CANVAS_FONT}`;
              ctx.fillStyle = '#1e293b';
              rl.noteLines.forEach((nLine, nIdx) => {
                ctx.fillText(nLine, rx + 28, innerY + 22 + nIdx * 22);
              });
              innerY += rl.noteH + 10;
            }

            // Vẽ ảnh minh chứng thực tế
            rl.rep.photoIds.forEach((pid, pIdx) => {
              const colIdx = pIdx % MAX_THUMBS_PER_ROW;
              const rowIdx = Math.floor(pIdx / MAX_THUMBS_PER_ROW);
              const px = rx + 16 + colIdx * (THUMB_SIZE + THUMB_GAP);
              const py = innerY + rowIdx * (THUMB_SIZE + THUMB_GAP);
              drawCoverImageRounded(ctx, decodedImages.get(pid) || null, px, py, THUMB_SIZE, THUMB_SIZE, 11);
            });

            ry += rl.cardH + 10;
          });
        }

        ty += tl.taskH + 14;
      });

      y += cardH + 20;
    });

    // Chân trang
    ctx.font = `700 14px ${CVST_CANVAS_FONT}`;
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'left';
    ctx.fillText('Hệ thống BÁO CÁO CVST — Công việc cuối ngày BP Kho & BP Thu Ngân', PAD + 6, y + 18);
    ctx.textAlign = 'right';
    ctx.fillText(`Ngày ${formatDateVn(state.selectedDate)} • Đồng bộ realtime`, W - PAD - 6, y + 18);
    ctx.textAlign = 'left';

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((b) => resolve(b || dataUrlToPngBlob(dataUrl)), 'image/png');
      } else {
        resolve(dataUrlToPngBlob(dataUrl));
      }
    });

    return {
      canvas,
      dataUrl,
      blob,
      fileName: `baocaocvst_${state.selectedDate}.png`,
      width: canvas.width,
      height: canvas.height
    };
  }

  async function copyExportedPngToClipboard() {
    const blob = state.exportBlob || dataUrlToPngBlob(state.exportDataUrl);
    if (!blob) {
      state.exportBannerText = 'Chưa có ảnh để sao chép. Vui lòng thử xuất lại.';
      state.exportBannerTone = 'warn';
      renderExportModal();
      return false;
    }
    const canCopy = Boolean(
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    );
    if (!canCopy) {
      state.exportBannerText = 'ℹ️ Trình duyệt không hỗ trợ copy tự động — hãy nhấn giữ (điện thoại) hoặc chuột phải (máy tính) vào ảnh bên dưới rồi chọn "Sao chép ảnh" để dán qua Zalo.';
      state.exportBannerTone = 'warn';
      renderExportModal();
      return false;
    }
    try {
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      state.exportBannerText = '✅ Đã sao chép ảnh thành công! Mở Zalo và bấm Dán (Ctrl+V) để gửi ngay.';
      state.exportBannerTone = 'success';
      renderExportModal();
      showCvstToast('✅ Đã sao chép ảnh báo cáo CVST! Dán vào Zalo ngay.', 'success');
      return true;
    } catch (err) {
      state.exportBannerText = 'ℹ️ Hãy nhấn giữ (điện thoại) hoặc chuột phải (máy tính) vào ảnh bên dưới rồi chọn "Sao chép ảnh", hoặc bấm "Tải ảnh PNG".';
      state.exportBannerTone = 'warn';
      renderExportModal();
      return false;
    }
  }

  function downloadExportedPng() {
    if (!state.exportDataUrl || typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = state.exportDataUrl;
    a.download = state.exportFileName || `baocaocvst_${state.selectedDate}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showCvstToast(`⬇️ Đã tải ảnh ${a.download}`, 'success');
  }

  async function openExportPngFlow() {
    if (state.exportingPng) return null;
    state.exportingPng = true;
    const btn = document.getElementById('cvstBtnExportPng');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⏳ Đang xuất ảnh...';
    }
    try {
      const res = await renderDailyReportCanvas();
      state.exportDataUrl = res.dataUrl;
      state.exportBlob = res.blob;
      state.exportFileName = res.fileName;
      state.exportBannerText = '💡 Bấm "Sao chép ảnh (dán Zalo)" hoặc "Tải ảnh PNG" bên dưới (trên điện thoại có thể nhấn giữ trực tiếp vào ảnh).';
      state.exportBannerTone = 'info';
      state.exportModalOpen = true;
      renderExportModal();
      return res;
    } catch (err) {
      console.error('[BaoCaoCvst] openExportPngFlow error:', err);
      showCvstToast('Không xuất được ảnh báo cáo. Vui lòng thử lại!', 'error');
      return null;
    } finally {
      state.exportingPng = false;
      const liveBtn = document.getElementById('cvstBtnExportPng');
      if (liveBtn) {
        liveBtn.disabled = false;
        liveBtn.textContent = '🖼️ Xuất ảnh';
      }
    }
  }

  function closeExportModal() {
    state.exportModalOpen = false;
    renderExportModal();
  }

  function renderExportModal() {
    const backdrop = document.getElementById('cvstExportModal');
    if (!backdrop) return;
    if (!state.exportModalOpen || !state.exportDataUrl) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = '';
      return;
    }

    const toneCls = state.exportBannerTone === 'success'
      ? ' is-success'
      : (state.exportBannerTone === 'warn' ? ' is-warn' : '');

    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    backdrop.innerHTML = `
      <div class="cvst-modal-card is-wide" style="max-width: 920px;">
        <div class="cvst-modal-head">
          <h3 class="cvst-modal-title">🖼️ Ảnh Báo Cáo CVST — Ngày ${escapeHtml(formatDateVn(state.selectedDate))}</h3>
          <button type="button" class="cvst-modal-close" id="cvstExpCloseBtn" aria-label="Đóng">&times;</button>
        </div>
        <div class="cvst-modal-body">
          <div class="cvst-export-banner${toneCls}" role="status">${escapeHtml(state.exportBannerText)}</div>
          <div class="cvst-export-stage">
            <img class="cvst-export-preview-img" src="${state.exportDataUrl}" alt="Ảnh báo cáo CVST ngày ${escapeHtml(formatDateVn(state.selectedDate))}">
          </div>
        </div>
        <div class="cvst-modal-foot">
          <button type="button" class="cvst-btn" id="cvstExpDownloadBtn">⬇️ Tải ảnh PNG</button>
          <button type="button" class="cvst-btn cvst-btn-primary" id="cvstExpCopyBtn">📋 Sao chép ảnh (dán Zalo)</button>
          <button type="button" class="cvst-btn" id="cvstExpDoneBtn">Đóng</button>
        </div>
      </div>
    `;

    document.getElementById('cvstExpCloseBtn')?.addEventListener('click', closeExportModal);
    document.getElementById('cvstExpDoneBtn')?.addEventListener('click', closeExportModal);
    document.getElementById('cvstExpCopyBtn')?.addEventListener('click', copyExportedPngToClipboard);
    document.getElementById('cvstExpDownloadBtn')?.addEventListener('click', downloadExportedPng);
    backdrop.onclick = (ev) => {
      if (ev.target === backdrop) closeExportModal();
    };
  }

  function buildZaloSummaryText() {
    const activeTasks = getActiveTasksForDate(state.selectedDate);
    const reports = reportsMapToArray(state.reportsMap);
    const byTask = new Map();
    reports.forEach((r) => {
      if (!byTask.has(r.taskId)) byTask.set(r.taskId, []);
      byTask.get(r.taskId).push(r);
    });

    let doneTotal = 0;
    const lines = [];
    lines.push(`📋 BÁO CÁO CVST — CÔNG VIỆC CUỐI NGÀY (${formatDateVn(state.selectedDate)})`);

    CVST_GROUPS.forEach((grp) => {
      const grpTasks = activeTasks.filter((t) => t.group === grp.id);
      const grpDone = grpTasks.filter((t) => (byTask.get(t.id) || []).length > 0).length;
      doneTotal += grpDone;
      lines.push('');
      lines.push(`🔹 ${grp.code} (${grpDone}/${grpTasks.length})`);
      grpTasks.forEach((task, idx) => {
        const list = byTask.get(task.id) || [];
        if (list.length > 0) {
          const summaryReporters = list.map((r) => {
            const notePart = r.note ? ` — Ghi chú: ${r.note}` : '';
            return `${r.staffName} (${formatTimeHm(r.createdAt)}, ${r.photoIds.length} ảnh${notePart})`;
          }).join('; ');
          lines.push(`  ✅ ${idx + 1}. ${task.title}`);
          lines.push(`     ↳ ${summaryReporters}`);
        } else {
          const warnMark = task.important ? '❗' : '⏳';
          lines.push(`  ${warnMark} ${idx + 1}. ${task.title} — CHƯA BÁO CÁO`);
        }
      });
    });

    const pct = activeTasks.length ? Math.round((doneTotal / activeTasks.length) * 100) : 0;
    lines.splice(1, 0, `Tiến độ: ${doneTotal}/${activeTasks.length} hạng mục (${pct}%)`);
    return lines.join('\n');
  }

  function copyTextToClipboard(text, okMsg) {
    const onDone = () => showCvstToast(okMsg, 'success');
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone).catch(() => {
        fallbackCopy(text);
        onDone();
      });
    } else {
      fallbackCopy(text);
      onDone();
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

  function getDirectShareLink() {
    if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
      const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH)
        ? window.__PHANCA_APP_ROOT_PATH
        : '/phanca/';
      return `${window.location.origin}${rootPath}baocaocvst/`;
    }
    return 'https://leevu221-lang.github.io/phanca/baocaocvst/';
  }

  // ========================================================================
  // OPEN MODALS & LIGHTBOX
  // ========================================================================
  async function openReportModal(taskId, editReportId = '') {
    if (!state.currentStaff) {
      showCvstToast('Vui lòng chọn tên nhân viên trước!', 'error');
      return false;
    }
    if (editReportId && state.reportsMap[editReportId]) {
      const targetRec = state.reportsMap[editReportId];
      if (!canModifyReport(targetRec)) {
        showCvstToast('⛔ Chỉ người báo cáo hoặc tài khoản Quản trị mới có quyền sửa báo cáo này!', 'error');
        return false;
      }
    }
    state.reportModalTaskId = taskId;
    state.reportModalEditId = editReportId || '';
    state.reportDraftError = '';
    state.reportSubmitting = false;

    if (editReportId && state.reportsMap[editReportId]) {
      const rec = state.reportsMap[editReportId];
      state.reportDraftNote = rec.note || '';
      state.reportDraftPhotos = rec.photoIds.map((pid) => ({
        photoId: pid,
        dataUrl: state.imageCache.get(pid) || '',
        isExisting: true,
        sizeBytes: 0
      }));
      state.reportModalOpen = true;
      renderReportModal();
      // Nạp ảnh nào chưa có trong cache
      for (let i = 0; i < state.reportDraftPhotos.length; i++) {
        const ph = state.reportDraftPhotos[i];
        if (!ph.dataUrl) {
          const url = await fetchPhotoFromFirebase(ph.photoId);
          if (url) {
            ph.dataUrl = url;
            if (state.reportModalOpen) renderReportModal();
          }
        }
      }
    } else {
      state.reportDraftNote = '';
      state.reportDraftPhotos = [];
      state.reportModalOpen = true;
      renderReportModal();
    }
  }

  function closeReportModal() {
    if (state.reportSubmitting) return;
    state.reportModalOpen = false;
    state.reportDraftError = '';
    renderReportModal();
  }

  function openLightbox(reportId, startIdx = 0) {
    const rec = state.reportsMap[reportId];
    if (!rec || !rec.photoIds.length) return;
    const task = state.tasks.find((t) => t.id === rec.taskId);
    const captionBase = `${task ? task.title : 'Báo cáo CVST'} · ${rec.staffName} (${formatTimeHm(rec.createdAt)})`;
    state.lightboxItems = rec.photoIds.map((pid, idx) => ({
      photoId: pid,
      dataUrl: state.imageCache.get(pid) || '',
      caption: `${captionBase} · Ảnh ${idx + 1}/${rec.photoIds.length}`
    }));
    state.lightboxIndex = Math.max(0, Math.min(startIdx, state.lightboxItems.length - 1));
    state.lightboxOpen = true;
    renderLightbox();
    const active = state.lightboxItems[state.lightboxIndex];
    if (active && !active.dataUrl) {
      fetchPhotoFromFirebase(active.photoId);
    }
  }

  function closeLightbox() {
    state.lightboxOpen = false;
    renderLightbox();
  }

  function openAdminFlow() {
    if (state.isAdmin) {
      state.adminModalOpen = true;
      renderAdminModal();
      return;
    }
    state.pinPurpose = 'admin_panel';
    state.pendingAdminStaff = null;
    state.pinError = '';
    state.pinModalOpen = true;
    renderPinModal();
  }

  // ========================================================================
  // RENDERING
  // ========================================================================
  function ensureDomScaffold() {
    rootHostEl = document.getElementById('sectionBaoCaoCvst');
    if (!rootHostEl) return null;
    if (!rootHostEl.querySelector('#cvstAppShell')) {
      rootHostEl.innerHTML = `
        <div class="cvst-wrap" id="cvstAppShell">
          <div id="cvstMainView"></div>
          <input type="file" id="cvstInputCamera" accept="image/*" capture="environment" style="display:none;">
          <input type="file" id="cvstInputGallery" accept="image/*" multiple style="display:none;">
        </div>
        <div class="cvst-modal-backdrop" id="cvstReportModal" role="dialog" aria-modal="true" aria-hidden="true"></div>
        <div class="cvst-modal-backdrop" id="cvstExportModal" role="dialog" aria-modal="true" aria-hidden="true"></div>
        <div class="cvst-modal-backdrop" id="cvstPinModal" role="dialog" aria-modal="true" aria-hidden="true"></div>
        <div class="cvst-modal-backdrop" id="cvstAdminModal" role="dialog" aria-modal="true" aria-hidden="true"></div>
        <div class="cvst-lightbox" id="cvstLightbox" role="dialog" aria-modal="true" aria-hidden="true"></div>
      `;
      const camInput = document.getElementById('cvstInputCamera');
      const galInput = document.getElementById('cvstInputGallery');
      if (camInput) {
        camInput.addEventListener('change', (ev) => {
          if (state.reportModalOpen && ev.target.files && ev.target.files.length) {
            handleAddDraftFiles(ev.target.files);
          }
          ev.target.value = '';
        });
      }
      if (galInput) {
        galInput.addEventListener('change', (ev) => {
          if (state.reportModalOpen && ev.target.files && ev.target.files.length) {
            handleAddDraftFiles(ev.target.files);
          }
          ev.target.value = '';
        });
      }
    }
    return rootHostEl;
  }

  function renderAll(options = {}) {
    if (!ensureDomScaffold()) return;
    const mainView = document.getElementById('cvstMainView');
    if (!mainView) return;

    if (!state.currentStaff) {
      mainView.innerHTML = renderLoginScreenHtml();
      bindLoginScreenEvents();
    } else {
      mainView.innerHTML = renderWorkspaceHtml();
      bindWorkspaceEvents();
      setSyncIndicator(state.syncStatus, state.syncMessage);
      prefetchVisiblePhotos();
    }
    // Không vẽ lại modal đang mở khi đồng bộ realtime nền (tránh mất focus gõ ghi chú / gián đoạn camera)
    if (!state.reportModalOpen || options.forceModals) renderReportModal();
    if (!state.exportModalOpen || options.forceModals) renderExportModal();
    if (!state.pinModalOpen || options.forceModals) renderPinModal();
    if (!state.adminModalOpen || options.forceModals) renderAdminModal();
    if (!state.lightboxOpen || options.forceModals) renderLightbox();
  }

  function renderLoginScreenHtml() {
    const q = stripVn(state.loginSearch);
    const filtered = state.staffList.filter((st) => {
      if (!q) return true;
      return stripVn(st.name).includes(q) || stripVn(st.code).includes(q) || stripVn(st.role).includes(q);
    });

    const last = state.lastStaff;
    const lastBoxHtml = last ? `
      <div class="cvst-last-staff-box">
        <div class="cvst-last-staff-info">
          <div class="cvst-avatar">${escapeHtml(getInitials(last.name))}</div>
          <div>
            <div class="cvst-last-staff-label">Đăng nhập gần nhất trên máy này</div>
            <div class="cvst-last-staff-name">${escapeHtml(last.name)}${last.code ? ` · ${escapeHtml(last.code)}` : ''}</div>
          </div>
        </div>
        <button type="button" class="cvst-btn cvst-btn-primary" id="cvstBtnQuickContinue">
          Tiếp tục với tên này →
        </button>
      </div>
    ` : '';

    const rowsHtml = filtered.length ? filtered.map((st, idx) => {
      const isRecent = last && stripVn(last.name) === stripVn(st.name);
      const isAdmAcc = isAdminStaffAccount(st);
      return `
        <button type="button" class="cvst-staff-row${isRecent ? ' is-recent' : ''}" data-cvst-pick-staff="${escapeHtml(st.id)}">
          <span class="cvst-staff-row-left">
            <span class="cvst-staff-row-idx">${idx + 1}.</span>
            <span class="cvst-staff-row-name">${escapeHtml(st.name)}</span>
          </span>
          <span class="cvst-staff-row-right">
            ${isAdmAcc ? '<span class="cvst-staff-admin-tag">👑 Quản trị</span>' : ''}
            ${isRecent ? '<span class="cvst-staff-recent-tag">Gần nhất</span>' : ''}
            ${st.code ? `<span class="cvst-staff-code-pill">${escapeHtml(st.code)}</span>` : ''}
            <span class="cvst-staff-row-arrow" aria-hidden="true">›</span>
          </span>
        </button>
      `;
    }).join('') : `
      <div class="cvst-empty-state" style="border:0;border-radius:0;">
        Không tìm thấy nhân viên khớp từ khóa "${escapeHtml(state.loginSearch)}". Bạn có thể nhập tên trực tiếp ở ô bên dưới.
      </div>
    `;

    const countLabel = q
      ? `Kết quả tìm kiếm: ${filtered.length}/${state.staffList.length} nhân viên`
      : `Danh sách nhân viên (${state.staffList.length})`;

    return `
      <section class="cvst-login-card" aria-label="Chọn nhân viên đăng nhập BÁO CÁO CVST">
        <div class="cvst-login-hero">
          <div class="cvst-login-pill">📋 ĐIỆN MÁY XANH · CÔNG VIỆC CUỐI NGÀY</div>
          <h2 class="cvst-login-title">BÁO CÁO <span>CVST</span></h2>
          <p class="cvst-login-sub">Chọn tên của bạn trong danh sách bên dưới để đăng nhập và chụp ảnh báo cáo công việc cuối ngày.</p>
        </div>

        <div class="cvst-login-body">
          ${lastBoxHtml}

          <div class="cvst-login-search-row">
            <div class="cvst-search-box">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2.2"></circle>
                <path d="M20 20L16.5 16.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"></path>
              </svg>
              <input type="search" id="cvstLoginSearchInput" class="cvst-input"
                placeholder="Tìm nhanh tên nhân viên hoặc mã NV..." value="${escapeHtml(state.loginSearch)}">
            </div>
            <button type="button" class="cvst-btn${state.isAdmin ? ' cvst-btn-admin-on' : ''}" id="cvstBtnOpenAdminLogin" title="Quản trị danh sách nhân viên &amp; công việc">
              ⚙️ Quản trị
            </button>
          </div>

          <div class="cvst-staff-list-wrap">
            <div class="cvst-staff-list-head">
              <span id="cvstStaffListCount">${escapeHtml(countLabel)}</span>
              <span>Chạm tên để vào</span>
            </div>
            <div class="cvst-staff-list" id="cvstStaffPickerList" role="list">
              ${rowsHtml}
            </div>
          </div>

          <div class="cvst-login-foot">
            <form class="cvst-custom-name-form" id="cvstCustomStaffForm">
              <input type="text" id="cvstCustomStaffInput" class="cvst-input"
                placeholder="Không thấy tên? Nhập họ tên của bạn để đăng nhập nhanh...">
              <button type="submit" class="cvst-btn cvst-btn-yellow">Đăng nhập</button>
            </form>
          </div>
        </div>
      </section>
    `;
  }

  function bindLoginScreenEvents() {
    const quickBtn = document.getElementById('cvstBtnQuickContinue');
    if (quickBtn && state.lastStaff) {
      quickBtn.addEventListener('click', () => requestStaffLogin(state.lastStaff));
    }

    const searchInput = document.getElementById('cvstLoginSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (ev) => {
        state.loginSearch = ev.target.value || '';
        const listEl = document.getElementById('cvstStaffPickerList');
        const countEl = document.getElementById('cvstStaffListCount');
        if (listEl) {
          const temp = document.createElement('div');
          temp.innerHTML = renderLoginScreenHtml();
          const newList = temp.querySelector('#cvstStaffPickerList');
          const newCount = temp.querySelector('#cvstStaffListCount');
          if (newList) {
            listEl.innerHTML = newList.innerHTML;
            bindStaffCardClicks();
          }
          if (countEl && newCount) {
            countEl.textContent = newCount.textContent;
          }
        }
      });
    }

    const adminBtn = document.getElementById('cvstBtnOpenAdminLogin');
    if (adminBtn) {
      adminBtn.addEventListener('click', () => openAdminFlow());
    }

    const customForm = document.getElementById('cvstCustomStaffForm');
    if (customForm) {
      customForm.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const inp = document.getElementById('cvstCustomStaffInput');
        const name = inp ? String(inp.value || '').trim() : '';
        if (!name || name.length < 2) {
          showCvstToast('Vui lòng nhập đầy đủ họ tên của bạn!', 'error');
          if (inp) inp.focus();
          return;
        }
        setLoggedInStaff({
          id: genId('guest'),
          code: '',
          name,
          role: 'NV siêu thị'
        });
      });
    }

    bindStaffCardClicks();
  }

  function bindStaffCardClicks() {
    const cards = document.querySelectorAll('[data-cvst-pick-staff]');
    cards.forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-cvst-pick-staff');
        const staff = state.staffList.find((s) => s.id === sid);
        if (staff) requestStaffLogin(staff);
      });
    });
  }

  function renderWorkspaceHtml() {
    const staff = state.currentStaff;
    const activeTasks = getActiveTasksForDate(state.selectedDate);
    const reports = reportsMapToArray(state.reportsMap);
    const byTask = new Map();
    reports.forEach((r) => {
      if (!byTask.has(r.taskId)) byTask.set(r.taskId, []);
      byTask.get(r.taskId).push(r);
    });

    const khoTasks = activeTasks.filter((t) => t.group === 'kho');
    const tnTasks = activeTasks.filter((t) => t.group === 'thungan');
    const khoDone = khoTasks.filter((t) => (byTask.get(t.id) || []).length > 0).length;
    const tnDone = tnTasks.filter((t) => (byTask.get(t.id) || []).length > 0).length;
    const totalDone = khoDone + tnDone;
    const totalCount = activeTasks.length;
    const pct = totalCount ? Math.round((totalDone / totalCount) * 100) : 0;
    const isToday = state.selectedDate === getTodayIso();

    const filters = [
      { id: 'all', label: `Tất cả (${totalCount})` },
      { id: 'kho', label: `📦 BP KHO (${khoDone}/${khoTasks.length})` },
      { id: 'thungan', label: `🧾 BP THU NGÂN (${tnDone}/${tnTasks.length})` },
      { id: 'pending', label: `⏳ Chưa báo cáo (${totalCount - totalDone})` },
      { id: 'done', label: `✅ Đã báo cáo (${totalDone})` },
      { id: 'mine', label: `👤 Của tôi` }
    ];

    const groupBlocksHtml = CVST_GROUPS.map((grp) => {
      if (state.filter === 'kho' && grp.id !== 'kho') return '';
      if (state.filter === 'thungan' && grp.id !== 'thungan') return '';

      const grpTasksAll = activeTasks.filter((t) => t.group === grp.id);
      const grpDoneCount = grpTasksAll.filter((t) => (byTask.get(t.id) || []).length > 0).length;
      const visibleTasks = grpTasksAll.filter((t) => {
        const list = byTask.get(t.id) || [];
        if (state.filter === 'done') return list.length > 0;
        if (state.filter === 'pending') return list.length === 0;
        if (state.filter === 'mine') {
          return list.some((r) => stripVn(r.staffName) === stripVn(staff.name));
        }
        return true;
      });

      if (!visibleTasks.length) return '';

      const tasksHtml = visibleTasks.map((task, idx) => {
        const taskReports = byTask.get(task.id) || [];
        const isDone = taskReports.length > 0;
        const statusIconClass = isDone
          ? 'is-done'
          : (task.important ? 'is-important-pending' : 'is-pending');
        const statusSymbol = isDone ? '✓' : (task.important ? '!' : String(idx + 1));
        const schedLabel = formatScheduleLabel(task.schedule);

        const reportsHtml = taskReports.length ? `
          <div class="cvst-reports-list">
            ${taskReports.map((rep) => {
              const isMine = isOwnReport(rep);
              const canEdit = canModifyReport(rep);
              const thumbsHtml = rep.photoIds.map((pid, pIdx) => {
                const cached = state.imageCache.get(pid);
                return `
                  <button type="button" class="cvst-thumb-btn"
                    data-cvst-open-lightbox="${escapeHtml(rep.id)}"
                    data-cvst-photo-idx="${pIdx}"
                    data-cvst-photo-id="${escapeHtml(pid)}"
                    title="Nhấn để phóng to ảnh báo cáo">
                    ${cached
                      ? `<img class="cvst-thumb-img" src="${cached}" alt="Ảnh báo cáo CVST">`
                      : `<span class="cvst-thumb-loading">Đang tải ảnh...</span>`}
                  </button>
                `;
              }).join('');

              return `
                <div class="cvst-report-entry${isMine ? ' is-mine' : ''}">
                  <div class="cvst-report-meta">
                    <div class="cvst-report-author">
                      <span>👤 ${escapeHtml(rep.staffName)}${rep.staffCode ? ` (${escapeHtml(rep.staffCode)})` : ''}</span>
                      <span class="cvst-report-time">🕒 ${escapeHtml(formatTimeHm(rep.createdAt))}</span>
                    </div>
                    ${canEdit ? `
                      <div class="cvst-report-entry-actions">
                        <button type="button" class="cvst-btn cvst-btn-sm" data-cvst-edit-report="${escapeHtml(rep.id)}" data-cvst-task-id="${escapeHtml(task.id)}">✏️ Sửa</button>
                        <button type="button" class="cvst-btn cvst-btn-sm cvst-btn-danger" data-cvst-del-report="${escapeHtml(rep.id)}">🗑️ Xóa</button>
                      </div>
                    ` : ''}
                  </div>
                  ${rep.note ? `<p class="cvst-report-note">📝 ${escapeHtml(rep.note)}</p>` : ''}
                  <div class="cvst-thumbs-row">${thumbsHtml}</div>
                </div>
              `;
            }).join('')}
          </div>
        ` : '';

        return `
          <article class="cvst-task-item${isDone ? ' is-done' : ''}${task.important ? ' is-important' : ''}">
            <div class="cvst-task-top">
              <div class="cvst-task-main">
                <div class="cvst-task-status-icon ${statusIconClass}" aria-hidden="true">${statusSymbol}</div>
                <div class="cvst-task-title-block">
                  <h4 class="cvst-task-title">${escapeHtml(task.title)}</h4>
                  <div class="cvst-task-badges">
                    ${task.important ? '<span class="cvst-tag cvst-tag-important">❗ BẮT BUỘC ĐỒNG KIỂM</span>' : ''}
                    ${schedLabel ? `<span class="cvst-tag cvst-tag-schedule">📅 ${escapeHtml(schedLabel)}</span>` : ''}
                    ${isDone
                      ? `<span class="cvst-tag cvst-tag-done">✅ Đã báo cáo (${taskReports.length} lượt)</span>`
                      : '<span class="cvst-tag cvst-tag-pending">⏳ Chưa báo cáo</span>'}
                    <span class="cvst-tag cvst-tag-photo">📷 Ảnh bắt buộc</span>
                  </div>
                </div>
              </div>
              <div class="cvst-task-actions">
                <button type="button" class="cvst-btn ${isDone ? 'cvst-btn-sm' : 'cvst-btn-camera'}"
                  data-cvst-report-task="${escapeHtml(task.id)}">
                  ${isDone ? '📷 Báo cáo thêm' : '📷 Chụp ảnh báo cáo'}
                </button>
              </div>
            </div>
            ${reportsHtml}
          </article>
        `;
      }).join('');

      const allGroupDone = grpTasksAll.length > 0 && grpDoneCount === grpTasksAll.length;
      return `
        <section class="cvst-group-card">
          <div class="cvst-group-head">
            <div class="cvst-group-title-wrap">
              <div class="cvst-group-icon" aria-hidden="true">${grp.iconSvg}</div>
              <h3 class="cvst-group-title">${escapeHtml(grp.code)}</h3>
            </div>
            <span class="cvst-group-badge${allGroupDone ? ' is-all-done' : ''}">
              ${allGroupDone ? '✅ Hoàn thành ' : 'Tiến độ '}${grpDoneCount}/${grpTasksAll.length}
            </span>
          </div>
          <div class="cvst-task-list">
            ${tasksHtml}
          </div>
        </section>
      `;
    }).join('');

    const emptyNotice = !groupBlocksHtml.trim() ? `
      <div class="cvst-empty-state">
        Không có hạng mục nào phù hợp bộ lọc hiện tại cho ngày ${escapeHtml(formatDateVn(state.selectedDate))}.
      </div>
    ` : '';

    return `
      <!-- Thanh nhân viên đang đăng nhập & công cụ nhanh -->
      <div class="cvst-topbar">
        <div class="cvst-user-cluster">
          <div class="cvst-avatar">${escapeHtml(getInitials(staff.name))}</div>
          <div>
            <div class="cvst-user-name">
              ${escapeHtml(staff.name)}${staff.code ? ` · ${escapeHtml(staff.code)}` : ''}
              ${state.isAdmin ? ' <span class="cvst-staff-admin-tag">👑 Quản trị (All quyền)</span>' : ''}
            </div>
            <div class="cvst-sync-meta">
              <span class="cvst-sync-dot" id="cvstSyncDot" aria-hidden="true"></span>
              <span id="cvstSyncText">${escapeHtml(state.syncMessage)}</span>
            </div>
          </div>
        </div>
        <div class="cvst-topbar-actions">
          <button type="button" class="cvst-btn cvst-btn-sm" id="cvstBtnSwitchStaff">🔄 Đổi nhân viên</button>
          <button type="button" class="cvst-btn cvst-btn-sm cvst-btn-yellow" id="cvstBtnExportPng">🖼️ Xuất ảnh</button>
          <button type="button" class="cvst-btn cvst-btn-sm" id="cvstBtnCopyLink">🔗 Copy link</button>
          <button type="button" class="cvst-btn cvst-btn-sm${state.isAdmin ? ' cvst-btn-admin-on' : ''}" id="cvstBtnOpenAdmin">
            ${state.isAdmin ? '🔓 Quản trị' : '⚙️ Quản trị'}
          </button>
        </div>
      </div>

      <!-- Banner tổng quan Công Việc Cuối Ngày -->
      <div class="cvst-hero-banner">
        <div class="cvst-hero-top">
          <div class="cvst-hero-brand">
            <div class="cvst-hero-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <rect x="4" y="5" width="16" height="16" rx="3" stroke="currentColor" stroke-width="2.2"/>
                <path d="M8 3V7M16 3V7M8 13L11 16L16.5 10.5" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>
            <div>
              <h2 class="cvst-hero-title">CÔNG VIỆC <span>CUỐI NGÀY</span></h2>
              <div class="cvst-hero-sub">${escapeHtml(getWeekdayLabelVn(state.selectedDate))}, ngày ${escapeHtml(formatDateVn(state.selectedDate))}${isToday ? ' (Hôm nay)' : ''} · Chụp ảnh báo cáo bắt buộc</div>
            </div>
          </div>

          <div class="cvst-date-bar">
            <button type="button" class="cvst-date-nav-btn" id="cvstBtnPrevDate" title="Ngày trước">‹</button>
            <input type="date" id="cvstDateInput" class="cvst-date-input" value="${escapeHtml(state.selectedDate)}">
            <button type="button" class="cvst-date-nav-btn" id="cvstBtnNextDate" title="Ngày tiếp theo">›</button>
            ${!isToday ? '<button type="button" class="cvst-date-today-btn" id="cvstBtnToday">Hôm nay</button>' : ''}
          </div>
        </div>

        <div class="cvst-hero-stats">
          <div class="cvst-stat-card">
            <div class="cvst-stat-label">Tổng tiến độ</div>
            <div class="cvst-stat-value">
              <span class="${totalDone === totalCount && totalCount > 0 ? 'is-done' : 'is-warn'}">${totalDone}/${totalCount}</span>
              <span style="font-size:13px;">(${pct}%)</span>
            </div>
          </div>
          <div class="cvst-stat-card">
            <div class="cvst-stat-label">1. BP KHO</div>
            <div class="cvst-stat-value">
              <span class="${khoDone === khoTasks.length && khoTasks.length > 0 ? 'is-done' : ''}">${khoDone}/${khoTasks.length}</span>
            </div>
          </div>
          <div class="cvst-stat-card">
            <div class="cvst-stat-label">2. BP THU NGÂN</div>
            <div class="cvst-stat-value">
              <span class="${tnDone === tnTasks.length && tnTasks.length > 0 ? 'is-done' : ''}">${tnDone}/${tnTasks.length}</span>
            </div>
          </div>
        </div>

        <div class="cvst-progress-track" aria-label="Tiến độ hoàn thành công việc cuối ngày">
          <div class="cvst-progress-fill" style="width: ${pct}%;"></div>
        </div>
      </div>

      <!-- Bộ lọc nhanh -->
      <div class="cvst-filter-row">
        <div class="cvst-filter-pills" role="tablist">
          ${filters.map((f) => `
            <button type="button" class="cvst-pill${state.filter === f.id ? ' is-active' : ''}" data-cvst-filter="${f.id}">
              ${escapeHtml(f.label)}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Các nhóm công việc -->
      ${groupBlocksHtml || emptyNotice}
    `;
  }

  function bindWorkspaceEvents() {
    const switchBtn = document.getElementById('cvstBtnSwitchStaff');
    if (switchBtn) switchBtn.addEventListener('click', () => logoutCurrentStaff());

    const exportPngBtn = document.getElementById('cvstBtnExportPng');
    if (exportPngBtn) {
      exportPngBtn.addEventListener('click', () => {
        openExportPngFlow();
      });
    }

    const copyLinkBtn = document.getElementById('cvstBtnCopyLink');
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener('click', () => {
        const url = getDirectShareLink();
        copyTextToClipboard(url, `🔗 Đã sao chép link BÁO CÁO CVST: ${url}`);
      });
    }

    const adminBtn = document.getElementById('cvstBtnOpenAdmin');
    if (adminBtn) adminBtn.addEventListener('click', () => openAdminFlow());

    const prevDate = document.getElementById('cvstBtnPrevDate');
    const nextDate = document.getElementById('cvstBtnNextDate');
    const todayBtn = document.getElementById('cvstBtnToday');
    const dateInput = document.getElementById('cvstDateInput');

    if (prevDate) prevDate.addEventListener('click', () => changeSelectedDate(shiftIsoDate(state.selectedDate, -1)));
    if (nextDate) nextDate.addEventListener('click', () => changeSelectedDate(shiftIsoDate(state.selectedDate, 1)));
    if (todayBtn) todayBtn.addEventListener('click', () => changeSelectedDate(getTodayIso()));
    if (dateInput) {
      dateInput.addEventListener('change', (ev) => {
        const v = String(ev.target.value || '').trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) changeSelectedDate(v);
      });
    }

    document.querySelectorAll('[data-cvst-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filter = btn.getAttribute('data-cvst-filter') || 'all';
        renderAll();
      });
    });

    document.querySelectorAll('[data-cvst-report-task]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openReportModal(btn.getAttribute('data-cvst-report-task'));
      });
    });

    document.querySelectorAll('[data-cvst-edit-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openReportModal(btn.getAttribute('data-cvst-task-id'), btn.getAttribute('data-cvst-edit-report'));
      });
    });

    document.querySelectorAll('[data-cvst-del-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        deleteReportById(btn.getAttribute('data-cvst-del-report'));
      });
    });

    document.querySelectorAll('[data-cvst-open-lightbox]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const repId = btn.getAttribute('data-cvst-open-lightbox');
        const idx = Number(btn.getAttribute('data-cvst-photo-idx')) || 0;
        openLightbox(repId, idx);
      });
    });
  }

  function changeSelectedDate(nextIsoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nextIsoDate)) return;
    state.selectedDate = nextIsoDate;
    subscribeDayDoc(nextIsoDate, true);
  }

  // ========================================================================
  // RENDER MODAL BÁO CÁO (CHỤP ẢNH BẮT BUỘC + GHI CHÚ KHÔNG BẮT BUỘC)
  // ========================================================================
  function renderReportModal() {
    const backdrop = document.getElementById('cvstReportModal');
    if (!backdrop) return;
    if (!state.reportModalOpen) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = '';
      return;
    }

    const task = state.tasks.find((t) => t.id === state.reportModalTaskId);
    const grp = CVST_GROUPS.find((g) => g.id === (task ? task.group : 'kho')) || CVST_GROUPS[0];
    const staff = state.currentStaff || { name: '' };
    const isEdit = Boolean(state.reportModalEditId);
    const hasPhotoError = Boolean(state.reportDraftError && state.reportDraftPhotos.length === 0);

    const draftPhotosHtml = state.reportDraftPhotos.length ? `
      <div class="cvst-draft-photos">
        ${state.reportDraftPhotos.map((ph, idx) => {
          const kb = ph.sizeBytes ? `${Math.round(ph.sizeBytes / 1024)} KB` : 'Đã lưu';
          return `
            <div class="cvst-draft-photo-card">
              ${ph.dataUrl
                ? `<img src="${ph.dataUrl}" alt="Ảnh báo cáo ${idx + 1}">`
                : `<div class="cvst-thumb-loading">Đang tải ảnh...</div>`}
              <button type="button" class="cvst-draft-photo-remove" data-cvst-rm-draft-photo="${idx}" title="Bỏ ảnh này">&times;</button>
              <span class="cvst-draft-photo-size">${escapeHtml(kb)}</span>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    backdrop.innerHTML = `
      <div class="cvst-modal-card">
        <div class="cvst-modal-head">
          <h3 class="cvst-modal-title">${isEdit ? '✏️ Cập nhật báo cáo CVST' : '📷 Chụp ảnh báo cáo CVST'}</h3>
          <button type="button" class="cvst-modal-close" id="cvstRepCloseBtn" aria-label="Đóng">&times;</button>
        </div>
        <div class="cvst-modal-body">
          <div class="cvst-task-preview-box">
            <div class="cvst-task-preview-group">${escapeHtml(grp.code)} · Ngày ${escapeHtml(formatDateVn(state.selectedDate))}</div>
            <div class="cvst-task-preview-title">${escapeHtml(task ? task.title : '')}</div>
            <div class="cvst-task-preview-staff">👤 Người báo cáo: <strong>${escapeHtml(staff.name)}</strong>${staff.code ? ` (${escapeHtml(staff.code)})` : ''}</div>
          </div>

          <div class="cvst-form-err${state.reportDraftError ? ' is-show' : ''}" id="cvstRepErrBox" role="alert">
            ${escapeHtml(state.reportDraftError)}
          </div>

          <div class="cvst-field">
            <label class="cvst-label">
              <span>1. Ảnh báo cáo (${state.reportDraftPhotos.length}/${CVST_MAX_PHOTOS_PER_REPORT})</span>
              <span class="cvst-req-badge">* Bắt buộc</span>
            </label>
            <div class="cvst-photo-box${hasPhotoError ? ' is-error' : ''}">
              <div class="cvst-photo-btn-row">
                <button type="button" class="cvst-btn cvst-btn-camera" id="cvstBtnTakeCamera" ${state.reportSubmitting ? 'disabled' : ''}>
                  📷 Chụp ảnh ngay
                </button>
                <button type="button" class="cvst-btn" id="cvstBtnPickGallery" ${state.reportSubmitting ? 'disabled' : ''}>
                  🖼️ Chọn ảnh từ máy
                </button>
              </div>
              <p class="cvst-photo-hint">Bắt buộc đính kèm tối thiểu 1 ảnh minh chứng (có thể dán ảnh Ctrl+V trên máy tính).</p>
              ${draftPhotosHtml}
            </div>
          </div>

          <div class="cvst-field" style="margin-bottom:0;">
            <label class="cvst-label" for="cvstRepNoteInput">
              <span>2. Ghi chú báo cáo</span>
              <span class="cvst-opt-badge">Không bắt buộc</span>
            </label>
            <textarea id="cvstRepNoteInput" class="cvst-textarea"
              placeholder="Nhập ghi chú thêm nếu cần (không bắt buộc)... VD: Đã chuyển 2 máy lỗi kèm jobcard, QL đã đồng kiểm tiền kết ca..."
              ${state.reportSubmitting ? 'disabled' : ''}>${escapeHtml(state.reportDraftNote)}</textarea>
          </div>
        </div>
        <div class="cvst-modal-foot">
          <button type="button" class="cvst-btn" id="cvstRepCancelBtn" ${state.reportSubmitting ? 'disabled' : ''}>Hủy</button>
          <button type="button" class="cvst-btn cvst-btn-success" id="cvstRepSubmitBtn" ${state.reportSubmitting ? 'disabled' : ''}>
            ${state.reportSubmitting ? '⏳ Đang gửi báo cáo...' : (isEdit ? '💾 Lưu cập nhật' : '✅ Gửi báo cáo')}
          </button>
        </div>
      </div>
    `;

    const closeBtn = document.getElementById('cvstRepCloseBtn');
    const cancelBtn = document.getElementById('cvstRepCancelBtn');
    const submitBtn = document.getElementById('cvstRepSubmitBtn');
    const camBtn = document.getElementById('cvstBtnTakeCamera');
    const galBtn = document.getElementById('cvstBtnPickGallery');
    const camInput = document.getElementById('cvstInputCamera');
    const galInput = document.getElementById('cvstInputGallery');
    const noteInput = document.getElementById('cvstRepNoteInput');

    if (closeBtn) closeBtn.addEventListener('click', closeReportModal);
    if (cancelBtn) cancelBtn.addEventListener('click', closeReportModal);
    if (submitBtn) submitBtn.addEventListener('click', submitCurrentReport);
    if (camBtn && camInput) camBtn.addEventListener('click', () => camInput.click());
    if (galBtn && galInput) galBtn.addEventListener('click', () => galInput.click());
    if (noteInput) {
      noteInput.addEventListener('input', (ev) => {
        state.reportDraftNote = ev.target.value || '';
      });
    }

    backdrop.querySelectorAll('[data-cvst-rm-draft-photo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cvst-rm-draft-photo'));
        if (Number.isInteger(idx) && idx >= 0 && idx < state.reportDraftPhotos.length) {
          state.reportDraftPhotos.splice(idx, 1);
          renderReportModal();
        }
      });
    });

    backdrop.onclick = (ev) => {
      if (ev.target === backdrop) closeReportModal();
    };
  }

  // ========================================================================
  // RENDER LIGHTBOX XEM ẢNH PHÓNG TO
  // ========================================================================
  function renderLightbox() {
    const lb = document.getElementById('cvstLightbox');
    if (!lb) return;
    if (!state.lightboxOpen || !state.lightboxItems.length) {
      lb.classList.remove('is-open');
      lb.setAttribute('aria-hidden', 'true');
      lb.innerHTML = '';
      return;
    }

    const item = state.lightboxItems[state.lightboxIndex] || state.lightboxItems[0];
    const multi = state.lightboxItems.length > 1;
    lb.classList.add('is-open');
    lb.setAttribute('aria-hidden', 'false');
    lb.innerHTML = `
      <div class="cvst-lightbox-bar">
        <div class="cvst-lightbox-caption">${escapeHtml(item.caption)}</div>
        <div style="display:flex;gap:8px;">
          ${item.dataUrl ? `<a class="cvst-btn cvst-btn-sm" href="${item.dataUrl}" download="baocaocvst_${escapeHtml(state.selectedDate)}_${state.lightboxIndex + 1}.jpg">⬇️ Tải ảnh</a>` : ''}
          <button type="button" class="cvst-btn cvst-btn-sm cvst-btn-danger" id="cvstLbClose">✕ Đóng</button>
        </div>
      </div>
      <div class="cvst-lightbox-img-wrap">
        ${item.dataUrl
          ? `<img class="cvst-lightbox-img" src="${item.dataUrl}" alt="Ảnh báo cáo phóng to">`
          : `<div style="color:#ffffff;font-weight:700;padding:30px;">Đang tải ảnh từ Firebase...</div>`}
      </div>
      ${multi ? `
        <div class="cvst-lightbox-nav">
          <button type="button" class="cvst-btn cvst-btn-sm" id="cvstLbPrev">‹ Ảnh trước</button>
          <span style="color:#ffffff;font-weight:700;font-size:13px;">${state.lightboxIndex + 1} / ${state.lightboxItems.length}</span>
          <button type="button" class="cvst-btn cvst-btn-sm" id="cvstLbNext">Ảnh sau ›</button>
        </div>
      ` : ''}
    `;

    const closeBtn = document.getElementById('cvstLbClose');
    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);
    const prevBtn = document.getElementById('cvstLbPrev');
    const nextBtn = document.getElementById('cvstLbNext');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        state.lightboxIndex = (state.lightboxIndex - 1 + state.lightboxItems.length) % state.lightboxItems.length;
        const cur = state.lightboxItems[state.lightboxIndex];
        if (cur && !cur.dataUrl) fetchPhotoFromFirebase(cur.photoId);
        renderLightbox();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        state.lightboxIndex = (state.lightboxIndex + 1) % state.lightboxItems.length;
        const cur = state.lightboxItems[state.lightboxIndex];
        if (cur && !cur.dataUrl) fetchPhotoFromFirebase(cur.photoId);
        renderLightbox();
      });
    }
    lb.onclick = (ev) => {
      if (ev.target === lb) closeLightbox();
    };
  }

  // ========================================================================
  // MODAL PIN & QUẢN TRỊ ADMIN
  // ========================================================================
  function verifyAdminPin(rawPin) {
    const activeHash = state.adminPinHash || CVST_DEFAULT_PIN_HASH;
    return hashPin(rawPin) === activeHash;
  }

  function renderPinModal() {
    const backdrop = document.getElementById('cvstPinModal');
    if (!backdrop) return;
    if (!state.pinModalOpen) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = '';
      return;
    }

    const isAdminLogin = state.pinPurpose === 'admin_login' && state.pendingAdminStaff;
    const modalHeading = isAdminLogin
      ? `👑 Đăng nhập Quản trị — ${escapeHtml(state.pendingAdminStaff.name)}`
      : '🔐 Mở khóa Quản trị BÁO CÁO CVST';
    const submitLabel = isAdminLogin ? 'Đăng nhập Quản trị' : 'Mở khóa';

    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    backdrop.innerHTML = `
      <div class="cvst-modal-card" style="max-width:420px;">
        <div class="cvst-modal-head">
          <h3 class="cvst-modal-title">${modalHeading}</h3>
          <button type="button" class="cvst-modal-close" id="cvstPinClose">&times;</button>
        </div>
        <form id="cvstPinForm">
          <div class="cvst-modal-body">
            <div class="cvst-form-err${state.pinError ? ' is-show' : ''}">${escapeHtml(state.pinError)}</div>
            <div class="cvst-field" style="margin-bottom:0;">
              <label class="cvst-label" for="cvstPinInput">Nhập mã PIN Quản trị (Toàn quyền sửa/xóa)</label>
              <input type="password" inputmode="numeric" id="cvstPinInput" class="cvst-input"
                placeholder="Nhập mã PIN..." autocomplete="off" required>
            </div>
          </div>
          <div class="cvst-modal-foot">
            <button type="button" class="cvst-btn" id="cvstPinCancel">Hủy</button>
            <button type="submit" class="cvst-btn cvst-btn-primary">${submitLabel}</button>
          </div>
        </form>
      </div>
    `;

    const closePin = () => {
      state.pinModalOpen = false;
      state.pinError = '';
      state.pendingAdminStaff = null;
      renderPinModal();
    };
    document.getElementById('cvstPinClose')?.addEventListener('click', closePin);
    document.getElementById('cvstPinCancel')?.addEventListener('click', closePin);
    document.getElementById('cvstPinForm')?.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = document.getElementById('cvstPinInput')?.value || '';
      if (verifyAdminPin(val)) {
        const targetAdminStaff = state.pendingAdminStaff;
        const purpose = state.pinPurpose;
        state.pinModalOpen = false;
        state.pinError = '';
        state.pendingAdminStaff = null;
        if (purpose === 'admin_login' && targetAdminStaff) {
          setLoggedInStaff(targetAdminStaff, { grantAdmin: true });
        } else {
          setAdminSession(true);
          state.adminModalOpen = true;
          renderAdminModal();
          showCvstToast('🔓 Đã mở khóa chế độ Quản trị (Toàn quyền)!', 'success');
        }
      } else {
        state.pinError = 'Mã PIN không đúng. Vui lòng thử lại!';
        renderPinModal();
      }
    });
    setTimeout(() => document.getElementById('cvstPinInput')?.focus(), 40);
  }

  function renderAdminModal() {
    const backdrop = document.getElementById('cvstAdminModal');
    if (!backdrop) return;
    if (!state.adminModalOpen || !state.isAdmin) {
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      backdrop.innerHTML = '';
      return;
    }

    let tabBodyHtml = '';
    if (state.adminTab === 'staff') {
      tabBodyHtml = `
        <form class="cvst-admin-add-box" id="cvstAdminAddStaffForm">
          <input type="text" id="cvstAdmStaffName" class="cvst-input" style="flex:1 1 180px;" placeholder="Họ tên nhân viên..." required>
          <input type="text" id="cvstAdmStaffCode" class="cvst-input" style="flex:0 1 115px;" placeholder="Mã NV">
          <select id="cvstAdmStaffRole" class="cvst-select">
            <option value="NV siêu thị">NV siêu thị</option>
            <option value="Quản lý">Quản trị (All quyền)</option>
          </select>
          <button type="submit" class="cvst-btn cvst-btn-primary">+ Thêm NV</button>
        </form>
        <div class="cvst-admin-list">
          ${state.staffList.map((st) => `
            <div class="cvst-admin-row">
              <div class="cvst-admin-row-text">
                ${escapeHtml(st.name)}${st.code ? ` <span class="cvst-staff-code-pill">${escapeHtml(st.code)}</span>` : ''}${isAdminStaffAccount(st) ? ' <span class="cvst-staff-admin-tag">👑 Quản trị</span>' : ''}
              </div>
              <button type="button" class="cvst-btn cvst-btn-sm cvst-btn-danger" data-cvst-adm-del-staff="${escapeHtml(st.id)}">Xóa</button>
            </div>
          `).join('')}
        </div>
      `;
    } else if (state.adminTab === 'tasks') {
      tabBodyHtml = `
        <form class="cvst-admin-add-box" id="cvstAdminAddTaskForm">
          <select id="cvstAdmTaskGroup" class="cvst-select">
            <option value="kho">1. BP KHO</option>
            <option value="thungan">2. BP THU NGÂN</option>
          </select>
          <input type="text" id="cvstAdmTaskTitle" class="cvst-input" style="flex:1 1 240px;" placeholder="Nội dung công việc cuối ngày..." required>
          <select id="cvstAdmTaskSchedule" class="cvst-select">
            <option value="daily">Hằng ngày</option>
            <option value="wd_1_4">Thứ 2 &amp; Thứ 5</option>
            <option value="md_1_16">Ngày 1 &amp; 16 hàng tháng</option>
          </select>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;">
            <input type="checkbox" id="cvstAdmTaskImportant"> Quan trọng (!)
          </label>
          <button type="submit" class="cvst-btn cvst-btn-primary">+ Thêm việc</button>
        </form>
        <div class="cvst-admin-list">
          ${state.tasks.map((t) => {
            const scTxt = formatScheduleLabel(t.schedule);
            return `
            <div class="cvst-admin-row">
              <div class="cvst-admin-row-text">
                <span class="cvst-staff-code-pill">${t.group === 'thungan' ? 'BP THU NGÂN' : 'BP KHO'}</span>
                ${scTxt ? `<span class="cvst-tag cvst-tag-schedule" style="margin-left:4px;">📅 ${escapeHtml(scTxt)}</span>` : ''}
                ${t.important ? ' ❗ ' : ' '}${escapeHtml(t.title)}
              </div>
              <button type="button" class="cvst-btn cvst-btn-sm cvst-btn-danger" data-cvst-adm-del-task="${escapeHtml(t.id)}">Xóa</button>
            </div>
          `;
          }).join('')}
        </div>
      `;
    } else {
      tabBodyHtml = `
        <form id="cvstAdminPinChangeForm">
          <div class="cvst-field">
            <label class="cvst-label" for="cvstAdmNewPin">Mã PIN Quản trị mới (tối thiểu 4 ký tự)</label>
            <input type="password" inputmode="numeric" id="cvstAdmNewPin" class="cvst-input" placeholder="Nhập PIN mới..." required>
          </div>
          <button type="submit" class="cvst-btn cvst-btn-primary">💾 Lưu PIN mới</button>
        </form>
      `;
    }

    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    backdrop.innerHTML = `
      <div class="cvst-modal-card is-wide">
        <div class="cvst-modal-head">
          <h3 class="cvst-modal-title">⚙️ Quản trị BÁO CÁO CVST</h3>
          <button type="button" class="cvst-modal-close" id="cvstAdmClose">&times;</button>
        </div>
        <div class="cvst-modal-body">
          <div class="cvst-admin-tabs">
            <button type="button" class="cvst-pill${state.adminTab === 'staff' ? ' is-active' : ''}" data-cvst-adm-tab="staff">👥 Danh sách NV (${state.staffList.length})</button>
            <button type="button" class="cvst-pill${state.adminTab === 'tasks' ? ' is-active' : ''}" data-cvst-adm-tab="tasks">📋 Hạng mục việc (${state.tasks.length})</button>
            <button type="button" class="cvst-pill${state.adminTab === 'pin' ? ' is-active' : ''}" data-cvst-adm-tab="pin">🔐 Đổi PIN</button>
          </div>
          ${tabBodyHtml}
        </div>
        <div class="cvst-modal-foot">
          <button type="button" class="cvst-btn cvst-btn-danger" id="cvstAdmLockBtn">🔒 Khóa Quản trị</button>
          <button type="button" class="cvst-btn cvst-btn-primary" id="cvstAdmDoneBtn">Đóng</button>
        </div>
      </div>
    `;

    const closeAdm = () => {
      state.adminModalOpen = false;
      renderAdminModal();
    };
    document.getElementById('cvstAdmClose')?.addEventListener('click', closeAdm);
    document.getElementById('cvstAdmDoneBtn')?.addEventListener('click', closeAdm);
    document.getElementById('cvstAdmLockBtn')?.addEventListener('click', () => {
      state.adminModalOpen = false;
      setAdminSession(false);
      showCvstToast('🔒 Đã khóa chế độ Quản trị.', 'info');
    });

    backdrop.querySelectorAll('[data-cvst-adm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminTab = btn.getAttribute('data-cvst-adm-tab') || 'staff';
        renderAdminModal();
      });
    });

    const addStaffForm = document.getElementById('cvstAdminAddStaffForm');
    if (addStaffForm) {
      addStaffForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const name = String(document.getElementById('cvstAdmStaffName')?.value || '').trim();
        const code = String(document.getElementById('cvstAdmStaffCode')?.value || '').trim();
        const role = String(document.getElementById('cvstAdmStaffRole')?.value || 'NV siêu thị').trim();
        if (!name) return;
        state.staffList = normalizeStaffList([
          ...state.staffList,
          { id: code ? `nv_${code}` : genId('nv'), code, name, role: role || 'NV siêu thị' }
        ]);
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showCvstToast(`✅ Đã thêm nhân viên ${name}`, 'success');
      });
    }

    backdrop.querySelectorAll('[data-cvst-adm-del-staff]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.getAttribute('data-cvst-adm-del-staff');
        if (state.staffList.length <= 1) {
          showCvstToast('Phải giữ tối thiểu 1 nhân viên trong danh sách.', 'error');
          return;
        }
        state.staffList = state.staffList.filter((s) => s.id !== sid);
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
      });
    });

    const addTaskForm = document.getElementById('cvstAdminAddTaskForm');
    if (addTaskForm) {
      addTaskForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const group = document.getElementById('cvstAdmTaskGroup')?.value === 'thungan' ? 'thungan' : 'kho';
        const title = String(document.getElementById('cvstAdmTaskTitle')?.value || '').trim();
        const important = Boolean(document.getElementById('cvstAdmTaskImportant')?.checked);
        const schedVal = String(document.getElementById('cvstAdmTaskSchedule')?.value || 'daily');
        const schedule = schedVal === 'wd_1_4'
          ? { type: 'weekdays', days: [1, 4] }
          : (schedVal === 'md_1_16' ? { type: 'monthdays', days: [1, 16] } : null);
        if (!title) return;
        const maxOrder = state.tasks.filter((t) => t.group === group).reduce((m, t) => Math.max(m, t.order || 0), 0);
        state.tasks = normalizeTaskList([
          ...state.tasks,
          { id: genId(group), group, order: maxOrder + 1, title, important, active: true, schedule }
        ], state.deletedTaskIds);
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showCvstToast('✅ Đã thêm hạng mục công việc mới!', 'success');
      });
    }

    backdrop.querySelectorAll('[data-cvst-adm-del-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-cvst-adm-del-task');
        if (state.tasks.length <= 1) {
          showCvstToast('Phải giữ tối thiểu 1 hạng mục công việc.', 'error');
          return;
        }
        if (tid && !state.deletedTaskIds.includes(tid)) {
          state.deletedTaskIds = [...state.deletedTaskIds, tid];
        }
        state.tasks = state.tasks.filter((t) => t.id !== tid);
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
      });
    });

    const pinChangeForm = document.getElementById('cvstAdminPinChangeForm');
    if (pinChangeForm) {
      pinChangeForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const nextPin = String(document.getElementById('cvstAdmNewPin')?.value || '').trim();
        if (nextPin.length < 4) {
          showCvstToast('Mã PIN mới phải có ít nhất 4 ký tự!', 'error');
          return;
        }
        state.adminPinHash = hashPin(nextPin);
        await saveConfigToFirebase();
        showCvstToast('✅ Đã đổi mã PIN Quản trị thành công!', 'success');
      });
    }
  }

  // ========================================================================
  // GLOBAL PASTE & LIFECYCLE
  // ========================================================================
  function setupGlobalEvents() {
    if (typeof document === 'undefined') return;
    document.addEventListener('paste', (ev) => {
      if (!state.reportModalOpen || state.reportSubmitting) return;
      const items = ev.clipboardData && ev.clipboardData.items ? Array.from(ev.clipboardData.items) : [];
      const imgFiles = items
        .filter((it) => it && it.type && it.type.indexOf('image/') === 0)
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (imgFiles.length) {
        ev.preventDefault();
        handleAddDraftFiles(imgFiles);
      }
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (state.lightboxOpen) closeLightbox();
        else if (state.exportModalOpen) closeExportModal();
        else if (state.reportModalOpen) closeReportModal();
        else if (state.pinModalOpen) { state.pinModalOpen = false; renderPinModal(); }
        else if (state.adminModalOpen) { state.adminModalOpen = false; renderAdminModal(); }
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.opened) {
        subscribeConfigDoc();
        if (subscribedDayKey !== state.selectedDate || !unsubDay) {
          subscribeDayDoc(state.selectedDate, true);
        }
      }
    });
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    readConfigCache();
    loadSavedStaffState();
    setupGlobalEvents();
  }

  function onOpen() {
    init();
    state.opened = true;
    subscribeConfigDoc();
    subscribeDayDoc(state.selectedDate);
    renderAll();
  }

  if (typeof window !== 'undefined') {
    window.BaoCaoCvstModule = {
      init,
      onOpen,
      requestStaffLogin,
      setLoggedInStaff,
      logoutCurrentStaff,
      isAdminStaffAccount,
      isOwnReport,
      canModifyReport,
      openReportModal,
      submitCurrentReport,
      deleteReportById,
      changeSelectedDate,
      renderDailyReportCanvas,
      openExportPngFlow,
      buildZaloSummaryText,
      validateReportSubmission,
      verifyAdminPin,
      hashPin,
      normalizeStaffList,
      normalizeTaskList,
      isTaskVisibleOnDate,
      getActiveTasksForDate,
      formatScheduleLabel,
      reportsMapToArray,
      getDefaultTasks: () => CVST_DEFAULT_TASKS.map((t) => ({ ...t })),
      getDefaultStaff: () => CVST_DEFAULT_STAFF.map((s) => ({ ...s })),
      getState: () => state
    };
  }
})();
