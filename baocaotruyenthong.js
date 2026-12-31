/* ==========================================================================
   MODULE: BÁO CÁO TRUYỀN THÔNG (baocaotruyenthong.js)
   - Nằm trong mục 2. TÀI LIỆU HỖ TRỢ VẬN HÀNH (/phanca/baocaotruyenthong/)
   - 3 khung giờ báo cáo cố định: 9h, 12h, 15h.
   - Danh sách nhân viên ban đầu TRỐNG ([]), do Quản trị (Admin, PIN mặc định:
     43751) thêm/sửa/xóa hoặc dán nhanh hàng loạt.
   - Mỗi nhân viên thêm tối đa 3 ảnh cho cả 3 khung giờ trong ngày (9h, 12h, 15h).
   - Nhân viên thêm đủ 3 ảnh (3/3) được xem như HOÀN TẤT báo cáo ngày!
   - Nút xuất ảnh PNG sắc nét (UTM Avo Bold 700) cho TỪNG khung giờ báo cáo
     (Khung 9h, Khung 12h, Khung 15h) và bản Tổng hợp cả ngày (3 khung).
   - Kiến trúc nén & cache ảnh 2 tầng siêu nhanh (createImageBitmap + WebP/JPEG,
     micro-thumb inline + HD doc tách riêng, RAM L1 + IndexedDB L2) và đồng bộ
     Firebase Firestore realtime an toàn đa thiết bị:
     * phanca_system/baocaotruyenthong_config          (DS NV, PIN, lưu trữ)
     * phanca_system/baocaotruyenthong_day_YYYY-MM-DD  (reportsMap[memberId])
     * phanca_system/baocaotruyenthong_img_<photoId>   (ảnh HD tách doc)
   ========================================================================== */

(function () {
  'use strict';

  const BCTT_CONFIG_DOC_ID = 'baocaotruyenthong_config';
  const BCTT_DAY_DOC_PREFIX = 'baocaotruyenthong_day_';
  const BCTT_IMG_DOC_PREFIX = 'baocaotruyenthong_img_';

  const BCTT_CONFIG_CACHE_KEY = 'PHANCA_BCTT_CONFIG_CACHE_V1';
  const BCTT_DAY_CACHE_PREFIX = 'PHANCA_BCTT_DAY_CACHE_V1_';
  const BCTT_ADMIN_SESSION_KEY = 'PHANCA_BCTT_ADMIN_SESSION_V1';

  const BCTT_IDB_NAME = 'phanca_bctt_img_cache_v1';
  const BCTT_IDB_STORE = 'photos';
  const BCTT_IDB_MAX_ENTRIES = 280;

  const BCTT_DEFAULT_PIN = '43751';
  const BCTT_DEFAULT_RETENTION_DAYS = 10;
  const BCTT_MAX_PHOTOS_PER_SLOT = 1;
  const BCTT_MAX_PHOTOS_PER_DAY = 3;
  const BCTT_MAX_HD_BYTES = 380 * 1024;
  const BCTT_MAX_DAY_INLINE_BUDGET = 620 * 1024;
  const BCTT_UPLOAD_CONCURRENCY = 3;
  const BCTT_COMPRESS_CONCURRENCY = 2;
  const BCTT_CANVAS_FONT = '"UTM Avo", "Be Vietnam Pro", "Montserrat", sans-serif';

  const BCTT_SLOTS = [
    {
      id: '9h',
      label: '9h',
      title: 'Khung 9h',
      badge: '09:00',
      icon: '🕘',
      accent: '#2563eb',
      accentDark: '#1d4ed8',
      accentBg: '#eff6ff',
      accentBorder: '#93c5fd'
    },
    {
      id: '12h',
      label: '12h',
      title: 'Khung 12h',
      badge: '12:00',
      icon: '🕛',
      accent: '#d97706',
      accentDark: '#b45309',
      accentBg: '#fffbeb',
      accentBorder: '#fcd34d'
    },
    {
      id: '15h',
      label: '15h',
      title: 'Khung 15h',
      badge: '15:00',
      icon: '🕒',
      accent: '#7c3aed',
      accentDark: '#6d28d9',
      accentBg: '#f5f3ff',
      accentBorder: '#c4b5fd'
    }
  ];

  const BCTT_SLOT_IDS = BCTT_SLOTS.map((s) => s.id);
  const BCTT_SLOT_MAP = BCTT_SLOTS.reduce((acc, s) => {
    acc[s.id] = s;
    return acc;
  }, {});

  // ========================================================================
  // HELPERS
  // ========================================================================
  function hashPin(rawPin) {
    const str = 'phanca_bctt_pin_v1::' + String(rawPin || '').trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i * 31);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `bctth_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}`;
  }

  const BCTT_DEFAULT_PIN_HASH = hashPin(BCTT_DEFAULT_PIN);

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

  function genId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function getGivenNameSortKey(fullName) {
    const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '';
    return `${stripVn(parts[parts.length - 1])} ${stripVn(fullName)}`;
  }

  function normalizeSlotId(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (s === '9h' || s === '09h' || s === '9' || s === '09:00') return '9h';
    if (s === '12h' || s === '12' || s === '12:00') return '12h';
    if (s === '15h' || s === '15' || s === '15:00') return '15h';
    return '9h';
  }

  function getDefaultSlotForCurrentTime() {
    const h = new Date().getHours();
    if (h < 11) return '9h';
    if (h < 14) return '12h';
    return '15h';
  }

  function normalizeMember(raw, idx = 0) {
    if (!raw) return null;
    const name = String(typeof raw === 'string' ? raw : (raw.name || '')).trim();
    if (!name) return null;
    const code = typeof raw === 'object' ? String(raw.code || '').trim() : '';
    const dept = typeof raw === 'object' ? String(raw.dept || raw.role || raw.area || '').trim() : '';
    const slug = stripVn(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = (typeof raw === 'object' && raw.id)
      ? String(raw.id).trim()
      : `nv_${code ? stripVn(code).replace(/[^a-z0-9]+/g, '') : (slug || idx)}`;
    return { id, name, code, dept, active: true };
  }

  // Danh sách nhân viên ban đầu luôn TRỐNG ([]) cho đến khi Admin thêm vào!
  function normalizeMemberList(list) {
    if (!Array.isArray(list) || !list.length) return [];
    const seen = new Set();
    const out = [];
    list.forEach((raw, idx) => {
      const m = normalizeMember(raw, idx);
      if (!m) return;
      const dedupKey = m.id || stripVn(m.name);
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      out.push(m);
    });
    out.sort((a, b) => getGivenNameSortKey(a.name).localeCompare(getGivenNameSortKey(b.name)));
    return out;
  }

  function normalizePhotoRef(raw, fallbackSlot = '9h') {
    if (!raw) return null;
    if (typeof raw === 'string') {
      const id = raw.trim();
      return id ? { id, slot: normalizeSlotId(fallbackSlot), thumbUrl: '', uploadedAt: 0 } : null;
    }
    if (typeof raw === 'object') {
      const id = String(raw.id || raw.photoId || '').trim();
      if (!id) return null;
      const thumbUrl = typeof raw.thumbUrl === 'string' && raw.thumbUrl.startsWith('data:image/')
        ? raw.thumbUrl
        : '';
      return {
        id,
        slot: normalizeSlotId(raw.slot || fallbackSlot),
        thumbUrl,
        uploadedAt: Number(raw.uploadedAt || raw.createdAt) || 0
      };
    }
    return null;
  }

  function normalizeRetentionDays(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return BCTT_DEFAULT_RETENTION_DAYS;
    return Math.max(1, Math.min(90, Math.round(n)));
  }

  function createEmptySlotsMap() {
    return { '9h': [], '12h': [], '15h': [] };
  }

  function normalizeReportRecord(raw, fallbackId = '') {
    if (!raw || typeof raw !== 'object' || raw.deleted === true) return null;
    const memberId = String(raw.memberId || raw.id || fallbackId || '').trim();
    const memberName = String(raw.memberName || '').trim();
    if (!memberId || !memberName) return null;

    const photosExpired = Boolean(raw.photosExpired);
    const slots = createEmptySlotsMap();
    const slotCounts = { '9h': 0, '12h': 0, '15h': 0 };
    const slotUpdatedAt = { '9h': 0, '12h': 0, '15h': 0 };

    if (!photosExpired) {
      let totalTaken = 0;
      const seenIds = new Set();
      if (raw.slots && typeof raw.slots === 'object') {
        BCTT_SLOT_IDS.forEach((slotId) => {
          const arr = Array.isArray(raw.slots[slotId]) ? raw.slots[slotId] : [];
          arr.forEach((item) => {
            if (totalTaken >= BCTT_MAX_PHOTOS_PER_DAY) return;
            if (slots[slotId].length >= BCTT_MAX_PHOTOS_PER_SLOT) return;
            const ref = normalizePhotoRef(item, slotId);
            if (!ref || seenIds.has(ref.id)) return;
            seenIds.add(ref.id);
            ref.slot = slotId;
            slots[slotId].push(ref);
            totalTaken++;
          });
        });
      } else if (Array.isArray(raw.photos)) {
        raw.photos.forEach((item) => {
          if (totalTaken >= BCTT_MAX_PHOTOS_PER_DAY) return;
          const ref = normalizePhotoRef(item, '9h');
          if (!ref || seenIds.has(ref.id)) return;
          if (slots[ref.slot].length >= BCTT_MAX_PHOTOS_PER_SLOT) return;
          seenIds.add(ref.id);
          slots[ref.slot].push(ref);
          totalTaken++;
        });
      }
    }

    BCTT_SLOT_IDS.forEach((slotId) => {
      const liveCount = slots[slotId].length;
      const storedCount = (raw.slotCounts && Number(raw.slotCounts[slotId])) || 0;
      slotCounts[slotId] = photosExpired ? Math.max(0, storedCount) : liveCount;
      const rawSlotTs = (raw.slotUpdatedAt && Number(raw.slotUpdatedAt[slotId])) || 0;
      const photoMaxTs = slots[slotId].reduce((mx, p) => Math.max(mx, Number(p.uploadedAt) || 0), 0);
      slotUpdatedAt[slotId] = Math.max(rawSlotTs, photoMaxTs);
    });

    const liveTotal = BCTT_SLOT_IDS.reduce((s, sid) => s + slots[sid].length, 0);
    const countedTotal = BCTT_SLOT_IDS.reduce((s, sid) => s + slotCounts[sid], 0);
    const photoCount = Math.min(
      BCTT_MAX_PHOTOS_PER_DAY,
      photosExpired ? Math.max(countedTotal, Number(raw.photoCount) || 0) : liveTotal
    );

    if (liveTotal === 0 && !(photosExpired && photoCount > 0)) return null;

    const allPhotos = [];
    BCTT_SLOT_IDS.forEach((slotId) => {
      slots[slotId].forEach((p) => allPhotos.push(p));
    });

    return {
      id: memberId,
      memberId,
      memberName,
      memberCode: String(raw.memberCode || '').trim(),
      memberDept: String(raw.memberDept || '').trim(),
      slots,
      slotCounts,
      slotUpdatedAt,
      allPhotos,
      photoCount,
      completed: photoCount >= BCTT_MAX_PHOTOS_PER_DAY,
      note: String(raw.note || '').trim(),
      photosExpired,
      expiredAt: Number(raw.expiredAt) || 0,
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || Date.now()
    };
  }

  function validateReportDraft(draft) {
    if (!draft || !draft.memberId || !String(draft.memberName || '').trim()) {
      return { ok: false, error: 'Không tìm thấy nhân viên cần báo cáo.' };
    }
    const slots = (draft.slots && typeof draft.slots === 'object') ? draft.slots : createEmptySlotsMap();
    for (let i = 0; i < BCTT_SLOT_IDS.length; i++) {
      const sid = BCTT_SLOT_IDS[i];
      const cnt = Array.isArray(slots[sid]) ? slots[sid].length : 0;
      if (cnt > BCTT_MAX_PHOTOS_PER_SLOT) {
        return { ok: false, error: `Mỗi khung giờ (${sid}) chỉ được thêm tối đa ${BCTT_MAX_PHOTOS_PER_SLOT} ảnh.` };
      }
    }
    const total = BCTT_SLOT_IDS.reduce((sum, sid) => sum + (Array.isArray(slots[sid]) ? slots[sid].length : 0), 0);
    if (total === 0) {
      return { ok: false, error: 'Vui lòng thêm ít nhất 1 ảnh báo cáo vào khung giờ 9h, 12h hoặc 15h.' };
    }
    if (total > BCTT_MAX_PHOTOS_PER_DAY) {
      return { ok: false, error: `Mỗi nhân viên chỉ được thêm tối đa ${BCTT_MAX_PHOTOS_PER_DAY} ảnh cho cả 3 khung giờ (9h, 12h, 15h).` };
    }
    return { ok: true, error: '', total };
  }

  function showBcttToast(msg, type = 'info') {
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
        const req = indexedDB.open(BCTT_IDB_NAME, 1);
        req.onupgradeneeded = (ev) => {
          const db = ev.target && ev.target.result;
          if (db && !db.objectStoreNames.contains(BCTT_IDB_STORE)) {
            const store = db.createObjectStore(BCTT_IDB_STORE, { keyPath: 'photoId' });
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
        const tx = db.transaction(BCTT_IDB_STORE, 'readonly');
        const req = tx.objectStore(BCTT_IDB_STORE).get(photoId);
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
        const tx = db.transaction(BCTT_IDB_STORE, 'readwrite');
        tx.objectStore(BCTT_IDB_STORE).put({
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
        const tx = db.transaction(BCTT_IDB_STORE, 'readwrite');
        const store = tx.objectStore(BCTT_IDB_STORE);
        const countReq = store.count();
        countReq.onsuccess = () => {
          const total = Number(countReq.result) || 0;
          if (total <= BCTT_IDB_MAX_ENTRIES) return;
          let toDelete = total - BCTT_IDB_MAX_ENTRIES;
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
    slotFilter: 'all', // 'all' | '9h' | '12h' | '15h'
    statusFilter: 'all', // 'all' | 'done' | 'partial' | 'pending'
    searchQuery: '',
    isAdmin: false,
    adminPinHash: '',
    configLoaded: false,
    retentionDays: BCTT_DEFAULT_RETENTION_DAYS,
    autoCleanupEnabled: true,
    lastCleanupDate: '',
    lastCleanupStats: null,
    cleanupRunning: false,
    members: [], // BẮT ĐẦU TRỐNG — do Admin thêm vào!
    reportsMap: {}, // { [memberId]: ReportRecord }
    thumbCache: new Map(), // photoId -> thumbUrl
    hdCache: new Map(), // photoId -> full HD dataUrl
    imgInFlight: new Map(), // photoId -> Promise<string>
    // Modal báo cáo ảnh theo khung giờ
    reportModalOpen: false,
    reportTargetMemberId: '',
    reportActiveSlot: '9h', // '9h' | '12h' | '15h'
    reportDraftSlots: createEmptySlotsMap(), // { '9h': [DraftPhoto], '12h': [...], '15h': [...] }
    reportDraftNote: '',
    reportDraftError: '',
    reportCompressingCount: 0,
    reportSubmitting: false,
    // Lightbox xem ảnh HD
    lightboxOpen: false,
    lightboxItems: [], // [{ photoId, slot, thumbUrl, fullUrl, caption }]
    lightboxIndex: 0,
    // Modal Admin cấu hình danh sách NV, lưu trữ & PIN
    adminModalOpen: false,
    adminTab: 'members', // 'members' | 'storage' | 'pin'
    adminEditingMemberId: '',
    // Modal PIN
    pinModalOpen: false,
    pinError: '',
    // Modal Xuất ảnh PNG theo từng khung giờ (9h / 12h / 15h / all)
    exportModalOpen: false,
    exportSlot: '9h', // '9h' | '12h' | '15h' | 'all'
    exportingPng: false,
    exportDataUrl: '',
    exportBlob: null,
    exportFileName: '',
    exportBannerText: '',
    exportBannerTone: 'info',
    // Modal xác nhận xóa
    confirmModalOpen: false,
    confirmData: null
  };

  let confirmResolver = null;
  let bcttDb = null;
  let unsubConfig = null;
  let unsubDay = null;
  let subscribedDayKey = '';
  let rootHostEl = null;
  let snapshotRenderTimer = null;
  let dayCacheWriteTimer = null;
  let lastRenderedReportsSig = '';
  let autoCleanupTimer = null;
  const pendingLocalWrites = new Map();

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
      const s = r.slots || {};
      const c9 = Array.isArray(s['9h']) ? s['9h'].length : 0;
      const c12 = Array.isArray(s['12h']) ? s['12h'].length : 0;
      const c15 = Array.isArray(s['15h']) ? s['15h'].length : 0;
      return `${k}:${c9}/${c12}/${c15}:${r.updatedAt || 0}:${r.note || ''}`;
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
      renderAll({ preserveModals: true });
    }, 240);
  }

  // ========================================================================
  // LOCAL & SESSION STORAGE
  // ========================================================================
  function loadAdminSession() {
    try {
      state.isAdmin = sessionStorage.getItem(BCTT_ADMIN_SESSION_KEY) === '1';
    } catch (e) {
      state.isAdmin = false;
    }
  }

  function setAdminSession(active) {
    state.isAdmin = Boolean(active);
    try {
      if (state.isAdmin) sessionStorage.setItem(BCTT_ADMIN_SESSION_KEY, '1');
      else sessionStorage.removeItem(BCTT_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll();
  }

  function readConfigCache() {
    try {
      const raw = localStorage.getItem(BCTT_CONFIG_CACHE_KEY);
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
    } catch (e) { }
  }

  function writeConfigCache() {
    try {
      localStorage.setItem(BCTT_CONFIG_CACHE_KEY, JSON.stringify({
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

  function hydrateThumbCacheFromReportsMap(reportsMap) {
    if (!reportsMap || typeof reportsMap !== 'object') return;
    Object.keys(reportsMap).forEach((k) => {
      const rec = normalizeReportRecord(reportsMap[k], k);
      if (!rec) return;
      rec.allPhotos.forEach((p) => {
        if (p.id && p.thumbUrl && !state.thumbCache.has(p.id)) {
          state.thumbCache.set(p.id, p.thumbUrl);
        }
      });
    });
  }

  function readDayCache(isoDate) {
    try {
      const raw = localStorage.getItem(BCTT_DAY_CACHE_PREFIX + isoDate);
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
      const payload = JSON.stringify({
        date: isoDate,
        reportsMap: reportsMap || {},
        cachedAt: Date.now()
      });
      if (payload.length <= 900 * 1024) {
        localStorage.setItem(BCTT_DAY_CACHE_PREFIX + isoDate, payload);
      } else {
        const slimMap = {};
        Object.keys(reportsMap || {}).forEach((k) => {
          const rec = normalizeReportRecord(reportsMap[k], k);
          if (!rec) return;
          const slimSlots = createEmptySlotsMap();
          BCTT_SLOT_IDS.forEach((sid) => {
            slimSlots[sid] = rec.slots[sid].map((p) => ({ id: p.id, slot: sid, thumbUrl: '', uploadedAt: p.uploadedAt || 0 }));
          });
          slimMap[k] = {
            id: rec.id,
            memberId: rec.memberId,
            memberName: rec.memberName,
            memberCode: rec.memberCode,
            memberDept: rec.memberDept,
            slots: slimSlots,
            slotCounts: rec.slotCounts,
            slotUpdatedAt: rec.slotUpdatedAt,
            photoCount: rec.photoCount,
            completed: rec.completed,
            note: rec.note,
            photosExpired: rec.photosExpired,
            createdAt: rec.createdAt,
            updatedAt: rec.updatedAt
          };
        });
        localStorage.setItem(BCTT_DAY_CACHE_PREFIX + isoDate, JSON.stringify({
          date: isoDate,
          reportsMap: slimMap,
          cachedAt: Date.now()
        }));
      }
    } catch (e) { }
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
    if (bcttDb) return bcttDb;
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) {
          firebase.initializeApp(window.FIREBASE_CONFIG);
        } else {
          return null;
        }
      }
      bcttDb = firebase.firestore();
      return bcttDb;
    } catch (e) {
      return null;
    }
  }

  function setSyncIndicator(status, message) {
    state.syncStatus = status;
    state.syncMessage = message;
    const dot = document.getElementById('bcttSyncDot');
    const txt = document.getElementById('bcttSyncText');
    if (dot) {
      dot.className = 'bctt-sync-dot' +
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
      const docRef = db.collection(getCollectionName()).doc(BCTT_CONFIG_DOC_ID);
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
            writeConfigCache();
          }
          renderAll({ preserveModals: true });
          scheduleDailyAutoCleanup();
        },
        (err) => {
          state.configLoaded = true;
          console.warn('[BaoCaoTruyenThong] Config listener error:', err);
        }
      );
    } catch (e) {
      state.configLoaded = true;
      console.warn('[BaoCaoTruyenThong] subscribeConfigDoc error:', e);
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
      const docRef = db.collection(getCollectionName()).doc(BCTT_DAY_DOC_PREFIX + targetDate);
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
          if (nextSig !== lastRenderedReportsSig) {
            lastRenderedReportsSig = nextSig;
            scheduleCoalescedBoardRender();
          }
          prefetchMissingThumbs();
        },
        (err) => {
          console.warn('[BaoCaoTruyenThong] Day listener error:', err);
          setSyncIndicator('error', 'Lỗi đồng bộ — dùng bản lưu tạm');
        }
      );
    } catch (e) {
      console.warn('[BaoCaoTruyenThong] subscribeDayDoc error:', e);
      setSyncIndicator('error', 'Không kết nối được Firebase');
    }
  }

  async function saveConfigToFirebase() {
    writeConfigCache();
    const db = getDb();
    if (!db) {
      showBcttToast('Đã lưu danh sách cục bộ (chưa có Firebase).', 'info');
      return false;
    }
    setSyncIndicator('syncing', 'Đang lưu cấu hình...');
    try {
      await db.collection(getCollectionName()).doc(BCTT_CONFIG_DOC_ID).set({
        members: state.members,
        adminPinHash: state.adminPinHash || BCTT_DEFAULT_PIN_HASH,
        retentionDays: state.retentionDays,
        autoCleanupEnabled: state.autoCleanupEnabled,
        lastCleanupDate: state.lastCleanupDate || '',
        lastCleanupStats: state.lastCleanupStats || null,
        updatedAt: Date.now()
      }, { merge: true });
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      console.error('[BaoCaoTruyenThong] saveConfigToFirebase failed:', err);
      setSyncIndicator('error', 'Lỗi lưu cấu hình');
      showBcttToast('Không lưu được cấu hình lên Firebase!', 'error');
      return false;
    }
  }

  async function loadPhotoHd(photoId) {
    if (!photoId) return '';
    if (state.hdCache.has(photoId)) return state.hdCache.get(photoId);
    if (state.imgInFlight.has(photoId)) return state.imgInFlight.get(photoId);

    const task = (async () => {
      const cached = await idbGetPhoto(photoId);
      if (cached && typeof cached.dataUrl === 'string' && cached.dataUrl.startsWith('data:image/')) {
        state.hdCache.set(photoId, cached.dataUrl);
        if (cached.thumbUrl && !state.thumbCache.has(photoId)) {
          state.thumbCache.set(photoId, cached.thumbUrl);
        }
        updatePhotoDomNodes(photoId, cached.thumbUrl || cached.dataUrl, cached.dataUrl);
        return cached.dataUrl;
      }

      const db = getDb();
      if (!db) return state.thumbCache.get(photoId) || '';
      try {
        const snap = await db.collection(getCollectionName()).doc(BCTT_IMG_DOC_PREFIX + photoId).get();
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
        console.warn('[BaoCaoTruyenThong] loadPhotoHd failed:', photoId, err);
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
      document.querySelectorAll(`[data-bctt-photo-id="${photoId}"]`).forEach((btn) => {
        if (!btn.querySelector('img')) {
          btn.innerHTML = `<img class="bctt-thumb-img" src="${previewSrc}" alt="Ảnh truyền thông" loading="lazy" decoding="async">`;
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

  function prefetchMissingThumbs() {
    const missing = [];
    Object.keys(state.reportsMap || {}).forEach((k) => {
      const rec = normalizeReportRecord(state.reportsMap[k], k);
      if (!rec || rec.photosExpired) return;
      rec.allPhotos.forEach((p) => {
        if (p.id && !p.thumbUrl && !state.thumbCache.has(p.id) && !state.hdCache.has(p.id) && !state.imgInFlight.has(p.id)) {
          missing.push(p.id);
        }
      });
    });
    if (!missing.length) return;
    runWithConcurrency(missing, 4, (pid) => loadPhotoHd(pid));
  }

  // ========================================================================
  // TỰ ĐỘNG DỌN ẢNH CŨ QUÁ HẠN (GIỮ ĐÚNG 10 NGÀY GẦN NHẤT: QUA NGÀY 11 XÓA NGÀY 1)
  // ========================================================================
  function getRetentionCutoffIso(todayIso, retentionDays) {
    const days = normalizeRetentionDays(retentionDays);
    // Tính cả ngày hiện tại là ngày thứ N -> giữ từ (today - (N - 1)) đến today.
    // VD N = 10: ngày 10 giữ ngày 1..10; sang ngày 11 giữ ngày 2..11 và xóa ảnh ngày 1!
    return shiftIsoDate(todayIso || getTodayIso(), -(days - 1));
  }

  function purgeLocalCachesBefore(cutoffIso) {
    try {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(BCTT_DAY_CACHE_PREFIX)) {
          const dStr = k.slice(BCTT_DAY_CACHE_PREFIX.length);
          if (/^\d{4}-\d{2}-\d{2}$/.test(dStr) && dStr < cutoffIso) {
            toRemove.push(k);
          }
        }
      }
      toRemove.forEach((k) => { try { localStorage.removeItem(k); } catch (e) { } });
    } catch (e) { }

    const cutoffMs = parseIsoDateLocal(cutoffIso).getTime();
    openPhotoIdb().then((idb) => {
      if (!idb) return;
      try {
        const tx = idb.transaction(BCTT_IDB_STORE, 'readwrite');
        const idx = tx.objectStore(BCTT_IDB_STORE).index('savedAt');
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
            slice.forEach((pid) => batch.delete(col.doc(BCTT_IMG_DOC_PREFIX + pid)));
            await batch.commit();
            deleted += slice.length;
          } else {
            await runWithConcurrency(slice, 4, (pid) => col.doc(BCTT_IMG_DOC_PREFIX + pid).delete().catch(() => { }));
            deleted += slice.length;
          }
        } catch (err) {
          console.warn('[BaoCaoTruyenThong] deletePhotoDocsInBackground failed:', err);
        }
      }
      return deleted;
    })();
  }

  async function runExpiredPhotoCleanup(opts = {}) {
    const force = Boolean(opts && opts.force);
    const days = normalizeRetentionDays(opts && opts.retentionDays !== undefined ? opts.retentionDays : state.retentionDays);
    const todayIso = (opts && typeof opts.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(opts.todayIso))
      ? opts.todayIso
      : getTodayIso();
    const cutoffIso = getRetentionCutoffIso(todayIso, days);

    if (state.cleanupRunning) return { ok: false, skipped: true, reason: 'busy' };
    if (!force && (!state.autoCleanupEnabled || state.lastCleanupDate === todayIso)) {
      return { ok: true, skipped: true, reason: 'already_ran_today', cutoffDate: cutoffIso, deletedPhotos: 0, cleanedDays: 0 };
    }

    state.cleanupRunning = true;
    if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();

    purgeLocalCachesBefore(cutoffIso);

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

      const snap = await col
        .orderBy(docIdField)
        .startAt(BCTT_DAY_DOC_PREFIX)
        .endBefore(BCTT_DAY_DOC_PREFIX + cutoffIso)
        .get();

      const docs = (snap && Array.isArray(snap.docs)) ? snap.docs : [];
      const expiredPhotoIds = [];
      const dayUpdates = [];
      const now = Date.now();

      docs.forEach((docSnap) => {
        const docId = String(docSnap.id || '');
        if (!docId.startsWith(BCTT_DAY_DOC_PREFIX)) return;
        const dateStr = docId.slice(BCTT_DAY_DOC_PREFIX.length);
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
          if (!rec.photosExpired && rec.allPhotos.length > 0) {
            rec.allPhotos.forEach((p) => { if (p.id) expiredPhotoIds.push(p.id); });
            nextMap[mId] = {
              id: rec.id,
              memberId: rec.memberId,
              memberName: rec.memberName,
              memberCode: rec.memberCode,
              memberDept: rec.memberDept,
              slots: createEmptySlotsMap(),
              slotCounts: rec.slotCounts,
              slotUpdatedAt: rec.slotUpdatedAt,
              photoCount: rec.photoCount,
              completed: rec.completed,
              note: rec.note,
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

      await col.doc(BCTT_CONFIG_DOC_ID).set({
        lastCleanupDate: todayIso,
        lastCleanupStats: summary,
        retentionDays: state.retentionDays,
        autoCleanupEnabled: state.autoCleanupEnabled
      }, { merge: true });

      state.cleanupRunning = false;
      if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();
      if (force) {
        showBcttToast(
          deletedPhotos > 0
            ? `🧹 Đã dọn ${deletedPhotos} ảnh quá hạn (${dayUpdates.length} ngày trước ${formatDateVn(cutoffIso)})!`
            : `✅ Không có ảnh nào quá hạn ${days} ngày (trước ${formatDateVn(cutoffIso)}).`,
          'success'
        );
      }
      return { ok: true, skipped: false, ...summary };
    } catch (err) {
      console.warn('[BaoCaoTruyenThong] runExpiredPhotoCleanup error:', err);
      state.cleanupRunning = false;
      if (state.adminModalOpen && state.adminTab === 'storage') renderAdminModal();
      if (force) showBcttToast('Không thể dọn ảnh quá hạn lúc này.', 'error');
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

  // ========================================================================
  // NÉN ẢNH 2 TẦNG SIÊU NHANH (CREATEIMAGEBITMAP + WEBP/JPEG SONG SONG)
  // ========================================================================
  async function decodeFileToDrawable(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(file);
        return {
          source: bmp,
          width: bmp.width,
          height: bmp.height,
          cleanup: () => { try { bmp.close(); } catch (e) { } }
        };
      } catch (e) { }
    }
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
    canvas.width = 0;
    canvas.height = 0;
    return out;
  }

  async function compressPhotoDual(file, slotId) {
    if (!file) throw new Error('Không có tệp ảnh.');
    const drawable = await decodeFileToDrawable(file);
    try {
      const useWebp = supportsWebpEncoding();
      const mime = useWebp ? 'image/webp' : 'image/jpeg';

      // 1. Micro-thumbnail siêu nhẹ (~4-5KB ở 180px)
      const thumbUrl = renderScaledDataUrl(drawable, 180, mime, useWebp ? 0.56 : 0.54);
      await yieldToMain();

      // 2. Ảnh HD sắc nét (<= 380KB) cho lightbox & xuất ảnh PNG khung giờ
      const presets = useWebp
        ? [
          { maxEdge: 1280, quality: 0.78 },
          { maxEdge: 1060, quality: 0.70 },
          { maxEdge: 880, quality: 0.62 }
        ]
        : [
          { maxEdge: 1220, quality: 0.76 },
          { maxEdge: 1000, quality: 0.68 },
          { maxEdge: 840, quality: 0.60 }
        ];

      let fullUrl = '';
      for (let i = 0; i < presets.length; i++) {
        const cand = renderScaledDataUrl(drawable, presets[i].maxEdge, mime, presets[i].quality);
        fullUrl = cand;
        if (cand.length <= BCTT_MAX_HD_BYTES) break;
      }

      const photoId = genId('ptt');
      return {
        photoId,
        slot: normalizeSlotId(slotId),
        thumbUrl,
        fullUrl,
        uploadedAt: Date.now(),
        isExisting: false,
        sizeBytes: fullUrl.length
      };
    } finally {
      drawable.cleanup();
    }
  }

  function getDraftTotalPhotoCount() {
    return BCTT_SLOT_IDS.reduce((s, sid) => s + ((state.reportDraftSlots[sid] || []).length), 0);
  }

  async function handleAddDraftFiles(fileList, targetSlot) {
    const slotId = normalizeSlotId(targetSlot || state.reportActiveSlot);
    const files = Array.from(fileList || []).filter((f) => f && (!f.type || /^image\//i.test(f.type)));
    if (!files.length) return;

    const slotCurrent = ((state.reportDraftSlots[slotId] || []).length) + state.reportCompressingCount;
    const slotRemaining = BCTT_MAX_PHOTOS_PER_SLOT - slotCurrent;
    if (slotRemaining <= 0) {
      state.reportDraftError = `Khung ${slotId} chỉ được thêm tối đa ${BCTT_MAX_PHOTOS_PER_SLOT} ảnh. Hãy bấm ✕ xóa ảnh cũ nếu muốn đổi ảnh khác.`;
      renderReportModal();
      return;
    }

    const currentTotal = getDraftTotalPhotoCount() + state.reportCompressingCount;
    const dayRemaining = BCTT_MAX_PHOTOS_PER_DAY - currentTotal;
    const remaining = Math.min(slotRemaining, dayRemaining);
    if (remaining <= 0) {
      state.reportDraftError = `Đã đủ tối đa ${BCTT_MAX_PHOTOS_PER_DAY}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh cho cả 3 khung giờ (9h, 12h, 15h). Hãy xóa bớt ảnh nếu muốn thay thế.`;
      renderReportModal();
      return;
    }

    const skippedCount = Math.max(0, files.length - remaining);
    const batch = files.slice(0, remaining);
    state.reportDraftError = skippedCount > 0
      ? `Mỗi khung giờ chỉ thêm tối đa ${BCTT_MAX_PHOTOS_PER_SLOT} ảnh — chỉ giữ ảnh đầu tiên (đã bỏ qua ${skippedCount} ảnh dư).`
      : '';
    state.reportCompressingCount += batch.length;
    renderReportModal();

    try {
      await runWithConcurrency(batch, BCTT_COMPRESS_CONCURRENCY, async (file) => {
        try {
          const item = await compressPhotoDual(file, slotId);
          if (!Array.isArray(state.reportDraftSlots[slotId])) state.reportDraftSlots[slotId] = [];
          state.reportDraftSlots[slotId].push(item);
          state.thumbCache.set(item.photoId, item.thumbUrl);
          state.hdCache.set(item.photoId, item.fullUrl);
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
  // GỬI / CẬP NHẬT / XÓA BÁO CÁO TRUYỀN THÔNG
  // ========================================================================
  function estimateDayDocBytesExcluding(excludeMemberId) {
    let bytes = 512;
    Object.keys(state.reportsMap || {}).forEach((k) => {
      if (k === excludeMemberId) return;
      try { bytes += JSON.stringify(state.reportsMap[k]).length; } catch (e) { }
    });
    return bytes;
  }

  async function submitCurrentReport() {
    if (state.reportSubmitting || state.reportCompressingCount > 0) return false;
    const member = state.members.find((m) => m.id === state.reportTargetMemberId);
    if (!member) {
      state.reportDraftError = 'Không tìm thấy nhân viên trong danh sách cấu hình.';
      renderReportModal();
      return false;
    }

    const check = validateReportDraft({
      memberId: member.id,
      memberName: member.name,
      slots: state.reportDraftSlots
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

    const draftSlotsSnapshot = createEmptySlotsMap();
    const newPhotos = [];
    const keptPhotoIdSet = new Set();
    BCTT_SLOT_IDS.forEach((sid) => {
      const list = Array.isArray(state.reportDraftSlots[sid]) ? state.reportDraftSlots[sid] : [];
      draftSlotsSnapshot[sid] = list.map((p) => {
        keptPhotoIdSet.add(p.photoId);
        if (!p.isExisting && p.fullUrl) newPhotos.push(p);
        return Object.assign({}, p, { slot: sid });
      });
    });

    const removedPhotoIds = existingRec
      ? existingRec.allPhotos.map((p) => p.id).filter((pid) => pid && !keptPhotoIdSet.has(pid))
      : [];
    const noteText = String(state.reportDraftNote || '').trim();

    const baseDayBytes = estimateDayDocBytesExcluding(member.id);
    const estInlineThumbs = BCTT_SLOT_IDS.reduce((sum, sid) => (
      sum + draftSlotsSnapshot[sid].reduce((s2, p) => s2 + (p.thumbUrl ? p.thumbUrl.length : 0), 0)
    ), 0);
    const keepInlineThumbs = (baseDayBytes + estInlineThumbs) <= BCTT_MAX_DAY_INLINE_BUDGET;

    const buildRecord = (allowInline) => {
      const slotsOut = createEmptySlotsMap();
      const slotCounts = { '9h': 0, '12h': 0, '15h': 0 };
      const slotUpdatedAt = { '9h': 0, '12h': 0, '15h': 0 };
      let totalCount = 0;

      BCTT_SLOT_IDS.forEach((sid) => {
        slotsOut[sid] = draftSlotsSnapshot[sid].map((p) => ({
          id: p.photoId,
          slot: sid,
          thumbUrl: allowInline ? (p.thumbUrl || '') : '',
          uploadedAt: Number(p.uploadedAt) || now
        }));
        slotCounts[sid] = slotsOut[sid].length;
        totalCount += slotCounts[sid];
        if (slotsOut[sid].length > 0) {
          slotUpdatedAt[sid] = slotsOut[sid].reduce((mx, p) => Math.max(mx, Number(p.uploadedAt) || now), 0);
        }
      });

      return {
        id: member.id,
        memberId: member.id,
        memberName: member.name,
        memberCode: member.code || '',
        memberDept: member.dept || '',
        slots: slotsOut,
        slotCounts,
        slotUpdatedAt,
        photoCount: totalCount,
        completed: totalCount >= BCTT_MAX_PHOTOS_PER_DAY,
        note: noteText,
        photosExpired: false,
        createdAt: existingRec ? existingRec.createdAt : now,
        updatedAt: now
      };
    };

    const record = buildRecord(keepInlineThumbs);
    const pendingKey = `${dateKey}::${member.id}`;

    // Lưu lạc quan ngay lập tức (0ms)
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
    state.reportModalOpen = false;
    state.reportTargetMemberId = '';
    state.reportDraftSlots = createEmptySlotsMap();
    state.reportDraftNote = '';
    state.reportDraftError = '';
    renderReportModal();
    renderAll();

    showBcttToast(
      record.completed
        ? `🎉 ${member.name} đã hoàn tất báo cáo Truyền thông (đủ 3/3 ảnh)!`
        : `✅ Đã lưu báo cáo Truyền thông (${record.photoCount}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh) của ${member.name}!`,
      'success'
    );

    if (!db) {
      pendingLocalWrites.delete(pendingKey);
      return true;
    }

    try {
      setSyncIndicator(
        'syncing',
        newPhotos.length ? `⚡ Đang tải ${newPhotos.length} ảnh...` : 'Đang đồng bộ báo cáo...'
      );
      const col = db.collection(getCollectionName());

      if (newPhotos.length > 0) {
        // Ảnh lưu đúng N ngày gần nhất: ngày 1 hết hạn đúng 00:00 sang ngày (N+1) (VD 10 ngày -> sang ngày 11 xóa ngày 1)
        const expireAtDate = parseIsoDateLocal(shiftIsoDate(dateKey, normalizeRetentionDays(state.retentionDays)));
        await runWithConcurrency(newPhotos, BCTT_UPLOAD_CONCURRENCY, (ph) =>
          withRetry(() => col.doc(BCTT_IMG_DOC_PREFIX + ph.photoId).set({
            photoId: ph.photoId,
            date: dateKey,
            slot: ph.slot,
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

      const writeDayRecord = (recToSave) => withRetry(() => col.doc(BCTT_DAY_DOC_PREFIX + dateKey).set({
        date: dateKey,
        updatedAt: now,
        reportsMap: { [member.id]: recToSave }
      }, { merge: true }), 3, 350);

      try {
        await writeDayRecord(record);
      } catch (dayErr) {
        const msg = String((dayErr && dayErr.message) || dayErr || '').toLowerCase();
        if (keepInlineThumbs && (msg.includes('maximum size') || msg.includes('exceeds') || msg.includes('invalid-argument'))) {
          await writeDayRecord(buildRecord(false));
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
      console.error('[BaoCaoTruyenThong] submitCurrentReport failed:', err);
      if (state.selectedDate === dateKey) {
        state.reportsMap = prevReportsMap;
        lastRenderedReportsSig = computeReportsSignature(prevReportsMap);
        writeDayCache(dateKey, prevReportsMap);
        renderAll({ preserveModals: true });
      }
      setSyncIndicator('error', 'Lỗi gửi báo cáo');
      showBcttToast('⚠️ Lỗi đồng bộ lên Firebase — vui lòng kiểm tra mạng và thử lại!', 'error');
      return false;
    }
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
    const host = document.getElementById('bcttConfirmModalHost');
    if (!host) return;
    if (!state.confirmModalOpen || !state.confirmData) {
      host.innerHTML = '';
      return;
    }
    const c = state.confirmData;
    host.innerHTML = `
      <div class="bctt-modal-backdrop bctt-confirm-backdrop" id="bcttConfirmBackdrop" role="dialog" aria-modal="true" aria-labelledby="bcttConfirmTitle">
        <div class="bctt-confirm-card">
          <div class="bctt-confirm-top">
            <div class="bctt-confirm-icon-ring" aria-hidden="true">🗑️</div>
            <h3 class="bctt-confirm-title" id="bcttConfirmTitle">${escapeHtml(c.title)}</h3>
          </div>
          <div class="bctt-confirm-body">
            ${(c.subjectName || c.detail) ? `
              <div class="bctt-confirm-subject-box">
                ${c.subjectName ? `<div class="bctt-confirm-subject-row"><strong>${escapeHtml(c.subjectName)}</strong>${c.subjectBadge ? `<span class="bctt-slot-chip">${escapeHtml(c.subjectBadge)}</span>` : ''}</div>` : ''}
                ${c.detail ? `<div class="bctt-confirm-detail">${escapeHtml(c.detail)}</div>` : ''}
              </div>` : ''}
            ${c.note ? `<p class="bctt-confirm-note">${escapeHtml(c.note)}</p>` : ''}
          </div>
          <div class="bctt-confirm-actions">
            <button type="button" class="bctt-btn" id="bcttConfirmCancel">${escapeHtml(c.cancelLabel)}</button>
            <button type="button" class="bctt-btn bctt-btn-danger-solid" id="bcttConfirmOk">${escapeHtml(c.confirmLabel)}</button>
          </div>
        </div>
      </div>
    `;
    const bg = document.getElementById('bcttConfirmBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closeConfirmDialog(false); });
    const btnCancel = document.getElementById('bcttConfirmCancel');
    if (btnCancel) btnCancel.addEventListener('click', () => closeConfirmDialog(false));
    const btnOk = document.getElementById('bcttConfirmOk');
    if (btnOk) {
      btnOk.addEventListener('click', () => closeConfirmDialog(true));
      setTimeout(() => { try { btnOk.focus(); } catch (e) { } }, 30);
    }
  }

  async function deleteSinglePhotoFromReport(memberId, slotId, photoId, opts = {}) {
    if (!state.isAdmin) {
      showBcttToast('⛔ Chỉ Quản trị (Admin) mới có quyền xóa trực tiếp ảnh đã nộp.', 'error');
      return false;
    }
    const rec = normalizeReportRecord(state.reportsMap[memberId], memberId);
    if (!rec) return false;
    const sId = normalizeSlotId(slotId);
    const nextSlots = createEmptySlotsMap();
    let found = false;
    let totalRemaining = 0;
    BCTT_SLOT_IDS.forEach((id) => {
      nextSlots[id] = rec.slots[id].filter((p) => {
        if (id === sId && p.id === photoId) {
          found = true;
          return false;
        }
        return true;
      });
      totalRemaining += nextSlots[id].length;
    });
    if (!found) return false;

    if (!opts.skipConfirm) {
      const ok = await openConfirmDialog({
        title: `Xác nhận xóa ảnh khung ${sId}?`,
        subjectName: rec.memberName,
        subjectBadge: `Khung ${sId}`,
        detail: totalRemaining > 0
          ? `Còn lại ${totalRemaining}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh • Ngày ${formatDateVn(state.selectedDate)}`
          : `Đây là ảnh cuối cùng — xóa sẽ hủy báo cáo ngày ${formatDateVn(state.selectedDate)}`,
        confirmLabel: '🗑️ Xóa ảnh này'
      });
      if (!ok) return false;
    }

    if (totalRemaining === 0) {
      return deleteMemberReport(memberId, { skipConfirm: true });
    }

    const dateKey = state.selectedDate;
    const now = Date.now();
    const prevMap = Object.assign({}, state.reportsMap);
    const slotCounts = {
      '9h': nextSlots['9h'].length,
      '12h': nextSlots['12h'].length,
      '15h': nextSlots['15h'].length
    };
    const slotUpdatedAt = {
      '9h': nextSlots['9h'].reduce((m, p) => Math.max(m, p.uploadedAt || 0), 0),
      '12h': nextSlots['12h'].reduce((m, p) => Math.max(m, p.uploadedAt || 0), 0),
      '15h': nextSlots['15h'].reduce((m, p) => Math.max(m, p.uploadedAt || 0), 0)
    };
    const updatedRec = {
      id: rec.id,
      memberId: rec.memberId,
      memberName: rec.memberName,
      memberCode: rec.memberCode,
      memberDept: rec.memberDept,
      slots: nextSlots,
      slotCounts,
      slotUpdatedAt,
      photoCount: totalRemaining,
      completed: totalRemaining >= BCTT_MAX_PHOTOS_PER_DAY,
      note: rec.note,
      photosExpired: false,
      createdAt: rec.createdAt,
      updatedAt: now
    };
    const pendingKey = `${dateKey}::${memberId}`;

    pendingLocalWrites.set(pendingKey, { type: 'set', record: updatedRec, ts: now });
    state.reportsMap = Object.assign({}, state.reportsMap, { [memberId]: updatedRec });
    lastRenderedReportsSig = computeReportsSignature(state.reportsMap);
    writeDayCache(dateKey, state.reportsMap);
    renderAll({ preserveModals: true });
    showBcttToast(`🗑️ Đã xóa ảnh khung ${sId} của ${rec.memberName}.`, 'info');

    const db = getDb();
    if (!db) {
      pendingLocalWrites.delete(pendingKey);
      return true;
    }
    try {
      setSyncIndicator('syncing', 'Đang cập nhật ảnh...');
      await withRetry(() => db.collection(getCollectionName()).doc(BCTT_DAY_DOC_PREFIX + dateKey).set({
        date: dateKey,
        updatedAt: now,
        reportsMap: { [memberId]: updatedRec }
      }, { merge: true }), 3, 350);
      pendingLocalWrites.delete(pendingKey);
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
      showBcttToast('Không xóa được ảnh trên Firebase!', 'error');
      return false;
    }
  }

  async function deleteMemberReport(memberId, opts = {}) {
    const rec = normalizeReportRecord(state.reportsMap[memberId], memberId);
    if (!rec) return false;
    if (!state.isAdmin) {
      showBcttToast('⛔ Chỉ Quản trị (Admin) mới có quyền xóa báo cáo đã nộp.', 'error');
      return false;
    }
    if (!opts.skipConfirm) {
      const ok = await openConfirmDialog({
        title: 'Xác nhận xóa báo cáo Truyền thông?',
        subjectName: rec.memberName,
        subjectBadge: `${rec.photoCount}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh`,
        detail: `Xóa toàn bộ ${rec.photoCount} ảnh (9h, 12h, 15h) • Ngày ${formatDateVn(state.selectedDate)}`,
        confirmLabel: '🗑️ Xóa báo cáo'
      });
      if (!ok) return false;
    }

    const dateKey = state.selectedDate;
    const prevMap = Object.assign({}, state.reportsMap);
    const nextMap = Object.assign({}, state.reportsMap);
    delete nextMap[memberId];
    const pendingKey = `${dateKey}::${memberId}`;

    pendingLocalWrites.set(pendingKey, { type: 'delete', record: null, ts: Date.now() });
    state.reportsMap = nextMap;
    lastRenderedReportsSig = computeReportsSignature(nextMap);
    writeDayCache(dateKey, state.reportsMap);
    renderAll({ preserveModals: true });
    showBcttToast(`🗑️ Đã xóa báo cáo của ${rec.memberName}.`, 'info');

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
      await withRetry(() => db.collection(getCollectionName()).doc(BCTT_DAY_DOC_PREFIX + dateKey).set({
        date: dateKey,
        updatedAt: Date.now(),
        reportsMap: { [memberId]: delVal }
      }, { merge: true }), 3, 350);
      pendingLocalWrites.delete(pendingKey);
      if (rec.allPhotos.length) {
        deletePhotoDocsInBackground(rec.allPhotos.map((p) => p.id));
      }
      setSyncIndicator('online', 'Đã đồng bộ realtime');
      return true;
    } catch (err) {
      pendingLocalWrites.delete(pendingKey);
      console.error('[BaoCaoTruyenThong] deleteMemberReport failed:', err);
      if (state.selectedDate === dateKey) {
        state.reportsMap = prevMap;
        lastRenderedReportsSig = computeReportsSignature(prevMap);
        writeDayCache(dateKey, prevMap);
        renderAll({ preserveModals: true });
      }
      setSyncIndicator('error', 'Lỗi xóa báo cáo');
      showBcttToast('Không xóa được báo cáo trên Firebase!', 'error');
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
      scheduleDailyAutoCleanup();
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
  // THỐNG KÊ NGÀY & TỪNG KHUNG GIỜ (9h / 12h / 15h)
  // ========================================================================
  function computeDailyStats() {
    const members = state.members;
    const total = members.length;
    let doneCount = 0; // Đủ 3/3 ảnh -> Hoàn tất báo cáo
    let partialCount = 0; // 1 hoặc 2 ảnh -> Đang báo cáo
    let pendingCount = 0; // 0 ảnh -> Chưa báo cáo
    let totalPhotos = 0;
    const slotDoneMembers = { '9h': 0, '12h': 0, '15h': 0 };
    const slotPhotoCounts = { '9h': 0, '12h': 0, '15h': 0 };

    const rows = members.map((m) => {
      const rec = normalizeReportRecord(state.reportsMap[m.id], m.id);
      const photoCount = rec ? rec.photoCount : 0;
      totalPhotos += photoCount;

      let stateTag = 'pending';
      if (photoCount >= BCTT_MAX_PHOTOS_PER_DAY) {
        stateTag = 'done';
        doneCount++;
      } else if (photoCount > 0) {
        stateTag = 'partial';
        partialCount++;
      } else {
        pendingCount++;
      }

      const hasSlot = { '9h': false, '12h': false, '15h': false };
      if (rec) {
        BCTT_SLOT_IDS.forEach((sid) => {
          const c = rec.photosExpired ? (rec.slotCounts[sid] || 0) : rec.slots[sid].length;
          if (c > 0) {
            hasSlot[sid] = true;
            slotDoneMembers[sid]++;
            slotPhotoCounts[sid] += c;
          }
        });
      }

      return {
        member: m,
        record: rec,
        photoCount,
        completed: stateTag === 'done',
        stateTag,
        hasSlot
      };
    });

    const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
    const maxDailyPhotos = total * BCTT_MAX_PHOTOS_PER_DAY;

    return {
      total,
      doneCount,
      partialCount,
      pendingCount,
      totalPhotos,
      maxDailyPhotos,
      pct,
      slotDoneMembers,
      slotPhotoCounts,
      rows
    };
  }

  // ========================================================================
  // XUẤT ẢNH PNG TỪNG KHUNG GIỜ (9h / 12h / 15h) & TỔNG HỢP CẢ NGÀY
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

  function drawCoverImage(ctx, im, x, y, w, h, radius = 12) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
    if (im && im.width && im.height) {
      const sc = Math.max(w / im.width, h / im.height);
      const dw = im.width * sc;
      const dh = im.height * sc;
      ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(x, y, w, h);
    }
    ctx.restore();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  async function renderSlotExportPng(slotKey = '9h') {
    const mode = slotKey === 'all' ? 'all' : normalizeSlotId(slotKey);
    const slotMeta = mode === 'all' ? null : BCTT_SLOT_MAP[mode];
    const stats = computeDailyStats();
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);

    if (typeof document !== 'undefined' && document.fonts && typeof document.fonts.load === 'function') {
      const sample = 'BÁO CÁO TRUYỀN THÔNG KHUNG 9H 12H 15H HOÀN TẤT CHƯA NỘP 0123456789%';
      try {
        await Promise.all([
          document.fonts.load('700 14px "UTM Avo"', sample),
          document.fonts.load('700 20px "UTM Avo"', sample),
          document.fonts.load('700 30px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    // Thu thập ảnh cần vẽ (ưu tiên ảnh HD cho bản xuất PNG sắc nét!)
    const neededPhotoIds = [];
    stats.rows.forEach(({ record }) => {
      if (!record || record.photosExpired) return;
      const list = mode === 'all' ? record.allPhotos : (record.slots[mode] || []);
      list.forEach((p) => { if (p.id) neededPhotoIds.push(p.id); });
    });

    const photoMap = new Map();
    await runWithConcurrency(Array.from(new Set(neededPhotoIds)), 4, async (pid) => {
      const hdOrThumb = (await loadPhotoHd(pid)) || state.thumbCache.get(pid) || '';
      const im = await loadImgEl(hdOrThumb);
      if (im) photoMap.set(pid, im);
    });

    const W = 1400;
    const PAD = 32;
    const innerW = W - PAD * 2;
    const HERO_H = 132;
    const CARD_GAP = 14;
    const THUMB_H = mode === 'all' ? 128 : 156;
    const THUMB_W = mode === 'all' ? 152 : 186;

    const cardHeights = stats.rows.map(({ record }) => {
      if (mode === 'all') {
        const hasAnyPhoto = Boolean(record && !record.photosExpired && record.allPhotos.length > 0);
        if (hasAnyPhoto) return 64 + 28 + THUMB_H + (record.note ? 30 : 14);
        return record && record.note ? 92 : 66;
      }
      const slotPhotos = (record && !record.photosExpired) ? (record.slots[mode] || []) : [];
      if (slotPhotos.length > 0) {
        return 66 + THUMB_H + (record.note ? 30 : 14);
      }
      return record && record.note ? 92 : 66;
    });

    const totalCardsH = cardHeights.reduce((a, b) => a + b + CARD_GAP, 0);
    const H = Math.max(380, PAD + HERO_H + 22 + totalCardsH + 54);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Banner theo khung giờ
    let y = PAD;
    const grad = ctx.createLinearGradient(PAD, y, PAD + innerW, y + HERO_H);
    if (mode === '9h') {
      grad.addColorStop(0, '#1e3a8a');
      grad.addColorStop(0.55, '#1d4ed8');
      grad.addColorStop(1, '#2563eb');
    } else if (mode === '12h') {
      grad.addColorStop(0, '#78350f');
      grad.addColorStop(0.55, '#b45309');
      grad.addColorStop(1, '#d97706');
    } else if (mode === '15h') {
      grad.addColorStop(0, '#4c1d95');
      grad.addColorStop(0.55, '#6d28d9');
      grad.addColorStop(1, '#7c3aed');
    } else {
      grad.addColorStop(0, '#3b0764');
      grad.addColorStop(0.55, '#6d28d9');
      grad.addColorStop(1, '#db2777');
    }
    ctx.save();
    roundRectPath(ctx, PAD, y, innerW, HERO_H, 20);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    const titleStr = mode === 'all'
      ? '📣 BÁO CÁO TRUYỀN THÔNG — CẢ NGÀY (9H · 12H · 15H)'
      : `📣 BÁO CÁO TRUYỀN THÔNG — KHUNG ${slotMeta.label.toUpperCase()}`;
    let tSize = 29;
    ctx.font = `700 ${tSize}px ${BCTT_CANVAS_FONT}`;
    while (tSize > 19 && ctx.measureText(titleStr).width > 760) {
      tSize -= 1;
      ctx.font = `700 ${tSize}px ${BCTT_CANVAS_FONT}`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(titleStr, PAD + 28, y + 54);

    ctx.font = `700 15.5px ${BCTT_CANVAS_FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const slotPhotoTotal = mode === 'all' ? stats.totalPhotos : (stats.slotPhotoCounts[mode] || 0);
    ctx.fillText(
      `${dowVn}, ngày ${dateVn}  •  ${slotPhotoTotal} ảnh${mode === 'all' ? ` / ${stats.maxDailyPhotos}` : ` khung ${slotMeta.label}`}  •  Xuất lúc ${formatTimeHm(Date.now())}`,
      PAD + 28,
      y + 92
    );

    // 3 ô KPI bên phải banner
    const slotDone = mode === 'all' ? stats.doneCount : (stats.slotDoneMembers[mode] || 0);
    const slotPending = mode === 'all' ? (stats.total - stats.doneCount) : Math.max(0, stats.total - slotDone);
    const kpiBoxes = mode === 'all'
      ? [
        { lbl: 'HOÀN TẤT (3/3)', val: `${stats.doneCount}/${stats.total}`, bg: 'rgba(16,185,129,0.32)', fg: '#ecfdf5' },
        { lbl: 'ĐANG BÁO (1-2)', val: `${stats.partialCount}`, bg: 'rgba(59,130,246,0.32)', fg: '#dbeafe' },
        { lbl: 'CHƯA BÁO', val: `${stats.pendingCount}`, bg: 'rgba(251,191,36,0.30)', fg: '#fef9c3' }
      ]
      : [
        { lbl: `ĐÃ BÁO ${slotMeta.label.toUpperCase()}`, val: `${slotDone}/${stats.total}`, bg: 'rgba(16,185,129,0.32)', fg: '#ecfdf5' },
        { lbl: `CHƯA NỘP ${slotMeta.label.toUpperCase()}`, val: `${slotPending}`, bg: 'rgba(251,191,36,0.30)', fg: '#fef9c3' },
        { lbl: 'HOÀN TẤT (3/3)', val: `${stats.doneCount}/${stats.total}`, bg: 'rgba(255,255,255,0.20)', fg: '#ffffff' }
      ];

    let kx = PAD + innerW - 26 - kpiBoxes.length * 148 - (kpiBoxes.length - 1) * 10;
    kpiBoxes.forEach((kb) => {
      roundRectPath(ctx, kx, y + 24, 148, 84, 14);
      ctx.fillStyle = kb.bg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `700 11.5px ${BCTT_CANVAS_FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(kb.lbl, kx + 74, y + 49);
      ctx.fillStyle = kb.fg;
      ctx.font = `700 26px ${BCTT_CANVAS_FONT}`;
      ctx.fillText(kb.val, kx + 74, y + 87);
      kx += 158;
    });

    y += HERO_H + 22;

    stats.rows.forEach(({ member, record, photoCount, completed }, idx) => {
      const ch = cardHeights[idx];
      const slotPhotos = (mode !== 'all' && record && !record.photosExpired) ? (record.slots[mode] || []) : [];
      const hasSlotPhoto = mode === 'all' ? photoCount > 0 : (slotPhotos.length > 0 || (record && record.photosExpired && (record.slotCounts[mode] || 0) > 0));

      const cardBg = completed ? '#f0fdf4' : (hasSlotPhoto ? '#ffffff' : '#fffbeb');
      const cardBorder = completed ? '#86efac' : (hasSlotPhoto ? '#93c5fd' : '#fde68a');

      ctx.save();
      roundRectPath(ctx, PAD, y, innerW, ch, 16);
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = cardBorder;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();

      // STT badge
      ctx.textAlign = 'center';
      roundRectPath(ctx, PAD + 16, y + 16, 34, 34, 9);
      ctx.fillStyle = completed ? '#15803d' : (hasSlotPhoto ? '#2563eb' : '#d97706');
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 15px ${BCTT_CANVAS_FONT}`;
      ctx.fillText(String(idx + 1), PAD + 33, y + 39);

      // Tên + Mã NV + Bộ phận
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 19px ${BCTT_CANVAS_FONT}`;
      const nameLine = member.name + (member.code ? ` (${member.code})` : '') + (member.dept ? ` — ${member.dept}` : '');
      ctx.fillText(nameLine, PAD + 62, y + 40, 680);

      // Badge trạng thái góc phải
      let badgeTxt = '';
      let badgeBg = '#fef3c7';
      let badgeFg = '#b45309';

      if (mode === 'all') {
        if (completed) {
          badgeTxt = `✅ HOÀN TẤT (${photoCount}/3 ẢNH) • 🕒 ${formatTimeHm(record.updatedAt)}`;
          badgeBg = '#dcfce7';
          badgeFg = '#15803d';
        } else if (photoCount > 0) {
          badgeTxt = `🔄 ĐANG BÁO (${photoCount}/3 ẢNH) • 🕒 ${formatTimeHm(record.updatedAt)}`;
          badgeBg = '#dbeafe';
          badgeFg = '#1d4ed8';
        } else {
          badgeTxt = '⏳ CHƯA BÁO CÁO (0/3)';
        }
      } else {
        if (hasSlotPhoto) {
          const ts = (record && record.slotUpdatedAt && record.slotUpdatedAt[mode]) || (record && record.updatedAt) || 0;
          const sCount = slotPhotos.length || (record && record.slotCounts[mode]) || 0;
          badgeTxt = `✅ ĐÃ BÁO ${slotMeta.label.toUpperCase()} (${sCount} ảnh) • 🕒 ${formatTimeHm(ts)}  |  Tổng ${photoCount}/3${completed ? ' ✓' : ''}`;
          badgeBg = completed ? '#dcfce7' : '#dbeafe';
          badgeFg = completed ? '#15803d' : '#1d4ed8';
        } else if (completed) {
          badgeTxt = `✅ ĐÃ HOÀN TẤT NGÀY (3/3 ẢNH)`;
          badgeBg = '#dcfce7';
          badgeFg = '#15803d';
        } else {
          badgeTxt = `⏳ CHƯA BÁO ${slotMeta.label.toUpperCase()}  •  Tổng ${photoCount}/3`;
        }
      }

      ctx.font = `700 13px ${BCTT_CANVAS_FONT}`;
      const bw = Math.max(168, ctx.measureText(badgeTxt).width + 30);
      const bx = PAD + innerW - 18 - bw;
      roundRectPath(ctx, bx, y + 17, bw, 32, 999);
      ctx.fillStyle = badgeBg;
      ctx.fill();
      ctx.fillStyle = badgeFg;
      ctx.textAlign = 'center';
      ctx.fillText(badgeTxt, bx + bw / 2, y + 38);

      // Nội dung ảnh
      let curY = y + 62;
      if (mode === 'all' && record && !record.photosExpired && record.allPhotos.length > 0) {
        const colW = Math.floor((innerW - 36 - 24) / 3);
        BCTT_SLOTS.forEach((slot, sIdx) => {
          const sx = PAD + 18 + sIdx * (colW + 12);
          const sPhotos = record.slots[slot.id] || [];
          roundRectPath(ctx, sx, curY, colW, 24, 7);
          ctx.fillStyle = sPhotos.length ? slot.accentBg : '#f1f5f9';
          ctx.fill();
          ctx.textAlign = 'left';
          ctx.fillStyle = sPhotos.length ? slot.accentDark : '#64748b';
          ctx.font = `700 12.5px ${BCTT_CANVAS_FONT}`;
          const sTime = (record.slotUpdatedAt && record.slotUpdatedAt[slot.id]) ? ` • ${formatTimeHm(record.slotUpdatedAt[slot.id])}` : '';
          ctx.fillText(`${slot.icon} ${slot.title} (${sPhotos.length} ảnh)${sTime}`, sx + 10, curY + 16);

          const imgY = curY + 28;
          if (sPhotos.length > 0) {
            const pW = sPhotos.length === 1 ? Math.min(THUMB_W + 40, colW) : Math.floor((colW - (sPhotos.length - 1) * 8) / sPhotos.length);
            sPhotos.forEach((p, pIdx) => {
              drawCoverImage(ctx, photoMap.get(p.id), sx + pIdx * (pW + 8), imgY, pW, THUMB_H, 10);
            });
          } else {
            roundRectPath(ctx, sx, imgY, colW, THUMB_H, 10);
            ctx.fillStyle = '#f8fafc';
            ctx.fill();
            ctx.strokeStyle = '#e2e8f0';
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#94a3b8';
            ctx.font = `700 13px ${BCTT_CANVAS_FONT}`;
            ctx.fillText(completed ? 'Đã đủ 3/3 ảnh' : 'Chưa nộp ảnh', sx + colW / 2, imgY + THUMB_H / 2 + 5);
          }
        });
        curY += 28 + THUMB_H + 12;
      } else if (mode !== 'all' && slotPhotos.length > 0) {
        let tx = PAD + 18;
        slotPhotos.forEach((p) => {
          drawCoverImage(ctx, photoMap.get(p.id), tx, curY, THUMB_W, THUMB_H, 12);
          tx += THUMB_W + 14;
        });
        curY += THUMB_H + 12;
      }

      if (record && record.note) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#334155';
        ctx.font = `700 13.5px ${BCTT_CANVAS_FONT}`;
        ctx.fillText(`📝 Ghi chú: ${record.note}`, PAD + 18, curY + 14, innerW - 36);
      }

      y += ch + CARD_GAP;
    });

    // Footer
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = `700 13px ${BCTT_CANVAS_FONT}`;
    ctx.fillText('Hệ thống BÁO CÁO TRUYỀN THÔNG (9h · 12h · 15h) — Tài liệu hỗ trợ vận hành', PAD, H - 18);
    ctx.textAlign = 'right';
    ctx.fillText(`Ngày ${dateVn} • Đủ 3 ảnh = Hoàn tất báo cáo`, PAD + innerW, H - 18);

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
    const suffix = mode === 'all' ? 'cangay' : mode;
    return {
      dataUrl,
      blob,
      slot: mode,
      fileName: `baocaotruyenthong_${suffix}_${state.selectedDate}.png`
    };
  }

  async function openExportPngFlow(slotKey = '9h') {
    const targetSlot = slotKey === 'all' ? 'all' : normalizeSlotId(slotKey);
    if (state.exportingPng) return;
    state.exportingPng = true;
    state.exportSlot = targetSlot;
    state.exportModalOpen = true;
    state.exportDataUrl = '';
    state.exportBlob = null;
    const slotLabel = targetSlot === 'all' ? 'Cả ngày (9h · 12h · 15h)' : `Khung ${targetSlot}`;
    state.exportBannerText = `⏳ Đang tạo ảnh báo cáo Truyền thông — ${slotLabel}...`;
    state.exportBannerTone = 'info';
    renderExportModal();

    try {
      const res = await renderSlotExportPng(targetSlot);
      state.exportDataUrl = res.dataUrl;
      state.exportBlob = res.blob;
      state.exportFileName = res.fileName;
      state.exportBannerText = `✅ Đã tạo ảnh Truyền thông (${slotLabel}) — bấm Sao chép dán Zalo hoặc Lưu về máy!`;
      state.exportBannerTone = 'success';
    } catch (err) {
      console.error('[BaoCaoTruyenThong] export PNG failed:', err);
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
        showBcttToast('📋 Đã sao chép ảnh — dán vào Zalo ngay!', 'success');
        return;
      }
    } catch (e) { }
    showBcttToast('Nhấn giữ / chuột phải vào ảnh để sao chép hoặc bấm Lưu về máy.', 'info');
  }

  function downloadExportPng() {
    if (!state.exportDataUrl) return;
    const a = document.createElement('a');
    a.href = state.exportDataUrl;
    a.download = state.exportFileName || `baocaotruyenthong_${state.exportSlot}_${state.selectedDate}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showBcttToast('⬇️ Đã lưu ảnh PNG về máy!', 'success');
  }

  function getDirectLinkUrl() {
    if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
      const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH)
        ? window.__PHANCA_APP_ROOT_PATH
        : '/phanca/';
      return `${window.location.origin}${rootPath}baocaotruyenthong/`;
    }
    return 'https://leevu221-lang.github.io/phanca/baocaotruyenthong/';
  }

  function copyDirectLink() {
    const url = getDirectLinkUrl();
    const ok = () => showBcttToast(`🔗 Đã copy link Báo cáo Truyền thông: ${url}`, 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(ok).catch(ok);
    } else {
      ok();
    }
  }

  // ========================================================================
  // NẠP NHANH DANH SÁCH NV (ADMIN)
  // ========================================================================
  function importMembersFromOtherModules() {
    const out = [];
    const seen = new Set();
    const pushItem = (raw) => {
      const m = normalizeMember(raw);
      if (!m) return;
      const k = stripVn(m.name);
      if (seen.has(k)) return;
      seen.add(k);
      out.push(m);
    };

    try {
      const raw8 = localStorage.getItem('PHANCA_BC8NTTT_CONFIG_CACHE_V1');
      if (raw8) {
        const parsed = JSON.parse(raw8);
        if (parsed && Array.isArray(parsed.members)) {
          parsed.members.forEach((m) => pushItem({ name: m.name, code: m.code || '', dept: m.area || (m.role === 'pg' ? 'PG' : 'NV') }));
        }
      }
    } catch (e) { }

    if (!out.length) {
      try {
        const rawCvst = localStorage.getItem('PHANCA_CVST_CONFIG_CACHE_V1');
        if (rawCvst) {
          const parsed = JSON.parse(rawCvst);
          if (parsed && Array.isArray(parsed.staff)) {
            parsed.staff.forEach((s) => pushItem({ name: s.name, code: s.code || '', dept: s.role || '' }));
          }
        }
      } catch (e) { }
    }
    return out;
  }

  function parseBulkMembersText(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((line) => {
      const parts = line.split(/\t|\|/).map((p) => p.trim()).filter(Boolean);
      if (!parts.length) return;
      let name = parts[0];
      let code = '';
      let dept = '';
      if (parts.length >= 2) {
        if (/^\d{3,8}$/.test(parts[0]) && parts[1]) {
          code = parts[0];
          name = parts[1];
          dept = parts[2] || '';
        } else {
          code = parts[1];
          dept = parts[2] || '';
        }
      }
      const dashM = name.match(/^(\d{3,8})\s*[-–—]\s*(.+)$/);
      if (dashM) {
        if (!code) code = dashM[1];
        name = dashM[2].trim();
      }
      if (name) out.push({ name, code, dept });
    });
    return out;
  }

  // ========================================================================
  // RENDERING — SHELL, EMPTY STATE, DASHBOARD & MODALS
  // ========================================================================
  function ensureRootShell() {
    rootHostEl = document.getElementById('sectionBaoCaoTruyenThong');
    if (!rootHostEl) return false;
    if (!rootHostEl.querySelector('#bcttAppBody')) {
      rootHostEl.innerHTML = `
        <div class="bctt-wrap">
          <div id="bcttAppBody"></div>
        </div>
        <div id="bcttReportModalHost"></div>
        <div id="bcttLightboxHost"></div>
        <div id="bcttPinModalHost"></div>
        <div id="bcttAdminModalHost"></div>
        <div id="bcttExportModalHost"></div>
        <div id="bcttConfirmModalHost"></div>
      `;
    }
    return true;
  }

  function renderAll(opts = {}) {
    if (!ensureRootShell()) return;
    const body = document.getElementById('bcttAppBody');
    if (!body) return;

    const activeEl = (typeof document !== 'undefined') ? document.activeElement : null;
    const keepSearchFocus = Boolean(opts.preserveModals && activeEl && activeEl.id === 'bcttBoardSearch');
    const searchCaret = keepSearchFocus ? activeEl.selectionStart : null;

    if (!state.members.length && !state.isAdmin) {
      body.innerHTML = renderEmptyConfigScreenHtml();
      bindEmptyConfigEvents();
    } else {
      body.innerHTML = renderDashboardHtml();
      bindDashboardEvents();
    }

    if (keepSearchFocus) {
      const nextSearch = document.getElementById('bcttBoardSearch');
      if (nextSearch) {
        try {
          nextSearch.focus();
          if (searchCaret !== null) nextSearch.setSelectionRange(searchCaret, searchCaret);
        } catch (e) { }
      }
    }

    if (opts.preserveModals && !opts.forceModals) return;

    if (opts.forceModals || state.reportModalOpen || (document.getElementById('bcttReportModalHost') || {}).innerHTML) renderReportModal();
    if (opts.forceModals || state.lightboxOpen || (document.getElementById('bcttLightboxHost') || {}).innerHTML) renderLightbox();
    if (opts.forceModals || state.pinModalOpen || (document.getElementById('bcttPinModalHost') || {}).innerHTML) renderPinModal();
    if (opts.forceModals || state.adminModalOpen || (document.getElementById('bcttAdminModalHost') || {}).innerHTML) renderAdminModal();
    if (opts.forceModals || state.exportModalOpen || (document.getElementById('bcttExportModalHost') || {}).innerHTML) renderExportModal();
    if (opts.forceModals || state.confirmModalOpen || (document.getElementById('bcttConfirmModalHost') || {}).innerHTML) renderConfirmModal();
  }

  function renderEmptyConfigScreenHtml() {
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);
    return `
      <section class="bctt-empty-screen">
        <div class="bctt-empty-card">
          <div class="bctt-empty-hero">
            <div class="bctt-empty-icon">📣</div>
            <h2>BÁO CÁO TRUYỀN THÔNG</h2>
            <p>${escapeHtml(dowVn)}, ngày ${escapeHtml(dateVn)} • 3 khung giờ 9h · 12h · 15h</p>
          </div>
          <div class="bctt-empty-body">
            <div class="bctt-empty-notice">
              <strong>Danh sách nhân viên hiện đang trống</strong>
              <span>Quản trị (Admin) vui lòng thêm danh sách nhân viên siêu thị để bắt đầu báo cáo ảnh Truyền thông theo 3 khung giờ <b>9h</b>, <b>12h</b>, <b>15h</b> (mỗi NV tối đa <b>3 ảnh</b> — đủ 3 ảnh = <b>Hoàn tất báo cáo</b>).</span>
            </div>
            <div class="bctt-empty-actions">
              <button type="button" class="bctt-btn bctt-btn-primary bctt-btn-lg" id="bcttEmptyBtnAdmin">⚙️ Quản trị thêm danh sách NV</button>
              <button type="button" class="bctt-btn" id="bcttEmptyBtnCopyLink">🔗 Copy link báo cáo</button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function bindEmptyConfigEvents() {
    const btnAdmin = document.getElementById('bcttEmptyBtnAdmin');
    if (btnAdmin) btnAdmin.addEventListener('click', openAdminEntry);
    const btnCopy = document.getElementById('bcttEmptyBtnCopyLink');
    if (btnCopy) btnCopy.addEventListener('click', copyDirectLink);
  }

  function renderDashboardHtml() {
    const stats = computeDailyStats();
    const todayIso = getTodayIso();
    const isToday = state.selectedDate === todayIso;
    const dateVn = formatDateVn(state.selectedDate);
    const dowVn = getWeekdayLabelVn(state.selectedDate);
    const slotsToDisplay = state.slotFilter === 'all' ? BCTT_SLOTS : [BCTT_SLOT_MAP[state.slotFilter]];

    const q = stripVn(state.searchQuery);
    const visibleRows = stats.rows.filter(({ member, stateTag }) => {
      if (state.statusFilter === 'done' && stateTag !== 'done') return false;
      if (state.statusFilter === 'partial' && stateTag !== 'partial') return false;
      if (state.statusFilter === 'pending' && stateTag !== 'pending') return false;
      if (q && !stripVn(`${member.name} ${member.code} ${member.dept}`).includes(q)) return false;
      return true;
    });

    const cardsHtml = !state.members.length
      ? `<div class="bctt-board-empty">
          <strong>Chưa có nhân viên nào trong danh sách.</strong>
          <span>Bấm <b>⚙️ Quản trị</b> ở góc trên để thêm danh sách nhân viên báo cáo Truyền thông.</span>
          <button type="button" class="bctt-btn bctt-btn-primary" id="bcttBoardEmptyAdminBtn">⚙️ Thêm nhân viên ngay</button>
        </div>`
      : (visibleRows.length
        ? visibleRows.map(({ member, record, photoCount, completed, stateTag }, idx) => {
          const statusBadge = completed
            ? `<span class="bctt-status-pill is-done">✅ Hoàn tất (${photoCount}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh)</span>`
            : (stateTag === 'partial'
              ? `<span class="bctt-status-pill is-partial">🔄 Đang báo (${photoCount}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh)</span>`
              : `<span class="bctt-status-pill is-pending">⏳ Chưa báo (0/${BCTT_MAX_PHOTOS_PER_DAY})</span>`);

          const timeBadge = record
            ? `<span class="bctt-time-pill">🕒 Cập nhật ${formatDateTimeShort(record.updatedAt)}</span>`
            : '';

          const expiredHtml = (record && record.photosExpired)
            ? `<div class="bctt-expired-note">🧹 Đã tự động dọn ${photoCount} ảnh sau ${state.retentionDays} ngày (vẫn giữ lịch sử: 9h ${record.slotCounts['9h']} ảnh • 12h ${record.slotCounts['12h']} ảnh • 15h ${record.slotCounts['15h']} ảnh).</div>`
            : '';

          const slotsGridHtml = (record && record.photosExpired)
            ? ''
            : `<div class="bctt-slots-grid${slotsToDisplay.length === 1 ? ' is-single-slot' : ''}">
                ${slotsToDisplay.map((slot) => {
                  const slotPhotos = record ? (record.slots[slot.id] || []) : [];
                  const slotTs = (record && record.slotUpdatedAt && record.slotUpdatedAt[slot.id]) || 0;
                  const canAddToSlot = slotPhotos.length < BCTT_MAX_PHOTOS_PER_SLOT && photoCount < BCTT_MAX_PHOTOS_PER_DAY;
                  const thumbsHtml = slotPhotos.map((p, pIdx) => {
                    const thumbSrc = state.thumbCache.get(p.id) || p.thumbUrl || state.hdCache.get(p.id) || '';
                    return `
                      <div class="bctt-thumb-wrap">
                        <button type="button" class="bctt-thumb-btn" data-bctt-photo-id="${escapeHtml(p.id)}" data-bctt-lb-member="${escapeHtml(member.id)}" data-bctt-lb-photo="${escapeHtml(p.id)}" title="Bấm xem ảnh rõ nét">
                          ${thumbSrc
                            ? `<img class="bctt-thumb-img" src="${thumbSrc}" alt="Ảnh ${slot.label} #${pIdx + 1}" loading="lazy" decoding="async">`
                            : `<span class="bctt-thumb-loading">⏳</span>`}
                        </button>
                        ${state.isAdmin ? `<button type="button" class="bctt-thumb-del" data-bctt-del-member="${escapeHtml(member.id)}" data-bctt-del-slot="${escapeHtml(slot.id)}" data-bctt-del-photo="${escapeHtml(p.id)}" title="Admin xóa ảnh này" aria-label="Xóa ảnh">✕</button>` : ''}
                      </div>`;
                  }).join('');

                  return `
                    <div class="bctt-slot-box is-slot-${slot.id}${slotPhotos.length ? ' has-photo' : ''}">
                      <div class="bctt-slot-head">
                        <span class="bctt-slot-title">${slot.icon} ${slot.title}</span>
                        ${slotPhotos.length
                          ? `<span class="bctt-slot-done-tag">✓ 1/1 ảnh${slotTs ? ` • ${formatTimeHm(slotTs)}` : ''}</span>`
                          : `<span class="bctt-slot-empty-tag">Chưa nộp</span>`}
                      </div>
                      <div class="bctt-slot-body">
                        ${slotPhotos.length ? `<div class="bctt-slot-thumbs">${thumbsHtml}</div>` : ''}
                        ${canAddToSlot
                          ? `<button type="button" class="bctt-slot-add-btn" data-bctt-open-member="${escapeHtml(member.id)}" data-bctt-open-slot="${escapeHtml(slot.id)}">🖼️ Thêm ảnh ${slot.label}</button>`
                          : ''}
                      </div>
                    </div>`;
                }).join('')}
              </div>`;

          const noteHtml = (record && record.note)
            ? `<div class="bctt-card-note">📝 ${escapeHtml(record.note)}</div>`
            : '';

          const preferredSlot = (() => {
            if (state.slotFilter !== 'all') return state.slotFilter;
            const cur = getDefaultSlotForCurrentTime();
            const curCount = record ? (record.slots[cur] || []).length : 0;
            if (curCount < BCTT_MAX_PHOTOS_PER_SLOT) return cur;
            const firstEmpty = BCTT_SLOT_IDS.find((sid) => ((record ? (record.slots[sid] || []).length : 0) < BCTT_MAX_PHOTOS_PER_SLOT));
            return firstEmpty || cur;
          })();

          return `
            <article class="bctt-member-card is-${stateTag}">
              <div class="bctt-card-head">
                <div class="bctt-card-ident">
                  <span class="bctt-stt-badge is-${stateTag}">${idx + 1}</span>
                  <div class="bctt-card-title-wrap">
                    <div class="bctt-card-name-row">
                      <strong class="bctt-card-name">${escapeHtml(member.name)}</strong>
                      ${member.code ? `<span class="bctt-code-pill">${escapeHtml(member.code)}</span>` : ''}
                      ${member.dept ? `<span class="bctt-dept-pill">${escapeHtml(member.dept)}</span>` : ''}
                    </div>
                    ${timeBadge ? `<div class="bctt-card-meta-row">${timeBadge}</div>` : ''}
                  </div>
                </div>
                <div class="bctt-card-head-right">
                  ${statusBadge}
                  <div class="bctt-card-actions">
                    <button type="button" class="bctt-btn bctt-btn-sm${!completed ? ' bctt-btn-primary' : ''}" data-bctt-open-member="${escapeHtml(member.id)}" data-bctt-open-slot="${escapeHtml(preferredSlot)}">
                      ${completed ? '✏️ Xem / Sửa' : `🖼️ Thêm ảnh (${photoCount}/3)`}
                    </button>
                    ${(state.isAdmin && record) ? `<button type="button" class="bctt-btn bctt-btn-sm bctt-btn-danger-outline" data-bctt-delete-report="${escapeHtml(member.id)}" title="Quản trị xóa báo cáo">🗑️</button>` : ''}
                  </div>
                </div>
              </div>
              ${expiredHtml}
              ${slotsGridHtml}
              ${noteHtml}
            </article>`;
        }).join('')
        : `<div class="bctt-no-match">Không có nhân viên nào khớp bộ lọc hiện tại.</div>`);

    return `
      <!-- Header Banner -->
      <header class="bctt-hero">
        <div class="bctt-hero-top">
          <div class="bctt-hero-left">
            <h2 class="bctt-hero-title">📣 BÁO CÁO TRUYỀN THÔNG</h2>
            <p class="bctt-hero-sub">3 khung giờ <b>9h · 12h · 15h</b> • Đủ <b>3 ảnh</b> = <b>Hoàn tất</b> • Lưu ảnh <b>${state.retentionDays} ngày gần nhất</b> (qua ngày ${state.retentionDays + 1} tự xóa ngày 1)</p>
            ${state.isAdmin ? `<div class="bctt-hero-user-row"><span class="bctt-user-chip is-admin">👑 Chế độ Quản trị (Quản lý DS nhân viên)</span></div>` : ''}
          </div>
          <div class="bctt-hero-actions">
            <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-glass" id="bcttBtnCopyLink">🔗 Link</button>
            <button type="button" class="bctt-btn bctt-btn-sm ${state.isAdmin ? 'bctt-btn-gold' : 'bctt-btn-glass'}" id="bcttBtnAdmin">⚙️ Quản trị${state.isAdmin ? ' ✓' : ''}</button>
          </div>
        </div>

        <!-- Thanh chọn ngày -->
        <div class="bctt-date-bar">
          <div class="bctt-date-nav">
            <button type="button" class="bctt-date-step" id="bcttDatePrev" aria-label="Ngày trước">◀</button>
            <label class="bctt-date-picker-wrap">
              <span class="bctt-date-label">📅 ${escapeHtml(dowVn)}, ${escapeHtml(dateVn)}</span>
              ${isToday ? '<span class="bctt-today-pill">Hôm nay</span>' : ''}
              <input type="date" id="bcttDateInput" class="bctt-date-native" value="${escapeHtml(state.selectedDate)}" aria-label="Chọn ngày báo cáo">
            </label>
            <button type="button" class="bctt-date-step" id="bcttDateNext" aria-label="Ngày sau">▶</button>
            ${!isToday ? '<button type="button" class="bctt-btn bctt-btn-sm bctt-btn-gold" id="bcttDateToday">↺ Hôm nay</button>' : ''}
          </div>
          <div class="bctt-sync-pill" aria-live="polite">
            <span id="bcttSyncDot" class="bctt-sync-dot${state.syncStatus === 'online' ? ' is-online' : (state.syncStatus === 'syncing' ? ' is-syncing' : (state.syncStatus === 'error' ? ' is-error' : ''))}"></span>
            <span id="bcttSyncText">${escapeHtml(state.syncMessage)}</span>
          </div>
        </div>
      </header>

      <!-- Thanh Xuất Ảnh Từng Khung Giờ Báo Cáo (9h / 12h / 15h / Cả ngày) -->
      <section class="bctt-export-bar" aria-label="Xuất ảnh báo cáo theo khung giờ">
        <div class="bctt-export-bar-title">🖼️ Xuất ảnh báo cáo theo khung giờ:</div>
        <div class="bctt-export-bar-btns">
          <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-slot-9h" data-bctt-export-slot="9h">🕘 Xuất ảnh 9h (${stats.slotDoneMembers['9h']}/${stats.total})</button>
          <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-slot-12h" data-bctt-export-slot="12h">🕛 Xuất ảnh 12h (${stats.slotDoneMembers['12h']}/${stats.total})</button>
          <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-slot-15h" data-bctt-export-slot="15h">🕒 Xuất ảnh 15h (${stats.slotDoneMembers['15h']}/${stats.total})</button>
          <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-slot-all" data-bctt-export-slot="all">📊 Xuất cả ngày (3 khung)</button>
        </div>
      </section>

      <!-- 4 Ô KPI Tổng Quan -->
      <section class="bctt-kpi-grid">
        <div class="bctt-kpi-card">
          <span class="bctt-kpi-lbl">TỔNG NHÂN VIÊN</span>
          <strong class="bctt-kpi-val">${stats.total}</strong>
          <span class="bctt-kpi-sub">Tổng ${stats.totalPhotos}/${stats.maxDailyPhotos} ảnh hôm nay</span>
        </div>
        <div class="bctt-kpi-card is-done">
          <span class="bctt-kpi-lbl">HOÀN TẤT (ĐỦ 3/3)</span>
          <strong class="bctt-kpi-val">${stats.doneCount}/${stats.total}</strong>
          <span class="bctt-kpi-sub">${stats.pct}% hoàn thành báo cáo</span>
        </div>
        <div class="bctt-kpi-card is-partial">
          <span class="bctt-kpi-lbl">ĐANG BÁO (1–2/3)</span>
          <strong class="bctt-kpi-val">${stats.partialCount}</strong>
          <span class="bctt-kpi-sub">Còn thiếu ảnh hoàn tất</span>
        </div>
        <div class="bctt-kpi-card is-pending">
          <span class="bctt-kpi-lbl">CHƯA BÁO (0/3)</span>
          <strong class="bctt-kpi-val">${stats.pendingCount}</strong>
          <span class="bctt-kpi-sub">Chưa nộp ảnh khung nào</span>
        </div>
      </section>

      <!-- Bộ lọc khung giờ, trạng thái & tìm kiếm -->
      <section class="bctt-filter-bar">
        <div class="bctt-filter-row">
          <div class="bctt-filter-pills">
            <button type="button" class="bctt-pill-tab${state.slotFilter === 'all' ? ' is-active' : ''}" data-bctt-slot-filter="all">📋 Cả 3 khung</button>
            ${BCTT_SLOTS.map((s) => `
              <button type="button" class="bctt-pill-tab is-slot-${s.id}${state.slotFilter === s.id ? ' is-active' : ''}" data-bctt-slot-filter="${s.id}">${s.icon} ${s.label} (${stats.slotDoneMembers[s.id]}/${stats.total})</button>
            `).join('')}
          </div>
          <input type="search" id="bcttBoardSearch" class="bctt-input bctt-search-box" placeholder="🔍 Tìm tên, mã NV, bộ phận..." value="${escapeHtml(state.searchQuery)}">
        </div>
        <div class="bctt-filter-pills">
          <button type="button" class="bctt-pill-tab${state.statusFilter === 'all' ? ' is-active' : ''}" data-bctt-status-filter="all">Tất cả (${stats.total})</button>
          <button type="button" class="bctt-pill-tab is-done${state.statusFilter === 'done' ? ' is-active' : ''}" data-bctt-status-filter="done">✅ Hoàn tất 3/3 (${stats.doneCount})</button>
          <button type="button" class="bctt-pill-tab is-partial${state.statusFilter === 'partial' ? ' is-active' : ''}" data-bctt-status-filter="partial">🔄 Đang báo (${stats.partialCount})</button>
          <button type="button" class="bctt-pill-tab is-pending${state.statusFilter === 'pending' ? ' is-active' : ''}" data-bctt-status-filter="pending">⏳ Chưa báo (${stats.pendingCount})</button>
        </div>
      </section>

      <!-- Danh sách báo cáo từng Nhân viên -->
      <section class="bctt-board-list">${cardsHtml}</section>
    `;
  }

  function bindDashboardEvents() {
    const btnAdmin = document.getElementById('bcttBtnAdmin');
    if (btnAdmin) btnAdmin.addEventListener('click', openAdminEntry);
    const btnEmptyAdmin = document.getElementById('bcttBoardEmptyAdminBtn');
    if (btnEmptyAdmin) btnEmptyAdmin.addEventListener('click', openAdminEntry);
    const btnCopyLink = document.getElementById('bcttBtnCopyLink');
    if (btnCopyLink) btnCopyLink.addEventListener('click', copyDirectLink);

    const prevBtn = document.getElementById('bcttDatePrev');
    if (prevBtn) prevBtn.addEventListener('click', () => changeSelectedDate(shiftIsoDate(state.selectedDate, -1)));
    const nextBtn = document.getElementById('bcttDateNext');
    if (nextBtn) nextBtn.addEventListener('click', () => changeSelectedDate(shiftIsoDate(state.selectedDate, 1)));
    const todayBtn = document.getElementById('bcttDateToday');
    if (todayBtn) todayBtn.addEventListener('click', () => changeSelectedDate(getTodayIso()));
    const dateInp = document.getElementById('bcttDateInput');
    if (dateInp) dateInp.addEventListener('change', () => { if (dateInp.value) changeSelectedDate(dateInp.value); });

    document.querySelectorAll('[data-bctt-export-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.getAttribute('data-bctt-export-slot') || '9h';
        openExportPngFlow(s);
      });
    });

    document.querySelectorAll('[data-bctt-slot-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.slotFilter = btn.getAttribute('data-bctt-slot-filter') || 'all';
        renderAll();
      });
    });

    document.querySelectorAll('[data-bctt-status-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.statusFilter = btn.getAttribute('data-bctt-status-filter') || 'all';
        renderAll();
      });
    });

    const searchInp = document.getElementById('bcttBoardSearch');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        state.searchQuery = searchInp.value || '';
        const pos = searchInp.selectionStart;
        renderAll();
        const next = document.getElementById('bcttBoardSearch');
        if (next) {
          next.focus();
          try { next.setSelectionRange(pos, pos); } catch (e) { }
        }
      });
    }

    document.querySelectorAll('[data-bctt-open-member]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mId = btn.getAttribute('data-bctt-open-member');
        const slot = btn.getAttribute('data-bctt-open-slot') || getDefaultSlotForCurrentTime();
        openReportModal(mId, slot);
      });
    });

    document.querySelectorAll('[data-bctt-delete-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mId = btn.getAttribute('data-bctt-delete-report');
        if (mId) deleteMemberReport(mId);
      });
    });

    document.querySelectorAll('[data-bctt-del-photo]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const mId = btn.getAttribute('data-bctt-del-member');
        const sId = btn.getAttribute('data-bctt-del-slot');
        const pId = btn.getAttribute('data-bctt-del-photo');
        if (mId && sId && pId) deleteSinglePhotoFromReport(mId, sId, pId);
      });
    });

    document.querySelectorAll('[data-bctt-lb-member]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mId = btn.getAttribute('data-bctt-lb-member');
        const pId = btn.getAttribute('data-bctt-lb-photo');
        openLightboxForMember(mId, pId);
      });
    });
  }

  // ========================================================================
  // MODAL THÊM / SỬA ẢNH BÁO CÁO (CHỌN KHUNG 9h / 12h / 15h — TỐI ĐA 3 ẢNH)
  // ========================================================================
  function openReportModal(memberId, initialSlot = '') {
    const member = state.members.find((m) => m.id === memberId);
    if (!member) return;
    const existing = normalizeReportRecord(state.reportsMap[member.id], member.id);

    state.reportTargetMemberId = member.id;
    state.reportActiveSlot = initialSlot ? normalizeSlotId(initialSlot) : getDefaultSlotForCurrentTime();
    state.reportDraftNote = existing ? existing.note : '';
    state.reportDraftError = '';
    state.reportCompressingCount = 0;
    state.reportSubmitting = false;

    const draftSlots = createEmptySlotsMap();
    if (existing && !existing.photosExpired) {
      BCTT_SLOT_IDS.forEach((sid) => {
        draftSlots[sid] = (existing.slots[sid] || []).map((p) => ({
          photoId: p.id,
          slot: sid,
          thumbUrl: state.thumbCache.get(p.id) || p.thumbUrl || state.hdCache.get(p.id) || '',
          fullUrl: state.hdCache.get(p.id) || '',
          uploadedAt: p.uploadedAt || existing.updatedAt || Date.now(),
          isExisting: true,
          sizeBytes: 0
        }));
      });
    }
    state.reportDraftSlots = draftSlots;
    state.reportModalOpen = true;
    renderReportModal();
  }

  function closeReportModal() {
    if (state.reportSubmitting) return;
    state.reportModalOpen = false;
    state.reportTargetMemberId = '';
    state.reportDraftSlots = createEmptySlotsMap();
    state.reportDraftNote = '';
    state.reportDraftError = '';
    renderReportModal();
  }

  function renderReportModal() {
    const host = document.getElementById('bcttReportModalHost');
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

    const activeSlot = normalizeSlotId(state.reportActiveSlot);
    const activeSlotMeta = BCTT_SLOT_MAP[activeSlot];
    const activePhotos = state.reportDraftSlots[activeSlot] || [];
    const totalCount = getDraftTotalPhotoCount();
    const pendingTotal = totalCount + state.reportCompressingCount;
    const remainingDay = Math.max(0, BCTT_MAX_PHOTOS_PER_DAY - pendingTotal);
    const slotRemaining = Math.max(0, BCTT_MAX_PHOTOS_PER_SLOT - (activePhotos.length + state.reportCompressingCount));
    const canAddToActiveSlot = slotRemaining > 0 && remainingDay > 0;
    const isSlotFull = activePhotos.length >= BCTT_MAX_PHOTOS_PER_SLOT;
    const isComplete = totalCount >= BCTT_MAX_PHOTOS_PER_DAY;

    host.innerHTML = `
      <div class="bctt-modal-backdrop" id="bcttReportBackdrop" role="dialog" aria-modal="true">
        <div class="bctt-modal-card">
          <div class="bctt-modal-head">
            <div>
              <h3>📣 Báo cáo Truyền thông — ${escapeHtml(member.name)}</h3>
              <p>${escapeHtml(getWeekdayLabelVn(state.selectedDate))}, ngày ${escapeHtml(formatDateVn(state.selectedDate))}${member.code ? ` • ${escapeHtml(member.code)}` : ''}${member.dept ? ` • ${escapeHtml(member.dept)}` : ''}</p>
            </div>
            <button type="button" class="bctt-modal-close" id="bcttReportClose" aria-label="Đóng">✕</button>
          </div>

          <div class="bctt-modal-body">
            <!-- Thanh tiến độ tổng 3 ảnh trong ngày -->
            <div class="bctt-progress-banner${isComplete ? ' is-complete' : ''}">
              <div>
                <strong>${isComplete ? '✅ Đã đủ 3/3 ảnh — Hoàn tất báo cáo ngày!' : `Tổng ảnh trong ngày: ${totalCount}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh`}</strong>
                <span>${isComplete ? 'Mỗi khung giờ (9h, 12h, 15h) tối đa 1 ảnh — tổng 3 ảnh hoàn tất báo cáo.' : `Mỗi khung giờ tối đa 1 ảnh — còn thiếu ${remainingDay} khung giờ để hoàn tất.`}</span>
              </div>
              <span class="bctt-progress-badge">${totalCount}/${BCTT_MAX_PHOTOS_PER_DAY}</span>
            </div>

            <!-- Chọn khung giờ 9h / 12h / 15h -->
            <div class="bctt-slot-tabs" role="tablist" aria-label="Khung giờ báo cáo">
              ${BCTT_SLOTS.map((s) => {
                const cnt = (state.reportDraftSlots[s.id] || []).length;
                return `
                  <button type="button" class="bctt-slot-tab is-slot-${s.id}${activeSlot === s.id ? ' is-active' : ''}${cnt > 0 ? ' has-photo' : ''}" data-bctt-modal-slot="${s.id}"${state.reportSubmitting ? ' disabled' : ''}>
                    <span class="bctt-slot-tab-top">${s.icon} ${s.title}</span>
                    <span class="bctt-slot-tab-cnt">${cnt > 0 ? '✓ 1/1 ảnh' : '0/1 (Trống)'}</span>
                  </button>`;
              }).join('')}
            </div>

            <!-- Khu vực thêm ảnh cho khung giờ đang chọn (chỉ chọn từ thư viện / dán ảnh, tối đa 1 ảnh/khung) -->
            <div class="bctt-photo-section">
              <div class="bctt-photo-sec-head">
                <label class="bctt-field-lbl">Ảnh báo cáo ${activeSlotMeta.icon} <strong>${activeSlotMeta.title}</strong></label>
                <span class="bctt-photo-counter${isSlotFull ? ' is-full' : ''}">Khung ${activeSlotMeta.label}: ${activePhotos.length}/${BCTT_MAX_PHOTOS_PER_SLOT} ảnh • Tổng: ${totalCount}/${BCTT_MAX_PHOTOS_PER_DAY}</span>
              </div>

              <div class="bctt-capture-grid is-single">
                <button type="button" class="bctt-capture-btn is-gallery" id="bcttBtnGallery"${!canAddToActiveSlot || state.reportSubmitting ? ' disabled' : ''}>
                  <span class="bctt-capture-ico">🖼️</span>
                  <strong>${canAddToActiveSlot ? `Chọn ảnh báo cáo (${activeSlotMeta.title})` : `Khung ${activeSlotMeta.label} đã đủ 1/1 ảnh`}</strong>
                  <span>${canAddToActiveSlot ? 'Chọn 1 ảnh từ thư viện hoặc dán ảnh (Ctrl+V)' : 'Bấm ✕ ở ảnh bên dưới để đổi ảnh hoặc chọn khung giờ khác'}</span>
                </button>
                <input type="file" id="bcttInputGallery" accept="image/*" class="bctt-hidden-input">
              </div>

              ${state.reportCompressingCount > 0 ? `<div class="bctt-compress-banner">⚡ Đang nén &amp; tối ưu ${state.reportCompressingCount} ảnh...</div>` : ''}

              ${activePhotos.length > 0 ? `
                <div class="bctt-draft-grid is-single">
                  ${activePhotos.map((p, idx) => `
                    <div class="bctt-draft-item">
                      ${p.thumbUrl || p.fullUrl
                        ? `<img class="bctt-draft-img" src="${p.thumbUrl || p.fullUrl}" alt="Ảnh ${activeSlotMeta.label} ${idx + 1}">`
                        : `<div class="bctt-draft-placeholder">⏳</div>`}
                      <span class="bctt-draft-num">${activeSlotMeta.title}</span>
                      <button type="button" class="bctt-draft-remove" data-bctt-remove-slot="${activeSlot}" data-bctt-remove-idx="${idx}" title="Xóa ảnh để chọn lại" aria-label="Xóa ảnh"${state.reportSubmitting ? ' disabled' : ''}>✕</button>
                    </div>`).join('')}
                </div>` : `<div class="bctt-draft-empty">Chưa có ảnh ở <strong>${activeSlotMeta.title}</strong> — bấm <strong>🖼️ Chọn ảnh báo cáo</strong> hoặc dán ảnh (Ctrl+V).</div>`}
            </div>

            <div class="bctt-field-group">
              <label class="bctt-field-lbl" for="bcttReportNoteInput">Ghi chú thêm (không bắt buộc)</label>
              <textarea id="bcttReportNoteInput" class="bctt-textarea" rows="2" placeholder="VD: Đã đăng bài Facebook/Zalo khung 9h, 12h, 15h..."${state.reportSubmitting ? ' disabled' : ''}>${escapeHtml(state.reportDraftNote)}</textarea>
            </div>

            ${state.reportDraftError ? `<div class="bctt-form-error">⚠️ ${escapeHtml(state.reportDraftError)}</div>` : ''}
          </div>

          <div class="bctt-modal-foot">
            <button type="button" class="bctt-btn" id="bcttReportCancel"${state.reportSubmitting ? ' disabled' : ''}>Hủy</button>
            <button type="button" class="bctt-btn bctt-btn-primary" id="bcttReportSubmit"${state.reportSubmitting || state.reportCompressingCount > 0 ? ' disabled' : ''}>
              ${state.reportSubmitting
                ? '⏳ Đang lưu...'
                : (isComplete ? '✅ Hoàn tất & Lưu (3/3 ảnh)' : `🚀 Lưu báo cáo (${totalCount}/${BCTT_MAX_PHOTOS_PER_DAY} ảnh)`)}
            </button>
          </div>
        </div>
      </div>
    `;

    const backdrop = document.getElementById('bcttReportBackdrop');
    if (backdrop) backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeReportModal(); });
    const btnClose = document.getElementById('bcttReportClose');
    if (btnClose) btnClose.addEventListener('click', closeReportModal);
    const btnCancel = document.getElementById('bcttReportCancel');
    if (btnCancel) btnCancel.addEventListener('click', closeReportModal);

    host.querySelectorAll('[data-bctt-modal-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.reportActiveSlot = normalizeSlotId(btn.getAttribute('data-bctt-modal-slot'));
        state.reportDraftError = '';
        renderReportModal();
      });
    });

    const inpGallery = document.getElementById('bcttInputGallery');
    const btnGallery = document.getElementById('bcttBtnGallery');

    if (btnGallery && inpGallery) btnGallery.addEventListener('click', () => inpGallery.click());
    if (inpGallery) {
      inpGallery.addEventListener('change', async () => {
        if (inpGallery.files && inpGallery.files.length) await handleAddDraftFiles(inpGallery.files, state.reportActiveSlot);
        inpGallery.value = '';
      });
    }

    host.querySelectorAll('[data-bctt-remove-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sId = normalizeSlotId(btn.getAttribute('data-bctt-remove-slot'));
        const idx = Number(btn.getAttribute('data-bctt-remove-idx'));
        if (Array.isArray(state.reportDraftSlots[sId]) && idx >= 0 && idx < state.reportDraftSlots[sId].length) {
          state.reportDraftSlots[sId].splice(idx, 1);
          state.reportDraftError = '';
          renderReportModal();
        }
      });
    });

    const noteEl = document.getElementById('bcttReportNoteInput');
    if (noteEl) {
      noteEl.addEventListener('input', () => { state.reportDraftNote = noteEl.value || ''; });
    }

    const btnSubmit = document.getElementById('bcttReportSubmit');
    if (btnSubmit) btnSubmit.addEventListener('click', submitCurrentReport);
  }

  // ========================================================================
  // LIGHTBOX XEM ẢNH HD
  // ========================================================================
  function openLightboxForMember(memberId, startPhotoId = '') {
    const rec = normalizeReportRecord(state.reportsMap[memberId], memberId);
    if (!rec || !rec.allPhotos.length) return;
    state.lightboxItems = rec.allPhotos.map((p, idx) => ({
      photoId: p.id,
      slot: p.slot,
      thumbUrl: state.thumbCache.get(p.id) || p.thumbUrl || '',
      fullUrl: state.hdCache.get(p.id) || '',
      caption: `${rec.memberName} • Khung ${p.slot} • Ảnh ${idx + 1}/${rec.allPhotos.length}${p.uploadedAt ? ` • ${formatTimeHm(p.uploadedAt)}` : ''}`
    }));
    const foundIdx = startPhotoId ? state.lightboxItems.findIndex((it) => it.photoId === startPhotoId) : 0;
    state.lightboxIndex = foundIdx >= 0 ? foundIdx : 0;
    state.lightboxOpen = true;
    renderLightbox();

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
    const host = document.getElementById('bcttLightboxHost');
    if (!host) return;
    if (!state.lightboxOpen || !state.lightboxItems.length) {
      host.innerHTML = '';
      return;
    }
    const item = state.lightboxItems[state.lightboxIndex];
    const src = item.fullUrl || item.thumbUrl;
    const isHdReady = Boolean(item.fullUrl);

    host.innerHTML = `
      <div class="bctt-lightbox-backdrop" id="bcttLightboxBackdrop" role="dialog" aria-modal="true">
        <div class="bctt-lightbox-top">
          <span class="bctt-lightbox-caption">${escapeHtml(item.caption)}${!isHdReady ? ' • Đang tải nét HD...' : ''}</span>
          <div class="bctt-lightbox-tools">
            ${src ? `<a class="bctt-btn bctt-btn-sm bctt-btn-glass" href="${src}" download="truyenthong_${escapeHtml(item.slot)}_${escapeHtml(state.selectedDate)}_${state.lightboxIndex + 1}.jpg">⬇️ Tải</a>` : ''}
            <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-glass" id="bcttLbClose">✕ Đóng</button>
          </div>
        </div>
        <div class="bctt-lightbox-stage">
          ${state.lightboxItems.length > 1 ? '<button type="button" class="bctt-lb-nav is-prev" id="bcttLbPrev" aria-label="Ảnh trước">‹</button>' : ''}
          ${src ? `<img class="bctt-lb-img${isHdReady ? ' is-hd' : ' is-preview'}" src="${src}" alt="Ảnh báo cáo Truyền thông">` : '<div class="bctt-lb-loading">⏳ Đang tải ảnh...</div>'}
          ${state.lightboxItems.length > 1 ? '<button type="button" class="bctt-lb-nav is-next" id="bcttLbNext" aria-label="Ảnh tiếp">›</button>' : ''}
        </div>
      </div>
    `;

    const bg = document.getElementById('bcttLightboxBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closeLightbox(); });
    const btnClose = document.getElementById('bcttLbClose');
    if (btnClose) btnClose.addEventListener('click', closeLightbox);
    const btnPrev = document.getElementById('bcttLbPrev');
    if (btnPrev) btnPrev.addEventListener('click', () => stepLightbox(-1));
    const btnNext = document.getElementById('bcttLbNext');
    if (btnNext) btnNext.addEventListener('click', () => stepLightbox(1));
  }

  // ========================================================================
  // PIN & MODAL QUẢN TRỊ CẤU HÌNH DANH SÁCH NHÂN VIÊN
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
    const targetHash = state.adminPinHash || BCTT_DEFAULT_PIN_HASH;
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
    showBcttToast('👑 Đã mở chế độ Quản trị Báo cáo Truyền thông!', 'success');
    return true;
  }

  function renderPinModal() {
    const host = document.getElementById('bcttPinModalHost');
    if (!host) return;
    if (!state.pinModalOpen) {
      host.innerHTML = '';
      return;
    }
    host.innerHTML = `
      <div class="bctt-modal-backdrop" id="bcttPinBackdrop" role="dialog" aria-modal="true">
        <div class="bctt-modal-card bctt-modal-sm">
          <div class="bctt-modal-head">
            <div>
              <h3>🔐 Xác thực Quản trị Truyền thông</h3>
              <p>Nhập mã PIN để thêm/sửa danh sách nhân viên &amp; quản trị báo cáo</p>
            </div>
            <button type="button" class="bctt-modal-close" id="bcttPinClose" aria-label="Đóng">✕</button>
          </div>
          <form class="bctt-modal-body" id="bcttPinForm">
            <label class="bctt-field-lbl" for="bcttPinInput">Mã PIN Quản trị</label>
            <input type="password" inputmode="numeric" id="bcttPinInput" class="bctt-input" placeholder="Nhập mã PIN..." autocomplete="off" autofocus>
            ${state.pinError ? `<div class="bctt-form-error">⚠️ ${escapeHtml(state.pinError)}</div>` : ''}
            <div class="bctt-modal-foot-inline">
              <button type="button" class="bctt-btn" id="bcttPinCancel">Hủy</button>
              <button type="submit" class="bctt-btn bctt-btn-primary">🔓 Xác nhận</button>
            </div>
          </form>
        </div>
      </div>
    `;
    const bg = document.getElementById('bcttPinBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closePinModal(); });
    const btnClose = document.getElementById('bcttPinClose');
    if (btnClose) btnClose.addEventListener('click', closePinModal);
    const btnCancel = document.getElementById('bcttPinCancel');
    if (btnCancel) btnCancel.addEventListener('click', closePinModal);
    const form = document.getElementById('bcttPinForm');
    const inp = document.getElementById('bcttPinInput');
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
    const host = document.getElementById('bcttAdminModalHost');
    if (!host) return;
    if (!state.adminModalOpen || !state.isAdmin) {
      host.innerHTML = '';
      return;
    }

    const editing = state.adminEditingMemberId
      ? state.members.find((m) => m.id === state.adminEditingMemberId)
      : null;

    const tabMembersHtml = `
      <form class="bctt-admin-form" id="bcttAdminMemberForm">
        <div class="bctt-admin-form-title">${editing ? `✏️ Đang sửa: ${escapeHtml(editing.name)}` : '➕ Thêm Nhân viên mới'}</div>
        <div class="bctt-admin-grid">
          <input type="text" id="bcttAdmName" class="bctt-input" placeholder="Họ tên nhân viên *" value="${editing ? escapeHtml(editing.name) : ''}" required>
          <input type="text" id="bcttAdmCode" class="bctt-input" placeholder="Mã NV (tùy chọn)" value="${editing ? escapeHtml(editing.code) : ''}">
          <input type="text" id="bcttAdmDept" class="bctt-input" placeholder="Bộ phận / Ghi chú (tùy chọn)" value="${editing ? escapeHtml(editing.dept) : ''}">
        </div>
        <div class="bctt-admin-form-actions">
          ${editing ? '<button type="button" class="bctt-btn bctt-btn-sm" id="bcttAdmCancelEdit">Hủy sửa</button>' : ''}
          <button type="submit" class="bctt-btn bctt-btn-sm bctt-btn-primary">${editing ? '💾 Cập nhật' : '➕ Thêm vào danh sách'}</button>
        </div>
      </form>

      <details class="bctt-bulk-box">
        <summary>📋 Dán nhanh nhiều nhân viên cùng lúc (từ Excel / Zalo)</summary>
        <div class="bctt-bulk-inner">
          <div class="bctt-bulk-row">
            <span>Hỗ trợ: <code>Họ tên</code> hoặc <code>Mã NV | Họ tên | Bộ phận</code></span>
            <button type="button" class="bctt-btn bctt-btn-sm" id="bcttBtnImportOther">📥 Nạp từ DS 8NTTT / CVST</button>
          </div>
          <textarea id="bcttBulkTextarea" class="bctt-textarea" rows="4" placeholder="Mỗi dòng 1 nhân viên, VD:&#10;12803 | Nguyễn Thị Nhạn | TVBH&#10;266798 | Giang Như Ý | TVBH&#10;Hoặc dán danh sách họ tên mỗi dòng 1 tên"></textarea>
          <div class="bctt-admin-form-actions">
            <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-primary" id="bcttBtnApplyBulk">⚡ Thêm hàng loạt &amp; Lưu</button>
          </div>
        </div>
      </details>

      <div class="bctt-admin-list-head">
        <span>Danh sách hiện tại: <strong>${state.members.length}</strong> nhân viên</span>
        ${state.members.length ? '<button type="button" class="bctt-btn bctt-btn-sm bctt-btn-danger-outline" id="bcttAdmClearAll">🗑️ Xóa hết</button>' : ''}
      </div>

      <div class="bctt-admin-list">
        ${state.members.length
          ? state.members.map((m, idx) => `
            <div class="bctt-admin-row">
              <div class="bctt-admin-row-left">
                <span class="bctt-stt-badge is-partial">${idx + 1}</span>
                <div>
                  <div class="bctt-admin-row-name">
                    <strong>${escapeHtml(m.name)}</strong>
                    ${m.code ? `<span class="bctt-code-pill">${escapeHtml(m.code)}</span>` : ''}
                  </div>
                  ${m.dept ? `<div class="bctt-admin-row-meta">${escapeHtml(m.dept)}</div>` : ''}
                </div>
              </div>
              <div class="bctt-admin-row-actions">
                <button type="button" class="bctt-btn bctt-btn-sm" data-bctt-adm-edit="${escapeHtml(m.id)}">✏️</button>
                <button type="button" class="bctt-btn bctt-btn-sm bctt-btn-danger-outline" data-bctt-adm-del="${escapeHtml(m.id)}">🗑️</button>
              </div>
            </div>`).join('')
          : '<div class="bctt-no-match">Danh sách đang trống. Hãy thêm nhân viên ở biểu mẫu phía trên.</div>'}
      </div>
    `;

    const todayPreviewIso = getTodayIso();
    const cutoffPreviewIso = getRetentionCutoffIso(todayPreviewIso, state.retentionDays);
    const lastStats = state.lastCleanupStats;
    const tabStorageHtml = `
      <form class="bctt-admin-form" id="bcttAdminStorageForm">
        <div class="bctt-admin-form-title">🧹 Tự động giữ ảnh ${state.retentionDays} ngày gần nhất (qua ngày ${state.retentionDays + 1} xóa ngày 1)</div>
        <label class="bctt-storage-toggle">
          <input type="checkbox" id="bcttAutoCleanupChk"${state.autoCleanupEnabled ? ' checked' : ''}>
          <span><strong>Bật tự động dọn ảnh quá hạn mỗi ngày</strong> — luôn giữ đúng <strong>${state.retentionDays} ngày gần nhất</strong>, sang ngày thứ ${state.retentionDays + 1} tự động xóa ảnh ngày thứ 1 (vẫn giữ lịch sử số ảnh từng khung giờ)</span>
        </label>
        <div class="bctt-field-group">
          <label class="bctt-field-lbl" for="bcttRetentionDaysInp">Số ngày lưu ảnh gần nhất (mặc định 10 ngày)</label>
          <div class="bctt-retention-presets">
            ${[7, 10, 14, 30].map((dVal) => `
              <button type="button" class="bctt-pill-tab${state.retentionDays === dVal ? ' is-active' : ''}" data-bctt-preset-days="${dVal}">${dVal} ngày${dVal === 10 ? ' (Mặc định)' : ''}</button>
            `).join('')}
          </div>
          <div class="bctt-retention-custom-row">
            <input type="number" id="bcttRetentionDaysInp" class="bctt-input bctt-input-sm" min="1" max="90" value="${state.retentionDays}">
            <span>ngày gần nhất (giữ từ <strong>${escapeHtml(formatDateVn(cutoffPreviewIso))}</strong> → <strong>${escapeHtml(formatDateVn(todayPreviewIso))}</strong>, tự xóa ảnh trước ngày <strong>${escapeHtml(formatDateVn(cutoffPreviewIso))}</strong>)</span>
          </div>
        </div>
        <div class="bctt-storage-info">
          <div>📅 Chính sách: <strong>${state.autoCleanupEnabled ? `Lưu ảnh ${state.retentionDays} ngày gần nhất (${formatDateVn(cutoffPreviewIso)} → ${formatDateVn(todayPreviewIso)})` : 'Đang tắt tự động dọn'}</strong></div>
          <div>🕒 Lần dọn gần nhất: <strong>${lastStats && lastStats.ranAt ? `${formatDateTimeShort(lastStats.ranAt)} — đã xóa ${lastStats.deletedPhotos || 0} ảnh (${lastStats.cleanedDays || 0} ngày)` : 'Chưa phát sinh ảnh quá hạn'}</strong></div>
        </div>
        <div class="bctt-admin-form-actions">
          <button type="button" class="bctt-btn bctt-btn-sm" id="bcttBtnRunCleanupNow"${state.cleanupRunning ? ' disabled' : ''}>${state.cleanupRunning ? '⏳ Đang dọn...' : '🧹 Dọn ảnh quá hạn ngay'}</button>
          <button type="submit" class="bctt-btn bctt-btn-sm bctt-btn-primary">💾 Lưu cấu hình lưu trữ</button>
        </div>
      </form>
    `;

    const tabPinHtml = `
      <form class="bctt-admin-form" id="bcttAdminPinForm">
        <div class="bctt-admin-form-title">🔐 Đổi mã PIN Quản trị Báo cáo Truyền thông</div>
        <div class="bctt-field-group">
          <label class="bctt-field-lbl" for="bcttPinOld">Mã PIN hiện tại</label>
          <input type="password" inputmode="numeric" id="bcttPinOld" class="bctt-input" required>
        </div>
        <div class="bctt-field-group">
          <label class="bctt-field-lbl" for="bcttPinNew">Mã PIN mới (tối thiểu 4 ký tự)</label>
          <input type="password" inputmode="numeric" id="bcttPinNew" class="bctt-input" required>
        </div>
        <div class="bctt-admin-form-actions">
          <button type="submit" class="bctt-btn bctt-btn-primary">💾 Lưu mã PIN mới</button>
        </div>
      </form>
    `;

    host.innerHTML = `
      <div class="bctt-modal-backdrop" id="bcttAdminBackdrop" role="dialog" aria-modal="true">
        <div class="bctt-modal-card bctt-modal-lg">
          <div class="bctt-modal-head">
            <div>
              <h3>⚙️ Quản trị Báo cáo Truyền thông</h3>
              <p>Thêm/sửa danh sách nhân viên báo cáo 3 khung giờ (9h, 12h, 15h) — đồng bộ realtime</p>
            </div>
            <button type="button" class="bctt-modal-close" id="bcttAdminClose" aria-label="Đóng">✕</button>
          </div>
          <div class="bctt-admin-tabs">
            <button type="button" class="bctt-pill-tab${state.adminTab === 'members' ? ' is-active' : ''}" data-bctt-adm-tab="members">👥 Danh sách NV (${state.members.length})</button>
            <button type="button" class="bctt-pill-tab${state.adminTab === 'storage' ? ' is-active' : ''}" data-bctt-adm-tab="storage">🧹 Tự xóa ảnh (${state.retentionDays} ngày)</button>
            <button type="button" class="bctt-pill-tab${state.adminTab === 'pin' ? ' is-active' : ''}" data-bctt-adm-tab="pin">🔐 Đổi mã PIN</button>
          </div>
          <div class="bctt-modal-body">
            ${state.adminTab === 'pin' ? tabPinHtml : (state.adminTab === 'storage' ? tabStorageHtml : tabMembersHtml)}
          </div>
          <div class="bctt-modal-foot">
            <button type="button" class="bctt-btn bctt-btn-danger-outline" id="bcttAdminLockBtn">🔒 Khóa quyền Quản trị</button>
            <button type="button" class="bctt-btn bctt-btn-primary" id="bcttAdminDoneBtn">✓ Xong</button>
          </div>
        </div>
      </div>
    `;

    const bg = document.getElementById('bcttAdminBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) closeAdminModal(); });
    const btnClose = document.getElementById('bcttAdminClose');
    if (btnClose) btnClose.addEventListener('click', closeAdminModal);
    const btnDone = document.getElementById('bcttAdminDoneBtn');
    if (btnDone) btnDone.addEventListener('click', closeAdminModal);
    const btnLock = document.getElementById('bcttAdminLockBtn');
    if (btnLock) {
      btnLock.addEventListener('click', () => {
        state.adminModalOpen = false;
        setAdminSession(false);
        renderAdminModal();
        showBcttToast('🔒 Đã khóa chế độ Quản trị.', 'info');
      });
    }

    host.querySelectorAll('[data-bctt-adm-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminTab = btn.getAttribute('data-bctt-adm-tab') || 'members';
        renderAdminModal();
      });
    });

    const memberForm = document.getElementById('bcttAdminMemberForm');
    if (memberForm) {
      memberForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = String((document.getElementById('bcttAdmName') || {}).value || '').trim();
        const code = String((document.getElementById('bcttAdmCode') || {}).value || '').trim();
        const dept = String((document.getElementById('bcttAdmDept') || {}).value || '').trim();
        if (!name) return;

        if (state.adminEditingMemberId) {
          state.members = normalizeMemberList(state.members.map((m) =>
            m.id === state.adminEditingMemberId ? { ...m, name, code, dept } : m
          ));
          state.adminEditingMemberId = '';
        } else {
          const item = normalizeMember({ id: genId('nv'), name, code, dept });
          if (item) state.members = normalizeMemberList([...state.members, item]);
        }
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBcttToast('✅ Đã lưu danh sách nhân viên!', 'success');
      });
    }

    const cancelEditBtn = document.getElementById('bcttAdmCancelEdit');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        state.adminEditingMemberId = '';
        renderAdminModal();
      });
    }

    const btnApplyBulk = document.getElementById('bcttBtnApplyBulk');
    if (btnApplyBulk) {
      btnApplyBulk.addEventListener('click', async () => {
        const ta = document.getElementById('bcttBulkTextarea');
        const parsed = parseBulkMembersText(ta ? ta.value : '');
        if (!parsed.length) {
          showBcttToast('Vui lòng dán ít nhất 1 dòng tên nhân viên.', 'info');
          return;
        }
        const existingKeys = new Set(state.members.map((m) => stripVn(m.name)));
        let added = 0;
        const merged = [...state.members];
        parsed.forEach((p) => {
          const k = stripVn(p.name);
          if (existingKeys.has(k)) return;
          existingKeys.add(k);
          merged.push(normalizeMember({ id: genId('nv'), ...p }));
          added++;
        });
        state.members = normalizeMemberList(merged);
        if (ta) ta.value = '';
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBcttToast(`✅ Đã thêm ${added} nhân viên mới vào danh sách!`, 'success');
      });
    }

    const btnImportOther = document.getElementById('bcttBtnImportOther');
    if (btnImportOther) {
      btnImportOther.addEventListener('click', async () => {
        const found = importMembersFromOtherModules();
        if (!found.length) {
          showBcttToast('Chưa tìm thấy danh sách cục bộ từ 8NTTT/CVST. Hãy dán danh sách trực tiếp ở ô bên dưới.', 'info');
          return;
        }
        const existingKeys = new Set(state.members.map((m) => stripVn(m.name)));
        let added = 0;
        const merged = [...state.members];
        found.forEach((p) => {
          const k = stripVn(p.name);
          if (existingKeys.has(k)) return;
          existingKeys.add(k);
          merged.push(normalizeMember({ id: genId('nv'), name: p.name, code: p.code, dept: p.dept }));
          added++;
        });
        state.members = normalizeMemberList(merged);
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBcttToast(`📥 Đã nạp ${added} nhân viên từ danh sách có sẵn!`, 'success');
      });
    }

    const btnClearAll = document.getElementById('bcttAdmClearAll');
    if (btnClearAll) {
      btnClearAll.addEventListener('click', async () => {
        const ok = await openConfirmDialog({
          title: 'Xóa toàn bộ danh sách nhân viên?',
          subjectName: `${state.members.length} nhân viên đang cấu hình`,
          detail: 'Tất cả nhân viên trong danh sách Truyền thông sẽ bị xóa sạch.',
          confirmLabel: '🗑️ Xóa toàn bộ'
        });
        if (!ok) return;
        state.members = [];
        state.adminEditingMemberId = '';
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
        showBcttToast('🗑️ Đã xóa sạch danh sách nhân viên.', 'info');
      });
    }

    host.querySelectorAll('[data-bctt-adm-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.adminEditingMemberId = btn.getAttribute('data-bctt-adm-edit') || '';
        renderAdminModal();
      });
    });

    host.querySelectorAll('[data-bctt-adm-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-bctt-adm-del');
        const target = state.members.find((m) => m.id === id);
        if (!target) return;
        const ok = await openConfirmDialog({
          title: 'Xóa nhân viên khỏi danh sách?',
          subjectName: target.name,
          subjectBadge: target.code || '',
          detail: target.dept || 'Sẽ không còn hiển thị trong bảng báo cáo Truyền thông.',
          confirmLabel: '🗑️ Xóa nhân viên'
        });
        if (!ok) return;
        state.members = state.members.filter((m) => m.id !== id);
        if (state.adminEditingMemberId === id) state.adminEditingMemberId = '';
        await saveConfigToFirebase();
        renderAll({ forceModals: true });
      });
    });

    const storageForm = document.getElementById('bcttAdminStorageForm');
    if (storageForm) {
      host.querySelectorAll('[data-bctt-preset-days]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.retentionDays = normalizeRetentionDays(btn.getAttribute('data-bctt-preset-days'));
          renderAdminModal();
        });
      });
      const btnCleanupNow = document.getElementById('bcttBtnRunCleanupNow');
      if (btnCleanupNow) btnCleanupNow.addEventListener('click', () => runExpiredPhotoCleanup({ force: true }));
      storageForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const chk = document.getElementById('bcttAutoCleanupChk');
        const inpDays = document.getElementById('bcttRetentionDaysInp');
        state.autoCleanupEnabled = chk ? Boolean(chk.checked) : true;
        state.retentionDays = normalizeRetentionDays(inpDays ? inpDays.value : BCTT_DEFAULT_RETENTION_DAYS);
        await saveConfigToFirebase();
        renderAdminModal();
        showBcttToast(`✅ Đã lưu cấu hình tự động xóa ảnh sau ${state.retentionDays} ngày!`, 'success');
      });
    }

    const pinForm = document.getElementById('bcttAdminPinForm');
    if (pinForm) {
      pinForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const oldVal = String((document.getElementById('bcttPinOld') || {}).value || '').trim();
        const newVal = String((document.getElementById('bcttPinNew') || {}).value || '').trim();
        const targetHash = state.adminPinHash || BCTT_DEFAULT_PIN_HASH;
        if (hashPin(oldVal) !== targetHash) {
          showBcttToast('Mã PIN hiện tại không đúng!', 'error');
          return;
        }
        if (newVal.length < 4) {
          showBcttToast('Mã PIN mới phải từ 4 ký tự trở lên!', 'error');
          return;
        }
        state.adminPinHash = hashPin(newVal);
        await saveConfigToFirebase();
        showBcttToast('✅ Đã cập nhật mã PIN Quản trị mới!', 'success');
        pinForm.reset();
      });
    }
  }

  // ========================================================================
  // MODAL XEM TRƯỚC & XUẤT ẢNH PNG THEO TỪNG KHUNG GIỜ
  // ========================================================================
  function renderExportModal() {
    const host = document.getElementById('bcttExportModalHost');
    if (!host) return;
    if (!state.exportModalOpen) {
      host.innerHTML = '';
      return;
    }
    const slotTitle = state.exportSlot === 'all' ? 'Cả ngày (9h · 12h · 15h)' : `Khung ${state.exportSlot}`;

    host.innerHTML = `
      <div class="bctt-modal-backdrop" id="bcttExportBackdrop" role="dialog" aria-modal="true">
        <div class="bctt-modal-card bctt-modal-lg">
          <div class="bctt-modal-head">
            <div>
              <h3>🖼️ Xuất ảnh Truyền thông — ${escapeHtml(slotTitle)} (${escapeHtml(formatDateVn(state.selectedDate))})</h3>
              <p>Chuyển nhanh khung giờ để xuất từng ảnh báo cáo sắc nét gửi Zalo</p>
            </div>
            <button type="button" class="bctt-modal-close" id="bcttExportClose" aria-label="Đóng">✕</button>
          </div>

          <div class="bctt-export-slot-tabs">
            <button type="button" class="bctt-pill-tab is-slot-9h${state.exportSlot === '9h' ? ' is-active' : ''}" data-bctt-switch-export="9h"${state.exportingPng ? ' disabled' : ''}>🕘 Khung 9h</button>
            <button type="button" class="bctt-pill-tab is-slot-12h${state.exportSlot === '12h' ? ' is-active' : ''}" data-bctt-switch-export="12h"${state.exportingPng ? ' disabled' : ''}>🕛 Khung 12h</button>
            <button type="button" class="bctt-pill-tab is-slot-15h${state.exportSlot === '15h' ? ' is-active' : ''}" data-bctt-switch-export="15h"${state.exportingPng ? ' disabled' : ''}>🕒 Khung 15h</button>
            <button type="button" class="bctt-pill-tab${state.exportSlot === 'all' ? ' is-active' : ''}" data-bctt-switch-export="all"${state.exportingPng ? ' disabled' : ''}>📊 Cả ngày (3 khung)</button>
          </div>

          <div class="bctt-modal-body">
            <div class="bctt-export-banner is-${escapeHtml(state.exportBannerTone)}">${escapeHtml(state.exportBannerText)}</div>
            <div class="bctt-export-stage">
              ${state.exportDataUrl
                ? `<img class="bctt-export-img" src="${state.exportDataUrl}" alt="Ảnh báo cáo Truyền thông">`
                : '<div class="bctt-lb-loading">⏳ Đang dựng ảnh sắc nét...</div>'}
            </div>
          </div>

          <div class="bctt-modal-foot">
            <button type="button" class="bctt-btn" id="bcttExportDl"${!state.exportDataUrl ? ' disabled' : ''}>⬇️ Lưu về máy</button>
            <button type="button" class="bctt-btn bctt-btn-primary" id="bcttExportCopy"${!state.exportDataUrl ? ' disabled' : ''}>📋 Sao chép dán Zalo</button>
            <button type="button" class="bctt-btn" id="bcttExportDone">Đóng</button>
          </div>
        </div>
      </div>
    `;

    const close = () => { state.exportModalOpen = false; renderExportModal(); };
    const bg = document.getElementById('bcttExportBackdrop');
    if (bg) bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    const cBtn = document.getElementById('bcttExportClose');
    if (cBtn) cBtn.addEventListener('click', close);
    const dBtn = document.getElementById('bcttExportDone');
    if (dBtn) dBtn.addEventListener('click', close);
    const dlBtn = document.getElementById('bcttExportDl');
    if (dlBtn) dlBtn.addEventListener('click', downloadExportPng);
    const cpBtn = document.getElementById('bcttExportCopy');
    if (cpBtn) cpBtn.addEventListener('click', copyExportPng);

    host.querySelectorAll('[data-bctt-switch-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSlot = btn.getAttribute('data-bctt-switch-export') || '9h';
        if (nextSlot !== state.exportSlot) {
          openExportPngFlow(nextSlot);
        }
      });
    });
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

    document.addEventListener('paste', (e) => {
      if (!state.reportModalOpen || state.reportSubmitting) return;
      const items = (e.clipboardData && e.clipboardData.items) ? Array.from(e.clipboardData.items) : [];
      const imgFiles = items
        .filter((it) => it && it.kind === 'file' && /^image\//i.test(it.type || ''))
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (imgFiles.length) {
        e.preventDefault();
        handleAddDraftFiles(imgFiles, state.reportActiveSlot);
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && state.opened) ensureAutoTodaySync();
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
    loadAdminSession();
    bindGlobalListeners();
    openPhotoIdb();
  }

  function onOpen() {
    init();
    state.opened = true;
    const today = getTodayIso();
    if (state.autoFollowToday) state.selectedDate = today;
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
    window.BaoCaoTruyenThongModule = {
      SLOTS: BCTT_SLOTS,
      MAX_PHOTOS_PER_SLOT: BCTT_MAX_PHOTOS_PER_SLOT,
      MAX_PHOTOS_PER_DAY: BCTT_MAX_PHOTOS_PER_DAY,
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
      handleAddDraftFiles,
      submitCurrentReport,
      deleteSinglePhotoFromReport,
      deleteMemberReport,
      getRetentionCutoffIso,
      runExpiredPhotoCleanup,
      verifyAdminPin,
      openAdminEntry,
      renderSlotExportPng,
      openExportPngFlow
    };
  }
})();
