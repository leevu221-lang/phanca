/* ==========================================================================
   MODULE: TRIỂN KHAI & TRUYỀN THÔNG (trienkhai.js)
   - Tự thêm / sửa / xóa / ghim / ẩn-hiện ngay trên web (Chế độ Quản trị Admin)
   - Đồng bộ realtime qua Firebase Firestore (doc: phanca_system/trienkhai_master)
   - Ảnh minh họa tự nén nhẹ & lưu tách doc (phanca_system/trienkhai_img_<id>)
     để không bao giờ chạm giới hạn 1MB của Firestore
   - Hỗ trợ copy nhanh tin nhắn định dạng Zalo & lưu cache local offline
   ========================================================================== */

(function () {
  'use strict';

  const TK_FIRESTORE_DOC = 'trienkhai_master';
  const TK_IMG_DOC_PREFIX = 'trienkhai_img_';
  const TK_IMG_CHUNK_SIZE = 680000;
  const TK_IMG_MAX_TOTAL_LEN = 2600000;
  const TK_IMG_MAX_EDGE = 2600;
  const TK_CACHE_KEY = 'PHANCA_TRIENKHAI_CACHE_V1';
  const TK_ADMIN_SESSION_KEY = 'PHANCA_TRIENKHAI_ADMIN_UNLOCKED_V1';
  const TK_DEFAULT_PIN = '43751';

  const TK_DEFAULT_CATEGORIES = [
    { id: 'km_tuan', label: 'KM TUẦN', color: '#f26500' },
    { id: 'km_thang', label: 'KM THÁNG', color: '#173fa6' },
    { id: 'thi_dua', label: 'THI ĐUA', color: '#a80c54' },
    { id: 'truyen_thong', label: 'TRUYỀN THÔNG', color: '#0d7a4f' }
  ];

  const TK_COLOR_PALETTE = [
    '#f26500', '#173fa6', '#a80c54', '#0d7a4f', '#1c9ee8',
    '#dc2626', '#16a34a', '#7c3aed', '#d97706', '#334155'
  ];

  const tkState = {
    items: [],
    categories: TK_DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    adminPinHash: '',
    isAdmin: false,
    activeCategory: 'all',
    searchQuery: '',
    showHiddenInAdmin: true,
    syncState: 'idle', // 'idle' | 'syncing' | 'live' | 'error'
    syncMessage: 'Đang kết nối Firebase...',
    editingId: null,
    editingImageDataUrl: null,
    editingImageRemoved: false,
    detailId: null,
    pinModalMode: 'unlock', // 'unlock' | 'change'
    catDrafts: [],
    newCatColor: '#1c9ee8'
  };

  function getCategoryList() {
    return (Array.isArray(tkState.categories) && tkState.categories.length)
      ? tkState.categories
      : TK_DEFAULT_CATEGORIES;
  }

  function getCategoryById(catId) {
    const list = getCategoryList();
    return list.find((c) => c.id === catId) || list[0] || TK_DEFAULT_CATEGORIES[0];
  }

  function normalizeColorHex(rawColor, fallback = '#1c9ee8') {
    const s = String(rawColor || '').trim();
    return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : fallback;
  }

  function normalizeCategoryList(rawList) {
    if (!Array.isArray(rawList) || !rawList.length) {
      return TK_DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    }
    const seen = new Set();
    const out = [];
    rawList.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') return;
      const label = String(raw.label || '').trim();
      if (!label) return;
      let id = String(raw.id || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
      if (!id || id === 'all' || seen.has(id)) {
        id = 'cat_' + Date.now().toString(36) + '_' + idx;
      }
      seen.add(id);
      const def = TK_DEFAULT_CATEGORIES.find((d) => d.id === id);
      const color = normalizeColorHex(raw.color, def ? def.color : TK_COLOR_PALETTE[out.length % TK_COLOR_PALETTE.length]);
      out.push({ id, label, color });
    });
    return out.length ? out : TK_DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  }

  function slugifyCatId(label) {
    const base = String(label || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28);
    const prefix = base && base !== 'all' ? base : 'nhom';
    const existing = new Set(tkState.catDrafts.map((c) => c.id));
    if (!existing.has(prefix)) return prefix;
    let n = 2;
    while (existing.has(`${prefix}_${n}`)) n++;
    return `${prefix}_${n}`;
  }

  function hexToRgba(hex, alpha) {
    const clean = normalizeColorHex(hex, '#1c9ee8').slice(1);
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function catBadgeStyleAttr(cat) {
    const color = normalizeColorHex(cat && cat.color, '#1c9ee8');
    return `style="color:${color};background:${hexToRgba(color, 0.1)};border:1px solid ${hexToRgba(color, 0.35)};"`;
  }

  const tkImageCache = new Map(); // id -> dataUrl
  const tkImageFetching = new Set();
  const tkLightboxState = {
    open: false,
    dataUrl: '',
    title: '',
    zoom: 1 // 1 = fit, 1.5, 2, 2.5, 3
  };
  let tkDb = null;
  let tkUnsubscribe = null;
  let tkInitialized = false;
  let tkSaving = false;
  let tkImageProcessingPromise = null;

  // Hash đơn giản chạy được 100% ở mọi môi trường (https, http, file://)
  function hashPin(rawPin) {
    const str = 'phanca_tk_pin_v1::' + String(rawPin || '').trim();
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i * 31);
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `tkh_${h1.toString(16).padStart(8, '0')}_${h2.toString(16).padStart(8, '0')}`;
  }

  const TK_DEFAULT_PIN_HASH = hashPin(TK_DEFAULT_PIN);

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) return 'https://' + trimmed;
    return '';
  }

  function linkifyEscapedText(rawText) {
    const escaped = escapeHtml(rawText || '');
    return escaped.replace(/(https?:\/\/[^\s<]+)/gi, (url) => {
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
  }

  function genItemId() {
    return 'tk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatDateVn(isoStr) {
    if (!isoStr || !/^\d{4}-\d{2}-\d{2}$/.test(isoStr)) return '';
    const [y, m, d] = isoStr.split('-');
    return `${d}/${m}/${y}`;
  }

  function formatTimestampVn(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '';
    const dt = new Date(n);
    return `${pad2(dt.getHours())}:${pad2(dt.getMinutes())} ngày ${pad2(dt.getDate())}/${pad2(dt.getMonth() + 1)}/${dt.getFullYear()}`;
  }

  function getTodayIso() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function computeItemStatus(item) {
    if (!item) return { code: 'active', label: 'Đang áp dụng' };
    const today = getTodayIso();
    const start = String(item.startDate || '').trim();
    const end = String(item.endDate || '').trim();
    if (start && /^\d{4}-\d{2}-\d{2}$/.test(start) && today < start) {
      return { code: 'upcoming', label: 'Sắp diễn ra' };
    }
    if (end && /^\d{4}-\d{2}-\d{2}$/.test(end) && today > end) {
      return { code: 'ended', label: 'Đã kết thúc' };
    }
    return { code: 'active', label: 'Đang áp dụng' };
  }

  function getItemPeriodLabel(item) {
    if (!item) return '';
    const custom = String(item.periodText || '').trim();
    if (custom) return custom;
    const s = formatDateVn(item.startDate);
    const e = formatDateVn(item.endDate);
    if (s && e) return `${s} – ${e}`;
    if (s) return `Từ ${s}`;
    if (e) return `Đến ${e}`;
    return '';
  }

  function detectLinkIcon(url) {
    const u = String(url || '').toLowerCase();
    if (u.includes('docs.google.com/spreadsheets')) return '📊';
    if (u.includes('drive.google.com')) return '📁';
    if (u.includes('docs.google.com/presentation') || u.includes('canva.com')) return '🎨';
    if (u.includes('.pdf')) return '📄';
    if (u.includes('zalo.me')) return '💬';
    return '🔗';
  }

  function showTkToast(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim() || genItemId();
    const catList = getCategoryList();
    const rawCat = String(raw.category || '').trim();
    const category = catList.some((c) => c.id === rawCat)
      ? rawCat
      : (catList[0] ? catList[0].id : 'km_tuan');
    const links = Array.isArray(raw.links)
      ? raw.links
          .map((l) => {
            const url = sanitizeUrl(l && l.url);
            if (!url) return null;
            const label = String((l && l.label) || '').trim() || 'Mở tài liệu';
            return { label, url };
          })
          .filter(Boolean)
      : [];
    return {
      id,
      title: String(raw.title || '').trim(),
      category,
      periodText: String(raw.periodText || '').trim(),
      startDate: String(raw.startDate || '').trim(),
      endDate: String(raw.endDate || '').trim(),
      content: String(raw.content || '').trim(),
      links,
      pinned: Boolean(raw.pinned),
      visible: raw.visible !== false,
      hasImage: Boolean(raw.hasImage),
      imageUpdatedAt: Number(raw.imageUpdatedAt) || 0,
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now()
    };
  }

  function getFirestoreCollectionName() {
    return (typeof window !== 'undefined' && window.FIRESTORE_COLLECTION) ? window.FIRESTORE_COLLECTION : 'phanca_system';
  }

  function getTkDb() {
    if (tkDb) return tkDb;
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) {
          firebase.initializeApp(window.FIREBASE_CONFIG);
        } else {
          return null;
        }
      }
      tkDb = firebase.firestore();
      return tkDb;
    } catch (e) {
      return null;
    }
  }

  function readLocalCache() {
    try {
      const raw = localStorage.getItem(TK_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        const categories = normalizeCategoryList(parsed.categories);
        tkState.categories = categories;
        return {
          items: parsed.items.map(normalizeItem).filter((it) => it && it.title),
          categories,
          adminPinHash: typeof parsed.adminPinHash === 'string' ? parsed.adminPinHash : ''
        };
      }
    } catch (e) { }
    return null;
  }

  function writeLocalCache() {
    try {
      localStorage.setItem(TK_CACHE_KEY, JSON.stringify({
        items: tkState.items,
        categories: getCategoryList(),
        adminPinHash: tkState.adminPinHash,
        cachedAt: Date.now()
      }));
    } catch (e) { }
  }

  function loadAdminSessionState() {
    try {
      tkState.isAdmin = sessionStorage.getItem(TK_ADMIN_SESSION_KEY) === '1';
    } catch (e) {
      tkState.isAdmin = false;
    }
  }

  function setAdminSessionState(active) {
    tkState.isAdmin = Boolean(active);
    try {
      if (tkState.isAdmin) sessionStorage.setItem(TK_ADMIN_SESSION_KEY, '1');
      else sessionStorage.removeItem(TK_ADMIN_SESSION_KEY);
    } catch (e) { }
    renderAll();
  }

  function getActivePinHash() {
    return tkState.adminPinHash || TK_DEFAULT_PIN_HASH;
  }

  async function loadImageDocFromFirebase(itemId) {
    const db = getTkDb();
    if (!db) return '';
    const col = db.collection(getFirestoreCollectionName());
    const mainSnap = await col.doc(TK_IMG_DOC_PREFIX + itemId).get();
    if (!mainSnap || !mainSnap.exists) return '';
    const data = mainSnap.data() || {};
    const firstPart = typeof data.dataUrl === 'string' ? data.dataUrl : '';
    if (!firstPart) return '';
    const chunkCount = Math.max(1, Number(data.chunkCount) || 1);
    if (chunkCount <= 1) {
      return firstPart.startsWith('data:image/') ? firstPart : '';
    }
    const extraPromises = [];
    for (let i = 1; i < chunkCount; i++) {
      extraPromises.push(
        col.doc(`${TK_IMG_DOC_PREFIX}${itemId}_c${i}`).get().then((s) => {
          const d = (s && s.exists) ? (s.data() || {}) : {};
          return typeof d.chunk === 'string' ? d.chunk : '';
        })
      );
    }
    const extraParts = await Promise.all(extraPromises);
    const full = firstPart + extraParts.join('');
    return full.startsWith('data:image/') ? full : '';
  }

  function fetchItemImageIfNeeded(item) {
    if (!item || !item.hasImage) return;
    const cacheKey = `${item.id}_${item.imageUpdatedAt || 0}`;
    if (tkImageCache.has(cacheKey) || tkImageFetching.has(cacheKey)) return;
    if (!getTkDb()) return;

    tkImageFetching.add(cacheKey);
    loadImageDocFromFirebase(item.id)
      .then((dataUrl) => {
        if (dataUrl) {
          tkImageCache.set(cacheKey, dataUrl);
          updateRenderedImageNodes(item.id, dataUrl, item.title);
        }
      })
      .catch(() => { })
      .finally(() => {
        tkImageFetching.delete(cacheKey);
      });
  }

  function getCachedImageUrl(item) {
    if (!item || !item.hasImage) return '';
    const cacheKey = `${item.id}_${item.imageUpdatedAt || 0}`;
    return tkImageCache.get(cacheKey) || '';
  }

  function bindDetailImageActions(slotEl, dataUrl, title) {
    if (!slotEl || !dataUrl) return;
    slotEl.innerHTML = `
      <div class="tk-detail-img-wrap">
        <img class="tk-detail-img" src="${dataUrl}" alt="${escapeHtml(title || 'Ảnh triển khai')}" title="Bấm để phóng to đọc rõ">
        <div class="tk-detail-img-bar">
          <button type="button" class="tk-btn tk-btn-sm tk-btn-primary" data-tk-zoom-now>🔍 Phóng to toàn màn hình</button>
          <button type="button" class="tk-btn tk-btn-sm" data-tk-dl-now>⬇ Tải ảnh gốc</button>
        </div>
      </div>`;
    const imgEl = slotEl.querySelector('.tk-detail-img');
    const zoomBtn = slotEl.querySelector('[data-tk-zoom-now]');
    const dlBtn = slotEl.querySelector('[data-tk-dl-now]');
    if (imgEl) imgEl.addEventListener('click', () => openLightbox(dataUrl, title));
    if (zoomBtn) zoomBtn.addEventListener('click', () => openLightbox(dataUrl, title));
    if (dlBtn) dlBtn.addEventListener('click', () => downloadImageDataUrl(dataUrl, title));
  }

  function updateRenderedImageNodes(itemId, dataUrl, title) {
    document.querySelectorAll(`[data-tk-img-id="${itemId}"]`).forEach((slot) => {
      slot.innerHTML = `<img src="${dataUrl}" alt="${escapeHtml(title || 'Ảnh minh họa triển khai')}" loading="lazy"><span class="tk-cover-zoom-pill">🔍 Phóng to</span>`;
    });
    if (tkState.detailId === itemId) {
      const detailImgSlot = document.getElementById('tkDetailImgSlot');
      if (detailImgSlot) {
        bindDetailImageActions(detailImgSlot, dataUrl, title);
      }
    }
  }

  async function saveMasterToFirebase() {
    writeLocalCache();
    const db = getTkDb();
    if (!db) {
      tkState.syncState = 'error';
      tkState.syncMessage = 'Chưa kết nối được Firebase (đã lưu tạm trên máy)';
      renderSyncBadge();
      return false;
    }
    tkState.syncState = 'syncing';
    tkState.syncMessage = 'Đang đồng bộ lên Firebase...';
    renderSyncBadge();
    try {
      await db.collection(getFirestoreCollectionName()).doc(TK_FIRESTORE_DOC).set({
        items: tkState.items,
        categories: getCategoryList(),
        adminPinHash: tkState.adminPinHash || '',
        updatedAt: Date.now()
      }, { merge: true });
      tkState.syncState = 'live';
      renderSyncBadge();
      return true;
    } catch (err) {
      tkState.syncState = 'error';
      tkState.syncMessage = 'Lỗi lưu Firebase: ' + (err && err.message ? err.message : 'không rõ');
      renderSyncBadge();
      return false;
    }
  }

  function splitDataUrlIntoChunks(dataUrl) {
    const str = String(dataUrl || '');
    const chunks = [];
    for (let i = 0; i < str.length; i += TK_IMG_CHUNK_SIZE) {
      chunks.push(str.slice(i, i + TK_IMG_CHUNK_SIZE));
    }
    return chunks.length ? chunks : [''];
  }

  async function saveImageDocToFirebase(itemId, dataUrl, imageUpdatedAt) {
    const cacheKey = `${itemId}_${imageUpdatedAt}`;
    tkImageCache.set(cacheKey, dataUrl);
    const db = getTkDb();
    if (!db) return false;
    try {
      const col = db.collection(getFirestoreCollectionName());
      const mainRef = col.doc(TK_IMG_DOC_PREFIX + itemId);
      let prevChunkCount = 1;
      try {
        const prevSnap = await mainRef.get();
        if (prevSnap && prevSnap.exists) {
          prevChunkCount = Math.max(1, Number((prevSnap.data() || {}).chunkCount) || 1);
        }
      } catch (e) { }

      const chunks = splitDataUrlIntoChunks(dataUrl);
      const writes = [
        mainRef.set({
          itemId,
          chunkCount: chunks.length,
          dataUrl: chunks[0],
          updatedAt: imageUpdatedAt
        })
      ];
      for (let i = 1; i < chunks.length; i++) {
        writes.push(
          col.doc(`${TK_IMG_DOC_PREFIX}${itemId}_c${i}`).set({
            itemId,
            index: i,
            chunk: chunks[i],
            updatedAt: imageUpdatedAt
          })
        );
      }
      for (let i = chunks.length; i < prevChunkCount; i++) {
        writes.push(col.doc(`${TK_IMG_DOC_PREFIX}${itemId}_c${i}`).delete().catch(() => { }));
      }
      await Promise.all(writes);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function deleteImageDocFromFirebase(itemId) {
    const db = getTkDb();
    if (!db) return;
    try {
      const col = db.collection(getFirestoreCollectionName());
      const mainRef = col.doc(TK_IMG_DOC_PREFIX + itemId);
      let chunkCount = 1;
      try {
        const snap = await mainRef.get();
        if (snap && snap.exists) {
          chunkCount = Math.max(1, Number((snap.data() || {}).chunkCount) || 1);
        }
      } catch (e) { }
      const dels = [mainRef.delete().catch(() => { })];
      for (let i = 1; i < chunkCount; i++) {
        dels.push(col.doc(`${TK_IMG_DOC_PREFIX}${itemId}_c${i}`).delete().catch(() => { }));
      }
      await Promise.all(dels);
    } catch (e) { }
  }

  function startRealtimeSync() {
    if (tkUnsubscribe) return;
    const db = getTkDb();
    if (!db) {
      tkState.syncState = 'error';
      tkState.syncMessage = 'Ngoại tuyến • Dùng dữ liệu lưu trên máy';
      renderSyncBadge();
      return;
    }
    tkState.syncState = 'syncing';
    tkState.syncMessage = 'Đang đồng bộ Firebase...';
    renderSyncBadge();

    try {
      tkUnsubscribe = db.collection(getFirestoreCollectionName())
        .doc(TK_FIRESTORE_DOC)
        .onSnapshot(
          (doc) => {
            if (doc && doc.exists) {
              const data = doc.data() || {};
              tkState.categories = normalizeCategoryList(data.categories);
              tkState.items = Array.isArray(data.items)
                ? data.items.map(normalizeItem).filter((it) => it && it.title)
                : [];
              if (tkState.activeCategory !== 'all' && !tkState.categories.some((c) => c.id === tkState.activeCategory)) {
                tkState.activeCategory = 'all';
              }
              tkState.adminPinHash = typeof data.adminPinHash === 'string' ? data.adminPinHash : '';
              writeLocalCache();
            } else {
              // Chưa có doc trên cloud -> giữ danh sách trống sạch
              tkState.items = tkState.items || [];
            }
            tkState.syncState = 'live';
            renderAll();
          },
          (err) => {
            tkState.syncState = 'error';
            tkState.syncMessage = 'Chế độ ngoại tuyến • ' + (err && err.code ? err.code : 'không kết nối');
            renderSyncBadge();
          }
        );
    } catch (e) {
      tkState.syncState = 'error';
      tkState.syncMessage = 'Không thể lắng nghe Firebase';
      renderSyncBadge();
    }
  }

  function getVisibleBaseItems() {
    return tkState.items.filter((it) => {
      if (!tkState.isAdmin && !it.visible) return false;
      if (tkState.isAdmin && !tkState.showHiddenInAdmin && !it.visible) return false;
      return true;
    });
  }

  function getFilteredSortedItems() {
    const base = getVisibleBaseItems();
    const q = String(tkState.searchQuery || '').trim().toLowerCase();
    return base
      .filter((it) => {
        if (tkState.activeCategory !== 'all' && it.category !== tkState.activeCategory) return false;
        if (q) {
          const hay = `${it.title} ${it.content} ${it.periodText} ${(it.links || []).map((l) => l.label).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
      });
  }

  function renderSyncBadge() {
    const dot = document.getElementById('tkSyncDot');
    const txt = document.getElementById('tkSyncText');
    const visibleCount = getVisibleBaseItems().length;
    if (dot) {
      dot.classList.remove('is-live', 'is-syncing', 'is-error');
      if (tkState.syncState === 'live') dot.classList.add('is-live');
      else if (tkState.syncState === 'syncing') dot.classList.add('is-syncing');
      else if (tkState.syncState === 'error') dot.classList.add('is-error');
    }
    if (txt) {
      if (tkState.syncState === 'live') {
        txt.textContent = `Đồng bộ Firebase • ${visibleCount} triển khai`;
      } else {
        txt.textContent = tkState.syncMessage;
      }
    }
  }

  function renderTopbarAdminControls() {
    const btnAdmin = document.getElementById('tkBtnToggleAdmin');
    const btnAddTop = document.getElementById('tkBtnAddTop');
    const adminStrip = document.getElementById('tkAdminStrip');
    const hiddenToggle = document.getElementById('tkToggleShowHidden');

    if (btnAdmin) {
      if (tkState.isAdmin) {
        btnAdmin.className = 'tk-btn tk-btn-admin-active';
        btnAdmin.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" stroke-width="2.2"/><path d="M7 11V7a5 5 0 0 1 9.9-1" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>Admin đang bật</span>`;
        btnAdmin.title = 'Bấm để khóa lại chế độ Quản trị';
      } else {
        btnAdmin.className = 'tk-btn tk-btn-admin-lock';
        btnAdmin.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" stroke-width="2.2"/><path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>Quản trị Admin</span>`;
        btnAdmin.title = 'Đăng nhập quyền Quản trị để thêm / sửa / xóa triển khai';
      }
    }
    if (btnAddTop) {
      btnAddTop.style.display = tkState.isAdmin ? 'inline-flex' : 'none';
    }
    if (adminStrip) {
      adminStrip.classList.toggle('is-visible', tkState.isAdmin);
    }
    if (hiddenToggle) {
      hiddenToggle.checked = tkState.showHiddenInAdmin;
    }
  }

  function renderCategorySelectOptions(selectedId) {
    const sel = document.getElementById('tkInputCategory');
    if (!sel) return;
    const cats = getCategoryList();
    const validSelected = cats.some((c) => c.id === selectedId) ? selectedId : (cats[0] ? cats[0].id : '');
    sel.innerHTML = cats.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('');
    sel.value = validSelected;
  }

  function renderFilterPills() {
    const container = document.getElementById('tkFilterPills');
    if (!container) return;
    const cats = getCategoryList();
    if (tkState.activeCategory !== 'all' && !cats.some((c) => c.id === tkState.activeCategory)) {
      tkState.activeCategory = 'all';
    }
    const base = getVisibleBaseItems();
    const counts = { all: base.length };
    cats.forEach((c) => { counts[c.id] = 0; });
    base.forEach((it) => {
      if (counts[it.category] !== undefined) counts[it.category]++;
    });

    const pills = [
      { id: 'all', label: 'Tất cả', color: '#0f172a' },
      ...cats
    ];

    const pillsHtml = pills.map((p) => {
      const isActive = tkState.activeCategory === p.id;
      const activeStyle = isActive && p.id !== 'all'
        ? ` style="background:${escapeHtml(p.color)};border-color:${escapeHtml(p.color)};"`
        : '';
      return `<button type="button" class="tk-pill${isActive ? ' active' : ''}" data-cat="${escapeHtml(p.id)}"${activeStyle}>
        <span>${escapeHtml(p.label)}</span>
        <span class="tk-pill-count">${counts[p.id] || 0}</span>
      </button>`;
    }).join('');

    const manageBtnHtml = tkState.isAdmin
      ? `<button type="button" class="tk-pill tk-pill-manage" id="tkBtnManageCatsInline" title="Thêm, sửa tên hoặc xóa nhóm triển khai">⚙️ Quản lý nhóm</button>`
      : '';

    container.innerHTML = pillsHtml + manageBtnHtml;

    container.querySelectorAll('.tk-pill[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tkState.activeCategory = btn.getAttribute('data-cat') || 'all';
        renderFilterPills();
        renderCardsGrid();
      });
    });

    const manageBtn = document.getElementById('tkBtnManageCatsInline');
    if (manageBtn) {
      manageBtn.addEventListener('click', openCategoryModal);
    }
  }

  function formatZaloShareText(item) {
    const catObj = getCategoryById(item.category);
    const cat = (catObj && catObj.label) || 'TRIỂN KHAI';
    const period = getItemPeriodLabel(item);
    const lines = [
      `🚀 [${cat}] ${item.title.toUpperCase()}`
    ];
    if (period) lines.push(`📅 Thời gian: ${period}`);
    if (item.content) {
      lines.push('');
      lines.push(item.content);
    }
    if (item.links && item.links.length) {
      lines.push('');
      item.links.forEach((l) => {
        lines.push(`🔗 ${l.label}: ${l.url}`);
      });
    }
    return lines.join('\n');
  }

  function copyTextToClipboard(text, okMsg) {
    const finish = () => showTkToast(okMsg || 'Đã sao chép!', 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(finish).catch(() => {
        fallbackCopy(text);
        finish();
      });
    } else {
      fallbackCopy(text);
      finish();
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

  function renderCardsGrid() {
    const host = document.getElementById('tkCardsHost');
    if (!host) return;
    const list = getFilteredSortedItems();

    if (!list.length) {
      const hasAny = tkState.items.length > 0;
      const emptyTitle = hasAny
        ? 'Không tìm thấy triển khai phù hợp'
        : 'Chưa có chương trình triển khai nào';
      const emptySub = hasAny
        ? 'Thử đổi bộ lọc danh mục hoặc từ khóa tìm kiếm khác.'
        : (tkState.isAdmin
            ? 'Bấm nút "+ Thêm triển khai" bên dưới để đăng chương trình đầu tiên lên hệ thống.'
            : 'Các chương trình khuyến mãi tuần / tháng và thi đua mới sẽ được quản trị viên cập nhật tại đây.');
      const ctaHtml = tkState.isAdmin && !hasAny
        ? `<button type="button" class="tk-btn tk-btn-primary" id="tkEmptyAddBtn">+ Thêm triển khai đầu tiên</button>`
        : '';

      host.innerHTML = `
        <div class="tk-empty-box">
          <div class="tk-empty-icon" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path d="M4.5 16.5C3 17.76 2.5 20 2.5 20S4.74 19.5 6 18C6.71 17.34 6.7 16.23 5.99 15.53C5.28 14.82 4.17 14.81 4.5 16.5Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M12 15L9 12C10.04 9.5 11.79 7.28 14.08 5.6C16.37 3.92 19.09 2.86 21.5 2.5C21.14 4.91 20.08 7.63 18.4 9.92C16.72 12.21 14.5 13.96 12 15Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M9 12H4L6 9.5C7 8.5 8.5 8 10 8" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M12 15V20L14.5 18C15.5 17 16 15.5 16 14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="tk-empty-title">${emptyTitle}</div>
          <div class="tk-empty-sub">${emptySub}</div>
          ${ctaHtml}
        </div>`;
      const addBtn = document.getElementById('tkEmptyAddBtn');
      if (addBtn) addBtn.addEventListener('click', () => openEditorModal(null));
      return;
    }

    const cardsHtml = list.map((item) => {
      const cat = getCategoryById(item.category);
      const status = computeItemStatus(item);
      const period = getItemPeriodLabel(item);
      const cachedImg = getCachedImageUrl(item);
      if (item.hasImage && !cachedImg) {
        fetchItemImageIfNeeded(item);
      }

      const coverHtml = item.hasImage
        ? `<div class="tk-card-cover" data-tk-zoom-card="${escapeHtml(item.id)}" data-tk-img-id="${escapeHtml(item.id)}" title="Bấm để phóng to ảnh đọc rõ">
             ${cachedImg
               ? `<img src="${cachedImg}" alt="${escapeHtml(item.title)}" loading="lazy"><span class="tk-cover-zoom-pill">🔍 Phóng to</span>`
               : `<div class="tk-card-cover-placeholder">Đang tải ảnh nét...</div>`}
           </div>`
        : '';

      const linksHtml = (item.links && item.links.length)
        ? `<div class="tk-card-links">
             ${item.links.map((l) => `
               <a class="tk-link-chip" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
                 <span>${detectLinkIcon(l.url)} ${escapeHtml(l.label)}</span>
               </a>`).join('')}
           </div>`
        : '';

      const adminHtml = tkState.isAdmin
        ? `<div class="tk-card-admin-actions">
             <button type="button" class="tk-btn tk-btn-sm" data-tk-pin="${escapeHtml(item.id)}" title="${item.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}">${item.pinned ? '📌 Bỏ ghim' : '📌 Ghim'}</button>
             <button type="button" class="tk-btn tk-btn-sm" data-tk-vis="${escapeHtml(item.id)}" title="${item.visible ? 'Ẩn khỏi nhân viên' : 'Hiện công khai'}">${item.visible ? '👁️ Ẩn' : '👁️ Hiện'}</button>
             <button type="button" class="tk-btn tk-btn-sm" data-tk-edit="${escapeHtml(item.id)}">✏️ Sửa</button>
             <button type="button" class="tk-btn tk-btn-sm tk-btn-danger" data-tk-del="${escapeHtml(item.id)}">🗑️ Xóa</button>
           </div>`
        : '';

      return `
        <article class="tk-card${item.pinned ? ' is-pinned' : ''}${!item.visible ? ' is-hidden-draft' : ''}" data-cat="${escapeHtml(item.category)}" data-trienkhai-item="${escapeHtml(item.id)}">
          <div class="tk-card-accent" style="background:${escapeHtml(cat.color)};"></div>
          ${coverHtml}
          <div class="tk-card-body">
            <div class="tk-badges-row">
              <span class="tk-badge" ${catBadgeStyleAttr(cat)}>${escapeHtml(cat.label)}</span>
              ${item.pinned ? `<span class="tk-badge tk-badge-pin">📌 GHIM</span>` : ''}
              <span class="tk-badge tk-badge-status-${status.code}">${escapeHtml(status.label)}</span>
              ${!item.visible ? `<span class="tk-badge tk-badge-hidden">ĐANG ẨN</span>` : ''}
            </div>
            <h3 class="tk-card-title" data-tk-open-detail="${escapeHtml(item.id)}">${escapeHtml(item.title)}</h3>
            ${period ? `<div class="tk-card-time">📅 ${escapeHtml(period)}</div>` : ''}
            ${item.content ? `<p class="tk-card-summary" data-tk-open-detail="${escapeHtml(item.id)}">${escapeHtml(item.content)}</p>` : ''}
            ${linksHtml}
          </div>
          <div class="tk-card-footer">
            <div class="tk-card-viewer-actions">
              <button type="button" class="tk-btn tk-btn-sm tk-btn-primary" data-tk-open-detail="${escapeHtml(item.id)}">Xem chi tiết</button>
              <button type="button" class="tk-btn tk-btn-sm" data-tk-copy-zalo="${escapeHtml(item.id)}">Copy Zalo</button>
            </div>
            ${adminHtml}
          </div>
        </article>`;
    }).join('');

    host.innerHTML = `<div class="tk-grid">${cardsHtml}</div>`;

    host.querySelectorAll('[data-tk-open-detail]').forEach((el) => {
      el.addEventListener('click', () => openDetailModal(el.getAttribute('data-tk-open-detail')));
    });
    host.querySelectorAll('[data-tk-zoom-card]').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-tk-zoom-card');
        const it = tkState.items.find((x) => x.id === id);
        if (!it) return;
        const url = getCachedImageUrl(it);
        if (url) openLightbox(url, it.title);
        else openDetailModal(id);
      });
    });
    host.querySelectorAll('[data-tk-copy-zalo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = tkState.items.find((x) => x.id === btn.getAttribute('data-tk-copy-zalo'));
        if (it) copyTextToClipboard(formatZaloShareText(it), 'Đã copy nội dung triển khai để dán vào Zalo!');
      });
    });
    host.querySelectorAll('[data-tk-pin]').forEach((btn) => {
      btn.addEventListener('click', () => toggleItemPin(btn.getAttribute('data-tk-pin')));
    });
    host.querySelectorAll('[data-tk-vis]').forEach((btn) => {
      btn.addEventListener('click', () => toggleItemVisible(btn.getAttribute('data-tk-vis')));
    });
    host.querySelectorAll('[data-tk-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openEditorModal(btn.getAttribute('data-tk-edit')));
    });
    host.querySelectorAll('[data-tk-del]').forEach((btn) => {
      btn.addEventListener('click', () => deleteItemById(btn.getAttribute('data-tk-del')));
    });
  }

  function renderAll() {
    renderSyncBadge();
    renderTopbarAdminControls();
    renderFilterPills();
    renderCardsGrid();
  }

  // ---------------- ACTIONS: PIN / VISIBILITY / DELETE ----------------
  async function toggleItemPin(id) {
    if (!tkState.isAdmin) return;
    const it = tkState.items.find((x) => x.id === id);
    if (!it) return;
    it.pinned = !it.pinned;
    it.updatedAt = Date.now();
    renderAll();
    const ok = await saveMasterToFirebase();
    if (ok) showTkToast(it.pinned ? 'Đã ghim triển khai lên đầu!' : 'Đã bỏ ghim triển khai.', 'success');
  }

  async function toggleItemVisible(id) {
    if (!tkState.isAdmin) return;
    const it = tkState.items.find((x) => x.id === id);
    if (!it) return;
    it.visible = !it.visible;
    it.updatedAt = Date.now();
    renderAll();
    const ok = await saveMasterToFirebase();
    if (ok) showTkToast(it.visible ? 'Đã hiển thị công khai cho nhân viên.' : 'Đã ẩn triển khai khỏi nhân viên.', 'info');
  }

  async function deleteItemById(id) {
    if (!tkState.isAdmin) return;
    const it = tkState.items.find((x) => x.id === id);
    if (!it) return;
    if (typeof window.confirm === 'function' && !window.confirm(`Xóa vĩnh viễn triển khai "${it.title}"?`)) {
      return;
    }
    tkState.items = tkState.items.filter((x) => x.id !== id);
    renderAll();
    const ok = await saveMasterToFirebase();
    if (it.hasImage) {
      deleteImageDocFromFirebase(id);
    }
    if (ok) showTkToast('Đã xóa triển khai.', 'success');
  }

  // ---------------- GIỮ NGUYÊN ĐỘ NÉT ẢNH GỐC (ƯU TIÊN LOSSLESS PNG / WEBP NÉT CAO) ----------------
  function compressImageFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
      reader.onload = () => {
        const rawDataUrl = String(reader.result || '');
        const img = new Image();
        img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
        img.onload = () => {
          const origW = img.naturalWidth || img.width;
          const origH = img.naturalHeight || img.height;
          const mime = String((file && file.type) || '').toLowerCase();
          const isSafeNative = /^data:image\/(png|webp|jpeg|jpg);base64,/i.test(rawDataUrl);

          // 1. Ưu tiên GIỮ NGUYÊN 100% ẢNH GỐC không nén lại (chống mờ hoàn toàn cho ảnh chụp bảng/chữ nhỏ)
          if (isSafeNative && rawDataUrl.length <= TK_IMG_MAX_TOTAL_LEN && origW <= TK_IMG_MAX_EDGE && origH <= TK_IMG_MAX_EDGE) {
            resolve(rawDataUrl);
            return;
          }

          // 2. Nếu ảnh quá lớn (>2600px hoặc >2.6MB) -> thu gọn vừa đủ giữ độ phân giải cực nét
          let w = origW;
          let h = origH;
          if (w > TK_IMG_MAX_EDGE || h > TK_IMG_MAX_EDGE) {
            const ratio = Math.min(TK_IMG_MAX_EDGE / w, TK_IMG_MAX_EDGE / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          // Với ảnh PNG (chụp bảng/văn bản), thử PNG lossless trước để giữ chữ sắc nét tuyệt đối
          if (mime === 'image/png' || rawDataUrl.startsWith('data:image/png')) {
            const pngUrl = canvas.toDataURL('image/png');
            if (pngUrl.length <= TK_IMG_MAX_TOTAL_LEN) {
              resolve(pngUrl);
              return;
            }
          }

          // Thử WebP chất lượng siêu cao (giữ nét chữ bảng vượt trội hơn JPEG ở cùng dung lượng)
          let probeWebp = '';
          try { probeWebp = canvas.toDataURL('image/webp', 0.94); } catch (e) { }
          const useWebp = probeWebp && probeWebp.startsWith('data:image/webp');
          const outMime = useWebp ? 'image/webp' : 'image/jpeg';

          let quality = 0.94;
          let dataUrl = useWebp ? probeWebp : canvas.toDataURL(outMime, quality);
          while (dataUrl.length > TK_IMG_MAX_TOTAL_LEN && quality > 0.72) {
            quality = Math.round((quality - 0.06) * 100) / 100;
            dataUrl = canvas.toDataURL(outMime, quality);
          }

          // Nếu vẫn vượt ngưỡng (ảnh siêu lớn) -> hạ nhẹ cạnh tối đa xuống 2000px ở chất lượng cao 0.9
          if (dataUrl.length > TK_IMG_MAX_TOTAL_LEN) {
            const r2 = Math.min(2000 / w, 2000 / h, 1);
            if (r2 < 1) {
              canvas.width = Math.round(w * r2);
              canvas.height = Math.round(h * r2);
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              dataUrl = canvas.toDataURL(outMime, 0.88);
            }
          }
          resolve(dataUrl);
        };
        img.src = rawDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  // ---------------- EDITOR MODAL ----------------
  function addLinkRowToEditor(label = '', url = '') {
    const listEl = document.getElementById('tkLinksEditorList');
    if (!listEl) return;
    const row = document.createElement('div');
    row.className = 'tk-link-edit-row';
    row.innerHTML = `
      <input type="text" class="tk-input tk-link-label-in" placeholder="Tên nút (VD: Mở Sheet)" value="${escapeHtml(label)}">
      <input type="url" class="tk-input tk-link-url-in" placeholder="https://..." value="${escapeHtml(url)}">
      <button type="button" class="tk-icon-remove" title="Xóa link">&times;</button>`;
    row.querySelector('.tk-icon-remove').addEventListener('click', () => row.remove());
    listEl.appendChild(row);
  }

  function renderEditorImagePreview() {
    const wrap = document.getElementById('tkImgPreviewWrap');
    if (!wrap) return;
    if (tkState.editingImageDataUrl) {
      const kb = Math.max(1, Math.round((tkState.editingImageDataUrl.length * 0.75) / 1024));
      const fmt = tkState.editingImageDataUrl.startsWith('data:image/png')
        ? 'PNG gốc nét cao'
        : (tkState.editingImageDataUrl.startsWith('data:image/webp') ? 'WebP nét cao' : 'JPEG nét cao');
      wrap.innerHTML = `
        <img src="${tkState.editingImageDataUrl}" alt="Xem trước ảnh" title="Bấm để xem phóng to">
        <div class="tk-img-meta-line" id="tkEditorImgMeta">${fmt} • ~${kb} KB</div>
        <button type="button" class="tk-btn tk-btn-sm tk-btn-danger" id="tkBtnRemoveImg">Xóa ảnh này</button>`;
      const prevImg = wrap.querySelector('img');
      if (prevImg) {
        prevImg.style.cursor = 'zoom-in';
        prevImg.addEventListener('click', () => openLightbox(tkState.editingImageDataUrl, 'Xem trước ảnh'));
        prevImg.addEventListener('load', () => {
          const metaEl = document.getElementById('tkEditorImgMeta');
          if (metaEl && prevImg.naturalWidth) {
            metaEl.textContent = `${prevImg.naturalWidth}×${prevImg.naturalHeight}px • ${fmt} • ~${kb} KB`;
          }
        }, { once: true });
      }
      const rmBtn = document.getElementById('tkBtnRemoveImg');
      if (rmBtn) {
        rmBtn.addEventListener('click', () => {
          tkState.editingImageDataUrl = null;
          tkState.editingImageRemoved = true;
          const fileInput = document.getElementById('tkInputImageFile');
          if (fileInput) fileInput.value = '';
          renderEditorImagePreview();
        });
      }
    } else {
      wrap.innerHTML = '';
    }
  }

  function setEditorError(msg) {
    const el = document.getElementById('tkEditorError');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  function openEditorModal(editId) {
    if (!tkState.isAdmin) {
      openPinModal('unlock');
      return;
    }
    const modal = document.getElementById('tkEditorModal');
    if (!modal) return;
    const item = editId ? tkState.items.find((x) => x.id === editId) : null;
    tkState.editingId = item ? item.id : null;
    tkState.editingImageDataUrl = item ? (getCachedImageUrl(item) || null) : null;
    tkState.editingImageRemoved = false;

    const headTitle = document.getElementById('tkEditorModalTitle');
    if (headTitle) headTitle.textContent = item ? 'Chỉnh Sửa Triển Khai' : 'Thêm Triển Khai Mới';

    document.getElementById('tkInputTitle').value = item ? item.title : '';
    renderCategorySelectOptions(item ? item.category : (tkState.activeCategory !== 'all' ? tkState.activeCategory : ''));
    document.getElementById('tkInputPeriod').value = item ? item.periodText : '';
    document.getElementById('tkInputStartDate').value = item ? item.startDate : '';
    document.getElementById('tkInputEndDate').value = item ? item.endDate : '';
    document.getElementById('tkInputContent').value = item ? item.content : '';
    document.getElementById('tkInputPinned').checked = item ? Boolean(item.pinned) : false;
    document.getElementById('tkInputVisible').checked = item ? item.visible !== false : true;
    const fileInput = document.getElementById('tkInputImageFile');
    if (fileInput) fileInput.value = '';

    const listEl = document.getElementById('tkLinksEditorList');
    if (listEl) {
      listEl.innerHTML = '';
      if (item && item.links && item.links.length) {
        item.links.forEach((l) => addLinkRowToEditor(l.label, l.url));
      } else {
        addLinkRowToEditor('', '');
      }
    }

    setEditorError('');
    renderEditorImagePreview();

    // Nếu item có ảnh trên cloud nhưng chưa cache xong -> nạp luôn (hỗ trợ cả ảnh nhiều chunk)
    if (item && item.hasImage && !tkState.editingImageDataUrl) {
      loadImageDocFromFirebase(item.id)
        .then((dataUrl) => {
          if (dataUrl && tkState.editingId === item.id && !tkState.editingImageRemoved && !tkState.editingImageDataUrl) {
            tkState.editingImageDataUrl = dataUrl;
            tkImageCache.set(`${item.id}_${item.imageUpdatedAt || 0}`, dataUrl);
            renderEditorImagePreview();
          }
        })
        .catch(() => { });
    }

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      const titleEl = document.getElementById('tkInputTitle');
      if (titleEl) titleEl.focus();
    }, 50);
  }

  function closeEditorModal() {
    const modal = document.getElementById('tkEditorModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitEditorModal() {
    if (tkSaving) return;
    const title = String(document.getElementById('tkInputTitle').value || '').trim();
    if (!title) {
      setEditorError('Vui lòng nhập Tiêu đề triển khai.');
      return;
    }

    const category = document.getElementById('tkInputCategory').value || 'km_tuan';
    const periodText = String(document.getElementById('tkInputPeriod').value || '').trim();
    const startDate = String(document.getElementById('tkInputStartDate').value || '').trim();
    const endDate = String(document.getElementById('tkInputEndDate').value || '').trim();
    const content = String(document.getElementById('tkInputContent').value || '').trim();
    const pinned = Boolean(document.getElementById('tkInputPinned').checked);
    const visible = Boolean(document.getElementById('tkInputVisible').checked);

    const links = [];
    document.querySelectorAll('#tkLinksEditorList .tk-link-edit-row').forEach((row) => {
      const lbl = String(row.querySelector('.tk-link-label-in').value || '').trim();
      const rawUrl = String(row.querySelector('.tk-link-url-in').value || '').trim();
      const url = sanitizeUrl(rawUrl);
      if (url) {
        links.push({ label: lbl || 'Mở tài liệu', url });
      }
    });

    const saveBtn = document.getElementById('tkBtnSaveEditor');
    tkSaving = true;
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Đang lưu...';
    }
    setEditorError('');

    try {
      if (tkImageProcessingPromise) {
        await tkImageProcessingPromise;
      }
      const now = Date.now();
      const existing = tkState.editingId ? tkState.items.find((x) => x.id === tkState.editingId) : null;
      const itemId = existing ? existing.id : genItemId();

      let hasImage = existing ? Boolean(existing.hasImage) : false;
      let imageUpdatedAt = existing ? (existing.imageUpdatedAt || 0) : 0;

      if (tkState.editingImageDataUrl) {
        const prevUrl = existing ? getCachedImageUrl(existing) : '';
        if (!existing || tkState.editingImageDataUrl !== prevUrl || !existing.hasImage) {
          imageUpdatedAt = now;
          await saveImageDocToFirebase(itemId, tkState.editingImageDataUrl, imageUpdatedAt);
        }
        hasImage = true;
      } else if (tkState.editingImageRemoved) {
        hasImage = false;
        imageUpdatedAt = 0;
        if (existing && existing.hasImage) {
          await deleteImageDocFromFirebase(itemId);
        }
      }

      const nextItem = normalizeItem({
        id: itemId,
        title,
        category,
        periodText,
        startDate,
        endDate,
        content,
        links,
        pinned,
        visible,
        hasImage,
        imageUpdatedAt,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now
      });

      if (existing) {
        tkState.items = tkState.items.map((x) => (x.id === itemId ? nextItem : x));
      } else {
        tkState.items = [nextItem, ...tkState.items];
      }

      renderAll();
      const ok = await saveMasterToFirebase();
      closeEditorModal();
      showTkToast(
        ok
          ? (existing ? 'Đã cập nhật triển khai lên Firebase!' : 'Đã đăng triển khai mới cho toàn bộ nhân viên!')
          : 'Đã lưu tạm trên máy (chưa kết nối được Firebase).',
        ok ? 'success' : 'info'
      );
    } catch (err) {
      setEditorError('Lỗi khi lưu: ' + (err && err.message ? err.message : err));
    } finally {
      tkSaving = false;
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Lưu & Đăng ngay';
      }
    }
  }

  // ---------------- DETAIL MODAL ----------------
  function openDetailModal(id) {
    const item = tkState.items.find((x) => x.id === id);
    if (!item) return;
    tkState.detailId = id;

    const modal = document.getElementById('tkDetailModal');
    const body = document.getElementById('tkDetailBody');
    if (!modal || !body) return;

    const cat = getCategoryById(item.category);
    const status = computeItemStatus(item);
    const period = getItemPeriodLabel(item);
    const cachedImg = getCachedImageUrl(item);
    if (item.hasImage && !cachedImg) fetchItemImageIfNeeded(item);

    const linksHtml = (item.links && item.links.length)
      ? `<div class="tk-card-links">
           ${item.links.map((l) => `
             <a class="tk-link-chip" href="${escapeHtml(l.url)}" target="_blank" rel="noopener noreferrer">
               <span>${detectLinkIcon(l.url)} ${escapeHtml(l.label)}</span>
             </a>`).join('')}
         </div>`
      : '';

    body.innerHTML = `
      <div class="tk-badges-row">
        <span class="tk-badge" ${catBadgeStyleAttr(cat)}>${escapeHtml(cat.label)}</span>
        ${item.pinned ? `<span class="tk-badge tk-badge-pin">📌 GHIM</span>` : ''}
        <span class="tk-badge tk-badge-status-${status.code}">${escapeHtml(status.label)}</span>
      </div>
      <h2 class="tk-detail-title">${escapeHtml(item.title)}</h2>
      ${period ? `<div class="tk-card-time">📅 Thời gian áp dụng: ${escapeHtml(period)}</div>` : ''}
      ${item.hasImage ? `<div id="tkDetailImgSlot"><div class="tk-card-cover-placeholder">Đang tải ảnh nét...</div></div>` : ''}
      ${item.content ? `<div class="tk-detail-content">${linkifyEscapedText(item.content)}</div>` : ''}
      ${linksHtml}
      <div class="tk-detail-meta">Cập nhật lúc ${formatTimestampVn(item.updatedAt || item.createdAt)}</div>`;

    if (item.hasImage && cachedImg) {
      const detailImgSlot = document.getElementById('tkDetailImgSlot');
      bindDetailImageActions(detailImgSlot, cachedImg, item.title);
    }

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeDetailModal() {
    tkState.detailId = null;
    const modal = document.getElementById('tkDetailModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  // ---------------- FULLSCREEN ZOOM LIGHTBOX (XEM ẢNH BẢNG / CHỮ NHỎ CỰC RÕ) ----------------
  function downloadImageDataUrl(dataUrl, title) {
    if (!dataUrl) return;
    const ext = dataUrl.startsWith('data:image/png') ? 'png' : (dataUrl.startsWith('data:image/webp') ? 'webp' : 'jpg');
    const safeName = String(title || 'trien-khai')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'trien-khai';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 300);
  }

  function applyLightboxZoom() {
    const imgEl = document.getElementById('tkLightboxImg');
    const labelEl = document.getElementById('tkLightboxZoomLabel');
    const stageEl = document.getElementById('tkLightboxStage');
    if (!imgEl) return;
    const z = tkLightboxState.zoom;
    if (z <= 1) {
      imgEl.classList.remove('is-zoomed');
      imgEl.style.width = '';
      if (stageEl) stageEl.classList.remove('is-zoomed');
      if (labelEl) labelEl.textContent = 'Vừa khung';
    } else {
      imgEl.classList.add('is-zoomed');
      const natW = imgEl.naturalWidth || 1200;
      const baseW = Math.max(natW, Math.min(window.innerWidth || 1200, 1400));
      imgEl.style.width = Math.round(baseW * (z / 1.5)) + 'px';
      if (stageEl) stageEl.classList.add('is-zoomed');
      if (labelEl) labelEl.textContent = `${Math.round(z * 100)}%`;
    }
  }

  function openLightbox(dataUrl, title) {
    const modal = document.getElementById('tkLightboxModal');
    const imgEl = document.getElementById('tkLightboxImg');
    const titleEl = document.getElementById('tkLightboxTitle');
    if (!modal || !imgEl || !dataUrl) return;
    tkLightboxState.open = true;
    tkLightboxState.dataUrl = dataUrl;
    tkLightboxState.title = title || 'Ảnh triển khai';
    tkLightboxState.zoom = 1;
    imgEl.src = dataUrl;
    if (titleEl) titleEl.textContent = tkLightboxState.title;
    applyLightboxZoom();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeLightbox() {
    tkLightboxState.open = false;
    const modal = document.getElementById('tkLightboxModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function stepLightboxZoom(delta) {
    const steps = [1, 1.5, 2, 2.5, 3];
    const curIdx = steps.indexOf(tkLightboxState.zoom);
    const nextIdx = Math.max(0, Math.min(steps.length - 1, (curIdx === -1 ? 0 : curIdx) + delta));
    tkLightboxState.zoom = steps[nextIdx];
    applyLightboxZoom();
  }

  // ---------------- CATEGORY MANAGER MODAL (THÊM / ĐỔI TÊN / ĐỔI MÀU / SẮP XẾP / XÓA NHÓM) ----------------
  function setCategoryError(msg) {
    const el = document.getElementById('tkCatError');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  function renderNewCategorySwatches() {
    const host = document.getElementById('tkNewCatSwatches');
    if (!host) return;
    host.innerHTML = TK_COLOR_PALETTE.map((hex) => `
      <button type="button" class="tk-swatch-btn${tkState.newCatColor === hex ? ' is-selected' : ''}"
        data-new-swatch="${hex}" style="background:${hex};" title="Chọn màu ${hex}" aria-label="Màu ${hex}"></button>
    `).join('');
    host.querySelectorAll('[data-new-swatch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tkState.newCatColor = btn.getAttribute('data-new-swatch') || '#1c9ee8';
        renderNewCategorySwatches();
      });
    });
  }

  function renderCategoryDraftRows() {
    const listEl = document.getElementById('tkCatDraftList');
    if (!listEl) return;
    const countById = {};
    tkState.items.forEach((it) => {
      countById[it.category] = (countById[it.category] || 0) + 1;
    });

    listEl.innerHTML = tkState.catDrafts.map((cat, idx) => {
      const cnt = countById[cat.id] || 0;
      const canDelete = tkState.catDrafts.length > 1;
      return `
        <div class="tk-cat-row" data-cat-idx="${idx}">
          <div class="tk-cat-color-pick">
            <input type="color" class="tk-cat-color-input" value="${escapeHtml(cat.color)}" data-cat-color-idx="${idx}" title="Chọn màu nhóm">
          </div>
          <input type="text" class="tk-input tk-cat-label-input" value="${escapeHtml(cat.label)}" data-cat-label-idx="${idx}" placeholder="Tên nhóm triển khai...">
          <span class="tk-cat-item-badge" title="Số triển khai đang thuộc nhóm này">${cnt} mục</span>
          <div class="tk-cat-row-btns">
            <button type="button" class="tk-btn tk-btn-sm" data-cat-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="Chuyển lên">↑</button>
            <button type="button" class="tk-btn tk-btn-sm" data-cat-down="${idx}" ${idx === tkState.catDrafts.length - 1 ? 'disabled' : ''} title="Chuyển xuống">↓</button>
            <button type="button" class="tk-btn tk-btn-sm tk-btn-danger" data-cat-del="${idx}" ${!canDelete ? 'disabled' : ''} title="${canDelete ? 'Xóa nhóm này' : 'Cần giữ lại ít nhất 1 nhóm'}">Xóa</button>
          </div>
        </div>`;
    }).join('');

    listEl.querySelectorAll('[data-cat-label-idx]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.getAttribute('data-cat-label-idx'));
        if (tkState.catDrafts[idx]) tkState.catDrafts[idx].label = inp.value;
      });
    });
    listEl.querySelectorAll('[data-cat-color-idx]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.getAttribute('data-cat-color-idx'));
        if (tkState.catDrafts[idx]) tkState.catDrafts[idx].color = normalizeColorHex(inp.value, '#1c9ee8');
      });
    });
    listEl.querySelectorAll('[data-cat-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cat-up'));
        if (idx > 0) {
          const tmp = tkState.catDrafts[idx - 1];
          tkState.catDrafts[idx - 1] = tkState.catDrafts[idx];
          tkState.catDrafts[idx] = tmp;
          renderCategoryDraftRows();
        }
      });
    });
    listEl.querySelectorAll('[data-cat-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cat-down'));
        if (idx < tkState.catDrafts.length - 1) {
          const tmp = tkState.catDrafts[idx + 1];
          tkState.catDrafts[idx + 1] = tkState.catDrafts[idx];
          tkState.catDrafts[idx] = tmp;
          renderCategoryDraftRows();
        }
      });
    });
    listEl.querySelectorAll('[data-cat-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-cat-del'));
        if (tkState.catDrafts.length <= 1) {
          setCategoryError('Cần giữ lại ít nhất 1 nhóm triển khai.');
          return;
        }
        const target = tkState.catDrafts[idx];
        const cnt = countById[target.id] || 0;
        if (cnt > 0 && typeof window.confirm === 'function') {
          const ok = window.confirm(`Nhóm "${target.label}" đang có ${cnt} triển khai. Nếu xóa nhóm này, các triển khai bên trong sẽ tự động chuyển sang nhóm đầu tiên còn lại. Bạn chắc chắn muốn xóa?`);
          if (!ok) return;
        }
        tkState.catDrafts.splice(idx, 1);
        setCategoryError('');
        renderCategoryDraftRows();
      });
    });
  }

  function addDraftCategoryFromInput() {
    const inp = document.getElementById('tkInputNewCatName');
    if (!inp) return;
    const rawLabel = String(inp.value || '').trim();
    if (!rawLabel) {
      setCategoryError('Vui lòng nhập tên nhóm mới.');
      inp.focus();
      return;
    }
    const label = rawLabel.toUpperCase();
    if (tkState.catDrafts.some((c) => c.label.trim().toUpperCase() === label)) {
      setCategoryError(`Nhóm "${label}" đã tồn tại.`);
      return;
    }
    const id = slugifyCatId(label);
    tkState.catDrafts.push({
      id,
      label,
      color: normalizeColorHex(tkState.newCatColor, '#1c9ee8')
    });
    inp.value = '';
    // Tự xoay sang màu tiếp theo trong bảng màu cho lần thêm kế tiếp
    const curIdx = TK_COLOR_PALETTE.indexOf(tkState.newCatColor);
    tkState.newCatColor = TK_COLOR_PALETTE[(curIdx + 1) % TK_COLOR_PALETTE.length];
    setCategoryError('');
    renderNewCategorySwatches();
    renderCategoryDraftRows();
  }

  function openCategoryModal() {
    if (!tkState.isAdmin) {
      openPinModal('unlock');
      return;
    }
    const modal = document.getElementById('tkCategoryModal');
    if (!modal) return;
    tkState.catDrafts = getCategoryList().map((c) => ({ ...c }));
    tkState.newCatColor = TK_COLOR_PALETTE[tkState.catDrafts.length % TK_COLOR_PALETTE.length];
    const newInp = document.getElementById('tkInputNewCatName');
    if (newInp) newInp.value = '';
    setCategoryError('');
    renderNewCategorySwatches();
    renderCategoryDraftRows();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    if (newInp) setTimeout(() => newInp.focus(), 50);
  }

  function closeCategoryModal() {
    const modal = document.getElementById('tkCategoryModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function saveCategoryModalChanges() {
    // Kiểm tra tên không rỗng & không trùng
    const cleaned = [];
    const seenLabels = new Set();
    for (let i = 0; i < tkState.catDrafts.length; i++) {
      const c = tkState.catDrafts[i];
      const lbl = String(c.label || '').trim();
      if (!lbl) {
        setCategoryError(`Tên nhóm ở dòng ${i + 1} không được để trống.`);
        return;
      }
      const key = lbl.toUpperCase();
      if (seenLabels.has(key)) {
        setCategoryError(`Tên nhóm "${lbl}" bị trùng lặp.`);
        return;
      }
      seenLabels.add(key);
      cleaned.push({
        id: c.id,
        label: lbl,
        color: normalizeColorHex(c.color, '#1c9ee8')
      });
    }
    if (!cleaned.length) {
      setCategoryError('Cần có ít nhất 1 nhóm triển khai.');
      return;
    }

    const validIds = new Set(cleaned.map((c) => c.id));
    const fallbackId = cleaned[0].id;
    let movedCount = 0;
    tkState.categories = cleaned;
    tkState.items = tkState.items.map((it) => {
      if (!validIds.has(it.category)) {
        movedCount++;
        return { ...it, category: fallbackId, updatedAt: Date.now() };
      }
      return it;
    });
    if (tkState.activeCategory !== 'all' && !validIds.has(tkState.activeCategory)) {
      tkState.activeCategory = 'all';
    }

    renderAll();
    const ok = await saveMasterToFirebase();
    closeCategoryModal();
    const extra = movedCount > 0 ? ` (đã chuyển ${movedCount} mục sang nhóm "${cleaned[0].label}")` : '';
    showTkToast(
      ok
        ? `Đã lưu danh sách nhóm triển khai lên Firebase${extra}!`
        : `Đã lưu nhóm tạm trên máy${extra}.`,
      ok ? 'success' : 'info'
    );
  }

  // ---------------- PIN MODAL ----------------
  function setPinError(msg) {
    const el = document.getElementById('tkPinError');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  function openPinModal(mode) {
    tkState.pinModalMode = mode === 'change' ? 'change' : 'unlock';
    const modal = document.getElementById('tkPinModal');
    if (!modal) return;
    const titleEl = document.getElementById('tkPinModalTitle');
    const hintEl = document.getElementById('tkPinModalHint');
    const wrapCurrent = document.getElementById('tkPinCurrentWrap');
    const wrapNew = document.getElementById('tkPinNewWrap');
    const submitBtn = document.getElementById('tkBtnPinSubmit');

    document.getElementById('tkInputPinCurrent').value = '';
    document.getElementById('tkInputPinNew').value = '';
    setPinError('');

    if (tkState.pinModalMode === 'change') {
      titleEl.textContent = 'Đổi Mã PIN Quản Trị';
      hintEl.textContent = 'Nhập mã PIN hiện tại và mã PIN mới (tối thiểu 4 ký tự). Mã PIN mới sẽ tự đồng bộ lên Firebase.';
      wrapCurrent.style.display = 'flex';
      wrapNew.style.display = 'flex';
      submitBtn.textContent = 'Lưu mã PIN mới';
    } else {
      titleEl.textContent = 'Mở Khóa Quản Trị Admin';
      hintEl.textContent = 'Nhập mã PIN quản trị để thêm, sửa, xóa hoặc ghim các mục triển khai.';
      wrapCurrent.style.display = 'flex';
      wrapNew.style.display = 'none';
      submitBtn.textContent = 'Mở khóa Admin';
    }

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      const inp = document.getElementById('tkInputPinCurrent');
      if (inp) inp.focus();
    }, 50);
  }

  function closePinModal() {
    const modal = document.getElementById('tkPinModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitPinModal() {
    const currentVal = String(document.getElementById('tkInputPinCurrent').value || '').trim();
    if (!currentVal) {
      setPinError('Vui lòng nhập mã PIN.');
      return;
    }
    if (hashPin(currentVal) !== getActivePinHash()) {
      setPinError('Mã PIN chưa chính xác. Vui lòng thử lại.');
      return;
    }

    if (tkState.pinModalMode === 'change') {
      const newVal = String(document.getElementById('tkInputPinNew').value || '').trim();
      if (newVal.length < 4) {
        setPinError('Mã PIN mới cần tối thiểu 4 ký tự.');
        return;
      }
      tkState.adminPinHash = hashPin(newVal);
      const ok = await saveMasterToFirebase();
      closePinModal();
      showTkToast(ok ? 'Đã đổi mã PIN quản trị và đồng bộ Firebase!' : 'Đã đổi mã PIN (lưu tạm trên máy).', ok ? 'success' : 'info');
      return;
    }

    closePinModal();
    setAdminSessionState(true);
    showTkToast('Đã mở khóa chế độ Quản trị Admin!', 'success');
  }

  // ---------------- EVENT BINDING ----------------
  function bindEvents() {
    const btnAdmin = document.getElementById('tkBtnToggleAdmin');
    if (btnAdmin) {
      btnAdmin.addEventListener('click', () => {
        if (tkState.isAdmin) {
          setAdminSessionState(false);
          showTkToast('Đã khóa chế độ Quản trị (về chế độ Xem).', 'info');
        } else {
          openPinModal('unlock');
        }
      });
    }

    const btnAddTop = document.getElementById('tkBtnAddTop');
    if (btnAddTop) btnAddTop.addEventListener('click', () => openEditorModal(null));

    const btnManageCatsStrip = document.getElementById('tkBtnManageCatsStrip');
    if (btnManageCatsStrip) btnManageCatsStrip.addEventListener('click', openCategoryModal);

    const btnChangePin = document.getElementById('tkBtnChangePin');
    if (btnChangePin) btnChangePin.addEventListener('click', () => openPinModal('change'));

    const btnLockStrip = document.getElementById('tkBtnLockStrip');
    if (btnLockStrip) {
      btnLockStrip.addEventListener('click', () => {
        setAdminSessionState(false);
        showTkToast('Đã khóa chế độ Quản trị.', 'info');
      });
    }

    const hiddenToggle = document.getElementById('tkToggleShowHidden');
    if (hiddenToggle) {
      hiddenToggle.addEventListener('change', () => {
        tkState.showHiddenInAdmin = hiddenToggle.checked;
        renderFilterPills();
        renderCardsGrid();
      });
    }

    const searchInput = document.getElementById('tkSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        tkState.searchQuery = searchInput.value || '';
        renderCardsGrid();
      });
    }

    // Editor modal controls
    const btnAddLink = document.getElementById('tkBtnAddLinkRow');
    if (btnAddLink) btnAddLink.addEventListener('click', () => addLinkRowToEditor('', ''));

    const fileInput = document.getElementById('tkInputImageFile');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        const run = (async () => {
          try {
            setEditorError('');
            tkState.editingImageDataUrl = await compressImageFileToDataUrl(file);
            tkState.editingImageRemoved = false;
            renderEditorImagePreview();
          } catch (err) {
            setEditorError(err && err.message ? err.message : 'Không xử lý được ảnh.');
          }
        })();
        tkImageProcessingPromise = run;
        await run;
        if (tkImageProcessingPromise === run) tkImageProcessingPromise = null;
      });
    }

    // Hỗ trợ dán trực tiếp ảnh chụp màn hình (Ctrl+V / Cmd+V) khi đang mở modal thêm/sửa
    document.addEventListener('paste', async (e) => {
      const editorModal = document.getElementById('tkEditorModal');
      if (!editorModal || !editorModal.classList.contains('is-open')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            const run = (async () => {
              try {
                tkState.editingImageDataUrl = await compressImageFileToDataUrl(file);
                tkState.editingImageRemoved = false;
                renderEditorImagePreview();
                showTkToast('Đã dán ảnh nét cao!', 'success');
              } catch (err) {
                setEditorError('Không thể xử lý ảnh vừa dán.');
              }
            })();
            tkImageProcessingPromise = run;
            await run;
            if (tkImageProcessingPromise === run) tkImageProcessingPromise = null;
          }
          break;
        }
      }
    });

    const btnSaveEditor = document.getElementById('tkBtnSaveEditor');
    if (btnSaveEditor) btnSaveEditor.addEventListener('click', submitEditorModal);
    const btnCloseEditor = document.getElementById('tkBtnCloseEditor');
    if (btnCloseEditor) btnCloseEditor.addEventListener('click', closeEditorModal);
    const btnCancelEditor = document.getElementById('tkBtnCancelEditor');
    if (btnCancelEditor) btnCancelEditor.addEventListener('click', closeEditorModal);
    const editorModal = document.getElementById('tkEditorModal');
    if (editorModal) {
      editorModal.addEventListener('click', (e) => {
        if (e.target === editorModal) closeEditorModal();
      });
    }

    // Detail modal controls
    const btnCloseDetail = document.getElementById('tkBtnCloseDetail');
    if (btnCloseDetail) btnCloseDetail.addEventListener('click', closeDetailModal);
    const btnDoneDetail = document.getElementById('tkBtnDoneDetail');
    if (btnDoneDetail) btnDoneDetail.addEventListener('click', closeDetailModal);
    const btnDetailCopyZalo = document.getElementById('tkBtnDetailCopyZalo');
    if (btnDetailCopyZalo) {
      btnDetailCopyZalo.addEventListener('click', () => {
        const it = tkState.items.find((x) => x.id === tkState.detailId);
        if (it) copyTextToClipboard(formatZaloShareText(it), 'Đã copy nội dung triển khai để dán vào Zalo!');
      });
    }
    const detailModal = document.getElementById('tkDetailModal');
    if (detailModal) {
      detailModal.addEventListener('click', (e) => {
        if (e.target === detailModal) closeDetailModal();
      });
    }

    // PIN modal controls
    const btnPinSubmit = document.getElementById('tkBtnPinSubmit');
    if (btnPinSubmit) btnPinSubmit.addEventListener('click', submitPinModal);
    const btnPinClose = document.getElementById('tkBtnClosePin');
    if (btnPinClose) btnPinClose.addEventListener('click', closePinModal);
    const btnPinCancel = document.getElementById('tkBtnCancelPin');
    if (btnPinCancel) btnPinCancel.addEventListener('click', closePinModal);
    const pinModal = document.getElementById('tkPinModal');
    if (pinModal) {
      pinModal.addEventListener('click', (e) => {
        if (e.target === pinModal) closePinModal();
      });
    }
    ['tkInputPinCurrent', 'tkInputPinNew'].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) {
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            submitPinModal();
          }
        });
      }
    });

    // Lightbox controls
    const lbModal = document.getElementById('tkLightboxModal');
    const lbImg = document.getElementById('tkLightboxImg');
    const lbBtnBack = document.getElementById('tkLightboxBack');
    const lbBtnIn = document.getElementById('tkLightboxZoomIn');
    const lbBtnOut = document.getElementById('tkLightboxZoomOut');
    const lbBtnFit = document.getElementById('tkLightboxZoomFit');
    const lbBtnDl = document.getElementById('tkLightboxDownload');
    const lbBtnClose = document.getElementById('tkLightboxClose');

    if (lbBtnBack) lbBtnBack.addEventListener('click', closeLightbox);
    if (lbBtnIn) lbBtnIn.addEventListener('click', () => stepLightboxZoom(1));
    if (lbBtnOut) lbBtnOut.addEventListener('click', () => stepLightboxZoom(-1));
    if (lbBtnFit) lbBtnFit.addEventListener('click', () => { tkLightboxState.zoom = 1; applyLightboxZoom(); });
    if (lbBtnDl) lbBtnDl.addEventListener('click', () => downloadImageDataUrl(tkLightboxState.dataUrl, tkLightboxState.title));
    if (lbBtnClose) lbBtnClose.addEventListener('click', closeLightbox);
    if (lbImg) {
      lbImg.addEventListener('click', () => {
        tkLightboxState.zoom = tkLightboxState.zoom > 1 ? 1 : 2;
        applyLightboxZoom();
      });
    }
    if (lbModal) {
      lbModal.addEventListener('click', (e) => {
        if (e.target === lbModal || e.target.id === 'tkLightboxStage') closeLightbox();
      });
    }

    // Category manager modal controls
    const catModal = document.getElementById('tkCategoryModal');
    const btnCloseCat = document.getElementById('tkBtnCloseCat');
    const btnCancelCat = document.getElementById('tkBtnCancelCat');
    const btnSaveCat = document.getElementById('tkBtnSaveCat');
    const btnAddNewCat = document.getElementById('tkBtnAddNewCat');
    const inpNewCat = document.getElementById('tkInputNewCatName');

    if (btnAddNewCat) btnAddNewCat.addEventListener('click', addDraftCategoryFromInput);
    if (inpNewCat) {
      inpNewCat.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          addDraftCategoryFromInput();
        }
      });
    }
    if (btnSaveCat) btnSaveCat.addEventListener('click', saveCategoryModalChanges);
    if (btnCloseCat) btnCloseCat.addEventListener('click', closeCategoryModal);
    if (btnCancelCat) btnCancelCat.addEventListener('click', closeCategoryModal);
    if (catModal) {
      catModal.addEventListener('click', (e) => {
        if (e.target === catModal) closeCategoryModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (lbModal && lbModal.classList.contains('is-open')) closeLightbox();
      else if (catModal && catModal.classList.contains('is-open')) closeCategoryModal();
      else if (pinModal && pinModal.classList.contains('is-open')) closePinModal();
      else if (editorModal && editorModal.classList.contains('is-open')) closeEditorModal();
      else if (detailModal && detailModal.classList.contains('is-open')) closeDetailModal();
    });
  }

  function initTrienKhaiModule() {
    if (tkInitialized) return;
    if (!document.getElementById('sectionTrienKhai')) return;
    tkInitialized = true;

    loadAdminSessionState();
    const cached = readLocalCache();
    if (cached) {
      tkState.categories = cached.categories || normalizeCategoryList(null);
      tkState.items = cached.items;
      tkState.adminPinHash = cached.adminPinHash;
    }

    bindEvents();
    renderAll();
  }

  function onOpen() {
    initTrienKhaiModule();
    startRealtimeSync();
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTrienKhaiModule);
  } else {
    initTrienKhaiModule();
  }

  window.TrienKhaiModule = {
    onOpen,
    openEditorModal,
    openCategoryModal,
    openPinModal,
    openLightbox,
    splitDataUrlIntoChunks,
    compressImageFileToDataUrl,
    getState: () => ({
      count: tkState.items.length,
      categories: getCategoryList().map((c) => ({ ...c })),
      isAdmin: tkState.isAdmin,
      syncState: tkState.syncState,
      items: tkState.items.slice()
    })
  };
})();
