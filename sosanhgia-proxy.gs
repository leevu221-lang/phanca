/**
 * ============================================================================
 * GOOGLE APPS SCRIPT PROXY — SO SÁNH GIÁ ĐỐI THỦ (MIỄN PHÍ 100%, KHÔNG CẦN THẺ)
 * - Hỗ trợ lấy giá trực tiếp cả 5 trang: Điện Máy Chợ Lớn, Nguyễn Kim,
 *   FPT Shop, CellphoneS, Viettel Store bằng UrlFetchApp.fetchAll (song song).
 *
 * HƯỚNG DẪN TRIỂN KHAI (1 PHÚT):
 * 1. Mở https://script.google.com -> Dự án mới (New Project)
 * 2. Xoá code mặc định, dán toàn bộ file này vào -> bấm Lưu (Ctrl+S)
 * 3. Bấm "Triển khai" (Deploy) -> "Tùy chọn triển khai mới" (New deployment)
 *    - Loại: Ứng dụng web (Web app)
 *    - Thực thi với tư cách: Tôi (Me)
 *    - Người có quyền truy cập: Bất kỳ ai (Anyone)
 * 4. Bấm Triển khai -> Cấp quyền -> Copy URL dạng:
 *    https://script.google.com/macros/s/.../exec
 * 5. Dán URL đó vào nút "⚙️ Kết nối lấy giá 5 trang" trong So Sánh Giá Đối Thủ.
 * ============================================================================
 */

var SSG_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (params.ping === '1') {
    return jsonOut({
      ok: true,
      service: 'sosanhgia-apps-script',
      sites: ['dmcl', 'nguyenkim', 'fptshop', 'cellphones', 'viettelstore']
    });
  }
  var q = String(params.q || '').trim();
  if (!q || q.length < 2) {
    return jsonOut({ ok: false, error: 'Thiếu từ khóa tìm kiếm (q).' });
  }
  var siteParam = String(params.site || 'all').toLowerCase().trim();
  var allIds = ['dmcl', 'nguyenkim', 'fptshop', 'cellphones', 'viettelstore'];
  var targetIds = siteParam === 'all'
    ? allIds
    : siteParam.split(',').map(function (s) { return s.trim(); }).filter(function (s) { return allIds.indexOf(s) !== -1; });

  if (!targetIds.length) {
    return jsonOut({ ok: false, error: 'Site không hợp lệ.' });
  }

  var reqs = targetIds.map(function (id) { return buildRequestForSite(id, q); });
  var responses = [];
  try {
    responses = UrlFetchApp.fetchAll(reqs);
  } catch (batchErr) {
    // Fallback chạy từng trang nếu 1 trang bị lỗi TLS/timeout
    responses = reqs.map(function (req) {
      try {
        return UrlFetchApp.fetch(req.url, req);
      } catch (singleErr) {
        return { __err: String(singleErr) };
      }
    });
  }

  var results = {};
  for (var i = 0; i < targetIds.length; i++) {
    var id = targetIds[i];
    var resp = responses[i];
    if (!resp || resp.__err) {
      results[id] = { ok: false, error: resp ? resp.__err : 'Timeout', items: [] };
      continue;
    }
    try {
      var code = resp.getResponseCode();
      var text = resp.getContentText('UTF-8');
      if (code < 200 || code >= 300) {
        results[id] = { ok: false, error: 'HTTP ' + code, items: [] };
      } else {
        results[id] = parseResponseForSite(id, text);
      }
    } catch (parseErr) {
      results[id] = { ok: false, error: String(parseErr), items: [] };
    }
  }

  return jsonOut({ ok: true, query: q, ts: Date.now(), results: results });
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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
  if (typeof raw === 'number') return isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  var s = String(raw || '').trim();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(s)) {
    var n = Number(s);
    return isFinite(n) && n > 0 ? Math.round(n) : 0;
  }
  var n2 = Number(s.replace(/[^\d]/g, ''));
  return isFinite(n2) && n2 > 0 ? n2 : 0;
}

function decodeHtml(s) {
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

function buildRequestForSite(siteId, q) {
  if (siteId === 'dmcl') {
    var slug = stripVnSlug(q);
    var k1 = q.replace(/\s+/g, '-');
    return {
      url: 'https://dienmaycholon.com/api/product/result?k=' + encodeURIComponent(slug) + '&k1=' + encodeURIComponent(k1) + '&offset=20',
      method: 'get',
      muteHttpExceptions: true,
      headers: { 'User-Agent': SSG_UA, 'Accept': 'application/json', 'Referer': 'https://dienmaycholon.com/' }
    };
  }
  if (siteId === 'nguyenkim') {
    return {
      url: 'https://catalog.pico.vn/user/api/products?fullTextSearch=' + encodeURIComponent(q) + '&limit=20&page=1',
      method: 'get',
      muteHttpExceptions: true,
      headers: { 'User-Agent': SSG_UA, 'Accept': 'application/json', 'x-legal-entity-code': 'NK' }
    };
  }
  if (siteId === 'fptshop') {
    return {
      url: 'https://papi.fptshop.com.vn/gw/v1/public/fulltext-search-service/search',
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      headers: { 'User-Agent': SSG_UA, 'Accept': 'application/json', 'order-channel': '1' },
      payload: JSON.stringify({ keyword: q, skipCount: 0, maxResultCount: 18, pipeline: 'Normal' })
    };
  }
  if (siteId === 'cellphones') {
    var safeTerms = q.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    var gql = 'query advanced_search { advanced_search(user_query: { terms: "' + safeTerms + '", province: 30 }, page: 1) { meta { total } products { product_id name product_condition sku url_path price special_price display_price display_root_price thumbnail stock_available_id } } }';
    return {
      url: 'https://api.cellphones.com.vn/graphql-search/v2/graphql/query',
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      headers: { 'User-Agent': SSG_UA, 'Accept': 'application/json' },
      payload: JSON.stringify({ query: gql })
    };
  }
  // viettelstore
  return {
    url: 'https://viettelstore.vn/Site/_Sys/GetUserControlAsync.aspx',
    method: 'post',
    contentType: 'application/x-www-form-urlencoded; charset=UTF-8',
    muteHttpExceptions: true,
    validateHttpsCertificates: false,
    headers: { 'User-Agent': SSG_UA, 'Referer': 'https://viettelstore.vn/ket-qua-tim-kiem.html' },
    payload: 'path=ProductList5Col2026&PaginationVisiable=0&CatID=&ManID=0&Tags=&KeyWord=' + encodeURIComponent(q) + '&PageSize=20&CurrentPage=1&SpecOrder=&SpecFilter=&FeatureFilter=&PriceFrom=-1&PriceTo=-1&isHot='
  };
}

function parseResponseForSite(siteId, text) {
  if (siteId === 'dmcl') {
    var d = JSON.parse(text);
    var hits = (d && d.data && d.data.hits && d.data.hits.hits) || [];
    var items = hits.map(function (h) {
      var s = (h && h._source) || {};
      var disc = parseVndNum(s.discount);
      var list = parseVndNum(s.saleprice || s.price_market || s.price);
      var sale = (disc > 0 && (!list || disc <= list)) ? disc : list;
      var orig = (list > sale) ? list : 0;
      var ca = String(s.cate_alias || '').replace(/^\/+|\/+$/g, '');
      var al = String(s.alias || '').replace(/^\/+|\/+$/g, '');
      var pic = s.picture ? (String(s.picture).indexOf('http') === 0 ? s.picture : 'https://cdn11.dienmaycholon.vn/filewebdmclnew/DMCL21/Picture/Apro/Apro_product_' + s.id + '/' + s.picture) : '';
      return {
        name: String(s.name || s.name_desktop || '').trim(),
        sku: String(s.code || s.sap_code || '').trim(),
        price: sale,
        originalPrice: orig,
        url: al ? ('https://dienmaycholon.com/' + (ca ? ca + '/' : '') + al) : '',
        image: pic,
        condition: 'new',
        inStock: s.check_an_gia !== 1 && sale > 0
      };
    }).filter(function (x) { return Boolean(x.name); });
    return { ok: true, items: items };
  }
  if (siteId === 'nguyenkim') {
    var nk = JSON.parse(text);
    var list = (nk && nk.data && nk.data.data) || [];
    var nkItems = list.map(function (it) {
      var nm = (it.name && (it.name.vi || it.name.en)) || (typeof it.name === 'string' ? it.name : '');
      var sale = parseVndNum(it.salePrice || it.finalPrice || it.mediaPrice || it.price);
      var orig = parseVndNum(it.price || it.mediaPrice || sale);
      var sl = it.slugs || {};
      var sv = (sl.value && (sl.value.vi || sl.value.en)) || '';
      var pf = sl.postfix || '';
      return {
        name: String(nm || '').trim(),
        sku: String(it.code || it.model || '').trim(),
        price: sale,
        originalPrice: orig > sale ? orig : 0,
        url: sv ? ('https://www.nguyenkim.com/' + sv.replace(/^\/+/, '') + pf) : '',
        image: String(it.thumbnail || '').trim(),
        condition: 'new',
        inStock: it.stockStatus ? it.stockStatus !== 'outOfStock' : sale > 0
      };
    }).filter(function (x) { return Boolean(x.name); });
    return { ok: true, items: nkItems };
  }
  if (siteId === 'fptshop') {
    var fpt = JSON.parse(text);
    var raw = (fpt && fpt.items) || [];
    var out = [];
    raw.forEach(function (it) {
      var bn = String(it.name || '').trim();
      var bs = String(it.slug || '').replace(/^\/+/, '');
      var bi = (it.image && it.image.src) || '';
      var skus = (it.skus && it.skus.length) ? it.skus : null;
      if (skus) {
        skus.forEach(function (sk) {
          var p = parseVndNum(sk.currentPrice || sk.price || it.currentPrice || it.price);
          var o = parseVndNum(sk.originalPrice || it.originalPrice || p);
          var sl = String(sk.slug || bs).replace(/^\/+/, '');
          out.push({
            name: String(sk.displayName || sk.name || bn).trim(),
            sku: String(sk.sku || it.code || '').trim(),
            price: p,
            originalPrice: o > p ? o : 0,
            url: sl ? ('https://fptshop.com.vn/' + sl) : '',
            image: (sk.image && sk.image.src) || bi,
            condition: 'new',
            inStock: p > 0
          });
        });
      } else if (bn) {
        var p2 = parseVndNum(it.currentPrice || it.price);
        var o2 = parseVndNum(it.originalPrice || p2);
        out.push({
          name: bn,
          sku: String(it.code || '').trim(),
          price: p2,
          originalPrice: o2 > p2 ? o2 : 0,
          url: bs ? ('https://fptshop.com.vn/' + bs) : '',
          image: bi,
          condition: 'new',
          inStock: p2 > 0
        });
      }
    });
    return { ok: true, items: out };
  }
  if (siteId === 'cellphones') {
    var cp = JSON.parse(text);
    var prods = (cp && cp.data && cp.data.advanced_search && cp.data.advanced_search.products) || [];
    var cpItems = prods.map(function (p) {
      var sale = parseVndNum(p.special_price || p.display_price || p.price);
      var orig = parseVndNum(p.display_root_price || p.price || sale);
      var up = String(p.url_path || '').replace(/^\/+/, '');
      var th = p.thumbnail ? (String(p.thumbnail).indexOf('http') === 0 ? p.thumbnail : 'https://cdn2.cellphones.com.vn/358x/media/catalog/product' + p.thumbnail) : '';
      var cond = String(p.product_condition || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'd')
        .toLowerCase()
        .trim();
      var isOld = Boolean(cond && cond.indexOf('new') === -1 && cond.indexOf('moi') === -1 && cond !== '1');
      return {
        name: String(p.name || '').trim(),
        sku: String(p.sku || '').trim(),
        price: sale,
        originalPrice: orig > sale ? orig : 0,
        url: up ? ('https://cellphones.com.vn/' + up) : '',
        image: th,
        condition: isOld ? 'used' : 'new',
        inStock: sale > 0
      };
    }).filter(function (x) { return Boolean(x.name); });
    return { ok: true, items: cpItems };
  }
  // viettelstore
  var blocks = text.match(/<!--\s*BEGIN Item\d+\s*-->[\s\S]*?<!--\s*END Item\d+\s*-->/g) || [];
  var vtItems = blocks.map(function (b) {
    var hm = b.match(/<a[^>]+href="([^"]+)"/i);
    var nm = b.match(/data-name="([^"]+)"/i) || b.match(/<h[234][^>]*>([\s\S]*?)<\/h[234]>/i);
    var dp = b.match(/data-price="([^"]+)"/i);
    var pm = b.match(/<div class="price"[^>]*>([\s\S]*?)<\/div>/i);
    var om = b.match(/<div class="price-old"[^>]*>([\s\S]*?)<\/div>/i);
    var im = b.match(/<img[^>]+src="([^"]*ProductImage[^"]*)"/i);
    var name = decodeHtml(nm ? nm[1].replace(/<[^>]+>/g, '') : '');
    var sale = parseVndNum(pm ? pm[1].replace(/<[^>]+>/g, '') : '') || parseVndNum(dp ? dp[1] : '');
    var orig = parseVndNum(om ? om[1].replace(/<[^>]+>/g, '') : '');
    var rh = hm ? hm[1].trim() : '';
    var link = rh ? (rh.indexOf('http') === 0 ? rh : 'https://viettelstore.vn' + (rh.charAt(0) === '/' ? '' : '/') + rh) : '';
    return {
      name: name,
      sku: '',
      price: sale,
      originalPrice: orig > sale ? orig : 0,
      url: link,
      image: im ? im[1].trim() : '',
      condition: 'new',
      inStock: sale > 0
    };
  }).filter(function (x) { return Boolean(x.name); });
  return { ok: true, items: vtItems };
}
