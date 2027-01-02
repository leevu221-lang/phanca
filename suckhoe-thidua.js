/* ==========================================================================
   MODULE PHỤ TRỢ: PHÂN TÍCH BẢNG BC THI ĐUA SIÊU THỊ (suckhoe-thidua.js)
   - Tự phát hiện ảnh bảng BC Thi đua (kể cả có watermark chéo 43751 / Linh Vũ)
   - Lọc sạch watermark nền xám nhạt trước khi OCR -> nhận diện theo từng cột
     (CHƯƠNG TRÌNH | THỰC HIỆN | TARGET | % DỰ KIẾN | HẠNG VÙNG) chỉ với 6 lần gọi
   - Tự phát hiện dấu sao Trọng điểm (★) trực tiếp theo màu vàng của điểm ảnh
   - Tự tính % Lũy kế, mức Còn thiếu / Vượt đích 100%; giữ nguyên 100% số
     % Dự kiến HT đọc trực tiếp từ ảnh (không áp dụng công thức hay hệ số nhân)
   - Dựng bảng Dashboard Thi đua có bộ lọc, sắp xếp, gợi ý ưu tiên kéo đích,
     chỉnh sửa nhanh, copy báo cáo Zalo & xuất ảnh PNG 1600px sắc nét
   ========================================================================== */

(function () {
  'use strict';

  const SK_CONTEST_LOCAL_KEY = 'PHANCA_SUCKHOE_CONTEST_V1';

  const SK_SAMPLE_CONTEST = {
    title: 'BC THI ĐUA · THÁNG 12/2026 · LŨY KẾ',
    storePath: 'ĐML_CMA_LVL - 155A Nguyễn Tất Thành',
    capturedAt: '07:46 27/12/2026',
    updatedAt: Date.now(),
    sourceMode: 'sample',
    items: [
      { name: 'T12 - Tivi TCL', unit: 'DT', star: true, actual: 117.08, target: 290.00, cumPct: 40.4, projPct: 47.5, rank: '—' },
      { name: 'T12 - CE Samsung', unit: 'DT', star: true, actual: 248.47, target: 531.00, cumPct: 46.8, projPct: 55.0, rank: '—' },
      { name: 'T12 - Điện thoại OPPO', unit: 'DT', star: true, actual: 181.90, target: 189.52, cumPct: 96.0, projPct: 112.9, rank: '—' },
      { name: 'T12 - Điện thoại Vivo & Realme', unit: 'DT', star: false, actual: 73.04, target: 238.07, cumPct: 30.7, projPct: 36.1, rank: '—' },
      { name: 'T12 - Loa', unit: 'DT', star: false, actual: 3.22, target: 10.37, cumPct: 31.1, projPct: 36.5, rank: '—' },
      { name: 'T12 - Máy giặt, Máy sấy, Máy rửa chén', unit: 'DT', star: false, actual: 290.45, target: 710.41, cumPct: 40.9, projPct: 48.1, rank: '—' },
      { name: 'T12 - Điện tử', unit: 'DT', star: false, actual: 463.86, target: 888.00, cumPct: 52.2, projPct: 61.4, rank: '—' },
      { name: 'T12 - Laptop', unit: 'DT', star: false, actual: 70.15, target: 131.04, cumPct: 53.5, projPct: 63.0, rank: '—' },
      { name: 'T12 - Vay tiền mặt & Mở thẻ', unit: 'DT', star: false, actual: 14.00, target: 25.01, cumPct: 56.0, projPct: 65.8, rank: '—' },
      { name: 'T12 - Máy lọc nước', unit: 'DT', star: false, actual: 154.55, target: 274.75, cumPct: 56.3, projPct: 66.2, rank: '—' },
      { name: 'T12 - Đèn NLMT', unit: 'SL', star: false, actual: 23, target: 38, cumPct: 60.5, projPct: 72.2, rank: '—' },
      { name: 'T12 - Sim + VAS', unit: 'DT', star: false, actual: 6.59, target: 10.59, cumPct: 62.2, projPct: 73.2, rank: '—' },
      { name: 'T12 - Bảo hiểm NCC', unit: 'DT', star: false, actual: 217.09, target: 338.54, cumPct: 64.1, projPct: 75.4, rank: '—' },
      { name: 'T12 - Trả chậm (Không tính HC) & Ví ...', unit: 'DT', star: false, actual: 633.59, target: 831.38, cumPct: 76.2, projPct: 89.6, rank: '—' },
      { name: 'T12 - Tablet & Điện thoại Android', unit: 'DT', star: false, actual: 664.15, target: 861.15, cumPct: 77.1, projPct: 90.7, rank: '—' },
      { name: 'T12 - Bảo hiểm tổng', unit: 'DT', star: false, actual: 759.16, target: 964.29, cumPct: 78.7, projPct: 92.6, rank: '—' },
      { name: 'T12 - Trả chậm Home Credit', unit: 'DT', star: false, actual: 1249.18, target: 1439.64, cumPct: 86.8, projPct: 102.1, rank: '—' },
      { name: 'T12 - Tủ lạnh, Tủ đông, Tủ mát', unit: 'DT', star: false, actual: 771.76, target: 748.68, cumPct: 103.1, projPct: 121.3, rank: '—' },
      { name: 'T12 - Đồng hồ & Smartwatch', unit: 'DT', star: false, actual: 38.96, target: 31.79, cumPct: 122.6, projPct: 144.1, rank: '—' },
      { name: 'T12 - Máy Lạnh', unit: 'SL', star: false, actual: 97, target: 59, cumPct: 164.4, projPct: 196.0, rank: '—' },
      { name: 'T12 - Hút bụi / Máy Lọc KK / Hút Ẩm / ...', unit: 'DT', star: false, actual: 213.99, target: 99.99, cumPct: 214.0, projPct: 251.7, rank: '—' }
    ]
  };

  const tdState = {
    activePeriod: 'cumulative', // 'cumulative' | 'realtime'
    contests: { cumulative: null, realtime: null },
    get contest() { return this.contests[this.activePeriod] || null; },
    set contest(v) { this.contests[this.activePeriod] = v || null; },
    sourceImageUrl: '',
    rawOcrDump: '',
    groupFilter: 'all', // 'all' | 'ce' | 'service' | 'ict'
    filter: 'all', // 'all' | 'star' | 'pass' | 'near' | 'miss'
    sortBy: 'default', // 'default' | 'proj_asc' | 'proj_desc' | 'gap_desc'
    editDraftItems: []
  };

  function normPeriod(p) {
    return p === 'realtime' ? 'realtime' : 'cumulative';
  }

  function esc(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToastMsg(msg, type = 'info') {
    if (typeof window.showToast === 'function') window.showToast(msg, type);
  }

  function stripVn(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');
  }

  function parseTableNum(raw) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw)
      .replace(/[Oo]/g, '0')
      .replace(/[lI|]/g, '1')
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-')
      .replace(/%/g, '');
    if (!s || s === '-' || s === '.') return null;
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/^[+-]?\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  // Đọc chính xác số % trực tiếp từ ô ảnh (không biến ký tự khung/thanh '|' thành '1',
  // ưu tiên cụm số gắn dấu '%' để tránh dính số từ cột Hạng bên phải)
  function parsePctCell(raw) {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    const normalized = String(raw)
      .replace(/[−–—]/g, '-')
      .replace(/[Oo]/g, '0')
      .replace(/[lI](?=\d|[.,]\d)/g, '1')
      .replace(/(\d)[lI]/g, '$11');

    const pctMatch = normalized.match(/([+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[+-]?\d+(?:[.,]\d+)?)\s*%/);
    const numMatch = pctMatch || normalized.match(/([+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?|[+-]?\d+(?:[.,]\d+)?)/);
    if (!numMatch || !numMatch[1]) return null;

    let s = numMatch[1];
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/^[+-]?\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function fmtVal(n, unit) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    if (unit === 'SL' && Math.abs(num - Math.round(num)) < 0.001) {
      return Math.round(num).toLocaleString('en-US');
    }
    if (Math.abs(num - Math.round(num)) < 0.001 && Math.abs(num) >= 1000) {
      return Math.round(num).toLocaleString('en-US');
    }
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Number(n);
    return `${Math.round(num * 100) / 100}%`;
  }

  function classifyStatus(projPct) {
    if (projPct === null || projPct === undefined || !Number.isFinite(Number(projPct))) return 'miss';
    const p = Number(projPct);
    if (p >= 100) return 'pass';
    if (p >= 80) return 'near';
    return 'miss';
  }

  const CONTEST_GROUP_DEFS = [
    {
      id: 'ce',
      order: 1,
      label: 'CE',
      shortLabel: 'CE',
      fullLabel: 'NHÓM CE',
      bannerTitle: '1. NHÓM CE — ĐIỆN MÁY & GIA DỤNG',
      slug: 'ce',
      icon: '🛒',
      accent: '#2563eb',
      hdrC1: '#1e40af',
      hdrC2: '#2563eb',
      thBg: '#eff6ff',
      thFg: '#1e3a8a',
      border: '#93c5fd'
    },
    {
      id: 'service',
      order: 2,
      label: 'DỊCH VỤ',
      shortLabel: 'DV',
      fullLabel: 'NHÓM DỊCH VỤ',
      bannerTitle: '2. NHÓM DỊCH VỤ',
      slug: 'dich-vu',
      icon: '⚙️',
      accent: '#059669',
      hdrC1: '#065f46',
      hdrC2: '#059669',
      thBg: '#ecfdf5',
      thFg: '#064e3b',
      border: '#6ee7b7'
    },
    {
      id: 'ict',
      order: 3,
      label: 'ICT',
      shortLabel: 'ICT',
      fullLabel: 'NHÓM ICT',
      bannerTitle: '3. NHÓM ICT',
      slug: 'ict',
      icon: '📱',
      accent: '#d97706',
      hdrC1: '#b45309',
      hdrC2: '#d97706',
      thBg: '#fffbeb',
      thFg: '#78350f',
      border: '#fcd34d'
    }
  ];

  function normalizeContestGroupId(rawGrp) {
    const s = stripVn(String(rawGrp || '')).toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (s === 'ce' || s === 'cegd' || /\bce\b/.test(s) || s.includes('gia dung') || s.includes('dien may')) return 'ce';
    if (s === 'service' || s === 'dv' || /\bdv\b/.test(s) || s.includes('dich vu')) return 'service';
    if (s === 'ict' || /\bict\b/.test(s)) return 'ict';
    return '';
  }

  function classifyContestGroupStrict(progName) {
    const k = stripVn(String(progName || '')).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const c = k.replace(/\s+/g, '');
    if (!k) return '';
    // 1. NHÓM DỊCH VỤ (kiểm tra trước để "Trả chậm Điện máy" hay "Bảo hiểm 1đổi1FE" không lọt sang CE/ICT)
    if (
      (k.includes('sim') && (k.includes('vas') || k.includes('dmx') || k.includes('so') || k.includes('st'))) ||
      c.includes('simvas') ||
      c.includes('simst') ||
      c.includes('simdmx') ||
      /\bsim\b/.test(k) ||
      /\bvas\b/.test(k) ||
      k.includes('bao hiem') ||
      c.includes('baohiem') ||
      k.includes('bao hanh') ||
      c.includes('baohanh') ||
      k.includes('gia han') ||
      c.includes('giahan') ||
      c.includes('1doi1') ||
      k.includes('1 doi 1') ||
      /\bncc\b/.test(k) ||
      k.includes('nap rut') ||
      c.includes('naprut') ||
      k.includes('vay tien') ||
      c.includes('vaytien') ||
      k.includes('mo the') ||
      c.includes('mothe') ||
      k.includes('the tin dung') ||
      c.includes('thetindung') ||
      k.includes('vpbank') ||
      k.includes('tpbank') ||
      k.includes('shinhan') ||
      k.includes('tra cham') ||
      c.includes('tracham') ||
      k.includes('tra gop') ||
      c.includes('tragop') ||
      k.includes('khong tinh hc') ||
      c.includes('khongtinhhc') ||
      k.includes('home credit') ||
      c.includes('homecredit') ||
      k.includes('fe credit') ||
      c.includes('fecredit') ||
      k.includes('vi tra sau') ||
      c.includes('vitrasau') ||
      /\bott\b/.test(k) ||
      k.includes('mango') ||
      k.includes('icallme') ||
      k.includes('dich vu') ||
      c.includes('dichvu') ||
      k.includes('thu ho') ||
      c.includes('thuho') ||
      k.includes('tai chinh') ||
      c.includes('taichinh')
    ) {
      return 'service';
    }
    // 2. NHÓM ICT
    if (
      k.includes('dien thoai') ||
      c.includes('dienthoai') ||
      /\bdtdd\b/.test(k) ||
      /\bict\b/.test(k) ||
      k.includes('oppo') ||
      k.includes('vivo') ||
      k.includes('realme') ||
      k.includes('iphone') ||
      k.includes('apple') ||
      k.includes('xiaomi') ||
      k.includes('redmi') ||
      k.includes('honor') ||
      k.includes('tecno') ||
      k.includes('tablet') ||
      k.includes('ipad') ||
      k.includes('android') ||
      k.includes('laptop') ||
      k.includes('macbook') ||
      k.includes('camera') ||
      k.includes('tai nghe') ||
      c.includes('tainghe') ||
      k.includes('cap sac') ||
      c.includes('capsac') ||
      k.includes('sac du phong') ||
      c.includes('sacduphong') ||
      c.includes('duphong') ||
      k.includes('dong ho') ||
      c.includes('dongho') ||
      k.includes('dong hd') ||
      c.includes('donghd') ||
      k.includes('smartwatch') ||
      k.includes('phu kien') ||
      c.includes('phukien') ||
      k.includes('topzone') ||
      k.includes('man hinh') ||
      c.includes('manhinh') ||
      k.includes('chuot') ||
      k.includes('ban phim') ||
      c.includes('banphim') ||
      k.includes('router') ||
      k.includes('wifi') ||
      k.includes('may in') ||
      c.includes('mayin') ||
      /\bloa\b/.test(k) ||
      k.includes('nlmt') ||
      k.includes('nang luong mat') ||
      c.includes('nangluongmat') ||
      /\bden\b/.test(k)
    ) {
      return 'ict';
    }
    // 3. NHÓM CE (Điện máy & Gia dụng)
    if (
      c.includes('cesamsung') ||
      /\bce\b/.test(k) ||
      k.includes('tivi') ||
      /\btv\b/.test(k) ||
      k.includes('tcl') ||
      k.includes('samsung') ||
      k.includes('sanaky') ||
      k.includes('dien tu') ||
      c.includes('dientu') ||
      k.includes('dien lanh') ||
      c.includes('dienlanh') ||
      k.includes('dien may') ||
      c.includes('dienmay') ||
      k.includes('may loc nuoc') ||
      c.includes('maylocnuoc') ||
      k.includes('loc nuoc') ||
      c.includes('locnuoc') ||
      k.includes('may giat') ||
      c.includes('maygiat') ||
      k.includes('may say') ||
      c.includes('maysay') ||
      k.includes('rua chen') ||
      c.includes('ruachen') ||
      k.includes('tu lanh') ||
      c.includes('tulanh') ||
      k.includes('tu dong') ||
      c.includes('tudong') ||
      k.includes('tu mat') ||
      c.includes('tumat') ||
      k.includes('hut bui') ||
      c.includes('hutbui') ||
      k.includes('loc kk') ||
      c.includes('lockk') ||
      k.includes('khong khi') ||
      c.includes('khongkhi') ||
      k.includes('hut am') ||
      c.includes('hutam') ||
      k.includes('tao am') ||
      c.includes('taoam') ||
      k.includes('nuoc nong') ||
      c.includes('nuocnong') ||
      k.includes('noi com') ||
      c.includes('noicom') ||
      k.includes('noi chien') ||
      c.includes('noichien') ||
      /\bnoi\b/.test(k) ||
      k.includes('quat') ||
      k.includes('may lanh') ||
      c.includes('maylanh') ||
      k.includes('dieu hoa') ||
      c.includes('dieuhoa') ||
      k.includes('gia dung') ||
      c.includes('giadung') ||
      k.includes('bep') ||
      k.includes('vi song') ||
      c.includes('visong') ||
      k.includes('lo nuong') ||
      c.includes('lonuong') ||
      k.includes('may xay') ||
      c.includes('mayxay') ||
      k.includes('may ep') ||
      c.includes('mayep') ||
      k.includes('ban ui') ||
      c.includes('banui') ||
      k.includes('am dun') ||
      c.includes('amdun') ||
      k.includes('binh dun') ||
      c.includes('binhdun') ||
      k.includes('xe dap') ||
      c.includes('xedap') ||
      k.includes('cay nuoc') ||
      c.includes('caynuoc')
    ) {
      return 'ce';
    }
    return '';
  }

  function classifyContestGroup(progName) {
    return classifyContestGroupStrict(progName) || 'ce';
  }

  function getItemGroup(item) {
    if (!item) return 'ce';
    return normalizeContestGroupId(item.manualGroup) || classifyContestGroup(item.name);
  }

  function getContestGroupDef(groupId) {
    const id = normalizeContestGroupId(groupId);
    if (!id) return null;
    return CONTEST_GROUP_DEFS.find((g) => g.id === id) || null;
  }

  function getScopedContest(contest, groupFilter = tdState.groupFilter) {
    if (!contest || !Array.isArray(contest.items)) return contest;
    const def = getContestGroupDef(groupFilter);
    if (!def) return contest;
    return {
      ...contest,
      items: contest.items.filter((it) => getItemGroup(it) === def.id)
    };
  }

  function buildContestGroupSections(contest, groupFilter = tdState.groupFilter, applyFilterAndSort = true) {
    if (!contest || !Array.isArray(contest.items)) return [];
    const activeDef = getContestGroupDef(groupFilter);
    const defs = activeDef ? [activeDef] : CONTEST_GROUP_DEFS;
    const sections = [];
    defs.forEach((def) => {
      const allGroupItems = contest.items.filter((it) => getItemGroup(it) === def.id);
      if (!allGroupItems.length && !activeDef) return;
      const groupContest = { ...contest, items: allGroupItems };
      const stats = computeContestAnalytics(groupContest);
      const rows = applyFilterAndSort ? getFilteredSortedContestItems(groupContest) : allGroupItems.slice();
      if (applyFilterAndSort && !activeDef && tdState.filter !== 'all' && !rows.length) return;
      sections.push({
        def,
        allGroupItems,
        stats,
        rows
      });
    });
    return sections;
  }

  const CANONICAL_CONTEST_PROGRAMS = [
    { name: 'CE Samsung', unit: 'DT', match: (k, c) => c.includes('cesamsung') || (k.includes('ce') && k.includes('samsung')) },
    { name: 'Điện thoại OPPO', unit: 'DT', match: (k, c) => k.includes('oppo') },
    { name: 'Tivi TCL', unit: 'DT', match: (k, c) => k.includes('tcl') },
    { name: 'Bảo hiểm 1 đổi 1 FE', unit: 'DT', match: (k, c) => (k.includes('bao') || k.includes('hiem')) && (c.includes('1doi1') || c.includes('1d6i1') || (k.includes('doi') && k.includes('fe')) || c.includes('1fe')) },
    { name: 'Bảo hiểm NCC', unit: 'DT', match: (k, c) => (k.includes('bao') || k.includes('hiem')) && k.includes('ncc') },
    { name: 'Bảo hiểm tổng', unit: 'DT', match: (k, c) => (k.includes('bao') || k.includes('hiem')) && k.includes('tong') },
    { name: 'Điện thoại Vivo & Realme', unit: 'DT', match: (k, c) => (k.includes('vivo') || /\bv[i1l]vo\b/.test(k)) && (k.includes('realme') || /\brea[l1i]m[ec]\b/.test(k)) },
    { name: 'Điện thoại realme', unit: 'DT', match: (k, c) => (k.includes('realme') || /\brea[l1i]m[ec]\b/.test(k)) && !(k.includes('vivo') || /\bv[i1l]vo\b/.test(k)) },
    { name: 'Điện thoại vivo', unit: 'DT', match: (k, c) => (k.includes('vivo') || /\bv[i1l]vo\b/.test(k)) && !(k.includes('realme') || /\brea[l1i]m[ec]\b/.test(k)) },
    { name: 'Trả chậm Home Credit', unit: 'DT', match: (k, c) => k.includes('home') && k.includes('credit') },
    { name: 'Trả chậm FE, Shinhan, MC, TPBank', unit: 'DT', match: (k, c) => (k.includes('shinhan') || (k.includes('tpbank') && (k.includes('fe') || k.includes('mc') || k.includes('tra') || k.includes('cham')))) },
    { name: 'Trả chậm (Không tính HC) & Ví trả sau', unit: 'DT', match: (k, c) => (k.includes('tra cham') && (k.includes('khong') || k.includes('hc') || k.includes('vi') || c.includes('vitra'))) || c.includes('khongtinhhc') },
    { name: 'Ví trả sau', unit: 'DT', match: (k, c) => c === 'vitrasau' || (k.includes('vi') && k.includes('tra') && k.includes('sau')) },
    { name: 'Mở thẻ tín dụng VPBank, TPBank', unit: 'SL', match: (k, c) => (k.includes('vpbank') || (k.includes('the') && (k.includes('tin') || k.includes('dung')) && k.includes('tpbank'))) },
    { name: 'Vay tiền mặt & Mở thẻ', unit: 'DT', match: (k, c) => k.includes('vay') && k.includes('mo the') },
    { name: 'Vay tiền mặt', unit: 'DT', match: (k, c) => k.includes('vay') && k.includes('tien mat') && !k.includes('mo the') },
    { name: 'Nạp rút tiền', unit: 'SL', match: (k, c) => c.includes('napruttien') || c.includes('naprat') || (k.includes('nap') && (k.includes('rut') || /r[au]t\s*t/.test(k))) },
    { name: 'Sim + VAS', unit: 'DT', match: (k, c) => (k.includes('sim') && (k.includes('vas') || k.includes('va5') || k.includes('va8') || k.includes('vs'))) || c.includes('simvas') },
    { name: 'SIM', unit: 'SL', match: (k, c) => /^sim(?:\s+(?:st|sl|s1|si|8t|8l))?$/.test(k) || c === 'sim' || c === 'simst' || c === 'sim8t' },
    { name: 'VAS', unit: 'SL', match: (k, c) => /^vas(?:\s+(?:st|sl|s1|si|8t|8l))?$/.test(k) || c === 'vas' },
    { name: 'Tủ lạnh đặc quyền', unit: 'DT', match: (k, c) => (k.includes('tu lanh') || c.includes('tulanh')) && (k.includes('dac quyen') || c.includes('dacquyen')) },
    { name: 'Tủ đông, Tủ mát Sanaky', unit: 'DT', match: (k, c) => k.includes('sanaky') || ((k.includes('tu dong') || c.includes('tudong')) && (k.includes('tu mat') || c.includes('tumat')) && !k.includes('tu lanh')) },
    { name: 'Tủ lạnh, Tủ đông, Tủ mát', unit: 'DT', match: (k, c) => k.includes('tu lanh') && (k.includes('tu dong') || k.includes('tu mat')) },
    { name: 'Máy giặt đặc quyền', unit: 'DT', match: (k, c) => (k.includes('may giat') || c.includes('maygiat')) && (k.includes('dac quyen') || c.includes('dacquyen')) },
    { name: 'Máy giặt, Máy sấy, Máy rửa chén', unit: 'DT', match: (k, c) => (k.includes('may giat') && (k.includes('say') || k.includes('rua') || k.includes('chen'))) || c.includes('maygiatmaysay') },
    { name: 'Máy sấy, Máy rửa chén', unit: 'DT', match: (k, c) => !k.includes('may giat') && (k.includes('may say') || c.includes('maysay') || k.includes('mav sav') || c.includes('mavsav') || (k.includes('say') && k.includes('rua'))) && (k.includes('rua') || k.includes('chen')) },
    { name: 'Máy nước nóng', unit: 'DT', match: (k, c) => (k.includes('nuoc nong') || c.includes('nuocnong')) },
    { name: 'Nồi cơm, Nồi chiên', unit: 'DT', match: (k, c) => (k.includes('noi com') || c.includes('noicom')) && (k.includes('chien') || k.includes('noi')) },
    { name: 'Gia dụng chung', unit: 'DT', match: (k, c) => (k.includes('gia dung') || c.includes('giadung')) && k.includes('chung') },
    { name: 'Phụ kiện - Đồng hồ', unit: 'DT', match: (k, c) => (k.includes('phu kien') || c.includes('phukien')) && (k.includes('dong') || k.includes('pong') || k.includes('hd') || k.includes('ho')) },
    { name: 'Đồng hồ & Smartwatch', unit: 'DT', match: (k, c) => k.includes('smartwatch') || (k.includes('dong') && k.includes('watch')) },
    { name: 'Tablet & Điện thoại Android', unit: 'DT', match: (k, c) => k.includes('tablet') && k.includes('android') },
    { name: 'Tai nghe', unit: 'DT', match: (k, c) => c === 'tainghe' || /^tai\s*nghe$/.test(k) },
    { name: 'Camera', unit: 'DT', match: (k, c) => c === 'camera' || /^camera$/.test(k) },
    { name: 'Sạc dự phòng', unit: 'DT', match: (k, c) => c.includes('sacduphong') || (k.includes('sac') && k.includes('du') && k.includes('phong')) },
    { name: 'Đèn NLMT', unit: 'DT', flexibleUnit: true, match: (k, c) => k.includes('nlmt') || c.includes('dennlmt') },
    { name: 'Máy lọc nước', unit: 'DT', match: (k, c) => (k.includes('may') && k.includes('loc') && (k.includes('nuoc') || k.includes('nuec') || k.includes('nuo'))) || c.includes('maylocnu') },
    { name: 'Hút bụi / Máy Lọc KK / Hút Ẩm / Tạo Ẩm', unit: 'DT', match: (k, c) => k.includes('hut bui') || (k.includes('loc kk') && (k.includes('hut am') || k.includes('tao am'))) },
    { name: 'Máy Lạnh', unit: 'SL', match: (k, c) => /^may\s*lanh$/.test(k) || c === 'maylanh' },
    { name: 'Điện tử', unit: 'DT', match: (k, c) => /^dien\s*tu$/.test(k) || c === 'dientu' },
    { name: 'Laptop', unit: 'DT', match: (k, c) => /^laptop$/.test(k) || c === 'laptop' },
    { name: 'Loa', unit: 'DT', match: (k, c) => /^loa$/.test(k) || c === 'loa' }
  ];

  function cleanProgramNameAndUnit(rawName, existingUnit = '') {
    let s = String(rawName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    // 1. Lọc nhiễu đầu dòng sinh ra từ dấu +, sao vàng ★ bị OCR đọc nhầm (<7?, <7, S7, #, ®, @, *)
    s = s.replace(/^(?:[+\-*•★☆■□·.#®@©<>?\/\\|]+\s*|(?:<7\??|S7|57|87)\s+)+/i, '').trim();
    s = s.replace(/^[+\-*•★☆■□·.#®@©<>?\/\\|\s]+/, '').trim();

    // 2. Tách tiền tố tháng (VD: "T12 - ", "TO1-", "TO01-") nếu có để chuẩn hóa phần tên ngành hàng bên trong
    let monthPrefix = '';
    const mPref = s.match(/^(T[0O]{0,2}\d{1,2})\s*[-–—:]?\s*(.+)$/i);
    if (mPref && mPref[2] && mPref[2].trim().length >= 2) {
      const mNum = parseInt(mPref[1].slice(1).replace(/[Oo]/g, '0'), 10);
      if (Number.isFinite(mNum) && mNum >= 1 && mNum <= 12) {
        monthPrefix = `T${String(mNum).padStart(2, '0')}`;
        s = mPref[2].trim();
      }
    }

    // 3. Xác định đơn vị DT / SL và xóa lỗi OCR khung viền pill ở cuối tên (or, br, oT, ot, Dï, Dĩ, D7, ©7, pï, P°ï, °r, 8t...)
    let unit = String(existingUnit || '').toUpperCase() === 'SL' ? 'SL' : 'DT';
    let hasExplicitUnit = false;
    const explicitUnit = s.match(/\b(DT|SL)\s*$/i);
    if (explicitUnit) {
      unit = explicitUnit[1].toUpperCase();
      hasExplicitUnit = true;
      s = s.slice(0, explicitUnit.index).trim();
    } else if (/\bSL\b/.test(s) || /\b(?:si|s1|5l|st|8t|8l)\s*$/i.test(s)) {
      unit = 'SL';
      hasExplicitUnit = true;
      s = s.replace(/\b(?:SL|si|s1|5l|st|8t|8l)\b\s*$/i, '').replace(/\bSL\b/g, '').trim();
    } else {
      // Xóa lặp lại tối đa 3 lần các ký tự nhiễu pill [DT] ở cuối (kể cả Dï, Dĩ, D7, ©7, ©T, P°ï, pï, Dpï, °r, DporT...)
      for (let pass = 0; pass < 3; pass++) {
        const next = s
          .replace(/(?:\s+|\.)(?:[°©®][a-zA-Z0-9]{0,2}|[DdPp][pbo0°r]{0,2}[iïĩ7]|p[iïĩ]|DT|oT|ot|0T|or|br|0r|DI|D1|pr|opr|bot|Dpr|DporT|Dpor|Dpot|porT|DprT|DpT|DorT|Dor|ort|b1|Dr|pt|bt|pT)\s*$/i, '')
          .replace(/(?:\s+|\.)D[pbo0r]{1,3}[tT1I]\s*$/i, '')
          .trim();
        if (next === s) break;
        hasExplicitUnit = true;
        s = next;
      }
    }
    s = s.replace(/[.,\s]+$/, '').replace(/\s{2,}/g, ' ').trim();

    // 4. Chuẩn hóa chính tả tiếng Việt chuẩn ĐMX/TGDĐ theo từ điển ngành hàng
    const key = stripVn(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const compact = key.replace(/\s+/g, '');
    const matched = CANONICAL_CONTEST_PROGRAMS.find((entry) => entry.match(key, compact));
    if (matched) {
      s = matched.name;
      if (!matched.flexibleUnit) {
        if (!existingUnit && !hasExplicitUnit) unit = matched.unit;
        else if (matched.unit === 'SL') unit = 'SL';
      } else if (!existingUnit && !hasExplicitUnit) {
        unit = matched.unit;
      }
    } else {
      // Sửa lỗi chính tả OCR tiếng Việt phổ biến cho các chương trình mới ngoài từ điển
      s = s
        .replace(/\bTủ\s+dong\b/gi, 'Tủ đông')
        .replace(/\bTủ\s+mat\b/gi, 'Tủ mát')
        .replace(/\bMay\s+loc\s+nu[eéôo]c\b/gi, 'Máy lọc nước')
        .replace(/\bMay\s+lanh\b/gi, 'Máy Lạnh')
        .replace(/\bBao\s+hiem\b/gi, 'Bảo hiểm')
        .replace(/\bTra\s+cham\b/gi, 'Trả chậm')
        .replace(/\bH[uú]t\s+Am\b/g, 'Hút Ẩm')
        .replace(/\(\s*Tao\s+Am\b/gi, '/ Tạo Ẩm')
        .replace(/\bTao\s+Am\b/gi, 'Tạo Ẩm')
        .replace(/\bVi\s*tra\s*sau\b/gi, 'Ví trả sau')
        .replace(/\bĐồng\s+hd\b/gi, 'Đồng hồ')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }

    const finalName = monthPrefix ? `${monthPrefix} - ${s}` : s;
    return { name: finalName, unit };
  }

  function isContestHeaderNoiseRow(name, actual, target, cumPct, projPct) {
    const k = stripVn(String(name || '')).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (!k) return true;
    const exactHeader = /^(?:chuong\s*trinh|ten\s*chuong\s*trinh|nganh\s*hang|ten\s*nganh\s*hang|thuc\s*hien|target|target\s*ngay|hang\s*vung|stt|tong\s*hop)$/.test(k);
    if (exactHeader) return true;
    const hasAnyMetric = Number.isFinite(actual) || Number.isFinite(target) || Number.isFinite(cumPct) || Number.isFinite(projPct);
    if (!hasAnyMetric && /\b(?:chuong\s*trinh|nganh\s*hang|thuc\s*hien|hang\s*vung)\b/.test(k) && !/\d/.test(k)) {
      return true;
    }
    return false;
  }

  function normalizeContestItem(raw, period = 'cumulative') {
    if (!raw || typeof raw !== 'object') return null;
    const rawName = String(raw.name || '').trim();
    if (!rawName) return null;
    const cleaned = cleanProgramNameAndUnit(rawName, raw.unit);
    const name = cleaned.name || rawName;
    const actual = (raw.actual === null || raw.actual === undefined || raw.actual === '') ? null : Number(raw.actual);
    const target = (raw.target === null || raw.target === undefined || raw.target === '') ? null : Number(raw.target);
    const hasDecimalVal = (Number.isFinite(actual) && Math.abs(actual - Math.round(actual)) >= 0.005) ||
      (Number.isFinite(target) && Math.abs(target - Math.round(target)) >= 0.005);
    const unit = hasDecimalVal ? 'DT' : cleaned.unit;
    let cumPct = (raw.cumPct === null || raw.cumPct === undefined || raw.cumPct === '') ? null : Number(raw.cumPct);
    let projPct = (raw.projPct === null || raw.projPct === undefined || raw.projPct === '') ? null : Number(raw.projPct);
    if (isContestHeaderNoiseRow(name, actual, target, cumPct, projPct)) return null;

    if (Number.isFinite(actual) && Number.isFinite(target) && target > 0) {
      cumPct = Math.round(((actual / target) * 100) * 10) / 10;
    } else if (!Number.isFinite(cumPct)) {
      cumPct = null;
    }

    // Lũy kế: giữ nguyên đúng % Dự kiến HT đọc từ ảnh gốc, KHÔNG áp dụng công thức hay thay bằng % Lũy kế
    const isRt = period === 'realtime';
    if (!Number.isFinite(projPct)) {
      projPct = isRt ? cumPct : null;
    }
    const gap = (Number.isFinite(actual) && Number.isFinite(target)) ? Math.round((target - actual) * 100) / 100 : null;
    const status = classifyStatus(projPct);
    const origTargetRaw = (raw.origTarget === null || raw.origTarget === undefined || raw.origTarget === '') ? null : Number(raw.origTarget);
    const origTarget = (Number.isFinite(origTargetRaw) && origTargetRaw > 0)
      ? origTargetRaw
      : (Number.isFinite(target) && target > 0 ? target : null);
    const origProjRaw = (raw.origProjPct === null || raw.origProjPct === undefined || raw.origProjPct === '') ? null : Number(raw.origProjPct);
    const origProjPct = Number.isFinite(origProjRaw) ? origProjRaw : (Number.isFinite(projPct) ? projPct : null);

    const group = normalizeContestGroupId(raw.manualGroup) || classifyContestGroup(name);

    return {
      name,
      unit,
      group,
      star: Boolean(raw.star),
      actual: Number.isFinite(actual) ? actual : null,
      target: Number.isFinite(target) ? target : null,
      origTarget,
      origProjPct,
      cumPct,
      projPct,
      gap,
      status,
      rank: String(raw.rank || '—').trim() || '—'
    };
  }

  function estimateContestProjFactor(items) {
    const ratios = [];
    (items || []).forEach((it) => {
      if (it && it.cumPct > 0 && it.projPct > 0) {
        const r = it.projPct / it.cumPct;
        if (r >= 0.9 && r <= 35) ratios.push(r);
      }
    });
    if (!ratios.length) return 1;
    ratios.sort((a, b) => a - b);
    return ratios[Math.floor(ratios.length / 2)];
  }

  function computeAdjustedContestItem(item, nextTargetVal) {
    if (!item) return null;
    const nt = Number(nextTargetVal);
    if (!Number.isFinite(nt) || nt <= 0) return { ...item };

    const baseTarget = (Number.isFinite(item.origTarget) && item.origTarget > 0)
      ? item.origTarget
      : (Number.isFinite(item.target) && item.target > 0 ? item.target : nt);
    const baseProj = Number.isFinite(item.origProjPct)
      ? item.origProjPct
      : (Number.isFinite(item.projPct) ? item.projPct : null);

    const actual = Number.isFinite(item.actual) ? item.actual : null;
    const cumPct = (actual !== null && nt > 0)
      ? Math.round(((actual / nt) * 100) * 10) / 10
      : item.cumPct;

    let projPct = null;
    if (baseProj !== null && baseTarget > 0) {
      projPct = Math.abs(nt - baseTarget) < 0.005
        ? baseProj
        : Math.round((baseProj * (baseTarget / nt)) * 10) / 10;
    }

    const gap = actual !== null ? Math.round((nt - actual) * 100) / 100 : null;
    const status = classifyStatus(projPct);
    return {
      ...item,
      target: Math.round(nt * 100) / 100,
      origTarget: baseTarget,
      origProjPct: baseProj,
      cumPct,
      projPct,
      gap,
      status
    };
  }

  function applyTargetAdjustments(newTargetsByIdx) {
    if (!tdState.contest || !Array.isArray(tdState.contest.items)) return null;
    const updatedItems = tdState.contest.items.map((it, idx) => {
      const hasOverride = newTargetsByIdx && Object.prototype.hasOwnProperty.call(newTargetsByIdx, idx);
      if (!hasOverride) return it;
      const val = Number(newTargetsByIdx[idx]);
      if (!Number.isFinite(val) || val <= 0) return it;
      return computeAdjustedContestItem(it, val);
    });
    tdState.contest = normalizeContestData({
      ...tdState.contest,
      updatedAt: Date.now(),
      sourceMode: 'target_adjusted',
      items: updatedItems
    }, tdState.contest.period);
    renderContestSection();
    return tdState.contest;
  }

  function cleanStorePath(raw) {
    const s = String(raw || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    const chars = Array.from(s);
    const ascii = chars
      .map((ch) => (ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase()[0] || ' '))
      .join('');
    const cutPatterns = [
      /(?:\s*[-–—·•|]\s*|\s+)luoi\b/,
      /(?:\s*[-–—·•|]\s*|\s+)\d+\s*chuong\s*trinh\b/,
      /(?:\s*[-–—·•|]\s*|\s+)chuong\s*trinh\s+thuc\s*hien\b/,
      /(?:\s*[-–—·•|]\s*|\s+)(?:thuc\s*hien\s+target|hang\s+vung)\b/
    ];
    let cutIdx = chars.length;
    cutPatterns.forEach((re) => {
      const m = re.exec(ascii);
      if (m && m.index < cutIdx) cutIdx = m.index;
    });
    return chars.slice(0, cutIdx).join('').replace(/[-–—·•|,:\s]+$/g, '').trim();
  }

  function normalizeContestData(raw, fallbackPeriod) {
    if (!raw || typeof raw !== 'object') return null;
    const rawTitle = String(raw.title || (fallbackPeriod === 'realtime' ? 'BC THI ĐUA · REALTIME' : 'BC THI ĐUA · LŨY KẾ')).trim().toLocaleUpperCase('vi-VN');
    const inferredRealtime = /realtime|trong ngay|ht ngay|target ngay/i.test(stripVn(rawTitle));
    const period = (raw.period === 'realtime' || raw.period === 'cumulative')
      ? raw.period
      : (fallbackPeriod ? normPeriod(fallbackPeriod) : (inferredRealtime ? 'realtime' : 'cumulative'));
    const items = Array.isArray(raw.items) ? raw.items.map((it) => normalizeContestItem(it, period)).filter(Boolean) : [];
    if (!items.length) return null;
    // Tự kiểm tra & sửa lỗi OCR rớt dấu chấm thập phân trên cột Target DT (VD: Bảo hiểm NCC 37.63 -> 3763 lớn hơn cả Target cả siêu thị!)
    if (period === 'cumulative') {
      let storeTargetDt = 0;
      try {
        const st = (typeof window !== 'undefined' && window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function')
          ? window.SucKhoeModule.getState()
          : null;
        storeTargetDt = Number(st && st.current && st.current.targetDt) || 0;
      } catch (e) { }
      if (storeTargetDt > 0) {
        items.forEach((it) => {
          if (!it || it.unit === 'SL' || !Number.isFinite(it.target) || !Number.isInteger(it.target) || it.target < 1000) return;
          if (it.target > storeTargetDt * 1.15 && (it.actual === 0 || it.actual === null)) {
            const fixedT = Math.round((it.target / 100) * 100) / 100;
            if (fixedT > 0 && fixedT <= storeTargetDt) {
              it.target = fixedT;
              it.origTarget = fixedT;
              it.gap = it.actual !== null ? Math.round((fixedT - it.actual) * 100) / 100 : null;
            }
          }
        });
      }
    }
    // Tự kiểm tra & sửa các outlier % Dự kiến OCR bất thường (VD: 2342.7% khi lũy kế 6.4% và hệ số BI trung vị ~20.25)
    if (period === 'cumulative') {
      const dtRatios = [];
      const slRatios = [];
      items.forEach((it) => {
        if (it && it.cumPct >= 0.5 && Number.isFinite(it.projPct) && it.projPct > 0) {
          const r = it.projPct / it.cumPct;
          if (r >= 0.9 && r <= 35) {
            if (it.unit === 'SL') slRatios.push(r);
            else dtRatios.push(r);
          }
        }
      });
      const med = (arr) => {
        if (!arr.length) return null;
        const s = [...arr].sort((a, b) => a - b);
        return s[Math.floor(s.length / 2)];
      };
      const medDt = med(dtRatios);
      const medSl = med(slRatios);
      items.forEach((it) => {
        const f = it.unit === 'SL' ? (medSl || medDt) : medDt;
        if (!f || !it.cumPct || it.cumPct < 0.5 || !Number.isFinite(it.projPct)) return;
        const r = it.projPct / it.cumPct;
        if (it.projPct > 500 && r > Math.max(45, f * 2.8)) {
          const healed = Math.round((it.cumPct * f) * 10) / 10;
          it.projPct = healed;
          it.origProjPct = healed;
          it.status = classifyStatus(healed);
        }
      });
    }
    return {
      title: rawTitle,
      period,
      storePath: cleanStorePath(raw.storePath),
      capturedAt: String(raw.capturedAt || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      items
    };
  }

  // ---------------- PHÁT HIỆN BẢNG BC THI ĐUA & TÁCH DÒNG / CỘT / DẤU SAO ★ ----------------
  function detectContestTableGeometry(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, w, h).data;

    function pxAt(x, y) {
      const idx = (y * w + x) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      return { r, g, b, lum: 0.299 * r + 0.587 * g + 0.114 * b, sat: Math.max(r, g, b) - Math.min(r, g, b) };
    }

    // 0. Kiểm tra cấu trúc Bảng Kẻ Ô (6 cột LŨY KẾ: CHƯƠNG TRÌNH | THỰC HIỆN | TARGET | % HT | % HT DỰ KIẾN | HẠNG VÙNG
    //    hoặc 5 cột REALTIME: CHƯƠNG TRÌNH | THỰC HIỆN | TARGET NGÀY | % HT NGÀY | HẠNG VÙNG)
    const vRaw = [];
    const yV0 = Math.round(h * 0.08);
    const yV1 = Math.round(h * 0.94);
    const yVStep = Math.max(2, Math.floor((yV1 - yV0) / 280));
    const yVCount = Math.max(1, Math.ceil((yV1 - yV0) / yVStep));
    for (let x = Math.round(w * 0.22); x < Math.round(w * 0.995); x++) {
      let gCnt = 0;
      for (let y = yV0; y < yV1; y += yVStep) {
        const p = pxAt(x, y);
        if (p.lum >= 192 && p.lum <= 248 && p.sat <= 16) gCnt++;
      }
      if (gCnt / yVCount >= 0.65) vRaw.push(x);
    }
    const vLines = [];
    vRaw.forEach((x) => {
      if (!vLines.length || x - vLines[vLines.length - 1][vLines[vLines.length - 1].length - 1] > 6) {
        vLines.push([x]);
      } else {
        vLines[vLines.length - 1].push(x);
      }
    });
    const vCenters = vLines.map((c) => Math.round(c.reduce((a, b) => a + b, 0) / c.length));

    const hRaw = [];
    const xH0 = Math.round(w * 0.03);
    const xH1 = Math.round(w * 0.97);
    const xHStep = Math.max(2, Math.floor((xH1 - xH0) / 240));
    const xHCount = Math.max(1, Math.ceil((xH1 - xH0) / xHStep));
    for (let y = 0; y < h; y++) {
      let gCnt = 0;
      for (let x = xH0; x < xH1; x += xHStep) {
        const p = pxAt(x, y);
        if (p.lum >= 192 && p.lum <= 248 && p.sat <= 16) gCnt++;
      }
      if (gCnt / xHCount >= 0.65) hRaw.push(y);
    }
    const hLines = [];
    hRaw.forEach((y) => {
      // Tách từng dải liền nhau (gap > 1) để phân biệt rõ đường kẻ ngang 1–3px với dải nền xám dày của tiêu đề / lề dưới
      if (!hLines.length || y - hLines[hLines.length - 1][hLines[hLines.length - 1].length - 1] > 1) {
        hLines.push([y]);
      } else {
        hLines[hLines.length - 1].push(y);
      }
    });
    const thinHCenters = hLines
      .filter((c) => (c[c.length - 1] - c[0] + 1) <= 14)
      .map((c) => Math.round(c.reduce((a, b) => a + b, 0) / c.length));
    const topThickBands = hLines
      .filter((c) => (c[c.length - 1] - c[0] + 1) >= 16 && c[0] <= h * 0.28 && c[c.length - 1] <= h * 0.36);
    const botThickBands = hLines
      .filter((c) => (c[c.length - 1] - c[0] + 1) >= 15 && c[0] >= h * 0.85);
    const hasThickHeaderBand = topThickBands.length > 0;
    const thickHeaderBottomY = hasThickHeaderBand
      ? topThickBands[topThickBands.length - 1][topThickBands[topThickBands.length - 1].length - 1]
      : 0;
    const hCenters = hasThickHeaderBand
      ? [thickHeaderBottomY, ...thinHCenters.filter((y) => y > thickHeaderBottomY + 12)]
      : thinHCenters.slice();
    if (botThickBands.length && hCenters.length && botThickBands[0][0] > hCenters[hCenters.length - 1] + 15) {
      hCenters.push(botThickBands[0][0]);
    } else if (hCenters.length && (h - hCenters[hCenters.length - 1]) >= 24) {
      hCenters.push(h - 2);
    }

    function detectGridNameLeftX(gridRows, nameRightX) {
      if (!gridRows || !gridRows.length) return Math.round(w * 0.042);
      const xScan0 = Math.round(w * 0.008);
      const xScan1 = Math.min(nameRightX - 8, Math.round(w * 0.12));
      const thresh = Math.max(2, Math.floor(gridRows.length * 0.25));
      const runs = [];
      for (let x = xScan0; x <= xScan1; x++) {
        let rc = 0;
        for (let r = 0; r < gridRows.length; r++) {
          const yA = gridRows[r].cellY0 + 4;
          const yB = gridRows[r].cellY1 - 4;
          let hasDark = false;
          for (let y = yA; y < yB; y += 2) {
            if (pxAt(x, y).lum < 160) {
              hasDark = true;
              break;
            }
          }
          if (hasDark) rc++;
        }
        if (rc >= thresh) {
          if (!runs.length || x - runs[runs.length - 1][1] > 2) runs.push([x, x]);
          else runs[runs.length - 1][1] = x;
        }
      }
      if (runs.length >= 2) {
        const r0 = runs[0];
        const r1 = runs[1];
        const r0W = r0[1] - r0[0] + 1;
        const gap = r1[0] - r0[1];
        if (r0[0] >= Math.round(w * 0.012) && r0W <= Math.max(16, Math.round(w * 0.022)) && gap >= Math.max(5, Math.round(w * 0.005))) {
          return Math.floor((r0[1] + r1[0]) / 2);
        }
      }
      if (runs.length >= 1 && runs[0][0] >= Math.round(w * 0.02) && runs[0][0] <= Math.round(w * 0.10)) {
        return Math.max(4, runs[0][0] - 4);
      }
      return Math.round(w * 0.025);
    }

    function detectWideGridProjRect(vLeft, vRight) {
      const innerW = vRight - vLeft;
      const scan0 = vLeft + Math.round(innerW * 0.50);
      const scan1 = vRight - 3;
      const rowStart = hasThickHeaderBand ? 0 : (hCenters[0] < h * 0.36 ? 1 : 0);
      const rowBounds = [];
      for (let i = rowStart; i < hCenters.length - 1; i++) {
        const y0 = hCenters[i] + 4;
        const y1 = hCenters[i + 1] - 4;
        if (y1 - y0 >= 14) rowBounds.push([y0, y1]);
      }
      if (!rowBounds.length) {
        return { x0: vLeft + Math.round(innerW * 0.72), x1: scan1 };
      }
      const inkCnt = new Uint16Array(w);
      let rightInk = scan1;
      for (let x = scan0; x <= scan1; x++) {
        let ic = 0;
        for (let r = 0; r < rowBounds.length; r++) {
          const y0 = rowBounds[r][0];
          const y1 = rowBounds[r][1];
          for (let y = y0; y < y1; y += 2) {
            const p = pxAt(x, y);
            if ((p.sat >= 28 && p.lum <= 226) || p.lum <= 165) {
              ic++;
              break;
            }
          }
        }
        inkCnt[x] = ic;
        if (ic >= 2) rightInk = x;
      }

      const minGapW = Math.max(10, Math.round(w * 0.012));
      const findRightmostGap = (maxInkAllowed) => {
        const gaps = [];
        let cur = null;
        for (let x = scan0; x <= scan1; x++) {
          if (inkCnt[x] <= maxInkAllowed) {
            if (!cur) cur = [x, x];
            else cur[1] = x;
          } else if (cur) {
            gaps.push(cur);
            cur = null;
          }
        }
        if (cur) gaps.push(cur);
        const valid = gaps.filter((g) => g[1] < rightInk && (g[1] - g[0] + 1) >= minGapW);
        return valid.length ? valid[valid.length - 1] : null;
      };

      const chosen = findRightmostGap(0) || findRightmostGap(Math.max(1, Math.floor(rowBounds.length * 0.05)));
      if (chosen) {
        const projX0 = Math.max(chosen[0] + 2, Math.floor((chosen[0] + chosen[1]) / 2));
        if (scan1 - projX0 >= Math.round(w * 0.03)) {
          return { x0: projX0, x1: scan1 };
        }
      }
      return { x0: vLeft + Math.round(innerW * 0.72), x1: scan1 };
    }

    function scanBorderedGridRows(nameRightX, pctX0, pctX1) {
      let headerTopY = 0;
      let headerBottomY = hasThickHeaderBand
        ? thickHeaderBottomY
        : (hCenters[0] < h * 0.36 ? hCenters[1] : hCenters[0]);
      const startRowIdx = hasThickHeaderBand ? 0 : (hCenters[0] < h * 0.36 ? 1 : 0);
      const gridRows = [];
      let coloredPctRows = 0;

      for (let i = startRowIdx; i < hCenters.length - 1; i++) {
        const cellY0 = hCenters[i] + 2;
        const cellY1 = hCenters[i + 1] - 2;
        if (cellY1 - cellY0 < 20) continue;

        let darkNamePx = 0;
        let plusMarginPx = 0;
        let goldPx = 0;
        let greenPx = 0;
        let amberPx = 0;
        let redPx = 0;
        let coloredAnyPx = 0;

        for (let y = cellY0 + 3; y < cellY1 - 3; y += 2) {
          for (let x = Math.round(w * 0.012); x < Math.round(w * 0.062); x += 2) {
            if (pxAt(x, y).lum < 155) plusMarginPx++;
          }
          for (let x = Math.round(w * 0.045); x < nameRightX - 6; x += 3) {
            const p = pxAt(x, y);
            if (p.lum < 155) darkNamePx++;
          }
          for (let x = Math.round(w * 0.035); x < Math.round(w * 0.14); x++) {
            const p = pxAt(x, y);
            if (p.r > 185 && p.g > 130 && p.b < 95) goldPx++;
          }
          for (let x = pctX0; x < pctX1; x += 2) {
            const p = pxAt(x, y);
            if (p.sat < 30 || p.lum > 228) continue;
            coloredAnyPx++;
            if (p.g > p.r + 16 && p.g > p.b + 10) greenPx++;
            else if (p.r > 155 && p.g > 95 && p.g < 215 && p.b < 115 && (p.r - p.b) >= 35) amberPx++;
            else if (p.r > 145 && (p.r - p.g) >= 22 && (p.r - p.b) >= 22) redPx++;
          }
        }
        if (darkNamePx < 8) continue;

        const barColor = (greenPx >= amberPx && greenPx >= redPx && greenPx >= 5)
          ? 'green'
          : ((amberPx >= redPx && amberPx >= 5) ? 'amber' : ((redPx >= 5 || coloredAnyPx >= 12) ? 'red' : 'none'));
        if (barColor !== 'none') coloredPctRows++;

        gridRows.push({
          y0: cellY0,
          y1: cellY1,
          cellY0,
          cellY1,
          cy: Math.round((cellY0 + cellY1) / 2),
          star: goldPx >= 10,
          barColor,
          plusMarginPx
        });
      }
      // Nếu dòng đầu tiên không có dấu + mở rộng, không có sao vàng, không có màu % (chính là hàng tiêu đề CHƯƠNG TRÌNH bị lọt vào) -> loại bỏ
      if (gridRows.length >= 2 && gridRows[0].barColor === 'none' && !gridRows[0].star && gridRows[0].plusMarginPx < 6 && gridRows[0].cellY0 < h * 0.40) {
        headerBottomY = gridRows[0].cellY1;
        gridRows.shift();
      }
      return { headerTopY, headerBottomY, gridRows, coloredPctRows };
    }

    // 0a. Ưu tiên khớp Bảng Kẻ Ô 6 Cột LŨY KẾ (5 đường kẻ dọc bên trong: v0~34%, v1~49%, v2~64%, v3~76%, v4~87%)
    const g6V0 = vCenters.find((x) => x >= w * 0.22 && x <= w * 0.44);
    const g6V1 = g6V0 ? vCenters.find((x) => x >= Math.max(g6V0 + w * 0.08, w * 0.38) && x <= w * 0.58) : null;
    const g6V2 = g6V1 ? vCenters.find((x) => x >= Math.max(g6V1 + w * 0.08, w * 0.52) && x <= w * 0.72) : null;
    const g6V3 = g6V2 ? vCenters.find((x) => x >= Math.max(g6V2 + w * 0.06, w * 0.65) && x <= w * 0.83) : null;
    const g6V4 = g6V3 ? vCenters.find((x) => x >= Math.max(g6V3 + w * 0.06, w * 0.77) && x <= w * 0.94) : null;
    const g6VRight = g6V4 ? vCenters.find((x) => x >= g6V4 + w * 0.05) : null;

    if (g6V0 && g6V1 && g6V2 && g6V3 && g6V4 && hCenters.length >= 5) {
      const res6 = scanBorderedGridRows(g6V0, g6V3 + 4, g6V4 - 4);
      if (res6.gridRows.length >= 4 && res6.coloredPctRows >= 3) {
        const nameLeft6 = detectGridNameLeftX(res6.gridRows, g6V0 - 4);
        return {
          layout: 'cumulative_grid',
          width: w,
          height: h,
          headerTopY: res6.headerTopY,
          headerBottomY: res6.headerBottomY,
          rows: res6.gridRows,
          coloredBarRows: res6.coloredPctRows,
          colMap: {
            name: { x0: nameLeft6, x1: g6V0 - 4 },
            actual: { x0: g6V0 + 4, x1: g6V1 - 4 },
            target: { x0: g6V1 + 4, x1: g6V2 - 4 },
            cumPct: { x0: g6V2 + 4, x1: g6V3 - 4 },
            projected: { x0: g6V3 + 4, x1: g6V4 - 4 },
            rank: { x0: g6V4 + 4, x1: g6VRight ? (g6VRight - 3) : Math.min(w - 3, w - Math.round(w * 0.008)) }
          }
        };
      }
    }

    // 0b. Khớp Bảng Kẻ Ô 5 Cột Chế độ LƯỚI có thanh tiến độ trong cột % (v0~33%, v1~46%, v2~58%, v3~88%, cột % rộng >= 18% width)
    const b5V0 = vCenters.find((x) => x >= w * 0.24 && x <= w * 0.46);
    const b5V1 = b5V0 ? vCenters.find((x) => x >= Math.max(b5V0 + w * 0.08, w * 0.38) && x <= w * 0.64) : null;
    const b5V2 = b5V1 ? vCenters.find((x) => x >= Math.max(b5V1 + w * 0.08, w * 0.50) && x <= w * 0.74) : null;
    const b5V3 = b5V2 ? vCenters.find((x) => x >= Math.max(b5V2 + w * 0.18, w * 0.76) && x <= w * 0.95) : null;
    const b5VRight = b5V3 ? vCenters.find((x) => x >= b5V3 + w * 0.05) : null;

    if (b5V0 && b5V1 && b5V2 && b5V3 && hCenters.length >= 5) {
      const projRect5Bar = detectWideGridProjRect(b5V2, b5V3);
      const res5Bar = scanBorderedGridRows(b5V0, projRect5Bar.x0, projRect5Bar.x1);
      if (res5Bar.gridRows.length >= 4 && res5Bar.coloredPctRows >= 3) {
        const nameLeft5Bar = detectGridNameLeftX(res5Bar.gridRows, b5V0 - 4);
        return {
          layout: 'grid_5col_bar',
          width: w,
          height: h,
          headerTopY: res5Bar.headerTopY,
          headerBottomY: res5Bar.headerBottomY,
          rows: res5Bar.gridRows,
          coloredBarRows: res5Bar.coloredPctRows,
          colMap: {
            name: { x0: nameLeft5Bar, x1: b5V0 - 4 },
            actual: { x0: b5V0 + 4, x1: b5V1 - 4 },
            target: { x0: b5V1 + 4, x1: b5V2 - 4 },
            projected: projRect5Bar,
            rank: { x0: b5V3 + 4, x1: b5VRight ? (b5VRight - 3) : Math.min(w - 3, w - Math.round(w * 0.008)) }
          }
        };
      }
    }

    // 0c. Khớp 4 đường kẻ dọc của Bảng Kẻ Ô 5 Cột REALTIME gọn (không thanh tiến độ: v0~39%, v1~56%, v2~73%, v3~86%)
    const gridV0 = vCenters.find((x) => x >= w * 0.26 && x <= w * 0.46);
    const gridV1 = gridV0 ? vCenters.find((x) => x >= Math.max(gridV0 + w * 0.08, w * 0.47) && x <= w * 0.64) : null;
    const gridV2 = gridV1 ? vCenters.find((x) => x >= Math.max(gridV1 + w * 0.08, w * 0.63) && x <= w * 0.80) : null;
    const gridV3 = gridV2 ? vCenters.find((x) => x >= Math.max(gridV2 + w * 0.07, w * 0.78) && x <= w * 0.94) : null;
    const gridVRight = gridV3 ? vCenters.find((x) => x >= gridV3 + w * 0.05) : null;

    if (gridV0 && gridV1 && gridV2 && gridV3 && hCenters.length >= 5) {
      const res5 = scanBorderedGridRows(gridV0, gridV2 + 4, gridV3 - 4);
      if (res5.gridRows.length >= 4 && res5.coloredPctRows >= 3) {
        const nameLeft5 = detectGridNameLeftX(res5.gridRows, gridV0 - 4);
        return {
          layout: 'realtime_grid',
          width: w,
          height: h,
          headerTopY: res5.headerTopY,
          headerBottomY: res5.headerBottomY,
          rows: res5.gridRows,
          coloredBarRows: res5.coloredPctRows,
          colMap: {
            name: { x0: nameLeft5, x1: gridV0 - 4 },
            actual: { x0: gridV0 + 4, x1: gridV1 - 4 },
            target: { x0: gridV1 + 4, x1: gridV2 - 4 },
            projected: { x0: gridV2 + 4, x1: gridV3 - 4 },
            rank: { x0: gridV3 + 4, x1: gridVRight ? (gridVRight - 3) : Math.min(w - 3, w - Math.round(w * 0.008)) }
          }
        };
      }
    }

    // 1. Tìm dải thanh tiêu đề xám nhạt liên tục (cao >= 20px, y trong khoảng 4%..22% chiều cao)
    // Tránh nhầm với đường kẻ ngang 1px giữa các dòng bảng!
    let tableStartY = Math.round(h * 0.115);
    const yStartScan = Math.round(h * 0.04);
    const yEndScan = Math.round(h * 0.22);
    let inGrayBand = false;
    let grayBandStart = 0;
    let foundHeaderBand = null;
    for (let y = yStartScan; y <= yEndScan; y++) {
      let grayCnt = 0;
      let tot = 0;
      for (let x = Math.round(w * 0.04); x < Math.round(w * 0.96); x += 8) {
        tot++;
        const p = pxAt(x, y);
        if (p.lum >= 220 && p.lum <= 246 && p.sat <= 14) grayCnt++;
      }
      const isGrayRow = (grayCnt / Math.max(1, tot)) > 0.55;
      if (isGrayRow && !inGrayBand) {
        inGrayBand = true;
        grayBandStart = y;
      } else if (!isGrayRow && inGrayBand) {
        if (y - grayBandStart >= 18) {
          foundHeaderBand = [grayBandStart, y];
          break;
        }
        inGrayBand = false;
      }
    }
    if (!foundHeaderBand && inGrayBand && (yEndScan - grayBandStart >= 18)) {
      foundHeaderBand = [grayBandStart, yEndScan];
    }
    if (foundHeaderBand) {
      tableStartY = foundHeaderBand[1] + 2;
    }

    // 2. Quét mật độ chữ đậm (lọc sạch watermark lum > 155) ở cột tên bên trái (x = 4%..33%)
    const xL0 = Math.round(w * 0.04);
    const xL1 = Math.round(w * 0.33);
    const darkCounts = new Uint16Array(h);
    for (let y = tableStartY; y < h - 4; y++) {
      let cnt = 0;
      for (let x = xL0; x < xL1; x += 2) {
        const p = pxAt(x, y);
        if (p.lum < 155) cnt++;
      }
      darkCounts[y] = cnt;
    }

    const rawBands = [];
    let inB = false;
    let s = 0;
    for (let y = tableStartY; y < h - 4; y++) {
      if (darkCounts[y] >= 3 && !inB) {
        inB = true;
        s = y;
      } else if (darkCounts[y] < 3 && inB) {
        rawBands.push([s, y]);
        inB = false;
      }
    }
    if (inB) rawBands.push([s, h - 4]);

    const merged = [];
    rawBands.forEach((b) => {
      if (merged.length && b[0] - merged[merged.length - 1][1] <= 12) {
        merged[merged.length - 1][1] = b[1];
      } else {
        merged.push([b[0], b[1]]);
      }
    });

    // Giữ các dòng chữ thật (chiều cao >= 7px)
    const rowCenters = merged
      .filter((b) => (b[1] - b[0]) >= 7 && (b[1] - b[0]) <= 46)
      .map((b) => ({
        y0: b[0],
        y1: b[1],
        cy: Math.round((b[0] + b[1]) / 2)
      }));

    // 3. Kiểm tra màu thanh tiến độ (đỏ / cam / xanh lá) ở vùng x = 58%..79% + chữ % màu ở x = 79%..90% (cho siêu thị nhỏ nhiều dòng 0%) + sao vàng ★ ở x = 3%..9%
    let coloredBarRows = 0;
    const rows = rowCenters.map((rc) => {
      let goldPx = 0;
      let greenPx = 0;
      let amberPx = 0;
      let redPx = 0;
      let trackPx = 0;
      let trackWhiteBgPx = 0;
      let pctGreenPx = 0;
      let pctAmberPx = 0;
      let pctRedPx = 0;
      const yA = Math.max(0, rc.cy - 14);
      const yB = Math.min(h - 1, rc.cy + 18);

      for (let y = yA; y <= yB; y += 2) {
        for (let x = Math.round(w * 0.03); x < Math.round(w * 0.085); x++) {
          const p = pxAt(x, y);
          if (p.r > 185 && p.g > 130 && p.b < 95) goldPx++;
        }
        for (let x = Math.round(w * 0.58); x < Math.round(w * 0.79); x += 3) {
          const p = pxAt(x, y);
          if (p.lum >= 195 && p.lum <= 245 && p.sat <= 16) trackPx++;
          else if (p.lum >= 247 && p.sat <= 12) trackWhiteBgPx++;
          if (p.sat < 65) continue;
          if (p.g > p.r + 25 && p.g > p.b + 15) greenPx++;
          else if (p.r > 185 && p.g > 110 && p.g < 210 && p.b < 80) amberPx++;
          else if (p.r > 175 && p.g < 105 && p.b < 110) redPx++;
        }
        for (let x = Math.round(w * 0.79); x < Math.round(w * 0.90); x += 2) {
          const p = pxAt(x, y);
          if (p.sat < 30 || p.lum > 228) continue;
          if (p.g > p.r + 16 && p.g > p.b + 10) pctGreenPx++;
          else if (p.r > 155 && p.g > 95 && p.g < 215 && p.b < 115 && (p.r - p.b) >= 35) pctAmberPx++;
          else if (p.r > 145 && (p.r - p.g) >= 22 && (p.r - p.b) >= 22) pctRedPx++;
        }
      }

      let barColor = (greenPx >= amberPx && greenPx >= redPx && greenPx >= 10)
        ? 'green'
        : ((amberPx >= redPx && amberPx >= 10) ? 'amber' : (redPx >= 10 ? 'red' : 'none'));
      if (barColor === 'none' && trackPx >= 12 && trackWhiteBgPx >= 20) {
        if (pctGreenPx >= pctAmberPx && pctGreenPx >= pctRedPx && pctGreenPx >= 5) barColor = 'green';
        else if (pctAmberPx >= pctRedPx && pctAmberPx >= 5) barColor = 'amber';
        else if (pctRedPx >= 5) barColor = 'red';
      }
      if (barColor !== 'none') coloredBarRows++;

      return {
        ...rc,
        star: goldPx >= 10,
        barColor
      };
    });

    // 4. Tìm ranh giới các cột X tự động (đặc biệt tinh chỉnh chính xác cột % Dự kiến giữa thanh tiến độ và cột Hạng)
    const colMap = {
      name: { x0: Math.round(w * 0.025), x1: Math.round(w * 0.355) },
      actual: { x0: Math.round(w * 0.36), x1: Math.round(w * 0.475) },
      target: { x0: Math.round(w * 0.48), x1: Math.round(w * 0.582) },
      projected: { x0: Math.round(w * 0.79), x1: Math.round(w * 0.90) },
      rank: { x0: Math.round(w * 0.90), x1: Math.round(w * 0.99) }
    };

    if (rows.length >= 3) {
      const scanStartX = Math.round(w * 0.62);
      const scanEndX = Math.min(w - 2, Math.round(w * 0.97));
      const barOrInkRows = new Uint16Array(w);
      const textInkRows = new Uint16Array(w);

      for (let x = scanStartX; x <= scanEndX; x++) {
        let barCnt = 0;
        let txtCnt = 0;
        for (let rIdx = 0; rIdx < rows.length; rIdx++) {
          const rc = rows[rIdx];
          const yA = Math.max(0, rc.y0 - 4);
          const yB = Math.min(h - 1, rc.y1 + 4);
          let trackPx = 0;
          let hasTxt = false;
          for (let y = yA; y <= yB; y += 2) {
            const p = pxAt(x, y);
            const isColored = p.sat >= 28 && p.lum <= 224;
            const isDark = p.lum <= 165;
            const isTrack = p.lum >= 195 && p.lum <= 246 && p.sat <= 16;
            if (isColored || isDark) {
              hasTxt = true;
              trackPx += 2;
            } else if (isTrack) {
              trackPx++;
            }
          }
          if (trackPx >= 3) barCnt++;
          if (hasTxt) txtCnt++;
        }
        barOrInkRows[x] = barCnt;
        textInkRows[x] = txtCnt;
      }

      // Xác định mép phải thanh tiến độ trước khe trắng ngăn với cột % Dự kiến
      const gutterMinW = Math.max(4, Math.round(w * 0.005));
      const barPresentThresh = Math.max(2, Math.floor(rows.length * 0.5));
      const gutterMaxRows = Math.max(1, Math.floor(rows.length * 0.15));
      let seenBar = false;
      let lastBarX = 0;
      let barRightX = 0;
      let runEmpty = 0;
      for (let x = scanStartX; x <= Math.round(w * 0.85); x++) {
        if (barOrInkRows[x] >= barPresentThresh) {
          seenBar = true;
          lastBarX = x;
          runEmpty = 0;
        } else if (seenBar && x >= Math.round(w * 0.70) && barOrInkRows[x] <= gutterMaxRows) {
          runEmpty++;
          if (runEmpty >= gutterMinW) {
            barRightX = lastBarX;
            break;
          }
        } else {
          runEmpty = 0;
        }
      }

      // Gom cụm chữ đậm/chữ màu sau khe trắng thanh tiến độ -> cụm mật độ cao là cột % Dự kiến
      const clusterSearchX0 = barRightX >= Math.round(w * 0.68)
        ? barRightX + gutterMinW
        : Math.round(w * 0.74);
      const mergeCharGap = Math.max(8, Math.round(w * 0.012));
      const clusters = [];
      let cur = null;
      for (let x = clusterSearchX0; x <= scanEndX; x++) {
        if (textInkRows[x] >= 1) {
          if (!cur) {
            cur = { x0: x, x1: x, peak: textInkRows[x] };
          } else if (x - cur.x1 <= mergeCharGap) {
            cur.x1 = x;
            if (textInkRows[x] > cur.peak) cur.peak = textInkRows[x];
          } else {
            clusters.push(cur);
            cur = { x0: x, x1: x, peak: textInkRows[x] };
          }
        }
      }
      if (cur) clusters.push(cur);

      const minPeakRows = Math.max(3, Math.ceil(rows.length * 0.6));
      const minProjX0 = barRightX >= Math.round(w * 0.68)
        ? Math.max(Math.round(w * 0.73), barRightX + 3)
        : Math.round(w * 0.75);
      const projClusterIdx = clusters.findIndex((cl) => (
        cl.x0 > clusterSearchX0 &&
        cl.peak >= minPeakRows &&
        cl.x0 >= minProjX0 &&
        cl.x0 <= Math.round(w * 0.87) &&
        cl.x1 <= Math.round(w * 0.945) &&
        (cl.x1 - cl.x0) >= Math.round(w * 0.025) &&
        (cl.x1 - cl.x0) <= Math.round(w * 0.16)
      ));

      if (projClusterIdx !== -1) {
        const projCl = clusters[projClusterIdx];
        const nextCl = clusters[projClusterIdx + 1] || null;
        const padX = Math.max(5, Math.round(w * 0.006));
        const leftLimit = barRightX >= Math.round(w * 0.68) ? (barRightX + 2) : Math.round(w * 0.73);
        const rightLimit = nextCl
          ? Math.max(projCl.x1 + 2, Math.floor((projCl.x1 + nextCl.x0) / 2))
          : Math.min(w - 2, Math.round(w * 0.945));
        const refinedX0 = Math.max(leftLimit, projCl.x0 - padX);
        const refinedX1 = Math.min(rightLimit, projCl.x1 + padX);
        if (refinedX1 - refinedX0 >= Math.round(w * 0.032)) {
          colMap.projected = { x0: refinedX0, x1: refinedX1 };
          colMap.rank = { x0: Math.max(refinedX1, Math.round(w * 0.89)), x1: Math.round(w * 0.99) };
        }
      }
    }

    return {
      layout: 'cumulative_bar',
      width: w,
      height: h,
      headerTopY: 0,
      headerBottomY: tableStartY,
      rows,
      coloredBarRows,
      colMap
    };
  }

  function isContestTableImage(canvas) {
    if (!canvas) return false;
    const geom = detectContestTableGeometry(canvas);
    // Hỗ trợ cả Bảng Lũy kế (thanh tiến độ màu) và Bảng Realtime (lưới 5 cột + cột % HT ngày có màu)
    return geom.rows.length >= 4 && geom.coloredBarRows >= 3;
  }

  // ---------------- TẠO ẢNH CỘT SẠCH WATERMARK (XÓA 100% CHỮ MỜ 43751 / LINH VŨ) ----------------
  function renderWatermarkFreeStripCanvas(srcCanvas, rect, scale = 1.8, opts = {}) {
    const stripGoldStars = Boolean(opts && opts.stripGoldStars);
    const darkCutoff = (opts && Number.isFinite(opts.darkCutoff)) ? opts.darkCutoff : 168;
    const pad = 20;
    const sw = Math.max(10, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(10, Math.round(rect.y1 - rect.y0));
    const outW = Math.round(sw * scale) + pad * 2;
    const outH = Math.round(sh * scale) + pad * 2;

    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, pad, pad, Math.round(sw * scale), Math.round(sh * scale));

    const img = ctx.getImageData(0, 0, outW, outH);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Xóa tuyệt đối watermark xám nhạt (lum > 170 và độ bão hòa thấp < 38)
      // Ở cột tên: xóa toàn bộ biểu tượng sao vàng/cam ★ (kể cả viền đổ bóng ấm r-b >= 40) để OCR không sinh <7?, S7, #
      const isGoldStar = stripGoldStars && r > 125 && g > 70 && b < 120 && (r - b) >= 40;
      const isColoredInk = !isGoldStar && sat >= 42 && lum <= 212;
      const isDarkInk = !isGoldStar && lum <= darkCutoff;

      if (isColoredInk) {
        d[i] = d[i + 1] = d[i + 2] = 20;
      } else if (isDarkInk) {
        const span = Math.max(80, darkCutoff - 45);
        const v = Math.max(0, Math.min(255, Math.round(((lum - 45) / span) * 235)));
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        d[i] = d[i + 1] = d[i + 2] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return { canvas: c, pad, scale, originY: rect.y0 };
  }

  // Dựng ảnh 1 ô số sạch watermark (giữ nét khử răng cưa mượt của chữ đỏ/cam/xanh lá
  // để dấu chấm thập phân '.' và ký hiệu '%' sắc nét khi OCR PSM-7)
  function renderCleanNumericCellCanvas(srcCanvas, rect, opts = {}) {
    const sw = Math.max(4, Math.round(rect.x1 - rect.x0));
    const sh = Math.max(4, Math.round(rect.y1 - rect.y0));
    const highContrast = Boolean(opts && opts.highContrast);

    const rawC = document.createElement('canvas');
    rawC.width = sw;
    rawC.height = sh;
    const rawCtx = rawC.getContext('2d', { willReadFrequently: true });
    rawCtx.fillStyle = '#ffffff';
    rawCtx.fillRect(0, 0, sw, sh);
    rawCtx.drawImage(srcCanvas, rect.x0, rect.y0, sw, sh, 0, 0, sw, sh);

    const img = rawCtx.getImageData(0, 0, sw, sh);
    const d = img.data;
    let minX = sw;
    let minY = sh;
    let maxX = -1;
    let maxY = -1;
    let inkPx = 0;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const i = (y * sw + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC - minC;
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        const isColoredInk = sat >= 26 && lum <= 228;
        const isDarkInk = lum <= 172;
        let v = 255;

        if (isColoredInk) {
          v = highContrast
            ? Math.max(0, Math.min(255, Math.round((minC - 68) * 1.65)))
            : Math.max(0, Math.min(255, Math.round((minC - 48) * 1.38)));
        } else if (isDarkInk) {
          v = highContrast
            ? Math.max(0, Math.min(255, Math.round((lum - 55) * 2.0)))
            : Math.max(0, Math.min(255, Math.round((lum - 45) * 1.75)));
        }

        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;

        if (v < 232) {
          inkPx++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    rawCtx.putImageData(img, 0, 0);

    if (inkPx < 4 || maxX < minX || maxY < minY) {
      return { canvas: null, hasInk: false };
    }

    const cropX0 = Math.max(0, minX - 2);
    const cropY0 = Math.max(0, minY - 2);
    const cropX1 = Math.min(sw, maxX + 3);
    const cropY1 = Math.min(sh, maxY + 3);
    const cw = Math.max(2, cropX1 - cropX0);
    const ch = Math.max(2, cropY1 - cropY0);

    const targetGlyphH = highContrast ? 56 : 48;
    const scale = Math.max(2.5, Math.min(4.8, targetGlyphH / Math.max(8, ch)));
    const pad = 24;
    const drawW = Math.max(8, Math.round(cw * scale));
    const drawH = Math.max(8, Math.round(ch * scale));

    const outC = document.createElement('canvas');
    outC.width = drawW + pad * 2;
    outC.height = drawH + pad * 2;
    const outCtx = outC.getContext('2d', { willReadFrequently: true });
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, outC.width, outC.height);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(rawC, cropX0, cropY0, cw, ch, pad, pad, drawW, drawH);

    return { canvas: outC, hasInk: true, width: cw, height: ch };
  }

  // Khớp từng dòng OCR (theo tọa độ y trung tâm) về đúng hàng trong bảng
  function matchLinesToRows(lines, rowMetaList, stripMeta) {
    const out = new Array(rowMetaList.length).fill('');
    if (!Array.isArray(lines) || !rowMetaList.length) return out;
    const avgRowGap = rowMetaList.length > 1
      ? (rowMetaList[rowMetaList.length - 1].cy - rowMetaList[0].cy) / (rowMetaList.length - 1)
      : 50;
    const maxDist = Math.max(22, avgRowGap * 0.55);

    lines.forEach((ln) => {
      if (!ln || !ln.text || !ln.bbox) return;
      const txt = String(ln.text).trim();
      if (!txt) return;
      const centerInStrip = (ln.bbox.y0 + ln.bbox.y1) / 2;
      const origY = stripMeta.originY + (centerInStrip - stripMeta.pad) / stripMeta.scale;

      // Ưu tiên khớp chính xác theo ranh giới ô [cellY0, cellY1] (bảng kẻ lưới Realtime - hỗ trợ tên xuống 2 dòng!)
      let bestIdx = rowMetaList.findIndex((rm) => (
        rm.cellY0 !== undefined && rm.cellY1 !== undefined &&
        origY >= rm.cellY0 - 3 && origY <= rm.cellY1 + 3
      ));
      if (bestIdx === -1) {
        let bestDist = Infinity;
        rowMetaList.forEach((rm, idx) => {
          const dist = Math.abs(rm.cy - origY);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        if (bestDist > maxDist) bestIdx = -1;
      }
      if (bestIdx !== -1) {
        out[bestIdx] = out[bestIdx] ? `${out[bestIdx]} ${txt}` : txt;
      }
    });
    return out;
  }

  function parseContestHeader(headerText, preferredPeriod) {
    const raw = String(headerText || '').trim();
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const flat = lines.join(' ');
    const norm = stripVn(flat);

    const hasRealtimeCue = /realtime|target\s*ngay|%\s*ht\s*ngay|\bht\s*ngay\b|trong\s*ngay|hom\s*nay/i.test(norm);
    const hasCumCue = /luy\s*ke|du\s*kien\s*hoan\s*thanh|%\s*du\s*kien/i.test(norm);
    let detectedPeriod = null;
    if (hasRealtimeCue && !hasCumCue) detectedPeriod = 'realtime';
    else if (hasCumCue && !hasRealtimeCue) detectedPeriod = 'cumulative';
    const period = detectedPeriod || normPeriod(preferredPeriod || tdState.activePeriod);

    let title = period === 'realtime' ? 'BC THI ĐUA · REALTIME' : 'BC THI ĐUA · LŨY KẾ';
    const monthM = norm.match(/Thang\s*(\d{1,2}\/\d{4})/i);
    if (monthM) {
      title = period === 'realtime'
        ? `BC THI ĐUA · THÁNG ${monthM[1]} · REALTIME`
        : `BC THI ĐUA · THÁNG ${monthM[1]} · LŨY KẾ`;
    }

    let capturedAt = '';
    const capM = flat.match(/(\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4})/);
    if (capM) capturedAt = capM[1];

    let storePath = '';
    const storeSegs = flat.match(/[›>»]\s*([^›>»·•|\n]+)/g);
    if (storeSegs && storeSegs.length) {
      const lastSeg = storeSegs[storeSegs.length - 1].replace(/^[›>»]\s*/, '');
      storePath = cleanStorePath(lastSeg);
    }
    if (!storePath || /^c[uụ]m\s+\d+$/i.test(stripVn(storePath))) {
      const codeM = flat.match(/((?:\d{3,6}\s*[-–—]\s*)?[A-ZĐ][A-ZĐ0-9]{1,5}_[A-Z0-9_]+(?:\s*[-–—]\s*[^·•|\n]+)?)/);
      if (codeM) storePath = cleanStorePath(codeM[1]);
    }

    return { title, storePath, capturedAt, period, detectedPeriod };
  }

  // Với REALTIME (% HT ngày): giữ nguyên % chính xác của BI cho ngành SL số nhỏ (target <= 5),
  // chỉ sửa mất dấu chấm / thiếu số, và ép 0% khi Thực hiện = 0.
  // Với LŨY KẾ (% Dự kiến HT): GIỮ NGUYÊN 100% số đọc trực tiếp từ hình gốc,
  // KHÔNG áp dụng công thức tính lại hay hệ số nhân ngày tháng.
  function reconcileContestProjection(items, isRealtime = false) {
    if (!isRealtime) {
      return items;
    }

    return items.map((it) => {
      if (it.actual !== null && it.actual <= 0) {
        return normalizeContestItem({ ...it, projPct: 0, cumPct: 0 }, 'realtime');
      }
      if (it.cumPct === null || it.cumPct <= 0) return it;
      const expected = it.cumPct;
      let nextProj = it.projPct;
      const isSmallSl = it.unit === 'SL' && it.target !== null && it.target <= 5;
      if (nextProj === null) {
        nextProj = expected;
      } else if (Math.abs(nextProj / 10 - expected) <= 5 && Math.abs(nextProj - expected) > 15) {
        nextProj = Math.round((nextProj / 10) * 10) / 10;
      } else if (!isSmallSl && Math.abs(nextProj - expected) > Math.max(25, expected * 0.35)) {
        nextProj = expected;
      }
      return normalizeContestItem({ ...it, projPct: nextProj }, 'realtime');
    }).filter(Boolean);
  }

  function parseContestFromColumnArrays({ headerText, rowMeta, nameArr, actualArr, targetArr, cumArr, projArr, rankArr, preferredPeriod, layout, lockPeriod }) {
    const lockedPeriod = (lockPeriod && preferredPeriod) ? normPeriod(preferredPeriod) : null;
    const isCumLayout = layout === 'cumulative_bar' || layout === 'cumulative_grid';
    const head = parseContestHeader(headerText, lockedPeriod || (layout === 'realtime_grid' ? 'realtime' : (isCumLayout ? 'cumulative' : preferredPeriod)));
    if (lockedPeriod) {
      head.period = lockedPeriod;
      head.detectedPeriod = lockedPeriod;
      if (lockedPeriod === 'cumulative' && /REALTIME/i.test(head.title)) {
        head.title = head.title.replace(/REALTIME/gi, 'LŨY KẾ');
      } else if (lockedPeriod === 'realtime' && /LŨY KẾ/i.test(head.title)) {
        head.title = head.title.replace(/LŨY KẾ/gi, 'REALTIME');
      }
    } else if (layout === 'realtime_grid' && !head.detectedPeriod) {
      head.period = 'realtime';
      head.detectedPeriod = 'realtime';
      if (!/REALTIME/i.test(head.title)) head.title = 'BC THI ĐUA · REALTIME';
    } else if (isCumLayout) {
      // Bảng có thanh tiến độ ngang hoặc bảng kẻ ô 6 cột (% HT | % HT DỰ KIẾN) luôn là BC Thi đua Lũy kế
      const normHead = stripVn(String(headerText || ''));
      const strongRtOnly = /realtime|target\s*ngay|%\s*ht\s*ngay|\bht\s*ngay\b/i.test(normHead) && !/luy\s*ke|du\s*kien/i.test(normHead);
      if (!strongRtOnly) {
        head.period = 'cumulative';
        head.detectedPeriod = 'cumulative';
        if (/REALTIME/i.test(head.title)) {
          head.title = head.title.replace(/REALTIME/gi, 'LŨY KẾ');
        }
      }
    }
    const rawItems = [];
    for (let i = 0; i < rowMeta.length; i++) {
      const { name, unit } = cleanProgramNameAndUnit(nameArr[i] || '');
      if (!name || name.length < 2) continue;
      const actual = parseTableNum(actualArr[i]);
      const target = parseTableNum(targetArr[i]);
      const cumPctRaw = cumArr && cumArr[i] !== undefined ? parsePctCell(cumArr[i]) : null;
      const projPct = parsePctCell(projArr[i]);
      const rawRank = String(rankArr && rankArr[i] || '').trim();
      const rank = /^\d{1,3}(?:\/\d{1,3})?$/.test(rawRank) ? rawRank : '—';
      const item = normalizeContestItem({
        name,
        unit,
        star: Boolean(rowMeta[i] && rowMeta[i].star),
        actual,
        target,
        cumPct: cumPctRaw,
        projPct,
        rank
      }, head.period);
      if (item) rawItems.push(item);
    }

    const reconciled = reconcileContestProjection(rawItems, head.period === 'realtime');
    const normalized = normalizeContestData({
      title: head.title,
      period: head.period,
      storePath: head.storePath,
      capturedAt: head.capturedAt,
      updatedAt: Date.now(),
      sourceMode: 'ocr',
      items: reconciled
    }, head.period);
    if (normalized) normalized.detectedPeriod = head.detectedPeriod;
    return normalized;
  }

  async function analyzeContestImageCanvas(srcCanvas, dataUrl, callbacks) {
    const onProgress = (callbacks && callbacks.onProgress) || (() => { });
    const ensureTesseract = callbacks && callbacks.ensureTesseract;
    if (!ensureTesseract) throw new Error('Thiếu bộ nạp OCR.');

    tdState.sourceImageUrl = dataUrl || '';
    const geom = detectContestTableGeometry(srcCanvas);
    const rowCount = geom.rows.length;
    onProgress(`Phát hiện bảng BC Thi đua (${rowCount} chương trình) • Đang lọc watermark & nạp OCR...`, 16);

    const Tesseract = await ensureTesseract();
    let worker = null;
    let workerNum = null;
    try {
      worker = await Tesseract.createWorker('vie+eng', 1, {
        logger: (m) => {
          if (m && m.status === 'loading language traineddata' && typeof m.progress === 'number') {
            onProgress('Đang tải gói Tiếng Việt OCR...', 18 + Math.round(m.progress * 12));
          }
        }
      });
    } catch (e) {
      worker = await Tesseract.createWorker('eng');
    }
    try {
      workerNum = await Tesseract.createWorker('eng');
    } catch (e) {
      workerNum = null;
    }

    let headerText = '';
    let nameArr = [];
    let actualArr = [];
    let targetArr = [];
    let cumArr = [];
    let projArr = [];
    let rankArr = [];

    try {
      const isBorderedGrid = geom.layout === 'realtime_grid' || geom.layout === 'cumulative_grid' || geom.layout === 'grid_5col_bar';
      const yTop = isBorderedGrid
        ? Math.max(0, geom.rows[0].cellY0 - 4)
        : Math.max(0, (geom.rows[0] ? geom.rows[0].y0 : geom.headerBottomY) - 14);
      const yBot = isBorderedGrid
        ? Math.min(geom.height, geom.rows[rowCount - 1].cellY1 + 4)
        : Math.min(geom.height, (geom.rows[rowCount - 1] ? geom.rows[rowCount - 1].y1 : geom.height) + 18);

      const getRowCellYBounds = (i) => {
        const rm = geom.rows[i];
        if (isBorderedGrid && rm.cellY0 !== undefined && rm.cellY1 !== undefined) {
          return { y0: rm.cellY0 + 1, y1: Math.max(rm.cellY0 + 7, rm.cellY1 - 1) };
        }
        const prevMid = i > 0 ? Math.floor((geom.rows[i - 1].y1 + rm.y0) / 2) : (rm.y0 - 10);
        const nextMid = i < rowCount - 1 ? Math.ceil((rm.y1 + geom.rows[i + 1].y0) / 2) : (rm.y1 + 10);
        const cy0 = Math.max(0, prevMid, rm.y0 - 10);
        const cy1 = Math.min(geom.height, nextMid, rm.y1 + 10);
        return { y0: cy0, y1: Math.max(cy0 + 6, cy1) };
      };

      const ocrNumericColumnPerCell = async (colRect, numWorker, whitelist, parserFn) => {
        const out = new Array(rowCount).fill('');
        if (!colRect) return out;
        if (numWorker && typeof numWorker.setParameters === 'function') {
          try {
            await numWorker.setParameters({
              tessedit_pageseg_mode: '7',
              tessedit_char_whitelist: whitelist
            });
          } catch (e) { }
        }
        for (let i = 0; i < rowCount; i++) {
          const { y0, y1 } = getRowCellYBounds(i);
          const cellRect = { x0: colRect.x0, y0, x1: colRect.x1, y1 };
          const cellImg = renderCleanNumericCellCanvas(srcCanvas, cellRect, { highContrast: false });
          if (!cellImg.hasInk || !cellImg.canvas) {
            out[i] = '';
            continue;
          }
          const res = await numWorker.recognize(cellImg.canvas);
          let txt = (res && res.data && res.data.text) ? res.data.text.replace(/\s+/g, ' ').trim() : '';
          if (parserFn(txt) === null) {
            const retryImg = renderCleanNumericCellCanvas(srcCanvas, cellRect, { highContrast: true });
            if (retryImg.hasInk && retryImg.canvas) {
              if (typeof numWorker.setParameters === 'function') {
                try { await numWorker.setParameters({ tessedit_pageseg_mode: '8' }); } catch (e) { }
              }
              const res2 = await numWorker.recognize(retryImg.canvas);
              const txt2 = (res2 && res2.data && res2.data.text) ? res2.data.text.replace(/\s+/g, ' ').trim() : '';
              if (parserFn(txt2) !== null) txt = txt2;
              if (typeof numWorker.setParameters === 'function') {
                try { await numWorker.setParameters({ tessedit_pageseg_mode: '7' }); } catch (e) { }
              }
            }
          }
          out[i] = txt;
        }
        return out;
      };

      // 1. Header
      onProgress('Đang đọc tiêu đề & thông tin siêu thị (1/5)...', 26);
      const headStrip = renderWatermarkFreeStripCanvas(srcCanvas, { x0: 0, y0: geom.headerTopY || 0, x1: geom.width, y1: Math.max(50, geom.headerBottomY) }, 1.6, { darkCutoff: 192 });
      const headRes = await worker.recognize(headStrip.canvas);
      headerText = (headRes && headRes.data && headRes.data.text) || '';

      // 2. Cột Chương trình (có dấu tiếng Việt, xóa sao vàng ★ đã bắt bằng pixel để chống nhiễu # / ®)
      onProgress(`Đang đọc tên ${rowCount} chương trình thi đua (2/5)...`, 38);
      const nameStrip = renderWatermarkFreeStripCanvas(srcCanvas, { x0: geom.colMap.name.x0, y0: yTop, x1: geom.colMap.name.x1, y1: yBot }, 1.85, { stripGoldStars: true });
      const nameRes = await worker.recognize(nameStrip.canvas);
      nameArr = matchLinesToRows(nameRes && nameRes.data && nameRes.data.lines, geom.rows, nameStrip);

      const numCellWorker = workerNum || worker;

      // 3. Cột Thực hiện — đọc từng ô bằng PSM-7 để không bao giờ bị rớt dòng giữa bảng
      onProgress(`Đang đọc cột Thực hiện (${rowCount} dòng) (3/5)...`, 52);
      actualArr = await ocrNumericColumnPerCell(geom.colMap.actual, numCellWorker, '0123456789.,-', parseTableNum);

      // 4. Cột Target — đọc từng ô bằng PSM-7
      onProgress(`Đang đọc cột Target (${rowCount} dòng) (4/5)...`, 68);
      targetArr = await ocrNumericColumnPerCell(geom.colMap.target, numCellWorker, '0123456789.,-', parseTableNum);

      // 5. Cột % Dự kiến hoàn thành — đọc chính xác từng ô bằng PSM-7 trên ảnh gốc (không dùng công thức)
      onProgress(`Đang đọc chính xác từng ô % Dự kiến HT (${rowCount} dòng) (5/5)...`, 84);
      projArr = await ocrNumericColumnPerCell(geom.colMap.projected, numCellWorker, '0123456789.,-%', parsePctCell);

      // Nếu bảng có cột % HT riêng (6 cột Lũy kế), chỉ đọc dự phòng cho dòng nào thiếu Thực hiện / Target
      if (geom.colMap.cumPct) {
        cumArr = new Array(rowCount).fill('');
        for (let i = 0; i < rowCount; i++) {
          if (parseTableNum(actualArr[i]) !== null && parseTableNum(targetArr[i]) !== null) continue;
          const { y0, y1 } = getRowCellYBounds(i);
          const cellImg = renderCleanNumericCellCanvas(srcCanvas, { x0: geom.colMap.cumPct.x0, y0, x1: geom.colMap.cumPct.x1, y1 }, { highContrast: false });
          if (cellImg.hasInk && cellImg.canvas) {
            const cRes = await numCellWorker.recognize(cellImg.canvas);
            cumArr[i] = (cRes && cRes.data && cRes.data.text) ? cRes.data.text.replace(/\s+/g, ' ').trim() : '';
          }
        }
      }

      // 6. Cột Hạng vùng (nhanh)
      if (numCellWorker && typeof numCellWorker.setParameters === 'function') {
        try {
          await numCellWorker.setParameters({
            tessedit_pageseg_mode: '3',
            tessedit_char_whitelist: '0123456789/— '
          });
        } catch (e) { }
      }
      const rkStrip = renderWatermarkFreeStripCanvas(srcCanvas, { x0: geom.colMap.rank.x0, y0: yTop, x1: geom.colMap.rank.x1, y1: yBot }, 1.6);
      const rkRes = await numCellWorker.recognize(rkStrip.canvas);
      rankArr = matchLinesToRows(rkRes && rkRes.data && rkRes.data.lines, geom.rows, rkStrip);
    } finally {
      if (worker && typeof worker.terminate === 'function') {
        try { await worker.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }

    tdState.rawOcrDump = [
      `[HEADER | ${geom.layout}]\n${headerText.trim()}`,
      ...geom.rows.map((r, i) => `${i + 1}. ${r.star ? '★ ' : ''}${nameArr[i] || '?'} | TH: ${actualArr[i] || '?'} | TG: ${targetArr[i] || '?'} | DK: ${projArr[i] || '?'}`)
    ].join('\n');

    const parsed = parseContestFromColumnArrays({
      headerText,
      rowMeta: geom.rows,
      nameArr,
      actualArr,
      targetArr,
      cumArr,
      projArr,
      rankArr,
      layout: geom.layout,
      preferredPeriod: callbacks && callbacks.preferredPeriod,
      lockPeriod: Boolean(callbacks && callbacks.lockPeriod)
    });

    if (!parsed || !parsed.items.length) {
      throw new Error('Không đọc được dòng thi đua nào từ ảnh. Vui lòng thử ảnh rõ nét hơn.');
    }

    const targetPeriod = normPeriod(parsed.period);
    const skMod = typeof window !== 'undefined' ? window.SucKhoeModule : null;
    if (callbacks && callbacks.sessionCtx && skMod && typeof skMod.isSessionCurrent === 'function' && !skMod.isSessionCurrent(callbacks.sessionCtx)) {
      return parsed;
    }
    tdState.contests[targetPeriod] = parsed;
    tdState.activePeriod = targetPeriod;
    tdState.groupFilter = 'all';
    tdState.filter = 'all';
    tdState.sortBy = 'default';
    return parsed;
  }

  // ---------------- PHÂN TÍCH TỔNG HỢP BẢNG THI ĐUA ----------------
  function computeContestAnalytics(contest) {
    const items = (contest && contest.items) || [];
    const total = items.length;
    const passItems = items.filter((i) => i.status === 'pass');
    const nearItems = items.filter((i) => i.status === 'near');
    const missItems = items.filter((i) => i.status === 'miss');
    const starItems = items.filter((i) => i.star);
    const starPass = starItems.filter((i) => i.status === 'pass');
    const starMiss = starItems.filter((i) => i.status !== 'pass');
    const deepRed = missItems.filter((i) => i.projPct !== null && i.projPct < 50).sort((a, b) => (a.projPct || 0) - (b.projPct || 0));
    const topLeaders = [...passItems].sort((a, b) => (b.projPct || 0) - (a.projPct || 0)).slice(0, 3);
    const nearSorted = [...nearItems].sort((a, b) => (b.projPct || 0) - (a.projPct || 0));

    const passRate = total > 0 ? Math.round((passItems.length / total) * 1000) / 10 : 0;
    const potentialPass = passItems.length + nearItems.length;

    return {
      total,
      passCount: passItems.length,
      nearCount: nearItems.length,
      missCount: missItems.length,
      starCount: starItems.length,
      starPass,
      starMiss,
      nearSorted,
      topLeaders,
      deepRed,
      passRate,
      potentialPass
    };
  }

  function getFilteredSortedContestItems(contest) {
    let list = ((contest && contest.items) || []).slice();
    if (tdState.filter === 'star') list = list.filter((i) => i.star);
    else if (tdState.filter === 'pass') list = list.filter((i) => i.status === 'pass');
    else if (tdState.filter === 'near') list = list.filter((i) => i.status === 'near');
    else if (tdState.filter === 'miss') list = list.filter((i) => i.status === 'miss');

    if (tdState.sortBy === 'proj_asc') {
      list.sort((a, b) => (a.projPct ?? 999) - (b.projPct ?? 999));
    } else if (tdState.sortBy === 'proj_desc') {
      list.sort((a, b) => (b.projPct ?? -1) - (a.projPct ?? -1));
    } else if (tdState.sortBy === 'gap_desc') {
      list.sort((a, b) => (b.gap ?? -999999) - (a.gap ?? -999999));
    }
    return list;
  }

  // ---------------- DỰNG GIAO DIỆN DASHBOARD BC THI ĐUA ----------------
  function renderContestSection(hostEl) {
    const targetHost = hostEl || document.getElementById('skContestHost');
    if (!targetHost) return;
    if (!tdState.contest || !tdState.contest.items.length) {
      targetHost.innerHTML = '';
      targetHost.classList.remove('is-visible');
      if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.render === 'function') {
        window.SucKhoeThuongModule.render();
      }
      return;
    }

    targetHost.classList.add('is-visible');
    const c = tdState.contest;
    const isRt = c.period === 'realtime';
    const allItems = c.items || [];
    const groupCounts = { ce: 0, service: 0, ict: 0 };
    allItems.forEach((it) => {
      const g = getItemGroup(it);
      if (groupCounts[g] !== undefined) groupCounts[g]++;
    });
    const activeGroupDef = getContestGroupDef(tdState.groupFilter);
    const scopedContest = getScopedContest(c, tdState.groupFilter);
    const stats = computeContestAnalytics(scopedContest);
    const groupSections = buildContestGroupSections(c, tdState.groupFilter, true);
    const isMultiGroupView = !activeGroupDef;

    const passW = stats.total ? ((stats.passCount / stats.total) * 100).toFixed(1) : '0';
    const nearW = stats.total ? ((stats.nearCount / stats.total) * 100).toFixed(1) : '0';
    const missW = stats.total ? ((stats.missCount / stats.total) * 100).toFixed(1) : '0';

    const buildRowsHtml = (list) => list.map((it, idx) => {
      const tone = it.status === 'pass' ? 'is-pass' : (it.status === 'near' ? 'is-near' : 'is-miss');
      const barPctVal = isRt ? (it.projPct !== null ? it.projPct : (it.cumPct || 0)) : (it.cumPct || 0);
      const barW = Math.min(100, Math.max(4, barPctVal));
      let gapHtml = '<span class="sk-td-gap-muted">—</span>';
      if (it.gap !== null && !(it.actual === 0 && it.target === 0)) {
        if (it.gap > 0) {
          gapHtml = `<span class="sk-td-gap ${it.status === 'miss' ? 'is-miss' : 'is-near'}">Thiếu ${fmtVal(it.gap, it.unit)}</span>`;
        } else {
          gapHtml = `<span class="sk-td-gap is-pass">Vượt +${fmtVal(Math.abs(it.gap), it.unit)}</span>`;
        }
      }
      return `
        <tr class="${it.star ? 'is-star-row' : ''}">
          <td class="sk-td-stt-col">${idx + 1}</td>
          <td class="sk-td-col-name">
            <div class="sk-td-prog-cell">
              ${it.star ? `<span class="sk-td-star" title="Chương trình trọng điểm">★</span>` : `<span class="sk-td-dot ${tone}"></span>`}
              <span class="sk-td-prog-name">${esc(it.name)}</span>
              <span class="sk-td-prog-tags">
                <span class="sk-td-unit-tag${it.unit === 'SL' ? ' is-sl' : ''}">${esc(it.unit)}</span>
              </span>
            </div>
          </td>
          <td class="sk-td-num" data-td-cell="actual" data-label="Thực hiện">${fmtVal(it.actual, it.unit)}</td>
          <td class="sk-td-num sk-td-target" data-td-cell="target" data-label="${isRt ? 'Target ngày' : 'Target'}">
            ${fmtVal(it.target, it.unit)}
            ${(it.origTarget && it.target !== null && Math.abs(it.target - it.origTarget) >= 0.005)
              ? `<span class="sk-td-target-orig" title="Target gốc trước khi điều chỉnh">Gốc: ${fmtVal(it.origTarget, it.unit)}</span>`
              : ''}
          </td>
          <td class="sk-td-num" data-td-cell="gap" data-label="Thiếu / Vượt">${gapHtml}</td>
          <td class="sk-td-col-prog">
            <div class="sk-td-prog-wrap">
              <div class="sk-td-bar-box">
                <div class="sk-td-bar-top">
                  <span>${isRt ? 'HT ngày' : 'Lũy kế'}: <strong>${fmtPct(isRt ? barPctVal : it.cumPct)}</strong></span>
                </div>
                <div class="sk-td-bar-track">
                  <div class="sk-td-bar-fill ${tone}" style="width:${barW.toFixed(1)}%;"></div>
                </div>
              </div>
              <span class="sk-td-proj-val ${tone}">${fmtPct(it.projPct)}</span>
            </div>
          </td>
          <td class="sk-td-rank">${esc(it.rank)}</td>
        </tr>`;
    }).join('');

    const groupTablesHtml = groupSections.length
      ? groupSections.map((sec) => {
        const g = sec.def;
        const gs = sec.stats;
        const secRowsHtml = buildRowsHtml(sec.rows);
        const nearTipHtml = gs.nearSorted.length
          ? `<div class="sk-td-grp-near-tip">🔥 <strong>Ưu tiên kéo Cận đích ${esc(g.fullLabel)} (${gs.nearCount}):</strong> ${gs.nearSorted.map((i) => `<span>${esc(i.name)} (${fmtPct(i.projPct)})</span>`).join(' • ')}</div>`
          : '';
        return `
          <div class="sk-td-grp-section is-${g.id}${isMultiGroupView ? ' is-split' : ' is-single'}">
            <div class="sk-td-grp-sec-head is-${g.id}">
              <div class="sk-td-grp-sec-title">
                <span class="sk-td-grp-sec-ico" aria-hidden="true">${g.icon}</span>
                <span>${esc(isMultiGroupView ? g.bannerTitle : `${g.fullLabel} (${gs.total} CT)`)}</span>
              </div>
              <div class="sk-td-grp-sec-right">
                <div class="sk-td-grp-sec-pills">
                  <span class="sk-td-gpill is-tot">${gs.total} CT</span>
                  <span class="sk-td-gpill is-pass">Đạt ${gs.passCount} (${gs.passRate}%)</span>
                  <span class="sk-td-gpill is-near">Cận ${gs.nearCount}</span>
                  <span class="sk-td-gpill is-miss">Chưa đạt ${gs.missCount}</span>
                </div>
                ${isMultiGroupView ? `<button type="button" class="sk-td-grp-exp-btn" data-td-export-group="${g.id}" title="Xuất ảnh PNG riêng cho ${esc(g.fullLabel)}">📸 Xuất PNG ${esc(g.label)}</button>` : ''}
              </div>
            </div>
            <div class="sk-td-table-scroll sk-td-grp-table-scroll">
              <table class="sk-td-table sk-contest-table is-grp-${g.id}">
                <thead>
                  <tr>
                    <th class="sk-ct-th-stt"><span class="sk-th-desk">STT</span><span class="sk-th-mob">#</span></th>
                    <th class="sk-ct-th-name">${isMultiGroupView ? 'CHƯƠNG TRÌNH' : `CHƯƠNG TRÌNH (${esc(g.fullLabel)})`}</th>
                    <th class="sk-td-num sk-ct-th-actual"><span class="sk-th-desk">THỰC HIỆN</span><span class="sk-th-mob">TH</span></th>
                    <th class="sk-td-num sk-ct-th-target"><span class="sk-th-desk">${isRt ? 'TARGET NGÀY' : 'TARGET'}</span><span class="sk-th-mob">TARGET</span></th>
                    <th class="sk-td-num sk-ct-th-gap"><span class="sk-th-desk">CÒN THIẾU / VƯỢT</span><span class="sk-th-mob">THIẾU/DƯ</span></th>
                    <th class="sk-ct-th-prog"><span class="sk-th-desk">${isRt ? '% HT NGÀY' : '% LŨY KẾ &amp; DỰ KIẾN HT'}</span><span class="sk-th-mob">${isRt ? '% HT' : '% DK'}</span></th>
                    <th class="sk-td-rank">HẠNG</th>
                  </tr>
                </thead>
                <tbody>
                  ${secRowsHtml || `<tr><td colspan="7" style="text-align:center;padding:22px;color:#64748b;">Không có chương trình nào thuộc bộ lọc này.</td></tr>`}
                </tbody>
              </table>
            </div>
            ${nearTipHtml}
          </div>`;
      }).join('')
      : `<div class="sk-td-empty-filter">Không có chương trình nào thuộc bộ lọc này.</div>`;

    const nearActionHtml = stats.nearSorted.length
      ? stats.nearSorted.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.projPct)}, thiếu <strong>${fmtVal(i.gap, i.unit)}</strong>)`).join(' • ')
      : 'Không có chương trình nào ở vùng cận đích.';

    const starActionHtml = stats.starCount > 0
      ? `Đạt <strong>${stats.starPass.length}/${stats.starCount}</strong> chương trình trọng điểm.${stats.starMiss.length ? ' Cần đẩy gấp: ' + stats.starMiss.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.projPct)}, thiếu ${fmtVal(i.gap, i.unit)})`).join(' • ') : ' Toàn bộ nhóm trọng điểm đều đã về đích!'}`
      : 'Chưa đánh dấu chương trình trọng điểm (★).';

    const topActionHtml = stats.topLeaders.length
      ? stats.topLeaders.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.projPct)})`).join(' • ')
      : 'Chưa có chương trình đạt ≥ 100%.';

    const deepRedHtml = stats.deepRed.length
      ? stats.deepRed.slice(0, 5).map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.projPct)})`).join(' • ')
      : 'Không có chương trình nào dưới 50%.';

    targetHost.innerHTML = `
      <div class="sk-sec-head" style="margin-top:6px;">
        <h3 class="sk-sec-title"><span class="sk-sec-dot is-amber"></span>5. Phân tích Bảng Thi Đua Siêu Thị (${isRt ? 'BC Thi đua Realtime' : 'BC Thi đua Lũy kế'})</h3>
      </div>

      <section class="sk-td-card${isRt ? ' is-realtime' : ''}">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">🏆 ${esc(c.title)}<span class="sk-td-period-chip ${isRt ? 'is-realtime' : 'is-cumulative'}">${isRt ? '⚡ REALTIME' : '📊 LŨY KẾ'}</span>${activeGroupDef ? `<span class="sk-td-grp-chip is-${activeGroupDef.id}">${activeGroupDef.icon} ${esc(activeGroupDef.fullLabel)}</span>` : ''}</h4>
            <div class="sk-td-sub">
              ${c.storePath ? `<span>🏬 ${esc(c.storePath)}<button type="button" class="sk-td-edit-name-btn" id="skTdBtnEditStoreName" title="Đổi tên siêu thị" aria-label="Đổi tên siêu thị">✏️</button></span>` : ''}
              ${c.capturedAt ? `<span>🕒 Chụp lúc ${esc(c.capturedAt)}</span>` : ''}
              <span>📊 ${activeGroupDef ? `${stats.total}/${allItems.length} chương trình (${esc(activeGroupDef.fullLabel)})` : `${stats.total} chương trình`}</span>
            </div>
          </div>
          <div class="sk-td-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-primary" id="skTdBtnExportCombined" hidden style="display:none;">🖼️ Xuất Mục 1 &amp; 5</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdBtnAdjustTarget" hidden style="display:none;">🎯 Chỉnh Target ngành hàng</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skTdBtnExportPng">${activeGroupDef ? `📸 Xuất PNG · ${esc(activeGroupDef.label)}` : '📸 Xuất PNG Thi đua'}</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdBtnCopyZalo" hidden style="display:none;">📋 Copy Zalo</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skTdBtnEdit" hidden style="display:none;">✏️ Sửa bảng</button>
            ${tdState.sourceImageUrl ? `<button type="button" class="sk-btn sk-btn-sm" id="skTdBtnSource" hidden style="display:none;">🖼️ Ảnh gốc</button>` : ''}
          </div>
        </div>

        <!-- Bộ chọn nhóm ngành hàng: Tất cả / CE / DỊCH VỤ / ICT -->
        <div class="sk-td-group-bar" role="tablist" aria-label="Chọn nhóm ngành hàng thi đua">
          <span class="sk-td-group-lbl">Nhóm:</span>
          <div class="sk-td-group-btns">
            <button type="button" class="sk-td-grp-btn is-all${tdState.groupFilter === 'all' ? ' is-active' : ''}" data-td-group="all" role="tab" aria-selected="${tdState.groupFilter === 'all' ? 'true' : 'false'}">
              <span class="sk-td-grp-txt">Tất cả</span>
              <span class="sk-td-grp-cnt">${allItems.length}</span>
            </button>
            ${CONTEST_GROUP_DEFS.map((g) => `
            <button type="button" class="sk-td-grp-btn is-${g.id}${tdState.groupFilter === g.id ? ' is-active' : ''}" data-td-group="${g.id}" role="tab" aria-selected="${tdState.groupFilter === g.id ? 'true' : 'false'}">
              <span class="sk-td-grp-ico" aria-hidden="true">${g.icon}</span>
              <span class="sk-td-grp-txt">${esc(g.label)}</span>
              <span class="sk-td-grp-cnt">${groupCounts[g.id] || 0}</span>
            </button>`).join('')}
          </div>
        </div>

        <!-- 4 Ô Tóm Tắt Thi Đua -->
        <div class="sk-td-summary-grid">
          <div class="sk-td-stat">
            <span class="sk-td-stat-lbl">Tổng chương trình</span>
            <span class="sk-td-stat-val">${stats.total}</span>
            <span class="sk-td-stat-sub">★ ${stats.starCount} trọng điểm (${stats.starPass.length} đạt)</span>
          </div>
          <div class="sk-td-stat is-pass">
            <span class="sk-td-stat-lbl">Đạt đích (≥ 100%)</span>
            <span class="sk-td-stat-val">${stats.passCount}</span>
            <span class="sk-td-stat-sub">Chiếm ${stats.passRate}% tổng CT</span>
          </div>
          <div class="sk-td-stat is-near">
            <span class="sk-td-stat-lbl">Cận đích (80–99%)</span>
            <span class="sk-td-stat-val">${stats.nearCount}</span>
            <span class="sk-td-stat-sub">Kéo về đạt → ${stats.potentialPass}/${stats.total} CT</span>
          </div>
          <div class="sk-td-stat is-miss">
            <span class="sk-td-stat-lbl">Chưa đạt (&lt; 80%)</span>
            <span class="sk-td-stat-val">${stats.missCount}</span>
            <span class="sk-td-stat-sub">${stats.deepRed.length} CT dưới 50%</span>
          </div>
        </div>

        <!-- Thanh phân bổ tỷ lệ Đạt / Cận đích / Chưa đạt -->
        <div class="sk-td-seg-wrap">
          <div class="sk-td-seg-bar">
            <div class="sk-td-seg is-pass" style="width:${passW}%;" title="Đạt: ${stats.passCount}"></div>
            <div class="sk-td-seg is-near" style="width:${nearW}%;" title="Cận đích: ${stats.nearCount}"></div>
            <div class="sk-td-seg is-miss" style="width:${missW}%;" title="Chưa đạt: ${stats.missCount}"></div>
          </div>
          <div class="sk-td-seg-legend">
            <span class="is-pass">● Đạt: ${stats.passCount} (${passW}%)</span>
            <span class="is-near">● Cận đích: ${stats.nearCount} (${nearW}%)</span>
            <span class="is-miss">● Chưa đạt: ${stats.missCount} (${missW}%)</span>
          </div>
        </div>

        <!-- Bộ lọc & sắp xếp -->
        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${tdState.filter === 'all' ? ' is-active' : ''}" data-td-filter="all">Tất cả (${stats.total})</button>
            <button type="button" class="sk-td-pill${tdState.filter === 'star' ? ' is-active' : ''}" data-td-filter="star">★ Trọng điểm (${stats.starCount})</button>
            <button type="button" class="sk-td-pill is-pass${tdState.filter === 'pass' ? ' is-active' : ''}" data-td-filter="pass">✓ Đạt (${stats.passCount})</button>
            <button type="button" class="sk-td-pill is-near${tdState.filter === 'near' ? ' is-active' : ''}" data-td-filter="near">● Cận đích (${stats.nearCount})</button>
            <button type="button" class="sk-td-pill is-miss${tdState.filter === 'miss' ? ' is-active' : ''}" data-td-filter="miss">✕ Chưa đạt (${stats.missCount})</button>
          </div>
          <select id="skTdSortSelect" class="sk-td-sort" aria-label="Sắp xếp bảng thi đua">
            <option value="default"${tdState.sortBy === 'default' ? ' selected' : ''}>Thứ tự gốc</option>
            <option value="proj_asc"${tdState.sortBy === 'proj_asc' ? ' selected' : ''}>% Dự kiến: Thấp → Cao</option>
            <option value="proj_desc"${tdState.sortBy === 'proj_desc' ? ' selected' : ''}>% Dự kiến: Cao → Thấp</option>
            <option value="gap_desc"${tdState.sortBy === 'gap_desc' ? ' selected' : ''}>Còn thiếu nhiều nhất</option>
          </select>
        </div>

        <!-- 3 Bảng chi tiết tách riêng theo nhóm CE / DỊCH VỤ / ICT -->
        <div class="sk-td-groups-stack">
          ${groupTablesHtml}
        </div>

        <!-- Gợi ý ưu tiên kéo thi đua (đã ẩn theo yêu cầu) -->
        <div class="sk-insights-list sk-td-insights-hidden" style="display:none !important;" hidden>
          <div class="sk-insight-item is-warn">
            <span class="sk-insight-ico">🔥</span>
            <div class="sk-insight-body"><strong>Ưu tiên kéo về đích (Cận đích 80–99%):</strong> ${nearActionHtml}</div>
          </div>
          <div class="sk-insight-item ${stats.starMiss.length ? 'is-risk' : 'is-good'}">
            <span class="sk-insight-ico">⭐</span>
            <div class="sk-insight-body"><strong>Nhóm Trọng điểm (★):</strong> ${starActionHtml}</div>
          </div>
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">🏆</span>
            <div class="sk-insight-body"><strong>Top vượt đích cao nhất:</strong> ${topActionHtml}</div>
          </div>
          <div class="sk-insight-item is-risk">
            <span class="sk-insight-ico">⚠️</span>
            <div class="sk-insight-body"><strong>Nhóm đỏ sâu (&lt; 50% dự kiến):</strong> ${deepRedHtml}</div>
          </div>
        </div>
      </section>`;

    // Gắn sự kiện tương tác trong bảng Thi đua
    targetHost.querySelectorAll('[data-td-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextGrp = btn.getAttribute('data-td-group') || 'all';
        if (tdState.groupFilter === nextGrp) return;
        tdState.groupFilter = nextGrp;
        renderContestSection(targetHost);
      });
    });
    targetHost.querySelectorAll('[data-td-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tdState.filter = btn.getAttribute('data-td-filter') || 'all';
        renderContestSection(targetHost);
      });
    });
    const sortSel = document.getElementById('skTdSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        tdState.sortBy = sortSel.value || 'default';
        renderContestSection(targetHost);
      });
    }
    const btnCombined = document.getElementById('skTdBtnExportCombined');
    const btnAdjTarget = document.getElementById('skTdBtnAdjustTarget');
    const btnPng = document.getElementById('skTdBtnExportPng');
    const btnCopy = document.getElementById('skTdBtnCopyZalo');
    const btnEdit = document.getElementById('skTdBtnEdit');
    const btnEditStoreName = document.getElementById('skTdBtnEditStoreName');
    const btnSrc = document.getElementById('skTdBtnSource');
    if (btnEditStoreName) {
      btnEditStoreName.addEventListener('click', () => {
        if (window.SucKhoeModule && typeof window.SucKhoeModule.openStoreNameModal === 'function') {
          window.SucKhoeModule.openStoreNameModal();
        }
      });
    }
    if (btnCombined) {
      btnCombined.addEventListener('click', () => {
        if (window.SucKhoeModule && typeof window.SucKhoeModule.exportCombined1And5Png === 'function') {
          window.SucKhoeModule.exportCombined1And5Png();
        }
      });
    }
    if (btnAdjTarget) {
      btnAdjTarget.addEventListener('click', () => {
        if (window.SucKhoeModule && typeof window.SucKhoeModule.openTargetAdjustModal === 'function') {
          window.SucKhoeModule.openTargetAdjustModal('m5');
        }
      });
    }
    targetHost.querySelectorAll('[data-td-export-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const grp = btn.getAttribute('data-td-export-group') || '';
        if (grp) exportContestPng(grp);
      });
    });
    if (btnPng) btnPng.addEventListener('click', () => exportContestPng());
    if (btnCopy) btnCopy.addEventListener('click', copyContestZalo);
    if (btnEdit) btnEdit.addEventListener('click', openContestEditModal);
    if (btnSrc) btnSrc.addEventListener('click', openContestSourceModal);
    if (window.SucKhoeThuongModule && typeof window.SucKhoeThuongModule.render === 'function') {
      window.SucKhoeThuongModule.render();
    }
  }

  // ---------------- COPY BÁO CÁO THI ĐUA ZALO ----------------
  function formatContestZaloText(c, groupFilter = tdState.groupFilter) {
    if (!c) return '';
    const activeGroupDef = getContestGroupDef(groupFilter);
    const scoped = getScopedContest(c, groupFilter);
    const s = computeContestAnalytics(scoped);
    const lines = [
      `🏆 ${c.title}${activeGroupDef ? ` · ${activeGroupDef.fullLabel}` : ''}${c.storePath ? ` — ${c.storePath}` : ''}`,
      `📊 Tổng: ${s.total} CT | ✅ Đạt: ${s.passCount} | 🟡 Cận đích: ${s.nearCount} | 🔴 Chưa đạt: ${s.missCount}`,
      ``
    ];
    if (s.starMiss.length) {
      lines.push(`⭐ TRỌNG ĐIỂM CẦN ĐẨY GẤP:`);
      s.starMiss.forEach((i) => {
        lines.push(`• ★ ${i.name}: ${fmtPct(i.projPct)} (${fmtVal(i.actual, i.unit)}/${fmtVal(i.target, i.unit)} — thiếu ${fmtVal(i.gap, i.unit)})`);
      });
      lines.push('');
    }
    if (s.nearSorted.length) {
      lines.push(`🔥 CẬN ĐÍCH (80–99%) — KÉO NHANH VỀ ĐÍCH:`);
      s.nearSorted.forEach((i) => {
        lines.push(`• ${i.name}: ${fmtPct(i.projPct)} (thiếu ${fmtVal(i.gap, i.unit)})`);
      });
      lines.push('');
    }
    if (s.topLeaders.length) {
      lines.push(`✅ TOP VƯỢT ĐÍCH:`);
      s.topLeaders.forEach((i) => {
        lines.push(`• ${i.star ? '★ ' : ''}${i.name}: ${fmtPct(i.projPct)}`);
      });
    }
    return lines.join('\n').trim();
  }

  function copyContestZalo() {
    if (!tdState.contest) return;
    const txt = formatContestZaloText(tdState.contest, tdState.groupFilter);
    const ok = () => showToastMsg('Đã copy báo cáo BC Thi đua để dán vào Zalo!', 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(txt).then(ok).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        ok();
      });
    } else ok();
  }

  // ---------------- XUẤT ẢNH PNG BẢNG THI ĐUA SẮC NÉT (1600px CANVAS, UTM AVO BOLD) ----------------
  function rrect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  async function exportContestPng(overrideGroupId) {
    if (!tdState.contest || !tdState.contest.items.length) return;
    const c = tdState.contest;
    const effectiveGroup = (typeof overrideGroupId === 'string' && overrideGroupId)
      ? (getContestGroupDef(overrideGroupId) ? normalizeContestGroupId(overrideGroupId) : 'all')
      : tdState.groupFilter;
    const activeGroupDef = getContestGroupDef(effectiveGroup);
    const scoped = getScopedContest(c, effectiveGroup);
    const s = computeContestAnalytics(scoped);
    const sections = buildContestGroupSections(c, effectiveGroup, true).filter((sec) => sec.rows.length > 0);
    if (!sections.length) {
      showToastMsg('Không có chương trình nào trong nhóm / bộ lọc đang chọn để xuất ảnh.', 'info');
      return;
    }

    const filterLabelMap = {
      star: 'Trọng điểm (★)',
      pass: 'Đạt đích (≥ 100%)',
      near: 'Cận đích (80–99%)',
      miss: 'Chưa đạt (< 80%)'
    };
    const filterLabel = filterLabelMap[tdState.filter] || '';

    if (document.fonts) {
      try {
        const sample = 'BC THI ĐUA · THÁNG 12/2026 · NHÓM CE DỊCH VỤ ICT · STT CHƯƠNG TRÌNH 100%';
        await Promise.all([
          document.fonts.load('700 15px "UTM Avo"', sample),
          document.fonts.load('700 19px "UTM Avo"', sample),
          document.fonts.load('700 24px "UTM Avo"', sample),
          document.fonts.load('700 30px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const W = 1600;
    const isRt = c.period === 'realtime';
    const isSplitMulti = !activeGroupDef;
    const headerH = 278;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';

    const rowH = isSplitMulti ? 48 : 52;
    const grpBannerH = 54;
    const colHeadH = isSplitMulti ? 44 : 48;
    const nearBarH = 42;
    const cardGapY = 24;

    const sectionLayouts = sections.map((sec) => {
      const hasNearBar = isSplitMulti && sec.stats.nearSorted.length > 0;
      const cardH = (isSplitMulti ? grpBannerH : 0) + colHeadH + sec.rows.length * rowH + (hasNearBar ? nearBarH : 0);
      return { ...sec, hasNearBar, cardH };
    });

    const bodyH = sectionLayouts.reduce((acc, sl) => acc + sl.cardH, 0) + cardGapY * Math.max(0, sectionLayouts.length - 1);
    const footerH = isSplitMulti ? 36 : 90;
    const H = headerH + bodyH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Header banner
    const grad = ctx.createLinearGradient(36, 28, W - 36, 162);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(1, isRt ? '#9a3412' : '#1e3a8a');
    rrect(ctx, 36, 28, W - 72, 134, 20);
    ctx.fillStyle = grad;
    ctx.fill();

    // Right-side badge pill
    const badgeTxt = activeGroupDef
      ? `${activeGroupDef.fullLabel}  ·  ${s.total} CT`
      : 'CHIA 3 NHÓM: CE · DỊCH VỤ · ICT';
    ctx.font = `700 16.5px ${FONT}`;
    const badgeW = Math.ceil(ctx.measureText(badgeTxt).width) + 42;
    const badgeH = 42;
    const badgeX = W - 64 - badgeW;
    const badgeY = 54;
    rrect(ctx, badgeX, badgeY, badgeW, badgeH, 21);
    ctx.fillStyle = activeGroupDef ? activeGroupDef.accent : (isRt ? '#7c2d12' : '#1d4ed8');
    ctx.fill();
    ctx.strokeStyle = activeGroupDef ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(badgeTxt, badgeX + badgeW / 2, badgeY + 27);
    ctx.textAlign = 'left';

    const titleMaxW = Math.max(420, badgeX - 84);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(`🏆 ${c.title}${activeGroupDef ? ` · ${activeGroupDef.fullLabel}` : ''}`, 64, 82, titleMaxW);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 18px ${FONT}`;
    const subTxt = `${c.storePath || 'SIÊU THỊ ĐIỆN MÁY XANH'}${c.capturedAt ? `   •   Chụp lúc ${c.capturedAt}` : ''}${filterLabel ? `   •   Lọc: ${filterLabel}` : ''}`;
    ctx.fillText(subTxt, 64, 122, W - 128);

    // 4 Stat Pills
    const statY = 178;
    const statW = (W - 72 - 54) / 4;
    const statCards = [
      { lbl: activeGroupDef ? `TỔNG CT (${activeGroupDef.label})` : 'TỔNG CHƯƠNG TRÌNH', val: `${s.total} CT${s.starCount > 0 ? ` (★ ${s.starCount})` : ''}`, bg: '#ffffff', fg: '#0f172a', bd: '#cbd5e1' },
      { lbl: 'ĐẠT ĐÍCH (≥ 100%)', val: `${s.passCount} CT (${s.passRate}%)`, bg: '#f0fdf4', fg: '#15803d', bd: '#86efac' },
      { lbl: 'CẬN ĐÍCH (80–99%)', val: `${s.nearCount} CT (dễ kéo)`, bg: '#fffbeb', fg: '#b45309', bd: '#fcd34d' },
      { lbl: 'CHƯA ĐẠT (< 80%)', val: `${s.missCount} CT`, bg: '#fef2f2', fg: '#dc2626', bd: '#fca5a5' }
    ];
    statCards.forEach((st, i) => {
      const x = 36 + i * (statW + 18);
      rrect(ctx, x, statY, statW, 78, 14);
      ctx.fillStyle = st.bg;
      ctx.fill();
      ctx.strokeStyle = st.bd;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = `700 13.5px ${FONT}`;
      ctx.fillText(st.lbl, x + 20, statY + 28);
      ctx.fillStyle = st.fg;
      ctx.font = `700 24px ${FONT}`;
      ctx.fillText(st.val, x + 20, statY + 60);
    });

    const drawRowsInsideTable = (list, startY, rh) => {
      list.forEach((it, idx) => {
        const y = startY + idx * rh;
        if (it.star) {
          ctx.fillStyle = '#fffdf2';
          ctx.fillRect(36, y, W - 72, rh);
        } else if (idx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(36, y, W - 72, rh);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(36, y);
        ctx.lineTo(W - 36, y);
        ctx.stroke();

        const midTextY = y + Math.round(rh * 0.63);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#64748b';
        ctx.font = `700 15px ${FONT}`;
        ctx.fillText(String(idx + 1), 68, midTextY);
        ctx.textAlign = 'left';

        const color = it.status === 'pass' ? '#15803d' : (it.status === 'near' ? '#d97706' : '#dc2626');
        ctx.fillStyle = it.star ? '#d97706' : color;
        ctx.font = `700 17px ${FONT}`;
        ctx.fillText(it.star ? '★' : '●', 100, midTextY);

        ctx.fillStyle = '#000000';
        ctx.font = `700 16.5px ${FONT}`;
        ctx.fillText(`${it.name} [${it.unit}]`, 126, midTextY, 520);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 16.5px ${FONT}`;
        ctx.fillText(fmtVal(it.actual, it.unit), 760, midTextY);
        ctx.fillStyle = '#475569';
        ctx.fillText(fmtVal(it.target, it.unit), 920, midTextY);

        const gapStr = (it.gap !== null && !(it.actual === 0 && it.target === 0))
          ? (it.gap > 0 ? `Thiếu ${fmtVal(it.gap, it.unit)}` : `Vượt +${fmtVal(Math.abs(it.gap), it.unit)}`)
          : '—';
        ctx.fillStyle = (it.gap !== null && !(it.actual === 0 && it.target === 0)) ? (it.gap > 0 ? (it.status === 'near' ? '#b45309' : '#dc2626') : '#15803d') : '#94a3b8';
        ctx.fillText(gapStr, 1140, midTextY);

        // Progress bar
        const bx = 1180;
        const bw = 185;
        const barY = y + Math.round((rh - 14) / 2);
        rrect(ctx, bx, barY, bw, 14, 7);
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        const barPctVal = isRt ? (it.projPct !== null ? it.projPct : (it.cumPct || 0)) : (it.cumPct || 0);
        const fw = Math.min(bw, Math.max(8, Math.round((Math.min(100, barPctVal) / 100) * bw)));
        rrect(ctx, bx, barY, fw, 14, 7);
        ctx.fillStyle = color;
        ctx.fill();

        ctx.textAlign = 'right';
        ctx.fillStyle = color;
        ctx.font = `700 17.5px ${FONT}`;
        ctx.fillText(fmtPct(it.projPct), 1466, midTextY);

        ctx.fillStyle = '#64748b';
        ctx.font = `700 15.5px ${FONT}`;
        ctx.fillText(it.rank || '—', 1536, midTextY);
        ctx.textAlign = 'left';
      });
    };

    // Render each Group Table Card
    let curY = headerH;
    sectionLayouts.forEach((sl) => {
      const g = sl.def;
      const gs = sl.stats;
      const cardH = sl.cardH;

      ctx.save();
      rrect(ctx, 36, curY, W - 72, cardH, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.clip();

      let innerY = curY;
      if (isSplitMulti) {
        // Colored gradient banner for each group (1. NHÓM CE / 2. NHÓM DỊCH VỤ / 3. NHÓM ICT)
        const gGrad = ctx.createLinearGradient(36, innerY, W - 36, innerY + grpBannerH);
        gGrad.addColorStop(0, g.hdrC1);
        gGrad.addColorStop(1, g.hdrC2);
        ctx.fillStyle = gGrad;
        ctx.fillRect(36, innerY, W - 72, grpBannerH);

        ctx.fillStyle = '#ffffff';
        ctx.font = `700 19px ${FONT}`;
        ctx.fillText(g.bannerTitle, 60, innerY + 34);

        // Crisp summary pills on the right of each group header
        const pills = [
          { t: `${gs.total} CT`, bg: '#ffffff', fg: g.hdrC1 },
          { t: `Đạt ${gs.passCount} (${gs.passRate}%)`, bg: '#dcfce7', fg: '#15803d' },
          { t: `Cận ${gs.nearCount}`, bg: '#fef3c7', fg: '#b45309' },
          { t: `Chưa đạt ${gs.missCount}`, bg: '#fee2e2', fg: '#b91c1c' }
        ];
        ctx.font = `700 14px ${FONT}`;
        let px = W - 54;
        for (let pi = pills.length - 1; pi >= 0; pi--) {
          const p = pills[pi];
          const pw = Math.ceil(ctx.measureText(p.t).width) + 26;
          px -= pw;
          rrect(ctx, px, innerY + 12, pw, 30, 15);
          ctx.fillStyle = p.bg;
          ctx.fill();
          ctx.fillStyle = p.fg;
          ctx.textAlign = 'center';
          ctx.fillText(p.t, px + pw / 2, innerY + 32);
          ctx.textAlign = 'left';
          px -= 10;
        }
        innerY += grpBannerH;

        // Soft group-tinted column header row
        ctx.fillStyle = g.thBg;
        ctx.fillRect(36, innerY, W - 72, colHeadH);
        ctx.fillStyle = g.thFg;
      } else {
        // Single-group export: vibrant colored column header matching approved mockup 2
        const gGrad = ctx.createLinearGradient(36, innerY, W - 36, innerY + colHeadH);
        gGrad.addColorStop(0, g.hdrC1);
        gGrad.addColorStop(1, g.hdrC2);
        ctx.fillStyle = gGrad;
        ctx.fillRect(36, innerY, W - 72, colHeadH);
        ctx.fillStyle = '#ffffff';
      }

      const thTextY = innerY + Math.round(colHeadH * 0.64);
      ctx.font = `700 15.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('STT', 68, thTextY);
      ctx.textAlign = 'left';
      ctx.fillText(isSplitMulti ? 'CHƯƠNG TRÌNH' : `CHƯƠNG TRÌNH (${g.fullLabel})`, 102, thTextY);
      ctx.textAlign = 'right';
      ctx.fillText('THỰC HIỆN', 760, thTextY);
      ctx.fillText(isRt ? 'TARGET NGÀY' : 'TARGET', 920, thTextY);
      ctx.fillText('CÒN THIẾU / VƯỢT', 1140, thTextY);
      ctx.textAlign = 'left';
      ctx.fillText(isRt ? '% HT NGÀY' : '% DỰ KIẾN HT', 1180, thTextY);
      ctx.textAlign = 'right';
      ctx.fillText('HẠNG', 1536, thTextY);
      ctx.textAlign = 'left';
      innerY += colHeadH;

      drawRowsInsideTable(sl.rows, innerY, rowH);
      innerY += sl.rows.length * rowH;

      if (sl.hasNearBar) {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(36, innerY, W - 72, nearBarH);
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(36, innerY);
        ctx.lineTo(W - 36, innerY);
        ctx.stroke();
        ctx.fillStyle = '#b45309';
        ctx.font = `700 15px ${FONT}`;
        const gNearTip = `🔥 Ưu tiên kéo Cận đích ${g.fullLabel} (${gs.nearCount}): ${gs.nearSorted.map((i) => `${i.name} (${fmtPct(i.projPct)})`).join('  •  ')}`;
        ctx.fillText(gNearTip, 56, innerY + 27, W - 112);
      }

      ctx.restore();

      // Crisp group-colored card border
      rrect(ctx, 36, curY, W - 72, cardH, 16);
      ctx.strokeStyle = g.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      curY += cardH + cardGapY;
    });

    // Single-group footer tip
    if (!isSplitMulti) {
      const fy = curY - cardGapY + 26;
      ctx.fillStyle = s.nearSorted.length ? '#b45309' : '#334155';
      ctx.font = `700 16.5px ${FONT}`;
      const nearTip = s.nearSorted.length
        ? `🔥 Ưu tiên kéo Cận đích ${activeGroupDef.fullLabel} (${s.nearCount}): ${s.nearSorted.map((i) => `${i.name} (${fmtPct(i.projPct)})`).join('  •  ')}`
        : `✅ Đã tổng hợp ${s.total} chương trình thi đua ${activeGroupDef.fullLabel} (${s.passCount} đạt đích).`;
      ctx.fillText(nearTip, 44, fy + 16, W - 88);
    }

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((b) => resolve(b || null), 'image/png');
      } else {
        resolve(null);
      }
    });
    const baseFile = isRt ? 'bc-thi-dua-realtime' : 'bc-thi-dua-sieu-thi';
    const fileName = activeGroupDef ? `${baseFile}-nhom-${activeGroupDef.slug}.png` : `${baseFile}-3-nhom.png`;
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh ${c.title || 'BC Thi Đua'}${activeGroupDef ? ` — ${activeGroupDef.fullLabel}` : ' (3 Nhóm CE · DỊCH VỤ · ICT)'}`,
        fileName,
        dataUrl,
        blob
      });
    } else {
      showToastMsg('Không mở được khung xem trước ảnh.', 'error');
    }
  }

  // ---------------- MODAL CHỈNH SỬA BẢNG THI ĐUA & XEM ẢNH GỐC ----------------
  function renderContestEditRows() {
    const listEl = document.getElementById('skTdEditRows');
    if (!listEl) return;
    listEl.innerHTML = tdState.editDraftItems.map((it, idx) => `
      <div class="sk-td-ed-row" data-td-ed-idx="${idx}">
        <label class="sk-td-ed-star" title="Trọng điểm ★">
          <input type="checkbox" data-td-f="star" ${it.star ? 'checked' : ''}>
          <span>★</span>
        </label>
        <input type="text" class="sk-input" data-td-f="name" value="${esc(it.name)}" placeholder="Tên chương trình">
        <select class="sk-input sk-td-ed-unit" data-td-f="unit">
          <option value="DT"${it.unit === 'DT' ? ' selected' : ''}>DT</option>
          <option value="SL"${it.unit === 'SL' ? ' selected' : ''}>SL</option>
        </select>
        <input type="text" class="sk-input sk-td-ed-num" data-td-f="actual" value="${it.actual ?? ''}" placeholder="Thực hiện">
        <input type="text" class="sk-input sk-td-ed-num" data-td-f="target" value="${it.target ?? ''}" placeholder="Target">
        <input type="text" class="sk-input sk-td-ed-num" data-td-f="projPct" value="${it.projPct ?? ''}" placeholder="% DK">
        <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" data-td-ed-del="${idx}" title="Xóa dòng">✕</button>
      </div>`).join('');

    listEl.querySelectorAll('[data-td-ed-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        collectContestEditDraftFromDom();
        const i = Number(btn.getAttribute('data-td-ed-del'));
        tdState.editDraftItems.splice(i, 1);
        renderContestEditRows();
      });
    });
  }

  function collectContestEditDraftFromDom() {
    const rows = document.querySelectorAll('#skTdEditRows .sk-td-ed-row');
    if (!rows.length) return;
    const prevDraft = tdState.editDraftItems || [];
    const out = [];
    rows.forEach((row, idx) => {
      const prev = prevDraft[idx] || {};
      const name = String(row.querySelector('[data-td-f="name"]').value || '').trim();
      const unit = row.querySelector('[data-td-f="unit"]').value || 'DT';
      const star = Boolean(row.querySelector('[data-td-f="star"]').checked);
      const actual = parseTableNum(row.querySelector('[data-td-f="actual"]').value);
      const target = parseTableNum(row.querySelector('[data-td-f="target"]').value);
      let projPct = parsePctCell(row.querySelector('[data-td-f="projPct"]').value);

      const targetChanged = target !== null && prev.target !== null && Math.abs(target - prev.target) >= 0.005;
      const projUnchanged = projPct !== null && prev.projPct !== null && Math.abs(projPct - prev.projPct) < 0.05;
      if (targetChanged && projUnchanged && target > 0) {
        const adj = computeAdjustedContestItem({ ...prev, actual, unit }, target);
        if (adj && adj.projPct !== null) projPct = adj.projPct;
      }

      out.push({
        name,
        unit,
        star,
        actual,
        target,
        origTarget: prev.origTarget || target,
        origProjPct: prev.origProjPct !== undefined ? prev.origProjPct : projPct,
        projPct,
        rank: prev.rank || '—'
      });
    });
    tdState.editDraftItems = out;
  }

  function openContestEditModal() {
    const modal = document.getElementById('skContestEditModal');
    if (!modal || !tdState.contest) return;
    const c = tdState.contest;
    const tIn = document.getElementById('skTdEdTitle');
    const sIn = document.getElementById('skTdEdStore');
    const cIn = document.getElementById('skTdEdCaptured');
    if (tIn) tIn.value = c.title || '';
    if (sIn) sIn.value = c.storePath || '';
    if (cIn) cIn.value = c.capturedAt || '';
    tdState.editDraftItems = c.items.map((x) => ({ ...x }));
    renderContestEditRows();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeContestEditModal() {
    const modal = document.getElementById('skContestEditModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function saveContestEditModal() {
    collectContestEditDraftFromDom();
    const title = String((document.getElementById('skTdEdTitle') || {}).value || 'BC THI ĐUA · LŨY KẾ').trim();
    const storePath = String((document.getElementById('skTdEdStore') || {}).value || '').trim();
    const capturedAt = String((document.getElementById('skTdEdCaptured') || {}).value || '').trim();
    const nextPeriod = (tdState.contest && tdState.contest.period) || tdState.activePeriod;
    const next = normalizeContestData({
      title,
      period: nextPeriod,
      storePath,
      capturedAt,
      updatedAt: Date.now(),
      sourceMode: 'edited',
      items: tdState.editDraftItems
    }, nextPeriod);
    if (!next) {
      showToastMsg('Cần ít nhất 1 chương trình có tên hợp lệ.', 'error');
      return;
    }
    tdState.contest = next;
    renderContestSection();
    closeContestEditModal();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      window.SucKhoeModule.syncNow([nextPeriod === 'realtime' ? 'realtimeContest' : 'contest']);
    }
    showToastMsg('Đã cập nhật & đồng bộ bảng BC Thi đua!', 'success');
  }

  function openContestSourceModal() {
    const modal = document.getElementById('skSourceModal');
    const imgEl = document.getElementById('skSourceImgEl');
    const rawEl = document.getElementById('skOcrRawText');
    if (!modal) return;
    if (imgEl) imgEl.src = tdState.sourceImageUrl || '';
    if (rawEl) rawEl.textContent = tdState.rawOcrDump || 'Chưa có dữ liệu OCR bảng Thi đua.';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function saveContestLocal() {
    // Dữ liệu BC Thi đua đã được lưu tách biệt theo từng mã ST qua PHANCA_SUCKHOE_STORE_CACHE_<MÃ_ST> trong suckhoe.js
  }

  function readContestLocal() {
    try {
      const raw = localStorage.getItem(SK_CONTEST_LOCAL_KEY);
      if (!raw) return null;
      return normalizeContestData(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function bindContestModalEvents() {
    const modal = document.getElementById('skContestEditModal');
    const btnClose = document.getElementById('skTdBtnCloseEdit');
    const btnCancel = document.getElementById('skTdBtnCancelEdit');
    const btnSave = document.getElementById('skTdBtnSaveEdit');
    const btnAddRow = document.getElementById('skTdBtnAddRow');
    if (btnClose) btnClose.addEventListener('click', closeContestEditModal);
    if (btnCancel) btnCancel.addEventListener('click', closeContestEditModal);
    if (btnSave) btnSave.addEventListener('click', saveContestEditModal);
    if (btnAddRow) {
      btnAddRow.addEventListener('click', () => {
        collectContestEditDraftFromDom();
        tdState.editDraftItems.push({ name: '', unit: 'DT', star: false, actual: 0, target: 100, projPct: 0, rank: '—' });
        renderContestEditRows();
      });
    }
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeContestEditModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && modal.classList.contains('is-open')) {
        closeContestEditModal();
      }
    });
  }

  function init() {
    bindContestModalEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.SucKhoeThiDuaModule = {
    SK_SAMPLE_CONTEST,
    CONTEST_GROUP_DEFS,
    classifyContestGroup,
    getContestGroupDef,
    buildContestGroupSections,
    getGroupFilter: () => tdState.groupFilter,
    setGroupFilter: (groupId) => {
      tdState.groupFilter = getContestGroupDef(groupId) ? normalizeContestGroupId(groupId) : 'all';
      renderContestSection();
      return tdState.groupFilter;
    },
    getActiveGroupDef: () => getContestGroupDef(tdState.groupFilter),
    getScopedContest: (period) => {
      const c = tdState.contests[period ? normPeriod(period) : tdState.activePeriod] || null;
      return c ? getScopedContest(c, tdState.groupFilter) : null;
    },
    parsePctCell,
    detectContestTableGeometry,
    isContestTableImage,
    renderWatermarkFreeStripCanvas,
    renderCleanNumericCellCanvas,
    parseContestFromColumnArrays,
    analyzeContestImageCanvas,
    computeContestAnalytics,
    estimateContestProjFactor,
    computeAdjustedContestItem,
    applyTargetAdjustments,
    renderContestSection,
    formatContestZaloText,
    exportContestPng,
    loadSample: (period) => {
      const p = normPeriod(period || tdState.activePeriod);
      const isRt = p === 'realtime';
      const baseItems = isRt
        ? SK_SAMPLE_CONTEST.items.map((it) => {
          const dayTarget = it.unit === 'SL' ? Math.max(1, Math.round(it.target / 30)) : Math.round((it.target / 30) * 100) / 100;
          const dayActual = it.unit === 'SL' ? Math.max(0, Math.round(dayTarget * (it.projPct / 100))) : Math.round((dayTarget * (it.projPct / 100)) * 100) / 100;
          const pct = dayTarget > 0 ? Math.round(((dayActual / dayTarget) * 100) * 10) / 10 : 0;
          return { ...it, actual: dayActual, target: dayTarget, cumPct: pct, projPct: pct };
        })
        : SK_SAMPLE_CONTEST.items;
      tdState.contests[p] = normalizeContestData({
        ...SK_SAMPLE_CONTEST,
        title: isRt ? 'BC THI ĐUA · THÁNG 12/2026 · REALTIME' : SK_SAMPLE_CONTEST.title,
        period: p,
        updatedAt: Date.now(),
        sourceMode: 'sample',
        items: baseItems
      }, p);
      tdState.activePeriod = p;
      tdState.groupFilter = 'all';
      tdState.filter = 'all';
      tdState.sortBy = 'default';
      renderContestSection();
      return tdState.contests[p];
    },
    setPeriod: (period) => {
      tdState.activePeriod = normPeriod(period);
      tdState.groupFilter = 'all';
      tdState.filter = 'all';
      tdState.sortBy = 'default';
      renderContestSection();
      return tdState.activePeriod;
    },
    getPeriod: () => tdState.activePeriod,
    setContest: (data, period) => {
      const p = period ? normPeriod(period) : tdState.activePeriod;
      const hadExisting = Boolean(tdState.contests[p]);
      tdState.contests[p] = data ? normalizeContestData(data, p) : null;
      if (p === tdState.activePeriod) {
        if (!hadExisting || !tdState.contests[p]) tdState.groupFilter = 'all';
        tdState.filter = 'all';
        tdState.sortBy = 'default';
        renderContestSection();
      }
      return tdState.contests[p];
    },
    clearContest: (period) => {
      if (period === 'all') {
        tdState.contests.cumulative = null;
        tdState.contests.realtime = null;
      } else {
        const p = period ? normPeriod(period) : tdState.activePeriod;
        tdState.contests[p] = null;
      }
      tdState.sourceImageUrl = '';
      tdState.rawOcrDump = '';
      tdState.groupFilter = 'all';
      tdState.filter = 'all';
      tdState.sortBy = 'default';
      renderContestSection();
    },
    getContest: (period) => tdState.contests[period ? normPeriod(period) : tdState.activePeriod] || null
  };
})();
