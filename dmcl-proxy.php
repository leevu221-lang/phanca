<?php
/**
 * ============================================================================
 * VIETNAM PHP PROXY — ĐIỆN MÁY CHỢ LỚN (dienmaycholon.com)
 * - Upload duy nhất file này lên bất kỳ Web Hosting PHP tại Việt Nam nào
 *   (AZDIGI, Vietnix, TinoHost, HostVN, Mắt Bão... ~15k–30k/tháng, có sẵn HTTPS).
 * - Hỗ trợ tự động Cache file 3 phút (chống nghẽn khi nhiều NV cùng tra),
 *   hỗ trợ ?ping=1, ?q=..., &fresh=1 (bỏ cache lấy giá tức thì).
 *
 * HƯỚNG DẪN CÀI ĐẶT (1 PHÚT — KHÔNG CẦN KỸ THUẬT):
 * 1. Vào cPanel / DirectAdmin Hosting VN -> File Manager -> thư mục public_html
 * 2. Upload file dmcl-proxy.php vào public_html
 * 3. Kiểm tra bằng trình duyệt: https://ten-mien-cua-ban.vn/dmcl-proxy.php?ping=1
 *    Thấy {"ok":true,...} là thành công!
 * 4. Dán link https://ten-mien-cua-ban.vn/dmcl-proxy.php vào ô
 *    "Proxy IP Việt Nam cho Điện Máy Chợ Lớn" trong So Sánh Giá Đối Thủ -> Lưu (tự đồng bộ Cloud 5/5 trang!).
 * ============================================================================
 */

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

define('SSG_CACHE_TTL_SEC', 180); // Cache 3 phút
define('SSG_UA', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36');

function ssg_json_out($payload, $status = 200, $cacheControl = 'no-store', $cacheHeader = 'MISS') {
    http_response_code($status);
    header('Cache-Control: ' . $cacheControl);
    header('X-SSG-Cache: ' . $cacheHeader);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function ssg_strip_vn($str) {
    $str = (string)$str;
    $map = [
        'à'=>'a','á'=>'a','ạ'=>'a','ả'=>'a','ã'=>'a','â'=>'a','ầ'=>'a','ấ'=>'a','ậ'=>'a','ẩ'=>'a','ẫ'=>'a','ă'=>'a','ằ'=>'a','ắ'=>'a','ặ'=>'a','ẳ'=>'a','ẵ'=>'a',
        'è'=>'e','é'=>'e','ẹ'=>'e','ẻ'=>'e','ẽ'=>'e','ê'=>'e','ề'=>'e','ế'=>'e','ệ'=>'e','ể'=>'e','ễ'=>'e',
        'ì'=>'i','í'=>'i','ị'=>'i','ỉ'=>'i','ĩ'=>'i',
        'ò'=>'o','ó'=>'o','ọ'=>'o','ỏ'=>'o','õ'=>'o','ô'=>'o','ồ'=>'o','ố'=>'o','ộ'=>'o','ổ'=>'o','ỗ'=>'o','ơ'=>'o','ờ'=>'o','ớ'=>'o','ợ'=>'o','ở'=>'o','ỡ'=>'o',
        'ù'=>'u','ú'=>'u','ụ'=>'u','ủ'=>'u','ũ'=>'u','ư'=>'u','ừ'=>'u','ứ'=>'u','ự'=>'u','ử'=>'u','ữ'=>'u',
        'ỳ'=>'y','ý'=>'y','ỵ'=>'y','ỷ'=>'y','ỹ'=>'y','đ'=>'d',
        'À'=>'a','Á'=>'a','Ạ'=>'a','Ả'=>'a','Ã'=>'a','Â'=>'a','Ầ'=>'a','Ấ'=>'a','Ậ'=>'a','Ẩ'=>'a','Ẫ'=>'a','Ă'=>'a','Ằ'=>'a','Ắ'=>'a','Ặ'=>'a','Ẳ'=>'a','Ẵ'=>'a',
        'È'=>'e','É'=>'e','Ẹ'=>'e','Ẻ'=>'e','Ẽ'=>'e','Ê'=>'e','Ề'=>'e','Ế'=>'e','Ệ'=>'e','Ể'=>'e','Ễ'=>'e',
        'Ì'=>'i','Í'=>'i','Ị'=>'i','Ỉ'=>'i','Ĩ'=>'i',
        'Ò'=>'o','Ó'=>'o','Ọ'=>'o','Ỏ'=>'o','Õ'=>'o','Ô'=>'o','Ồ'=>'o','Ố'=>'o','Ộ'=>'o','Ổ'=>'o','Ỗ'=>'o','Ơ'=>'o','Ờ'=>'o','Ớ'=>'o','Ợ'=>'o','Ở'=>'o','Ỡ'=>'o',
        'Ù'=>'u','Ú'=>'u','Ụ'=>'u','Ủ'=>'u','Ũ'=>'u','Ư'=>'u','Ừ'=>'u','Ứ'=>'u','Ự'=>'u','Ử'=>'u','Ữ'=>'u',
        'Ỳ'=>'y','Ý'=>'y','Ỵ'=>'y','Ỷ'=>'y','Ỹ'=>'y','Đ'=>'d'
    ];
    return strtolower(strtr($str, $map));
}

function ssg_slug($str) {
    $s = ssg_strip_vn($str);
    $s = preg_replace('/[^a-z0-9]+/', '-', $s);
    return trim($s, '-');
}

function ssg_parse_vnd($raw) {
    if (is_int($raw) || is_float($raw)) {
        return $raw > 0 ? (int)round($raw) : 0;
    }
    $s = trim((string)$raw);
    if ($s === '') return 0;
    if (preg_match('/^\d+(?:\.\d+)?[eE][+-]?\d+$/', $s)) {
        $n = (float)$s;
        return $n > 0 ? (int)round($n) : 0;
    }
    $digits = preg_replace('/[^\d]/', '', $s);
    if ($digits === '') return 0;
    $n = (int)$digits;
    return $n > 0 ? $n : 0;
}

function ssg_http_get($url, $timeout = 8) {
    $headers = [
        'User-Agent: ' . SSG_UA,
        'Accept: application/json, text/plain, */*',
        'Accept-Language: vi-VN,vi;q=0.9,en;q=0.8',
        'Referer: https://dienmaycholon.com/',
        'X-Requested-With: XMLHttpRequest'
    ];
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_ENCODING => ''
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err  = curl_error($ch);
        curl_close($ch);
        if ($body === false) {
            return ['ok' => false, 'error' => $err ?: 'cURL error', 'body' => ''];
        }
        if ($code < 200 || $code >= 300) {
            return ['ok' => false, 'error' => 'HTTP ' . $code, 'body' => ''];
        }
        return ['ok' => true, 'error' => '', 'body' => $body];
    }
    // Fallback file_get_contents nếu hosting không bật curl
    $ctx = stream_context_create([
        'http' => [
            'method' => 'GET',
            'timeout' => $timeout,
            'header' => implode("\r\n", $headers) . "\r\n",
            'ignore_errors' => true
        ]
    ]);
    $body = @file_get_contents($url, false, $ctx);
    if ($body === false) {
        return ['ok' => false, 'error' => 'Không kết nối được dienmaycholon.com', 'body' => ''];
    }
    return ['ok' => true, 'error' => '', 'body' => $body];
}

function ssg_search_dmcl($query) {
    $slug = ssg_slug($query);
    $k1 = preg_replace('/\s+/', '-', trim($query));
    $url = 'https://dienmaycholon.com/api/product/result?k=' . rawurlencode($slug) . '&k1=' . rawurlencode($k1) . '&offset=20';
    $res = ssg_http_get($url, 8);
    if (!$res['ok']) {
        return ['ok' => false, 'error' => $res['error'], 'items' => []];
    }
    $json = json_decode($res['body'], true);
    if (!is_array($json)) {
        return ['ok' => false, 'error' => 'Phản hồi không phải JSON hợp lệ', 'items' => []];
    }
    $hits = $json['data']['hits']['hits'] ?? [];
    $items = [];
    foreach ($hits as $h) {
        $s = $h['_source'] ?? [];
        if (!is_array($s)) continue;
        $name = trim((string)($s['name'] ?? ($s['name_desktop'] ?? '')));
        if ($name === '') continue;

        $discPrice = ssg_parse_vnd($s['discount'] ?? 0);
        $listPrice = ssg_parse_vnd($s['saleprice'] ?? ($s['price_market'] ?? ($s['price'] ?? 0)));
        $salePrice = ($discPrice > 0 && (!$listPrice || $discPrice <= $listPrice)) ? $discPrice : $listPrice;
        $origPrice = ($listPrice > $salePrice) ? $listPrice : 0;

        $cateAlias = trim((string)($s['cate_alias'] ?? ''), '/');
        $alias = trim((string)($s['alias'] ?? ''), '/');
        $link = $alias !== '' ? ('https://dienmaycholon.com/' . ($cateAlias !== '' ? $cateAlias . '/' : '') . $alias) : '';

        $picRaw = trim((string)($s['picture'] ?? ''));
        $idStr = (string)($s['id'] ?? '');
        $pic = '';
        if ($picRaw !== '') {
            $pic = (strpos($picRaw, 'http') === 0)
                ? $picRaw
                : ('https://cdn11.dienmaycholon.vn/filewebdmclnew/DMCL21/Picture/Apro/Apro_product_' . $idStr . '/' . $picRaw);
        }

        $items[] = [
            'name' => $name,
            'sku' => trim((string)($s['code'] ?? ($s['sap_code'] ?? ''))),
            'price' => $salePrice,
            'originalPrice' => $origPrice,
            'url' => $link,
            'image' => $pic,
            'condition' => 'new',
            'inStock' => (($s['check_an_gia'] ?? 0) != 1) && $salePrice > 0
        ];
    }
    return ['ok' => true, 'items' => $items];
}

// 1. Ping kiểm tra sống
if (isset($_GET['ping']) && $_GET['ping'] === '1') {
    ssg_json_out([
        'ok' => true,
        'service' => 'dmcl-php-proxy',
        'region' => 'VN',
        'cacheTtlSec' => SSG_CACHE_TTL_SEC,
        'sites' => ['dmcl']
    ]);
}

// 2. Tra cứu sản phẩm
$q = trim((string)($_GET['q'] ?? ''));
$qLen = function_exists('mb_strlen') ? mb_strlen($q, 'UTF-8') : strlen($q);
if ($qLen < 2) {
    ssg_json_out(['ok' => false, 'error' => 'Thiếu từ khóa tìm kiếm (q).'], 400);
}
$forceFresh = (($_GET['fresh'] ?? '') === '1');
$normKey = preg_replace('/\s+/', ' ', trim(ssg_strip_vn($q)));
$cacheDir = rtrim(sys_get_temp_dir(), '/\\');
$cacheFile = $cacheDir . DIRECTORY_SEPARATOR . 'ssg_dmcl_' . md5($normKey) . '.json';

if (!$forceFresh && is_file($cacheFile)) {
    $age = time() - (int)@filemtime($cacheFile);
    if ($age >= 0 && $age < SSG_CACHE_TTL_SEC) {
        $cachedRaw = @file_get_contents($cacheFile);
        $cachedData = $cachedRaw ? json_decode($cachedRaw, true) : null;
        if (is_array($cachedData) && !empty($cachedData['ok'])) {
            $cachedData['cached'] = true;
            $cachedData['cacheAgeSec'] = $age;
            ssg_json_out([
                'ok' => true,
                'query' => $q,
                'ts' => round(microtime(true) * 1000),
                'cache' => 'HIT',
                'results' => ['dmcl' => $cachedData]
            ], 200, 'public, max-age=' . SSG_CACHE_TTL_SEC, 'HIT');
        }
    }
}

$dmclRes = ssg_search_dmcl($q);
if (!empty($dmclRes['ok'])) {
    @file_put_contents($cacheFile, json_encode($dmclRes, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
}
$dmclRes['cached'] = false;

ssg_json_out([
    'ok' => true,
    'query' => $q,
    'ts' => round(microtime(true) * 1000),
    'cache' => 'MISS',
    'results' => ['dmcl' => $dmclRes]
], 200, $forceFresh ? 'no-store' : ('public, max-age=' . SSG_CACHE_TTL_SEC), 'MISS');
