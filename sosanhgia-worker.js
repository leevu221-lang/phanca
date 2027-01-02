/**
 * ============================================================================
 * CLOUDFLARE WORKER PROXY — SO SÁNH GIÁ ĐỐI THỦ (5 TRANG WEB VN)
 * - Hỗ trợ đồng thời: Điện Máy Chợ Lớn, Nguyễn Kim, FPT Shop, CellphoneS, Viettel Store
 * - Gói Cloudflare Workers Free: 100.000 lượt/ngày, miễn phí 100%, không cần thẻ.
 *
 * HƯỚNG DẪN TRIỂN KHAI (1 PHÚT):
 * 1. Vào https://dash.cloudflare.com -> Workers & Pages -> Create -> Create Worker
 * 2. Đặt tên (VD: sosanhgia-proxy) -> Deploy -> Edit code
 * 3. Xoá code mặc định, dán toàn bộ file này vào -> bấm Deploy
 * 4. Copy URL dạng https://sosanhgia-proxy.<ten-ban>.workers.dev
 *    và dán vào nút "⚙️ Kết nối lấy giá 5 trang" trong công cụ So Sánh Giá.
 * ============================================================================
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Content-Type': 'application/json; charset=utf-8'
};

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const CACHE_TTL_MS = 180 * 1000; // Lưu tạm 3 phút trong RAM Worker (chạy ngay trên *.workers.dev)
const MAX_CACHE_ENTRIES = 450;
const SITE_CACHE = new Map(); // key -> { data, ts }
const IN_FLIGHT = new Map();  // key -> Promise (gộp nhiều request trùng đang chạy thành 1)

function normalizeCacheQuery(q) {
  return String(q || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function setSiteCache(key, data) {
  if (SITE_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = SITE_CACHE.keys().next().value;
    if (oldestKey) SITE_CACHE.delete(oldestKey);
  }
  SITE_CACHE.set(key, { data, ts: Date.now() });
}

function stripVnSlug(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

function decodeHtmlEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// 1. ĐIỆN MÁY CHỢ LỚN (dienmaycholon.com)
async function searchDMCL(query) {
  const slug = stripVnSlug(query);
  const k1 = String(query || '').trim().replace(/\s+/g, '-');
  const url = `https://dienmaycholon.com/api/product/result?k=${encodeURIComponent(slug)}&k1=${encodeURIComponent(k1)}&offset=20`;
  const resp = await fetchWithTimeout(url, {
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      'Referer': 'https://dienmaycholon.com/',
      'X-Requested-With': 'XMLHttpRequest'
    }
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  const hits = (json && json.data && json.data.hits && json.data.hits.hits) || [];
  const items = hits.map((h) => {
    const s = h && h._source ? h._source : {};
    const discPrice = parseVndNum(s.discount);
    const listPrice = parseVndNum(s.saleprice || s.price_market || s.price);
    const salePrice = (discPrice > 0 && (!listPrice || discPrice <= listPrice)) ? discPrice : listPrice;
    const origPrice = (listPrice > salePrice) ? listPrice : 0;
    const cateAlias = String(s.cate_alias || '').replace(/^\/+|\/+$/g, '');
    const alias = String(s.alias || '').replace(/^\/+|\/+$/g, '');
    const link = alias ? `https://dienmaycholon.com/${cateAlias ? cateAlias + '/' : ''}${alias}` : '';
    const pic = s.picture ? (String(s.picture).startsWith('http') ? s.picture : `https://cdn11.dienmaycholon.vn/filewebdmclnew/DMCL21/Picture/Apro/Apro_product_${s.id}/${s.picture}`) : '';
    return {
      name: String(s.name || s.name_desktop || '').trim(),
      sku: String(s.code || s.sap_code || '').trim(),
      price: salePrice,
      originalPrice: origPrice,
      url: link,
      image: pic,
      condition: 'new',
      inStock: s.check_an_gia !== 1 && salePrice > 0
    };
  }).filter((it) => it.name);
  return { ok: true, items };
}

// 2. NGUYỄN KIM (nguyenkim.com via catalog.pico.vn legal entity NK)
async function searchNguyenKim(query) {
  const url = `https://catalog.pico.vn/user/api/products?fullTextSearch=${encodeURIComponent(query)}&limit=20&page=1`;
  const resp = await fetchWithTimeout(url, {
    headers: { 'User-Agent': UA, 'Accept': 'application/json', 'x-legal-entity-code': 'NK' }
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  const list = (json && json.data && Array.isArray(json.data.data)) ? json.data.data : [];
  const items = list.map((it) => {
    const nm = (it.name && (it.name.vi || it.name.en)) || (typeof it.name === 'string' ? it.name : '');
    const salePrice = parseVndNum(it.salePrice || it.finalPrice || it.mediaPrice || it.price);
    const origPrice = parseVndNum(it.price || it.mediaPrice || it.salePrice);
    const slugs = it.slugs || {};
    const slugVi = (slugs.value && (slugs.value.vi || slugs.value.en)) || '';
    const postfix = slugs.postfix || '';
    const link = slugVi ? `https://www.nguyenkim.com/${slugVi.replace(/^\/+/, '')}${postfix}` : '';
    return {
      name: String(nm || '').trim(),
      sku: String(it.code || it.model || '').trim(),
      price: salePrice,
      originalPrice: origPrice > salePrice ? origPrice : 0,
      url: link,
      image: String(it.thumbnail || '').trim(),
      condition: 'new',
      inStock: it.stockStatus ? it.stockStatus !== 'outOfStock' : salePrice > 0
    };
  }).filter((it) => it.name);
  return { ok: true, items };
}

// 3. FPT SHOP (fptshop.com.vn)
async function searchFptShop(query) {
  const url = 'https://papi.fptshop.com.vn/gw/v1/public/fulltext-search-service/search';
  const resp = await fetchWithTimeout(url, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'order-channel': '1'
    },
    body: JSON.stringify({ keyword: query, skipCount: 0, maxResultCount: 18, pipeline: 'Normal' })
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  const rawItems = (json && Array.isArray(json.items)) ? json.items : [];
  const items = [];
  rawItems.forEach((it) => {
    const baseName = String(it.name || '').trim();
    const baseSlug = String(it.slug || '').replace(/^\/+/, '');
    const baseImg = (it.image && it.image.src) || '';
    const skus = Array.isArray(it.skus) && it.skus.length ? it.skus : null;
    if (skus) {
      skus.forEach((sk) => {
        const skName = String(sk.displayName || sk.name || baseName).trim();
        const price = parseVndNum(sk.currentPrice || sk.price || it.currentPrice || it.price);
        const orig = parseVndNum(sk.originalPrice || it.originalPrice || price);
        const slug = String(sk.slug || baseSlug).replace(/^\/+/, '');
        items.push({
          name: skName || baseName,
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
  return { ok: true, items };
}

// 4. CELLPHONES (cellphones.com.vn — province 30 = TP.HCM / Miền Nam)
async function searchCellphoneS(query) {
  const safeTerms = String(query || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').trim();
  const gql = `query advanced_search { advanced_search(user_query: { terms: "${safeTerms}", province: 30 }, page: 1) { meta { total } products { product_id name product_condition sku url_path price special_price display_price display_root_price thumbnail stock_available_id } } }`;
  const resp = await fetchWithTimeout('https://api.cellphones.com.vn/graphql-search/v2/graphql/query', {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ query: gql })
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const json = await resp.json();
  const products = (json && json.data && json.data.advanced_search && Array.isArray(json.data.advanced_search.products))
    ? json.data.advanced_search.products
    : [];
  const items = products.map((p) => {
    const salePrice = parseVndNum(p.special_price || p.display_price || p.price);
    const origPrice = parseVndNum(p.display_root_price || p.price || salePrice);
    const urlPath = String(p.url_path || '').replace(/^\/+/, '');
    const thumb = p.thumbnail
      ? (String(p.thumbnail).startsWith('http') ? p.thumbnail : `https://cdn2.cellphones.com.vn/358x/media/catalog/product${p.thumbnail}`)
      : '';
    const condNorm = String(p.product_condition || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase()
      .trim();
    const isOld = Boolean(condNorm && !condNorm.includes('new') && !condNorm.includes('moi') && condNorm !== '1');
    return {
      name: String(p.name || '').trim(),
      sku: String(p.sku || '').trim(),
      price: salePrice,
      originalPrice: origPrice > salePrice ? origPrice : 0,
      url: urlPath ? `https://cellphones.com.vn/${urlPath}` : '',
      image: thumb,
      condition: isOld ? 'used' : 'new',
      inStock: salePrice > 0
    };
  }).filter((it) => it.name);
  return { ok: true, items };
}

// 5. VIETTEL STORE (viettelstore.vn)
async function searchViettelStore(query) {
  const body = new URLSearchParams({
    path: 'ProductList5Col2026',
    PaginationVisiable: '0',
    CatID: '',
    ManID: '0',
    Tags: '',
    KeyWord: query,
    PageSize: '20',
    CurrentPage: '1',
    SpecOrder: '',
    SpecFilter: '',
    FeatureFilter: '',
    PriceFrom: '-1',
    PriceTo: '-1',
    isHot: ''
  }).toString();
  const resp = await fetchWithTimeout('https://viettelstore.vn/Site/_Sys/GetUserControlAsync.aspx', {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html, */*; q=0.01',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Origin': 'https://viettelstore.vn',
      'Referer': 'https://viettelstore.vn/ket-qua-tim-kiem.html',
      'X-Requested-With': 'XMLHttpRequest'
    },
    body
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  const html = await resp.text();
  const blocks = html.match(/<!--\s*BEGIN Item\d+\s*-->[\s\S]*?<!--\s*END Item\d+\s*-->/g) || [];
  const items = blocks.map((b) => {
    const hrefM = b.match(/<a[^>]+href="([^"]+)"/i);
    const nameM = b.match(/data-name="([^"]+)"/i) || b.match(/<h[234][^>]*>([\s\S]*?)<\/h[234]>/i);
    const dpriceM = b.match(/data-price="([^"]+)"/i);
    const priceDivM = b.match(/<div class="price"[^>]*>([\s\S]*?)<\/div>/i);
    const oldDivM = b.match(/<div class="price-old"[^>]*>([\s\S]*?)<\/div>/i);
    const imgM = b.match(/<img[^>]+src="([^"]*ProductImage[^"]*)"/i);
    const name = decodeHtmlEntities(nameM ? nameM[1].replace(/<[^>]+>/g, '') : '');
    const priceFromText = parseVndNum(priceDivM ? priceDivM[1].replace(/<[^>]+>/g, '') : '');
    const priceFromAttr = parseVndNum(dpriceM ? dpriceM[1] : '');
    const salePrice = priceFromText || priceFromAttr;
    const origPrice = parseVndNum(oldDivM ? oldDivM[1].replace(/<[^>]+>/g, '') : '');
    const rawHref = hrefM ? hrefM[1].trim() : '';
    const link = rawHref ? (rawHref.startsWith('http') ? rawHref : `https://viettelstore.vn${rawHref.startsWith('/') ? '' : '/'}${rawHref}`) : '';
    return {
      name,
      sku: '',
      price: salePrice,
      originalPrice: origPrice > salePrice ? origPrice : 0,
      url: link,
      image: imgM ? imgM[1].trim() : '',
      condition: 'new',
      inStock: salePrice > 0
    };
  }).filter((it) => it.name);
  return { ok: true, items };
}

const SITE_HANDLERS = {
  dmcl: searchDMCL,
  nguyenkim: searchNguyenKim,
  fptshop: searchFptShop,
  cellphones: searchCellphoneS,
  viettelstore: searchViettelStore
};

async function fetchSiteWithCache(siteId, query, forceFresh) {
  const key = `${siteId}|${normalizeCacheQuery(query)}`;
  const now = Date.now();
  if (!forceFresh) {
    const hit = SITE_CACHE.get(key);
    if (hit && (now - hit.ts) < CACHE_TTL_MS) {
      return { ...hit.data, cached: true, cacheAgeSec: Math.round((now - hit.ts) / 1000) };
    }
    const pending = IN_FLIGHT.get(key);
    if (pending) {
      const res = await pending;
      return { ...res, cached: true, coalesced: true };
    }
  }
  const job = (async () => {
    try {
      const res = await SITE_HANDLERS[siteId](query);
      if (res && res.ok) {
        setSiteCache(key, res);
      }
      return { ...res, cached: false };
    } catch (err) {
      return { ok: false, error: String(err && err.message ? err.message : err), items: [], cached: false };
    } finally {
      IN_FLIGHT.delete(key);
    }
  })();
  IN_FLIGHT.set(key, job);
  return await job;
}

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const u = new URL(request.url);
    if (u.searchParams.get('ping') === '1') {
      return new Response(JSON.stringify({
        ok: true,
        service: 'sosanhgia-worker',
        cacheTtlSec: Math.round(CACHE_TTL_MS / 1000),
        cacheSize: SITE_CACHE.size,
        sites: Object.keys(SITE_HANDLERS)
      }), { headers: { ...CORS_HEADERS, 'Cache-Control': 'no-store' } });
    }
    const q = (u.searchParams.get('q') || '').trim();
    if (!q || q.length < 2) {
      return new Response(JSON.stringify({ ok: false, error: 'Thiếu từ khóa tìm kiếm (q).' }), { status: 400, headers: CORS_HEADERS });
    }
    const siteParam = (u.searchParams.get('site') || 'all').toLowerCase().trim();
    const forceFresh = u.searchParams.get('fresh') === '1';
    const targetSites = siteParam === 'all'
      ? Object.keys(SITE_HANDLERS)
      : siteParam.split(',').map((s) => s.trim()).filter((s) => SITE_HANDLERS[s]);

    if (!targetSites.length) {
      return new Response(JSON.stringify({ ok: false, error: 'Site không hợp lệ.' }), { status: 400, headers: CORS_HEADERS });
    }

    const entries = await Promise.all(
      targetSites.map(async (siteId) => [siteId, await fetchSiteWithCache(siteId, q, forceFresh)])
    );

    const results = {};
    let hitCount = 0;
    entries.forEach(([k, v]) => {
      results[k] = v;
      if (v && v.cached) hitCount++;
    });

    const cacheStatus = hitCount === entries.length ? 'HIT' : (hitCount > 0 ? 'PARTIAL' : 'MISS');
    const respHeaders = {
      ...CORS_HEADERS,
      'Cache-Control': forceFresh ? 'no-store' : 'public, max-age=180',
      'X-SSG-Cache': cacheStatus
    };

    return new Response(JSON.stringify({ ok: true, query: q, ts: Date.now(), cache: cacheStatus, results }), { headers: respHeaders });
  }
};
