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
  const TK_PDF_DOC_PREFIX = 'trienkhai_pdf_';
  const TK_IMG_CHUNK_SIZE = 680000;
  const TK_IMG_MAX_TOTAL_LEN = 2600000;
  const TK_IMG_MAX_EDGE = 2600;
  const TK_PDF_MAX_PAGES = 20;
  const TK_PDFJS_URLS = [
    {
      lib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
      worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
    },
    {
      lib: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
      worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
    }
  ];
  const TK_CACHE_KEY = 'PHANCA_TRIENKHAI_CACHE_V1';
  const TK_ADMIN_SESSION_KEY = 'PHANCA_TRIENKHAI_ADMIN_UNLOCKED_V1';
  const TK_ACTIVE_CAT_SESSION_KEY = 'PHANCA_TRIENKHAI_ACTIVE_CAT_V1';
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
    editingImages: [], // [{ id, docKey, updatedAt, dataUrl, isNew }]
    editingPdfs: [], // [{ id, name, sizeKb, docKey, updatedAt, dataUrl, isNew }]
    detailId: null,
    detailImgIndex: 0,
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

  const tkImageCache = new Map(); // docKey_updatedAt -> dataUrl
  const tkImageFetching = new Set();
  const tkPdfCache = new Map(); // docKey_updatedAt -> dataUrl
  const tkCardImgIndexMap = new Map(); // itemId -> active preview index on card
  let tkPdfJsLoadPromise = null;
  let tkSwipeSuppressClickUntil = 0;
  const tkLightboxState = {
    open: false,
    images: [], // [{ dataUrl, label }]
    index: 0,
    title: '',
    zoom: 1 // 1 = fit, 1.5, 2, 2.5, 3
  };
  let tkDb = null;
  let tkUnsubscribe = null;
  let tkInitialized = false;
  let tkSaving = false;
  let tkImageProcessingPromise = null;

  function isSwipeClickSuppressed() {
    return Date.now() < tkSwipeSuppressClickUntil;
  }

  function triggerSwipeSlideAnim(el, dir) {
    if (!el || !dir) return;
    el.classList.remove('tk-swipe-in-left', 'tk-swipe-in-right');
    void el.offsetWidth;
    el.classList.add(dir > 0 ? 'tk-swipe-in-left' : 'tk-swipe-in-right');
    setTimeout(() => {
      el.classList.remove('tk-swipe-in-left', 'tk-swipe-in-right');
    }, 260);
  }

  function attachHorizontalSwipe(containerEl, opts) {
    if (!containerEl || containerEl.dataset.tkSwipeBound === '1') return;
    containerEl.dataset.tkSwipeBound = '1';

    let tracking = false;
    let axis = null; // null | 'x' | 'y'
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastDx = 0;
    let activeTarget = null;

    function resetTargetTransform(animate) {
      if (!activeTarget) return;
      if (animate) {
        activeTarget.style.transition = 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)';
        activeTarget.style.transform = 'translate3d(0, 0, 0)';
        const elRef = activeTarget;
        setTimeout(() => {
          elRef.style.transition = '';
          elRef.style.transform = '';
        }, 210);
      } else {
        activeTarget.style.transition = '';
        activeTarget.style.transform = '';
      }
    }

    containerEl.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) {
        tracking = false;
        return;
      }
      if (typeof opts.canSwipe === 'function' && !opts.canSwipe(e)) {
        tracking = false;
        return;
      }
      const t = e.touches[0];
      tracking = true;
      axis = null;
      startX = t.clientX;
      startY = t.clientY;
      startTime = Date.now();
      lastDx = 0;
      activeTarget = typeof opts.getTargetEl === 'function' ? opts.getTargetEl(e) : null;
    }, { passive: true });

    containerEl.addEventListener('touchmove', (e) => {
      if (!tracking) return;
      if (!e.touches || e.touches.length !== 1) {
        tracking = false;
        resetTargetTransform(true);
        activeTarget = null;
        return;
      }
      const t = e.touches[0];
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;

      if (axis === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.12) {
          axis = 'x';
        } else {
          axis = 'y';
          tracking = false;
          return;
        }
      }

      if (axis === 'x') {
        if (e.cancelable) e.preventDefault();
        lastDx = dx;
        if (activeTarget) {
          const canPrev = typeof opts.canGoPrev === 'function' ? opts.canGoPrev() : true;
          const canNext = typeof opts.canGoNext === 'function' ? opts.canGoNext() : true;
          let visualDx = dx;
          if ((dx > 0 && !canPrev) || (dx < 0 && !canNext)) {
            visualDx = Math.round(dx * 0.28);
          }
          activeTarget.style.transition = 'none';
          activeTarget.style.transform = `translate3d(${visualDx}px, 0, 0)`;
        }
      }
    }, { passive: false });

    function finishSwipe(cancelled) {
      if (!tracking && axis !== 'x') {
        activeTarget = null;
        return;
      }
      const wasHorizontal = axis === 'x';
      const dx = lastDx;
      const elapsed = Date.now() - startTime;
      tracking = false;
      axis = null;

      if (!wasHorizontal) {
        activeTarget = null;
        return;
      }

      tkSwipeSuppressClickUntil = Date.now() + 220;
      const passedThreshold = !cancelled && (Math.abs(dx) >= 40 || (Math.abs(dx) >= 22 && elapsed < 260));
      const canPrev = typeof opts.canGoPrev === 'function' ? opts.canGoPrev() : true;
      const canNext = typeof opts.canGoNext === 'function' ? opts.canGoNext() : true;

      if (passedThreshold && dx < 0 && canNext) {
        resetTargetTransform(false);
        activeTarget = null;
        if (typeof opts.onSwipeNext === 'function') opts.onSwipeNext();
      } else if (passedThreshold && dx > 0 && canPrev) {
        resetTargetTransform(false);
        activeTarget = null;
        if (typeof opts.onSwipePrev === 'function') opts.onSwipePrev();
      } else {
        resetTargetTransform(true);
        activeTarget = null;
      }
    }

    containerEl.addEventListener('touchend', () => finishSwipe(false), { passive: true });
    containerEl.addEventListener('touchcancel', () => finishSwipe(true), { passive: true });
  }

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
    let images = [];
    if (Array.isArray(raw.images) && raw.images.length) {
      images = raw.images
        .map((im, idx) => {
          if (!im || typeof im !== 'object') return null;
          const docKey = String(im.docKey || '').trim();
          if (!docKey) return null;
          return {
            id: String(im.id || '').trim() || `img_${idx}`,
            docKey,
            updatedAt: Number(im.updatedAt) || 0
          };
        })
        .filter(Boolean);
    } else if (raw.hasImage) {
      // Tương thích ngược 100% với bài đã đăng kiểu cũ (1 ảnh dùng docKey = item.id)
      images = [{
        id: 'legacy',
        docKey: id,
        updatedAt: Number(raw.imageUpdatedAt) || 0
      }];
    }
    const pdfs = Array.isArray(raw.pdfs)
      ? raw.pdfs
          .map((pf, idx) => {
            if (!pf || typeof pf !== 'object') return null;
            const docKey = String(pf.docKey || '').trim();
            if (!docKey) return null;
            return {
              id: String(pf.id || '').trim() || `pdf_${idx}`,
              name: String(pf.name || '').trim() || 'tai-lieu.pdf',
              sizeKb: Number(pf.sizeKb) || 0,
              docKey,
              updatedAt: Number(pf.updatedAt) || 0
            };
          })
          .filter(Boolean)
      : [];
    return {
      id,
      title: String(raw.title || '').trim().toLocaleUpperCase('vi-VN'),
      category,
      periodText: String(raw.periodText || '').trim(),
      startDate: String(raw.startDate || '').trim(),
      endDate: String(raw.endDate || '').trim(),
      content: String(raw.content || '').trim(),
      links,
      pinned: Boolean(raw.pinned),
      visible: raw.visible !== false,
      images,
      pdfs,
      hasImage: images.length > 0,
      imageUpdatedAt: images.length ? (images[0].updatedAt || 0) : 0,
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now()
    };
  }

  function getItemImages(item) {
    if (!item) return [];
    if (Array.isArray(item.images) && item.images.length) return item.images;
    if (item.hasImage) return [{ id: 'legacy', docKey: item.id, updatedAt: item.imageUpdatedAt || 0 }];
    return [];
  }

  function getImageCacheKey(imgMeta) {
    if (!imgMeta) return '';
    return `${imgMeta.docKey}_${imgMeta.updatedAt || 0}`;
  }

  function genImageUid() {
    return 'img_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function genPdfUid() {
    return 'pdf_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function isPdfFile(file) {
    if (!file) return false;
    const t = String(file.type || '').toLowerCase();
    const n = String(file.name || '').toLowerCase();
    return t === 'application/pdf' || n.endsWith('.pdf');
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

  async function loadChunkedDocFromFirebase(prefix, docKey, expectedPrefix) {
    const db = getTkDb();
    if (!db) return '';
    const col = db.collection(getFirestoreCollectionName());
    const mainSnap = await col.doc(prefix + docKey).get();
    if (!mainSnap || !mainSnap.exists) return '';
    const data = mainSnap.data() || {};
    const firstPart = typeof data.dataUrl === 'string' ? data.dataUrl : '';
    if (!firstPart) return '';
    const chunkCount = Math.max(1, Number(data.chunkCount) || 1);
    let full = firstPart;
    if (chunkCount > 1) {
      const extraPromises = [];
      for (let i = 1; i < chunkCount; i++) {
        extraPromises.push(
          col.doc(`${prefix}${docKey}_c${i}`).get().then((s) => {
            const d = (s && s.exists) ? (s.data() || {}) : {};
            return typeof d.chunk === 'string' ? d.chunk : '';
          })
        );
      }
      const extraParts = await Promise.all(extraPromises);
      full = firstPart + extraParts.join('');
    }
    if (expectedPrefix && !full.startsWith(expectedPrefix)) return '';
    return full;
  }

  function loadImageDocFromFirebase(docKey) {
    return loadChunkedDocFromFirebase(TK_IMG_DOC_PREFIX, docKey, 'data:image/');
  }

  function loadPdfDocFromFirebase(docKey) {
    return loadChunkedDocFromFirebase(TK_PDF_DOC_PREFIX, docKey, 'data:application/pdf');
  }

  function fetchSingleImageIfNeeded(item, imgMeta) {
    if (!item || !imgMeta || !imgMeta.docKey) return;
    const cacheKey = getImageCacheKey(imgMeta);
    if (tkImageCache.has(cacheKey) || tkImageFetching.has(cacheKey)) return;
    if (!getTkDb()) return;

    tkImageFetching.add(cacheKey);
    loadImageDocFromFirebase(imgMeta.docKey)
      .then((dataUrl) => {
        if (dataUrl) {
          tkImageCache.set(cacheKey, dataUrl);
          updateRenderedImageNodes(item, imgMeta, dataUrl);
        }
      })
      .catch(() => { })
      .finally(() => {
        tkImageFetching.delete(cacheKey);
      });
  }

  function fetchAllItemImagesIfNeeded(item) {
    getItemImages(item).forEach((im) => fetchSingleImageIfNeeded(item, im));
  }

  function getCachedImageUrlByMeta(imgMeta) {
    if (!imgMeta || !imgMeta.docKey) return '';
    return tkImageCache.get(getImageCacheKey(imgMeta)) || '';
  }

  function buildItemLightboxEntries(item) {
    const imgs = getItemImages(item);
    return imgs.map((im, idx) => ({
      dataUrl: getCachedImageUrlByMeta(im),
      label: `Ảnh ${idx + 1}/${imgs.length}`
    })).filter((e) => Boolean(e.dataUrl));
  }

  function renderDetailGallery(item, slideDir = 0) {
    const slotEl = document.getElementById('tkDetailImgSlot');
    if (!slotEl || !item) return;
    const imgs = getItemImages(item);
    if (!imgs.length) {
      slotEl.innerHTML = '';
      return;
    }
    if (tkState.detailImgIndex < 0 || tkState.detailImgIndex >= imgs.length) {
      tkState.detailImgIndex = 0;
    }
    const curIdx = tkState.detailImgIndex;
    const curMeta = imgs[curIdx];
    const curUrl = getCachedImageUrlByMeta(curMeta);
    if (!curUrl) fetchSingleImageIfNeeded(item, curMeta);

    const navHtml = imgs.length > 1
      ? `<button type="button" class="tk-btn tk-btn-sm" data-tk-dt-prev ${curIdx === 0 ? 'disabled' : ''}>◀ Trước</button>
         <span class="tk-detail-img-counter">Ảnh ${curIdx + 1} / ${imgs.length}</span>
         <button type="button" class="tk-btn tk-btn-sm" data-tk-dt-next ${curIdx === imgs.length - 1 ? 'disabled' : ''}>Sau ▶</button>`
      : '';

    const swipeHintHtml = imgs.length > 1
      ? `<div class="tk-mobile-swipe-hint">↔ Vuốt ảnh trái / phải để lật trang</div>`
      : '';

    const thumbsHtml = imgs.length > 1
      ? `<div class="tk-detail-thumbs">
           ${imgs.map((im, i) => {
             const u = getCachedImageUrlByMeta(im);
             if (!u) fetchSingleImageIfNeeded(item, im);
             return `<button type="button" class="tk-detail-thumb${i === curIdx ? ' is-active' : ''}" data-tk-dt-idx="${i}" title="Xem ảnh ${i + 1}">
               ${u ? `<img src="${u}" alt="Ảnh ${i + 1}">` : `<span>${i + 1}</span>`}
             </button>`;
           }).join('')}
         </div>`
      : '';

    slotEl.innerHTML = `
      <div class="tk-detail-img-wrap">
        ${curUrl
          ? `<img class="tk-detail-img" src="${curUrl}" alt="${escapeHtml(item.title)} — Ảnh ${curIdx + 1}" title="Bấm để phóng to đọc rõ">`
          : `<div class="tk-card-cover-placeholder" style="height:220px;">Đang tải ảnh nét (${curIdx + 1}/${imgs.length})...</div>`}
        ${swipeHintHtml}
        <div class="tk-detail-img-bar">
          ${navHtml}
          ${curUrl ? `<button type="button" class="tk-btn tk-btn-sm tk-btn-primary" data-tk-zoom-now>🔍 Phóng to toàn màn hình</button>` : ''}
          ${curUrl ? `<button type="button" class="tk-btn tk-btn-sm" data-tk-dl-now>⬇ Tải ảnh này</button>` : ''}
        </div>
        ${thumbsHtml}
      </div>`;

    const imgEl = slotEl.querySelector('.tk-detail-img');
    const zoomBtn = slotEl.querySelector('[data-tk-zoom-now]');
    const dlBtn = slotEl.querySelector('[data-tk-dl-now]');
    const prevBtn = slotEl.querySelector('[data-tk-dt-prev]');
    const nextBtn = slotEl.querySelector('[data-tk-dt-next]');

    if (imgEl && slideDir) {
      triggerSwipeSlideAnim(imgEl, slideDir);
    }

    const activeThumb = slotEl.querySelector('.tk-detail-thumb.is-active');
    if (activeThumb && typeof activeThumb.scrollIntoView === 'function') {
      try { activeThumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) { }
    }

    const openCurLightbox = () => {
      const entries = imgs.map((im, idx) => ({
        dataUrl: getCachedImageUrlByMeta(im),
        label: `Ảnh ${idx + 1}/${imgs.length}`
      }));
      const validEntries = entries.filter((e) => e.dataUrl);
      const startPos = Math.max(0, validEntries.findIndex((e) => e.dataUrl === curUrl));
      openLightbox(validEntries, startPos, item.title);
    };

    if (imgEl && curUrl) {
      imgEl.addEventListener('click', () => {
        if (isSwipeClickSuppressed()) return;
        openCurLightbox();
      });
    }
    if (zoomBtn && curUrl) zoomBtn.addEventListener('click', openCurLightbox);
    if (dlBtn && curUrl) dlBtn.addEventListener('click', () => downloadImageDataUrl(curUrl, `${item.title}-${curIdx + 1}`));
    if (prevBtn) prevBtn.addEventListener('click', () => { tkState.detailImgIndex = Math.max(0, curIdx - 1); renderDetailGallery(item, -1); });
    if (nextBtn) nextBtn.addEventListener('click', () => { tkState.detailImgIndex = Math.min(imgs.length - 1, curIdx + 1); renderDetailGallery(item, 1); });
    slotEl.querySelectorAll('[data-tk-dt-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextI = Number(btn.getAttribute('data-tk-dt-idx')) || 0;
        const dir = nextI === curIdx ? 0 : (nextI > curIdx ? 1 : -1);
        tkState.detailImgIndex = nextI;
        renderDetailGallery(item, dir);
      });
    });
  }

  function getCardImageIndex(item) {
    const imgs = getItemImages(item);
    if (!imgs.length) return 0;
    const raw = tkCardImgIndexMap.get(item.id);
    if (typeof raw !== 'number' || raw < 0 || raw >= imgs.length) return 0;
    return raw;
  }

  function stepCardCoverImage(itemId, delta) {
    const item = tkState.items.find((x) => x.id === itemId);
    if (!item) return;
    const imgs = getItemImages(item);
    if (imgs.length <= 1) return;
    const curIdx = getCardImageIndex(item);
    const nextIdx = Math.max(0, Math.min(imgs.length - 1, curIdx + delta));
    if (nextIdx === curIdx) return;

    tkCardImgIndexMap.set(item.id, nextIdx);
    const nextMeta = imgs[nextIdx];
    const nextUrl = getCachedImageUrlByMeta(nextMeta);
    if (!nextUrl) fetchSingleImageIfNeeded(item, nextMeta);

    const cardEl = document.querySelector(`[data-trienkhai-item="${item.id}"]`);
    if (!cardEl) return;
    const coverEl = cardEl.querySelector('.tk-card-cover');
    if (coverEl) {
      coverEl.setAttribute('data-tk-zoom-idx', String(nextIdx));
      coverEl.setAttribute('data-tk-cover-key', nextMeta.docKey);
      const pillTxt = `🖼️ ${nextIdx + 1}/${imgs.length} • Bấm xem`;
      coverEl.innerHTML = nextUrl
        ? `<img src="${nextUrl}" alt="${escapeHtml(item.title)}" loading="lazy"><span class="tk-cover-zoom-pill">${pillTxt}</span>`
        : `<div class="tk-card-cover-placeholder">Đang tải ảnh ${nextIdx + 1}/${imgs.length}...</div>`;
      const newImg = coverEl.querySelector('img');
      if (newImg) triggerSwipeSlideAnim(newImg, delta);
    }

    cardEl.querySelectorAll('.tk-card-mini-thumb').forEach((btn) => {
      const bIdx = Number(btn.getAttribute('data-tk-zoom-idx'));
      btn.classList.toggle('is-active', bIdx === nextIdx);
    });
  }

  function updateRenderedImageNodes(item, imgMeta, dataUrl) {
    const imgs = getItemImages(item);
    const total = imgs.length;
    const curIdx = getCardImageIndex(item);
    const pillTxt = total > 1 ? `🖼️ ${curIdx + 1}/${total} • Bấm xem` : '🔍 Phóng to';

    document.querySelectorAll(`[data-tk-cover-key="${imgMeta.docKey}"]`).forEach((slot) => {
      slot.innerHTML = `<img src="${dataUrl}" alt="${escapeHtml(item.title)}" loading="lazy"><span class="tk-cover-zoom-pill">${pillTxt}</span>`;
    });
    document.querySelectorAll(`[data-tk-thumb-key="${imgMeta.docKey}"]`).forEach((slot) => {
      slot.innerHTML = `<img src="${dataUrl}" alt="Ảnh nhỏ" loading="lazy">`;
    });

    if (tkState.detailId === item.id) {
      renderDetailGallery(item);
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

  async function saveChunkedDocToFirebase(prefix, cacheMap, docKey, dataUrl, updatedAt) {
    const cacheKey = `${docKey}_${updatedAt}`;
    if (cacheMap) cacheMap.set(cacheKey, dataUrl);
    const db = getTkDb();
    if (!db) return false;
    try {
      const col = db.collection(getFirestoreCollectionName());
      const mainRef = col.doc(prefix + docKey);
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
          itemId: docKey,
          chunkCount: chunks.length,
          dataUrl: chunks[0],
          updatedAt
        })
      ];
      for (let i = 1; i < chunks.length; i++) {
        writes.push(
          col.doc(`${prefix}${docKey}_c${i}`).set({
            itemId: docKey,
            index: i,
            chunk: chunks[i],
            updatedAt
          })
        );
      }
      for (let i = chunks.length; i < prevChunkCount; i++) {
        writes.push(col.doc(`${prefix}${docKey}_c${i}`).delete().catch(() => { }));
      }
      await Promise.all(writes);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function deleteChunkedDocFromFirebase(prefix, docKey) {
    const db = getTkDb();
    if (!db) return;
    try {
      const col = db.collection(getFirestoreCollectionName());
      const mainRef = col.doc(prefix + docKey);
      let chunkCount = 1;
      try {
        const snap = await mainRef.get();
        if (snap && snap.exists) {
          chunkCount = Math.max(1, Number((snap.data() || {}).chunkCount) || 1);
        }
      } catch (e) { }
      const dels = [mainRef.delete().catch(() => { })];
      for (let i = 1; i < chunkCount; i++) {
        dels.push(col.doc(`${prefix}${docKey}_c${i}`).delete().catch(() => { }));
      }
      await Promise.all(dels);
    } catch (e) { }
  }

  function saveImageDocToFirebase(docKey, dataUrl, imageUpdatedAt) {
    return saveChunkedDocToFirebase(TK_IMG_DOC_PREFIX, tkImageCache, docKey, dataUrl, imageUpdatedAt);
  }

  function deleteImageDocFromFirebase(docKey) {
    return deleteChunkedDocFromFirebase(TK_IMG_DOC_PREFIX, docKey);
  }

  function savePdfDocToFirebase(docKey, dataUrl, updatedAt) {
    return saveChunkedDocToFirebase(TK_PDF_DOC_PREFIX, tkPdfCache, docKey, dataUrl, updatedAt);
  }

  function deletePdfDocFromFirebase(docKey) {
    return deleteChunkedDocFromFirebase(TK_PDF_DOC_PREFIX, docKey);
  }

  function dataUrlToBlob(dataUrl, fallbackMime) {
    try {
      const parts = String(dataUrl || '').split(',');
      if (parts.length < 2) return null;
      const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
      const mime = (mimeMatch && mimeMatch[1]) || fallbackMime || 'application/octet-stream';
      const bin = atob(parts[1]);
      const len = bin.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    } catch (e) {
      return null;
    }
  }

  async function downloadStoredPdf(pdfMeta) {
    if (!pdfMeta || !pdfMeta.docKey) return;
    const cacheKey = `${pdfMeta.docKey}_${pdfMeta.updatedAt || 0}`;
    let dataUrl = tkPdfCache.get(cacheKey) || '';
    if (!dataUrl) {
      showTkToast(`Đang tải file ${pdfMeta.name}...`, 'info');
      try {
        dataUrl = await loadPdfDocFromFirebase(pdfMeta.docKey);
        if (dataUrl) tkPdfCache.set(cacheKey, dataUrl);
      } catch (e) { }
    }
    if (!dataUrl) {
      showTkToast('Không tải được file PDF gốc (vui lòng kiểm tra mạng).', 'error');
      return;
    }
    const blob = dataUrlToBlob(dataUrl, 'application/pdf');
    const hrefUrl = blob ? URL.createObjectURL(blob) : dataUrl;
    const a = document.createElement('a');
    a.href = hrefUrl;
    a.download = pdfMeta.name || 'tai-lieu.pdf';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
      if (blob) {
        try { URL.revokeObjectURL(hrefUrl); } catch (e) { }
      }
    }, 30000);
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
        btnAdmin.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" stroke="currentColor" stroke-width="2.2"/><path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg><span>Admin</span>`;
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
        try { sessionStorage.setItem(TK_ACTIVE_CAT_SESSION_KEY, tkState.activeCategory); } catch (e) { }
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
      const imgs = getItemImages(item);
      if (imgs.length) fetchAllItemImagesIfNeeded(item);
      const cardImgIdx = getCardImageIndex(item);
      const curMeta = imgs[cardImgIdx] || imgs[0] || null;
      const curUrl = curMeta ? getCachedImageUrlByMeta(curMeta) : '';
      const pillTxt = imgs.length > 1 ? `🖼️ ${cardImgIdx + 1}/${imgs.length} • Bấm xem` : '🔍 Phóng to';

      const miniStripHtml = imgs.length > 1
        ? `<div class="tk-card-mini-strip">
             ${imgs.slice(0, 4).map((im, idx) => {
               const u = getCachedImageUrlByMeta(im);
               return `<button type="button" class="tk-card-mini-thumb${idx === cardImgIdx ? ' is-active' : ''}" data-tk-zoom-card="${escapeHtml(item.id)}" data-tk-zoom-idx="${idx}" data-tk-thumb-key="${escapeHtml(im.docKey)}" title="Xem ảnh ${idx + 1}/${imgs.length}">
                 ${u ? `<img src="${u}" alt="Ảnh ${idx + 1}" loading="lazy">` : `<span>${idx + 1}</span>`}
               </button>`;
             }).join('')}
             ${imgs.length > 4 ? `<button type="button" class="tk-card-mini-more" data-tk-zoom-card="${escapeHtml(item.id)}" data-tk-zoom-idx="4">+${imgs.length - 4}</button>` : ''}
           </div>`
        : '';

      const coverHtml = curMeta
        ? `<div class="tk-card-cover${imgs.length > 1 ? ' is-swipeable' : ''}" data-tk-zoom-card="${escapeHtml(item.id)}" data-tk-zoom-idx="${cardImgIdx}" data-tk-cover-key="${escapeHtml(curMeta.docKey)}" title="${imgs.length > 1 ? 'Vuốt trái/phải đổi ảnh • Bấm để phóng to' : 'Bấm để phóng to ảnh đọc rõ'}">
             ${curUrl
               ? `<img src="${curUrl}" alt="${escapeHtml(item.title)}" loading="lazy"><span class="tk-cover-zoom-pill">${pillTxt}</span>`
               : `<div class="tk-card-cover-placeholder">Đang tải ảnh nét...</div>`}
           </div>${miniStripHtml}`
        : '';

      const pdfChipsHtml = (item.pdfs && item.pdfs.length)
        ? item.pdfs.map((pf) => `
            <button type="button" class="tk-link-chip tk-pdf-chip" data-tk-dl-pdf-item="${escapeHtml(item.id)}" data-tk-dl-pdf-key="${escapeHtml(pf.docKey)}" title="Tải file PDF gốc (${pf.sizeKb || 0} KB)">
              <span>📄 ${escapeHtml(pf.name)}</span>
            </button>`).join('')
        : '';

      const linksHtml = ((item.links && item.links.length) || pdfChipsHtml)
        ? `<div class="tk-card-links">
             ${pdfChipsHtml}
             ${(item.links || []).map((l) => `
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
        if (isSwipeClickSuppressed()) return;
        const id = el.getAttribute('data-tk-zoom-card');
        const idx = Number(el.getAttribute('data-tk-zoom-idx')) || 0;
        const it = tkState.items.find((x) => x.id === id);
        if (!it) return;
        const imgs = getItemImages(it);
        const targetMeta = imgs[idx] || imgs[0];
        const targetUrl = targetMeta ? getCachedImageUrlByMeta(targetMeta) : '';
        const entries = buildItemLightboxEntries(it);
        if (entries.length && targetUrl) {
          const startPos = Math.max(0, entries.findIndex((e) => e.dataUrl === targetUrl));
          openLightbox(entries, startPos, it.title);
        } else {
          tkState.detailImgIndex = idx;
          openDetailModal(id);
        }
      });
    });
    host.querySelectorAll('.tk-card-cover.is-swipeable').forEach((coverEl) => {
      const itemId = coverEl.getAttribute('data-tk-zoom-card');
      attachHorizontalSwipe(coverEl, {
        getTargetEl: () => coverEl.querySelector('img'),
        canSwipe: () => {
          const it = tkState.items.find((x) => x.id === itemId);
          return Boolean(it && getItemImages(it).length > 1);
        },
        canGoPrev: () => {
          const it = tkState.items.find((x) => x.id === itemId);
          return Boolean(it && getCardImageIndex(it) > 0);
        },
        canGoNext: () => {
          const it = tkState.items.find((x) => x.id === itemId);
          return Boolean(it && getCardImageIndex(it) < getItemImages(it).length - 1);
        },
        onSwipePrev: () => stepCardCoverImage(itemId, -1),
        onSwipeNext: () => stepCardCoverImage(itemId, 1)
      });
    });
    host.querySelectorAll('[data-tk-copy-zalo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = tkState.items.find((x) => x.id === btn.getAttribute('data-tk-copy-zalo'));
        if (it) copyTextToClipboard(formatZaloShareText(it), 'Đã copy nội dung triển khai để dán vào Zalo!');
      });
    });
    host.querySelectorAll('[data-tk-dl-pdf-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const itemId = btn.getAttribute('data-tk-dl-pdf-item');
        const docKey = btn.getAttribute('data-tk-dl-pdf-key');
        const it = tkState.items.find((x) => x.id === itemId);
        const pf = it && Array.isArray(it.pdfs) ? it.pdfs.find((p) => p.docKey === docKey) : null;
        if (pf) downloadStoredPdf(pf);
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
    const imgs = getItemImages(it);
    const pdfs = Array.isArray(it.pdfs) ? it.pdfs : [];
    tkState.items = tkState.items.filter((x) => x.id !== id);
    renderAll();
    const ok = await saveMasterToFirebase();
    if (imgs.length) {
      imgs.forEach((im) => deleteImageDocFromFirebase(im.docKey));
    }
    if (pdfs.length) {
      pdfs.forEach((pf) => deletePdfDocFromFirebase(pf.docKey));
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

  // ---------------- ĐỌC FILE .PDF TRỰC TIẾP TRÊN TRÌNH DUYỆT (PDF.JS) ----------------
  function loadExternalScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Không tải được thư viện đọc PDF: ' + src));
      document.head.appendChild(s);
    });
  }

  async function ensurePdfJsLoaded() {
    if (typeof window !== 'undefined' && window.pdfjsLib) return window.pdfjsLib;
    if (tkPdfJsLoadPromise) return tkPdfJsLoadPromise;
    tkPdfJsLoadPromise = (async () => {
      let lastErr = null;
      for (let i = 0; i < TK_PDFJS_URLS.length; i++) {
        const cfg = TK_PDFJS_URLS[i];
        try {
          await loadExternalScript(cfg.lib);
          if (window.pdfjsLib) {
            if (window.pdfjsLib.GlobalWorkerOptions) {
              window.pdfjsLib.GlobalWorkerOptions.workerSrc = cfg.worker;
            }
            return window.pdfjsLib;
          }
        } catch (err) {
          lastErr = err;
        }
      }
      tkPdfJsLoadPromise = null;
      throw lastErr || new Error('Không thể nạp thư viện đọc PDF. Vui lòng kiểm tra kết nối mạng.');
    })();
    return tkPdfJsLoadPromise;
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onerror = () => reject(new Error('Không đọc được tệp.'));
      r.onload = () => resolve(String(r.result || ''));
      r.readAsDataURL(file);
    });
  }

  function setPdfProgressText(msg) {
    const el = document.getElementById('tkPdfProgress');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.classList.add('is-visible');
    } else {
      el.textContent = '';
      el.classList.remove('is-visible');
    }
  }

  function encodePdfCanvasCrisp(canvas) {
    // Ưu tiên WebP nét cao (nhẹ, giữ nét chữ bảng PDF cực rõ), fallback PNG / JPEG
    let probeWebp = '';
    try { probeWebp = canvas.toDataURL('image/webp', 0.93); } catch (e) { }
    if (probeWebp && probeWebp.startsWith('data:image/webp')) {
      if (probeWebp.length <= TK_IMG_MAX_TOTAL_LEN) return probeWebp;
      let q = 0.86;
      let out = canvas.toDataURL('image/webp', q);
      while (out.length > TK_IMG_MAX_TOTAL_LEN && q > 0.72) {
        q = Math.round((q - 0.06) * 100) / 100;
        out = canvas.toDataURL('image/webp', q);
      }
      return out;
    }
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= TK_IMG_MAX_TOTAL_LEN) return pngUrl;
    return canvas.toDataURL('image/jpeg', 0.92);
  }

  async function renderPdfFileToPages(pdfFile, onProgress) {
    const pdfjsLib = await ensurePdfJsLoaded();
    const arrayBuffer = await pdfFile.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    let pdfDoc = null;
    try {
      pdfDoc = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    } catch (workerErr) {
      // Fallback không dùng web worker nếu trình duyệt/Zalo chặn cross-origin worker
      pdfDoc = await pdfjsLib.getDocument({ data: bytes.slice(0), disableWorker: true }).promise;
    }

    const totalNum = pdfDoc.numPages || 0;
    const renderCount = Math.min(totalNum, TK_PDF_MAX_PAGES);
    const pageDataUrls = [];

    for (let pageNum = 1; pageNum <= renderCount; pageNum++) {
      if (typeof onProgress === 'function') onProgress(pageNum, renderCount, totalNum);
      const page = await pdfDoc.getPage(pageNum);
      const vp1 = page.getViewport({ scale: 1 });
      const maxDim = Math.max(vp1.width || 600, vp1.height || 800);
      const scale = Math.min(2.8, Math.max(1.6, 2000 / maxDim));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      pageDataUrls.push(encodePdfCanvasCrisp(canvas));
      if (typeof page.cleanup === 'function') {
        try { page.cleanup(); } catch (e) { }
      }
    }

    // Lưu kèm file PDF gốc nếu dung lượng <= 2.6MB (để nhân viên bấm tải file PDF gốc nếu cần)
    let rawPdfDataUrl = '';
    try {
      let raw = await readFileAsDataUrl(pdfFile);
      const b64Idx = raw.indexOf(';base64,');
      if (b64Idx !== -1 && !raw.startsWith('data:application/pdf')) {
        raw = 'data:application/pdf' + raw.slice(b64Idx);
      }
      if (raw.startsWith('data:application/pdf;base64,') && raw.length <= TK_IMG_MAX_TOTAL_LEN) {
        rawPdfDataUrl = raw;
      }
    } catch (e) { }

    return {
      pageDataUrls,
      totalNum,
      renderedNum: renderCount,
      rawPdfDataUrl,
      sizeKb: Math.max(1, Math.round((pdfFile.size || 0) / 1024))
    };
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
    const list = tkState.editingImages || [];
    const pdfList = tkState.editingPdfs || [];
    if (!list.length && !pdfList.length) {
      wrap.innerHTML = '';
      return;
    }

    const pdfBarHtml = pdfList.length
      ? `<div class="tk-pdf-edit-list">
           ${pdfList.map((pf, idx) => `
             <span class="tk-pdf-edit-chip">
               <span>📄 ${escapeHtml(pf.name)}${pf.sizeKb ? ` (${pf.sizeKb} KB)` : ''}</span>
               <button type="button" class="tk-pdf-edit-rm" data-ed-pdf-rm="${idx}" title="Gỡ file PDF gốc">&times;</button>
             </span>`).join('')}
         </div>`
      : '';

    const headHtml = list.length
      ? `<div class="tk-img-multi-head">
           <span class="tk-img-meta-line">Đã chọn ${list.length} ảnh (Ảnh 1 làm ảnh bìa)</span>
           ${list.length > 1 ? `<button type="button" class="tk-btn tk-btn-sm tk-btn-danger" id="tkBtnClearAllImgs">Xóa hết ảnh</button>` : ''}
         </div>`
      : '';

    const tilesHtml = list.map((im, idx) => {
      const kb = im.dataUrl ? Math.max(1, Math.round((im.dataUrl.length * 0.75) / 1024)) : 0;
      const fmt = im.dataUrl
        ? (im.dataUrl.startsWith('data:image/png') ? 'PNG' : (im.dataUrl.startsWith('data:image/webp') ? 'WebP' : 'JPEG'))
        : '...';
      return `
        <div class="tk-img-tile" data-ed-img-idx="${idx}">
          <div class="tk-img-tile-badge">${idx === 0 ? 'Ảnh 1 (Bìa)' : `Ảnh ${idx + 1}`}</div>
          <div class="tk-img-tile-thumb" data-ed-zoom="${idx}" title="Bấm để phóng to">
            ${im.dataUrl ? `<img src="${im.dataUrl}" alt="Ảnh ${idx + 1}">` : `<div class="tk-card-cover-placeholder">Đang tải...</div>`}
          </div>
          <div class="tk-img-tile-meta" id="tkEdMeta_${idx}">${im.dataUrl ? `${fmt} • ~${kb} KB` : 'Đang nạp ảnh...'}</div>
          <div class="tk-img-tile-actions">
            <button type="button" class="tk-btn tk-btn-sm" data-ed-left="${idx}" ${idx === 0 ? 'disabled' : ''} title="Đưa sang trái">←</button>
            <button type="button" class="tk-btn tk-btn-sm" data-ed-right="${idx}" ${idx === list.length - 1 ? 'disabled' : ''} title="Đưa sang phải">→</button>
            <button type="button" class="tk-btn tk-btn-sm tk-btn-danger" data-ed-rm="${idx}" title="Xóa ảnh này">✕</button>
          </div>
        </div>`;
    }).join('');

    wrap.innerHTML = `${pdfBarHtml}${headHtml}${list.length ? `<div class="tk-img-multi-grid">${tilesHtml}</div>` : ''}`;

    wrap.querySelectorAll('[data-ed-pdf-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-ed-pdf-rm'));
        tkState.editingPdfs.splice(idx, 1);
        renderEditorImagePreview();
      });
    });

    const clearAllBtn = document.getElementById('tkBtnClearAllImgs');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        tkState.editingImages = [];
        const fileInput = document.getElementById('tkInputImageFile');
        if (fileInput) fileInput.value = '';
        renderEditorImagePreview();
      });
    }

    wrap.querySelectorAll('.tk-img-tile-thumb img').forEach((imgEl, i) => {
      imgEl.addEventListener('load', () => {
        const metaEl = document.getElementById(`tkEdMeta_${i}`);
        const im = tkState.editingImages[i];
        if (metaEl && imgEl.naturalWidth && im && im.dataUrl) {
          const kb = Math.max(1, Math.round((im.dataUrl.length * 0.75) / 1024));
          const fmt = im.dataUrl.startsWith('data:image/png') ? 'PNG' : (im.dataUrl.startsWith('data:image/webp') ? 'WebP' : 'JPEG');
          metaEl.textContent = `${imgEl.naturalWidth}×${imgEl.naturalHeight} • ${fmt} (${kb} KB)`;
        }
      }, { once: true });
    });

    wrap.querySelectorAll('[data-ed-zoom]').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-ed-zoom')) || 0;
        const entries = tkState.editingImages
          .map((im, i) => ({ dataUrl: im.dataUrl || '', label: `Ảnh ${i + 1}/${tkState.editingImages.length}` }))
          .filter((e) => e.dataUrl);
        if (!entries.length) return;
        const clickedUrl = (tkState.editingImages[idx] && tkState.editingImages[idx].dataUrl) || '';
        const startPos = Math.max(0, entries.findIndex((e) => e.dataUrl === clickedUrl));
        openLightbox(entries, startPos, 'Xem trước ảnh');
      });
    });

    wrap.querySelectorAll('[data-ed-left]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-ed-left'));
        if (idx > 0) {
          const tmp = tkState.editingImages[idx - 1];
          tkState.editingImages[idx - 1] = tkState.editingImages[idx];
          tkState.editingImages[idx] = tmp;
          renderEditorImagePreview();
        }
      });
    });

    wrap.querySelectorAll('[data-ed-right]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-ed-right'));
        if (idx < tkState.editingImages.length - 1) {
          const tmp = tkState.editingImages[idx + 1];
          tkState.editingImages[idx + 1] = tkState.editingImages[idx];
          tkState.editingImages[idx] = tmp;
          renderEditorImagePreview();
        }
      });
    });

    wrap.querySelectorAll('[data-ed-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-ed-rm'));
        tkState.editingImages.splice(idx, 1);
        renderEditorImagePreview();
      });
    });
  }

  async function appendImageFilesToEditor(fileList) {
    const files = Array.from(fileList || []).filter((f) => f && (isPdfFile(f) || !f.type || f.type.startsWith('image/')));
    if (!files.length) return;
    const prevCount = tkState.editingImages.length;
    let pdfPagesTotal = 0;
    let pdfTruncatedNotice = '';
    const run = (async () => {
      try {
        setEditorError('');
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          if (isPdfFile(f)) {
            setPdfProgressText(`📄 Đang nạp trình đọc PDF cho "${f.name}"...`);
            const pdfRes = await renderPdfFileToPages(f, (cur, total) => {
              setPdfProgressText(`📄 Đang đọc "${f.name}" — trang ${cur}/${total}...`);
            });
            pdfRes.pageDataUrls.forEach((dataUrl) => {
              tkState.editingImages.push({
                id: genImageUid(),
                docKey: '',
                updatedAt: 0,
                dataUrl,
                isNew: true
              });
            });
            pdfPagesTotal += pdfRes.pageDataUrls.length;
            if (pdfRes.totalNum > pdfRes.renderedNum) {
              pdfTruncatedNotice = ` (file có ${pdfRes.totalNum} trang, đã đọc ${pdfRes.renderedNum} trang đầu)`;
            }
            if (pdfRes.rawPdfDataUrl) {
              tkState.editingPdfs.push({
                id: genPdfUid(),
                name: f.name || 'tai-lieu.pdf',
                sizeKb: pdfRes.sizeKb,
                docKey: '',
                updatedAt: 0,
                dataUrl: pdfRes.rawPdfDataUrl,
                isNew: true
              });
            }
            setPdfProgressText('');
            renderEditorImagePreview();
          } else {
            const dataUrl = await compressImageFileToDataUrl(f);
            tkState.editingImages.push({
              id: genImageUid(),
              docKey: '',
              updatedAt: 0,
              dataUrl,
              isNew: true
            });
            renderEditorImagePreview();
          }
        }
        const added = tkState.editingImages.length - prevCount;
        if (added > 0) {
          const msg = pdfPagesTotal > 0
            ? `Đã đọc xong ${added} trang/ảnh nét cao${pdfTruncatedNotice} (tổng ${tkState.editingImages.length} ảnh).`
            : `Đã thêm ${added} ảnh nét cao (tổng ${tkState.editingImages.length} ảnh).`;
          showTkToast(msg, 'success');
        }
      } catch (err) {
        setPdfProgressText('');
        setEditorError(err && err.message ? err.message : 'Không xử lý được tệp ảnh/PDF.');
      }
    })();
    tkImageProcessingPromise = run;
    await run;
    if (tkImageProcessingPromise === run) tkImageProcessingPromise = null;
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
    const existingImgs = item ? getItemImages(item) : [];
    tkState.editingImages = existingImgs.map((im) => ({
      id: im.id,
      docKey: im.docKey,
      updatedAt: im.updatedAt || 0,
      dataUrl: getCachedImageUrlByMeta(im) || '',
      isNew: false
    }));
    const existingPdfs = (item && Array.isArray(item.pdfs)) ? item.pdfs : [];
    tkState.editingPdfs = existingPdfs.map((pf) => ({
      id: pf.id,
      name: pf.name,
      sizeKb: pf.sizeKb || 0,
      docKey: pf.docKey,
      updatedAt: pf.updatedAt || 0,
      dataUrl: '',
      isNew: false
    }));
    setPdfProgressText('');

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

    // Nạp các ảnh đã có trên cloud nhưng chưa có trong cache vào editor preview
    if (item && tkState.editingImages.length) {
      tkState.editingImages.forEach((entry) => {
        if (!entry.dataUrl && entry.docKey) {
          loadImageDocFromFirebase(entry.docKey)
            .then((dataUrl) => {
              if (dataUrl && tkState.editingId === item.id) {
                tkImageCache.set(getImageCacheKey(entry), dataUrl);
                const liveEntry = tkState.editingImages.find((e) => e.docKey === entry.docKey);
                if (liveEntry && !liveEntry.dataUrl) {
                  liveEntry.dataUrl = dataUrl;
                  renderEditorImagePreview();
                }
              }
            })
            .catch(() => { });
        }
      });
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
    const title = String(document.getElementById('tkInputTitle').value || '').trim().toLocaleUpperCase('vi-VN');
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

      const prevImgs = existing ? getItemImages(existing) : [];
      const prevPdfs = (existing && Array.isArray(existing.pdfs)) ? existing.pdfs : [];
      const savedImages = [];
      const savedPdfs = [];
      const uploadJobs = [];

      for (let i = 0; i < tkState.editingImages.length; i++) {
        const entry = tkState.editingImages[i];
        if (entry.isNew && entry.dataUrl) {
          const docKey = `${itemId}_${entry.id}`;
          const imgTs = now + i;
          savedImages.push({ id: entry.id, docKey, updatedAt: imgTs });
          uploadJobs.push(saveImageDocToFirebase(docKey, entry.dataUrl, imgTs));
        } else if (entry.docKey) {
          savedImages.push({ id: entry.id, docKey: entry.docKey, updatedAt: entry.updatedAt || now });
        }
      }

      for (let i = 0; i < tkState.editingPdfs.length; i++) {
        const pf = tkState.editingPdfs[i];
        if (pf.isNew && pf.dataUrl) {
          const docKey = `${itemId}_${pf.id}`;
          const pdfTs = now + i;
          savedPdfs.push({ id: pf.id, name: pf.name, sizeKb: pf.sizeKb || 0, docKey, updatedAt: pdfTs });
          uploadJobs.push(savePdfDocToFirebase(docKey, pf.dataUrl, pdfTs));
        } else if (pf.docKey) {
          savedPdfs.push({ id: pf.id, name: pf.name, sizeKb: pf.sizeKb || 0, docKey: pf.docKey, updatedAt: pf.updatedAt || now });
        }
      }

      if (uploadJobs.length) {
        await Promise.all(uploadJobs);
      }

      // Xóa những ảnh & file PDF cũ đã bị Admin gỡ bỏ
      const keptDocKeys = new Set(savedImages.map((im) => im.docKey));
      prevImgs.forEach((oldIm) => {
        if (oldIm.docKey && !keptDocKeys.has(oldIm.docKey)) {
          deleteImageDocFromFirebase(oldIm.docKey);
        }
      });
      const keptPdfKeys = new Set(savedPdfs.map((pf) => pf.docKey));
      prevPdfs.forEach((oldPf) => {
        if (oldPf.docKey && !keptPdfKeys.has(oldPf.docKey)) {
          deletePdfDocFromFirebase(oldPf.docKey);
        }
      });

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
        images: savedImages,
        pdfs: savedPdfs,
        hasImage: savedImages.length > 0,
        imageUpdatedAt: savedImages.length ? (savedImages[0].updatedAt || now) : 0,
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
  function openDetailModal(id, startImgIdx = 0) {
    const item = tkState.items.find((x) => x.id === id);
    if (!item) return;
    tkState.detailId = id;
    tkState.detailImgIndex = Number(startImgIdx) || 0;

    const modal = document.getElementById('tkDetailModal');
    const body = document.getElementById('tkDetailBody');
    if (!modal || !body) return;

    const cat = getCategoryById(item.category);
    const status = computeItemStatus(item);
    const period = getItemPeriodLabel(item);
    const imgs = getItemImages(item);
    if (imgs.length) fetchAllItemImagesIfNeeded(item);

    const pdfChipsHtml = (item.pdfs && item.pdfs.length)
      ? item.pdfs.map((pf) => `
          <button type="button" class="tk-link-chip tk-pdf-chip" data-tk-dt-pdf-key="${escapeHtml(pf.docKey)}">
            <span>📄 Tải PDF gốc: ${escapeHtml(pf.name)}${pf.sizeKb ? ` (${pf.sizeKb} KB)` : ''}</span>
          </button>`).join('')
      : '';

    const linksHtml = ((item.links && item.links.length) || pdfChipsHtml)
      ? `<div class="tk-card-links">
           ${pdfChipsHtml}
           ${(item.links || []).map((l) => `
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
      ${imgs.length ? `<div id="tkDetailImgSlot"></div>` : ''}
      ${item.content ? `<div class="tk-detail-content">${linkifyEscapedText(item.content)}</div>` : ''}
      ${linksHtml}
      <div class="tk-detail-meta">Cập nhật lúc ${formatTimestampVn(item.updatedAt || item.createdAt)}</div>`;

    if (imgs.length) {
      renderDetailGallery(item);
    }

    body.querySelectorAll('[data-tk-dt-pdf-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const docKey = btn.getAttribute('data-tk-dt-pdf-key');
        const pf = Array.isArray(item.pdfs) ? item.pdfs.find((p) => p.docKey === docKey) : null;
        if (pf) downloadStoredPdf(pf);
      });
    });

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

  function updateLightboxSwipeHint() {
    const hintEl = document.getElementById('tkLightboxSwipeHint');
    if (!hintEl) return;
    const show = tkLightboxState.images.length > 1 && tkLightboxState.zoom <= 1;
    hintEl.classList.toggle('is-visible', show);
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
    updateLightboxSwipeHint();
  }

  function renderLightboxCurrentImage(slideDir = 0) {
    const imgEl = document.getElementById('tkLightboxImg');
    const titleEl = document.getElementById('tkLightboxTitle');
    const navWrap = document.getElementById('tkLightboxNav');
    const counterEl = document.getElementById('tkLightboxCounter');
    const prevBtn = document.getElementById('tkLightboxPrev');
    const nextBtn = document.getElementById('tkLightboxNext');
    const thumbsBar = document.getElementById('tkLightboxThumbs');
    const list = tkLightboxState.images || [];
    if (!imgEl || !list.length) return;

    const idx = Math.max(0, Math.min(list.length - 1, tkLightboxState.index));
    tkLightboxState.index = idx;
    const cur = list[idx];
    imgEl.style.transition = '';
    imgEl.style.transform = '';
    imgEl.src = cur.dataUrl;
    tkLightboxState.zoom = 1;
    applyLightboxZoom();
    if (slideDir) {
      triggerSwipeSlideAnim(imgEl, slideDir);
    }

    if (titleEl) {
      titleEl.textContent = list.length > 1
        ? `${tkLightboxState.title} (${idx + 1}/${list.length})`
        : tkLightboxState.title;
    }
    if (navWrap) {
      navWrap.style.display = list.length > 1 ? 'inline-flex' : 'none';
    }
    if (counterEl) {
      counterEl.textContent = `${idx + 1} / ${list.length}`;
    }
    if (prevBtn) prevBtn.disabled = idx === 0;
    if (nextBtn) nextBtn.disabled = idx === list.length - 1;

    if (thumbsBar) {
      if (list.length > 1) {
        thumbsBar.style.display = 'flex';
        thumbsBar.innerHTML = list.map((im, i) => `
          <button type="button" class="tk-lb-thumb${i === idx ? ' is-active' : ''}" data-lb-idx="${i}" title="Ảnh ${i + 1}">
            <img src="${im.dataUrl}" alt="Ảnh ${i + 1}">
          </button>`).join('');
        thumbsBar.querySelectorAll('[data-lb-idx]').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const nextI = Number(btn.getAttribute('data-lb-idx')) || 0;
            const dir = nextI === tkLightboxState.index ? 0 : (nextI > tkLightboxState.index ? 1 : -1);
            tkLightboxState.index = nextI;
            renderLightboxCurrentImage(dir);
          });
        });
        const activeBtn = thumbsBar.querySelector('.tk-lb-thumb.is-active');
        if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
          try { activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); } catch (e) { }
        }
      } else {
        thumbsBar.style.display = 'none';
        thumbsBar.innerHTML = '';
      }
    }
  }

  function openLightbox(source, startIndexOrTitle, maybeTitle) {
    const modal = document.getElementById('tkLightboxModal');
    if (!modal) return;
    let images = [];
    let startIdx = 0;
    let title = 'Ảnh triển khai';

    if (Array.isArray(source)) {
      images = source.filter((e) => e && e.dataUrl);
      startIdx = Number(startIndexOrTitle) || 0;
      title = maybeTitle || 'Ảnh triển khai';
    } else if (typeof source === 'string' && source) {
      images = [{ dataUrl: source, label: 'Ảnh 1/1' }];
      title = typeof startIndexOrTitle === 'string' ? startIndexOrTitle : 'Ảnh triển khai';
    }
    if (!images.length) return;

    tkLightboxState.open = true;
    tkLightboxState.images = images;
    tkLightboxState.index = Math.max(0, Math.min(images.length - 1, startIdx));
    tkLightboxState.title = title;
    tkLightboxState.zoom = 1;

    renderLightboxCurrentImage();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function stepLightboxImage(delta) {
    if (!tkLightboxState.open || tkLightboxState.images.length <= 1) return;
    const next = Math.max(0, Math.min(tkLightboxState.images.length - 1, tkLightboxState.index + delta));
    if (next !== tkLightboxState.index) {
      tkLightboxState.index = next;
      renderLightboxCurrentImage(delta > 0 ? 1 : -1);
    }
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
    const titleInput = document.getElementById('tkInputTitle');
    if (titleInput) {
      titleInput.addEventListener('blur', () => {
        titleInput.value = String(titleInput.value || '').trim().toLocaleUpperCase('vi-VN');
      });
    }
    const btnAddLink = document.getElementById('tkBtnAddLinkRow');
    if (btnAddLink) btnAddLink.addEventListener('click', () => addLinkRowToEditor('', ''));

    const fileInput = document.getElementById('tkInputImageFile');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const files = e.target && e.target.files;
        if (!files || !files.length) return;
        await appendImageFilesToEditor(files);
        fileInput.value = '';
      });
    }

    // Hỗ trợ dán trực tiếp nhiều ảnh chụp màn hình (Ctrl+V / Cmd+V) khi đang mở modal thêm/sửa
    document.addEventListener('paste', async (e) => {
      const editorModal = document.getElementById('tkEditorModal');
      if (!editorModal || !editorModal.classList.contains('is-open')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      const pastedFiles = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && (items[i].type.startsWith('image/') || items[i].type === 'application/pdf')) {
          const file = items[i].getAsFile();
          if (file) pastedFiles.push(file);
        }
      }
      if (pastedFiles.length) {
        e.preventDefault();
        await appendImageFilesToEditor(pastedFiles);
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
    const lbStage = document.getElementById('tkLightboxStage');
    const lbImg = document.getElementById('tkLightboxImg');
    const lbBtnBack = document.getElementById('tkLightboxBack');
    const lbBtnPrev = document.getElementById('tkLightboxPrev');
    const lbBtnNext = document.getElementById('tkLightboxNext');
    const lbBtnIn = document.getElementById('tkLightboxZoomIn');
    const lbBtnOut = document.getElementById('tkLightboxZoomOut');
    const lbBtnFit = document.getElementById('tkLightboxZoomFit');
    const lbBtnDl = document.getElementById('tkLightboxDownload');
    const lbBtnClose = document.getElementById('tkLightboxClose');

    if (lbBtnBack) lbBtnBack.addEventListener('click', closeLightbox);
    if (lbBtnPrev) lbBtnPrev.addEventListener('click', () => stepLightboxImage(-1));
    if (lbBtnNext) lbBtnNext.addEventListener('click', () => stepLightboxImage(1));
    if (lbBtnIn) lbBtnIn.addEventListener('click', () => stepLightboxZoom(1));
    if (lbBtnOut) lbBtnOut.addEventListener('click', () => stepLightboxZoom(-1));
    if (lbBtnFit) lbBtnFit.addEventListener('click', () => { tkLightboxState.zoom = 1; applyLightboxZoom(); });
    if (lbBtnDl) {
      lbBtnDl.addEventListener('click', () => {
        const cur = tkLightboxState.images[tkLightboxState.index];
        if (cur && cur.dataUrl) {
          const suffix = tkLightboxState.images.length > 1 ? `-${tkLightboxState.index + 1}` : '';
          downloadImageDataUrl(cur.dataUrl, `${tkLightboxState.title}${suffix}`);
        }
      });
    }
    if (lbBtnClose) lbBtnClose.addEventListener('click', closeLightbox);
    if (lbImg) {
      lbImg.addEventListener('click', () => {
        if (isSwipeClickSuppressed()) return;
        tkLightboxState.zoom = tkLightboxState.zoom > 1 ? 1 : 2;
        applyLightboxZoom();
      });
    }
    if (lbModal) {
      lbModal.addEventListener('click', (e) => {
        if (isSwipeClickSuppressed()) return;
        if (e.target === lbModal || e.target.id === 'tkLightboxStage') closeLightbox();
      });
    }
    if (lbStage) {
      attachHorizontalSwipe(lbStage, {
        getTargetEl: () => document.getElementById('tkLightboxImg'),
        canSwipe: () => tkLightboxState.open && tkLightboxState.images.length > 1 && tkLightboxState.zoom <= 1,
        canGoPrev: () => tkLightboxState.index > 0,
        canGoNext: () => tkLightboxState.index < tkLightboxState.images.length - 1,
        onSwipePrev: () => stepLightboxImage(-1),
        onSwipeNext: () => stepLightboxImage(1)
      });
    }

    // Touch swipe trong hộp Chi tiết triển khai (vuốt trái/phải trực tiếp trên ảnh)
    const detailBody = document.getElementById('tkDetailBody');
    if (detailBody) {
      attachHorizontalSwipe(detailBody, {
        getTargetEl: () => detailBody.querySelector('.tk-detail-img'),
        canSwipe: (ev) => {
          if (!tkState.detailId) return false;
          const it = tkState.items.find((x) => x.id === tkState.detailId);
          if (!it || getItemImages(it).length <= 1) return false;
          const tgt = ev && ev.target;
          return Boolean(tgt && tgt.closest && tgt.closest('.tk-detail-img-wrap') && !tgt.closest('.tk-detail-thumbs, .tk-detail-img-bar, button'));
        },
        canGoPrev: () => tkState.detailImgIndex > 0,
        canGoNext: () => {
          const it = tkState.items.find((x) => x.id === tkState.detailId);
          return Boolean(it && tkState.detailImgIndex < getItemImages(it).length - 1);
        },
        onSwipePrev: () => {
          const it = tkState.items.find((x) => x.id === tkState.detailId);
          if (!it || tkState.detailImgIndex <= 0) return;
          tkState.detailImgIndex -= 1;
          renderDetailGallery(it, -1);
        },
        onSwipeNext: () => {
          const it = tkState.items.find((x) => x.id === tkState.detailId);
          if (!it) return;
          const maxIdx = getItemImages(it).length - 1;
          if (tkState.detailImgIndex >= maxIdx) return;
          tkState.detailImgIndex += 1;
          renderDetailGallery(it, 1);
        }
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
      if (lbModal && lbModal.classList.contains('is-open')) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightboxImage(-1); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); stepLightboxImage(1); return; }
      }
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
    try {
      const savedCat = sessionStorage.getItem(TK_ACTIVE_CAT_SESSION_KEY);
      if (savedCat) tkState.activeCategory = savedCat;
    } catch (e) { }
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
    isPdfFile,
    getState: () => ({
      count: tkState.items.length,
      categories: getCategoryList().map((c) => ({ ...c })),
      isAdmin: tkState.isAdmin,
      syncState: tkState.syncState,
      items: tkState.items.slice()
    })
  };
})();
