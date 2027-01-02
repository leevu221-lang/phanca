#!/usr/bin/env node
/**
 * ============================================================================
 * VIETNAM NODE.JS PROXY — ĐIỆN MÁY CHỢ LỚN (KHÔNG CẦN NPM INSTALL, NODE >= 18)
 * - Chạy trên bất kỳ VPS Việt Nam nào (Vietnix, AZDIGI, Viettel IDC...)
 *   hoặc trên máy tính/Mac ở Việt Nam kèm Cloudflare Tunnel (cloudflared).
 * - Tích hợp sẵn Cache RAM 3 phút + Gộp request trùng (Request Coalescing)
 *   + hỗ trợ ?ping=1, ?q=..., &fresh=1.
 *
 * CÁCH CHẠY TRÊN VPS VIỆT NAM:
 *   PORT=8787 node dmcl-vn-proxy.js
 *   (hoặc chạy nền 24/7: pm2 start dmcl-vn-proxy.js --name dmcl-proxy)
 *
 * CÁCH MỞ HTTPS MIỄN PHÍ KHÔNG CẦN NGINX/SSL (DÙNG CLOUDFLARE TUNNEL):
 *   cloudflared tunnel --url http://127.0.0.1:8787
 * ============================================================================
 */

'use strict';

const http = require('http');

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '0.0.0.0';
const CACHE_TTL_MS = 180 * 1000;
const MAX_CACHE_ENTRIES = 500;
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SITE_CACHE = new Map();
const IN_FLIGHT = new Map();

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

function setSiteCache(key, data) {
  if (SITE_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldest = SITE_CACHE.keys().next().value;
    if (oldest) SITE_CACHE.delete(oldest);
  }
  SITE_CACHE.set(key, { data, ts: Date.now() });
}

async function searchDMCL(query) {
  const slug = stripVnSlug(query);
  const k1 = String(query || '').trim().replace(/\s+/g, '-');
  const url = `https://dienmaycholon.com/api/product/result?k=${encodeURIComponent(slug)}&k1=${encodeURIComponent(k1)}&offset=20`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8500);
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': UA,
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
        'Referer': 'https://dienmaycholon.com/',
        'X-Requested-With': 'XMLHttpRequest'
      },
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
    return { ok: true, items };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDmclWithCache(query, forceFresh) {
  const key = stripVn(query).replace(/\s+/g, ' ').trim();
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
      const res = await searchDMCL(query);
      if (res && res.ok) setSiteCache(key, res);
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

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept'
    });
    res.end();
    return;
  }

  const u = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (u.searchParams.get('ping') === '1') {
    sendJson(res, 200, {
      ok: true,
      service: 'dmcl-vn-node-proxy',
      region: 'VN',
      cacheTtlSec: Math.round(CACHE_TTL_MS / 1000),
      cacheSize: SITE_CACHE.size,
      sites: ['dmcl']
    }, { 'Cache-Control': 'no-store' });
    return;
  }

  const q = (u.searchParams.get('q') || '').trim();
  if (!q || q.length < 2) {
    sendJson(res, 400, { ok: false, error: 'Thiếu từ khóa tìm kiếm (q).' });
    return;
  }

  const forceFresh = u.searchParams.get('fresh') === '1';
  const dmclRes = await fetchDmclWithCache(q, forceFresh);
  const cacheHeader = dmclRes.cached ? 'HIT' : 'MISS';

  sendJson(res, 200, {
    ok: true,
    query: q,
    ts: Date.now(),
    cache: cacheHeader,
    results: { dmcl: dmclRes }
  }, {
    'Cache-Control': forceFresh ? 'no-store' : 'public, max-age=180',
    'X-SSG-Cache': cacheHeader
  });
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`[dmcl-vn-proxy] Listening on http://${HOST}:${PORT} (VN IP proxy for dienmaycholon.com)`);
  });
}

module.exports = { searchDMCL, fetchDmclWithCache, server };
