/* ==========================================================================
   MODULE: BÁO CÁO HÌNH ẢNH 8NTTT (baocao8nttt.js)
   - Nằm trong mục 2. TÀI LIỆU HỖ TRỢ VẬN HÀNH (/phanca/baocao8nttt/)
   - Danh sách Nhân viên / PG ban đầu TRỐNG ([]), do Admin cấu hình (PIN: 43751).
   - Auto hiển thị đúng ngày hiện tại (tự động chuyển ngày khi sang ngày mới).
   - Chụp liên tiếp nhiều hình (camera) hoặc chọn nhiều hình từ thư viện + Ctrl+V.
   - Chế độ Ngày OFF: khi nhân viên chọn OFF -> ẨN hoàn toàn mục chụp/chọn hình,
     xác nhận OFF 1 chạm không cần ảnh.
   - Tối ưu tốc độ LƯU & LOAD ảnh tối đa:
     * Giải mã phần cứng createImageBitmap + nén song song đa luồng (3 ảnh/lượt)
     * Ưu tiên định dạng WebP (nhỏ hơn JPEG ~40%) tự động dự phòng JPEG
     * Kiến trúc 2 tầng ảnh: Micro-thumbnail (~7KB) nhúng trực tiếp trong doc ngày
       (auto guard < 700KB) -> mở bảng hiển thị NGAY TỨC THÌ trong 1 lần đọc!
       Ảnh HD (<= 1280px, ~180KB) lưu doc riêng & upload SONG SONG Promise.all
     * Cache ảnh bền vững IndexedDB (L2) + RAM Map (L1) -> mở xem zoom 0ms!
   - Đồng bộ Firebase Firestore realtime an toàn đa thiết bị:
     * phanca_system/baocao8nttt_config          (DS NV/PG, PIN hash)
     * phanca_system/baocao8nttt_day_YYYY-MM-DD  (reportsMap[memberId] merge an toàn)
     * phanca_system/baocao8nttt_img_<photoId>   (ảnh HD tách doc)
   ========================================================================== */

(function () {
  'use strict';

  const BC8_CONFIG_DOC_ID = 'baocao8nttt_config';
  const BC8_DAY_DOC_PREFIX = 'baocao8nttt_day_';
  const BC8_IMG_DOC_PREFIX = 'baocao8nttt_img_';

  const BC8_ACTIVE_MEMBER_SESSION_KEY = 'PHANCA_BC8NTTT_ACTIVE_MEMBER_V1';
  const BC8_LAST_MEMBER_LOCAL_KEY = 'PHANCA_BC8NTTT_LAST_MEMBER_V1';
  const BC8_CONFIG_CACHE_KEY = 'PHANCA_BC8NTTT_CONFIG_CACHE_V1';
  const BC8_DAY_CACHE_PREFIX = 'PHANCA_BC8NTTT_DAY_CACHE_V1_';
  const BC8_ADMIN_SESSION_KEY = 'PHANCA_BC8NTTT_ADMIN_SESSION_V1';

  const BC8_IDB_NAME = 'phanca_bc8nttt_img_cache_v1';
  const BC8_IDB_STORE = 'photos';
  const BC8_IDB_MAX_ENTRIES = 280;

  const BC8_DEFAULT_PIN = '43751';
  const BC8_DEFAULT_RETENTION_DAYS = 10;
  const BC8_MAX_PHOTOS_PER_REPORT = 4;
  const BC8_MAX_HD_BYTES = 380 * 1024;
  const BC8_MAX_INLINE_THUMBS_PER_MEMBER = 4;
  const BC8_MAX_DAY_INLINE_BUDGET = 620 * 1024;
  const BC8_UPLOAD_CONCURRENCY = 3;
  const BC8_COMPRESS_CONCURRENCY = 2;
  const BC8_CANVAS_FONT = '"UTM Avo", "Be Vietnam Pro", "Montserrat", sans-serif';

  // ========================================================================
  // HELPERS
  // ========================================================================
  function hashPin(rawPin) {
    const str = 'phanca_bc8nttt_pin_v1::' + String(rawPin || '').trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i * 31);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `bc8h_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}`;
  }

  const BC8_DEFAULT_PIN_HASH = hashPin(BC8_DEFAULT_PIN);

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getTodayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function parseIsoDateLocal(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return new Date();
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function shiftIsoDate(isoDate, deltaDays) {
    const dt = parseIsoDateLocal(isoDate);
    dt.setDate(dt.getDate() + Number(deltaDays || 0));
    return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
  }

  function formatDateVn(isoDate) {
    const m = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(isoDate || '');
    return `${m[3]}/${m[2]}/${m[1]}`;
  }

  function getWeekdayLabelVn(isoDate) {
    const dow = parseIsoDateLocal(isoDate).getDay();
    return dow === 0 ? 'Chủ nhật' : `Thứ ${dow + 1}`;
  }

  function formatTimeHm(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '--:--';
    const dt = new Date(n);
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
  }

  function formatDateTimeShort(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '--:--';
    const dt = new Date(n);
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())} • ${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}`;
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
    return `${stripVn(parts[parts.length - 1])} ${stripVn(fullName)}`;
  }

  function normalizeRole(rawRole) {
    const r = stripVn(rawRole || '');
    if (r === 'pg' || r.includes('pg') || r.includes('hang') || r.includes('promoter')) return 'pg';
    return 'nv';
  }

  function normalizeMember(raw, idx = 0) {
    if (!raw) return null;
    const name = String(typeof raw === 'string' ? raw : (raw.name || '')).trim();
    if (!name) return null;
    const role = typeof raw === 'object' ? normalizeRole(raw.role) : 'nv';
    const code = typeof raw === 'object' ? String(raw.code || '').trim() : '';
    const area = typeof raw === 'object' ? String(raw.area || '').trim() : '';
    const slug = stripVn(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = (typeof raw === 'object' && raw.id)
      ? String(raw.id).trim()
      : `${role}_${code ? stripVn(code).replace(/[^a-z0-9]+/g, '') : (slug || idx)}`;
    return { id, name, role, code, area, active: true };
  }

  // Lưu ý quan trọng: Danh sách ban đầu luôn TRỐNG ([]) cho đến khi Admin cấu hình!
  function normalizeMemberList(list) {
    if (!Array.isArray(list) || !list.length) return [];
    const seen = new Set();
    const out = [];
    list.forEach((raw, idx) => {
      const m = normalizeMember(raw, idx);
      if (!m) return;
      const dedupKey = m.id || `${m.role}:${stripVn(m.name)}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      out.push(m);
    });
    out.sort((a, b) => {
      if (a.role !== b.role) return a.role === 'nv' ? -1 : 1;
      return getGivenNameSortKey(a.name).localeCompare(getGivenNameSortKey(b.name));
    });
    return out;
  }

  function normalizePhotoRef(raw) {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const id = raw.trim();
      return id ? { id, thumbUrl: '' } : null;
    }
    if (typeof raw === 'object') {
      const id = String(raw.id || raw.photoId || '').trim();
      if (!id) return null;
      const thumbUrl = typeof raw.thumbUrl === 'string' && raw.thumbUrl.startsWith('data:image/')
        ? raw.thumbUrl
        : '';
      return { id, thumbUrl };
    }
    return null;
  }

  function normalizeRetentionDays(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return BC8_DEFAULT_RETENTION_DAYS;
    return Math.max(1, Math.min(90, Math.round(n)));
  }

  function normalizeReportRecord(raw, fallbackId = '') {
    if (!raw || typeof raw !== 'object' || raw.deleted === true) return null;
    const memberId = String(raw.memberId || raw.id || fallbackId || '').trim();
    const memberName = String(raw.memberName || '').trim();
    if (!memberId || !memberName) return null;
    const status = raw.status === 'off' ? 'off' : 'working';
    const photosExpired = Boolean(raw.photosExpired);
    const rawPhotos = Array.isArray(raw.photos)
      ? raw.photos
      : (Array.isArray(raw.photoIds) ? raw.photoIds : []);
    const photos = (status === 'off' || photosExpired)
      ? []
      : rawPhotos.map(normalizePhotoRef).filter(Boolean);
    const photoCount = status === 'off'
      ? 0
      : Math.max(photos.length, Number(raw.photoCount) || 0);
    if (status === 'working' && photos.length === 0 && !(photosExpired && photoCount > 0)) return null;
    return {
      id: memberId,
      memberId,
      memberName,
      memberRole: normalizeRole(raw.memberRole || raw.role),
      memberCode: String(raw.memberCode || '').trim(),
      memberArea: String(raw.memberArea || '').trim(),
      status,
      note: String(raw.note || '').trim(),
      photos,
      photoCount,
      photosExpired,
      expiredAt: Number(raw.expiredAt) || 0,
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || Date.now()
    };
  }

  function validateReportDraft(draft) {
    if (!draft || !draft.memberId || !String(draft.memberName || '').trim()) {
      return { ok: false, error: 'Vui lòng chọn Nhân viên / PG trước khi báo cáo.' };
    }
    const status = draft.status === 'off' ? 'off' : 'working';
    if (status === 'off') {
      // Ngày OFF: ẩn mục chụp hình, KHÔNG yêu cầu ảnh!
      return { ok: true, error: '' };
    }
    const photos = Array.isArray(draft.photos) ? draft.photos : [];
    if (photos.length === 0) {
      return { ok: false, error: 'Vui lòng chụp hoặc chọn ít nhất 1 hình 8NTTT (hoặc chuyển sang Ngày OFF nếu nghỉ).' };
    }
    if (photos.length > BC8_MAX_PHOTOS_PER_REPORT) {
      return { ok: false, error: `Mỗi ngày tối đa ${BC8_MAX_PHOTOS_PER_REPORT} ảnh cho 1 nhân sự.` };
    }
    return { ok: true, error: '' };
  }

  function showBc8Toast(msg, type = 'info') {
    if (typeof window !== 'undefined' && typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  // ========================================================================
  // FAST WEBP DETECTION & INDEXEDDB L2 PHOTO CACHE
  // ========================================================================
  let _webpSupported = null;
  function supportsWebpEncoding() {
    if (_webpSupported !== null) return _webpSupported;
    try {
      if (typeof document === 'undefined') {
        _webpSupported = false;
        return false;
      }
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      const out = c.toDataURL('image/webp', 0.8);
      _webpSupported = typeof out === 'string' && out.startsWith('data:image/webp');
    } catch (e) {
      _webpSupported = false;
    }
    return _webpSupported;
  }

  let _idbPromise = null;
  function openPhotoIdb() {
    if (_idbPromise) return _idbPromise;
    if (typeof indexedDB === 'undefined') {
      _idbPromise = Promise.resolve(null);
      return _idbPromise;
    }
    _idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(BC8_IDB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target && ev.target.result;
          if (db && !db.objectStoreNames.contains(BC8_IDB_STORE)) {
            const store = db.createObjectStore(BC8_IDB_STORE, { keyPath: 'photoId' });
            store.createIndex('savedAt', 'savedAt', { unique: false });
          }
        };
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return _idbPromise;
  }

  async function idbGetPhoto(photoId) {
    if (!photoId) return null;
    try {
      const db = await openPhotoIdb();
      if (!db) return null;
      return await new Promise((resolve) => {
        const tx = db.transaction(BC8_IDB_STORE, 'readonly');
        const req = tx.objectStore(BC8_IDB_STORE).get(photoId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch (e) {
      return null;
    }
  }

  async function idbPutPhoto(photoId, dataUrl, thumbUrl = '') {
    if (!photoId || !dataUrl) return;
    try {
      const db = await openPhotoIdb();
      if (!db) return;
      await new Promise((resolve) => {
        const tx = db.transaction(BC8_IDB_STORE, 'readwrite');
        tx.objectStore(BC8_IDB_STORE).put({
          photoId,
          dataUrl,
          thumbUrl: thumbUrl || '',
          savedAt: Date.now()
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      scheduleIdbPrune();
    } catch (e) { }
  }

  let _pruneTimer = null;
  function scheduleIdbPrune() {
    if (_pruneTimer) return;
    _pruneTimer = setTimeout(async () => {
      _pruneTimer = null;
      try {
        const db = await openPhotoIdb();
        if (!db) return;
        const tx = db.transaction(BC8_IDB_STORE, 'readwrite');
        const store = tx.objectStore(BC8_IDB_STORE);
        const countReq = store.count();
        countReq.onsuccess = () => {
          const total = Number(countReq.result) || 0;
          if (total <= BC8_IDB_MAX_ENTRIES) return;
          let toDelete = total - BC8_IDB_MAX_ENTRIES;
          const idx = store.index('savedAt');
          const curReq = idx.openCursor();
          curReq.onsuccess = (ev) => {
            const cur = ev.target && ev.target.result;
            if (!cur || toDelete <= 0) return;
            cur.delete();
            toDelete--;
            cur.continue();
          };
        };
      } catch (e) { }
    }, 4000);
  }

  // ========================================================================
  // STATE
  // ========================================================================
  const state = {
    initialized: false,
    opened: false,
    syncStatus: 'connecting',
    syncMessage: 'Đang kết nối Firebase...',
    selectedDate: getTodayIso(),
    autoFollowToday: true,
    filter: 'all', // 'all' | 'nv' | 'pg' | 'done' | 'off' | 'pending'
    searchQuery: '',
    loginSearch: '',
    loginRoleFilter: 'all', // 'all' | 'nv' | 'pg'
    currentMember: null, // { id, name, role, code, area }
    lastMember: null,
    isAdmin: false,
    adminPinHash: '',
    configLoaded: false,
    retentionDays: BC8_DEFAULT_RETENTION_DAYS, // Mặc định tự động xóa ảnh 8NTTT sau 10 ngày
    autoCleanupEnabled: true,
    lastCleanupDate: '',
    lastCleanupStats: null, // { ranAt, cutoffDate, deletedPhotos, cleanedDays }
    cleanupRunning: false,
    members: [], // BẮT ĐẦU TRỐNG 100% — do Admin cấu hình!
    reportsMap: {}, // { [memberId]: ReportRecord }
    thumbCache: new Map(), // photoId -> thumbUrl (L1 RAM)
    hdCache: new Map(), // photoId -> full HD dataUrl (L1 RAM)
    imgInFlight: new Map(), // photoId -> Promise<string>
    // Modal báo cáo
    reportModalOpen: false,
    reportTargetMemberId: '',
    reportDraftStatus: 'working', // 'working' | 'off'
    reportDraftPhotos: [], // [{ photoId, thumbUrl, fullUrl, isExisting, sizeBytes }]
    reportDraftNote: '',
    reportDraftError: '',
    reportCompressingCount: 0,
    reportSubmitting: false,
    reportUploadProgress: '',
    // Lightbox xem ảnh HD
    lightboxOpen: false,
    lightboxItems: [], // [{ photoId, thumbUrl, fullUrl, caption }]
    lightboxIndex: 0,
    // Modal Admin cấu hình NV / PG, Lưu trữ & PIN
    adminModalOpen: false,
    adminTab: 'members', // 'members' | 'storage' | 'pin'
    adminEditingMemberId: '',
    adminBulkRole: 'nv',
    // Modal PIN
    pinModalOpen: false,
    pinError: '',
    // Modal Xuất ảnh PNG
    exportModalOpen: false,
    exportingPng: false,
    exportDataUrl: '',
    exportBlob: null,
    exportFileName: '',
    exportBannerText: '',
    exportBannerTone: 'info',
    // Modal xác nhận xóa tùy biến (thay hoàn toàn window.confirm mặc định trình duyệt)
    confirmModalOpen: false,
    confirmData: null
  };

  let confirmResolver = null;

  let bc8Db = null;
  let unsubConfig = null;
  let unsubDay = null;
  let subscribedDayKey = '';
  let rootHostEl = null;
  let snapshotRenderTimer = null;
  let dayCacheWriteTimer = null;
  let lastRenderedReportsSig = '';
  // Bảo vệ bản ghi lạc quan đang tải lên nền khỏi bị snapshot cũ của người khác ghi đè gây nháy mất thẻ
  const pendingLocalWrites = new Map(); // `${dateKey}::${memberId}` -> { type: 'set' | 'delete', record, ts }

  function yieldToMain() {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  async function withRetry(fn, maxAttempts = 3, baseDelayMs = 350) {
    let lastErr = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await fn(attempt);
      } catch (err) {
        lastErr = err;
        const msg = String((err && err.message) || err || '').toLowerCase();
        // Lỗi vượt kích thước doc 1MB không retry y nguyên (tầng gọi sẽ tự rút gọn inline thumb)
        if (msg.includes('maximum size') || msg.includes('exceeds') || msg.includes('permission-denied')) {
          throw err;
        }
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt)));
        }
      }
    }
    throw lastErr;
  }

  function computeReportsSignature(reportsMap) {
    if (!reportsMap || typeof reportsMap !== 'object') return '';
    return Object.keys(reportsMap).sort().map((k) => {
      const r = reportsMap[k];
      if (!r || r.deleted === true) return '';
      const pLen = Array.isArray(r.photos) ? r.photos.length : 0;
      return `${k}:${r.status || ''}:${r.updatedAt || 0}:${pLen}:${r.note || ''}`;
    }).filter(Boolean).join('|');
  }

  function mergeIncomingWithPending(dateKey, incoming) {
    const merged = Object.assign({}, incoming || {});
    const prefix = `${dateKey}::`;
    pendingLocalWrites.forEach((entry, key) => {
      if (!key.startsWith(prefix)) return;
      const memberId = key.slice(prefix.length);
      if (entry.type === 'delete') {
        delete merged[memberId];
      } else if (entry.type === 'set' && entry.record) {
        const remote = merged[memberId];
        if (!remote || (Number(remote.updatedAt) || 0) < entry.ts) {
          merged[memberId] = entry.record;
        }
      }
    });
    return merged;
  }

  function scheduleWriteDayCache(isoDate, reportsMap) {
    if (dayCacheWriteTimer) clearTimeout(dayCacheWriteTimer);
    dayCacheWriteTimer = setTimeout(() => {
      dayCacheWriteTimer = null;
      const run = () => writeDayCache(isoDate, reportsMap);
      if (typeof requestIdleCallback === 'function') {
        try { requestIdleCallback(run, { timeout: 1500 }); return; } catch (e) { }
      }
      run();
    }, 1000);
  }

  function scheduleCoalescedBoardRender() {
    if (snapshotRenderTimer) return;
    snapshotRenderTimer = setTimeout(() => {
      snapshotRenderTimer = null;
      // Chỉ cập nhật bảng chính — TUYỆT ĐỐI không vẽ lại modal đang mở để người đang chụp ảnh / gõ chữ không bị gián đoạn!
      renderAll({ preserveModals: true });
    }, 240);
  }

  // ========================================================================
  // LOCAL & SESSION STORAGE
  // ========================================================================
  function loadSavedMemberState() {
    try {
      const rawSession = sessionStorage.getItem(BC8_ACTIVE_MEMBER_SESSION_KEY);
      if (rawSession) {
        const parsed = normalizeMember(JSON.parse(rawSession));
        if (parsed) state.currentMember = parsed;
      }
    } catch (e) { }
    try {
      const rawLast = localStorage.getItem(BC8_LAST_MEMBER_LOCAL_KEY);
      if (rawLast) {
        const parsed = normalizeMember(JSON.parse(rawLast));
        if (parsed) state.lastMember = parsed;
      }
    } catch (e) { }
    try {
      state.isAdmin = sessionStorage.getItem(BC8_ADMIN_SESSION_KEY) === '1';
    } catch (e) {
      state.isAdmin = false;
    }
  }

  function reconcileCurrentMemberWithConfig() {
    if (!state.members.length) {
      if (state.currentMember) {
        state.currentMember = null;
        try { sessionStorage.removeItem(BC8_ACTIVE_MEMBER_SESSION_KEY); } catch (e) { }
      }
      return;
    }
    if (state.currentMember) {
      const fresh = state.members.find((m) => m.id === state.currentMember.id);
      if (fresh) {
        state.currentMember = fresh;
      } else if (!state.isAdmin) {
        state.currentMember = null;
        try { sessionStorage.removeItem(BC8_ACTIVE_MEMBER_SESSION_KEY); } catch (e) { }
      }
    }
    if (state.lastMember) {
      const freshLast = state.members.find((m) => m.id === state.lastMember.id);
      if (freshLast) state.lastMember = freshLast;
      else state.lastMember = null;
    }
  }

  function setLoggedInMember(memberObj) {
    const clean = normalizeMember(memberObj);
    if (!clean) return false;
    state.currentMember = clean;
    state.lastMember = clean;
    state.isAdmin = false;
    try {
      sessionStorage.setItem(BC8_ACTIVE_MEMBER_SESSION_KEY, JSON.stringify(clean));
      sessionStorage.removeItem(BC8_ADMIN_SESSION_KEY);
      localStorage.setItem(BC8_LAST_MEMBER_LOCAL_KEY, JSON.stringify(clean));
    } catch (e) { }
    renderAll();
    showBc8Toast(`👋 Xin chào ${clean.name} (${clean.role === 'pg' ? 'PG' : 'NV'})!`, 'success');
    return true;
  }

  function logoutCurrentMember() {
    state.currentMember = null;
    state.isAdmin = false;
    state.adminModalOpen = false;
    state.loginSearch = '';
    try {
      sessionStorage.removeItem(BC8_ACTIVE_MEMBER_SESSION_KEY);
      sessionStorage.removeItem(BC8_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll({ forceModals: true });
  }

  function setAdminSession(active) {
    state.isAdmin = Boolean(active);
    try {
      if (state.isAdmin) sessionStorage.setItem(BC8_ADMIN_SESSION_KEY, '1');
      else sessionStorage.removeItem(BC8_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll();
  }

  function readConfigCache() {
    try {
      const raw = localStorage.getItem(BC8_CONFIG_CACHE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.members)) {
        state.members = normalizeMemberList(parsed.members);
      }
      if (parsed && typeof parsed.adminPinHash === 'string') {
        state.adminPinHash = parsed.adminPinHash;
      }
      if (parsed && parsed.retentionDays !== undefined) {
        state.retentionDays = normalizeRetentionDays(parsed.retentionDays);
      }
      if (parsed && typeof parsed.autoCleanupEnabled === 'boolean') {
        state.autoCleanupEnabled = parsed.autoCleanupEnabled;
      }
      if (parsed && typeof parsed.lastCleanupDate === 'string') {
        state.lastCleanupDate = parsed.lastCleanupDate;
      }
      if (parsed && parsed.lastCleanupStats && typeof parsed.lastCleanupStats === 'object') {
        state.lastCleanupStats = parsed.lastCleanupStats;
      }
      reconcileCurrentMemberWithConfig();
    } catch (e) { }
  }

  function writeConfigCache() {
    try {
      localStorage.setItem(BC8_CONFIG_CACHE_KEY, JSON.stringify({
        members: state.members,
        adminPinHash: state.adminPinHash,
        retentionDays: state.retentionDays,
        autoCleanupEnabled: state.autoCleanupEnabled,
        lastCleanupDate: state.lastCleanupDate,
        lastCleanupStats: state.lastCleanupStats,
        cachedAt: Date.now()
      }));
    } catch (e) { }
  }

  function readDayCache(isoDate) {
    try {
      const raw = localStorage.getItem(BC8_DAY_CACHE_PREFIX + isoDate);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      const map = (parsed && parsed.reportsMap && typeof parsed.reportsMap === 'object') ? parsed.reportsMap : {};
      hydrateThumbCacheFromReportsMap(map);
      return map;
    } catch (e) {
      return {};
    }
  }

  function writeDayCache(isoDate, reportsMap) {
    try {
      // Lưu metadata + inline thumb vào localStorage (tự lược bỏ thumb nếu quá dung lượng để không tràn quota 5MB)
      const payload = JSON.stringify({
        date: isoDate,
        reportsMap: reportsMap || {},
        cachedAt: Date.now()
      });
      if (payload.length <= 900 * 1024) {
        localStorage.setItem(BC8_DAY_CACHE_PREFIX + isoDate, payload);
      } else {
        const slimMap = {};
        Object.keys(reportsMap || {}).forEach((k) => {
          const rec = normalizeReportRecord(reportsMap[k], k);
          if (!rec) return;
          slimMap[k] = Object.assign({}, rec, {
            photos: rec.photos.map((p) => ({ id: p.id, thumbUrl: '' }))
          });
        });
        localStorage.setItem(BC8_DAY_CACHE_PREFIX + isoDate, JSON.stringify({
          date: isoDate,
          reportsMap: slimMap,
          cachedAt: Date.now()
        }));
      }
    } catch (e) { }
  }

  function hydrateThumbCacheFromReportsMap(reportsMap) {
    if (!reportsMap || typeof reportsMap !== 'object') return;
    Object.keys(reportsMap).forEach((k) => {
      const rec = normalizeReportRecord(reportsMap[k], k);
      if (!rec) return;
      rec.photos.forEach((p) => {
        if (p.id && p.thumbUrl && !state.thumbCache.has(p.id)) {
          state.thumbCache.set(p.id, p.thumbUrl);
        }
      });
    });
  }

  // ========================================================================
  // FIREBASE FIRESTORE SYNC & ULTRA-FAST PHOTO LOADING
  // ========================================================================
  function getCollectionName() {
    return (typeof window !== 'undefined' && window.FIRESTORE_COLLECTION)
      ? window.FIRESTORE_COLLECTION
      : 'phanca_system';
  }

  function getDb() {
    if (bc8Db) return bc8Db;
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) {
          firebase.initializeApp(window.FIREBASE_CONFIG);
        } else {
          return null;
        }
      }
      bc8Db = firebase.firestore();
      return bc8Db;
    } catch (e) {
      return null;
    }
  }

  function setSyncIndicator(status, message) {
    state.syncStatus = status;
    state.syncMessage = message;
    const dot = document.getElementById('bc8SyncDot');
    const txt = document.getElementById('bc8SyncText');
    if (dot) {
      dot.className = 'bc8-sync-dot' +
        (status === 'online' ? ' is-online' : (status === 'syncing' ? ' is-syncing' : (status === 'error' ? ' is-error' : '')));
    }
    if (txt) txt.textContent = message;
  }

  function subscribeConfigDoc() {
    const db = getDb();
    if (!db || unsubConfig) {
      state.configLoaded = true;
      return;
    }
    try {
      const docRef = db.collection(getCollectionName()).doc(BC8_CONFIG_DOC_ID);
      unsubConfig = docRef.onSnapshot(
        (snap) => {
          state.configLoaded = true;
          if (snap && snap.exists) {
            const data = snap.data() || {};
            if (Array.isArray(data.members)) {
              state.members = normalizeMemberList(data.members);
            }
            if (typeof data.adminPinHash === 'string') {
              state.adminPinHash = data.adminPinHash;
            }
            if (data.retentionDays !== undefined) {
              state.retentionDays = normalizeRetentionDays(data.retentionDays);
            }
            if (typeof data.autoCleanupEnabled === 'boolean') {
              state.autoCleanupEnabled = data.autoCleanupEnabled;
            }
            if (typeof data.lastCleanupDate === 'string') {
              state.lastCleanupDate = data.lastCleanupDate;
            }
            if (data.lastCleanupStats && typeof data.lastCleanupStats === 'object') {
              state.lastCleanupStats = data.lastCleanupStats;
            }
            reconcileCurrentMemberWithConfig();
            writeConfigCache();
          }
          renderAll({ preserveModals: true });
          scheduleDailyAutoCleanup();
        },
        (err) => {
          state.configLoaded = true;
          console.warn('[BaoCao8Nttt] Config listener error:', err);
        }
      );
    } catch (e) {
      state.configLoaded = true;
      console.warn('[BaoCao8Nttt] subscribeConfigDoc error:', e);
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
    lastRenderedReportsSig = '';
    state.reportsMap = mergeIncomingWithPending(targetDate, readDayCache(targetDate));
    renderAll({ preserveModals: true });

    const db = getDb();
    if (!db) {
      setSyncIndicator('offline', 'Chế độ cục bộ (chưa kết nối Firebase)');
      return;
    }

    setSyncIndicator('syncing', 'Đang đồng bộ báo cáo...');
    try {
      const docRef = db.collection(getCollectionName()).doc(BC8_DAY_DOC_PREFIX + targetDate);
      unsubDay = docRef.onSnapshot(
        (snap) => {
          if (targetDate !== state.selectedDate) return;
          const data = (snap && snap.exists) ? (snap.data() || {}) : {};
          const rawIncoming = (data.reportsMap && typeof data.reportsMap === 'object') ? data.reportsMap : {};
          const incoming = mergeIncomingWithPending(targetDate, rawIncoming);
          hydrateThumbCacheFromReportsMap(incoming);
          const nextSig = computeReportsSignature(incoming);
          state.reportsMap = incoming;
          scheduleWriteDayCache(targetDate, incoming);
          setSyncIndicator('online', 'Đã đồng bộ realtime');
          // Chống bão re-render khi 20–30 NV nộp ảnh cùng lúc: gộp cụm 240ms & bỏ qua nếu không có thay đổi thực tế
          if (nextSig !== lastRenderedReportsSig) {
            lastRenderedReportsSig = nextSig;
            scheduleCoalescedBoardRender();
          }
          prefetchMissingThumbs();
        },
        (err) => {
          console.warn('[BaoCao8Nttt] Day listener error:', err);
          setSyncIndicator('error', 'Lỗi đồng bộ — dùng bản lưu tạm');
        }
      );
    } catch (e) {
      console.warn('[BaoCao8Nttt] subscribeDayDoc error:', e);
      setSyncIndicator('error', 'Không kết nối được Firebase');
    }
  }

  async function saveConfigToFirebase() {
    writeConfigCache();
    const db = getDb();
    if (!db) {
      showBc8Toast('Đã lưu danh sách cục bộ (chưa có Firebase).', 'info');
      return false;
    }
    setSyncIndicator('syncing', 'Đang lưu cấu hình...');
    try {
      await db.collection(getCollectionName()).doc(BC8_CONFIG_DOC_ID).set({
        members: state.members,
        adminPinHash: state.adminPinHash || BC8_DEFAULT_PIN_HASH,
        retentionDays: state.retentionDays,
        autoCleanupEnabled: state.autoCleanupEnabled,
        lastCleanupDate: state.lastCleanupDate || '',
        lastCleanupStats: state.lastCleanupStats || null,
        updatedAt: Date.now()
      }, { merge: true });
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      console.error('[BaoCao8Nttt] saveConfigToFirebase failed:', err);
      setSyncIndicator('error', 'Lỗi lưu cấu hình');
      showBc8Toast('Không lưu được cấu hình lên Firebase!', 'error');
      return false;
    }
  }

  // Lấy ảnh HD theo tầng cache: RAM (0ms) -> IndexedDB (~2ms) -> Firestore (~250ms, chống gọi trùng)
  async function loadPhotoHd(photoId) {
    if (!photoId) return '';
    if (state.hdCache.has(photoId)) return state.hdCache.get(photoId);
    if (state.imgInFlight.has(photoId)) return state.imgInFlight.get(photoId);

    const task = (async () => {
      // Tầng L2: IndexedDB nội bộ (tốc độ gần như tức thì, không tốn băng thông mạng)
      const cached = await idbGetPhoto(photoId);
      if (cached && typeof cached.dataUrl === 'string' && cached.dataUrl.startsWith('data:image/')) {
        state.hdCache.set(photoId, cached.dataUrl);
        if (cached.thumbUrl && !state.thumbCache.has(photoId)) {
          state.thumbCache.set(photoId, cached.thumbUrl);
        }
        updatePhotoDomNodes(photoId, cached.thumbUrl || cached.dataUrl, cached.dataUrl);
        return cached.dataUrl;
      }

      // Tầng L3: Firebase Firestore
      const db = getDb();
      if (!db) return state.thumbCache.get(photoId) || '';
      try {
        const snap = await db.collection(getCollectionName()).doc(BC8_IMG_DOC_PREFIX + photoId).get();
        const data = (snap && snap.exists) ? (snap.data() || {}) : {};
        const fullUrl = typeof data.dataUrl === 'string' ? data.dataUrl : '';
        const thumbUrl = typeof data.thumbUrl === 'string' && data.thumbUrl ? data.thumbUrl : '';
        if (fullUrl) {
          state.hdCache.set(photoId, fullUrl);
          if (thumbUrl) state.thumbCache.set(photoId, thumbUrl);
          else if (!state.thumbCache.has(photoId)) state.thumbCache.set(photoId, fullUrl);
          idbPutPhoto(photoId, fullUrl, thumbUrl);
          updatePhotoDomNodes(photoId, thumbUrl || fullUrl, fullUrl);
          return fullUrl;
        }
        return state.thumbCache.get(photoId) || '';
      } catch (err) {
        console.warn('[BaoCao8Nttt] loadPhotoHd failed:', photoId, err);
        return state.thumbCache.get(photoId) || '';
      }
    })();

    state.imgInFlight.set(photoId, task);
    try {
      return await task;
    } finally {
      state.imgInFlight.delete(photoId);
    }
  }

  function updatePhotoDomNodes(photoId, thumbUrl, fullUrl) {
    if (typeof document === 'undefined' || !photoId) return;
    const previewSrc = thumbUrl || fullUrl;
    if (previewSrc) {
      document.querySelectorAll(`[data-bc8-photo-id="${photoId}"]`).forEach((btn) => {
        if (!btn.querySelector('img')) {
          btn.innerHTML = `<img class="bc8-thumb-img" src="${previewSrc}" alt="Ảnh 8NTTT" loading="lazy" decoding="async">`;
        }
      });
    }
    if (state.lightboxOpen && fullUrl) {
      let changed = false;
      state.lightboxItems.forEach((it) => {
        if (it.photoId === photoId && !it.fullUrl) {
          it.fullUrl = fullUrl;
          changed = true;
        }
      });
      if (changed) renderLightbox();
    }
  }

  // ========================================================================
  // TỰ ĐỘNG DỌN ẢNH CŨ QUÁ HẠN (MẶC ĐỊNH 10 NGÀY — CHỈ ÁP DỤNG BÁO CÁO 8NTTT)
  // - Truy vấn CHỈ các doc ngày quá hạn qua __name__ (0 index phụ, 0 tải ảnh HD!)
  // - Xóa hàng loạt doc ảnh HD (baocao8nttt_img_*) theo lô WriteBatch
  // - Vẫn GIỮ NGUYÊN lịch sử báo cáo (tên, số ảnh, giờ báo, Ngày OFF, ghi chú)!
  // ========================================================================
  let autoCleanupTimer = null;

  function purgeLocalCachesBefore(cutoffIso, retentionDays) {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(BC8_DAY_CACHE_PREFIX)) {
          const dStr = k.slice(BC8_DAY_CACHE_PREFIX.length);
          if (/^\d{4}-\d{2}-\d{2}$/.test(dStr) && dStr < cutoffIso) {
            toRemove.push(k);
          }
        }
      }
      toRemove.forEach((k) => { try { localStorage.removeItem(k); } catch (e) { } });
    } catch (e) { }

    const cutoffMs = Date.now() - normalizeRetentionDays(retentionDays) * 86400000;
    openPhotoIdb().then((idb) => {
      if (!idb) return;
      try {
        const tx = idb.transaction(BC8_IDB_STORE, 'readwrite');
        const idx = tx.objectStore(BC8_IDB_STORE).index('savedAt');
        const req = idx.openCursor();
        req.onsuccess = (ev) => {
          const cur = ev.target && ev.target.result;
          if (!cur) return;
          if (cur.value && Number(cur.value.savedAt) < cutoffMs) {
            cur.delete();
            cur.continue();
          }
        };
      } catch (e) { }
    }).catch(() => { });
  }

  function deletePhotoDocsInBackground(photoIds) {
    const ids = Array.from(new Set((photoIds || []).filter(Boolean)));
    if (!ids.length) return Promise.resolve(0);
    const db = getDb();
    if (!db) return Promise.resolve(0);
    const col = db.collection(getCollectionName());
    return (async () => {
      let deleted = 0;
      const CHUNK = 350;
      for (let i = 0; i < ids.length; i += CHUNK) {
        const slice = ids.slice(i, i + CHUNK);
        try {
          if (typeof db.batch === 'function') {
            const batch = db.batch();
            slice.forEach((pid) => batch.delete(col.doc(BC8_IMG_DOC_PREFIX + pid)));
            await batch.commit();
            deleted += slice.length;
          } else {
            await runWithConcurrency(slice, 4, (pid) => col.doc(BC8_IMG_DOC_PREFIX + pid).delete().catch(() => { }));
            deleted += slice.length;
          }
        } catch (err) {
          console.warn('[BaoCao8Nttt] deletePhotoDocsInBackground chunk failed:', err);
        }
      }
      return deleted;
    })();
  }

  async function runExpiredPhotoCleanup(opts = {}) {
    const force = Boolean(opts && opts.force);
    const days = normalizeRetentionDays(opts && opts.retentionDays !== undefined ? opts.retentionDays : state.retentionDays);
    const todayIso = getTodayIso();
    const cutoffIso = shiftIsoDate(todayIso, -days);

    if (state.cleanupRunning) return { ok: false, skipped: true, reason: 'busy' };
    if (!force && (!state.autoCleanupEnabled || state.lastCleanupDate === todayIso)) {
      return { ok: true, skipped: true, reason: 'already_ran_today', cutoffDate: cutoffIso, deletedPhotos: 0, cleanedDays: 0 };
    }

    state.cleanupRunning = true;
    if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();

    purgeLocalCachesBefore(cutoffIso, days);

    const db = getDb();
    if (!db) {
      state.cleanupRunning = false;
      if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();
      return { ok: false, skipped: true, reason: 'no_db', cutoffDate: cutoffIso, deletedPhotos: 0, cleanedDays: 0 };
    }

    try {
      const col = db.collection(getCollectionName());
      const docIdField = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldPath && typeof firebase.firestore.FieldPath.documentId === 'function')
        ? firebase.firestore.FieldPath.documentId()
        : '__name__';

      // Chỉ quét các doc ngày quá hạn (baocao8nttt_day_0000..baocao8nttt_day_<cutoffIso>) -> 0 index phụ, 0 tải ảnh HD!
      const snap = await col
        .orderBy(docIdField)
        .startAt(BC8_DAY_DOC_PREFIX)
        .endBefore(BC8_DAY_DOC_PREFIX + cutoffIso)
        .get();

      const docs = (snap && Array.isArray(snap.docs)) ? snap.docs : [];
      const expiredPhotoIds = [];
      const dayUpdates = [];
      const now = Date.now();

      docs.forEach((docSnap) => {
        const docId = String(docSnap.id || '');
        if (!docId.startsWith(BC8_DAY_DOC_PREFIX)) return;
        const dateStr = docId.slice(BC8_DAY_DOC_PREFIX.length);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || dateStr >= cutoffIso) return;

        const data = (typeof docSnap.data === 'function' ? docSnap.data() : docSnap.data) || {};
        const rMap = (data.reportsMap && typeof data.reportsMap === 'object') ? data.reportsMap : {};
        let dayModified = false;
        const nextMap = {};

        Object.keys(rMap).forEach((mId) => {
          const rawRec = rMap[mId];
          if (!rawRec || typeof rawRec !== 'object' || rawRec.deleted === true) return;
          const rec = normalizeReportRecord(rawRec, mId);
          if (!rec) return;
          if (rec.status === 'working' && !rec.photosExpired && rec.photos.length > 0) {
            rec.photos.forEach((p) => {
              if (p.id) expiredPhotoIds.push(p.id);
            });
            nextMap[mId] = {
              id: rec.id,
              memberId: rec.memberId,
              memberName: rec.memberName,
              memberRole: rec.memberRole,
              memberCode: rec.memberCode,
              memberArea: rec.memberArea,
              status: 'working',
              note: rec.note,
              photos: [],
              photoCount: rec.photoCount || rec.photos.length,
              photosExpired: true,
              expiredAt: now,
              createdAt: rec.createdAt,
              updatedAt: rec.updatedAt
            };
            dayModified = true;
          } else {
            nextMap[mId] = rawRec;
          }
        });

        if (dayModified) {
          dayUpdates.push({ docId, dateStr, reportsMap: nextMap });
        }
      });

      const deletedPhotos = await deletePhotoDocsInBackground(expiredPhotoIds);

      for (let i = 0; i < dayUpdates.length; i++) {
        const du = dayUpdates[i];
        await col.doc(du.docId).set({
          date: du.dateStr,
          updatedAt: now,
          photosCleanedAt: now,
          reportsMap: du.reportsMap
        }, { merge: false });
      }

      const summary = {
        ranAt: now,
        cutoffDate: cutoffIso,
        retentionDays: days,
        deletedPhotos,
        cleanedDays: dayUpdates.length
      };
      state.lastCleanupDate = todayIso;
      state.lastCleanupStats = summary;
      writeConfigCache();

      await col.doc(BC8_CONFIG_DOC_ID).set({
        lastCleanupDate: todayIso,
        lastCleanupStats: summary,
        retentionDays: state.retentionDays,
        autoCleanupEnabled: state.autoCleanupEnabled
      }, { merge: true });

      state.cleanupRunning = false;
      if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();
      if (force) {
        showBc8Toast(
          deletedPhotos > 0
            ? `🧹 Đã dọn ${deletedPhotos} ảnh quá hạn (${dayUpdates.length} ngày trước ${formatDateVn(cutoffIso)})!`
            : `✅ Không có ảnh nào quá hạn ${days} ngày (trước ${formatDateVn(cutoffIso)}).`,
          'success'
        );
      }
      return { ok: true, skipped: false, ...summary };
    } catch (err) {
      console.warn('[BaoCao8Nttt] runExpiredPhotoCleanup error:', err);
      state.cleanupRunning = false;
      if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();
      if (force) {
        showBc8Toast('Không thể dọn ảnh quá hạn lúc này. Vui lòng thử lại sau.', 'error');
      }
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  function scheduleDailyAutoCleanup() {
    if (!state.autoCleanupEnabled) return;
    if (state.lastCleanupDate === getTodayIso()) return;
    if (autoCleanupTimer || state.cleanupRunning) return;
    autoCleanupTimer = setTimeout(() => {
      autoCleanupTimer = null;
      runExpiredPhotoCleanup({ force: false });
    }, 3500);
  }

  // Chỉ tải các thumbnail nào KHÔNG được nhúng inline (VD khi ngày cực đông > 620KB) — bỏ qua ngày đã dọn ảnh!
  function prefetchMissingThumbs() {
    const missing = [];
    Object.keys(state.reportsMap || {}).forEach((k) => {
      const rec = normalizeReportRecord(state.reportsMap[k], k);
      if (!rec || rec.status === 'off' || rec.photosExpired) return;
      rec.photos.forEach((p) => {
        if (p.id && !p.thumbUrl && !state.thumbCache.has(p.id) && !state.hdCache.has(p.id) && !state.imgInFlight.has(p.id)) {
          missing.push(p.id);
        }
      });
    });
    if (!missing.length) return;
    runWithConcurrency(missing, 4, (pid) => loadPhotoHd(pid));
  }

  async function runWithConcurrency(items, concurrency, workerFn) {
    const results = new Array(items.length);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await workerFn(items[idx], idx);
      }
    });
    await Promise.all(workers);
    return results;
  }

  // ========================================================================
  // NÉN ẢNH 2 TẦNG SIÊU NHANH (CREATEIMAGEBITMAP + WEBP/JPEG SONG SONG)
  // ========================================================================
  async function decodeFileToDrawable(file) {
    // Ưu tiên createImageBitmap (giải mã phần cứng off-main-thread nhanh gấp 3–5 lần)
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(file);
        return {
          source: bmp,
          width: bmp.width,
          height: bmp.height,
          cleanup: () => { try { bmp.close(); } catch (e) { } }
        };
      } catch (e) {
        // Fallback nếu định dạng đặc thù
      }
    }
    // Fallback bằng ObjectURL (nhanh & tốn ít RAM hơn FileReader base64)
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Image !== 'undefined') {
      const objUrl = URL.createObjectURL(file);
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({
          source: img,
          width: img.naturalWidth || img.width || 1000,
          height: img.naturalHeight || img.height || 1000,
          cleanup: () => { try { URL.revokeObjectURL(objUrl); } catch (e) { } }
        });
        img.onerror = () => {
          try { URL.revokeObjectURL(objUrl); } catch (e) { }
          reject(new Error('Không giải mã được tệp ảnh.'));
        };
        img.src = objUrl;
      });
    }
    throw new Error('Trình duyệt không hỗ trợ đọc ảnh.');
  }

  function renderScaledDataUrl(drawable, maxEdge, mime, quality) {
    const w0 = Math.max(1, drawable.width || 1000);
    const h0 = Math.max(1, drawable.height || 1000);
    const scale = Math.min(1, maxEdge / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(drawable.source, 0, 0, w, h);
    const out = canvas.toDataURL(mime, quality);
    // Giải phóng ngay bộ nhớ GPU canvas (tránh tràn 224MB pool trên iPhone Safari khi chụp 10–12 tấm liên tiếp!)
    canvas.width = 0;
    canvas.height = 0;
    return out;
  }

  async function compressPhotoDual(file) {
    if (!file) throw new Error('Không có tệp ảnh.');
    const drawable = await decodeFileToDrawable(file);
    try {
      const useWebp = supportsWebpEncoding();
      const mime = useWebp ? 'image/webp' : 'image/jpeg';

      // 1. Micro-thumbnail siêu nhẹ (~3.5–5KB ở 160px) -> chịu tải đồng thời 40+ NV/PG trong 1 doc ngày!
      const thumbUrl = renderScaledDataUrl(drawable, 160, mime, useWebp ? 0.54 : 0.52);

      // Nhường 1 nhịp main-thread giữa bước tạo thumb và ảnh HD để giao diện mượt 60fps trên máy yếu
      await yieldToMain();

      // 2. Ảnh HD sắc nét (ưu tiên <= 240KB, giới hạn cứng <= 380KB) để lưu tách doc & mở zoom rõ nét
      const presets = useWebp
        ? [
          { maxEdge: 1280, quality: 0.76 },
          { maxEdge: 1060, quality: 0.68 },
          { maxEdge: 880, quality: 0.60 }
        ]
        : [
          { maxEdge: 1220, quality: 0.74 },
          { maxEdge: 1000, quality: 0.66 },
          { maxEdge: 840, quality: 0.58 }
        ];

      let fullUrl = '';
      for (let i = 0; i < presets.length; i++) {
        const cand = renderScaledDataUrl(drawable, presets[i].maxEdge, mime, presets[i].quality);
        fullUrl = cand;
        if (cand.length <= BC8_MAX_HD_BYTES) break;
      }

      const photoId = genId('p8');
      return {
        photoId,
        thumbUrl,
        fullUrl,
        isExisting: false,
        sizeBytes: fullUrl.length
      };
    } finally {
      drawable.cleanup();
    }
  }

  async function handleAddDraftFiles(fileList) {
    if (state.reportDraftStatus === 'off') return;
    const files = Array.from(fileList || []).filter((f) => f && (!f.type || /^image\//i.test(f.type)));
    if (!files.length) return;

    const inFlightCount = state.reportDraftPhotos.length + state.reportCompressingCount;
    const remaining = BC8_MAX_PHOTOS_PER_REPORT - inFlightCount;
    if (remaining <= 0) {
      state.reportDraftError = `Chỉ được tải lên tối đa ${BC8_MAX_PHOTOS_PER_REPORT} ảnh trong 1 ngày.`;
      renderReportModal();
      return;
    }

    const skippedCount = Math.max(0, files.length - remaining);
    const batch = files.slice(0, remaining);
    state.reportDraftError = skippedCount > 0
      ? `Giới hạn tối đa ${BC8_MAX_PHOTOS_PER_REPORT} ảnh/ngày — chỉ giữ ${batch.length} ảnh đầu (đã bỏ qua ${skippedCount} ảnh vượt giới hạn).`
      : '';
    state.reportCompressingCount += batch.length;
    renderReportModal();

    try {
      // Nén 2 ảnh/nhịp + nhường main-thread: nhanh và nhẹ RAM trên điện thoại (tối đa 4 ảnh/ngày)
      await runWithConcurrency(batch, BC8_COMPRESS_CONCURRENCY, async (file) => {
        try {
          const item = await compressPhotoDual(file);
          state.reportDraftPhotos.push(item);
          state.thumbCache.set(item.photoId, item.thumbUrl);
          state.hdCache.set(item.photoId, item.fullUrl);
          // Ghi sẵn vào IndexedDB ngay trong lúc người dùng đang chụp tiếp
          idbPutPhoto(item.photoId, item.fullUrl, item.thumbUrl);
        } catch (err) {
          state.reportDraftError = `Có ảnh không đọc được: ${err && err.message ? err.message : 'lỗi tệp'}`;
        } finally {
          state.reportCompressingCount = Math.max(0, state.reportCompressingCount - 1);
          renderReportModal();
          await yieldToMain();
        }
      });
    } catch (e) {
      state.reportCompressingCount = 0;
      renderReportModal();
    }
  }

  // ========================================================================
  // GỬI / CẬP NHẬT / XÓA BÁO CÁO (UPLOAD SONG SONG PROMISE.ALL)
  // ========================================================================
  function estimateDayDocBytesExcluding(excludeMemberId) {
    let bytes = 512;
    Object.keys(state.reportsMap || {}).forEach((k) => {
      if (k === excludeMemberId) return;
      try {
        bytes += JSON.stringify(state.reportsMap[k]).length;
      } catch (e) { }
    });
    return bytes;
  }

  // Chế độ vào thẳng không cần đăng nhập: tên ai người đó tự bấm chụp / chọn Ngày OFF trên dòng của mình
  function canModifyMemberReport(memberId) {
    return Boolean(memberId);
  }

  async function submitCurrentReport() {
    if (state.reportSubmitting || state.reportCompressingCount > 0) return false;
    const member = state.members.find((m) => m.id === state.reportTargetMemberId);
    if (!member) {
      state.reportDraftError = 'Không tìm thấy nhân sự trong danh sách cấu hình.';
      renderReportModal();
      return false;
    }
    if (!canModifyMemberReport(member.id)) {
      state.reportDraftError = 'Chỉ chính nhân viên đó hoặc Quản trị mới có quyền nộp/sửa báo cáo này.';
      renderReportModal();
      return false;
    }

    const status = state.reportDraftStatus === 'off' ? 'off' : 'working';
    const check = validateReportDraft({
      memberId: member.id,
      memberName: member.name,
      status,
      photos: state.reportDraftPhotos
    });
    if (!check.ok) {
      state.reportDraftError = check.error;
      renderReportModal();
      return false;
    }

    const db = getDb();
    const dateKey = state.selectedDate;
    const now = Date.now();
    const prevReportsMap = Object.assign({}, state.reportsMap);
    const existingRec = normalizeReportRecord(state.reportsMap[member.id], member.id);
    const hasExistingPhotos = Boolean(existingRec && existingRec.status === 'working' && existingRec.photos.length > 0);

    // Chặn người dùng thường đổi báo cáo đã có ảnh sang Ngày OFF (chỉ Admin mới được xóa/đổi sang OFF)
    // Còn việc bấm dấu X ngay từng ảnh bên trong form Thêm / Sửa để đổi ảnh mới vẫn hoạt động bình thường!
    if (!state.isAdmin && hasExistingPhotos && status === 'off') {
      state.reportDraftError = 'Đã có ảnh báo cáo — chỉ Quản trị (Admin) mới có quyền đổi sang Ngày OFF.';
      renderReportModal();
      return false;
    }
    const newPhotos = status === 'off'
      ? []
      : state.reportDraftPhotos.filter((p) => !p.isExisting && p.fullUrl);
    const draftPhotosSnapshot = [...state.reportDraftPhotos];
    const keptPhotoIdSet = new Set(status === 'off' ? [] : draftPhotosSnapshot.map((p) => p.photoId));
    const removedPhotoIds = (existingRec && Array.isArray(existingRec.photos))
      ? existingRec.photos.map((p) => p.id).filter((pid) => pid && !keptPhotoIdSet.has(pid))
      : [];
    const noteText = String(state.reportDraftNote || '').trim();

    // Tự kiểm tra ngân sách dung lượng doc ngày (< 620KB) & tối đa 4 inline thumb/người để 40+ NV chụp cùng lúc vẫn < 1MB!
    const baseDayBytes = estimateDayDocBytesExcluding(member.id);
    const estInlineThumbs = status === 'off'
      ? 0
      : draftPhotosSnapshot.slice(0, BC8_MAX_INLINE_THUMBS_PER_MEMBER)
        .reduce((acc, p) => acc + (p.thumbUrl ? p.thumbUrl.length : 0), 0);
    const keepInlineThumbs = (baseDayBytes + estInlineThumbs) <= BC8_MAX_DAY_INLINE_BUDGET;

    const buildRecord = (allowInline) => ({
      id: member.id,
      memberId: member.id,
      memberName: member.name,
      memberRole: member.role,
      memberCode: member.code || '',
      memberArea: member.area || '',
      status,
      note: noteText,
      photos: status === 'off'
        ? []
        : draftPhotosSnapshot.map((p, idx) => ({
          id: p.photoId,
          thumbUrl: (allowInline && idx < BC8_MAX_INLINE_THUMBS_PER_MEMBER) ? (p.thumbUrl || '') : ''
        })),
      photoCount: status === 'off' ? 0 : draftPhotosSnapshot.length,
      photosExpired: false,
      createdAt: existingRec ? existingRec.createdAt : now,
      updatedAt: now
    });

    const record = buildRecord(keepInlineThumbs);
    const pendingKey = `${dateKey}::${member.id}`;

    // CẬP NHẬT LẠC QUAN & ĐÓNG FORM NGAY LẬP TỨC (0ms) — ĐĂNG KÝ VÀO pendingLocalWrites CHỐNG NHÁY MẤT THẺ!
    newPhotos.forEach((ph) => {
      state.thumbCache.set(ph.photoId, ph.thumbUrl);
      state.hdCache.set(ph.photoId, ph.fullUrl);
      idbPutPhoto(ph.photoId, ph.fullUrl, ph.thumbUrl);
    });
    pendingLocalWrites.set(pendingKey, { type: 'set', record, ts: now });
    state.reportsMap = Object.assign({}, state.reportsMap, { [member.id]: record });
    lastRenderedReportsSig = computeReportsSignature(state.reportsMap);
    writeDayCache(dateKey, state.reportsMap);

    state.reportSubmitting = false;
    state.reportUploadProgress = '';
    state.reportModalOpen = false;
    state.reportTargetMemberId = '';
    state.reportDraftPhotos = [];
    state.reportDraftNote = '';
    state.reportDraftError = '';
    renderReportModal();
    renderAll();

    showBc8Toast(
      status === 'off'
        ? `🏖️ Đã xác nhận ${member.name} — Ngày OFF (${formatDateVn(dateKey)})!`
        : `✅ Đã lưu báo cáo 8NTTT (${record.photos.length} ảnh) của ${member.name}!`,
      'success'
    );

    if (!db) {
      pendingLocalWrites.delete(pendingKey);
      return true;
    }

    try {
      setSyncIndicator(
        'syncing',
        status === 'off'
          ? 'Đang đồng bộ trạng thái OFF...'
          : (newPhotos.length ? `⚡ Đang tải ${newPhotos.length} ảnh...` : 'Đang đồng bộ báo cáo...')
      );
      const col = db.collection(getCollectionName());

      // UPLOAD SONG SONG CÓ GIỚI HẠN (3 ảnh/lượt) + TỰ THỬ LẠI 3 LẦN + GẮN MỐC HẾT HẠN expireAt (Firestore TTL)!
      if (newPhotos.length > 0) {
        const expireAtDate = new Date(now + normalizeRetentionDays(state.retentionDays) * 86400000);
        await runWithConcurrency(newPhotos, BC8_UPLOAD_CONCURRENCY, (ph) =>
          withRetry(() => col.doc(BC8_IMG_DOC_PREFIX + ph.photoId).set({
            photoId: ph.photoId,
            date: dateKey,
            memberId: member.id,
            memberName: member.name,
            dataUrl: ph.fullUrl,
            thumbUrl: ph.thumbUrl,
            sizeBytes: ph.sizeBytes || ph.fullUrl.length,
            createdAt: now,
            expireAt: expireAtDate
          }), 3, 350)
        );
      }

      // Gộp riêng theo key memberId + TỰ RÚT GỌN KHÔNG NHÚNG THUMB NẾU DOC NGÀY GẦN CHẠM GIỚI HẠN 1MB FIRESTORE!
      const writeDayRecord = (recToSave) => withRetry(() => col.doc(BC8_DAY_DOC_PREFIX + dateKey).set({
        date: dateKey,
        updatedAt: now,
        reportsMap: {
          [member.id]: recToSave
        }
      }, { merge: true }), 3, 350);

      try {
        await writeDayRecord(record);
      } catch (dayErr) {
        const msg = String((dayErr && dayErr.message) || dayErr || '').toLowerCase();
        if (keepInlineThumbs && (msg.includes('maximum size') || msg.includes('exceeds') || msg.includes('invalid-argument'))) {
          const slimRecord = buildRecord(false);
          await writeDayRecord(slimRecord);
        } else {
          throw dayErr;
        }
      }

      if (removedPhotoIds.length) {
        deletePhotoDocsInBackground(removedPhotoIds);
      }

      pendingLocalWrites.delete(pendingKey);
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      pendingLocalWrites.delete(pendingKey);
      console.error('[BaoCao8Nttt] submitCurrentReport failed:', err);
      // Nếu mạng lỗi thật sự sau 3 lần thử lại, khôi phục trạng thái cũ & báo người dùng thử lại
      if (state.selectedDate === dateKey) {
        state.reportsMap = prevReportsMap;
        lastRenderedReportsSig = computeReportsSignature(prevReportsMap);
        writeDayCache(dateKey, prevReportsMap);
        renderAll({ preserveModals: true });
      }
      setSyncIndicator('error', 'Lỗi gửi báo cáo');
      showBc8Toast('⚠️ Lỗi đồng bộ lên Firebase — vui lòng kiểm tra mạng và thử lại!', 'error');
      return false;
    }
  }

  async function quickMarkOff(memberId) {
    const member = state.members.find((m) => m.id === memberId);
    if (!member || !canModifyMemberReport(member.id)) return false;
    state.reportTargetMemberId = member.id;
    state.reportDraftStatus = 'off';
    state.reportDraftPhotos = [];
    const existing = normalizeReportRecord(state.reportsMap[member.id], member.id);
    state.reportDraftNote = existing && existing.status === 'off' ? existing.note : '';
    state.reportDraftError = '';
    state.reportModalOpen = true;
    renderReportModal();
    return true;
  }

  function openConfirmDialog(cfg = {}) {
    return new Promise((resolve) => {
      if (confirmResolver) {
        try { confirmResolver(false); } catch (e) { }
      }
      confirmResolver = resolve;
      state.confirmData = {
        title: cfg.title || 'Xác nhận thao tác?',
        subjectName: cfg.subjectName || '',
        subjectBadge: cfg.subjectBadge || '',
        subjectBadgeClass: cfg.subjectBadgeClass || '',
        detail: cfg.detail || '',
        note: cfg.note || 'Dữ liệu sau khi xóa sẽ cập nhật ngay trên hệ thống và không thể hoàn tác.',
        confirmLabel: cfg.confirmLabel || '🗑️ Xóa ngay',
        cancelLabel: cfg.cancelLabel || 'Hủy'
      };
      state.confirmModalOpen = true;
      renderConfirmModal();
    });
  }

  function closeConfirmDialog(accepted = false) {
    const resolver = confirmResolver;
    confirmResolver = null;
    state.confirmModalOpen = false;
    state.confirmData = null;
    renderConfirmModal();
    if (typeof resolver === 'function') resolver(Boolean(accepted));
  }

  function renderConfirmModal() {
    const host = document.getElementById('bc8ConfirmModalHost');
    if (!host) return;
    if (!state.confirmModalOpen || !state.confirmData) {
      host.innerHTML = '';
      return;
    }
    const c = state.confirmData;
    host.innerHTML = `
      <div class="bc8-modal-backdrop bc8-confirm-backdrop" id="bc8ConfirmBackdrop" role="dialog" aria-modal="true" aria-labelledby="bc8ConfirmTitle">
        <div class="bc8-confirm-card">
          <div class="bc8-confirm-top">
            <div class="bc8-confirm-icon-ring" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <path d="M3 6H21M8 6V4C8 3.45 8.45 3 9 3H15C15.55 3 16 3.45 16 4V6M19 6L18.1 19.2C18.04 20.22 17.2 21 16.18 21H7.82C6.8 21 5.96 20.22 5.9 19.2L5 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M10 11V16M14 11V16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
              </svg>
            </div>
            <h3 class="bc8-confirm-title" id="bc8ConfirmTitle">${escapeHtml(c.title)}</h3>
          </div>

          <div class="bc8-confirm-body">
            ${(c.subjectName || c.detail) ? `
              <div class="bc8-confirm-subject-box">
                ${c.subjectName ? `
                  <div class="bc8-confirm-subject-row">
                    <strong>${escapeHtml(c.subjectName)}</strong>
                    ${c.subjectBadge ? `<span class="bc8-role-pill ${escapeHtml(c.subjectBadgeClass)}">${escapeHtml(c.subjectBadge)}</span>` : ''}
                  </div>` : ''}
                ${c.detail ? `<div class="bc8-confirm-detail">${escapeHtml(c.detail)}</div>` : ''}
              </div>` : ''}
            ${c.note ? `<p class="bc8-confirm-note">${escapeHtml(c.note)}</p>` : ''}
          </div>

          <div class="bc8-confirm-actions">
            <button type="button" class="bc8-btn bc8-confirm-cancel" id="bc8ConfirmCancel">${escapeHtml(c.cancelLabel)}</button>
            <button type="button" class="bc8-btn bc8-btn-off-solid bc8-confirm-ok" id="bc8ConfirmOk">${escapeHtml(c.confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;

    const bg = document.getElementById('bc8ConfirmBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closeConfirmDialog(false); });
    const btnCancel = document.getElementById('bc8ConfirmCancel');
    if (btnCancel) btnCancel.addEventListener('click', () => closeConfirmDialog(false));
    const btnOk = document.getElementById('bc8ConfirmOk');
    if (btnOk) {
      btnOk.addEventListener('click', () => closeConfirmDialog(true));
      setTimeout(() => { try { btnOk.focus(); } catch (e) { } }, 30);
    }
  }

  async function deleteSinglePhotoFromReport(memberId, photoId, photoIndex = 0, opts = {}) {
    if (!state.isAdmin) {
      showBc8Toast('⛔ Chỉ Quản trị (Admin) mới có quyền xóa trực tiếp ảnh đã báo cáo.', 'error');
      return false;
    }
    const rec = normalizeReportRecord(state.reportsMap[memberId], memberId);
    if (!rec || rec.status !== 'working' || !rec.photos.length) return false;
    const remaining = rec.photos.filter((p) => p.id !== photoId);
    if (remaining.length === rec.photos.length) return false;

    if (!opts.skipConfirm) {
      const ok = await openConfirmDialog({
        title: `Xác nhận xóa ảnh #${photoIndex + 1}?`,
        subjectName: rec.memberName,
        subjectBadge: rec.memberRole === 'pg' ? 'PG' : 'NV',
        subjectBadgeClass: `is-${rec.memberRole === 'pg' ? 'pg' : 'nv'}`,
        detail: remaining.length > 0
          ? `Xóa ảnh #${photoIndex + 1} (còn lại ${remaining.length} ảnh) • Ngày ${formatDateVn(state.selectedDate)}`
          : `Đây là ảnh cuối cùng — xóa sẽ bỏ báo cáo ngày ${formatDateVn(state.selectedDate)}`,
        confirmLabel: '🗑️ Xóa ảnh này'
      });
      if (!ok) return false;
    }

    if (remaining.length === 0) {
      return deleteMemberReport(memberId, { skipConfirm: true });
    }

    const dateKey = state.selectedDate;
    const now = Date.now();
    const prevMap = Object.assign({}, state.reportsMap);
    const updatedRec = Object.assign({}, rec, { photos: remaining, updatedAt: now });
    const pendingKey = `${dateKey}::${memberId}`;

    pendingLocalWrites.set(pendingKey, { type: 'set', record: updatedRec, ts: now });
    state.reportsMap = Object.assign({}, state.reportsMap, { [memberId]: updatedRec });
    lastRenderedReportsSig = computeReportsSignature(state.reportsMap);
    writeDayCache(dateKey, state.reportsMap);
    renderAll({ preserveModals: true });
    showBc8Toast(`🗑️ Đã xóa ảnh #${photoIndex + 1} của ${rec.memberName}.`, 'info');

    const db = getDb();
    if (!db) {
      pendingLocalWrites.delete(pendingKey);
      return true;
    }
    try {
      setSyncIndicator('syncing', 'Đang cập nhật ảnh...');
      await withRetry(() => db.collection(getCollectionName()).doc(BC8_DAY_DOC_PREFIX + dateKey).set({
        date: dateKey,
        updatedAt: now,
        reportsMap: {
          [memberId]: updatedRec
        }
      }, { merge: true }), 3, 350);
      pendingLocalWrites.delete(pendingKey);
      // Xóa luôn doc ảnh HD vừa bỏ để giải phóng dung lượng Firebase ngay lập tức
      deletePhotoDocsInBackground([photoId]);
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      pendingLocalWrites.delete(pendingKey);
      if (state.selectedDate === dateKey) {
        state.reportsMap = prevMap;
        lastRenderedReportsSig = computeReportsSignature(prevMap);
        writeDayCache(dateKey, prevMap);
        renderAll({ preserveModals: true });
      }
      setSyncIndicator('error', 'Lỗi cập nhật ảnh');
      showBc8Toast('Không xóa được ảnh trên Firebase!', 'error');
      return false;
    }
  }

  async function deleteMemberReport(memberId, opts = {}) {
    const rec = normalizeReportRecord(state.reportsMap[memberId], memberId);
    if (!rec) return false;
    if (!state.isAdmin) {
      showBc8Toast('⛔ Chỉ Quản trị (Admin) mới có quyền xóa báo cáo đã nộp.', 'error');
      return false;
    }
    if (!opts.skipConfirm) {
      const detailText = rec.status === 'off'
        ? `Trạng thái Ngày OFF • Ngày ${formatDateVn(state.selectedDate)}`
        : `${rec.photos.length} ảnh báo cáo 8NTTT • Ngày ${formatDateVn(state.selectedDate)}`;
      const ok = await openConfirmDialog({
        title: 'Xác nhận xóa báo cáo?',
        subjectName: rec.memberName,
        subjectBadge: rec.memberRole === 'pg' ? 'PG' : 'NV',
        subjectBadgeClass: `is-${rec.memberRole === 'pg' ? 'pg' : 'nv'}`,
        detail: detailText,
        confirmLabel: '🗑️ Xóa báo cáo'
      });
      if (!ok) return false;
    }

    const dateKey = state.selectedDate;
    const prevMap = Object.assign({}, state.reportsMap);
    const nextMap = Object.assign({}, state.reportsMap);
    delete nextMap[memberId];
    const pendingKey = `${dateKey}::${memberId}`;

    // Xóa lạc quan ngay lập tức (0ms) + giữ pendingKey chống snapshot cũ bật lại thẻ
    pendingLocalWrites.set(pendingKey, { type: 'delete', record: null, ts: Date.now() });
    state.reportsMap = nextMap;
    lastRenderedReportsSig = computeReportsSignature(nextMap);
    writeDayCache(dateKey, state.reportsMap);
    renderAll({ preserveModals: true });
    showBc8Toast(`🗑️ Đã xóa báo cáo của ${rec.memberName}.`, 'info');

    const db = getDb();
    if (!db) {
      pendingLocalWrites.delete(pendingKey);
      return true;
    }
    try {
      setSyncIndicator('syncing', 'Đang xóa báo cáo...');
      const delVal = (typeof firebase !== 'undefined' && firebase.firestore && firebase.firestore.FieldValue && firebase.firestore.FieldValue.delete)
        ? firebase.firestore.FieldValue.delete()
        : { deleted: true, updatedAt: Date.now() };
      await withRetry(() => db.collection(getCollectionName()).doc(BC8_DAY_DOC_PREFIX + dateKey).set({
        date: dateKey,
        updatedAt: Date.now(),
        reportsMap: {
          [memberId]: delVal
        }
      }, { merge: true }), 3, 350);
      pendingLocalWrites.delete(pendingKey);
      // Giải phóng luôn các doc ảnh HD của báo cáo vừa xóa để tiết kiệm dung lượng Firebase
      if (rec.photos && rec.photos.length) {
        deletePhotoDocsInBackground(rec.photos.map((p) => p.id));
      }
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      pendingLocalWrites.delete(pendingKey);
      console.error('[BaoCao8Nttt] deleteMemberReport failed:', err);
      if (state.selectedDate === dateKey) {
        state.reportsMap = prevMap;
        lastRenderedReportsSig = computeReportsSignature(prevMap);
        writeDayCache(dateKey, prevMap);
        renderAll({ preserveModals: true });
      }
      setSyncIndicator('error', 'Lỗi xóa báo cáo');
      showBc8Toast('Không xóa được báo cáo trên Firebase!', 'error');
      return false;
    }
  }

  // ========================================================================
  // AUTO CHUYỂN NGÀY HIỆN TẠI
  // ========================================================================
  function ensureAutoTodaySync() {
    const today = getTodayIso();
    if (state.autoFollowToday && state.selectedDate !== today) {
      state.selectedDate = today;
      subscribeDayDoc(today, true);
      return true;
    }
    return false;
  }

  function changeSelectedDate(nextIso) {
    const m = String(nextIso || '').match(/^\d{4}-\d{2}-\d{2}$/);
    if (!m) return;
    const today = getTodayIso();
    state.selectedDate = nextIso;
    state.autoFollowToday = (nextIso === today);
    subscribeDayDoc(nextIso, true);
  }

  // ========================================================================
  // THỐNG KÊ NGÀY
  // ========================================================================
  function computeDailyStats() {
    const members = state.members;
    const total = members.length;
    let nvCount = 0;
    let pgCount = 0;
    let doneCount = 0;
    let offCount = 0;
    let pendingCount = 0;
    let totalPhotos = 0;

    const rows = members.map((m) => {
      if (m.role === 'pg') pgCount++;
      else nvCount++;
      const rec = normalizeReportRecord(state.reportsMap[m.id], m.id);
      let stateTag = 'pending';
      if (rec) {
        if (rec.status === 'off') {
          stateTag = 'off';
          offCount++;
        } else if (rec.photos.length > 0 || (rec.photosExpired && rec.photoCount > 0)) {
          stateTag = 'done';
          doneCount++;
          totalPhotos += (rec.photos.length || rec.photoCount || 0);
        } else {
          pendingCount++;
        }
      } else {
        pendingCount++;
      }
      return { member: m, record: rec, stateTag };
    });

    const activeRequired = Math.max(0, total - offCount);
    const pct = activeRequired > 0 ? Math.round((doneCount / activeRequired) * 100) : (total > 0 && offCount === total ? 100 : 0);
    return { total, nvCount, pgCount, doneCount, offCount, pendingCount, activeRequired, totalPhotos, pct, rows };
  }

  // ========================================================================
  // XUẤT ẢNH PNG TỔNG HỢP 8NTTT (UTM AVO BOLD 700)
  // ========================================================================
  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function loadImgEl(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof Image === 'undefined') { resolve(null); return; }
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = dataUrl;
    });
  }

  async function renderSummaryPng() {
    const stats = computeDailyStats();
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);

    if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
      const sample = 'BÁO CÁO HÌNH ẢNH 8NTTT ĐÃ NỘP NGÀY OFF CHƯA BÁO CÁO 0123456789%';
      try {
        await Promise.all([
          document.fonts.load('700 15px "UTM Avo"', sample),
          document.fonts.load('700 22px "UTM Avo"', sample),
          document.fonts.load('700 30px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    // Dùng ngay thumbnail đã có sẵn (hoặc tải nhanh nếu thiếu) — tối đa 6 ảnh hiển thị trên 1 thẻ xuất ảnh
    const photoMap = new Map();
    const photoTasks = [];
    stats.rows.forEach(({ record }) => {
      if (!record || record.status !== 'working') return;
      record.photos.slice(0, 6).forEach((p) => {
        const src = state.thumbCache.get(p.id) || p.thumbUrl || state.hdCache.get(p.id) || '';
        if (src) {
          photoTasks.push(loadImgEl(src).then((im) => { if (im) photoMap.set(p.id, im); }));
        } else {
          photoTasks.push(loadPhotoHd(p.id).then((u) => loadImgEl(u)).then((im) => { if (im) photoMap.set(p.id, im); }));
        }
      });
    });
    await Promise.all(photoTasks);

    const W = 1400;
    const PAD = 32;
    const innerW = W - PAD * 2;
    const HERO_H = 128;
    const THUMB_SZ = 112;
    const CARD_GAP = 14;

    const cardHeights = stats.rows.map(({ record, stateTag }) => {
      if (stateTag === 'done' && record && record.photos.length) {
        return 66 + THUMB_SZ + (record.note ? 30 : 12);
      }
      return record && record.note ? 92 : 66;
    });

    const totalCardsH = cardHeights.reduce((a, b) => a + b + CARD_GAP, 0);
    const H = Math.max(360, PAD + HERO_H + 22 + totalCardsH + 54);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Banner xanh ngọc - xanh dương
    let y = PAD;
    const grad = ctx.createLinearGradient(PAD, y, PAD + innerW, y + HERO_H);
    grad.addColorStop(0, '#0f3d5e');
    grad.addColorStop(0.55, '#0e7490');
    grad.addColorStop(1, '#0891b2');
    ctx.save();
    roundRectPath(ctx, PAD, y, innerW, HERO_H, 20);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const titleStr = '📸 BÁO CÁO HÌNH ẢNH 8NTTT';
    let tSize = 30;
    ctx.font = `700 ${tSize}px ${BC8_CANVAS_FONT}`;
    while (tSize > 20 && ctx.measureText(titleStr).width > 740) {
      tSize -= 1;
      ctx.font = `700 ${tSize}px ${BC8_CANVAS_FONT}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(titleStr, PAD + 28, y + 54);

    ctx.font = `700 16px ${BC8_CANVAS_FONT}`;
    ctx.fillStyle = '#cffafe';
    ctx.fillText(`${dowVn}, ngày ${dateVn}  •  Tổng ${stats.totalPhotos} ảnh  •  Xuất lúc ${formatTimeHm(Date.now())}`, PAD + 28, y + 90);

    // 3 ô KPI bên phải banner
    const kpiBoxes = [
      { lbl: 'ĐÃ BÁO CÁO', val: `${stats.doneCount}/${stats.activeRequired}`, bg: 'rgba(16,185,129,0.28)', fg: '#ecfdf5' },
      { lbl: 'NGÀY OFF', val: `${stats.offCount}`, bg: 'rgba(239,68,68,0.34)', fg: '#fee2e2' },
      { lbl: 'CHƯA NỘP', val: `${stats.pendingCount}`, bg: 'rgba(251,191,36,0.28)', fg: '#fef9c3' }
    ];
    let kx = PAD + innerW - 28 - kpiBoxes.length * 144 - (kpiBoxes.length - 1) * 12;
    kpiBoxes.forEach((kb) => {
      roundRectPath(ctx, kx, y + 22, 144, 84, 14);
      ctx.fillStyle = kb.bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.font = `700 12px ${BC8_CANVAS_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(kb.lbl, kx + 72, y + 48);
      ctx.fillStyle = kb.fg;
      ctx.font = `700 26px ${BC8_CANVAS_FONT}`;
      ctx.fillText(kb.val, kx + 72, y + 86);
      kx += 156;
    });

    y += HERO_H + 22;

    stats.rows.forEach(({ member, record, stateTag }, idx) => {
      const ch = cardHeights[idx];
      ctx.save();
      roundRectPath(ctx, PAD, y, innerW, ch, 16);
      ctx.fillStyle = stateTag === 'off' ? '#fef2f2' : (stateTag === 'done' ? '#ffffff' : '#fffbeb');
      ctx.fill();
      ctx.strokeStyle = stateTag === 'off' ? '#fca5a5' : (stateTag === 'done' ? '#86efac' : '#fde68a');
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      // Badge STT + Loại NV/PG + Tên
      ctx.textAlign = 'center';
      roundRectPath(ctx, PAD + 16, y + 16, 34, 34, 9);
      ctx.fillStyle = member.role === 'pg' ? '#7c3aed' : '#0284c7';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 15px ${BC8_CANVAS_FONT}`;
      ctx.fillText(String(idx + 1), PAD + 33, y + 39);

      // Pill NV / PG
      const roleLabel = member.role === 'pg' ? 'PG' : 'NV';
      roundRectPath(ctx, PAD + 60, y + 20, 46, 26, 8);
      ctx.fillStyle = member.role === 'pg' ? '#ede9fe' : '#e0f2fe';
      ctx.fill();
      ctx.fillStyle = member.role === 'pg' ? '#6d28d9' : '#0369a1';
      ctx.font = `700 13px ${BC8_CANVAS_FONT}`;
      ctx.fillText(roleLabel, PAD + 83, y + 38);

      // Tên + Khu vực
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 19px ${BC8_CANVAS_FONT}`;
      const nameLine = member.name + (member.code ? ` (${member.code})` : '') + (member.area ? ` — ${member.area}` : '');
      ctx.fillText(nameLine, PAD + 118, y + 40);

      // Badge trạng thái góc phải (hiển thị kèm thời gian báo cáo cho cả Đã nộp & Ngày OFF)
      const badgeTxt = stateTag === 'done'
        ? `✅ ĐÃ NỘP ${record.photos.length} ẢNH • 🕒 ${formatTimeHm(record.updatedAt)}`
        : (stateTag === 'off' ? `🏖️ NGÀY OFF • 🕒 ${formatTimeHm(record.updatedAt)}` : '⏳ CHƯA BÁO CÁO');
      ctx.font = `700 13.5px ${BC8_CANVAS_FONT}`;
      const bw = Math.max(150, ctx.measureText(badgeTxt).width + 32);
      const bx = PAD + innerW - 18 - bw;
      roundRectPath(ctx, bx, y + 18, bw, 32, 999);
      ctx.fillStyle = stateTag === 'done' ? '#dcfce7' : (stateTag === 'off' ? '#fee2e2' : '#fef3c7');
      ctx.fill();
      ctx.fillStyle = stateTag === 'done' ? '#15803d' : (stateTag === 'off' ? '#dc2626' : '#b45309');
      ctx.textAlign = 'center';
      ctx.fillText(badgeTxt, bx + bw / 2, y + 39);

      // Ảnh thumbnail nếu đã nộp
      let curY = y + 62;
      if (stateTag === 'done' && record && record.photos.length) {
        let tx = PAD + 18;
        const shown = record.photos.slice(0, 6);
        shown.forEach((p) => {
          const im = photoMap.get(p.id);
          ctx.save();
          roundRectPath(ctx, tx, curY, THUMB_SZ, THUMB_SZ, 12);
          ctx.clip();
          if (im) {
            const sc = Math.max(THUMB_SZ / im.width, THUMB_SZ / im.height);
            const dw = im.width * sc;
            const dh = im.height * sc;
            ctx.drawImage(im, tx + (THUMB_SZ - dw) / 2, curY + (THUMB_SZ - dh) / 2, dw, dh);
          } else {
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(tx, curY, THUMB_SZ, THUMB_SZ);
          }
          ctx.restore();
          roundRectPath(ctx, tx, curY, THUMB_SZ, THUMB_SZ, 12);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          tx += THUMB_SZ + 12;
        });
        if (record.photos.length > 6) {
          roundRectPath(ctx, tx, curY, 68, THUMB_SZ, 12);
          ctx.fillStyle = '#e2e8f0';
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = `700 20px ${BC8_CANVAS_FONT}`;
          ctx.textAlign = 'center';
          ctx.fillText(`+${record.photos.length - 6}`, tx + 34, curY + THUMB_SZ / 2 + 7);
        }
        curY += THUMB_SZ + 12;
      }

      if (record && record.note) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#334155';
        ctx.font = `700 13.5px ${BC8_CANVAS_FONT}`;
        ctx.fillText(`📝 Ghi chú: ${record.note}`, PAD + 18, curY + 14);
      }

      y += ch + CARD_GAP;
    });

    // Footer
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = `700 13px ${BC8_CANVAS_FONT}`;
    ctx.fillText('Hệ thống BÁO CÁO HÌNH ẢNH 8NTTT — Tài liệu hỗ trợ vận hành', PAD, H - 18);
    ctx.textAlign = 'right';
    ctx.fillText(`Ngày ${dateVn} • Đồng bộ realtime`, PAD + innerW, H - 18);

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
    return {
      dataUrl,
      blob,
      fileName: `baocao8nttt_${state.selectedDate}.png`
    };
  }

  async function openExportPngFlow() {
    if (state.exportingPng) return;
    state.exportingPng = true;
    state.exportModalOpen = true;
    state.exportDataUrl = '';
    state.exportBlob = null;
    state.exportBannerText = '⏳ Đang tạo ảnh báo cáo 8NTTT sắc nét...';
    state.exportBannerTone = 'info';
    renderExportModal();

    try {
      const res = await renderSummaryPng();
      state.exportDataUrl = res.dataUrl;
      state.exportBlob = res.blob;
      state.exportFileName = res.fileName;
      state.exportBannerText = '✅ Đã tạo ảnh báo cáo 8NTTT — bấm Sao chép dán Zalo hoặc Lưu về máy!';
      state.exportBannerTone = 'success';
    } catch (err) {
      console.error('[BaoCao8Nttt] export PNG failed:', err);
      state.exportBannerText = 'Không thể tạo ảnh báo cáo: ' + (err && err.message ? err.message : err);
      state.exportBannerTone = 'error';
    } finally {
      state.exportingPng = false;
      renderExportModal();
    }
  }

  async function copyExportPng() {
    if (!state.exportBlob && !state.exportDataUrl) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined' && state.exportBlob) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': state.exportBlob })]);
        showBc8Toast('📋 Đã sao chép ảnh — dán vào Zalo ngay!', 'success');
        return;
      }
    } catch (e) { }
    showBc8Toast('Nhấn giữ / chuột phải vào ảnh để sao chép hoặc bấm Lưu về máy.', 'info');
  }

  function downloadExportPng() {
    if (!state.exportDataUrl) return;
    const a = document.createElement('a');
    a.href = state.exportDataUrl;
    a.download = state.exportFileName || `baocao8nttt_${state.selectedDate}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showBc8Toast('⬇️ Đã lưu ảnh PNG về máy!', 'success');
  }

  function getDirectLinkUrl() {
    if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
      const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH)
        ? window.__PHANCA_APP_ROOT_PATH
        : '/phanca/';
      return `${window.location.origin}${rootPath}baocao8nttt/`;
    }
    return 'https://leevu221-lang.github.io/phanca/baocao8nttt/';
  }

  function copyDirectLink() {
    const url = getDirectLinkUrl();
    const ok = () => showBc8Toast(`🔗 Đã copy link Báo cáo 8NTTT: ${url}`, 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(ok).catch(ok);
    } else {
      ok();
    }
  }

  // ========================================================================
  // IMPORT TÙY CHỌN TỪ SƠ ĐỒ 8NTTT (CHỈ CHẠY KHI ADMIN BẤM NÚT)
  // ========================================================================
  function importMembersFromNttt8Map() {
    const imported = [];
    try {
      const raw = localStorage.getItem('nttt8_floorplan_state_v1') || localStorage.getItem('NTTT8_STATE_V1');
      const parsed = raw ? JSON.parse(raw) : (typeof window !== 'undefined' ? (window.nttt8State || window.__NTTT8_STATE) : null);
      if (parsed && typeof parsed === 'object') {
        const staffArr = Array.isArray(parsed.staff) ? parsed.staff : (Array.isArray(parsed.staffList) ? parsed.staffList : []);
        const pgArr = Array.isArray(parsed.pg) ? parsed.pg : (Array.isArray(parsed.pgList) ? parsed.pgList : []);
        staffArr.forEach((s) => {
          const name = typeof s === 'string' ? s : (s && s.name);
          if (name) imported.push({ name: String(name).trim(), role: 'nv', code: (s && s.code) || '', area: (s && s.area) || '' });
        });
        pgArr.forEach((p) => {
          const name = typeof p === 'string' ? p : (p && p.name);
          if (name) imported.push({ name: String(name).trim(), role: 'pg', code: (p && p.brand) || (p && p.code) || '', area: (p && p.area) || '' });
        });
      }
    } catch (e) { }
    return imported;
  }

  function parseBulkMembersText(rawText, defaultRole = 'nv') {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((line) => {
      // Hỗ trợ định dạng phân tách bằng | hoặc Tab: Họ tên | NV/PG | Mã/Hãng | Khu vực
      const parts = line.split(/\t|\|/).map((p) => p.trim()).filter(Boolean);
      if (!parts.length) return;
      let name = parts[0];
      let role = defaultRole;
      let code = '';
      let area = '';
      if (parts.length >= 2) {
        const p1Norm = stripVn(parts[1]);
        if (p1Norm === 'nv' || p1Norm === 'pg' || p1Norm.includes('nhan vien') || p1Norm.includes('pg')) {
          role = normalizeRole(parts[1]);
          code = parts[2] || '';
          area = parts[3] || '';
        } else {
          // Trường hợp dòng đầu là Mã NV (chỉ gồm số): 12803 | Nguyễn Thị Nhạn | NV
          if (/^\d{3,8}$/.test(parts[0]) && parts[1]) {
            code = parts[0];
            name = parts[1];
            role = parts[2] ? normalizeRole(parts[2]) : defaultRole;
            area = parts[3] || '';
          } else {
            code = parts[1];
            area = parts[2] || '';
          }
        }
      }
      // Hỗ trợ "12803 - Nguyễn Thị Nhạn"
      const dashM = name.match(/^(\d{3,8})\s*[-–—]\s*(.+)$/);
      if (dashM) {
        if (!code) code = dashM[1];
        name = dashM[2].trim();
      }
      if (name) out.push({ name, role, code, area });
    });
    return out;
  }

  // ========================================================================
  // RENDERING — SHELL, LOGIN / EMPTY STATE, DASHBOARD & MODALS
  // ========================================================================
  function ensureRootShell() {
    rootHostEl = document.getElementById('sectionBaoCao8Nttt');
    if (!rootHostEl) return false;
    if (!rootHostEl.querySelector('#bc8AppBody')) {
      rootHostEl.innerHTML = `
        <div class="bc8-wrap">
          <div id="bc8AppBody"></div>
        </div>
        <div id="bc8ReportModalHost"></div>
        <div id="bc8LightboxHost"></div>
        <div id="bc8PinModalHost"></div>
        <div id="bc8AdminModalHost"></div>
        <div id="bc8ExportModalHost"></div>
        <div id="bc8ConfirmModalHost"></div>
      `;
    }
    return true;
  }

  function renderAll(opts = {}) {
    if (!ensureRootShell()) return;
    const body = document.getElementById('bc8AppBody');
    if (!body) return;

    // Bảo toàn vị trí con trỏ nếu người dùng đang gõ ô tìm kiếm lúc có snapshot nền đổ về
    const activeEl = (typeof document !== 'undefined') ? document.activeElement : null;
    const keepSearchFocus = Boolean(opts.preserveModals && activeEl && activeEl.id === 'bc8BoardSearch');
    const searchCaret = keepSearchFocus ? activeEl.selectionStart : null;

    if (!state.members.length && !state.isAdmin) {
      body.innerHTML = renderEmptyConfigScreenHtml();
      bindEmptyConfigEvents();
    } else {
      // Vào thẳng bảng chụp báo cáo 8NTTT — không cần chọn người đăng nhập (tên ai người đó tự chụp!)
      body.innerHTML = renderDashboardHtml();
      bindDashboardEvents();
    }

    if (keepSearchFocus) {
      const nextSearch = document.getElementById('bc8BoardSearch');
      if (nextSearch) {
        try {
          nextSearch.focus();
          if (searchCaret !== null) nextSearch.setSelectionRange(searchCaret, searchCaret);
        } catch (e) { }
      }
    }

    // Khi cập nhật từ realtime snapshot nền (preserveModals=true): KHÔNG vẽ lại modal đang mở
    // để nhân viên đang chụp/chọn ảnh hoặc Admin đang nhập tên KHÔNG BAO GIỜ bị văng focus hay nháy form!
    if (opts.preserveModals && !opts.forceModals) return;

    if (opts.forceModals || state.reportModalOpen || (document.getElementById('bc8ReportModalHost') || {}).innerHTML) renderReportModal();
    if (opts.forceModals || state.lightboxOpen || (document.getElementById('bc8LightboxHost') || {}).innerHTML) renderLightbox();
    if (opts.forceModals || state.pinModalOpen || (document.getElementById('bc8PinModalHost') || {}).innerHTML) renderPinModal();
    if (opts.forceModals || state.adminModalOpen || (document.getElementById('bc8AdminModalHost') || {}).innerHTML) renderAdminModal();
    if (opts.forceModals || state.exportModalOpen || (document.getElementById('bc8ExportModalHost') || {}).innerHTML) renderExportModal();
    if (opts.forceModals || state.confirmModalOpen || (document.getElementById('bc8ConfirmModalHost') || {}).innerHTML) renderConfirmModal();
  }

  function renderEmptyConfigScreenHtml() {
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);
    return `
      <section class="bc8-empty-screen">
        <div class="bc8-empty-card">
          <div class="bc8-empty-hero">
            <div class="bc8-empty-icon">📸</div>
            <h2>BÁO CÁO HÌNH ẢNH 8NTTT</h2>
            <p>${escapeHtml(dowVn)}, ngày ${escapeHtml(dateVn)} • Đồng bộ realtime</p>
          </div>
          <div class="bc8-empty-body">
            <div class="bc8-empty-notice">
              <strong>Danh sách Nhân viên / PG hiện đang trống</strong>
              <span>Danh sách ban đầu được để trống để Quản trị cấu hình đúng nhân sự NV &amp; PG của siêu thị trước khi bắt đầu báo cáo hằng ngày.</span>
            </div>
            <div class="bc8-empty-actions">
              <button type="button" class="bc8-btn bc8-btn-primary bc8-btn-lg" id="bc8EmptyBtnAdmin">⚙️ Quản trị cấu hình DS NV / PG</button>
              <button type="button" class="bc8-btn" id="bc8EmptyBtnCopyLink">🔗 Copy link báo cáo</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function bindEmptyConfigEvents() {
    const btnAdmin = document.getElementById('bc8EmptyBtnAdmin');
    if (btnAdmin) btnAdmin.addEventListener('click', openAdminEntry);
    const btnCopy = document.getElementById('bc8EmptyBtnCopyLink');
    if (btnCopy) btnCopy.addEventListener('click', copyDirectLink);
  }

  function renderLoginScreenHtml() {
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);
    const q = stripVn(state.loginSearch);
    const filtered = state.members.filter((m) => {
      if (state.loginRoleFilter !== 'all' && m.role !== state.loginRoleFilter) return false;
      if (!q) return true;
      return stripVn(`${m.name} ${m.code} ${m.area} ${m.role}`).includes(q);
    });
    const nvTotal = state.members.filter((m) => m.role === 'nv').length;
    const pgTotal = state.members.filter((m) => m.role === 'pg').length;

    const listRowsHtml = filtered.length
      ? filtered.map((m) => {
        const rec = normalizeReportRecord(state.reportsMap[m.id], m.id);
        const statusChip = rec
          ? (rec.status === 'off'
            ? '<span class="bc8-mini-chip is-off">🏖️ Ngày OFF</span>'
            : `<span class="bc8-mini-chip is-done">✅ ${rec.photos.length} ảnh</span>`)
          : '<span class="bc8-mini-chip is-pending">Chưa nộp</span>';
        return `
          <button type="button" class="bc8-login-item" data-bc8-pick-member="${escapeHtml(m.id)}">
            <span class="bc8-avatar is-${m.role}">${escapeHtml(getInitials(m.name))}</span>
            <span class="bc8-login-item-main">
              <span class="bc8-login-item-top">
                <strong class="bc8-login-item-name">${escapeHtml(m.name)}</strong>
                <span class="bc8-role-pill is-${m.role}">${m.role === 'pg' ? 'PG' : 'NV'}</span>
              </span>
              ${(m.code || m.area) ? `<span class="bc8-login-item-meta">${[m.code, m.area].filter(Boolean).map(escapeHtml).join(' • ')}</span>` : ''}
            </span>
            <span class="bc8-login-item-right">
              ${statusChip}
              <span class="bc8-login-arrow">›</span>
            </span>
          </button>`;
      }).join('')
      : `<div class="bc8-no-match">Không tìm thấy nhân sự nào khớp "${escapeHtml(state.loginSearch)}".</div>`;

    return `
      <section class="bc8-login-screen">
        <div class="bc8-login-card">
          <div class="bc8-login-head">
            <div class="bc8-login-head-row">
              <div>
                <h2>📸 BÁO CÁO HÌNH ẢNH 8NTTT</h2>
                <p>${escapeHtml(dowVn)}, ngày ${escapeHtml(dateVn)} • Chọn tên của bạn để báo cáo</p>
              </div>
              <button type="button" class="bc8-btn bc8-btn-sm bc8-btn-glass" id="bc8LoginBtnAdmin">⚙️ Quản trị</button>
            </div>
          </div>
          <div class="bc8-login-body">
            ${state.lastMember ? `
            <div class="bc8-quick-resume">
              <div class="bc8-quick-resume-info">
                <span class="bc8-quick-lbl">Tiếp tục nhanh:</span>
                <strong>${escapeHtml(state.lastMember.name)}</strong>
                <span class="bc8-role-pill is-${state.lastMember.role}">${state.lastMember.role === 'pg' ? 'PG' : 'NV'}</span>
              </div>
              <button type="button" class="bc8-btn bc8-btn-primary bc8-btn-sm" id="bc8BtnQuickResume">Vào ngay ›</button>
            </div>` : ''}

            <div class="bc8-login-toolbar">
              <div class="bc8-role-tabs">
                <button type="button" class="bc8-pill-tab${state.loginRoleFilter === 'all' ? ' is-active' : ''}" data-bc8-login-role="all">Tất cả (${state.members.length})</button>
                <button type="button" class="bc8-pill-tab${state.loginRoleFilter === 'nv' ? ' is-active' : ''}" data-bc8-login-role="nv">NV (${nvTotal})</button>
                <button type="button" class="bc8-pill-tab${state.loginRoleFilter === 'pg' ? ' is-active' : ''}" data-bc8-login-role="pg">PG (${pgTotal})</button>
              </div>
              <input type="search" id="bc8LoginSearch" class="bc8-input" placeholder="🔍 Tìm tên, mã NV, khu vực..." value="${escapeHtml(state.loginSearch)}">
            </div>

            <div class="bc8-login-list">${listRowsHtml}</div>
          </div>
        </div>
      </section>
    `;
  }

  function bindLoginScreenEvents() {
    const btnAdmin = document.getElementById('bc8LoginBtnAdmin');
    if (btnAdmin) btnAdmin.addEventListener('click', openAdminEntry);

    const btnResume = document.getElementById('bc8BtnQuickResume');
    if (btnResume && state.lastMember) {
      btnResume.addEventListener('click', () => setLoggedInMember(state.lastMember));
    }

    const searchEl = document.getElementById('bc8LoginSearch');
    if (searchEl) {
      searchEl.addEventListener('input', () => {
        state.loginSearch = searchEl.value || '';
        const pos = searchEl.selectionStart;
        renderAll();
        const next = document.getElementById('bc8LoginSearch');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (e) { }
        }
      });
    }

    document.querySelectorAll('[data-bc8-login-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.loginRoleFilter = btn.getAttribute('data-bc8-login-role') || 'all';
        renderAll();
      });
    });

    document.querySelectorAll('[data-bc8-pick-member]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-bc8-pick-member');
        const found = state.members.find((m) => m.id === id);
        if (found) setLoggedInMember(found);
      });
    });
  }

  function renderDashboardHtml() {
    const stats = computeDailyStats();
    const todayIso = getTodayIso();
    const isToday = state.selectedDate === todayIso;
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);

    const q = stripVn(state.searchQuery);
    const visibleRows = stats.rows.filter(({ member, stateTag }) => {
      if (state.filter === 'nv' && member.role !== 'nv') return false;
      if (state.filter === 'pg' && member.role !== 'pg') return false;
      if (state.filter === 'done' && stateTag !== 'done') return false;
      if (state.filter === 'off' && stateTag !== 'off') return false;
      if (state.filter === 'pending' && stateTag !== 'pending') return false;
      if (q && !stripVn(`${member.name} ${member.code} ${member.area}`).includes(q)) return false;
      return true;
    });

    const cardsHtml = !state.members.length
      ? `<div class="bc8-board-empty">
          <strong>Chưa có nhân viên / PG nào trong danh sách.</strong>
          <span>Bấm <b>⚙️ Quản trị</b> ở góc trên để thêm danh sách Nhân viên &amp; PG siêu thị.</span>
          <button type="button" class="bc8-btn bc8-btn-primary" id="bc8BoardEmptyAdminBtn">⚙️ Thêm NV / PG ngay</button>
        </div>`
      : (visibleRows.length
        ? visibleRows.map(({ member, record, stateTag }, idx) => {
          const shownPhotoCount = record ? (record.photos.length || record.photoCount || 0) : 0;
          const statusBadge = stateTag === 'done'
            ? `<span class="bc8-status-pill is-done">✅ Đã nộp ${shownPhotoCount} ảnh</span>`
            : (stateTag === 'off'
              ? `<span class="bc8-status-pill is-off">🏖️ NGÀY OFF</span>`
              : `<span class="bc8-status-pill is-pending">⏳ Chưa báo cáo</span>`);

          const timeBadge = record
            ? `<span class="bc8-time-pill${stateTag === 'off' ? ' is-off' : ''}">🕒 ${stateTag === 'off' ? 'Báo OFF' : 'Báo cáo'} lúc ${formatDateTimeShort(record.updatedAt)}</span>`
            : '';

          const thumbsHtml = (stateTag === 'done' && record && record.photosExpired)
            ? `<div class="bc8-expired-note">🧹 Đã tự động dọn ${shownPhotoCount} ảnh sau ${state.retentionDays} ngày để giải phóng dung lượng Firebase (vẫn giữ nguyên lịch sử &amp; giờ báo cáo).</div>`
            : ((stateTag === 'done' && record && record.photos.length)
              ? `<div class="bc8-thumb-grid">
                  ${record.photos.map((p, pIdx) => {
                    const thumbSrc = state.thumbCache.get(p.id) || p.thumbUrl || state.hdCache.get(p.id) || '';
                    return `
                      <div class="bc8-thumb-wrap">
                        <button type="button" class="bc8-thumb-btn" data-bc8-photo-id="${escapeHtml(p.id)}" data-bc8-lightbox-member="${escapeHtml(member.id)}" data-bc8-lightbox-idx="${pIdx}" title="Bấm xem ảnh rõ nét">
                          ${thumbSrc
                            ? `<img class="bc8-thumb-img" src="${thumbSrc}" alt="Ảnh 8NTTT ${pIdx + 1}" loading="lazy" decoding="async">`
                            : `<span class="bc8-thumb-loading">⏳</span>`}
                        </button>
                        ${state.isAdmin ? `<button type="button" class="bc8-thumb-del" data-bc8-del-photo-member="${escapeHtml(member.id)}" data-bc8-del-photo-id="${escapeHtml(p.id)}" data-bc8-del-photo-idx="${pIdx}" title="Xóa ảnh #${pIdx + 1}" aria-label="Xóa ảnh #${pIdx + 1}">✕</button>` : ''}
                      </div>`;
                  }).join('')}
                </div>`
              : '');

          const offBannerHtml = stateTag === 'off'
            ? `<div class="bc8-off-note-box">🏖️ <strong>Ngày OFF</strong> — Đã ẩn mục chụp hình (xác nhận lúc <strong>${formatTimeHm(record.updatedAt)}</strong>).${record && record.note ? ` <span class="bc8-off-reason">Ghi chú: ${escapeHtml(record.note)}</span>` : ''}</div>`
            : '';

          const noteHtml = (stateTag === 'done' && record && record.note)
            ? `<div class="bc8-card-note">📝 ${escapeHtml(record.note)}</div>`
            : '';

          return `
            <article class="bc8-member-card is-${stateTag}">
              <div class="bc8-card-head">
                <div class="bc8-card-ident">
                  <span class="bc8-stt-badge is-${member.role}">${idx + 1}</span>
                  <div class="bc8-card-title-wrap">
                    <div class="bc8-card-name-row">
                      <strong class="bc8-card-name">${escapeHtml(member.name)}</strong>
                      <span class="bc8-role-pill is-${member.role}">${member.role === 'pg' ? 'PG' : 'NV'}</span>
                    </div>
                    <div class="bc8-card-meta-row">
                      ${(member.code || member.area) ? `<span class="bc8-card-meta">${[member.code, member.area].filter(Boolean).map(escapeHtml).join(' • ')}</span>` : ''}
                      ${timeBadge}
                    </div>
                  </div>
                </div>
                <div class="bc8-card-head-right">
                  ${statusBadge}
                  <div class="bc8-card-actions">
                    <button type="button" class="bc8-btn bc8-btn-sm${stateTag === 'pending' ? ' bc8-btn-primary' : ''}" data-bc8-open-report="${escapeHtml(member.id)}" data-bc8-init-status="${stateTag === 'off' ? 'off' : 'working'}">
                      ${stateTag === 'pending' ? '📸 Chụp báo cáo' : (stateTag === 'done' ? '📷 Thêm / Sửa' : '✏️ Sửa')}
                    </button>
                    ${stateTag === 'pending' ? `<button type="button" class="bc8-btn bc8-btn-sm bc8-btn-off" data-bc8-open-report="${escapeHtml(member.id)}" data-bc8-init-status="off" title="Chọn Ngày OFF">🏖️ Ngày OFF</button>` : ''}
                    ${(state.isAdmin && record) ? `<button type="button" class="bc8-btn bc8-btn-sm bc8-btn-danger-outline" data-bc8-delete-report="${escapeHtml(member.id)}" title="Quản trị xóa báo cáo">🗑️</button>` : ''}
                  </div>
                </div>
              </div>
              ${thumbsHtml}
              ${offBannerHtml}
              ${noteHtml}
            </article>`;
        }).join('')
        : `<div class="bc8-no-match">Không có nhân sự nào khớp bộ lọc hiện tại.</div>`);

    return `
      <!-- Header Banner -->
      <header class="bc8-hero">
        <div class="bc8-hero-top">
          <div class="bc8-hero-left">
            <h2 class="bc8-hero-title">📸 BÁO CÁO HÌNH ẢNH 8NTTT</h2>
            ${state.isAdmin ? `<div class="bc8-hero-user-row"><span class="bc8-user-chip is-admin">👑 Chế độ Quản trị (Cấu hình DS NV / PG)</span></div>` : ''}
          </div>
          <div class="bc8-hero-actions">
            <button type="button" class="bc8-btn bc8-btn-sm bc8-btn-glass" id="bc8BtnExportPng">🖼️ Xuất ảnh</button>
            <button type="button" class="bc8-btn bc8-btn-sm bc8-btn-glass" id="bc8BtnCopyLink">🔗 Link</button>
            <button type="button" class="bc8-btn bc8-btn-sm ${state.isAdmin ? 'bc8-btn-gold' : 'bc8-btn-glass'}" id="bc8BtnAdmin">⚙️ Quản trị${state.isAdmin ? ' ✓' : ''}</button>
          </div>
        </div>

        <!-- Thanh chọn ngày (Auto hiển thị ngày hiện tại) -->
        <div class="bc8-date-bar">
          <div class="bc8-date-nav">
            <button type="button" class="bc8-date-step" id="bc8DatePrev" aria-label="Ngày trước">◀</button>
            <label class="bc8-date-picker-wrap">
              <span class="bc8-date-label">📅 ${escapeHtml(dowVn)}, ${escapeHtml(dateVn)}</span>
              ${isToday ? '<span class="bc8-today-pill">Hôm nay</span>' : ''}
              <input type="date" id="bc8DateInput" class="bc8-date-native" value="${escapeHtml(state.selectedDate)}" aria-label="Chọn ngày báo cáo">
            </label>
            <button type="button" class="bc8-date-step" id="bc8DateNext" aria-label="Ngày sau">▶</button>
            ${!isToday ? '<button type="button" class="bc8-btn bc8-btn-sm bc8-btn-gold" id="bc8DateToday">↺ Hôm nay</button>' : ''}
          </div>
          <div class="bc8-sync-pill" aria-live="polite">
            <span id="bc8SyncDot" class="bc8-sync-dot${state.syncStatus === 'online' ? ' is-online' : (state.syncStatus === 'syncing' ? ' is-syncing' : (state.syncStatus === 'error' ? ' is-error' : ''))}"></span>
            <span id="bc8SyncText">${escapeHtml(state.syncMessage)}</span>
          </div>
        </div>
      </header>

      <!-- KPI tổng quan trong ngày -->
      <section class="bc8-kpi-grid">
        <div class="bc8-kpi-card">
          <span class="bc8-kpi-lbl">TỔNG NV / PG</span>
          <strong class="bc8-kpi-val">${stats.total}</strong>
          <span class="bc8-kpi-sub">${stats.nvCount} NV • ${stats.pgCount} PG</span>
        </div>
        <div class="bc8-kpi-card is-done">
          <span class="bc8-kpi-lbl">ĐÃ BÁO CÁO ẢNH</span>
          <strong class="bc8-kpi-val">${stats.doneCount}/${stats.activeRequired}</strong>
          <span class="bc8-kpi-sub">${stats.pct}% • ${stats.totalPhotos} ảnh</span>
        </div>
        <div class="bc8-kpi-card is-off">
          <span class="bc8-kpi-lbl">NGÀY OFF</span>
          <strong class="bc8-kpi-val">${stats.offCount}</strong>
          <span class="bc8-kpi-sub">Ẩn mục chụp hình</span>
        </div>
        <div class="bc8-kpi-card is-pending">
          <span class="bc8-kpi-lbl">CHƯA BÁO CÁO</span>
          <strong class="bc8-kpi-val">${stats.pendingCount}</strong>
          <span class="bc8-kpi-sub">Đang chờ nộp ảnh</span>
        </div>
      </section>

      <!-- Bộ lọc & tìm kiếm -->
      <section class="bc8-filter-bar">
        <div class="bc8-filter-pills">
          <button type="button" class="bc8-pill-tab${state.filter === 'all' ? ' is-active' : ''}" data-bc8-filter="all">Tất cả (${stats.total})</button>
          <button type="button" class="bc8-pill-tab${state.filter === 'nv' ? ' is-active' : ''}" data-bc8-filter="nv">NV (${stats.nvCount})</button>
          <button type="button" class="bc8-pill-tab${state.filter === 'pg' ? ' is-active' : ''}" data-bc8-filter="pg">PG (${stats.pgCount})</button>
          <button type="button" class="bc8-pill-tab is-done${state.filter === 'done' ? ' is-active' : ''}" data-bc8-filter="done">✅ Đã nộp (${stats.doneCount})</button>
          <button type="button" class="bc8-pill-tab is-off${state.filter === 'off' ? ' is-active' : ''}" data-bc8-filter="off">🏖️ Ngày OFF (${stats.offCount})</button>
          <button type="button" class="bc8-pill-tab is-pending${state.filter === 'pending' ? ' is-active' : ''}" data-bc8-filter="pending">⏳ Chưa nộp (${stats.pendingCount})</button>
        </div>
        <input type="search" id="bc8BoardSearch" class="bc8-input bc8-search-box" placeholder="🔍 Tìm nhân viên / PG / khu vực..." value="${escapeHtml(state.searchQuery)}">
      </section>

      <!-- Danh sách báo cáo từng NV / PG -->
      <section class="bc8-board-list">${cardsHtml}</section>
    `;
  }

  function bindDashboardEvents() {
    const btnSwitch = document.getElementById('bc8BtnSwitchUser');
    if (btnSwitch) btnSwitch.addEventListener('click', logoutCurrentMember);

    const btnAdmin = document.getElementById('bc8BtnAdmin');
    if (btnAdmin) btnAdmin.addEventListener('click', openAdminEntry);

    const btnEmptyAdmin = document.getElementById('bc8BoardEmptyAdminBtn');
    if (btnEmptyAdmin) btnEmptyAdmin.addEventListener('click', openAdminEntry);

    const btnExport = document.getElementById('bc8BtnExportPng');
    if (btnExport) btnExport.addEventListener('click', openExportPngFlow);

    const btnCopyLink = document.getElementById('bc8BtnCopyLink');
    if (btnCopyLink) btnCopyLink.addEventListener('click', copyDirectLink);

    const prevBtn = document.getElementById('bc8DatePrev');
    if (prevBtn) prevBtn.addEventListener('click', () => changeSelectedDate(shiftIsoDate(state.selectedDate, -1)));
    const nextBtn = document.getElementById('bc8DateNext');
    if (nextBtn) nextBtn.addEventListener('click', () => changeSelectedDate(shiftIsoDate(state.selectedDate, 1)));
    const todayBtn = document.getElementById('bc8DateToday');
    if (todayBtn) todayBtn.addEventListener('click', () => changeSelectedDate(getTodayIso()));
    const dateInp = document.getElementById('bc8DateInput');
    if (dateInp) dateInp.addEventListener('change', () => { if (dateInp.value) changeSelectedDate(dateInp.value); });

    document.querySelectorAll('[data-bc8-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filter = btn.getAttribute('data-bc8-filter') || 'all';
        renderAll();
      });
    });

    const searchInp = document.getElementById('bc8BoardSearch');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        state.searchQuery = searchInp.value || '';
        const pos = searchInp.selectionStart;
        renderAll();
        const next = document.getElementById('bc8BoardSearch');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (e) { }
        }
      });
    }

    document.querySelectorAll('[data-bc8-open-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mId = btn.getAttribute('data-bc8-open-report');
        const initSt = btn.getAttribute('data-bc8-init-status') || 'working';
        openReportModal(mId, initSt);
      });
    });

    document.querySelectorAll('[data-bc8-delete-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mId = btn.getAttribute('data-bc8-delete-report');
        if (mId) deleteMemberReport(mId);
      });
    });

    document.querySelectorAll('[data-bc8-del-photo-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mId = btn.getAttribute('data-bc8-del-photo-member');
        const pId = btn.getAttribute('data-bc8-del-photo-id');
        const pIdx = Number(btn.getAttribute('data-bc8-del-photo-idx')) || 0;
        if (mId && pId) deleteSinglePhotoFromReport(mId, pId, pIdx);
      });
    });

    document.querySelectorAll('[data-bc8-lightbox-member]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mId = btn.getAttribute('data-bc8-lightbox-member');
        const idx = Number(btn.getAttribute('data-bc8-lightbox-idx')) || 0;
        openLightboxForMember(mId, idx);
      });
    });
  }

  // ========================================================================
  // MODAL BÁO CÁO (CHỤP NHIỀU HÌNH / THƯ VIỆN / CHẾ ĐỘ OFF ẨN MỤC CHỤP HÌNH)
  // ========================================================================
  function openReportModal(memberId, initialStatus = '') {
    const member = state.members.find((m) => m.id === memberId);
    if (!member) return;
    if (!canModifyMemberReport(member.id)) {
      showBc8Toast('⛔ Chỉ chính nhân sự đó hoặc Quản trị mới có quyền sửa báo cáo.', 'error');
      return;
    }
    const existing = normalizeReportRecord(state.reportsMap[member.id], member.id);
    state.reportTargetMemberId = member.id;
    state.reportDraftStatus = (initialStatus === 'off' || initialStatus === 'working')
      ? initialStatus
      : (existing ? existing.status : 'working');
    state.reportDraftNote = existing ? existing.note : '';
    state.reportDraftError = '';
    state.reportCompressingCount = 0;
    state.reportSubmitting = false;
    state.reportUploadProgress = '';
    state.reportDraftPhotos = (existing && existing.status === 'working')
      ? existing.photos.map((p) => ({
        photoId: p.id,
        thumbUrl: state.thumbCache.get(p.id) || p.thumbUrl || state.hdCache.get(p.id) || '',
        fullUrl: state.hdCache.get(p.id) || '',
        isExisting: true,
        sizeBytes: 0
      }))
      : [];
    state.reportModalOpen = true;
    renderReportModal();
  }

  function closeReportModal() {
    if (state.reportSubmitting) return;
    state.reportModalOpen = false;
    state.reportTargetMemberId = '';
    state.reportDraftPhotos = [];
    state.reportDraftNote = '';
    state.reportDraftError = '';
    renderReportModal();
  }

  function renderReportModal() {
    const host = document.getElementById('bc8ReportModalHost');
    if (!host) return;
    if (!state.reportModalOpen) {
      host.innerHTML = '';
      return;
    }
    const member = state.members.find((m) => m.id === state.reportTargetMemberId);
    if (!member) {
      host.innerHTML = '';
      return;
    }
    const isOff = state.reportDraftStatus === 'off';
    const photoCount = state.reportDraftPhotos.length;
    const pendingTotalCount = photoCount + state.reportCompressingCount;
    const remainingSlots = Math.max(0, BC8_MAX_PHOTOS_PER_REPORT - pendingTotalCount);
    const canAddMore = remainingSlots > 0;
    const isAtLimit = photoCount === BC8_MAX_PHOTOS_PER_REPORT;
    const isOverLimit = photoCount > BC8_MAX_PHOTOS_PER_REPORT;
    const existingRec = normalizeReportRecord(state.reportsMap[member.id], member.id);
    const hasLockedSavedPhotos = Boolean(!state.isAdmin && existingRec && existingRec.status === 'working' && existingRec.photos.length > 0);

    // Phần chụp & thêm hình CHỈ HIỂN THỊ khi KHÔNG chọn OFF!
    const photoSectionHtml = isOff
      ? `
        <div class="bc8-off-confirm-box" id="bc8OffModeBanner">
          <div class="bc8-off-confirm-icon">🏖️</div>
          <div class="bc8-off-confirm-text">
            <strong>Đang chọn chế độ Ngày OFF</strong>
            <span>Mục chụp hình &amp; chọn ảnh 8NTTT đã được tự động ẩn. Bấm <b>Xác nhận Ngày OFF</b> để lưu nhanh.</span>
          </div>
        </div>
      `
      : `
        <div class="bc8-photo-section" id="bc8PhotoCaptureSection">
          <div class="bc8-photo-sec-head">
            <label class="bc8-field-lbl">Hình ảnh 8NTTT <span class="bc8-req">*</span></label>
            <span class="bc8-photo-counter${isOverLimit ? ' is-over' : (isAtLimit ? ' is-full' : '')}">${photoCount}/${BC8_MAX_PHOTOS_PER_REPORT} ảnh (tối đa ${BC8_MAX_PHOTOS_PER_REPORT})</span>
          </div>

          <div class="bc8-capture-grid">
            <button type="button" class="bc8-capture-btn is-camera" id="bc8BtnCamera"${!canAddMore || state.reportSubmitting ? ' disabled' : ''}>
              <span class="bc8-capture-ico">📷</span>
              <strong>Chụp ảnh</strong>
              <span>${canAddMore ? `Còn thêm được ${remainingSlots} ảnh` : `Đã đủ tối đa ${BC8_MAX_PHOTOS_PER_REPORT} ảnh`}</span>
            </button>
            <button type="button" class="bc8-capture-btn is-gallery" id="bc8BtnGallery"${!canAddMore || state.reportSubmitting ? ' disabled' : ''}>
              <span class="bc8-capture-ico">🖼️</span>
              <strong>Thêm từ thư viện</strong>
              <span>${canAddMore ? `Chọn tối đa ${BC8_MAX_PHOTOS_PER_REPORT} ảnh/ngày` : 'Bấm ✕ ở ảnh cũ để đổi ảnh'}</span>
            </button>
            <input type="file" id="bc8InputCamera" accept="image/*" capture="environment" class="bc8-hidden-input">
            <input type="file" id="bc8InputGallery" accept="image/*" multiple class="bc8-hidden-input">
          </div>

          ${isOverLimit ? `<div class="bc8-form-error">⚠️ Đang có ${photoCount}/${BC8_MAX_PHOTOS_PER_REPORT} ảnh — vui lòng bấm dấu <strong>✕</strong> xóa bớt ${photoCount - BC8_MAX_PHOTOS_PER_REPORT} ảnh để lưu.</div>` : ''}
          ${state.reportCompressingCount > 0 ? `<div class="bc8-compress-banner">⚡ Đang tối ưu tốc độ ${state.reportCompressingCount} ảnh (WebP/HD siêu nhẹ)...</div>` : ''}

          ${photoCount > 0 ? `
            <div class="bc8-draft-grid">
              ${state.reportDraftPhotos.map((p, idx) => `
                <div class="bc8-draft-item${p.isExisting ? ' is-saved' : ''}">
                  ${p.thumbUrl || p.fullUrl
                    ? `<img class="bc8-draft-img" src="${p.thumbUrl || p.fullUrl}" alt="Ảnh ${idx + 1}">`
                    : `<div class="bc8-draft-placeholder">⏳</div>`}
                  <span class="bc8-draft-num">#${idx + 1}</span>
                  <button type="button" class="bc8-draft-remove" data-bc8-remove-draft="${idx}" title="Xóa ảnh #${idx + 1}" aria-label="Xóa ảnh ${idx + 1}"${state.reportSubmitting ? ' disabled' : ''}>✕</button>
                </div>`
              ).join('')}
            </div>` : `<div class="bc8-draft-empty">Chưa có ảnh nào — bấm <strong>📷 Chụp ảnh</strong> hoặc <strong>🖼️ Thêm từ thư viện</strong> (hỗ trợ dán ảnh Ctrl+V trên máy tính).</div>`}
        </div>
      `;

    host.innerHTML = `
      <div class="bc8-modal-backdrop" id="bc8ReportBackdrop" role="dialog" aria-modal="true">
        <div class="bc8-modal-card">
          <div class="bc8-modal-head">
            <div>
              <h3>📸 Báo cáo 8NTTT — ${escapeHtml(member.name)}</h3>
              <p>${escapeHtml(getWeekdayLabelVn(state.selectedDate))}, ngày ${escapeHtml(formatDateVn(state.selectedDate))} • ${member.role === 'pg' ? 'PG' : 'Nhân viên'}${member.area ? ` • ${escapeHtml(member.area)}` : ''}</p>
            </div>
            <button type="button" class="bc8-modal-close" id="bc8ReportClose" aria-label="Đóng">✕</button>
          </div>

          <div class="bc8-modal-body">
            <!-- Chuyển chế độ Đi làm / Ngày OFF -->
            <div class="bc8-status-switch" role="tablist" aria-label="Trạng thái làm việc">
              <button type="button" class="bc8-switch-btn${!isOff ? ' is-active is-working' : ''}" id="bc8ModeWorking" data-bc8-mode="working"${state.reportSubmitting ? ' disabled' : ''}>
                📸 Đi làm — Chụp hình 8NTTT
              </button>
              <button type="button" class="bc8-switch-btn${isOff ? ' is-active is-off' : ''}" id="bc8ModeOff" data-bc8-mode="off"${state.reportSubmitting || hasLockedSavedPhotos ? ' disabled' : ''} title="${hasLockedSavedPhotos ? 'Đã có ảnh báo cáo — chỉ Quản trị mới có quyền xóa hoặc đổi sang Ngày OFF' : 'Chọn Ngày OFF'}">
                🏖️ Ngày OFF
              </button>
            </div>

            ${photoSectionHtml}

            <div class="bc8-field-group">
              <label class="bc8-field-lbl" for="bc8ReportNoteInput">${isOff ? 'Lý do / Ghi chú ngày OFF (không bắt buộc)' : 'Ghi chú thêm (không bắt buộc)'}</label>
              <textarea id="bc8ReportNoteInput" class="bc8-textarea" rows="2" placeholder="${isOff ? 'VD: OFF tuần, nghỉ phép...' : 'VD: Đã vệ sinh kệ Tivi, bổ sung bảng giá đủ...'}"${state.reportSubmitting ? ' disabled' : ''}>${escapeHtml(state.reportDraftNote)}</textarea>
            </div>

            ${state.reportDraftError ? `<div class="bc8-form-error">⚠️ ${escapeHtml(state.reportDraftError)}</div>` : ''}
            ${state.reportUploadProgress ? `<div class="bc8-upload-progress">${escapeHtml(state.reportUploadProgress)}</div>` : ''}
          </div>

          <div class="bc8-modal-foot">
            <button type="button" class="bc8-btn" id="bc8ReportCancel"${state.reportSubmitting ? ' disabled' : ''}>Hủy</button>
            <button type="button" class="bc8-btn ${isOff ? 'bc8-btn-off-solid' : 'bc8-btn-primary'}" id="bc8ReportSubmit"${state.reportSubmitting || state.reportCompressingCount > 0 ? ' disabled' : ''}>
              ${state.reportSubmitting
                ? '⏳ Đang lưu...'
                : (isOff ? '🏖️ Xác nhận Ngày OFF' : `🚀 Lưu báo cáo (${photoCount} ảnh)`)}
            </button>
          </div>
        </div>
      </div>
    `;

    const backdrop = document.getElementById('bc8ReportBackdrop');
    if (backdrop) backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeReportModal(); });
    const btnClose = document.getElementById('bc8ReportClose');
    if (btnClose) btnClose.addEventListener('click', closeReportModal);
    const btnCancel = document.getElementById('bc8ReportCancel');
    if (btnCancel) btnCancel.addEventListener('click', closeReportModal);

    const btnWorking = document.getElementById('bc8ModeWorking');
    if (btnWorking) {
      btnWorking.addEventListener('click', () => {
        if (state.reportDraftStatus === 'working') return;
        state.reportDraftStatus = 'working';
        state.reportDraftError = '';
        renderReportModal();
      });
    }
    const btnOff = document.getElementById('bc8ModeOff');
    if (btnOff) {
      btnOff.addEventListener('click', () => {
        if (hasLockedSavedPhotos) {
          showBc8Toast('🔒 Đã có ảnh báo cáo — chỉ Quản trị mới có quyền xóa hoặc đổi sang Ngày OFF.', 'info');
          return;
        }
        if (state.reportDraftStatus === 'off') return;
        state.reportDraftStatus = 'off';
        state.reportDraftError = '';
        renderReportModal();
      });
    }

    const inpCamera = document.getElementById('bc8InputCamera');
    const inpGallery = document.getElementById('bc8InputGallery');
    const btnCamera = document.getElementById('bc8BtnCamera');
    const btnGallery = document.getElementById('bc8BtnGallery');

    if (btnCamera && inpCamera) btnCamera.addEventListener('click', () => inpCamera.click());
    if (btnGallery && inpGallery) btnGallery.addEventListener('click', () => inpGallery.click());
    if (inpCamera) {
      inpCamera.addEventListener('change', async () => {
        const files = inpCamera.files;
        if (files && files.length) await handleAddDraftFiles(files);
        inpCamera.value = '';
      });
    }
    if (inpGallery) {
      inpGallery.addEventListener('change', async () => {
        const files = inpGallery.files;
        if (files && files.length) await handleAddDraftFiles(files);
        inpGallery.value = '';
      });
    }

    host.querySelectorAll('[data-bc8-remove-draft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-bc8-remove-draft'));
        if (Number.isInteger(idx) && idx >= 0 && idx < state.reportDraftPhotos.length) {
          state.reportDraftPhotos.splice(idx, 1);
          state.reportDraftError = '';
          renderReportModal();
        }
      });
    });

    const noteEl = document.getElementById('bc8ReportNoteInput');
    if (noteEl) {
      noteEl.addEventListener('input', () => {
        state.reportDraftNote = noteEl.value || '';
      });
    }

    const btnSubmit = document.getElementById('bc8ReportSubmit');
    if (btnSubmit) btnSubmit.addEventListener('click', submitCurrentReport);
  }

  // ========================================================================
  // LIGHTBOX XEM ẢNH HD (HIỆN NGAY THUMB + TỰ NÂNG LÊN HD TỪ INDEXEDDB/CLOUD)
  // ========================================================================
  function openLightboxForMember(memberId, startIdx = 0) {
    const rec = normalizeReportRecord(state.reportsMap[memberId], memberId);
    if (!rec || !rec.photos.length) return;
    state.lightboxItems = rec.photos.map((p, idx) => ({
      photoId: p.id,
      thumbUrl: state.thumbCache.get(p.id) || p.thumbUrl || '',
      fullUrl: state.hdCache.get(p.id) || '',
      caption: `${rec.memberName} (${rec.memberRole === 'pg' ? 'PG' : 'NV'}) • Ảnh ${idx + 1}/${rec.photos.length} • ${formatTimeHm(rec.updatedAt)}`
    }));
    state.lightboxIndex = Math.max(0, Math.min(startIdx, state.lightboxItems.length - 1));
    state.lightboxOpen = true;
    renderLightbox();

    // Tải ảnh HD ngay cho ảnh hiện tại + tải trước ảnh kế tiếp để lướt mượt 0ms!
    const active = state.lightboxItems[state.lightboxIndex];
    if (active && !active.fullUrl) loadPhotoHd(active.photoId);
    const next = state.lightboxItems[state.lightboxIndex + 1];
    if (next && !next.fullUrl) loadPhotoHd(next.photoId);
  }

  function closeLightbox() {
    state.lightboxOpen = false;
    state.lightboxItems = [];
    renderLightbox();
  }

  function stepLightbox(delta) {
    if (!state.lightboxItems.length) return;
    state.lightboxIndex = (state.lightboxIndex + delta + state.lightboxItems.length) % state.lightboxItems.length;
    renderLightbox();
    const cur = state.lightboxItems[state.lightboxIndex];
    if (cur && !cur.fullUrl) loadPhotoHd(cur.photoId);
    const next = state.lightboxItems[(state.lightboxIndex + 1) % state.lightboxItems.length];
    if (next && !next.fullUrl) loadPhotoHd(next.photoId);
  }

  function renderLightbox() {
    const host = document.getElementById('bc8LightboxHost');
    if (!host) return;
    if (!state.lightboxOpen || !state.lightboxItems.length) {
      host.innerHTML = '';
      return;
    }
    const item = state.lightboxItems[state.lightboxIndex];
    const src = item.fullUrl || item.thumbUrl;
    const isHdReady = Boolean(item.fullUrl);

    host.innerHTML = `
      <div class="bc8-lightbox-backdrop" id="bc8LightboxBackdrop" role="dialog" aria-modal="true">
        <div class="bc8-lightbox-top">
          <span class="bc8-lightbox-caption">${escapeHtml(item.caption)}${!isHdReady ? ' • Đang tải nét HD...' : ''}</span>
          <div class="bc8-lightbox-tools">
            ${src ? `<a class="bc8-btn bc8-btn-sm bc8-btn-glass" href="${src}" download="8nttt_${escapeHtml(state.selectedDate)}_${state.lightboxIndex + 1}.jpg">⬇️ Tải</a>` : ''}
            <button type="button" class="bc8-btn bc8-btn-sm bc8-btn-glass" id="bc8LbClose">✕ Đóng</button>
          </div>
        </div>
        <div class="bc8-lightbox-stage">
          ${state.lightboxItems.length > 1 ? '<button type="button" class="bc8-lb-nav is-prev" id="bc8LbPrev" aria-label="Ảnh trước">‹</button>' : ''}
          ${src ? `<img class="bc8-lb-img${isHdReady ? ' is-hd' : ' is-preview'}" src="${src}" alt="Ảnh báo cáo 8NTTT">` : '<div class="bc8-lb-loading">⏳ Đang tải ảnh...</div>'}
          ${state.lightboxItems.length > 1 ? '<button type="button" class="bc8-lb-nav is-next" id="bc8LbNext" aria-label="Ảnh tiếp">›</button>' : ''}
        </div>
      </div>
    `;

    const bg = document.getElementById('bc8LightboxBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closeLightbox(); });
    const btnClose = document.getElementById('bc8LbClose');
    if (btnClose) btnClose.addEventListener('click', closeLightbox);
    const btnPrev = document.getElementById('bc8LbPrev');
    if (btnPrev) btnPrev.addEventListener('click', () => stepLightbox(-1));
    const btnNext = document.getElementById('bc8LbNext');
    if (btnNext) btnNext.addEventListener('click', () => stepLightbox(1));
  }

  // ========================================================================
  // PIN & MODAL QUẢN TRỊ CẤU HÌNH DANH SÁCH NV / PG
  // ========================================================================
  function openAdminEntry() {
    if (state.isAdmin) {
      state.adminModalOpen = true;
      renderAdminModal();
      return;
    }
    state.pinError = '';
    state.pinModalOpen = true;
    renderPinModal();
  }

  function closePinModal() {
    state.pinModalOpen = false;
    state.pinError = '';
    renderPinModal();
  }

  function verifyAdminPin(rawPin) {
    const clean = String(rawPin || '').trim();
    if (!clean) {
      state.pinError = 'Vui lòng nhập mã PIN Quản trị.';
      renderPinModal();
      return false;
    }
    const targetHash = state.adminPinHash || BC8_DEFAULT_PIN_HASH;
    if (hashPin(clean) !== targetHash) {
      state.pinError = 'Mã PIN không đúng. Vui lòng thử lại.';
      renderPinModal();
      return false;
    }
    state.pinModalOpen = false;
    state.pinError = '';
    setAdminSession(true);
    state.adminModalOpen = true;
    renderPinModal();
    renderAdminModal();
    showBc8Toast('👑 Đã mở chế độ Quản trị Báo cáo 8NTTT!', 'success');
    return true;
  }

  function renderPinModal() {
    const host = document.getElementById('bc8PinModalHost');
    if (!host) return;
    if (!state.pinModalOpen) {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = `
      <div class="bc8-modal-backdrop" id="bc8PinBackdrop" role="dialog" aria-modal="true">
        <div class="bc8-modal-card bc8-modal-sm">
          <div class="bc8-modal-head">
            <div>
              <h3>🔐 Xác thực Quản trị 8NTTT</h3>
              <p>Nhập mã PIN để cấu hình danh sách NV / PG &amp; quản trị báo cáo</p>
            </div>
            <button type="button" class="bc8-modal-close" id="bc8PinClose" aria-label="Đóng">✕</button>
          </div>
          <form class="bc8-modal-body" id="bc8PinForm">
            <label class="bc8-field-lbl" for="bc8PinInput">Mã PIN Quản trị</label>
            <input type="password" inputmode="numeric" id="bc8PinInput" class="bc8-input" placeholder="Nhập mã PIN..." autocomplete="off" autofocus>
            ${state.pinError ? `<div class="bc8-form-error">⚠️ ${escapeHtml(state.pinError)}</div>` : ''}
            <div class="bc8-modal-foot-inline">
              <button type="button" class="bc8-btn" id="bc8PinCancel">Hủy</button>
              <button type="submit" class="bc8-btn bc8-btn-primary">🔓 Xác nhận</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const bg = document.getElementById('bc8PinBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closePinModal(); });
    const btnClose = document.getElementById('bc8PinClose');
    if (btnClose) btnClose.addEventListener('click', closePinModal);
    const btnCancel = document.getElementById('bc8PinCancel');
    if (btnCancel) btnCancel.addEventListener('click', closePinModal);
    const form = document.getElementById('bc8PinForm');
    const inp = document.getElementById('bc8PinInput');
    if (inp) setTimeout(() => { try { inp.focus(); } catch (e) { } }, 40);
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        verifyAdminPin(inp ? inp.value : '');
      });
    }
  }

  function closeAdminModal() {
    state.adminModalOpen = false;
    state.adminEditingMemberId = '';
    renderAdminModal();
  }

  function renderAdminModal() {
    const host = document.getElementById('bc8AdminModalHost');
    if (!host) return;
    if (!state.adminModalOpen || !state.isAdmin) {
      host.innerHTML = '';
      return;
    }

    const editing = state.adminEditingMemberId
      ? state.members.find((m) => m.id === state.adminEditingMemberId)
      : null;
    const nvCount = state.members.filter((m) => m.role === 'nv').length;
    const pgCount = state.members.filter((m) => m.role === 'pg').length;

    const tabMembersHtml = `
      <form class="bc8-admin-form" id="bc8AdminMemberForm">
        <div class="bc8-admin-form-title">${editing ? `✏️ Đang sửa: ${escapeHtml(editing.name)}` : '➕ Thêm Nhân viên / PG mới'}</div>
        <div class="bc8-admin-grid">
          <input type="text" id="bc8AdmName" class="bc8-input" placeholder="Họ tên NV / PG *" value="${editing ? escapeHtml(editing.name) : ''}" required>
          <select id="bc8AdmRole" class="bc8-input">
            <option value="nv"${!editing || editing.role === 'nv' ? ' selected' : ''}>Nhân viên (NV)</option>
            <option value="pg"${editing && editing.role === 'pg' ? ' selected' : ''}>PG Hãng (PG)</option>
          </select>
          <input type="text" id="bc8AdmCode" class="bc8-input" placeholder="Mã NV / Hãng (tùy chọn)" value="${editing ? escapeHtml(editing.code) : ''}">
          <input type="text" id="bc8AdmArea" class="bc8-input" placeholder="Khu vực 8NTTT (tùy chọn)" value="${editing ? escapeHtml(editing.area) : ''}">
        </div>
        <div class="bc8-admin-form-actions">
          ${editing ? '<button type="button" class="bc8-btn bc8-btn-sm" id="bc8AdmCancelEdit">Hủy sửa</button>' : ''}
          <button type="submit" class="bc8-btn bc8-btn-sm bc8-btn-primary">${editing ? '💾 Cập nhật' : '➕ Thêm vào danh sách'}</button>
        </div>
      </form>

      <details class="bc8-bulk-box">
        <summary>📋 Dán nhanh nhiều NV / PG cùng lúc (từ Excel / Zalo)</summary>
        <div class="bc8-bulk-inner">
          <div class="bc8-bulk-row">
            <span>Vai trò mặc định:</span>
            <select id="bc8BulkRoleSel" class="bc8-input bc8-input-sm">
              <option value="nv"${state.adminBulkRole === 'nv' ? ' selected' : ''}>Nhân viên (NV)</option>
              <option value="pg"${state.adminBulkRole === 'pg' ? ' selected' : ''}>PG Hãng (PG)</option>
            </select>
            <button type="button" class="bc8-btn bc8-btn-sm" id="bc8BtnImportNttt8">📥 Nạp từ Sơ đồ 8NTTT</button>
          </div>
          <textarea id="bc8BulkTextarea" class="bc8-textarea" rows="4" placeholder="Mỗi dòng 1 người, VD:&#10;Nguyễn Thị Nhạn | NV | 12803 | Tivi&#10;Trần Thị B | PG | Samsung | Tủ lạnh&#10;Hoặc dán danh sách tên đơn giản mỗi dòng 1 tên"></textarea>
          <div class="bc8-admin-form-actions">
            <button type="button" class="bc8-btn bc8-btn-sm bc8-btn-primary" id="bc8BtnApplyBulk">⚡ Thêm hàng loạt &amp; Lưu</button>
          </div>
        </div>
      </details>

      <div class="bc8-admin-list-head">
        <span>Danh sách hiện tại: <strong>${state.members.length}</strong> (${nvCount} NV • ${pgCount} PG)</span>
        ${state.members.length ? '<button type="button" class="bc8-btn bc8-btn-sm bc8-btn-danger-outline" id="bc8AdmClearAll">🗑️ Xóa hết</button>' : ''}
      </div>

      <div class="bc8-admin-list">
        ${state.members.length
          ? state.members.map((m, idx) => `
            <div class="bc8-admin-row">
              <div class="bc8-admin-row-left">
                <span class="bc8-stt-badge is-${m.role}">${idx + 1}</span>
                <div>
                  <div class="bc8-admin-row-name">
                    <strong>${escapeHtml(m.name)}</strong>
                    <span class="bc8-role-pill is-${m.role}">${m.role === 'pg' ? 'PG' : 'NV'}</span>
                  </div>
                  ${(m.code || m.area) ? `<div class="bc8-admin-row-meta">${[m.code, m.area].filter(Boolean).map(escapeHtml).join(' • ')}</div>` : ''}
                </div>
              </div>
              <div class="bc8-admin-row-actions">
                <button type="button" class="bc8-btn bc8-btn-sm" data-bc8-adm-edit="${escapeHtml(m.id)}">✏️</button>
                <button type="button" class="bc8-btn bc8-btn-sm bc8-btn-danger-outline" data-bc8-adm-del="${escapeHtml(m.id)}">🗑️</button>
              </div>
            </div>`).join('')
          : '<div class="bc8-no-match">Danh sách đang trống. Hãy thêm NV / PG ở biểu mẫu phía trên.</div>'}
      </div>
    `;

    const cutoffPreviewIso = shiftIsoDate(getTodayIso(), -state.retentionDays);
    const lastStats = state.lastCleanupStats;
    const tabStorageHtml = `
      <form class="bc8-admin-form" id="bc8AdminStorageForm">
        <div class="bc8-admin-form-title">🧹 Tự động xóa ảnh 8NTTT cũ (tiết kiệm dung lượng Firebase)</div>
        <label class="bc8-storage-toggle">
          <input type="checkbox" id="bc8AutoCleanupChk"${state.autoCleanupEnabled ? ' checked' : ''}>
          <span><strong>Bật tự động dọn ảnh quá hạn mỗi ngày</strong> (chỉ xóa file ảnh nặng — vẫn giữ nguyên lịch sử tên, số ảnh, giờ báo &amp; Ngày OFF)</span>
        </label>

        <div class="bc8-field-group">
          <label class="bc8-field-lbl" for="bc8RetentionDaysInp">Số ngày giữ hình ảnh 8NTTT (mặc định 10 ngày)</label>
          <div class="bc8-retention-presets">
            ${[7, 10, 14, 30].map((dVal) => `
              <button type="button" class="bc8-pill-tab${state.retentionDays === dVal ? ' is-active' : ''}" data-bc8-preset-days="${dVal}">${dVal} ngày${dVal === 10 ? ' (Mặc định)' : ''}</button>
            `).join('')}
          </div>
          <div class="bc8-retention-custom-row">
            <input type="number" id="bc8RetentionDaysInp" class="bc8-input bc8-input-sm" min="1" max="90" value="${state.retentionDays}">
            <span>ngày (tự xóa ảnh chụp trước ngày <strong>${escapeHtml(formatDateVn(cutoffPreviewIso))}</strong>)</span>
          </div>
        </div>

        <div class="bc8-storage-info">
          <div>📅 Chính sách hiện tại: <strong>${state.autoCleanupEnabled ? `Giữ ảnh ${state.retentionDays} ngày gần nhất` : 'Đang tắt tự động dọn'}</strong></div>
          <div>🕒 Lần dọn gần nhất: <strong>${lastStats && lastStats.ranAt ? `${formatDateTimeShort(lastStats.ranAt)} — đã xóa ${lastStats.deletedPhotos || 0} ảnh (${lastStats.cleanedDays || 0} ngày cũ)` : 'Chưa phát sinh ảnh quá hạn'}</strong></div>
        </div>

        <div class="bc8-admin-form-actions">
          <button type="button" class="bc8-btn bc8-btn-sm" id="bc8BtnRunCleanupNow"${state.cleanupRunning ? ' disabled' : ''}>${state.cleanupRunning ? '⏳ Đang dọn ảnh...' : '🧹 Dọn ảnh quá hạn ngay'}</button>
          <button type="submit" class="bc8-btn bc8-btn-sm bc8-btn-primary">💾 Lưu cấu hình lưu trữ</button>
        </div>
      </form>
    `;

    const tabPinHtml = `
      <form class="bc8-admin-form" id="bc8AdminPinForm">
        <div class="bc8-admin-form-title">🔐 Đổi mã PIN Quản trị Báo cáo 8NTTT</div>
        <div class="bc8-field-group">
          <label class="bc8-field-lbl" for="bc8PinOld">Mã PIN hiện tại</label>
          <input type="password" inputmode="numeric" id="bc8PinOld" class="bc8-input" required>
        </div>
        <div class="bc8-field-group">
          <label class="bc8-field-lbl" for="bc8PinNew">Mã PIN mới (tối thiểu 4 ký tự)</label>
          <input type="password" inputmode="numeric" id="bc8PinNew" class="bc8-input" required>
        </div>
        <div class="bc8-admin-form-actions">
          <button type="submit" class="bc8-btn bc8-btn-primary">💾 Lưu mã PIN mới</button>
        </div>
      </form>
    `;

    host.innerHTML = `
      <div class="bc8-modal-backdrop" id="bc8AdminBackdrop" role="dialog" aria-modal="true">
        <div class="bc8-modal-card bc8-modal-lg">
          <div class="bc8-modal-head">
            <div>
              <h3>⚙️ Quản trị Báo cáo 8NTTT</h3>
              <p>Cấu hình danh sách Nhân viên &amp; PG siêu thị — đồng bộ realtime mọi thiết bị</p>
            </div>
            <button type="button" class="bc8-modal-close" id="bc8AdminClose" aria-label="Đóng">✕</button>
          </div>

          <div class="bc8-admin-tabs">
            <button type="button" class="bc8-pill-tab${state.adminTab === 'members' ? ' is-active' : ''}" data-bc8-adm-tab="members">👥 Danh sách NV / PG (${state.members.length})</button>
            <button type="button" class="bc8-pill-tab${state.adminTab === 'storage' ? ' is-active' : ''}" data-bc8-adm-tab="storage">🧹 Tự xóa ảnh (${state.retentionDays} ngày)</button>
            <button type="button" class="bc8-pill-tab${state.adminTab === 'pin' ? ' is-active' : ''}" data-bc8-adm-tab="pin">🔐 Đổi mã PIN</button>
          </div>

          <div class="bc8-modal-body">
            ${state.adminTab === 'pin' ? tabPinHtml : (state.adminTab === 'storage' ? tabStorageHtml : tabMembersHtml)}
          </div>

          <div class="bc8-modal-foot">
            <button type="button" class="bc8-btn bc8-btn-danger-outline" id="bc8AdminLockBtn">🔒 Khóa quyền Quản trị</button>
            <button type="button" class="bc8-btn bc8-btn-primary" id="bc8AdminDoneBtn">✓ Xong</button>
          </div>
        </div>
      </div>
    `;

    const bg = document.getElementById('bc8AdminBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closeAdminModal(); });
    const btnClose = document.getElementById('bc8AdminClose');
    if (btnClose) btnClose.addEventListener('click', closeAdminModal);
    const btnDone = document.getElementById('bc8AdminDoneBtn');
    if (btnDone) btnDone.addEventListener('click', closeAdminModal);
    const btnLock = document.getElementById('bc8AdminLockBtn');
    if (btnLock) {
      btnLock.addEventListener('click', () => {
        state.adminModalOpen = false;
        setAdminSession(false);
        renderAdminModal();
        showBc8Toast('🔒 Đã khóa chế độ Quản trị.', 'info');
      });
    }

    host.querySelectorAll('[data-bc8-adm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminTab = btn.getAttribute('data-bc8-adm-tab') || 'members';
        renderAdminModal();
      });
    });

    const memberForm = document.getElementById('bc8AdminMemberForm');
    if (memberForm) {
      memberForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = String((document.getElementById('bc8AdmName') || {}).value || '').trim();
        const role = normalizeRole((document.getElementById('bc8AdmRole') || {}).value || 'nv');
        const code = String((document.getElementById('bc8AdmCode') || {}).value || '').trim();
        const area = String((document.getElementById('bc8AdmArea') || {}).value || '').trim();
        if (!name) return;

        if (state.adminEditingMemberId) {
          state.members = normalizeMemberList(state.members.map((m) =>
            m.id === state.adminEditingMemberId ? { ...m, name, role, code, area } : m
          ));
          state.adminEditingMemberId = '';
        } else {
          const item = normalizeMember({ id: genId(role), name, role, code, area });
          if (item) state.members = normalizeMemberList([...state.members, item]);
        }
        reconcileCurrentMemberWithConfig();
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBc8Toast('✅ Đã lưu danh sách NV / PG!', 'success');
      });
    }

    const cancelEditBtn = document.getElementById('bc8AdmCancelEdit');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        state.adminEditingMemberId = '';
        renderAdminModal();
      });
    }

    const bulkRoleSel = document.getElementById('bc8BulkRoleSel');
    if (bulkRoleSel) {
      bulkRoleSel.addEventListener('change', () => {
        state.adminBulkRole = normalizeRole(bulkRoleSel.value);
      });
    }

    const btnApplyBulk = document.getElementById('bc8BtnApplyBulk');
    if (btnApplyBulk) {
      btnApplyBulk.addEventListener('click', async () => {
        const ta = document.getElementById('bc8BulkTextarea');
        const parsed = parseBulkMembersText(ta ? ta.value : '', state.adminBulkRole);
        if (!parsed.length) {
          showBc8Toast('Vui lòng dán ít nhất 1 dòng tên NV / PG.', 'info');
          return;
        }
        const existingKeys = new Set(state.members.map((m) => `${m.role}:${stripVn(m.name)}`));
        let added = 0;
        const merged = [...state.members];
        parsed.forEach((p) => {
          const k = `${p.role}:${stripVn(p.name)}`;
          if (existingKeys.has(k)) return;
          existingKeys.add(k);
          merged.push(normalizeMember({ id: genId(p.role), ...p }));
          added++;
        });
        state.members = normalizeMemberList(merged);
        if (ta) ta.value = '';
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBc8Toast(`✅ Đã thêm ${added} nhân sự mới vào danh sách!`, 'success');
      });
    }

    const btnImport8 = document.getElementById('bc8BtnImportNttt8');
    if (btnImport8) {
      btnImport8.addEventListener('click', async () => {
        const found = importMembersFromNttt8Map();
        if (!found.length) {
          showBc8Toast('Chưa có dữ liệu NV/PG cục bộ từ Sơ đồ 8NTTT. Bạn có thể dán danh sách trực tiếp ở ô bên dưới.', 'info');
          return;
        }
        const existingKeys = new Set(state.members.map((m) => `${m.role}:${stripVn(m.name)}`));
        let added = 0;
        const merged = [...state.members];
        found.forEach((p) => {
          const k = `${p.role}:${stripVn(p.name)}`;
          if (existingKeys.has(k)) return;
          existingKeys.add(k);
          merged.push(normalizeMember({ id: genId(p.role), ...p }));
          added++;
        });
        state.members = normalizeMemberList(merged);
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBc8Toast(`📥 Đã nạp ${added} NV/PG từ Sơ đồ 8NTTT!`, 'success');
      });
    }

    const btnClearAll = document.getElementById('bc8AdmClearAll');
    if (btnClearAll) {
      btnClearAll.addEventListener('click', async () => {
        const ok = await openConfirmDialog({
          title: 'Xóa toàn bộ danh sách NV / PG?',
          subjectName: `${state.members.length} nhân sự đang cấu hình`,
          detail: 'Tất cả NV và PG trong danh sách sẽ bị xóa sạch.',
          confirmLabel: '🗑️ Xóa toàn bộ'
        });
        if (!ok) return;
        state.members = [];
        state.adminEditingMemberId = '';
        reconcileCurrentMemberWithConfig();
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBc8Toast('🗑️ Đã xóa sạch danh sách NV / PG.', 'info');
      });
    }

    host.querySelectorAll('[data-bc8-adm-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminEditingMemberId = btn.getAttribute('data-bc8-adm-edit') || '';
        renderAdminModal();
      });
    });

    host.querySelectorAll('[data-bc8-adm-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-bc8-adm-del');
        const target = state.members.find((m) => m.id === id);
        if (!target) return;
        const ok = await openConfirmDialog({
          title: 'Xóa nhân sự khỏi danh sách?',
          subjectName: target.name,
          subjectBadge: target.role === 'pg' ? 'PG' : 'NV',
          subjectBadgeClass: `is-${target.role === 'pg' ? 'pg' : 'nv'}`,
          detail: [target.code, target.area].filter(Boolean).join(' • ') || 'Sẽ không còn hiển thị trong danh sách báo cáo hằng ngày.',
          confirmLabel: '🗑️ Xóa nhân sự'
        });
        if (!ok) return;
        state.members = state.members.filter((m) => m.id !== id);
        if (state.adminEditingMemberId === id) state.adminEditingMemberId = '';
        reconcileCurrentMemberWithConfig();
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
      });
    });

    const storageForm = document.getElementById('bc8AdminStorageForm');
    if (storageForm) {
      host.querySelectorAll('[data-bc8-preset-days]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = normalizeRetentionDays(btn.getAttribute('data-bc8-preset-days'));
          state.retentionDays = val;
          renderAdminModal();
        });
      });
      const btnCleanupNow = document.getElementById('bc8BtnRunCleanupNow');
      if (btnCleanupNow) {
        btnCleanupNow.addEventListener('click', () => runExpiredPhotoCleanup({ force: true }));
      }
      storageForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chk = document.getElementById('bc8AutoCleanupChk');
        const inpDays = document.getElementById('bc8RetentionDaysInp');
        state.autoCleanupEnabled = chk ? Boolean(chk.checked) : true;
        state.retentionDays = normalizeRetentionDays(inpDays ? inpDays.value : BC8_DEFAULT_RETENTION_DAYS);
        await saveConfigToFirebase();
        renderAdminModal();
        showBc8Toast(`✅ Đã lưu cấu hình tự động xóa ảnh sau ${state.retentionDays} ngày!`, 'success');
      });
    }

    const pinForm = document.getElementById('bc8AdminPinForm');
    if (pinForm) {
      pinForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const oldVal = String((document.getElementById('bc8PinOld') || {}).value || '').trim();
        const newVal = String((document.getElementById('bc8PinNew') || {}).value || '').trim();
        const targetHash = state.adminPinHash || BC8_DEFAULT_PIN_HASH;
        if (hashPin(oldVal) !== targetHash) {
          showBc8Toast('Mã PIN hiện tại không đúng!', 'error');
          return;
        }
        if (newVal.length < 4) {
          showBc8Toast('Mã PIN mới phải từ 4 ký tự trở lên!', 'error');
          return;
        }
        state.adminPinHash = hashPin(newVal);
        await saveConfigToFirebase();
        showBc8Toast('✅ Đã cập nhật mã PIN Quản trị mới!', 'success');
        pinForm.reset();
      });
    }
  }

  function renderExportModal() {
    const host = document.getElementById('bc8ExportModalHost');
    if (!host) return;
    if (!state.exportModalOpen) {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = `
      <div class="bc8-modal-backdrop" id="bc8ExportBackdrop" role="dialog" aria-modal="true">
        <div class="bc8-modal-card bc8-modal-lg">
          <div class="bc8-modal-head">
            <div>
              <h3>🖼️ Xuất ảnh Báo cáo 8NTTT (${escapeHtml(formatDateVn(state.selectedDate))})</h3>
              <p>Ảnh PNG sắc nét chuẩn font UTM Avo Bold — dán trực tiếp vào Zalo</p>
            </div>
            <button type="button" class="bc8-modal-close" id="bc8ExportClose" aria-label="Đóng">✕</button>
          </div>
          <div class="bc8-modal-body">
            <div class="bc8-export-banner is-${escapeHtml(state.exportBannerTone)}">${escapeHtml(state.exportBannerText)}</div>
            <div class="bc8-export-stage">
              ${state.exportDataUrl
                ? `<img class="bc8-export-img" src="${state.exportDataUrl}" alt="Ảnh báo cáo 8NTTT">`
                : '<div class="bc8-lb-loading">⏳ Đang dựng ảnh...</div>'}
            </div>
          </div>
          <div class="bc8-modal-foot">
            <button type="button" class="bc8-btn" id="bc8ExportDl"${!state.exportDataUrl ? ' disabled' : ''}>⬇️ Lưu về máy</button>
            <button type="button" class="bc8-btn bc8-btn-primary" id="bc8ExportCopy"${!state.exportDataUrl ? ' disabled' : ''}>📋 Sao chép dán Zalo</button>
            <button type="button" class="bc8-btn" id="bc8ExportDone">Đóng</button>
          </div>
        </div>
      </div>
    `;
    const close = () => { state.exportModalOpen = false; renderExportModal(); };
    const bg = document.getElementById('bc8ExportBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    const cBtn = document.getElementById('bc8ExportClose');
    if (cBtn) cBtn.addEventListener('click', close);
    const dBtn = document.getElementById('bc8ExportDone');
    if (dBtn) dBtn.addEventListener('click', close);
    const dlBtn = document.getElementById('bc8ExportDl');
    if (dlBtn) dlBtn.addEventListener('click', downloadExportPng);
    const cpBtn = document.getElementById('bc8ExportCopy');
    if (cpBtn) cpBtn.addEventListener('click', copyExportPng);
  }

  // ========================================================================
  // GLOBAL KEYBOARD & PASTE SUPPORT (CTRL+V DÁN ẢNH NHANH)
  // ========================================================================
  function bindGlobalListeners() {
    if (typeof document === 'undefined') return;
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.confirmModalOpen) closeConfirmDialog(false);
        else if (state.lightboxOpen) closeLightbox();
        else if (state.exportModalOpen) { state.exportModalOpen = false; renderExportModal(); }
        else if (state.pinModalOpen) closePinModal();
        else if (state.reportModalOpen) closeReportModal();
        else if (state.adminModalOpen) closeAdminModal();
      } else if (state.lightboxOpen && e.key === 'ArrowLeft') {
        stepLightbox(-1);
      } else if (state.lightboxOpen && e.key === 'ArrowRight') {
        stepLightbox(1);
      }
    });

    // Dán ảnh trực tiếp bằng Ctrl+V khi đang mở modal báo cáo ở chế độ Đi làm
    document.addEventListener('paste', (e) => {
      if (!state.reportModalOpen || state.reportDraftStatus === 'off' || state.reportSubmitting) return;
      const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
      const imgFiles = items
        .filter((it) => it && it.kind === 'file' && /^image\//i.test(it.type || ''))
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (imgFiles.length) {
        e.preventDefault();
        handleAddDraftFiles(imgFiles);
      }
    });

    // Tự động cập nhật ngày hiện tại khi mở lại tab vào sáng hôm sau
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.opened) {
        ensureAutoTodaySync();
      }
    });
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', () => {
        if (state.opened) ensureAutoTodaySync();
      });
    }
  }

  // ========================================================================
  // INIT & PUBLIC API
  // ========================================================================
  function init() {
    if (state.initialized) return;
    state.initialized = true;
    readConfigCache();
    loadSavedMemberState();
    reconcileCurrentMemberWithConfig();
    bindGlobalListeners();
    openPhotoIdb();
  }

  function onOpen() {
    init();
    state.opened = true;
    const today = getTodayIso();
    if (state.autoFollowToday) {
      state.selectedDate = today;
    }
    subscribeConfigDoc();
    subscribeDayDoc(state.selectedDate);
    renderAll();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  if (typeof window !== 'undefined') {
    window.BaoCao8NtttModule = {
      init,
      onOpen,
      getState: () => state,
      getTodayIso,
      changeSelectedDate,
      ensureAutoTodaySync,
      normalizeMemberList,
      normalizeReportRecord,
      validateReportDraft,
      parseBulkMembersText,
      computeDailyStats,
      openReportModal,
      quickMarkOff,
      submitCurrentReport,
      deleteSinglePhotoFromReport,
      deleteMemberReport,
      runExpiredPhotoCleanup,
      setLoggedInMember,
      logoutCurrentMember,
      verifyAdminPin,
      openAdminEntry,
      renderSummaryPng,
      openExportPngFlow
    };
  }
})();
