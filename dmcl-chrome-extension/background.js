'use strict';

const CACHE_TTL_MS = 180 * 1000;
const DMCL_CACHE = new Map();

function stripVn(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function stripVnSlug(str) {
  return stripVn(str).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

function parseVndNum(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  const s = String(raw || '').trim();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
  }
  const n = Number(s.replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function searchDMCL(query, forceFresh) {
  const key = stripVn(query).replace(/\s+/g, ' ').trim();
  const now = Date.now();
  if (!forceFresh) {
    const hit = DMCL_CACHE.get(key);
    if (hit && (now - hit.ts) < CACHE_TTL_MS) {
      return { ok: true, items: hit.items, cached: true };
    }
  }

  const slug = stripVnSlug(query);
  const k1 = String(query || '').trim().replace(/\s+/g, '-');
  const url = `https://dienmaycholon.com/api/product/result?k=${encodeURIComponent(slug)}&k1=${encodeURIComponent(k1)}&offset=20`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/json, text/plain, */*',
        'X-Requested-With': 'XMLHttpRequest'
      },
      cache: forceFresh ? 'no-store' : 'default',
      signal: ctrl.signal
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    const hits = (json && json.data && json.data.hits && json.data.hits.hits) || [];
    const items = hits.map((h) => {
      const s = (h && h._source) || {};
      const discPrice = parseVndNum(s.discount);
      const listPrice = parseVndNum(s.saleprice || s.price_market || s.price);
      const salePrice = (discPrice > 0 && (!listPrice || discPrice <= listPrice)) ? discPrice : listPrice;
      const origPrice = (listPrice > salePrice) ? listPrice : 0;
      const cateAlias = String(s.cate_alias || '').replace(/^\/+|\/+$/g, '');
      const alias = String(s.alias || '').replace(/^\/+|\/+$/g, '');
      const link = alias ? `https://dienmaycholon.com/${cateAlias ? cateAlias + '/' : ''}${alias}` : '';
      const pic = s.picture
        ? (String(s.picture).startsWith('http') ? s.picture : `https://cdn11.dienmaycholon.vn/filewebdmclnew/DMCL21/Picture/Apro/Apro_product_${s.id}/${s.picture}`)
        : '';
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

    if (DMCL_CACHE.size >= 150) {
      const oldest = DMCL_CACHE.keys().next().value;
      if (oldest) DMCL_CACHE.delete(oldest);
    }
    DMCL_CACHE.set(key, { items, ts: Date.now() });
    return { ok: true, items, cached: false };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err), items: [] };
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'SSG_DMCL_SEARCH') return false;
  searchDMCL(msg.query || '', Boolean(msg.forceFresh))
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: String(err && err.message ? err.message : err), items: [] }));
  return true; // giữ kênh bất đồng bộ cho sendResponse
});
