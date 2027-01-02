/* ==========================================================================
   MODULE: SO SÁNH GIÁ ĐỐI THỦ — MỤC 2. TÀI LIỆU HỖ TRỢ VẬN HÀNH (/phanca/sosanhgia/)
   - Tra cứu & so sánh giá trực tiếp 5 hệ thống bán lẻ Việt Nam:
     1. Điện Máy Chợ Lớn (dienmaycholon.com)
     2. Nguyễn Kim (nguyenkim.com)
     3. FPT Shop (fptshop.com.vn)
     4. CellphoneS (cellphones.com.vn)
     5. Viettel Store (viettelstore.vn)
   - Chế độ kép thông minh:
     • Trực tiếp từ trình duyệt (CORS): FPT Shop & Nguyễn Kim chạy ngay không cần Proxy.
     • Đủ 5/5 trang song song: qua Proxy Cloudflare Worker / Google Apps Script miễn phí,
       chỉ cần 1 người dán URL 1 lần -> tự đồng bộ Cloud Firestore cho toàn bộ thiết bị.
   - Bộ khớp đúng sản phẩm chặt chẽ (Strict Product Matcher):
     • Chặn dính phụ kiện (ốp lưng, dán màn hình, cáp, sạc...) & máy cũ/đã kích hoạt.
     • Khớp chính xác mã model (UA55DU8000, FTKB25YVMV...), đời máy (16 vs 17),
       phân khúc (Pro/Max/Plus/Ultra/Air/FE/Fold/Flip) và dung lượng (256GB/512GB/1TB).
     • Không có đúng sản phẩm sẽ báo rõ "Không có" (không tráo sản phẩm khác).
   - Hỗ trợ nhập giá ĐMX/TGDĐ tính chênh lệch, ghim SP tra nhanh (đồng bộ Cloud),
     Copy báo cáo Zalo & Xuất ảnh PNG sắc nét (UTM Avo Bold 700).
   ========================================================================== */

(function () {
  'use strict';

  const SSG_LOCAL_PROXY_KEY = 'PHANCA_SOSANHGIA_PROXY_URL_V1';
  const SSG_LOCAL_DMCL_PROXY_KEY = 'PHANCA_SOSANHGIA_DMCL_PROXY_URL_V1';
  const SSG_LOCAL_DMCL_CACHE_KEY = 'PHANCA_SOSANHGIA_DMCL_CACHE_V1';
  const SSG_LOCAL_HISTORY_KEY = 'PHANCA_SOSANHGIA_HISTORY_V1';
  const SSG_LOCAL_PINNED_KEY = 'PHANCA_SOSANHGIA_PINNED_V1';
  const SSG_CLOUD_DOC_ID = 'sosanhgia_config';
  const SSG_DMCL_CLOUD_CACHE_DOC_ID = 'sosanhgia_dmcl_cache';
  const SSG_DMCL_CLOUD_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // Giữ giá chia sẻ từ PC tối đa 7 ngày
  const LEGACY_GAS_PROXY_URL = 'https://script.google.com/macros/s/AKfycbwWReDEObkH5b2YRNbNpkCbqNkbdlcNyneotqaEgG_4hDhLUIm8pVt8cfOYCkO6Dg_X/exec';
  const DEFAULT_PROXY_URL = 'https://sosanhgia-proxy.leevu221.workers.dev';
  const DEFAULT_DMCL_PROXY_URL = '';

  function isAppsScriptProxy(url) {
    return /script\.google\.com/i.test(String(url || ''));
  }

  function getEffectiveProxyForSite(siteId) {
    if (siteId === 'dmcl') {
      if (ssgState.dmclProxyUrl) return ssgState.dmclProxyUrl;
      const u = String(ssgState.proxyUrl || '');
      if (u && !/workers\.dev|script\.google\.com/i.test(u)) return u;
      return '';
    }
    return ssgState.proxyUrl || '';
  }

  function isDmclExtensionReady() {
    try {
      return Boolean(
        ssgState.dmclExtReady ||
        (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset && document.documentElement.dataset.ssgDmclExt)
      );
    } catch (e) {
      return Boolean(ssgState.dmclExtReady);
    }
  }

  function isCloudProxyBlockedForSite(siteId) {
    if (siteId !== 'dmcl') return false;
    return !isDmclExtensionReady() && !getEffectiveProxyForSite('dmcl');
  }

  function resolveEffectiveProxyUrl(raw) {
    const clean = normalizeProxyUrl(raw);
    if (!clean || clean === LEGACY_GAS_PROXY_URL) return DEFAULT_PROXY_URL;
    return clean;
  }

  const COMPETITORS = [
    {
      id: 'dmcl',
      name: 'Điện Máy Chợ Lớn',
      shortName: 'ĐM Chợ Lớn',
      domain: 'dienmaycholon.com',
      color: '#dc2626',
      bg: '#fef2f2',
      directCors: false,
      searchUrl: (q) => `https://dienmaycholon.com/search?q=${encodeURIComponent(q)}`
    },
    {
      id: 'nguyenkim',
      name: 'Nguyễn Kim',
      shortName: 'Nguyễn Kim',
      domain: 'nguyenkim.com',
      color: '#b91c1c',
      bg: '#fff1f2',
      directCors: true,
      searchUrl: (q) => `https://www.nguyenkim.com/search?query=${encodeURIComponent(q)}`
    },
    {
      id: 'fptshop',
      name: 'FPT Shop',
      shortName: 'FPT Shop',
      domain: 'fptshop.com.vn',
      color: '#ea580c',
      bg: '#fff7ed',
      directCors: true,
      searchUrl: (q) => `https://fptshop.com.vn/tim-kiem?s=${encodeURIComponent(q)}`
    },
    {
      id: 'cellphones',
      name: 'CellphoneS',
      shortName: 'CellphoneS',
      domain: 'cellphones.com.vn',
      color: '#d70018',
      bg: '#fef2f2',
      directCors: false,
      searchUrl: (q) => `https://cellphones.com.vn/catalogsearch/result?q=${encodeURIComponent(q)}`
    },
    {
      id: 'viettelstore',
      name: 'Viettel Store',
      shortName: 'Viettel Store',
      domain: 'viettelstore.vn',
      color: '#0f766e',
      bg: '#f0fdfa',
      directCors: false,
      searchUrl: (q) => `https://viettelstore.vn/ket-qua-tim-kiem.html?keyword=${encodeURIComponent(q)}`
    }
  ];

  const QUICK_SAMPLE_PRODUCTS = [
    { name: 'iPhone 17 Pro Max 256GB', dmxPrice: 0 },
    { name: 'iPhone 16 Pro Max 256GB', dmxPrice: 0 },
    { name: 'Samsung Galaxy S25 Ultra 256GB', dmxPrice: 0 },
    { name: 'Smart Tivi Samsung UA55M77H', dmxPrice: 0 },
    { name: 'OPPO Reno13 F 5G', dmxPrice: 0 },
    { name: 'Máy lạnh Daikin ATKF25ZVMV', dmxPrice: 0 }
  ];

  const ssgState = {
    initialized: false,
    proxyUrl: '',
    dmclProxyUrl: '',
    dmclExtReady: false,
    query: '',
    dmxPrice: 0,
    searching: false,
    searchSeq: 0,
    lastSearchedAt: 0,
    results: {}, // { [siteId]: { status, match, alternatives, nearMatches, rawCount, error, source } }
    expandedNear: {}, // { [siteId]: boolean }
    selectedVariantIdx: {}, // { [siteId]: number }
    history: [], // [{ name, dmxPrice, searchedAt }]
    pinned: [], // [{ id, name, dmxPrice, addedAt }]
    dmclCloudCache: {}, // { [safeKey]: { query, status, match, alternatives, nearMatches, updatedAt } }
    cloudListening: false,
    proxyGuideTab: 'dmcl_vn' // 'dmcl_vn' | 'worker' | 'gas'
  };

  let ssgDb = null;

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
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();
  }

  function parseVndNum(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
    const s = String(raw || '').trim();
    if (!s) return 0;
    if (/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(s)) {
      const n = Number(s);
      return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    }
    const digits = s.replace(/[^\d]/g, '');
    const n = Number(digits);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  function fmtVnd(val) {
    const n = parseVndNum(val);
    if (!n) return '—';
    return `${n.toLocaleString('vi-VN')} ₫`;
  }

  function fmtVndInput(val) {
    const n = parseVndNum(val);
    return n ? n.toLocaleString('vi-VN') : '';
  }

  function fmtDiffVnd(diff) {
    if (!Number.isFinite(diff) || diff === 0) return 'Bằng giá';
    const sign = diff > 0 ? '+' : '-';
    return `${sign}${Math.abs(Math.round(diff)).toLocaleString('vi-VN')} ₫`;
  }

  function showMsg(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  // ---------------- LƯU TRỮ CỤC BỘ & ĐỒNG BỘ CLOUD FIRESTORE ----------------
  function readLocalJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeLocalJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { }
  }

  function normalizeProxyUrl(raw) {
    const s = String(raw || '').trim().replace(/\s+/g, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) return '';
    return s.replace(/\/+$/, '');
  }

  function loadLocalState() {
    try {
      const saved = normalizeProxyUrl(localStorage.getItem(SSG_LOCAL_PROXY_KEY) || '');
      ssgState.proxyUrl = resolveEffectiveProxyUrl(saved);
      const savedDmcl = normalizeProxyUrl(localStorage.getItem(SSG_LOCAL_DMCL_PROXY_KEY) || '');
      ssgState.dmclProxyUrl = savedDmcl || DEFAULT_DMCL_PROXY_URL;
    } catch (e) {
      ssgState.proxyUrl = DEFAULT_PROXY_URL;
      ssgState.dmclProxyUrl = DEFAULT_DMCL_PROXY_URL;
    }
    const hist = readLocalJson(SSG_LOCAL_HISTORY_KEY, []);
    ssgState.history = Array.isArray(hist) ? hist.slice(0, 12) : [];
    const pin = readLocalJson(SSG_LOCAL_PINNED_KEY, []);
    ssgState.pinned = Array.isArray(pin) ? pin.slice(0, 40) : [];
    const dmclCache = readLocalJson(SSG_LOCAL_DMCL_CACHE_KEY, {});
    ssgState.dmclCloudCache = (dmclCache && typeof dmclCache === 'object') ? dmclCache : {};
  }

  function makeDmclCloudKey(rawQuery) {
    return normalizeForMatch(rawQuery).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
  }

  function fmtShortTime(ts) {
    const n = Number(ts) || 0;
    if (!n) return '';
    const d = new Date(n);
    const now = new Date();
    const hhmm = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return hhmm;
    return `${hhmm} ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
  }

  function slimCacheItem(it) {
    if (!it || !it.name) return null;
    return {
      name: String(it.name || '').trim(),
      sku: String(it.sku || '').trim(),
      price: parseVndNum(it.price),
      originalPrice: parseVndNum(it.originalPrice),
      url: String(it.url || '').trim(),
      image: String(it.image || '').trim(),
      condition: it.condition === 'used' ? 'used' : 'new',
      inStock: it.inStock !== false
    };
  }

  function publishDmclToCloudCache(rawQuery, matchedResult) {
    const key = makeDmclCloudKey(rawQuery);
    if (!key || !matchedResult) return;
    if (!['found', 'contact', 'not_found'].includes(matchedResult.status)) return;

    const entry = {
      query: String(rawQuery || '').trim(),
      status: matchedResult.status,
      match: slimCacheItem(matchedResult.match),
      alternatives: (Array.isArray(matchedResult.alternatives) ? matchedResult.alternatives : [])
        .slice(0, 3)
        .map(slimCacheItem)
        .filter(Boolean),
      nearMatches: (Array.isArray(matchedResult.nearMatches) ? matchedResult.nearMatches : [])
        .slice(0, 3)
        .map(slimCacheItem)
        .filter(Boolean),
      updatedAt: Date.now()
    };

    ssgState.dmclCloudCache[key] = entry;
    // Giữ tối đa 120 sản phẩm gần nhất để document gọn nhẹ
    const keys = Object.keys(ssgState.dmclCloudCache);
    if (keys.length > 120) {
      keys
        .sort((a, b) => (Number(ssgState.dmclCloudCache[b]?.updatedAt) || 0) - (Number(ssgState.dmclCloudCache[a]?.updatedAt) || 0))
        .slice(120)
        .forEach((oldK) => { delete ssgState.dmclCloudCache[oldK]; });
    }
    writeLocalJson(SSG_LOCAL_DMCL_CACHE_KEY, ssgState.dmclCloudCache);

    const db = getDb();
    if (!db) return;
    try {
      const ref = db.collection(getFirestoreCol()).doc(SSG_DMCL_CLOUD_CACHE_DOC_ID);
      if (keys.length > 120) {
        ref.set({ entries: ssgState.dmclCloudCache, updatedAt: Date.now() }).catch(() => { });
      } else {
        ref.set({ entries: { [key]: entry }, updatedAt: Date.now() }, { merge: true }).catch(() => { });
      }
    } catch (e) { }
  }

  function lookupDmclCloudCache(rawQuery) {
    const cacheMap = ssgState.dmclCloudCache || {};
    const now = Date.now();
    const exactKey = makeDmclCloudKey(rawQuery);
    const exact = exactKey ? cacheMap[exactKey] : null;
    if (exact && (now - (Number(exact.updatedAt) || 0)) <= SSG_DMCL_CLOUD_MAX_AGE_MS) {
      return {
        status: exact.status,
        match: exact.match || null,
        alternatives: Array.isArray(exact.alternatives) ? exact.alternatives : (exact.match ? [exact.match] : []),
        nearMatches: Array.isArray(exact.nearMatches) ? exact.nearMatches : [],
        rawCount: exact.match ? 1 : 0,
        error: '',
        source: 'cloud_cache',
        cachedAt: Number(exact.updatedAt) || 0
      };
    }

    // Không khớp nguyên chuỗi -> thử đối chiếu chặt trên kho sản phẩm ĐMCL mà PC đã đồng bộ gần đây
    const pool = [];
    Object.values(cacheMap).forEach((entry) => {
      if (!entry || (now - (Number(entry.updatedAt) || 0)) > SSG_DMCL_CLOUD_MAX_AGE_MS) return;
      const ts = Number(entry.updatedAt) || 0;
      const list = Array.isArray(entry.alternatives) && entry.alternatives.length
        ? entry.alternatives
        : (entry.match ? [entry.match] : []);
      list.forEach((it) => {
        if (it && it.name) pool.push({ ...it, _cachedAt: ts });
      });
    });
    if (!pool.length) return null;

    const matched = matchStrictProduct(rawQuery, pool);
    if (matched.status === 'found' || matched.status === 'contact') {
      return {
        ...matched,
        rawCount: pool.length,
        error: '',
        source: 'cloud_cache',
        cachedAt: (matched.match && matched.match._cachedAt) || 0
      };
    }
    return null;
  }

  function getFirestoreCol() {
    return (typeof window !== 'undefined' && window.FIRESTORE_COLLECTION) ? window.FIRESTORE_COLLECTION : 'phanca_system';
  }

  function getDb() {
    if (ssgDb) return ssgDb;
    try {
      if (typeof firebase === 'undefined' || !firebase.firestore) return null;
      if (!firebase.apps || !firebase.apps.length) {
        if (window.FIREBASE_CONFIG) firebase.initializeApp(window.FIREBASE_CONFIG);
        else return null;
      }
      ssgDb = firebase.firestore();
      return ssgDb;
    } catch (e) {
      return null;
    }
  }

  function startCloudConfigSync() {
    if (ssgState.cloudListening) return;
    const db = getDb();
    if (!db) return;
    ssgState.cloudListening = true;
    try {
      db.collection(getFirestoreCol()).doc(SSG_CLOUD_DOC_ID).onSnapshot((snap) => {
        if (!snap || !snap.exists) return;
        const data = snap.data() || {};
        let changed = false;
        if (typeof data.proxyUrl === 'string') {
          const clean = resolveEffectiveProxyUrl(data.proxyUrl);
          if (clean !== ssgState.proxyUrl) {
            ssgState.proxyUrl = clean;
            try {
              if (data.proxyUrl.trim() && normalizeProxyUrl(data.proxyUrl) !== LEGACY_GAS_PROXY_URL) {
                localStorage.setItem(SSG_LOCAL_PROXY_KEY, clean);
              } else {
                localStorage.removeItem(SSG_LOCAL_PROXY_KEY);
              }
            } catch (e) { }
            changed = true;
          }
        }
        if (typeof data.dmclProxyUrl === 'string') {
          const cleanDmcl = normalizeProxyUrl(data.dmclProxyUrl) || DEFAULT_DMCL_PROXY_URL;
          if (cleanDmcl !== ssgState.dmclProxyUrl) {
            ssgState.dmclProxyUrl = cleanDmcl;
            try {
              if (data.dmclProxyUrl.trim()) localStorage.setItem(SSG_LOCAL_DMCL_PROXY_KEY, cleanDmcl);
              else localStorage.removeItem(SSG_LOCAL_DMCL_PROXY_KEY);
            } catch (e) { }
            changed = true;
          }
        }
        // Danh sách ghim SP lưu riêng từng thiết bị (localStorage) để nhiều siêu thị không ghi đè nhau
        if (changed && ssgState.initialized) renderView();
      }, () => { });

      // Lắng nghe realtime kho giá Điện Máy Chợ Lớn chia sẻ từ các máy tính có Tiện ích Chrome
      db.collection(getFirestoreCol()).doc(SSG_DMCL_CLOUD_CACHE_DOC_ID).onSnapshot((snap) => {
        if (!snap || !snap.exists) return;
        const data = snap.data() || {};
        if (!data.entries || typeof data.entries !== 'object') return;
        ssgState.dmclCloudCache = data.entries;
        writeLocalJson(SSG_LOCAL_DMCL_CACHE_KEY, data.entries);
        // Nếu điện thoại đang mở màn hình chờ ĐM Chợ Lớn cho đúng SP mà PC vừa quét -> tự cập nhật tức thì!
        if (ssgState.initialized && ssgState.query && isCloudProxyBlockedForSite('dmcl')) {
          const curDmcl = ssgState.results.dmcl;
          if (!curDmcl || curDmcl.status === 'manual_quick' || curDmcl.source === 'cloud_cache') {
            const hit = lookupDmclCloudCache(ssgState.query);
            if (hit && (!curDmcl || curDmcl.status === 'manual_quick' || (hit.cachedAt || 0) > (curDmcl.cachedAt || 0))) {
              ssgState.results.dmcl = hit;
              ssgState.selectedVariantIdx.dmcl = 0;
              renderView();
            }
          }
        }
      }, () => { });
    } catch (e) { }
  }

  async function saveCloudConfig(fields) {
    const db = getDb();
    if (!db) return false;
    try {
      await db.collection(getFirestoreCol()).doc(SSG_CLOUD_DOC_ID).set({
        ...fields,
        updatedAt: Date.now()
      }, { merge: true });
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------------- BỘ KHỚP ĐÚNG SẢN PHẨM CHẶT CHẼ (STRICT MATCHER) ----------------
  const ACCESSORY_RE = /\b(op lung|bao da|kinh cuong luc|mieng dan|cuong luc|dan man hinh|dan camera|dan lung|cap sac|day sac|cu sac|coc sac|bo sac|adapter|sac du phong|pin du phong|day deo|tui chong soc|balo|gia do|chan de|chan treo|khung treo|remote|dieu khien|loi loc|tui loc|ong dong|gia treo|but cam ung|ban phim roi|chuot khong day|sim 4g|sim 5g|goi cuoc|the nho|dau doc|hub chuyen|khay sim|kinh thuc te)\b/;
  const USED_RE = /\b(cu dep|cu tray|cu xuoc|da kich hoat|hang trung bay|may cu|likenew|like new|doi bao hanh|99%|98%|xac cu|thanh ly)\b/;

  const GENERIC_FILLER_WORDS = new Set([
    'dien', 'thoai', 'smart', 'tivi', 'tv', 'may', 'lanh', 'dieu', 'hoa', 'tu', 'mat', 'dong',
    'giat', 'say', 'loc', 'nuoc', 'khong', 'khi', 'noi', 'com', 'chien', 'dau', 'quat', 'bep',
    'tu', 'hong', 'ngoai', 'lo', 'vi', 'song', 'laptop', 'mtxt', 'mtb', 'chinh', 'hang', 'vn',
    'vna', 'vn/a', 'moi', 'new', 'inch', 'in', 'man', 'hinh', 'led', 'qled', 'oled', 'mini',
    '4k', '8k', 'uhd', 'fhd', 'hd', 'inverter', 'hp', 'lit', 'l', 'kg', 'va', 'cho', 'cua', 'voi',
    'cong', 'nghe', 'ai', 'cao', 'cap', 'gia', 're', 'mau', 'den', 'trang', 'xanh', 'bac', 'vang',
    'tim', 'hong', 'xam', 'titan', 'sa', 'mac', 'tu', 'nhien', 'quoc', 'te', 'ban', 'chuan'
  ]);

  const TIER_MODIFIERS = ['pro', 'max', 'plus', 'ultra', 'mini', 'lite', 'fe', 'air', 'neo', 'fold', 'flip', 'se'];

  function normalizeForMatch(str) {
    return stripVn(str)
      .replace(/(\d+)\s*(gb|tb)\b/g, '$1$2')
      .replace(/(\d+)\s*\/\s*(\d+)\s*(gb|tb)\b/g, '$1gb $2$3')
      .replace(/\bvn\s*\/\s*a\b/g, 'vna')
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractStorageTokens(normStr) {
    const out = new Set();
    const matches = normStr.match(/\b(?:32|64|128|256|512)gb\b|\b(?:1|2|4)tb\b/g) || [];
    matches.forEach((m) => out.add(m));
    return out;
  }

  function extractRamTokens(normStr) {
    const out = new Set();
    const matches = normStr.match(/\b(?:2|3|4|6|8|12|16|18|24|32|36|48|64)gb\b/g) || [];
    matches.forEach((m) => {
      // 32gb/64gb có thể là bộ nhớ máy cũ, chỉ lấy RAM phổ biến <= 24gb hoặc khi đi kèm bộ nhớ lớn hơn
      const n = parseInt(m, 10);
      if (n <= 24) out.add(m);
    });
    return out;
  }

  function extractModelCodes(rawStr) {
    // Bắt mã model chứa CẢ chữ và số (VD: UA55M77H, ATKF25ZVMV, RT38CG6584B1SV, S25, A56, 17T, Reno13)
    const tokens = stripVn(rawStr)
      .replace(/[()[\],;:]+/g, ' ')
      .split(/\s+/)
      .map((t) => t.replace(/[^a-z0-9/-]/g, ''))
      .filter(Boolean);
    const strongModels = []; // Mã model điện máy / gia dụng dài >= 6 ký tự (VD: UA55M77H, ATKF25ZVMV)
    const shortModels = []; // Mã ngắn hoặc tên dòng máy gắn số (S25, A56, 17T, M4, Reno13)
    const phoneSeriesRe = /^(?:reno|find|nova|magic|pixel|redmi|poco|ipad|iphone|galaxy|honor|vivo|oppo|realme|note|tab|watch|buds|airpods|macbook)\d+[a-z]?$/;
    tokens.forEach((rawTok) => {
      const clean = rawTok.replace(/[-/]+/g, '');
      if (clean.length < 2) return;
      if (!(/[a-z]/.test(clean) && /\d/.test(clean))) return;
      // Bỏ qua thông số kỹ thuật thông thường (dung lượng, 4K, 5G, inch, HP, năm, công suất)
      if (/^(?:\d+(?:gb|tb|mb|ghz|mhz|hz|w|kw|hp|inch|in|cm|mm|l|kg|ml|mah|mp|fps)|[2345]g|[48]k|v\d+|20\d{2}|gen\d+)$/.test(clean)) return;
      if (clean.length >= 6 && /\d{2,}/.test(clean) && !phoneSeriesRe.test(clean)) {
        strongModels.push(clean);
      } else {
        shortModels.push(clean);
      }
    });
    return { strongModels, shortModels };
  }

  function extractStandaloneNumbers(normStr) {
    const nums = new Set();
    const toks = normStr.split(' ');
    toks.forEach((t) => {
      if (/^\d{1,3}$/.test(t)) {
        const n = parseInt(t, 10);
        // Bỏ năm hoặc số quá nhỏ ít phân biệt nếu là 1-2 ký tự phổ thông, giữ lại đời máy/kích thước (3..999)
        if (n >= 2 && n <= 999) nums.add(t);
      }
    });
    return nums;
  }

  function parseQueryProfile(rawQuery) {
    const norm = normalizeForMatch(rawQuery);
    const words = norm.split(' ').filter(Boolean);
    const wantsAccessory = ACCESSORY_RE.test(norm);
    const wantsUsed = USED_RE.test(norm) || /\bcu\b/.test(norm);
    const storage = extractStorageTokens(norm);
    const ram = extractRamTokens(norm);
    const { strongModels, shortModels } = extractModelCodes(rawQuery);
    const genNums = extractStandaloneNumbers(norm);

    const presentTiers = new Set();
    const absentTiers = new Set();
    TIER_MODIFIERS.forEach((m) => {
      if (words.includes(m)) presentTiers.add(m);
      else absentTiers.add(m);
    });

    // Các từ cốt lõi bắt buộc (bỏ từ chung chung, dung lượng, số thuần đã kiểm riêng)
    const coreWords = words.filter((w) =>
      w.length >= 2 &&
      !GENERIC_FILLER_WORDS.has(w) &&
      !storage.has(w) &&
      !ram.has(w) &&
      !TIER_MODIFIERS.includes(w) &&
      !/^\d+$/.test(w) &&
      !/^[2345]g$/.test(w)
    );

    // Ký tự phân biệt phiên bản 1 chữ cái (VD: "F" trong "OPPO Reno13 F 5G", "Z" trong "Galaxy Z Fold")
    const singleLetters = words.filter((w) => w.length === 1 && /^[a-z]$/.test(w) && !GENERIC_FILLER_WORDS.has(w));

    const hasNetwork5g = words.includes('5g');
    const hasNetwork4g = words.includes('4g');
    const isPhoneOrTabletLike = /\b(iphone|galaxy|redmi|xiaomi|oppo|reno|vivo|realme|honor|tecno|ipad|tab|macbook|pixel|poco|nubia|nothing|sony xperia)\b/.test(norm);

    return {
      raw: String(rawQuery || '').trim(),
      norm,
      words,
      wantsAccessory,
      wantsUsed,
      storage,
      ram,
      strongModels,
      shortModels,
      genNums,
      presentTiers,
      absentTiers,
      coreWords,
      singleLetters,
      hasNetwork5g,
      hasNetwork4g,
      isPhoneOrTabletLike
    };
  }

  function scoreCandidateAgainstProfile(profile, item) {
    if (!item || !item.name) return { matched: false, score: 0, nearScore: 0 };
    const candCombined = `${item.name} ${item.sku || ''}`;
    const candNorm = normalizeForMatch(candCombined);
    const candCompact = candNorm.replace(/\s+/g, '');
    const candWords = candNorm.split(' ').filter(Boolean);
    const candWordSet = new Set(candWords);

    // 1. Lọc cứng phụ kiện & máy cũ
    if (!profile.wantsAccessory && ACCESSORY_RE.test(candNorm)) {
      return { matched: false, score: 0, nearScore: 0 };
    }
    if (!profile.wantsUsed && (item.condition === 'used' || USED_RE.test(candNorm))) {
      return { matched: false, score: 0, nearScore: 0 };
    }

    let score = 0;
    let nearScore = 0;
    let hardFail = false;

    // 2. Kiểm tra MÃ MODEL điện máy / gia dụng dài >= 5 ký tự (VD: UA55DU8000, FTKB25YVMV, RT38CG6584B1SV)
    if (profile.strongModels.length) {
      let strongHit = 0;
      for (const mc of profile.strongModels) {
        if (candCompact.includes(mc)) {
          strongHit++;
          score += 65;
          nearScore += 65;
        } else {
          // Thử khớp phần gốc model (bỏ hậu tố vùng cuối như KXXV / B1SV) nếu giống >= 85% và trùng toàn bộ chữ số chính
          const qDigits = mc.replace(/\D+/g, '');
          const prefix = mc.slice(0, Math.max(5, mc.length - 2));
          if (qDigits.length >= 2 && candCompact.includes(prefix)) {
            nearScore += 30;
          }
          hardFail = true;
        }
      }
      if (strongHit === profile.strongModels.length) {
        // Kiểm tra thêm dung lượng/RAM nếu người dùng ghi rõ kèm mã model (VD: Laptop DC15250 16GB 512GB)
        const candStorageSt = extractStorageTokens(candNorm);
        for (const st of profile.storage) {
          if (!candStorageSt.has(st)) return { matched: false, score: 0, nearScore };
        }
        const candRamSt = extractRamTokens(candNorm);
        for (const rm of profile.ram) {
          if (candRamSt.size > 0 && !candRamSt.has(rm)) return { matched: false, score: 0, nearScore };
        }
        // Khi mã model điện máy trùng khớp 100%, kiểm thêm thương hiệu nếu có
        const brandMiss = profile.coreWords.filter((w) => !profile.strongModels.includes(w) && !candCompact.includes(w));
        if (brandMiss.length === 0) {
          return { matched: true, score: score + 35, nearScore: score + 35 };
        }
        // Cho phép thiếu 1 từ phụ nhưng không được sai thương hiệu lớn
        const majorBrands = ['samsung', 'lg', 'sony', 'tcl', 'casper', 'daikin', 'panasonic', 'toshiba', 'aqua', 'sharp', 'electrolux', 'sanaky', 'kangaroo', 'karofi', 'sunhouse', 'philips', 'apple', 'oppo', 'xiaomi', 'vivo', 'realme', 'dell', 'asus', 'lenovo', 'acer', 'msi', 'hp'];
        const missedBrand = brandMiss.some((w) => majorBrands.includes(w));
        if (!missedBrand) {
          return { matched: true, score: score + 25, nearScore: score + 25 };
        }
      }
      return { matched: false, score: 0, nearScore };
    }

    // 2b. Kiểm tra ký tự phân biệt phiên bản 1 chữ cái (VD: "F" trong "OPPO Reno13 F 5G")
    for (const sl of (profile.singleLetters || [])) {
      const hasStandalone = candWordSet.has(sl);
      const gluedOk = profile.shortModels.some((sm) => candCompact.includes(sm + sl) || candCompact.includes(sl + sm));
      if (hasStandalone || gluedOk) {
        score += 18;
        nearScore += 18;
      } else {
        hardFail = true;
      }
    }
    // Ngược lại: nếu người dùng tìm "OPPO Reno13 5G" (không có "F"), tránh khớp sang bản rút gọn "Reno13 F"
    if (profile.isPhoneOrTabletLike && !(profile.singleLetters || []).includes('f') && candWordSet.has('f')) {
      hardFail = true;
      nearScore -= 6;
    }

    // 3. Kiểm tra mã ngắn (S25, A56, M77H, 17T, NA221, Reno13...)
    for (const sm of profile.shortModels) {
      if (candWordSet.has(sm) || candCompact.includes(sm)) {
        score += 30;
        nearScore += 30;
      } else {
        // Cho phép tách khoảng trắng giữa chữ và số (VD: "reno13" khớp "reno 13")
        const splitSm = sm.replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2');
        if (candNorm.includes(splitSm)) {
          score += 28;
          nearScore += 28;
        } else {
          hardFail = true;
        }
      }
    }

    // 4. Kiểm tra từ cốt lõi (thương hiệu, dòng máy)
    let matchedCore = 0;
    for (const cw of profile.coreWords) {
      if (candWordSet.has(cw) || candCompact.includes(cw)) {
        matchedCore++;
        score += 18;
        nearScore += 18;
      } else {
        // Tách chữ+số nếu từ dính (VD: reno13f -> reno 13 f)
        const spaced = cw.replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2');
        if (spaced !== cw && candNorm.includes(spaced)) {
          matchedCore++;
          score += 16;
          nearScore += 16;
        } else {
          hardFail = true;
        }
      }
    }
    if (profile.coreWords.length && matchedCore === 0 && profile.shortModels.length === 0) {
      return { matched: false, score: 0, nearScore: 0 };
    }

    // 5. Kiểm tra số đời máy / kích thước (VD: 16 vs 17, 55 vs 65)
    const candNums = extractStandaloneNumbers(candNorm);
    for (const num of profile.genNums) {
      if (candNums.has(num) || new RegExp(`(?:^|[^0-9])${num}(?:inch|in)?(?:[^0-9]|$)`).test(candNorm)) {
        score += 22;
        nearScore += 22;
      } else {
        hardFail = true;
      }
    }

    // 6. Kiểm tra phân khúc (Pro / Max / Plus / Ultra / Mini / Lite / FE / Air / Fold / Flip / SE)
    for (const t of profile.presentTiers) {
      if (candWordSet.has(t)) {
        score += 18;
        nearScore += 18;
      } else {
        hardFail = true;
      }
    }
    // Chống khớp sai lên/xuống phiên bản (VD: tìm "iPhone 17 256GB" KHÔNG được khớp "iPhone 17 Pro" hay "iPhone 17 Air"!)
    if (profile.isPhoneOrTabletLike || profile.presentTiers.size > 0) {
      for (const ab of profile.absentTiers) {
        if (candWordSet.has(ab)) {
          // Ngoại lệ: "Mini LED" trên Tivi không phải biến thể điện thoại "Mini"
          if (ab === 'mini' && candNorm.includes('mini led')) continue;
          // Ngoại lệ: "Pro" trong cụm khuyến mãi không thuộc tên máy? Thường tên SP chỉ chứa tên máy.
          hardFail = true;
          nearScore -= 8;
        }
      }
    }

    // 7. Kiểm tra dung lượng lưu trữ (256GB / 512GB / 1TB...)
    const candStorage = extractStorageTokens(candNorm);
    if (profile.storage.size > 0) {
      for (const st of profile.storage) {
        if (candStorage.has(st)) {
          score += 24;
          nearScore += 24;
        } else {
          hardFail = true;
        }
      }
    } else if (candStorage.size > 0) {
      // Người dùng không ghi dung lượng -> ưu tiên dung lượng tiêu chuẩn thấp hơn
      score += 2;
    }

    // 8. Kiểm tra RAM nếu người dùng ghi rõ (8GB / 12GB / 16GB)
    if (profile.ram.size > 0) {
      const candRam = extractRamTokens(candNorm);
      for (const rm of profile.ram) {
        if (candRam.has(rm)) {
          score += 12;
          nearScore += 12;
        } else if (candRam.size > 0) {
          hardFail = true;
        }
      }
    }

    // 9. Kiểm tra 5G vs 4G nếu người dùng ghi rõ
    if (profile.hasNetwork5g && candWordSet.has('4g') && !candWordSet.has('5g')) {
      hardFail = true;
    }
    if (profile.hasNetwork4g && candWordSet.has('5g') && !candWordSet.has('4g')) {
      hardFail = true;
    }

    // Cộng điểm nhẹ nếu tên sản phẩm ngắn gọn, sát độ dài truy vấn và có giá bán
    if (!hardFail) {
      if (item.price > 0) score += 8;
      const lenPenalty = Math.min(10, Math.max(0, (candWords.length - profile.words.length) * 0.6));
      score -= lenPenalty;
    }

    return {
      matched: !hardFail && score >= 18,
      score: hardFail ? 0 : score,
      nearScore: Math.max(0, nearScore)
    };
  }

  function matchStrictProduct(rawQuery, rawItems) {
    const list = Array.isArray(rawItems) ? rawItems : [];
    const profile = parseQueryProfile(rawQuery);
    const exactMatches = [];
    const nearMatches = [];

    list.forEach((item) => {
      const res = scoreCandidateAgainstProfile(profile, item);
      if (res.matched) {
        exactMatches.push({ ...item, _score: res.score });
      } else if (res.nearScore >= 24 && item.price > 0) {
        nearMatches.push({ ...item, _nearScore: res.nearScore });
      }
    });

    // Khử trùng theo tên + giá
    const dedupeItems = (arr) => {
      const seen = new Set();
      return arr.filter((it) => {
        const k = `${normalizeForMatch(it.name)}|${it.price}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };

    const pricedExact = dedupeItems(exactMatches.filter((x) => x.price > 0))
      .sort((a, b) => (b._score - a._score) || (a.price - b.price));
    const contactExact = dedupeItems(exactMatches.filter((x) => x.price <= 0))
      .sort((a, b) => b._score - a._score);
    const topNear = dedupeItems(nearMatches)
      .sort((a, b) => (b._nearScore - a._nearScore) || (a.price - b.price))
      .slice(0, 4);

    if (pricedExact.length) {
      return {
        status: 'found',
        match: pricedExact[0],
        alternatives: pricedExact.slice(0, 6),
        nearMatches: topNear
      };
    }
    if (contactExact.length) {
      return {
        status: 'contact',
        match: contactExact[0],
        alternatives: contactExact.slice(0, 4),
        nearMatches: topNear
      };
    }
    return {
      status: 'not_found',
      match: null,
      alternatives: [],
      nearMatches: topNear
    };
  }

  // ---------------- GỌI API TRỰC TIẾP (CORS) & QUA PROXY ----------------
  async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 9500) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, ctrl ? { ...options, signal: ctrl.signal } : options);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return await resp.json();
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchDirectFptShop(query) {
    const json = await fetchJsonWithTimeout('https://papi.fptshop.com.vn/gw/v1/public/fulltext-search-service/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'order-channel': '1' },
      body: JSON.stringify({ keyword: query, skipCount: 0, maxResultCount: 18, pipeline: 'Normal' })
    });
    const rawItems = (json && Array.isArray(json.items)) ? json.items : [];
    const items = [];
    rawItems.forEach((it) => {
      const baseName = String(it.name || '').trim();
      const baseSlug = String(it.slug || '').replace(/^\/+/, '');
      const baseImg = (it.image && it.image.src) || '';
      const skus = Array.isArray(it.skus) && it.skus.length ? it.skus : null;
      if (skus) {
        skus.forEach((sk) => {
          const price = parseVndNum(sk.currentPrice || sk.price || it.currentPrice || it.price);
          const orig = parseVndNum(sk.originalPrice || it.originalPrice || price);
          const slug = String(sk.slug || baseSlug).replace(/^\/+/, '');
          items.push({
            name: String(sk.displayName || sk.name || baseName).trim(),
            sku: String(sk.sku || it.code || '').trim(),
            price,
            originalPrice: orig > price ? orig : 0,
            url: slug ? `https://fptshop.com.vn/${slug}` : '',
            image: (sk.image && sk.image.src) || baseImg,
            condition: 'new',
            inStock: price > 0
          });
        });
      } else if (baseName) {
        const price = parseVndNum(it.currentPrice || it.price);
        const orig = parseVndNum(it.originalPrice || price);
        items.push({
          name: baseName,
          sku: String(it.code || '').trim(),
          price,
          originalPrice: orig > price ? orig : 0,
          url: baseSlug ? `https://fptshop.com.vn/${baseSlug}` : '',
          image: baseImg,
          condition: 'new',
          inStock: price > 0
        });
      }
    });
    return items;
  }

  async function fetchDirectNguyenKim(query) {
    const url = `https://catalog.pico.vn/user/api/products?fullTextSearch=${encodeURIComponent(query)}&limit=20&page=1`;
    const json = await fetchJsonWithTimeout(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json', 'x-legal-entity-code': 'NK' }
    });
    const list = (json && json.data && Array.isArray(json.data.data)) ? json.data.data : [];
    return list.map((it) => {
      const nm = (it.name && (it.name.vi || it.name.en)) || (typeof it.name === 'string' ? it.name : '');
      const salePrice = parseVndNum(it.salePrice || it.finalPrice || it.mediaPrice || it.price);
      const origPrice = parseVndNum(it.price || it.mediaPrice || salePrice);
      const slugs = it.slugs || {};
      const slugVi = (slugs.value && (slugs.value.vi || slugs.value.en)) || '';
      const postfix = slugs.postfix || '';
      return {
        name: String(nm || '').trim(),
        sku: String(it.code || it.model || '').trim(),
        price: salePrice,
        originalPrice: origPrice > salePrice ? origPrice : 0,
        url: slugVi ? `https://www.nguyenkim.com/${slugVi.replace(/^\/+/, '')}${postfix}` : '',
        image: String(it.thumbnail || '').trim(),
        condition: 'new',
        inStock: it.stockStatus ? it.stockStatus !== 'outOfStock' : salePrice > 0
      };
    }).filter((it) => it.name);
  }

  function buildProxySearchUrl(proxyBase, query, siteParam = 'all', forceFresh = false) {
    const sep = proxyBase.includes('?') ? '&' : '?';
    return `${proxyBase}${sep}q=${encodeURIComponent(query)}&site=${encodeURIComponent(siteParam)}${forceFresh ? '&fresh=1' : ''}`;
  }

  async function fetchViaProxy(proxyBase, query, siteParam = 'all', forceFresh = false) {
    const url = buildProxySearchUrl(proxyBase, query, siteParam, forceFresh);
    // Không gửi custom headers để tránh CORS preflight khi dùng Google Apps Script Web App
    const json = await fetchJsonWithTimeout(url, forceFresh ? { method: 'GET', cache: 'no-store' } : { method: 'GET' }, 15000);
    if (!json || json.ok === false || !json.results) {
      throw new Error((json && json.error) || 'Proxy không trả về dữ liệu hợp lệ');
    }
    return json.results;
  }

  // ---------------- GỢI Ý TÌM KIẾM TRỰC TIẾP (LIVE AUTOCOMPLETE) ----------------
  const suggestState = {
    open: false,
    loading: false,
    items: [], // [{ query, label, price, image, tag, isPin, dmxPrice }]
    activeIdx: -1,
    seq: 0,
    timer: null,
    cache: new Map()
  };

  function expandSuggestionQuery(raw) {
    return String(raw || '').trim()
      .replace(/\bip\s*(\d{2})\s*pm\b/gi, 'iPhone $1 Pro Max')
      .replace(/\bip\s*(\d{2})\s*pro\b/gi, 'iPhone $1 Pro')
      .replace(/\bip\s*(\d{2})\b/gi, 'iPhone $1')
      .replace(/\bs(\d{2})u\b/gi, 'Samsung Galaxy S$1 Ultra');
  }

  function cleanSuggestionQueryName(rawName) {
    let s = String(rawName || '').trim();
    if (!s) return '';
    // Bỏ mã màu/mã vùng cuối trong ngoặc đơn kiểu (MFYM4ZP/A), (MJXQ4XA), (VN/A)
    s = s.replace(/\s*\([A-Z0-9/-]{4,14}\)\s*$/i, '').trim();
    // Bỏ phần sau dấu "|" kiểu "| Chính hãng VN/A"
    s = s.replace(/\s*\|.*$/, '').trim();
    // Bỏ tiền tố loại chung cho điện thoại / máy tính bảng để tìm gọn khớp cả 5 web
    s = s.replace(/^(?:Điện thoại|Dien thoai|Máy tính bảng|May tinh bang)\s+/i, '').trim();
    // Với dòng điện thoại/tablet phổ biến, cắt hậu tố màu sắc ở cuối để khớp mọi màu trên 5 web
    if (/\b(?:iphone|galaxy|redmi|xiaomi|oppo|reno|vivo|realme|honor|ipad|pixel|poco)\b/i.test(stripVn(s))) {
      s = s.replace(/\s+(?:Bạc|Đen|Trắng|Xanh(?:\s+(?:Đậm|Nhạt|Dương|Lá|Ngọc|Titan|Rêu|Đen|Biển))?|Cam(?:\s+Vũ\s+Trụ)?|Đỏ(?:\s+\w+)?|Tím(?:\s+\w+)?|Vàng(?:\s+\w+)?|Hồng(?:\s+\w+)?|Xám(?:\s+\w+)?|Titan(?:\s+(?:Sa\s+Mạc|Tự\s+Nhiên|Đen|Trắng|Xám))?|Nâu|Kem|Silver|Black|White|Blue|Gold|Orange|Purple|Pink|Gray|Grey)\s*$/i, '').trim();
    }
    return s.replace(/\s+/g, ' ').trim();
  }

  function closeSuggestBox() {
    suggestState.open = false;
    suggestState.activeIdx = -1;
    const box = document.getElementById('ssgSuggestBox');
    if (box) {
      box.classList.remove('is-open');
      box.innerHTML = '';
    }
  }

  function renderSuggestBox() {
    const box = document.getElementById('ssgSuggestBox');
    if (!box) return;
    if (!suggestState.open) {
      box.classList.remove('is-open');
      box.innerHTML = '';
      return;
    }
    if (!suggestState.items.length && suggestState.loading) {
      box.innerHTML = `<div class="ssg-suggest-empty">⏳ Đang tìm gợi ý sản phẩm...</div>`;
      box.classList.add('is-open');
      return;
    }
    if (!suggestState.items.length) {
      box.classList.remove('is-open');
      box.innerHTML = '';
      return;
    }
    const headerNote = suggestState.loading ? 'Đang cập nhật thêm...' : 'Bấm chọn để so sánh giá 5 web ngay';
    box.innerHTML = `
      <div class="ssg-suggest-head">
        <span>✨ GỢI Ý SẢN PHẨM</span>
        <span>${headerNote}</span>
      </div>
      ${suggestState.items.map((it, idx) => `
        <button type="button" class="ssg-suggest-item${idx === suggestState.activeIdx ? ' is-active' : ''}" data-ssg-sug-idx="${idx}">
          ${it.image
            ? `<img class="ssg-suggest-thumb" src="${esc(it.image)}" alt="" onerror="this.style.display='none'">`
            : `<span class="ssg-suggest-ico">${it.isPin ? '📌' : '🔍'}</span>`}
          <div class="ssg-suggest-meta">
            <div class="ssg-suggest-name">${esc(it.query)}</div>
            <div class="ssg-suggest-sub">
              <span class="ssg-suggest-tag${it.isPin ? ' is-pin' : ''}">${esc(it.tag)}</span>
              ${it.label && it.label !== it.query ? `<span>${esc(it.label)}</span>` : ''}
            </div>
          </div>
          ${it.price > 0 ? `<span class="ssg-suggest-price">${fmtVnd(it.price)}</span>` : ''}
        </button>
      `).join('')}
    `;
    box.classList.add('is-open');

    box.querySelectorAll('[data-ssg-sug-idx]').forEach((btn) => {
      // Dùng mousedown để bắt trước blur trên desktop & click trên mobile
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const idx = parseInt(btn.getAttribute('data-ssg-sug-idx'), 10);
        pickSuggestionByIdx(idx);
      });
    });
  }

  function pickSuggestionByIdx(idx) {
    const it = suggestState.items[idx];
    if (!it) return;
    closeSuggestBox();
    const dmxInp = document.getElementById('ssgDmxPriceInput');
    const curDmx = dmxInp ? parseVndNum(dmxInp.value) : ssgState.dmxPrice;
    runCompareSearch(it.query, it.dmxPrice || curDmx);
  }

  function buildLocalSuggestions(rawInput) {
    const normIn = stripVn(expandSuggestionQuery(rawInput)).replace(/\s+/g, ' ').trim();
    const toks = normIn.split(' ').filter(Boolean);
    const out = [];
    const seen = new Set();

    const tryAdd = (name, tag, isPin, dmxPrice) => {
      const n = stripVn(name);
      if (toks.length && !toks.every((t) => n.includes(t))) return;
      const key = normalizeForMatch(name);
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ query: name, label: '', price: dmxPrice || 0, image: '', tag, isPin, dmxPrice: dmxPrice || 0 });
    };

    ssgState.pinned.forEach((p) => tryAdd(p.name, 'Đã ghim', true, p.dmxPrice));
    ssgState.history.forEach((h) => tryAdd(h.name, 'Vừa tra', false, h.dmxPrice));
    QUICK_SAMPLE_PRODUCTS.forEach((s) => tryAdd(s.name, 'Phổ biến', false, 0));
    return { out: out.slice(0, 4), seen };
  }

  function requestLiveSuggestions(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (suggestState.timer) {
      clearTimeout(suggestState.timer);
      suggestState.timer = null;
    }
    if (trimmed.length < 2) {
      closeSuggestBox();
      return;
    }

    const { out: localItems, seen: localSeen } = buildLocalSuggestions(trimmed);
    suggestState.open = true;
    suggestState.items = localItems;
    suggestState.activeIdx = -1;
    suggestState.loading = true;
    renderSuggestBox();

    const expanded = expandSuggestionQuery(trimmed);
    const cacheKey = normalizeForMatch(expanded);
    const cachedLive = suggestState.cache.get(cacheKey);
    if (cachedLive && (Date.now() - cachedLive.ts) < 180000) {
      const merged = [...localItems];
      cachedLive.items.forEach((it) => {
        const k = normalizeForMatch(it.query);
        if (!localSeen.has(k) && merged.length < 8) {
          localSeen.add(k);
          merged.push(it);
        }
      });
      suggestState.items = merged;
      suggestState.loading = false;
      renderSuggestBox();
      return;
    }

    const mySeq = ++suggestState.seq;
    suggestState.timer = setTimeout(async () => {
      try {
        const wantsAcc = ACCESSORY_RE.test(normalizeForMatch(expanded));
        const [fptRes, nkRes] = await Promise.allSettled([
          fetchDirectFptShop(expanded),
          fetchDirectNguyenKim(expanded)
        ]);
        if (mySeq !== suggestState.seq || !suggestState.open) return;

        const liveCandidates = [];
        const addSourceItems = (arr, sourceTag) => {
          if (!Array.isArray(arr)) return;
          arr.forEach((it) => {
            if (!it || !it.name) return;
            const norm = normalizeForMatch(it.name);
            if (!wantsAcc && ACCESSORY_RE.test(norm)) return;
            if (USED_RE.test(norm)) return;
            const cleanQ = cleanSuggestionQueryName(it.name);
            if (!cleanQ || cleanQ.length < 3) return;
            liveCandidates.push({
              query: cleanQ,
              label: cleanQ !== it.name ? it.name : '',
              price: parseVndNum(it.price),
              image: it.image || '',
              tag: sourceTag,
              isPin: false,
              dmxPrice: 0
            });
          });
        };

        if (fptRes.status === 'fulfilled') addSourceItems(fptRes.value, 'FPT Shop');
        if (nkRes.status === 'fulfilled') addSourceItems(nkRes.value, 'Nguyễn Kim');

        const dedupLive = [];
        const liveSeen = new Set();
        liveCandidates.forEach((it) => {
          const k = normalizeForMatch(it.query);
          if (liveSeen.has(k)) return;
          liveSeen.add(k);
          dedupLive.push(it);
        });

        if (suggestState.cache.size >= 60) {
          const firstK = suggestState.cache.keys().next().value;
          if (firstK) suggestState.cache.delete(firstK);
        }
        suggestState.cache.set(cacheKey, { items: dedupLive.slice(0, 8), ts: Date.now() });

        const merged = [...localItems];
        const mergedSeen = new Set(localItems.map((x) => normalizeForMatch(x.query)));
        dedupLive.forEach((it) => {
          const k = normalizeForMatch(it.query);
          if (!mergedSeen.has(k) && merged.length < 8) {
            mergedSeen.add(k);
            merged.push(it);
          }
        });
        suggestState.items = merged;
        suggestState.loading = false;
        renderSuggestBox();
      } catch (e) {
        if (mySeq === suggestState.seq) {
          suggestState.loading = false;
          renderSuggestBox();
        }
      }
    }, 220);
  }

  // ---------------- CẦU NỐI TIỆN ÍCH CHROME (LẤY GIÁ ĐM CHỢ LỚN TRỰC TIẾP) ----------------
  const dmclExtPending = new Map();
  let dmclExtSeq = 0;

  function fetchDmclViaExtension(query, forceFresh = false) {
    return new Promise((resolve, reject) => {
      const reqId = `ssg_dmcl_${Date.now()}_${++dmclExtSeq}`;
      const timer = setTimeout(() => {
        dmclExtPending.delete(reqId);
        reject(new Error('Tiện ích Chrome quá thời gian chờ'));
      }, 10500);
      dmclExtPending.set(reqId, { resolve, reject, timer });
      try {
        window.postMessage({
          type: 'SSG_DMCL_EXT_REQ',
          reqId,
          query: String(query || ''),
          forceFresh: Boolean(forceFresh)
        }, '*');
      } catch (err) {
        clearTimeout(timer);
        dmclExtPending.delete(reqId);
        reject(err);
      }
    });
  }

  function initDmclExtensionBridge() {
    if (typeof window === 'undefined') return;
    if (typeof document !== 'undefined' && document.documentElement && document.documentElement.dataset && document.documentElement.dataset.ssgDmclExt) {
      ssgState.dmclExtReady = true;
    }
    window.addEventListener('message', (ev) => {
      if (!ev || ev.source !== window || !ev.data) return;
      const d = ev.data;
      if (d.type === 'SSG_DMCL_EXT_READY') {
        if (!ssgState.dmclExtReady) {
          ssgState.dmclExtReady = true;
          if (ssgState.initialized) renderView();
        }
        return;
      }
      if (d.type === 'SSG_DMCL_EXT_RES' && d.reqId && dmclExtPending.has(d.reqId)) {
        const entry = dmclExtPending.get(d.reqId);
        dmclExtPending.delete(d.reqId);
        clearTimeout(entry.timer);
        if (d.ok) entry.resolve(Array.isArray(d.items) ? d.items : []);
        else entry.reject(new Error(d.error || 'Lỗi tiện ích ĐM Chợ Lớn'));
      }
    });
    try {
      window.postMessage({ type: 'SSG_DMCL_EXT_PING' }, '*');
    } catch (e) { }
  }

  function recordSearchHistory(name, dmxPrice) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const key = stripVn(clean);
    ssgState.history = [
      { name: clean, dmxPrice: parseVndNum(dmxPrice), searchedAt: Date.now() },
      ...ssgState.history.filter((h) => stripVn(h.name) !== key)
    ].slice(0, 12);
    writeLocalJson(SSG_LOCAL_HISTORY_KEY, ssgState.history);
  }

  async function runCompareSearch(rawQuery, rawDmxPrice, onlySiteId = '', forceFresh = false) {
    closeSuggestBox();
    const q = String(rawQuery !== undefined ? rawQuery : ssgState.query).trim();
    if (!q || q.length < 2) {
      showMsg('Vui lòng nhập tên sản phẩm hoặc mã model (tối thiểu 2 ký tự).', 'info');
      return;
    }
    const dmxPrice = rawDmxPrice !== undefined ? parseVndNum(rawDmxPrice) : ssgState.dmxPrice;
    ssgState.query = q;
    ssgState.dmxPrice = dmxPrice;
    ssgState.searching = true;
    const seq = ++ssgState.searchSeq;

    if (!onlySiteId) {
      ssgState.expandedNear = {};
      ssgState.selectedVariantIdx = {};
      COMPETITORS.forEach((c) => {
        ssgState.results[c.id] = { status: 'loading', match: null, alternatives: [], nearMatches: [], rawCount: 0, error: '', source: '' };
      });
      recordSearchHistory(q, dmxPrice);
    } else {
      ssgState.results[onlySiteId] = { status: 'loading', match: null, alternatives: [], nearMatches: [], rawCount: 0, error: '', source: '' };
    }
    renderView();

    const applySiteItems = (siteId, items, sourceLabel) => {
      if (seq !== ssgState.searchSeq) return;
      const matched = matchStrictProduct(q, items);
      ssgState.results[siteId] = {
        ...matched,
        rawCount: Array.isArray(items) ? items.length : 0,
        error: '',
        source: sourceLabel
      };
      ssgState.selectedVariantIdx[siteId] = 0;
      ssgState.lastSearchedAt = Date.now();
      // Khi PC lấy được giá ĐM Chợ Lớn qua Tiện ích Chrome / Proxy VN -> tự chia sẻ lên Cloud cho mọi điện thoại!
      if (siteId === 'dmcl' && (sourceLabel === 'extension' || sourceLabel === 'proxy')) {
        publishDmclToCloudCache(q, matched);
      }
      renderView();
    };

    const applySiteError = (siteId, errMsg, status = 'error') => {
      if (seq !== ssgState.searchSeq) return;
      ssgState.results[siteId] = {
        status,
        match: null,
        alternatives: [],
        nearMatches: [],
        rawCount: 0,
        error: errMsg || 'Không thể kết nối',
        source: ''
      };
      renderView();
    };

    const targetSites = onlySiteId ? COMPETITORS.filter((c) => c.id === onlySiteId) : COMPETITORS;
    const tasks = [];

    // 1. Các trang hỗ trợ CORS trực tiếp (FPT Shop & Nguyễn Kim) -> gọi trực tiếp cực nhanh (< 0.5s)!
    const directTargets = targetSites.filter((c) => c.directCors);
    directTargets.forEach((c) => {
      tasks.push((async () => {
        try {
          const items = c.id === 'fptshop'
            ? await fetchDirectFptShop(q)
            : await fetchDirectNguyenKim(q);
          applySiteItems(c.id, items, 'direct');
        } catch (err) {
          // Nếu trực tiếp lỗi và có Proxy -> thử qua Proxy dự phòng
          if (ssgState.proxyUrl) {
            try {
              const pr = await fetchViaProxy(ssgState.proxyUrl, q, c.id, forceFresh);
              const r = pr && pr[c.id];
              if (r && r.ok) {
                applySiteItems(c.id, r.items || [], 'proxy');
                return;
              }
            } catch (e2) { }
          }
          applySiteError(c.id, String(err && err.message ? err.message : err), 'error');
        }
      })());
    });

    // 2. Các trang chặn CORS (Điện Máy Chợ Lớn, CellphoneS, Viettel Store)
    // Gọi SONG SONG TỪNG TRANG RIÊNG LẺ để mỗi trang về kết quả ngay lập tức và 1 trang chậm/bị chặn IP không kéo tụt trang khác!
    const proxyTargets = targetSites.filter((c) => !c.directCors);
    if (proxyTargets.length) {
      proxyTargets.forEach((c) => {
        // Ưu tiên 1 cho Điện Máy Chợ Lớn: Tiện ích Chrome (0đ, 0 server, chạy thẳng bằng IP VN máy tính!)
        if (c.id === 'dmcl' && isDmclExtensionReady()) {
          tasks.push((async () => {
            try {
              const items = await fetchDmclViaExtension(q, forceFresh);
              applySiteItems(c.id, items, 'extension');
            } catch (err) {
              // Nếu tiện ích lỗi và có Proxy VN dự phòng thì gọi dự phòng
              const fallbackVn = getEffectiveProxyForSite('dmcl');
              if (fallbackVn) {
                try {
                  const pr = await fetchViaProxy(fallbackVn, q, 'dmcl', forceFresh);
                  const r = pr && pr.dmcl;
                  if (r && r.ok) {
                    applySiteItems(c.id, r.items || [], 'proxy');
                    return;
                  }
                } catch (e2) { }
              }
              applySiteError(c.id, String(err && err.message ? err.message : err), 'error');
            }
          })());
          return;
        }
        const siteProxy = getEffectiveProxyForSite(c.id);
        // Riêng Điện Máy Chợ Lớn trên điện thoại (chưa có Tiện ích Chrome & chưa gắn Proxy VN riêng):
        // kiểm tra trước Cloud Cache chia sẻ từ PC -> có thì hiện luôn ảnh + giá; chưa có mới mở chế độ xem 1 chạm!
        if (isCloudProxyBlockedForSite(c.id)) {
          const cloudHit = lookupDmclCloudCache(q);
          if (cloudHit) {
            ssgState.results[c.id] = cloudHit;
            ssgState.selectedVariantIdx[c.id] = 0;
            renderView();
            return;
          }
          ssgState.results[c.id] = {
            status: 'manual_quick',
            match: null,
            alternatives: [],
            nearMatches: [],
            rawCount: 0,
            error: '',
            source: 'manual_ready'
          };
          renderView();
          return;
        }
        if (!siteProxy) {
          applySiteError(c.id, 'Trang này chặn truy cập trực tiếp từ trình duyệt (CORS). Kết nối Proxy miễn phí 1 lần để lấy giá tự động.', 'need_proxy');
          return;
        }
        const usingGas = isAppsScriptProxy(siteProxy);
        tasks.push((async () => {
          try {
            const url = buildProxySearchUrl(siteProxy, q, c.id, forceFresh);
            const json = await fetchJsonWithTimeout(url, forceFresh ? { method: 'GET', cache: 'no-store' } : { method: 'GET' }, 11500);
            const r = json && json.results && json.results[c.id];
            if (r && r.ok) {
              applySiteItems(c.id, r.items || [], 'proxy');
            } else {
              const rawErr = (r && r.error) || 'Không đọc được dữ liệu';
              const isGeo = usingGas && (/403|timeout|abort/i.test(rawErr));
              applySiteError(
                c.id,
                isGeo ? `GEO_BLOCK_GAS:${rawErr}` : rawErr,
                isGeo ? 'geo_blocked' : 'error'
              );
            }
          } catch (err) {
            const msg = String(err && err.message ? err.message : err);
            const isTimeout = /abort|timeout/i.test(msg);
            if (usingGas && (isTimeout || c.id === 'dmcl' || c.id === 'viettelstore')) {
              applySiteError(c.id, `GEO_BLOCK_GAS:${isTimeout ? 'Timeout (chặn IP Mỹ)' : msg}`, 'geo_blocked');
            } else {
              applySiteError(c.id, `Lỗi Proxy: ${msg}`, 'error');
            }
          }
        })());
      });
    }

    await Promise.all(tasks);
    if (seq === ssgState.searchSeq) {
      ssgState.searching = false;
      ssgState.lastSearchedAt = Date.now();
      renderView();
    }
  }

  // ---------------- GHIM SẢN PHẨM SO SÁNH NHANH (LƯU RIÊNG TỪNG THIẾT BỊ) ----------------
  function togglePinCurrentProduct() {
    const q = String(ssgState.query || '').trim();
    if (!q) {
      showMsg('Hãy nhập hoặc tìm 1 sản phẩm trước khi ghim.', 'info');
      return;
    }
    const key = stripVn(q);
    const existsIdx = ssgState.pinned.findIndex((p) => stripVn(p.name) === key);
    if (existsIdx !== -1) {
      ssgState.pinned.splice(existsIdx, 1);
      showMsg(`Đã bỏ ghim "${q}".`, 'info');
    } else {
      ssgState.pinned.unshift({
        id: 'p_' + Date.now().toString(36),
        name: q,
        dmxPrice: ssgState.dmxPrice || 0,
        addedAt: Date.now()
      });
      ssgState.pinned = ssgState.pinned.slice(0, 40);
      showMsg(`📌 Đã ghim "${q}" vào máy này (riêng biệt, không lẫn với siêu thị khác)!`, 'success');
    }
    writeLocalJson(SSG_LOCAL_PINNED_KEY, ssgState.pinned);
    renderView();
  }

  function removePinnedById(id) {
    ssgState.pinned = ssgState.pinned.filter((p) => p.id !== id);
    writeLocalJson(SSG_LOCAL_PINNED_KEY, ssgState.pinned);
    renderView();
  }

  function applyManualSitePrice(siteId, rawPrice) {
    const comp = COMPETITORS.find((c) => c.id === siteId);
    const price = parseVndNum(rawPrice);
    if (!comp || !ssgState.query) return;
    if (!price) {
      showMsg(`Vui lòng nhập giá hợp lệ cho ${comp.name} (VD: 39.990.000).`, 'info');
      return;
    }
    const item = {
      name: `${ssgState.query} (${comp.shortName})`,
      sku: '',
      price,
      originalPrice: 0,
      url: comp.searchUrl(ssgState.query),
      image: '',
      condition: 'new',
      inStock: true,
      isManual: true
    };
    ssgState.results[siteId] = {
      status: 'found',
      match: item,
      alternatives: [item],
      nearMatches: [],
      rawCount: 1,
      error: '',
      source: 'manual'
    };
    ssgState.selectedVariantIdx[siteId] = 0;
    renderView();
    showMsg(`✅ Đã cập nhật giá ${comp.name}: ${fmtVnd(price)} vào bảng so sánh!`, 'success');
  }

  function applyManualSiteNotFound(siteId) {
    const comp = COMPETITORS.find((c) => c.id === siteId);
    if (!comp || !ssgState.query) return;
    ssgState.results[siteId] = {
      status: 'not_found',
      match: null,
      alternatives: [],
      nearMatches: [],
      rawCount: 0,
      error: '',
      source: 'manual'
    };
    renderView();
    showMsg(`Đã đánh dấu ${comp.name}: Không có sản phẩm này.`, 'info');
  }

  function resetManualSite(siteId) {
    if (!ssgState.query) return;
    ssgState.results[siteId] = {
      status: 'manual_quick',
      match: null,
      alternatives: [],
      nearMatches: [],
      rawCount: 0,
      error: '',
      source: 'manual_ready'
    };
    renderView();
    const inp = document.querySelector(`[data-ssg-manual-inp="${siteId}"]`);
    if (inp) inp.focus();
  }

  // ---------------- TÍNH TOÁN TỔNG HỢP ----------------
  function getActiveMatchForSite(siteId) {
    const r = ssgState.results[siteId];
    if (!r || !r.match) return null;
    const alts = Array.isArray(r.alternatives) && r.alternatives.length ? r.alternatives : [r.match];
    const idx = Math.max(0, Math.min(alts.length - 1, Number(ssgState.selectedVariantIdx[siteId]) || 0));
    return alts[idx] || r.match;
  }

  function computeCompareSummary() {
    const pricedSites = [];
    let checkedCount = 0;
    let notFoundCount = 0;
    let needProxyCount = 0;
    let manualReadyCount = 0;

    COMPETITORS.forEach((c) => {
      const r = ssgState.results[c.id];
      if (!r || r.status === 'loading') return;
      if (r.status === 'manual_quick') {
        manualReadyCount++;
        return;
      }
      if (r.status === 'need_proxy' || r.status === 'geo_blocked') {
        needProxyCount++;
        return;
      }
      if (r.status !== 'error') checkedCount++;
      if (r.status === 'found') {
        const m = getActiveMatchForSite(c.id);
        if (m && m.price > 0) pricedSites.push({ comp: c, match: m });
      } else if (r.status === 'not_found') {
        notFoundCount++;
      }
    });

    pricedSites.sort((a, b) => a.match.price - b.match.price);
    const lowest = pricedSites[0] || null;
    const highest = pricedSites.length ? pricedSites[pricedSites.length - 1] : null;
    const dmxDiffVsLowest = (ssgState.dmxPrice > 0 && lowest)
      ? (ssgState.dmxPrice - lowest.match.price)
      : null;

    return {
      pricedSites,
      foundCount: pricedSites.length,
      checkedCount,
      notFoundCount,
      needProxyCount,
      manualReadyCount,
      lowest,
      highest,
      dmxDiffVsLowest
    };
  }

  // ---------------- COPY ZALO & XUẤT ẢNH PNG (UTM AVO BOLD 700) ----------------
  function buildZaloReportText() {
    const q = ssgState.query || '';
    const sum = computeCompareSummary();
    const nowStr = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    const lines = [
      `🔍 SO SÁNH GIÁ ĐỐI THỦ — ${q.toUpperCase()}`,
      `🕒 Thời điểm: ${nowStr}`
    ];
    if (ssgState.dmxPrice > 0) {
      lines.push(`🏪 Giá siêu thị mình: ${fmtVnd(ssgState.dmxPrice)}`);
    }
    lines.push('────────────────────');
    COMPETITORS.forEach((c) => {
      const r = ssgState.results[c.id];
      if (!r || r.status === 'loading') {
        lines.push(`• ${c.name}: Đang kiểm tra...`);
        return;
      }
      if (r.status === 'found') {
        const m = getActiveMatchForSite(c.id);
        const isMin = sum.lowest && sum.lowest.comp.id === c.id;
        const diffTxt = ssgState.dmxPrice > 0 ? ` (${fmtDiffVnd(m.price - ssgState.dmxPrice)})` : '';
        lines.push(`• ${c.name}: ${fmtVnd(m.price)}${diffTxt}${isMin ? ' 🏆 Rẻ nhất' : ''} — ${m.name}`);
      } else if (r.status === 'contact') {
        lines.push(`• ${c.name}: Có SP · Liên hệ / Hết hàng`);
      } else if (r.status === 'not_found') {
        lines.push(`• ${c.name}: Không có`);
      } else if (r.status === 'manual_quick') {
        lines.push(`• ${c.name}: Chưa nhập giá (xem trực tiếp)`);
      } else if (r.status === 'need_proxy') {
        lines.push(`• ${c.name}: Chưa kết nối Proxy`);
      } else if (r.status === 'geo_blocked') {
        lines.push(`• ${c.name}: Cần Cloudflare Worker VN (bị chặn IP Mỹ)`);
      } else {
        lines.push(`• ${c.name}: Lỗi kết nối`);
      }
    });
    if (sum.lowest) {
      lines.push('────────────────────');
      lines.push(`🏆 Thấp nhất đối thủ: ${fmtVnd(sum.lowest.match.price)} (${sum.lowest.comp.name})`);
      if (sum.dmxDiffVsLowest !== null) {
        lines.push(sum.dmxDiffVsLowest > 0
          ? `⚠️ Giá mình đang CAO HƠN đối thủ rẻ nhất ${fmtVnd(sum.dmxDiffVsLowest)}`
          : (sum.dmxDiffVsLowest < 0
            ? `✅ Giá mình đang RẺ HƠN đối thủ rẻ nhất ${fmtVnd(Math.abs(sum.dmxDiffVsLowest))}`
            : `✅ Giá mình BẰNG đối thủ rẻ nhất`));
      }
    }
    return lines.join('\n');
  }

  async function copyZaloReport() {
    if (!ssgState.query) return;
    const txt = buildZaloReportText();
    try {
      await navigator.clipboard.writeText(txt);
      showMsg('📋 Đã copy bảng so sánh giá — dán gửi Zalo ngay!', 'success');
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = txt;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e2) { }
      document.body.removeChild(ta);
      showMsg('📋 Đã copy bảng so sánh giá!', 'success');
    }
  }

  async function exportComparePng() {
    if (!ssgState.query) return;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        await Promise.all([
          document.fonts.load('700 18px "UTM Avo"', 'SO SÁNH GIÁ ĐỐI THỦ · Điện Máy Chợ Lớn · Nguyễn Kim · 29.990.000 ₫'),
          document.fonts.load('700 14px "UTM Avo"', 'Không có · FPT Shop · CellphoneS · Viettel Store'),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const sum = computeCompareSummary();
    const DPR = 2;
    const W = 940;
    const padX = 24;
    const innerW = W - padX * 2;
    const bannerH = ssgState.dmxPrice > 0 ? 116 : 96;
    const rowH = 66;
    const tblHeadH = 42;
    const tblY = 20 + bannerH + 14;
    const tblH = tblHeadH + COMPETITORS.length * rowH;
    const footH = 54;
    const H = tblY + tblH + footH + 18;

    const canvas = document.createElement('canvas');
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    const rrect = (x, y, rw, rh, r) => {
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

    // Banner
    const grad = ctx.createLinearGradient(padX, 20, W - padX, 20 + bannerH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#9f1239');
    grad.addColorStop(1, '#e11d48');
    rrect(padX, 20, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`🔍 SO SÁNH GIÁ ĐỐI THỦ: ${ssgState.query.toUpperCase()}`, padX + 22, 54, innerW - 44);

    const nowStr = new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    ctx.fillStyle = '#fecdd3';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`🕒 Cập nhật: ${nowStr}  •  Tìm thấy đúng SP: ${sum.foundCount}/5 hệ thống`, padX + 22, 80, innerW - 44);

    if (ssgState.dmxPrice > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.font = `700 14.5px ${FONT}`;
      const cmpNote = sum.dmxDiffVsLowest !== null
        ? (sum.dmxDiffVsLowest > 0 ? `  •  Đang cao hơn rẻ nhất ${fmtVnd(sum.dmxDiffVsLowest)}` : (sum.dmxDiffVsLowest < 0 ? `  •  Đang rẻ hơn rẻ nhất ${fmtVnd(Math.abs(sum.dmxDiffVsLowest))}` : '  •  Bằng giá rẻ nhất'))
        : '';
      ctx.fillText(`🏪 Giá siêu thị mình: ${fmtVnd(ssgState.dmxPrice)}${cmpNote}`, padX + 22, 108, innerW - 44);
    }

    // Table card
    ctx.save();
    rrect(padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(padX, tblY, innerW, tblHeadH);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 12.5px ${FONT}`;
    ctx.fillText('ĐỐI THỦ', padX + 18, tblY + 26);
    ctx.fillText('SẢN PHẨM ĐỐI CHIẾU', padX + 205, tblY + 26);
    ctx.textAlign = 'right';
    ctx.fillText('GIÁ BÁN', W - padX - 150, tblY + 26);
    ctx.fillText('TRẠNG THÁI / LỆCH', W - padX - 18, tblY + 26);
    ctx.textAlign = 'left';

    COMPETITORS.forEach((c, idx) => {
      const y = tblY + tblHeadH + idx * rowH;
      const r = ssgState.results[c.id];
      const m = r && r.status === 'found' ? getActiveMatchForSite(c.id) : null;
      const isMin = Boolean(m && sum.lowest && sum.lowest.comp.id === c.id);

      if (isMin) {
        ctx.fillStyle = '#f0fdf4';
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

      // Competitor pill
      ctx.fillStyle = c.color;
      rrect(padX + 16, y + 18, 6, 30, 3);
      ctx.fill();
      ctx.fillStyle = '#000000';
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(c.name, padX + 30, y + 32);
      ctx.fillStyle = '#64748b';
      ctx.font = `700 11px ${FONT}`;
      ctx.fillText(c.domain, padX + 30, y + 49);

      // Product name / status
      if (m) {
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText(m.name, padX + 205, y + 32, 360);
        if (m.originalPrice > m.price) {
          const pct = Math.round(((m.originalPrice - m.price) / m.originalPrice) * 100);
          ctx.fillStyle = '#64748b';
          ctx.font = `700 11.5px ${FONT}`;
          ctx.fillText(`Giá gốc: ${fmtVnd(m.originalPrice)} (-${pct}%)`, padX + 205, y + 50, 360);
        }
        ctx.textAlign = 'right';
        ctx.fillStyle = isMin ? '#15803d' : '#dc2626';
        ctx.font = `700 16.5px ${FONT}`;
        ctx.fillText(fmtVnd(m.price), W - padX - 150, y + 39);

        if (ssgState.dmxPrice > 0) {
          const diff = m.price - ssgState.dmxPrice;
          ctx.fillStyle = diff < 0 ? '#dc2626' : (diff > 0 ? '#15803d' : '#334155');
          ctx.font = `700 13px ${FONT}`;
          ctx.fillText(fmtDiffVnd(diff), W - padX - 18, y + 31);
        }
        if (isMin) {
          ctx.fillStyle = '#15803d';
          ctx.font = `700 11.5px ${FONT}`;
          ctx.fillText('🏆 RẺ NHẤT', W - padX - 18, ssgState.dmxPrice > 0 ? (y + 49) : (y + 39));
        } else if (ssgState.dmxPrice <= 0) {
          ctx.fillStyle = '#15803d';
          ctx.font = `700 12px ${FONT}`;
          ctx.fillText('✓ Có hàng', W - padX - 18, y + 39);
        }
        ctx.textAlign = 'left';
      } else if (r && r.status === 'contact') {
        ctx.fillStyle = '#334155';
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText((r.match && r.match.name) || ssgState.query, padX + 205, y + 38, 360);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#b45309';
        ctx.font = `700 13.5px ${FONT}`;
        ctx.fillText('Liên hệ / Hết hàng', W - padX - 18, y + 39);
        ctx.textAlign = 'left';
      } else if (r && r.status === 'manual_quick') {
        ctx.fillStyle = '#64748b';
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText(`Xem trực tiếp trên ${c.domain}`, padX + 205, y + 38);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#0369a1';
        ctx.font = `700 12.5px ${FONT}`;
        ctx.fillText('Chưa nhập giá', W - padX - 18, y + 39);
        ctx.textAlign = 'left';
      } else if (r && (r.status === 'need_proxy' || r.status === 'geo_blocked')) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText(r.status === 'geo_blocked' ? 'Cần Proxy Cloudflare VN (chặn IP Mỹ)' : 'Chưa nối Proxy lấy giá tự động', padX + 205, y + 38);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#64748b';
        ctx.font = `700 12.5px ${FONT}`;
        ctx.fillText(r.status === 'geo_blocked' ? 'Cần Proxy VN' : 'Chưa kết nối', W - padX - 18, y + 39);
        ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `700 13px ${FONT}`;
        ctx.fillText('Không tìm thấy đúng sản phẩm này', padX + 205, y + 38);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#dc2626';
        ctx.font = `700 14px ${FONT}`;
        ctx.fillText('Không có', W - padX - 18, y + 39);
        ctx.textAlign = 'left';
      }
    });
    ctx.restore();

    // Footer
    const fy = tblY + tblH + 28;
    ctx.fillStyle = '#334155';
    ctx.font = `700 13px ${FONT}`;
    const footTxt = sum.lowest
      ? `🏆 Giá thấp nhất đối thủ: ${fmtVnd(sum.lowest.match.price)} (${sum.lowest.comp.name})`
      : 'Chưa có đối thủ nào có giá khớp đúng sản phẩm này.';
    ctx.fillText(footTxt, padX + 6, fy);

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview(dataUrl, `SoSanhGia_${stripVn(ssgState.query).replace(/[^a-z0-9]+/g, '_')}.png`, `So Sánh Giá: ${ssgState.query}`);
    } else {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `SoSanhGia_${stripVn(ssgState.query).replace(/[^a-z0-9]+/g, '_')}.png`;
      a.click();
    }
  }

  // ---------------- CÀI ĐẶT PROXY LẤY GIÁ ĐỦ 5/5 TRANG ----------------
  const proxySourceCache = {};

  function openProxyModal(initialTab) {
    if (typeof initialTab === 'string' && initialTab) {
      ssgState.proxyGuideTab = initialTab;
    }
    const modal = document.getElementById('ssgProxyModal');
    const inp = document.getElementById('ssgProxyUrlInput');
    const dmclInp = document.getElementById('ssgDmclProxyUrlInput');
    const statusBox = document.getElementById('ssgProxyTestStatus');
    if (inp) inp.value = ssgState.proxyUrl || '';
    if (dmclInp) dmclInp.value = ssgState.dmclProxyUrl || '';
    if (statusBox) {
      statusBox.textContent = '';
      statusBox.className = 'ssg-proxy-status';
    }
    renderProxyGuideTab();
    // Tải trước mã nguồn Proxy để bấm Copy hoạt động ngay cả trên Safari iOS / Zalo WebView
    ['dmcl-proxy.php', 'dmcl-vn-proxy.js', 'sosanhgia-worker.js', 'sosanhgia-proxy.gs'].forEach((fn) => {
      if (proxySourceCache[fn]) return;
      const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH) ? window.__PHANCA_APP_ROOT_PATH : './';
      fetch(`${rootPath}${fn}?t=${Date.now()}`, { cache: 'no-store' })
        .then((r) => (r && r.ok ? r.text() : ''))
        .then((t) => { if (t) proxySourceCache[fn] = t; })
        .catch(() => { });
    });
    if (modal) {
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeProxyModal() {
    const modal = document.getElementById('ssgProxyModal');
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function renderProxyGuideTab() {
    const cur = ssgState.proxyGuideTab || 'dmcl_vn';
    const bV = document.getElementById('ssgGuideTabDmclVn');
    const bW = document.getElementById('ssgGuideTabWorker');
    const bG = document.getElementById('ssgGuideTabGas');
    const pV = document.getElementById('ssgGuidePanelDmclVn');
    const pW = document.getElementById('ssgGuidePanelWorker');
    const pG = document.getElementById('ssgGuidePanelGas');
    if (bV) bV.classList.toggle('is-active', cur === 'dmcl_vn');
    if (bW) bW.classList.toggle('is-active', cur === 'worker');
    if (bG) bG.classList.toggle('is-active', cur === 'gas');
    if (pV) pV.style.display = cur === 'dmcl_vn' ? 'block' : 'none';
    if (pW) pW.style.display = cur === 'worker' ? 'block' : 'none';
    if (pG) pG.style.display = cur === 'gas' ? 'block' : 'none';
  }

  async function copyProxySourceFile(filename, label) {
    try {
      let code = proxySourceCache[filename] || '';
      if (!code) {
        const rootPath = (typeof window.__PHANCA_APP_ROOT_PATH === 'string' && window.__PHANCA_APP_ROOT_PATH) ? window.__PHANCA_APP_ROOT_PATH : './';
        const resp = await fetch(`${rootPath}${filename}?t=${Date.now()}`, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        code = await resp.text();
        proxySourceCache[filename] = code;
      }
      let copied = false;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(code);
          copied = true;
        } catch (clipErr) { }
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, code.length);
        try { copied = document.execCommand('copy'); } catch (e2) { }
        document.body.removeChild(ta);
      }
      if (copied) {
        showMsg(`📋 Đã copy toàn bộ mã nguồn ${label}! Dán trực tiếp rồi bấm Deploy.`, 'success');
      } else {
        throw new Error('Trình duyệt chặn copy tự động');
      }
    } catch (err) {
      showMsg(`Không copy được ${filename}: ${err && err.message ? err.message : err}`, 'error');
    }
  }

  async function testAndSaveProxyUrl() {
    const inp = document.getElementById('ssgProxyUrlInput');
    const dmclInp = document.getElementById('ssgDmclProxyUrlInput');
    const statusBox = document.getElementById('ssgProxyTestStatus');
    const btn = document.getElementById('ssgBtnSaveProxy');
    const rawMain = inp ? inp.value.trim() : '';
    const rawDmcl = dmclInp ? dmclInp.value.trim() : '';

    const cleanMain = rawMain ? normalizeProxyUrl(rawMain) : '';
    const cleanDmcl = rawDmcl ? normalizeProxyUrl(rawDmcl) : '';
    if (rawMain && !cleanMain) {
      if (statusBox) {
        statusBox.textContent = '❌ URL Proxy chính phải bắt đầu bằng https://';
        statusBox.className = 'ssg-proxy-status is-err';
      }
      return;
    }
    if (rawDmcl && !cleanDmcl) {
      if (statusBox) {
        statusBox.textContent = '❌ URL Proxy ĐM Chợ Lớn (IP VN) phải bắt đầu bằng https:// (VD: https://ten-mien.vn/dmcl-proxy.php)';
        statusBox.className = 'ssg-proxy-status is-err';
      }
      return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang kiểm tra kết nối...'; }
    if (statusBox) {
      statusBox.textContent = '⏳ Đang gửi tín hiệu kiểm tra tới Proxy...';
      statusBox.className = 'ssg-proxy-status is-info';
    }
    try {
      if (cleanMain) {
        const sep = cleanMain.includes('?') ? '&' : '?';
        const res = await fetchJsonWithTimeout(`${cleanMain}${sep}ping=1`, { method: 'GET' }, 10000);
        if (!res || res.ok !== true) throw new Error('Proxy chính không trả đúng định dạng.');
      }
      if (cleanDmcl) {
        const sepD = cleanDmcl.includes('?') ? '&' : '?';
        const resD = await fetchJsonWithTimeout(`${cleanDmcl}${sepD}ping=1`, { method: 'GET' }, 10000);
        if (!resD || resD.ok !== true) throw new Error('Proxy ĐM Chợ Lớn không trả đúng định dạng (kiểm tra file dmcl-proxy.php / dmcl-vn-proxy.js).');
      }

      ssgState.proxyUrl = cleanMain || DEFAULT_PROXY_URL;
      ssgState.dmclProxyUrl = cleanDmcl || DEFAULT_DMCL_PROXY_URL;
      try {
        if (cleanMain) localStorage.setItem(SSG_LOCAL_PROXY_KEY, cleanMain);
        else localStorage.removeItem(SSG_LOCAL_PROXY_KEY);
        if (cleanDmcl) localStorage.setItem(SSG_LOCAL_DMCL_PROXY_KEY, cleanDmcl);
        else localStorage.removeItem(SSG_LOCAL_DMCL_PROXY_KEY);
      } catch (e) { }

      const synced = await saveCloudConfig({
        proxyUrl: cleanMain,
        dmclProxyUrl: cleanDmcl
      });
      const full5 = Boolean(getEffectiveProxyForSite('dmcl'));
      if (statusBox) {
        statusBox.textContent = synced
          ? (full5 ? '✅ Kết nối thành công ĐỦ 5/5 TRANG (kể cả ĐM Chợ Lớn) & đã đồng bộ Cloud cho toàn bộ thiết bị!' : '✅ Đã lưu cấu hình Proxy & đồng bộ Cloud!')
          : (full5 ? '✅ Kết nối thành công ĐỦ 5/5 TRANG trên thiết bị này!' : '✅ Đã lưu cấu hình Proxy trên thiết bị này!');
        statusBox.className = 'ssg-proxy-status is-ok';
      }
      showMsg(full5 ? '✅ Đã mở khóa tự động đủ 5/5 đối thủ (bao gồm Điện Máy Chợ Lớn)!' : '✅ Đã cập nhật cấu hình Proxy!', 'success');
      setTimeout(() => {
        closeProxyModal();
        renderView();
        if (ssgState.query) runCompareSearch(ssgState.query, ssgState.dmxPrice, '', true);
      }, 650);
    } catch (err) {
      if (statusBox) {
        statusBox.textContent = `❌ Lỗi kiểm tra Proxy (${err && err.message ? err.message : err}). Hãy kiểm tra HTTPS và quyền truy cập công khai.`;
        statusBox.className = 'ssg-proxy-status is-err';
      }
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🧪 Kiểm tra & Lưu (Đồng bộ Cloud)'; }
    }
  }

  // ---------------- RENDER GIAO DIỆN ----------------
  function renderView() {
    const host = document.getElementById('sectionSoSanhGia');
    if (!host) return;

    const hasProxy = Boolean(ssgState.proxyUrl);
    const hasResults = Boolean(ssgState.query && Object.keys(ssgState.results).length);
    const sum = computeCompareSummary();
    const isPinned = Boolean(ssgState.query && ssgState.pinned.some((p) => stripVn(p.name) === stripVn(ssgState.query)));

    const pinnedHtml = ssgState.pinned.length
      ? `
      <div class="ssg-chip-group">
        <div class="ssg-chip-group-label">📌 SẢN PHẨM ĐÃ GHIM (BẤM ĐỂ SO SÁNH NGAY · LƯU RIÊNG MÁY NÀY)</div>
        <div class="ssg-chips">
          ${ssgState.pinned.map((p) => `
            <span class="ssg-chip is-pinned">
              <button type="button" class="ssg-chip-go" data-ssg-pick="${esc(p.name)}" data-ssg-dmx="${p.dmxPrice || 0}">
                <span>${esc(p.name)}</span>
                ${p.dmxPrice > 0 ? `<em class="ssg-chip-price">${fmtVnd(p.dmxPrice)}</em>` : ''}
              </button>
              <button type="button" class="ssg-chip-del" data-ssg-unpin="${esc(p.id)}" title="Bỏ ghim">&times;</button>
            </span>
          `).join('')}
        </div>
      </div>`
      : '';

    const historyHtml = ssgState.history.length
      ? `
      <div class="ssg-chip-group">
        <div class="ssg-chip-group-label">🕒 VỪA TRA GẦN ĐÂY</div>
        <div class="ssg-chips">
          ${ssgState.history.slice(0, 8).map((h) => `
            <button type="button" class="ssg-chip ssg-chip-btn" data-ssg-pick="${esc(h.name)}" data-ssg-dmx="${h.dmxPrice || 0}">
              <span>${esc(h.name)}</span>
            </button>
          `).join('')}
        </div>
      </div>`
      : `
      <div class="ssg-chip-group">
        <div class="ssg-chip-group-label">⚡ GỢI Ý TRA NHANH (BẤM TÊN SẢN PHẨM ĐỂ XEM GIÁ 5 ĐỐI THỦ)</div>
        <div class="ssg-chips">
          ${QUICK_SAMPLE_PRODUCTS.map((s) => `
            <button type="button" class="ssg-chip ssg-chip-btn" data-ssg-pick="${esc(s.name)}" data-ssg-dmx="0">
              <span>${esc(s.name)}</span>
            </button>
          `).join('')}
        </div>
      </div>`;

    const summaryHtml = hasResults
      ? `
      <div class="ssg-summary-card">
        <div class="ssg-summary-top">
          <div>
            <div class="ssg-summary-eyebrow">KẾT QUẢ SO SÁNH ĐÚNG SẢN PHẨM</div>
            <h3 class="ssg-summary-query">${esc(ssgState.query)}</h3>
            ${ssgState.dmxPrice > 0 ? `<div class="ssg-summary-dmx">🏪 Giá siêu thị mình: <strong>${fmtVnd(ssgState.dmxPrice)}</strong></div>` : ''}
          </div>
          <div class="ssg-summary-actions">
            <button type="button" class="ssg-btn ssg-btn-sm" id="ssgBtnReSearch"${ssgState.searching ? ' disabled' : ''}>🔄 Quét lại</button>
            <button type="button" class="ssg-btn ssg-btn-sm${isPinned ? ' is-pinned-active' : ''}" id="ssgBtnPinProduct">${isPinned ? '📌 Đã ghim' : '📌 Ghim SP'}</button>
            <button type="button" class="ssg-btn ssg-btn-sm" id="ssgBtnCopyZalo">📋 Copy Zalo</button>
            <button type="button" class="ssg-btn ssg-btn-sm ssg-btn-blue" id="ssgBtnExportPng">📸 Xuất PNG</button>
          </div>
        </div>

        <div class="ssg-kpi-grid">
          <div class="ssg-kpi">
            <span class="ssg-kpi-lbl">CÓ ĐÚNG SẢN PHẨM</span>
            <strong class="ssg-kpi-val">${sum.foundCount} / 5 <small>trang</small></strong>
            <span class="ssg-kpi-sub">${sum.notFoundCount > 0 ? `${sum.notFoundCount} trang không có` : (sum.manualReadyCount > 0 ? '4 trang tự động · ĐMCL xem 1 chạm' : (sum.needProxyCount > 0 ? `${sum.needProxyCount} trang chờ nối Proxy` : 'Đủ 5/5 hệ thống'))}</span>
          </div>
          <div class="ssg-kpi is-lowest">
            <span class="ssg-kpi-lbl">🏆 RẺ NHẤT ĐỐI THỦ</span>
            <strong class="ssg-kpi-val">${sum.lowest ? fmtVnd(sum.lowest.match.price) : '—'}</strong>
            <span class="ssg-kpi-sub">${sum.lowest ? esc(sum.lowest.comp.name) : 'Chưa có đối thủ có giá'}</span>
          </div>
          <div class="ssg-kpi">
            <span class="ssg-kpi-lbl">CAO NHẤT ĐỐI THỦ</span>
            <strong class="ssg-kpi-val">${sum.highest ? fmtVnd(sum.highest.match.price) : '—'}</strong>
            <span class="ssg-kpi-sub">${sum.highest ? esc(sum.highest.comp.name) : '—'}</span>
          </div>
          <div class="ssg-kpi ${sum.dmxDiffVsLowest === null ? '' : (sum.dmxDiffVsLowest > 0 ? 'is-warn' : 'is-good')}">
            <span class="ssg-kpi-lbl">CHÊNH LỆCH GIÁ MÌNH</span>
            <strong class="ssg-kpi-val">${sum.dmxDiffVsLowest !== null ? fmtDiffVnd(sum.dmxDiffVsLowest) : 'Nhập giá ST'}</strong>
            <span class="ssg-kpi-sub">${sum.dmxDiffVsLowest !== null ? (sum.dmxDiffVsLowest > 0 ? 'Mình đang CAO HƠN rẻ nhất' : (sum.dmxDiffVsLowest < 0 ? 'Mình đang RẺ HƠN đối thủ' : 'Bằng giá đối thủ rẻ nhất')) : 'Nhập giá ĐMX để so lệch'}</span>
          </div>
        </div>
      </div>`
      : '';

    const rowsHtml = hasResults
      ? COMPETITORS.map((c) => {
        const r = ssgState.results[c.id] || { status: 'loading' };
        const m = r.status === 'found' ? getActiveMatchForSite(c.id) : null;
        const isLowest = Boolean(m && sum.lowest && sum.lowest.comp.id === c.id);
        const alts = (r.status === 'found' && Array.isArray(r.alternatives) && r.alternatives.length > 1) ? r.alternatives : [];
        const activeAltIdx = Number(ssgState.selectedVariantIdx[c.id]) || 0;
        const searchLink = c.searchUrl(ssgState.query);

        let bodyHtml = '';
        let priceColHtml = '';

        if (r.status === 'loading') {
          bodyHtml = `<div class="ssg-loading-row"><span class="ssg-spinner"></span> Đang tìm đúng sản phẩm trên <strong>${esc(c.domain)}</strong>...</div>`;
          priceColHtml = `<span class="ssg-badge is-loading">Đang quét...</span>`;
        } else if (r.status === 'found' && m) {
          const discPct = m.originalPrice > m.price ? Math.round(((m.originalPrice - m.price) / m.originalPrice) * 100) : 0;
          const diff = ssgState.dmxPrice > 0 ? (m.price - ssgState.dmxPrice) : null;
          const distinctPriceAlts = [];
          const seenPrices = new Set();
          alts.forEach((a, idx) => {
            if (!seenPrices.has(a.price)) {
              seenPrices.add(a.price);
              distinctPriceAlts.push({ item: a, idx });
            }
          });
          const samePriceCount = (alts.length > 1 && distinctPriceAlts.length <= 1) ? alts.length : 0;
          bodyHtml = `
            <div class="ssg-prod-box">
              ${m.image ? `<img class="ssg-prod-thumb" src="${esc(m.image)}" alt="" loading="lazy" onerror="this.style.display='none'">` : ''}
              <div class="ssg-prod-meta">
                <div class="ssg-prod-name">${esc(m.name)}</div>
                <div class="ssg-prod-sub">
                  ${m.sku && normalizeForMatch(m.sku) !== normalizeForMatch(m.name) ? `<span class="ssg-sku-tag">Mã: ${esc(m.sku)}</span>` : ''}
                  ${m.isManual ? '<span class="ssg-sku-tag">Nhập tay</span>' : ''}
                  ${r.source === 'cloud_cache' ? `<span class="ssg-sku-tag">☁️ Đồng bộ PC lúc ${esc(fmtShortTime(r.cachedAt) || 'gần đây')}</span>` : ''}
                  ${samePriceCount ? `<span class="ssg-sku-tag">${samePriceCount} màu đồng giá</span>` : ''}
                  ${m.inStock === false ? '<span class="ssg-sku-tag">Tạm hết online</span>' : ''}
                  <a href="${esc(m.url || searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn">Xem sản phẩm ↗</a>
                  ${(m.isManual || r.source === 'cloud_cache') ? `<button type="button" class="ssg-link-btn" data-ssg-manual-reset="${c.id}">✏️ Sửa giá</button>` : ''}
                </div>
                ${distinctPriceAlts.length > 1 ? `
                  <div class="ssg-variant-bar">
                    <span>Phiên bản giá khác:</span>
                    ${distinctPriceAlts.map(({ item: a, idx }) => `
                      <button type="button" class="ssg-var-pill${idx === activeAltIdx ? ' is-active' : ''}" data-ssg-var-site="${c.id}" data-ssg-var-idx="${idx}" title="${esc(a.name)}">
                        ${fmtVnd(a.price)}
                      </button>
                    `).join('')}
                  </div>` : ''}
              </div>
            </div>`;
          priceColHtml = `
            <div class="ssg-price-stack">
              ${isLowest ? '<span class="ssg-badge is-lowest">🏆 RẺ NHẤT</span>' : ''}
              <div class="ssg-price-main${isLowest ? ' is-lowest' : ''}">${fmtVnd(m.price)}</div>
              ${m.originalPrice > m.price ? `<div class="ssg-price-orig"><span>${fmtVnd(m.originalPrice)}</span><em>-${discPct}%</em></div>` : ''}
              ${diff !== null ? `<div class="ssg-diff-pill ${diff < 0 ? 'is-cheaper-comp' : (diff > 0 ? 'is-pricier-comp' : 'is-equal')}">${diff < 0 ? `Đối thủ rẻ hơn ${fmtVnd(Math.abs(diff))}` : (diff > 0 ? `Đối thủ cao hơn ${fmtVnd(diff)}` : 'Bằng giá siêu thị mình')}</div>` : ''}
            </div>`;
        } else if (r.status === 'contact') {
          bodyHtml = `
            <div class="ssg-prod-meta">
              <div class="ssg-prod-name">${esc((r.match && r.match.name) || ssgState.query)}</div>
              <div class="ssg-prod-sub">
                <a href="${esc((r.match && r.match.url) || searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn">Kiểm tra trên web ↗</a>
              </div>
            </div>`;
          priceColHtml = `<span class="ssg-badge is-contact">📞 Có SP · Liên hệ / Hết hàng</span>`;
        } else if (r.status === 'not_found') {
          const nearList = Array.isArray(r.nearMatches) ? r.nearMatches : [];
          const showNear = Boolean(ssgState.expandedNear[c.id]);
          bodyHtml = `
            <div class="ssg-notfound-box">
              <div class="ssg-notfound-msg">Không có đúng sản phẩm <strong>"${esc(ssgState.query)}"</strong> trên ${esc(c.name)}${r.source === 'cloud_cache' && r.cachedAt ? ` <span>(đồng bộ PC lúc ${esc(fmtShortTime(r.cachedAt))})</span>` : ''}.</div>
              <div class="ssg-prod-sub">
                <a href="${esc(searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn">Tự kiểm tra trên ${esc(c.domain)} ↗</a>
                ${(r.source === 'manual' || r.source === 'cloud_cache') ? `<button type="button" class="ssg-link-btn" data-ssg-manual-reset="${c.id}">✏️ Nhập lại giá</button>` : ''}
                ${nearList.length ? `<button type="button" class="ssg-near-toggle" data-ssg-near="${c.id}">${showNear ? 'Ẩn SP gần giống' : `Xem ${nearList.length} SP gần giống`}</button>` : ''}
              </div>
              ${showNear && nearList.length ? `
                <div class="ssg-near-list">
                  ${nearList.map((n) => `
                    <a href="${esc(n.url || searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-near-item">
                      <span>${esc(n.name)}</span>
                      <strong>${fmtVnd(n.price)}</strong>
                    </a>
                  `).join('')}
                </div>` : ''}
            </div>`;
          priceColHtml = `<span class="ssg-badge is-notfound">❌ Không có</span>`;
        } else if (r.status === 'manual_quick') {
          bodyHtml = `
            <div class="ssg-manual-box">
              <div class="ssg-manual-top">
                <a href="${esc(searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn is-dmcl-open">🔍 Mở nhanh trên ${esc(c.domain)} ↗</a>
                <button type="button" class="ssg-link-btn is-primary ssg-desktop-only" data-ssg-open-dmcl-proxy="1">🧩 Cài tiện ích Chrome / Proxy VN (tự động)</button>
              </div>
              <form class="ssg-manual-form" data-ssg-manual-form="${c.id}" autocomplete="off">
                <input type="text" inputmode="numeric" class="ssg-manual-inp" data-ssg-manual-inp="${c.id}" placeholder="Nhập giá ĐMCL...">
                <button type="submit" class="ssg-btn ssg-btn-sm ssg-btn-blue">✓ Lưu giá</button>
                <button type="button" class="ssg-btn ssg-btn-sm" data-ssg-manual-none="${c.id}">❌ Báo không có</button>
              </form>
            </div>`;
          priceColHtml = `<span class="ssg-badge is-manual-ready ssg-desktop-only">👆 Xem 1 chạm</span>`;
        } else if (r.status === 'need_proxy') {
          bodyHtml = `
            <div class="ssg-proxy-need-box">
              <div class="ssg-notfound-msg">${esc(c.name)} chặn lấy giá trực tiếp từ trình duyệt (CORS). Kết nối Proxy miễn phí 1 lần để tự động hiện giá.</div>
              <div class="ssg-prod-sub">
                <a href="${esc(searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn">Mở trang tìm kiếm ${esc(c.domain)} ↗</a>
                <button type="button" class="ssg-link-btn is-primary" data-ssg-open-proxy="1">⚙️ Kết nối tự động (1 phút)</button>
              </div>
            </div>`;
          priceColHtml = `<span class="ssg-badge is-proxy">🔌 Chưa nối Proxy</span>`;
        } else if (r.status === 'geo_blocked') {
          bodyHtml = `
            <div class="ssg-proxy-need-box">
              <div class="ssg-notfound-msg">${esc(c.name)} chặn IP máy chủ Mỹ của Google Apps Script. Đổi sang Proxy <strong>Cloudflare Worker (chạy tại Việt Nam)</strong> để lấy giá tự động đủ 5/5 trang.</div>
              <div class="ssg-prod-sub">
                <a href="${esc(searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn">Xem nhanh trên ${esc(c.domain)} ↗</a>
                <button type="button" class="ssg-link-btn is-primary" data-ssg-open-proxy="1">⚡ Đổi sang Cloudflare Worker (VN)</button>
              </div>
            </div>`;
          priceColHtml = `<span class="ssg-badge is-proxy">🌏 Chặn IP Mỹ (GAS)</span>`;
        } else {
          bodyHtml = `
            <div class="ssg-notfound-box">
              <div class="ssg-notfound-msg">Không kết nối được ${esc(c.name)} (${esc(r.error || 'Timeout')}).</div>
              <div class="ssg-prod-sub">
                <button type="button" class="ssg-link-btn is-primary" data-ssg-retry="${c.id}">🔄 Thử lại</button>
                <a href="${esc(searchLink)}" target="_blank" rel="noopener noreferrer" class="ssg-link-btn">Mở trên ${esc(c.domain)} ↗</a>
              </div>
            </div>`;
          priceColHtml = `<span class="ssg-badge is-err">⚠️ Lỗi kết nối</span>`;
        }

        return `
          <div class="ssg-row${isLowest ? ' is-lowest-row' : ''}${r.status === 'not_found' ? ' is-notfound-row' : ''}${r.status === 'manual_quick' ? ' is-manual-row' : ''}">
            <div class="ssg-col-brand">
              <span class="ssg-brand-bar" style="background:${c.color};"></span>
              <div class="ssg-brand-info">
                <div class="ssg-brand-name">${esc(c.name)}</div>
                <div class="ssg-brand-domain">${esc(c.domain)}</div>
                <span class="ssg-mode-tag ${c.directCors || (c.id === 'dmcl' && isDmclExtensionReady()) ? 'is-direct' : (r.source === 'cloud_cache' ? 'is-proxy-ok' : (isCloudProxyBlockedForSite(c.id) ? 'is-manual' : (getEffectiveProxyForSite(c.id) ? 'is-proxy-ok' : 'is-proxy-off')))}">
                  ${c.directCors ? '⚡ Trực tiếp' : (c.id === 'dmcl' && isDmclExtensionReady() ? '🧩 Tiện ích Chrome' : (r.source === 'cloud_cache' ? `☁️ Từ PC${r.cachedAt ? ' · ' + esc(fmtShortTime(r.cachedAt)) : ''}` : (isCloudProxyBlockedForSite(c.id) ? '👆 Xem 1 chạm' : (c.id === 'dmcl' && getEffectiveProxyForSite('dmcl') ? '🇻🇳 Proxy VN' : (hasProxy ? '🌐 Qua Proxy' : '🔌 Cần Proxy')))))}
                </span>
              </div>
            </div>
            <div class="ssg-col-body">${bodyHtml}</div>
            <div class="ssg-col-price">${priceColHtml}</div>
          </div>`;
      }).join('')
      : `
      <div class="ssg-empty-card">
        <div class="ssg-empty-ico">⚖️</div>
        <h3>Nhập hoặc bấm tên sản phẩm để so sánh giá 5 đối thủ</h3>
        <p>Hệ thống tự tìm <strong>đúng mã model / đúng phiên bản / đúng dung lượng</strong> trên <strong>Điện Máy Chợ Lớn, Nguyễn Kim, FPT Shop, CellphoneS, Viettel Store</strong>. Nếu đối thủ không kinh doanh đúng sản phẩm đó sẽ báo rõ <strong>"Không có"</strong>.</p>
      </div>`;

    host.innerHTML = `
      <div class="ssg-wrap">
        <div class="ssg-topbar">
          <div class="ssg-topbar-left">
            <div class="ssg-head-icon" aria-hidden="true">⚖️</div>
            <div>
              <h2 class="ssg-head-title">SO SÁNH GIÁ ĐỐI THỦ</h2>
              <div class="ssg-head-sub">Điện Máy Chợ Lớn · Nguyễn Kim · FPT Shop · CellphoneS · Viettel Store</div>
            </div>
          </div>
          <div class="ssg-topbar-actions ssg-desktop-only">
            <button type="button" class="ssg-btn ssg-btn-sm ${hasProxy ? ((isDmclExtensionReady() || getEffectiveProxyForSite('dmcl')) ? 'is-connected' : (isAppsScriptProxy(ssgState.proxyUrl) ? 'is-warn' : 'is-connected')) : 'is-warn'}" id="ssgBtnOpenProxy">
              ${!hasProxy ? '🟡 2/5 trực tiếp · Kết nối đủ 5 trang' : (isDmclExtensionReady() ? '🟢 Đủ 5/5 trang tự động (Tiện ích Chrome)' : (getEffectiveProxyForSite('dmcl') ? '🟢 Đủ 5/5 trang tự động (có Proxy VN)' : (isAppsScriptProxy(ssgState.proxyUrl) ? '🟢 3/5 tự động · Nâng lên Cloudflare' : '🟢 4/5 tự động · Mở khóa ĐM Chợ Lớn')))}
            </button>
          </div>
        </div>

        <section class="ssg-search-card">
          <form id="ssgSearchForm" class="ssg-search-form" autocomplete="off">
            <div class="ssg-field-main">
              <label class="ssg-label" for="ssgQueryInput">TÊN SẢN PHẨM HOẶC MÃ MODEL CẦN SO SÁNH</label>
              <input type="search" id="ssgQueryInput" class="ssg-input" value="${esc(ssgState.query)}"
                placeholder="Gõ 2-3 ký tự (VD: ip 18, ua55, daikin, reno13) để chọn nhanh..." required>
              <div id="ssgSuggestBox" class="ssg-suggest-box" role="listbox" aria-label="Gợi ý sản phẩm"></div>
            </div>
            <div class="ssg-field-price">
              <label class="ssg-label" for="ssgDmxPriceInput">GIÁ SIÊU THỊ MÌNH (TÙY CHỌN)</label>
              <input type="text" inputmode="numeric" id="ssgDmxPriceInput" class="ssg-input" value="${esc(fmtVndInput(ssgState.dmxPrice))}"
                placeholder="VD: 29.990.000">
            </div>
            <div class="ssg-field-submit">
              <button type="submit" class="ssg-btn ssg-btn-primary ssg-submit-btn" id="ssgBtnSubmit"${ssgState.searching ? ' disabled' : ''}>
                ${ssgState.searching ? '⏳ Đang so sánh...' : '🔍 So sánh giá 5 web'}
              </button>
            </div>
          </form>
          ${pinnedHtml}
          ${historyHtml}
        </section>

        ${summaryHtml}

        <section class="ssg-results-card">
          ${rowsHtml}
        </section>
      </div>

      <!-- Modal Cài đặt Proxy lấy giá tự động 5/5 trang -->
      <div id="ssgProxyModal" class="sk-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="ssgProxyTitle" aria-hidden="true">
        <div class="sk-modal-card ssg-proxy-modal-card">
          <div class="sk-modal-head">
            <h3 id="ssgProxyTitle">⚙️ Kết Nối Lấy Giá Tự Động 5/5 Trang</h3>
            <button type="button" class="sk-modal-close" id="ssgBtnCloseProxy" aria-label="Đóng">&times;</button>
          </div>
          <div class="sk-modal-body">
            <div class="ssg-proxy-explain">
              <strong>Tình trạng 5 trang:</strong>
              <span><b>Nguyễn Kim &amp; FPT Shop</b> chạy trực tiếp. <b>CellphoneS &amp; Viettel Store</b> chạy qua Cloudflare Worker. Riêng <b>Điện Máy Chợ Lớn</b> chặn toàn bộ IP nước ngoài, chỉ cần upload 1 file <code>dmcl-proxy.php</code> lên Hosting PHP Việt Nam (~15k–30k/tháng) hoặc chạy <code>dmcl-vn-proxy.js</code> trên VPS VN rồi dán link vào ô bên dưới — <b>tự động đồng bộ Cloud đủ 5/5 cho mọi thiết bị!</b></span>
            </div>

            <div class="sk-field">
              <label class="sk-label" for="ssgDmclProxyUrlInput">🇻🇳 URL Proxy IP Việt Nam cho Điện Máy Chợ Lớn (tự động 5/5)</label>
              <input type="url" id="ssgDmclProxyUrlInput" class="sk-input" value="${esc(ssgState.dmclProxyUrl)}"
                placeholder="VD: https://ten-mien-cua-ban.vn/dmcl-proxy.php hoặc https://dmcl.ten-mien.vn">
            </div>

            <div class="sk-field">
              <label class="sk-label" for="ssgProxyUrlInput">⚡ URL Proxy chính (CellphoneS &amp; Viettel Store — đã cài sẵn Cloudflare Worker)</label>
              <input type="url" id="ssgProxyUrlInput" class="sk-input" value="${esc(ssgState.proxyUrl)}"
                placeholder="https://sosanhgia-proxy.ten-ban.workers.dev">
            </div>
            <div id="ssgProxyTestStatus" class="ssg-proxy-status"></div>

            <div class="ssg-guide-tabs">
              <button type="button" class="ssg-guide-tab is-active" id="ssgGuideTabDmclVn">🇻🇳 Proxy VN ĐM Chợ Lớn (PHP / VPS)</button>
              <button type="button" class="ssg-guide-tab" id="ssgGuideTabWorker">⚡ Cloudflare Worker</button>
              <button type="button" class="ssg-guide-tab" id="ssgGuideTabGas">📄 Google Apps Script</button>
            </div>

            <div id="ssgGuidePanelDmclVn" class="ssg-guide-panel">
              <ol class="ssg-guide-steps">
                <li><b>Miễn phí 100% trên Chrome / Edge máy tính (Tiện ích Chrome):</b> Bấm nút tải gói <code>dmcl-chrome-extension.zip</code> bên dưới → giải nén → mở <code>chrome://extensions</code> → bật <b>Chế độ nhà phát triển (Developer mode)</b> → bấm <b>Tải tiện ích đã giải nén (Load unpacked)</b> chọn thư mục vừa giải nén → tải lại trang là <b>ĐM Chợ Lớn tự động hiện giá đủ 5/5</b>!</li>
                <li><b>Chạy 24/7 cho cả iPhone &amp; máy tính (Hosting PHP VN ~15k–30k/tháng hoặc VPS VN):</b> Upload <code>dmcl-proxy.php</code> lên <code>public_html</code> Hosting VN (hoặc chạy <code>dmcl-vn-proxy.js</code> trên VPS VN) rồi dán link HTTPS vào ô đầu tiên và bấm <b>Kiểm tra &amp; Lưu</b>.</li>
              </ol>
              <div class="ssg-guide-btn-row">
                <a href="dmcl-chrome-extension.zip" download class="ssg-btn ssg-btn-sm ssg-btn-primary">⬇️ Tải tiện ích Chrome miễn phí (.zip)</a>
                <button type="button" class="ssg-btn ssg-btn-sm ssg-btn-blue" id="ssgBtnCopyDmclPhp">📋 Copy PHP Hosting VN</button>
                <button type="button" class="ssg-btn ssg-btn-sm" id="ssgBtnCopyDmclNode">📋 Copy Node VPS VN</button>
              </div>
            </div>

            <div id="ssgGuidePanelWorker" class="ssg-guide-panel" style="display:none;">
              <ol class="ssg-guide-steps">
                <li>Bấm nút bên dưới để copy sẵn toàn bộ mã nguồn <code>sosanhgia-worker.js</code>.</li>
                <li>Mở <a href="https://dash.cloudflare.com" target="_blank" rel="noopener noreferrer">dash.cloudflare.com</a> → <b>Workers &amp; Pages</b> → <b>Create Worker</b> → đặt tên (VD: <code>sosanhgia-proxy</code>) → <b>Deploy</b> → <b>Edit code</b>.</li>
                <li>Xoá code mẫu, dán mã vừa copy vào → bấm <b>Deploy</b> → copy link <code>https://...workers.dev</code> dán lên ô phía trên rồi bấm <b>Kiểm tra &amp; Lưu</b>.</li>
              </ol>
              <button type="button" class="ssg-btn ssg-btn-sm ssg-btn-blue" id="ssgBtnCopyWorkerCode">📋 Copy mã Cloudflare Worker (sosanhgia-worker.js)</button>
            </div>

            <div id="ssgGuidePanelGas" class="ssg-guide-panel" style="display:none;">
              <ol class="ssg-guide-steps">
                <li>Bấm nút bên dưới để copy sẵn toàn bộ mã nguồn <code>sosanhgia-proxy.gs</code>.</li>
                <li>Mở <a href="https://script.google.com" target="_blank" rel="noopener noreferrer">script.google.com</a> → <b>Dự án mới</b> → xoá code mẫu → dán mã vào → bấm Lưu.</li>
                <li>Bấm <b>Triển khai (Deploy)</b> → <b>Tùy chọn triển khai mới</b> → Loại: <b>Ứng dụng web</b> → Người có quyền truy cập: <b>Bất kỳ ai (Anyone)</b> → <b>Triển khai</b> → copy link <code>.../exec</code> dán lên ô phía trên.</li>
              </ol>
              <button type="button" class="ssg-btn ssg-btn-sm ssg-btn-blue" id="ssgBtnCopyGasCode">📋 Copy mã Google Apps Script (sosanhgia-proxy.gs)</button>
            </div>
          </div>
          <div class="sk-modal-foot">
            <button type="button" class="sk-btn" id="ssgBtnCancelProxy">Đóng</button>
            <button type="button" class="sk-btn sk-btn-primary" id="ssgBtnSaveProxy">🧪 Kiểm tra &amp; Lưu (Đồng bộ Cloud)</button>
          </div>
        </div>
      </div>`;

    bindRenderedEvents(host);
  }

  function bindRenderedEvents(host) {
    const form = document.getElementById('ssgSearchForm');
    const qInp = document.getElementById('ssgQueryInput');
    const dmxInp = document.getElementById('ssgDmxPriceInput');
    if (dmxInp) {
      dmxInp.addEventListener('input', () => {
        const rawDigits = dmxInp.value.replace(/[^\d]/g, '');
        const n = Number(rawDigits) || 0;
        ssgState.dmxPrice = n;
        dmxInp.value = n ? n.toLocaleString('vi-VN') : '';
      });
    }
    if (qInp) {
      qInp.addEventListener('input', () => {
        requestLiveSuggestions(qInp.value);
      });
      qInp.addEventListener('focus', () => {
        if (qInp.value.trim().length >= 2) requestLiveSuggestions(qInp.value);
      });
      qInp.addEventListener('keydown', (e) => {
        if (!suggestState.open || !suggestState.items.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          suggestState.activeIdx = (suggestState.activeIdx + 1) % suggestState.items.length;
          renderSuggestBox();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          suggestState.activeIdx = (suggestState.activeIdx - 1 + suggestState.items.length) % suggestState.items.length;
          renderSuggestBox();
        } else if (e.key === 'Enter' && suggestState.activeIdx >= 0) {
          e.preventDefault();
          pickSuggestionByIdx(suggestState.activeIdx);
        } else if (e.key === 'Escape') {
          closeSuggestBox();
        }
      });
    }
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        closeSuggestBox();
        const q = qInp ? qInp.value.trim() : '';
        const p = dmxInp ? parseVndNum(dmxInp.value) : 0;
        runCompareSearch(q, p);
      });
    }

    host.querySelectorAll('[data-ssg-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = btn.getAttribute('data-ssg-pick') || '';
        const p = parseVndNum(btn.getAttribute('data-ssg-dmx'));
        runCompareSearch(name, p || ssgState.dmxPrice);
      });
    });

    host.querySelectorAll('[data-ssg-unpin]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        removePinnedById(btn.getAttribute('data-ssg-unpin') || '');
      });
    });

    host.querySelectorAll('[data-ssg-var-site]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const siteId = btn.getAttribute('data-ssg-var-site');
        const idx = parseInt(btn.getAttribute('data-ssg-var-idx'), 10) || 0;
        ssgState.selectedVariantIdx[siteId] = idx;
        renderView();
      });
    });

    host.querySelectorAll('[data-ssg-near]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const siteId = btn.getAttribute('data-ssg-near');
        ssgState.expandedNear[siteId] = !ssgState.expandedNear[siteId];
        renderView();
      });
    });

    host.querySelectorAll('[data-ssg-retry]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const siteId = btn.getAttribute('data-ssg-retry');
        runCompareSearch(ssgState.query, ssgState.dmxPrice, siteId, true);
      });
    });

    host.querySelectorAll('[data-ssg-open-proxy]').forEach((btn) => {
      btn.addEventListener('click', () => openProxyModal());
    });

    host.querySelectorAll('[data-ssg-open-dmcl-proxy]').forEach((btn) => {
      btn.addEventListener('click', () => openProxyModal('dmcl_vn'));
    });

    host.querySelectorAll('[data-ssg-manual-inp]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const digits = inp.value.replace(/[^\d]/g, '');
        const n = Number(digits) || 0;
        inp.value = n ? n.toLocaleString('vi-VN') : '';
      });
    });

    host.querySelectorAll('[data-ssg-manual-form]').forEach((mf) => {
      mf.addEventListener('submit', (e) => {
        e.preventDefault();
        const siteId = mf.getAttribute('data-ssg-manual-form');
        const inp = mf.querySelector('[data-ssg-manual-inp]');
        applyManualSitePrice(siteId, inp ? inp.value : '');
      });
    });

    host.querySelectorAll('[data-ssg-manual-none]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyManualSiteNotFound(btn.getAttribute('data-ssg-manual-none'));
      });
    });

    host.querySelectorAll('[data-ssg-manual-reset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        resetManualSite(btn.getAttribute('data-ssg-manual-reset'));
      });
    });

    const btnOpenProxy = document.getElementById('ssgBtnOpenProxy');
    const btnCloseProxy = document.getElementById('ssgBtnCloseProxy');
    const btnCancelProxy = document.getElementById('ssgBtnCancelProxy');
    const btnSaveProxy = document.getElementById('ssgBtnSaveProxy');
    const proxyModal = document.getElementById('ssgProxyModal');
    const tabDmclVn = document.getElementById('ssgGuideTabDmclVn');
    const tabWorker = document.getElementById('ssgGuideTabWorker');
    const tabGas = document.getElementById('ssgGuideTabGas');
    const btnCopyDmclPhp = document.getElementById('ssgBtnCopyDmclPhp');
    const btnCopyDmclNode = document.getElementById('ssgBtnCopyDmclNode');
    const btnCopyWorker = document.getElementById('ssgBtnCopyWorkerCode');
    const btnCopyGas = document.getElementById('ssgBtnCopyGasCode');

    if (btnOpenProxy) btnOpenProxy.addEventListener('click', () => openProxyModal());
    if (btnCloseProxy) btnCloseProxy.addEventListener('click', closeProxyModal);
    if (btnCancelProxy) btnCancelProxy.addEventListener('click', closeProxyModal);
    if (btnSaveProxy) btnSaveProxy.addEventListener('click', testAndSaveProxyUrl);
    if (proxyModal) {
      proxyModal.addEventListener('click', (e) => {
        if (e.target === proxyModal) closeProxyModal();
      });
    }
    if (tabDmclVn) tabDmclVn.addEventListener('click', () => { ssgState.proxyGuideTab = 'dmcl_vn'; renderProxyGuideTab(); });
    if (tabWorker) tabWorker.addEventListener('click', () => { ssgState.proxyGuideTab = 'worker'; renderProxyGuideTab(); });
    if (tabGas) tabGas.addEventListener('click', () => { ssgState.proxyGuideTab = 'gas'; renderProxyGuideTab(); });
    if (btnCopyDmclPhp) btnCopyDmclPhp.addEventListener('click', () => copyProxySourceFile('dmcl-proxy.php', 'PHP Hosting VN (dmcl-proxy.php)'));
    if (btnCopyDmclNode) btnCopyDmclNode.addEventListener('click', () => copyProxySourceFile('dmcl-vn-proxy.js', 'Node.js VPS VN (dmcl-vn-proxy.js)'));
    if (btnCopyWorker) btnCopyWorker.addEventListener('click', () => copyProxySourceFile('sosanhgia-worker.js', 'Cloudflare Worker'));
    if (btnCopyGas) btnCopyGas.addEventListener('click', () => copyProxySourceFile('sosanhgia-proxy.gs', 'Google Apps Script'));

    const btnRe = document.getElementById('ssgBtnReSearch');
    const btnPin = document.getElementById('ssgBtnPinProduct');
    const btnCopy = document.getElementById('ssgBtnCopyZalo');
    const btnPng = document.getElementById('ssgBtnExportPng');
    if (btnRe) btnRe.addEventListener('click', () => runCompareSearch(ssgState.query, ssgState.dmxPrice, '', true));
    if (btnPin) btnPin.addEventListener('click', togglePinCurrentProduct);
    if (btnCopy) btnCopy.addEventListener('click', copyZaloReport);
    if (btnPng) btnPng.addEventListener('click', exportComparePng);
  }

  function init() {
    if (ssgState.initialized) return;
    if (!document.getElementById('sectionSoSanhGia')) return;
    ssgState.initialized = true;
    loadLocalState();
    initDmclExtensionBridge();
    renderView();
    startCloudConfigSync();
    if (typeof document !== 'undefined') {
      document.addEventListener('click', (e) => {
        const target = e && e.target;
        if (target && typeof target.closest === 'function' && target.closest('.ssg-field-main')) return;
        closeSuggestBox();
      });
    }
  }

  function onOpen() {
    init();
    renderView();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  window.SoSanhGiaModule = {
    onOpen,
    runCompareSearch,
    matchStrictProduct,
    parseQueryProfile,
    scoreCandidateAgainstProfile,
    expandSuggestionQuery,
    cleanSuggestionQueryName,
    applyManualSitePrice,
    applyManualSiteNotFound,
    resetManualSite,
    lookupDmclCloudCache,
    publishDmclToCloudCache,
    COMPETITORS,
    getState: () => ({
      proxyUrl: ssgState.proxyUrl,
      dmclProxyUrl: ssgState.dmclProxyUrl,
      dmclExtReady: isDmclExtensionReady(),
      query: ssgState.query,
      dmxPrice: ssgState.dmxPrice,
      results: ssgState.results
    })
  };
})();
