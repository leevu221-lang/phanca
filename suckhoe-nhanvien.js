/* ==========================================================================
   MODULE PHỤ TRỢ: DOANH THU QUY ĐỔI NHÂN VIÊN — TAB SỨC KHOẺ NHÂN VIÊN
   (suckhoe-nhanvien.js)
   - Tự phát hiện ảnh báo cáo "Doanh thu hợp nhất · Nhân viên · DT quy đổi"
     (phân biệt chuẩn xác với ảnh 11 ô KPI và ảnh bảng BC Thi đua)
   - Lọc sạch watermark chéo (lum >= 195 -> trắng tuyệt đối) và tách chữ xanh
     cột Mã NV - Họ tên (b - r >= 18) -> tách đúng 100% số dòng bảng
   - Dựng dải ảnh chuẩn hóa slot cố định cho 5 cột chính (Tên NV | Số lượng |
     Doanh thu QĐ | DT QĐ Khoản vay | % Tỉ trọng) và ánh xạ tọa độ Y từng dòng
     để không bao giờ bị lệch dòng khi OCR
   - Tự kiểm tra chéo % Tỉ trọng (dtQd / tổng DT QĐ) & tự tính Giá trị TB/SP
   - Áp dụng chuẩn hiển thị doanh thu: < 1000 là tr, >= 1000 là X,XXX tỷ
   - Xuất ảnh PNG 1600px sắc nét (UTM Avo Bold) mở khung xem trước dán Zalo
   ========================================================================== */

(function () {
  'use strict';

  const SK_SAMPLE_STAFF = {
    title: 'DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ (TỚI HẾT NGÀY 26/12) · DT QUY ĐỔI',
    subtitle: 'Toàn công ty · trang 1/1 (20 nhân viên)',
    reportDate: 'Tới 26/12',
    capturedAt: '07:45 27/12/2026',
    updatedAt: Date.now(),
    sourceMode: 'sample',
    items: [
      { code: '266798', name: 'Giang Như Ý', qty: 232, dtQd: 918, loanQd: 0, sharePct: 14.3, effTraCham: '—', effDtQd: '—' },
      { code: '38834', name: 'Ngô Thị Bé Thắm', qty: 198, dtQd: 657, loanQd: 0, sharePct: 10.2, effTraCham: '—', effDtQd: '—' },
      { code: '12803', name: 'Nguyễn Thị Nhạn', qty: 173, dtQd: 627, loanQd: 0, sharePct: 9.8, effTraCham: '—', effDtQd: '—' },
      { code: '38847', name: 'Nguyễn Hùng Mạnh', qty: 166, dtQd: 581, loanQd: 0, sharePct: 9.0, effTraCham: '—', effDtQd: '—' },
      { code: '58638', name: 'Phạm Ngọc Anh', qty: 123, dtQd: 563, loanQd: 0, sharePct: 8.8, effTraCham: '—', effDtQd: '—' },
      { code: '163662', name: 'Lê Thị Minh Thùy', qty: 147, dtQd: 435, loanQd: 0, sharePct: 6.8, effTraCham: '—', effDtQd: '—' },
      { code: '97734', name: 'Huỳnh Hoàng Phúc', qty: 142, dtQd: 401, loanQd: 0, sharePct: 6.2, effTraCham: '—', effDtQd: '—' },
      { code: '191664', name: 'Phạm Văn Đại', qty: 119, dtQd: 369, loanQd: 0, sharePct: 5.8, effTraCham: '—', effDtQd: '—' },
      { code: '157597', name: 'Nguyễn Tuấn Mi', qty: 124, dtQd: 362, loanQd: 0, sharePct: 5.6, effTraCham: '—', effDtQd: '—' },
      { code: '266797', name: 'Trần Huỳnh Đức Tài', qty: 105, dtQd: 343, loanQd: 0, sharePct: 5.3, effTraCham: '—', effDtQd: '—' },
      { code: '46944', name: 'Nguyễn Diễm My', qty: 94, dtQd: 316, loanQd: 2, sharePct: 4.9, effTraCham: '—', effDtQd: '—' },
      { code: '43751', name: 'Võ Vũ Linh', qty: 40, dtQd: 313, loanQd: 0, sharePct: 4.9, effTraCham: '—', effDtQd: '—' },
      { code: '175338', name: 'Dương Thành Được', qty: 99, dtQd: 285, loanQd: 0, sharePct: 4.4, effTraCham: '—', effDtQd: '—' },
      { code: '303350', name: 'Võ Khang Hi', qty: 82, dtQd: 245, loanQd: 0, sharePct: 3.8, effTraCham: '—', effDtQd: '—' },
      { code: '23506', name: 'Tô Diệu Hiền', qty: 1, dtQd: 10, loanQd: 0, sharePct: 0.1, effTraCham: '—', effDtQd: '—' },
      { code: '7721', name: 'Nguyễn Thúy Hoa', qty: 3, dtQd: 2, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '153086', name: 'Hà Thu Trang', qty: 0, dtQd: 0, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '38849', name: 'Lê Văn Kỳ', qty: -1, dtQd: -1, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '71132', name: 'Thạch Vũ', qty: -1, dtQd: -2, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' },
      { code: '21964', name: 'Lâm Thị Như Ý', qty: -1, dtQd: -2, loanQd: 0, sharePct: 0.0, effTraCham: '—', effDtQd: '—' }
    ]
  };

  const nvState = {
    data: null,
    sourceImageUrl: '',
    rawOcrDump: '',
    filter: 'all', // 'all' | 'top' | 'mid' | 'low' | 'zero_neg'
    sortBy: 'dt_desc', // 'dt_desc' | 'dt_asc' | 'qty_desc' | 'avg_desc' | 'default'
    search: '',
    scanning: false,
    editDraftItems: [],
    initialized: false
  };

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
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase();
  }

  function showToastMsg(msg, type = 'info') {
    if (typeof window.showToast === 'function') window.showToast(msg, type);
  }

  function parseNum(raw) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw)
      .replace(/[Oo]/g, '0')
      .replace(/[lI|]/g, '1')
      .replace(/\s+/g, '')
      .replace(/[−–—]/g, '-')
      .replace(/(tỷ|ty|triệu|trieu|tr|%)/gi, '');
    if (!s || s === '-' || s === '.') return null;
    if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    } else if (/^[+-]?\d+,\d{1,2}$/.test(s)) {
      s = s.replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  // Quy tắc hiển thị doanh thu nhất quán: |n| < 1000 -> "999 tr", |n| >= 1000 -> "1,000 tỷ"
  function fmtRev(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n));
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs < 1000) return `${sign}${abs} tr`;
    const whole = Math.floor(abs / 1000);
    const frac = String(abs % 1000).padStart(3, '0');
    return `${sign}${whole.toLocaleString('en-US')},${frac} tỷ`;
  }

  function fmtInt(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return Math.round(Number(n)).toLocaleString('en-US');
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n) * 10) / 10;
    if (Math.abs(num) < 0.05) return '0.0%';
    return `${num.toFixed(1)}%`;
  }

  function fmtDec(n, digits = 2) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return Number(n).toFixed(digits);
  }

  function splitCodeAndName(rawStr) {
    const cleaned = String(rawStr || '')
      .replace(/^[+\-•*]+\s*/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const m = cleaned.match(/^(\d{3,8})\s*[-–—:]\s*(.+)$/);
    if (m) return { code: m[1].trim(), name: m[2].trim() };
    const m2 = cleaned.match(/^(\d{3,8})\s+([A-Za-zÀ-ỹĐđ].+)$/);
    if (m2) return { code: m2[1].trim(), name: m2[2].trim() };
    return { code: '', name: cleaned };
  }

  function normalizeStaffItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    let code = String(raw.code || '').trim();
    let name = String(raw.name || '').trim();
    if (!code && name) {
      const sp = splitCodeAndName(name);
      code = sp.code;
      name = sp.name;
    }
    if (!name && !code) return null;
    if (!name) name = `NV ${code}`;

    // Tương thích ngược nếu cache cũ lưu trường actual
    const rawDt = raw.dtQd !== undefined ? raw.dtQd : raw.actual;
    const qty = (raw.qty === null || raw.qty === undefined || raw.qty === '') ? null : Math.round(Number(raw.qty));
    const dtQd = (rawDt === null || rawDt === undefined || rawDt === '') ? null : Math.round(Number(rawDt) * 100) / 100;
    const loanQd = (raw.loanQd === null || raw.loanQd === undefined || raw.loanQd === '') ? 0 : Math.round(Number(raw.loanQd) * 100) / 100;
    const sharePct = (raw.sharePct === null || raw.sharePct === undefined || raw.sharePct === '') ? null : Math.round(Number(raw.sharePct) * 10) / 10;

    return {
      code,
      name,
      qty: Number.isFinite(qty) ? qty : null,
      dtQd: Number.isFinite(dtQd) ? dtQd : 0,
      loanQd: Number.isFinite(loanQd) ? loanQd : 0,
      sharePct: Number.isFinite(sharePct) ? sharePct : null,
      effTraCham: String(raw.effTraCham || '—').trim() || '—',
      effDtQd: String(raw.effDtQd || '—').trim() || '—'
    };
  }

  function normalizeStaffData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const items = Array.isArray(raw.items) ? raw.items.map(normalizeStaffItem).filter(Boolean) : [];
    if (!items.length) return null;

    // Tự tính tổng DT QĐ và kiểm tra chéo / điền khuyết % Tỉ trọng
    const totalDt = items.reduce((acc, it) => acc + (Number.isFinite(it.dtQd) ? it.dtQd : 0), 0);
    items.forEach((it) => {
      if (totalDt > 0) {
        const calcShare = Math.round(((it.dtQd / totalDt) * 100) * 10) / 10;
        if (it.sharePct === null || Math.abs(it.sharePct - calcShare) > 0.6) {
          it.sharePct = Math.abs(calcShare) < 0.05 ? 0 : calcShare;
        }
      } else if (it.sharePct === null) {
        it.sharePct = 0;
      }
      it.avgPerUnit = (it.qty !== null && it.qty > 0 && it.dtQd > 0)
        ? Math.round((it.dtQd / it.qty) * 100) / 100
        : null;
    });

    return {
      title: String(raw.title || 'DOANH THU HỢP NHẤT · NHÂN VIÊN · DT QUY ĐỔI').trim().toLocaleUpperCase('vi-VN'),
      subtitle: String(raw.subtitle || `Tổng hợp ${items.length} nhân viên`).trim(),
      reportDate: String(raw.reportDate || '').trim(),
      capturedAt: String(raw.capturedAt || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'ocr'),
      items
    };
  }

  function computeStaffAnalytics(data) {
    const items = (data && Array.isArray(data.items)) ? data.items : [];
    const totalStaff = items.length;
    const totalDt = Math.round(items.reduce((a, i) => a + (i.dtQd || 0), 0) * 100) / 100;
    const totalLoan = Math.round(items.reduce((a, i) => a + (i.loanQd || 0), 0) * 100) / 100;
    const totalQty = items.reduce((a, i) => a + (Number.isFinite(i.qty) ? i.qty : 0), 0);

    const activeSelling = items.filter((i) => (i.dtQd || 0) >= 20);
    const positiveStaff = items.filter((i) => (i.dtQd || 0) > 0);
    const lowOrZeroStaff = items.filter((i) => (i.dtQd || 0) > 0 && (i.dtQd || 0) < 20);
    const zeroOrNegStaff = items.filter((i) => (i.dtQd || 0) <= 0);

    const avgPerActive = activeSelling.length ? Math.round(totalDt / activeSelling.length) : (totalStaff ? Math.round(totalDt / totalStaff) : 0);
    const avgPerAll = totalStaff ? Math.round(totalDt / totalStaff) : 0;
    const avgPerUnit = totalQty > 0 ? Math.round((totalDt / totalQty) * 100) / 100 : null;

    const ranked = [...items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const top3 = ranked.filter((i) => (i.dtQd || 0) > 0).slice(0, 3);
    const top5 = ranked.filter((i) => (i.dtQd || 0) > 0).slice(0, 5);
    const top5Dt = Math.round(top5.reduce((a, i) => a + (i.dtQd || 0), 0));
    const top5Share = totalDt > 0 ? Math.round(((top5Dt / totalDt) * 100) * 10) / 10 : 0;
    const top3Share = totalDt > 0 ? Math.round(((top3.reduce((a, i) => a + (i.dtQd || 0), 0) / totalDt) * 100) * 10) / 10 : 0;

    // Nhóm bán hàng giá trị cao / SP (chỉ xét NV bán >= 10 SP để tránh nhiễu 1 SP)
    const highTicket = items
      .filter((i) => i.qty !== null && i.qty >= 10 && i.avgPerUnit !== null)
      .sort((a, b) => (b.avgPerUnit || 0) - (a.avgPerUnit || 0))
      .slice(0, 3);

    const topThreshold = Math.max(100, Math.round(avgPerActive * 1.15));
    const tierCounts = {
      top: items.filter((i) => (i.dtQd || 0) >= topThreshold).length,
      mid: items.filter((i) => (i.dtQd || 0) >= 20 && (i.dtQd || 0) < topThreshold).length,
      low: lowOrZeroStaff.length,
      zeroNeg: zeroOrNegStaff.length
    };

    const maxDt = Math.max(...items.map((i) => Math.max(0, i.dtQd || 0)), 1);
    const maxShare = Math.max(...items.map((i) => Math.max(0, i.sharePct || 0)), 1);

    return {
      totalStaff,
      activeCount: activeSelling.length,
      positiveCount: positiveStaff.length,
      totalDt,
      totalLoan,
      totalQty,
      avgPerActive,
      avgPerAll,
      avgPerUnit,
      top3,
      top5,
      top5Dt,
      top5Share,
      top3Share,
      highTicket,
      lowOrZeroStaff,
      zeroOrNegStaff,
      topThreshold,
      tierCounts,
      maxDt,
      maxShare
    };
  }

  // ---------------- NHẬN DIỆN ẢNH BẢNG DT QUY ĐỔI NHÂN VIÊN & TÁCH DÒNG CHỮ XANH ----------------
  function detectStaffTableGeometry(canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const d = ctx.getImageData(0, 0, w, h).data;

    function pxAt(x, y) {
      const idx = (y * w + x) * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      return {
        r, g, b,
        lum: 0.299 * r + 0.587 * g + 0.114 * b,
        sat: Math.max(r, g, b) - Math.min(r, g, b),
        blueExcess: b - r
      };
    }

    // 1. Tìm dải thanh tiêu đề bảng xám nhạt (cao >= 18px, y trong 3%..22%)
    let headerBand = null;
    let inGray = false;
    let gStart = 0;
    const yScan0 = Math.round(h * 0.03);
    const yScan1 = Math.round(h * 0.22);
    for (let y = yScan0; y <= yScan1; y++) {
      let grayCnt = 0;
      let tot = 0;
      for (let x = Math.round(w * 0.03); x < Math.round(w * 0.97); x += 6) {
        tot++;
        const p = pxAt(x, y);
        if (p.lum >= 220 && p.lum <= 249 && p.sat <= 15) grayCnt++;
      }
      const isGrayRow = (grayCnt / Math.max(1, tot)) > 0.52;
      if (isGrayRow && !inGray) {
        inGray = true;
        gStart = y;
      } else if (!isGrayRow && inGray) {
        if (y - gStart >= 16) {
          headerBand = [gStart, y];
          break;
        }
        inGray = false;
      }
    }
    if (!headerBand && inGray && (yScan1 - gStart >= 16)) {
      headerBand = [gStart, yScan1];
    }

    const tableStartY = headerBand ? (headerBand[1] + 2) : Math.round(h * 0.11);
    const tableEndY = Math.round(h * 0.965);

    // 2. Quét dòng chữ XANH DƯƠNG đặc trưng của cột "NHÂN VIÊN" (x = 3.5%..27.5%)
    const xL0 = Math.round(w * 0.035);
    const xL1 = Math.round(w * 0.275);
    const blueCounts = new Uint16Array(h);
    const darkCounts = new Uint16Array(h);
    for (let y = tableStartY; y < tableEndY; y++) {
      let bc = 0;
      let dc = 0;
      for (let x = xL0; x < xL1; x += 2) {
        const p = pxAt(x, y);
        if (p.blueExcess >= 22 && p.lum < 215) bc++;
        if (p.lum < 155) dc++;
      }
      blueCounts[y] = bc;
      darkCounts[y] = dc;
    }

    function extractBands(counts, minCnt) {
      const raw = [];
      let inB = false;
      let s = 0;
      for (let y = tableStartY; y < tableEndY; y++) {
        if (counts[y] >= minCnt && !inB) {
          inB = true;
          s = y;
        } else if (counts[y] < minCnt && inB) {
          raw.push([s, y]);
          inB = false;
        }
      }
      if (inB) raw.push([s, tableEndY]);
      const merged = [];
      raw.forEach((b) => {
        if (merged.length && b[0] - merged[merged.length - 1][1] <= 12) {
          merged[merged.length - 1][1] = b[1];
        } else {
          merged.push([b[0], b[1]]);
        }
      });
      return merged.filter((b) => (b[1] - b[0]) >= 7);
    }

    const blueBands = extractBands(blueCounts, 4);
    const chosenBands = blueBands.length >= 3 ? blueBands : extractBands(darkCounts, 4);

    // 3. Kiểm tra xem có thanh tiến độ màu (xanh/cam/đỏ) của bảng BC Thi đua ở x = 58%..80% không
    let barColorPx = 0;
    let barSampleTot = 0;
    for (let y = tableStartY; y < tableEndY; y += 6) {
      for (let x = Math.round(w * 0.58); x < Math.round(w * 0.80); x += 6) {
        barSampleTot++;
        const p = pxAt(x, y);
        if (p.sat >= 75 && p.lum < 220) barColorPx++;
      }
    }
    const barColorRatio = barColorPx / Math.max(1, barSampleTot);

    const rowCenters = chosenBands.map((b) => Math.round((b[0] + b[1]) / 2));
    let avgPitch = 48;
    if (rowCenters.length >= 2) {
      const diffs = [];
      for (let i = 1; i < rowCenters.length; i++) diffs.push(rowCenters[i] - rowCenters[i - 1]);
      diffs.sort((a, b) => a - b);
      avgPitch = diffs[Math.floor(diffs.length / 2)];
    }

    return {
      w,
      h,
      headerBand,
      tableStartY,
      blueRowCount: blueBands.length,
      barColorRatio,
      rowBands: chosenBands,
      rowCenters,
      avgPitch
    };
  }

  function isStaffRevenueTableImage(canvas) {
    if (!canvas || canvas.width < 400 || canvas.height < 280) return false;
    const aspect = canvas.width / canvas.height;
    if (aspect < 0.8) return false;
    const geo = detectStaffTableGeometry(canvas);
    // Bảng Doanh thu Nhân viên: có dải header xám, >= 3 dòng tên màu xanh dương, và KHÔNG có thanh bar màu thi đua
    return Boolean(geo.headerBand && geo.blueRowCount >= 3 && geo.barColorRatio < 0.008);
  }

  // Tạo dải ảnh cột siêu nét, lọc sạch 100% watermark chéo (lum >= 195 -> trắng tuyệt đối)
  // Mỗi dòng đặt đúng vào khe (slotH px) cố định để ánh xạ ngược 1-1 theo tọa độ Y không bao giờ lệch dòng!
  function buildSlotColumnStripCanvas(srcCanvas, x0Frac, x1Frac, rowCenters, avgPitch, mode = 'dark') {
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const sx = Math.max(0, Math.round(sw * x0Frac));
    const sx2 = Math.min(sw, Math.round(sw * x1Frac));
    const cropW = Math.max(10, sx2 - sx);
    const cropHalfH = Math.max(11, Math.min(20, Math.round(avgPitch * 0.36)));
    const cropH = cropHalfH * 2;
    const scale = mode === 'blue' ? 2.4 : 2.8;
    const slotH = Math.round(cropH * scale) + 28;
    const padX = 24;

    const out = document.createElement('canvas');
    out.width = Math.round(cropW * scale) + padX * 2;
    out.height = Math.max(slotH, rowCenters.length * slotH);
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);

    // Tạm vẽ từng ô gốc ra canvas nhỏ để lọc watermark theo pixel chính xác trước khi phóng nét
    const tmp = document.createElement('canvas');
    tmp.width = cropW;
    tmp.height = cropH;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });

    rowCenters.forEach((cy, idx) => {
      const sy = Math.max(0, Math.min(sh - cropH, cy - cropHalfH));
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, cropW, cropH);
      tctx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, cropW, cropH);

      const imgData = tctx.getImageData(0, 0, cropW, cropH);
      const px = imgData.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const blueEx = b - r;

        let v = 255;
        if (mode === 'blue') {
          // Chữ xanh nhân viên (b - r >= 16) hoặc chữ tối (< 170) -> nét đen sắc nét; watermark xám nhạt -> trắng tinh
          if (blueEx >= 16 && lum < 222) {
            const strength = Math.min(1, (blueEx - 12) / 60 + Math.max(0, (215 - lum) / 150));
            v = Math.max(0, Math.round(255 * (1 - strength * 1.15)));
          } else if (lum < 168 && Math.abs(b - r) < 18) {
            v = Math.max(0, Math.min(255, Math.round((lum - 40) * (255 / 130))));
          } else {
            v = 255;
          }
        } else {
          // Cột số liệu: watermark min lum = 217 -> cắt gắt ở lum >= 192 thành trắng tinh!
          if (lum >= 192) {
            v = 255;
          } else {
            v = Math.max(0, Math.min(255, Math.round((lum - 45) * (255 / 145))));
          }
        }
        px[i] = v;
        px[i + 1] = v;
        px[i + 2] = v;
        px[i + 3] = 255;
      }
      tctx.putImageData(imgData, 0, 0);

      const destY = idx * slotH + 14;
      octx.imageSmoothingEnabled = true;
      octx.drawImage(tmp, 0, 0, cropW, cropH, padX, destY, Math.round(cropW * scale), Math.round(cropH * scale));
    });

    return { canvas: out, slotH };
  }

  function buildHeaderStripCanvas(srcCanvas, headerBottomY) {
    const sw = srcCanvas.width;
    const ch = Math.max(50, Math.min(srcCanvas.height, headerBottomY));
    const scale = 1.6;
    const out = document.createElement('canvas');
    out.width = Math.round(sw * scale);
    out.height = Math.round(ch * scale);
    const octx = out.getContext('2d', { willReadFrequently: true });
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(srcCanvas, 0, 0, sw, ch, 0, 0, out.width, out.height);
    const imgData = octx.getImageData(0, 0, out.width, out.height);
    const px = imgData.data;
    for (let i = 0; i < px.length; i += 4) {
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = lum >= 195 ? 255 : Math.max(0, Math.min(255, Math.round((lum - 40) * (255 / 150))));
      px[i] = v; px[i + 1] = v; px[i + 2] = v; px[i + 3] = 255;
    }
    octx.putImageData(imgData, 0, 0);
    return out;
  }

  // Ánh xạ chính xác từng dòng OCR từ res.data.lines về đúng chỉ số dòng 0..rowCount-1 qua bbox.y!
  function mapOcrResultToSlots(res, rowCount, slotH) {
    const slots = new Array(rowCount).fill('');
    const lines = (res && res.data && Array.isArray(res.data.lines)) ? res.data.lines : [];
    if (lines.length) {
      lines.forEach((ln) => {
        const txt = String(ln && ln.text || '').trim();
        if (!txt) return;
        const b = ln.bbox;
        if (!b || typeof b.y0 !== 'number' || typeof b.y1 !== 'number') return;
        const cy = (b.y0 + b.y1) / 2;
        const idx = Math.floor(cy / slotH);
        if (idx >= 0 && idx < rowCount) {
          slots[idx] = slots[idx] ? `${slots[idx]} ${txt}` : txt;
        }
      });
      return slots;
    }
    const rawLines = String((res && res.data && res.data.text) || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (let i = 0; i < Math.min(rowCount, rawLines.length); i++) {
      slots[i] = rawLines[i];
    }
    return slots;
  }

  function parseHeaderMetadata(headerText, rowCount) {
    const text = String(headerText || '').replace(/\s+/g, ' ').trim();
    const capM = text.match(/(\d{1,2}:\d{2}\s+\d{1,2}\/\d{1,2}\/\d{4})/);
    const dateM = text.match(/(?:hết ngày|tới|đến)\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i);
    const title = dateM
      ? `DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ (TỚI ${dateM[1]}) · DT QUY ĐỔI`
      : 'DOANH THU HỢP NHẤT · NHÂN VIÊN · LŨY KẾ · DT QUY ĐỔI';
    return {
      title,
      subtitle: `Toàn công ty · ${rowCount} nhân viên`,
      reportDate: dateM ? `Tới ${dateM[1]}` : '',
      capturedAt: capM ? capM[1] : ''
    };
  }

  async function analyzeStaffTableCanvas(srcCanvas, dataUrl, opts = {}) {
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : () => {};
    const ensureTesseract = typeof opts.ensureTesseract === 'function'
      ? opts.ensureTesseract
      : (window.SucKhoeModule && window.SucKhoeModule.ensureTesseractLoaded);
    if (!ensureTesseract) throw new Error('Chưa sẵn sàng thư viện OCR.');

    nvState.sourceImageUrl = dataUrl || '';
    const geo = detectStaffTableGeometry(srcCanvas);
    const rowCount = geo.rowCenters.length;
    if (rowCount < 1) {
      throw new Error('Không phát hiện được dòng nhân viên trong ảnh.');
    }

    onProgress(`Đã tách ${rowCount} nhân viên • Khởi tạo bộ đọc OCR...`, 16);
    const Tesseract = await ensureTesseract();

    let workerVie = null;
    let workerNum = null;
    try {
      try {
        workerVie = await Tesseract.createWorker('vie+eng');
      } catch (e) {
        workerVie = await Tesseract.createWorker('eng');
      }
      workerNum = await Tesseract.createWorker('eng');
      try {
        await workerNum.setParameters({
          tessedit_char_whitelist: '0123456789.,-%— '
        });
      } catch (e) { }

      // 1. Header
      onProgress('Đang đọc tiêu đề & thời điểm báo cáo...', 26);
      const headerCanvas = buildHeaderStripCanvas(srcCanvas, geo.headerBand ? geo.headerBand[0] : Math.round(geo.h * 0.09));
      const headRes = await workerVie.recognize(headerCanvas);
      const headerText = (headRes && headRes.data && headRes.data.text) ? headRes.data.text.trim() : '';

      // 2. Cột 1: Mã NV - Họ tên (chữ xanh)
      onProgress(`Đang đọc tên ${rowCount} nhân viên...`, 42);
      const nameStrip = buildSlotColumnStripCanvas(srcCanvas, 0.036, 0.292, geo.rowCenters, geo.avgPitch, 'blue');
      const nameRes = await workerVie.recognize(nameStrip.canvas);
      const nameSlots = mapOcrResultToSlots(nameRes, rowCount, nameStrip.slotH);

      // 3. Cột 2: Số lượng
      onProgress('Đang đọc cột Số lượng...', 56);
      const qtyStrip = buildSlotColumnStripCanvas(srcCanvas, 0.300, 0.392, geo.rowCenters, geo.avgPitch, 'dark');
      const qtyRes = await workerNum.recognize(qtyStrip.canvas);
      const qtySlots = mapOcrResultToSlots(qtyRes, rowCount, qtyStrip.slotH);

      // 4. Cột 3: Doanh thu QĐ
      onProgress('Đang đọc cột Doanh thu QĐ...', 70);
      const dtStrip = buildSlotColumnStripCanvas(srcCanvas, 0.396, 0.515, geo.rowCenters, geo.avgPitch, 'dark');
      const dtRes = await workerNum.recognize(dtStrip.canvas);
      const dtSlots = mapOcrResultToSlots(dtRes, rowCount, dtStrip.slotH);

      // 5. Cột 4: DT QĐ Khoản vay
      onProgress('Đang đọc cột DT QĐ Khoản vay...', 82);
      const loanStrip = buildSlotColumnStripCanvas(srcCanvas, 0.520, 0.642, geo.rowCenters, geo.avgPitch, 'dark');
      const loanRes = await workerNum.recognize(loanStrip.canvas);
      const loanSlots = mapOcrResultToSlots(loanRes, rowCount, loanStrip.slotH);

      // 6. Cột 5: % Tỉ trọng
      onProgress('Đang đọc cột % Tỉ trọng & kiểm tra chéo...', 92);
      const shareStrip = buildSlotColumnStripCanvas(srcCanvas, 0.646, 0.740, geo.rowCenters, geo.avgPitch, 'dark');
      const shareRes = await workerNum.recognize(shareStrip.canvas);
      const shareSlots = mapOcrResultToSlots(shareRes, rowCount, shareStrip.slotH);

      const dumpLines = [];
      const items = [];
      for (let i = 0; i < rowCount; i++) {
        const rawName = nameSlots[i] || `Nhân viên ${i + 1}`;
        const sp = splitCodeAndName(rawName);
        const qty = parseNum(qtySlots[i]);
        const dtQd = parseNum(dtSlots[i]);
        const loanQd = parseNum(loanSlots[i]);
        const sharePct = parseNum(shareSlots[i]);

        dumpLines.push(`#${i + 1}: ${rawName} | SL=${qtySlots[i]} | DT=${dtSlots[i]} | Vay=${loanSlots[i]} | %=${shareSlots[i]}`);
        items.push({
          code: sp.code,
          name: sp.name || rawName,
          qty: qty !== null ? Math.round(qty) : 0,
          dtQd: dtQd !== null ? dtQd : 0,
          loanQd: loanQd !== null ? loanQd : 0,
          sharePct,
          effTraCham: '—',
          effDtQd: '—'
        });
      }

      nvState.rawOcrDump = `=== HEADER ===\n${headerText}\n\n=== 20 DÒNG TÁCH CỘT ===\n${dumpLines.join('\n')}`;
      const meta = parseHeaderMetadata(headerText, items.length);
      const normalized = normalizeStaffData({
        ...meta,
        updatedAt: Date.now(),
        sourceMode: 'ocr',
        items
      });
      nvState.data = normalized;
      nvState.filter = 'all';
      nvState.sortBy = 'dt_desc';
      nvState.search = '';
      render();
      return normalized;
    } finally {
      if (workerVie && typeof workerVie.terminate === 'function') {
        try { await workerVie.terminate(); } catch (e) { }
      }
      if (workerNum && typeof workerNum.terminate === 'function') {
        try { await workerNum.terminate(); } catch (e) { }
      }
    }
  }

  function setNvProgress(visible, text, pct) {
    const box = document.getElementById('skNvProgressBox');
    const lbl = document.getElementById('skNvProgressLabel');
    const pctEl = document.getElementById('skNvProgressPct');
    const fill = document.getElementById('skNvProgressFill');
    if (!box) return;
    box.classList.toggle('is-visible', Boolean(visible));
    if (lbl && text !== undefined) lbl.textContent = text;
    const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (fill) fill.style.width = `${clamped}%`;
  }

  async function analyzeStaffImageFile(file) {
    if (!file || nvState.scanning) return;
    nvState.scanning = true;
    setNvProgress(true, 'Đang nạp ảnh bảng Doanh thu Quy đổi Nhân viên...', 8);
    try {
      const { img, dataUrl } = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
        reader.onload = () => {
          const url = String(reader.result || '');
          const im = new Image();
          im.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ.'));
          im.onload = () => resolve({ img: im, dataUrl: url });
          im.src = url;
        };
        reader.readAsDataURL(file);
      });

      const srcCanvas = document.createElement('canvas');
      const maxW = 1600;
      const scale = img.naturalWidth > maxW ? (maxW / img.naturalWidth) : 1;
      srcCanvas.width = Math.round(img.naturalWidth * scale);
      srcCanvas.height = Math.round(img.naturalHeight * scale);
      srcCanvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);

      const parsed = await analyzeStaffTableCanvas(srcCanvas, dataUrl, {
        onProgress: (msg, pct) => setNvProgress(true, msg, pct)
      });
      setNvProgress(false, '', 100);
      if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
        await window.SucKhoeModule.syncNow();
      }
      showToastMsg(`Phân tích xong Doanh thu QĐ Nhân viên (${parsed.items.length} NV) & đã đồng bộ!`, 'success');
      return parsed;
    } catch (err) {
      setNvProgress(false, '', 0);
      showToastMsg('Lỗi phân tích ảnh bảng NV: ' + (err && err.message ? err.message : err), 'error');
      return null;
    } finally {
      nvState.scanning = false;
    }
  }

  // ---------------- DỰNG DASHBOARD DOANH THU QUY ĐỔI NHÂN VIÊN ----------------
  function updateTabBadgeCount() {
    const badge = document.getElementById('skTabStaffCount');
    if (!badge) return;
    const cnt = (nvState.data && Array.isArray(nvState.data.items)) ? nvState.data.items.length : 0;
    if (cnt > 0) {
      badge.textContent = String(cnt);
      badge.style.display = 'inline-flex';
    } else {
      badge.textContent = '0';
      badge.style.display = 'none';
    }
  }

  function getDisplayRows(data, stats) {
    const items = (data && Array.isArray(data.items)) ? data.items.map((it, origIdx) => ({ ...it, origIdx })) : [];
    const byDt = [...items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const rankMap = new Map();
    byDt.forEach((it, i) => rankMap.set(it.origIdx, i + 1));

    let list = items.map((it) => ({ ...it, rank: rankMap.get(it.origIdx) || (it.origIdx + 1) }));
    if (nvState.filter === 'top') {
      list = list.filter((it) => (it.dtQd || 0) >= stats.topThreshold);
    } else if (nvState.filter === 'mid') {
      list = list.filter((it) => (it.dtQd || 0) >= 20 && (it.dtQd || 0) < stats.topThreshold);
    } else if (nvState.filter === 'low') {
      list = list.filter((it) => (it.dtQd || 0) > 0 && (it.dtQd || 0) < 20);
    } else if (nvState.filter === 'zero_neg') {
      list = list.filter((it) => (it.dtQd || 0) <= 0);
    }

    const q = stripVn(nvState.search || '').trim();
    if (q) {
      list = list.filter((it) => stripVn(`${it.code} ${it.name}`).includes(q));
    }

    if (nvState.sortBy === 'dt_desc') list.sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    else if (nvState.sortBy === 'dt_asc') list.sort((a, b) => (a.dtQd || 0) - (b.dtQd || 0));
    else if (nvState.sortBy === 'qty_desc') list.sort((a, b) => (b.qty || 0) - (a.qty || 0));
    else if (nvState.sortBy === 'avg_desc') list.sort((a, b) => (b.avgPerUnit || -1) - (a.avgPerUnit || -1));
    return list;
  }

  function render() {
    updateTabBadgeCount();
    const uploadCard = document.getElementById('skNvUploadCard');
    const emptyEl = document.getElementById('skNvEmptyState');
    const host = document.getElementById('skNvDashboardHost');
    if (!host) return;

    if (!nvState.data || !nvState.data.items.length) {
      if (uploadCard) uploadCard.classList.remove('is-compact');
      if (emptyEl) emptyEl.style.display = 'flex';
      host.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }

    if (uploadCard) uploadCard.classList.add('is-compact');
    if (emptyEl) emptyEl.style.display = 'none';
    host.classList.add('is-visible');

    const d = nvState.data;
    const stats = computeStaffAnalytics(d);
    const rows = getDisplayRows(d, stats);
    const storeCode = (window.SucKhoeModule && window.SucKhoeModule.getState)
      ? (window.SucKhoeModule.getState().storeCode || '')
      : '';

    const topPctBar = stats.totalStaff ? ((stats.tierCounts.top / stats.totalStaff) * 100).toFixed(1) : '0';
    const midPctBar = stats.totalStaff ? ((stats.tierCounts.mid / stats.totalStaff) * 100).toFixed(1) : '0';
    const lowNegCount = stats.tierCounts.low + stats.tierCounts.zeroNeg;
    const lowNegBar = stats.totalStaff ? ((lowNegCount / stats.totalStaff) * 100).toFixed(1) : '0';

    const rowsHtml = rows.map((it) => {
      const rankCls = it.rank === 1 ? 'is-top1' : (it.rank === 2 ? 'is-top2' : (it.rank === 3 ? 'is-top3' : ''));
      const rankTxt = it.rank === 1 ? '🥇 1' : (it.rank === 2 ? '🥈 2' : (it.rank === 3 ? '🥉 3' : `#${it.rank}`));
      const isNeg = (it.dtQd || 0) < 0;
      const isZero = (it.dtQd || 0) === 0;
      const tone = (it.dtQd || 0) >= stats.topThreshold
        ? 'is-pass'
        : ((it.dtQd || 0) >= 20 ? 'is-near' : 'is-miss');
      const barW = (it.dtQd || 0) > 0
        ? Math.min(100, Math.max(4, ((it.dtQd || 0) / stats.maxDt) * 100))
        : 0;

      const dtClass = isNeg ? 'sk-nv-neg' : (isZero ? 'sk-td-gap-muted' : '');
      const qtyClass = (it.qty !== null && it.qty < 0) ? 'sk-nv-neg' : '';
      const loanHtml = (it.loanQd && it.loanQd > 0)
        ? `<span class="sk-nv-loan-pill">${fmtRev(it.loanQd)}</span>`
        : `<span class="sk-td-gap-muted">0</span>`;

      return `
        <tr class="${isNeg ? 'is-neg-row' : ''}">
          <td><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-td-col-name">
            <div class="sk-td-prog-cell">
              ${it.code ? `<span class="sk-nv-code-pill">${esc(it.code)}</span>` : `<span class="sk-td-dot ${tone}"></span>`}
              <span class="sk-td-prog-name">${esc(it.name)}</span>
            </div>
          </td>
          <td class="sk-td-num ${qtyClass}">${it.qty !== null ? fmtInt(it.qty) : '—'}</td>
          <td class="sk-td-num ${dtClass}" style="font-weight:700;">${fmtRev(it.dtQd)}</td>
          <td class="sk-td-num">${loanHtml}</td>
          <td class="sk-td-col-prog">
            <div class="sk-td-prog-wrap">
              <div class="sk-td-bar-box">
                <div class="sk-td-bar-track">
                  <div class="sk-td-bar-fill ${tone}" style="width:${barW.toFixed(1)}%;"></div>
                </div>
              </div>
              <span class="sk-td-proj-val ${tone}">${fmtPct(it.sharePct)}</span>
            </div>
          </td>
          <td class="sk-td-num sk-nv-avg-cell">${it.avgPerUnit !== null ? `${fmtDec(it.avgPerUnit, 2)} tr` : '—'}</td>
          <td style="text-align:right;white-space:nowrap;">
            <span class="sk-nv-row-actions">
              <button type="button" class="sk-nv-icon-btn" data-nv-edit-idx="${it.origIdx}" title="Chỉnh sửa">✏️</button>
              <button type="button" class="sk-nv-icon-btn is-del" data-nv-del-idx="${it.origIdx}" title="Xóa nhân viên">✕</button>
            </span>
          </td>
        </tr>`;
    }).join('');

    const top3Html = stats.top3.length
      ? `${stats.top3.map((i) => `<strong>${esc(i.name)}</strong> (${fmtRev(i.dtQd)} • ${fmtPct(i.sharePct)})`).join(' • ')} — đóng góp <strong>${fmtPct(stats.top3Share)}</strong> toàn siêu thị.`
      : 'Chưa có dữ liệu xếp hạng.';
    const ticketHtml = stats.highTicket.length
      ? stats.highTicket.map((i) => `<strong>${esc(i.name)}</strong> (${fmtDec(i.avgPerUnit, 2)} tr/SP • ${fmtInt(i.qty)} SP)`).join(' • ')
      : 'Cần thêm dữ liệu số lượng bán.';
    const paretoHtml = `Top 5 nhân sự đóng góp <strong>${fmtRev(stats.top5Dt)}</strong> (<strong>${fmtPct(stats.top5Share)}</strong> tổng DT QĐ). Trung bình nhóm bán chính (${stats.activeCount} NV): <strong>${fmtRev(stats.avgPerActive)}/NV</strong>.`;
    const lowNegList = [...stats.lowOrZeroStaff, ...stats.zeroOrNegStaff];
    const lowNegHtml = lowNegList.length
      ? lowNegList.map((i) => `<strong>${esc(i.name)}</strong> (${fmtRev(i.dtQd)})`).join(' • ')
      : 'Tất cả nhân sự đều có doanh thu tốt!';

    host.innerHTML = `
      <section class="sk-td-card">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">👥 ${esc(d.title)}</h4>
            <div class="sk-td-sub">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              ${d.capturedAt ? `<span>🕒 Chụp lúc ${esc(d.capturedAt)}</span>` : (d.reportDate ? `<span>📅 ${esc(d.reportDate)}</span>` : '')}
              <span>👤 ${stats.totalStaff} nhân viên (${stats.activeCount} bán chính)</span>
              ${d.sourceMode === 'sample' ? `<span>⚡ Dữ liệu mẫu</span>` : ''}
            </div>
          </div>
          <div class="sk-td-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skNvBtnExportPng">📸 Xuất ảnh DT QĐ NV</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnCopyZalo">📋 Copy Zalo</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnEditAll">✏️ Sửa / Dán bảng NV</button>
            ${nvState.sourceImageUrl ? `<button type="button" class="sk-btn sk-btn-sm" id="skNvBtnViewSource">🖼️ Ảnh gốc</button>` : ''}
          </div>
        </div>

        <!-- 4 Ô Tổng Quan Doanh Thu QĐ Nhân Viên -->
        <div class="sk-td-summary-grid">
          <div class="sk-td-stat is-pass">
            <span class="sk-td-stat-lbl">Tổng Doanh Thu QĐ</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${fmtRev(stats.totalDt)}</span>
            <span class="sk-td-stat-sub">DT QĐ Khoản vay: ${fmtRev(stats.totalLoan)}</span>
          </div>
          <div class="sk-td-stat">
            <span class="sk-td-stat-lbl">Tổng Số Lượng Bán</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${fmtInt(stats.totalQty)} SP</span>
            <span class="sk-td-stat-sub">${stats.avgPerUnit !== null ? `GT TB: ${fmtDec(stats.avgPerUnit, 2)} tr / SP` : `${stats.positiveCount} NV phát sinh`}</span>
          </div>
          <div class="sk-td-stat">
            <span class="sk-td-stat-lbl">TB DT QĐ / NV Bán Chính</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${fmtRev(stats.avgPerActive)}</span>
            <span class="sk-td-stat-sub">TB toàn bộ ${stats.totalStaff} NV: ${fmtRev(stats.avgPerAll)}</span>
          </div>
          <div class="sk-td-stat ${stats.tierCounts.zeroNeg > 0 ? 'is-near' : 'is-pass'}">
            <span class="sk-td-stat-lbl">Top 5 Đóng Góp</span>
            <span class="sk-td-stat-val" style="font-size:1.38rem;">${fmtPct(stats.top5Share)}</span>
            <span class="sk-td-stat-sub">${fmtRev(stats.top5Dt)} • ${stats.tierCounts.zeroNeg} NV bằng 0/âm</span>
          </div>
        </div>

        <!-- Thanh phân bổ cơ cấu nhân sự -->
        <div class="sk-td-seg-wrap">
          <div class="sk-td-seg-bar">
            <div class="sk-td-seg is-pass" style="width:${topPctBar}%;" title="Top dẫn đầu: ${stats.tierCounts.top} NV"></div>
            <div class="sk-td-seg is-near" style="width:${midPctBar}%;" title="Nhóm giữa: ${stats.tierCounts.mid} NV"></div>
            <div class="sk-td-seg is-miss" style="width:${lowNegBar}%;" title="Phát sinh thấp / 0 / âm: ${lowNegCount} NV"></div>
          </div>
          <div class="sk-td-seg-legend">
            <span class="is-pass">● Top dẫn đầu (≥ ${fmtRev(stats.topThreshold)}): ${stats.tierCounts.top} NV</span>
            <span class="is-near">● Nhóm bán đều: ${stats.tierCounts.mid} NV</span>
            <span class="is-miss">● Phát sinh thấp / 0 / âm: ${lowNegCount} NV</span>
          </div>
        </div>

        <!-- Bộ lọc, tìm kiếm & sắp xếp -->
        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${nvState.filter === 'all' ? ' is-active' : ''}" data-nv-filter="all">Tất cả (${stats.totalStaff})</button>
            <button type="button" class="sk-td-pill is-pass${nvState.filter === 'top' ? ' is-active' : ''}" data-nv-filter="top">🏆 Top dẫn đầu (${stats.tierCounts.top})</button>
            <button type="button" class="sk-td-pill is-near${nvState.filter === 'mid' ? ' is-active' : ''}" data-nv-filter="mid">● Nhóm giữa (${stats.tierCounts.mid})</button>
            ${stats.tierCounts.low > 0 ? `<button type="button" class="sk-td-pill${nvState.filter === 'low' ? ' is-active' : ''}" data-nv-filter="low">Thấp (${stats.tierCounts.low})</button>` : ''}
            ${stats.tierCounts.zeroNeg > 0 ? `<button type="button" class="sk-td-pill is-miss${nvState.filter === 'zero_neg' ? ' is-active' : ''}" data-nv-filter="zero_neg">⚠️ 0 / Âm (${stats.tierCounts.zeroNeg})</button>` : ''}
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="search" id="skNvSearchInput" class="sk-input sk-ta-search" style="max-width:210px;"
              value="${esc(nvState.search)}" placeholder="🔍 Tìm mã NV hoặc tên...">
            <select id="skNvSortSelect" class="sk-td-sort" aria-label="Sắp xếp doanh thu nhân viên">
              <option value="dt_desc"${nvState.sortBy === 'dt_desc' ? ' selected' : ''}>DT QĐ: Cao → Thấp</option>
              <option value="dt_asc"${nvState.sortBy === 'dt_asc' ? ' selected' : ''}>DT QĐ: Thấp → Cao</option>
              <option value="qty_desc"${nvState.sortBy === 'qty_desc' ? ' selected' : ''}>Số lượng: Cao → Thấp</option>
              <option value="avg_desc"${nvState.sortBy === 'avg_desc' ? ' selected' : ''}>GT TB / SP: Cao → Thấp</option>
              <option value="default"${nvState.sortBy === 'default' ? ' selected' : ''}>Thứ tự gốc</option>
            </select>
          </div>
        </div>

        <!-- Bảng chi tiết Doanh thu Quy đổi từng nhân viên -->
        <div class="sk-td-table-scroll">
          <table class="sk-td-table">
            <thead>
              <tr>
                <th>HẠNG</th>
                <th>MÃ NV &amp; HỌ TÊN</th>
                <th class="sk-td-num">SỐ LƯỢNG</th>
                <th class="sk-td-num">DOANH THU QĐ</th>
                <th class="sk-td-num">KHOẢN VAY QĐ</th>
                <th>% TỈ TRỌNG</th>
                <th class="sk-td-num">GT TB / SP</th>
                <th style="text-align:right;">THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748b;">Không có nhân viên nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>

        <!-- Phân tích nhanh đội ngũ -->
        <div class="sk-insights-list" style="margin-top:4px;">
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">🏆</span>
            <div class="sk-insight-body"><strong>Top 3 dẫn đầu doanh thu:</strong> ${top3Html}</div>
          </div>
          <div class="sk-insight-item is-info">
            <span class="sk-insight-ico">💎</span>
            <div class="sk-insight-body"><strong>Giá trị trung bình / SP cao nhất (nhóm hàng giá trị lớn):</strong> ${ticketHtml}</div>
          </div>
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">📊</span>
            <div class="sk-insight-body"><strong>Cơ cấu đóng góp đội ngũ:</strong> ${paretoHtml}</div>
          </div>
          <div class="sk-insight-item ${lowNegList.length ? 'is-risk' : 'is-good'}">
            <span class="sk-insight-ico">⚠️</span>
            <div class="sk-insight-body"><strong>Nhóm phát sinh thấp / bằng 0 / trả hàng âm:</strong> ${lowNegHtml}</div>
          </div>
        </div>
      </section>`;

    host.querySelectorAll('[data-nv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        nvState.filter = btn.getAttribute('data-nv-filter') || 'all';
        render();
      });
    });
    const sortSel = document.getElementById('skNvSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        nvState.sortBy = sortSel.value || 'dt_desc';
        render();
      });
    }
    const searchInp = document.getElementById('skNvSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        nvState.search = searchInp.value || '';
        const caret = searchInp.selectionStart;
        render();
        const nextInp = document.getElementById('skNvSearchInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }
    host.querySelectorAll('[data-nv-edit-idx]').forEach((btn) => {
      btn.addEventListener('click', () => openEditModal());
    });
    host.querySelectorAll('[data-nv-del-idx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.getAttribute('data-nv-del-idx'));
        if (!nvState.data || !Number.isInteger(idx) || idx < 0 || idx >= nvState.data.items.length) return;
        const removed = nvState.data.items[idx];
        const nextItems = nvState.data.items.filter((_, i) => i !== idx);
        nvState.data = nextItems.length
          ? normalizeStaffData({ ...nvState.data, items: nextItems, updatedAt: Date.now() })
          : null;
        render();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow();
        }
        showToastMsg(`Đã xóa ${removed.name} khỏi bảng Doanh thu QĐ Nhân viên.`, 'info');
      });
    });

    const btnPng = document.getElementById('skNvBtnExportPng');
    const btnCopy = document.getElementById('skNvBtnCopyZalo');
    const btnEditAll = document.getElementById('skNvBtnEditAll');
    const btnSrc = document.getElementById('skNvBtnViewSource');
    if (btnPng) btnPng.addEventListener('click', exportStaffPng);
    if (btnCopy) btnCopy.addEventListener('click', copyStaffZalo);
    if (btnEditAll) btnEditAll.addEventListener('click', openEditModal);
    if (btnSrc) btnSrc.addEventListener('click', openSourceModal);
  }

  // ---------------- COPY ZALO & XUẤT ẢNH PNG SẮC NÉT (1600px, XEM TRƯỚC DÁN ZALO) ----------------
  function copyStaffZalo() {
    if (!nvState.data || !nvState.data.items.length) return;
    const d = nvState.data;
    const s = computeStaffAnalytics(d);
    const ranked = [...d.items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const lines = [
      `👥 ${d.title}`,
      `📊 Tổng DT QĐ: ${fmtRev(s.totalDt)} (Khoản vay QĐ: ${fmtRev(s.totalLoan)}) • ${fmtInt(s.totalQty)} SP`,
      `🏆 Top 5 đóng góp: ${fmtRev(s.top5Dt)} (${fmtPct(s.top5Share)}) • TB bán chính: ${fmtRev(s.avgPerActive)}/NV`,
      ``
    ];
    ranked.forEach((it, idx) => {
      const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `${idx + 1}.`));
      const codeStr = it.code ? `${it.code} - ` : '';
      lines.push(`${medal} ${codeStr}${it.name}: ${fmtRev(it.dtQd)} (${fmtPct(it.sharePct)} • ${fmtInt(it.qty)} SP)`);
    });
    const txt = lines.join('\n');
    const ok = () => showToastMsg('Đã copy bảng Doanh thu QĐ Nhân viên để dán vào Zalo!', 'success');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(txt).then(ok).catch(() => ok());
    } else ok();
  }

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

  async function exportStaffPng() {
    if (!nvState.data || !nvState.data.items.length) return;
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (e) { }
    }
    const d = nvState.data;
    const s = computeStaffAnalytics(d);
    const ranked = [...d.items].sort((a, b) => (b.dtQd || 0) - (a.dtQd || 0));
    const storeCode = (window.SucKhoeModule && window.SucKhoeModule.getState)
      ? (window.SucKhoeModule.getState().storeCode || '')
      : '';

    const W = 1600;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    const rowH = 50;
    const headerH = 294;
    const tableHeadH = 48;
    const footerH = 92;
    const H = headerH + tableHeadH + ranked.length * rowH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);

    // Header Banner
    const grad = ctx.createLinearGradient(36, 28, W - 36, 168);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1e3a8a');
    grad.addColorStop(1, '#0369a1');
    rrect(ctx, 36, 28, W - 72, 134, 20);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 28px ${FONT}`;
    ctx.fillText(`👥 ${d.title}`, 64, 80, W - 128);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 17px ${FONT}`;
    const subTxt = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      d.capturedAt ? `Chụp lúc ${d.capturedAt}` : (d.reportDate || ''),
      `${s.totalStaff} nhân viên (${s.activeCount} bán chính) • Tổng DT QĐ: ${fmtRev(s.totalDt)}`
    ].filter(Boolean).join('   •   ');
    ctx.fillText(subTxt, 64, 120, W - 128);

    // 4 Stat Pills
    const statY = 178;
    const statW = (W - 72 - 54) / 4;
    const cards = [
      { lbl: 'TỔNG DOANH THU QĐ', val: fmtRev(s.totalDt), bg: '#f0fdf4', fg: '#15803d', bd: '#86efac' },
      { lbl: 'TỔNG SỐ LƯỢNG BÁN', val: `${fmtInt(s.totalQty)} SP`, bg: '#ffffff', fg: '#0f172a', bd: '#cbd5e1' },
      { lbl: 'TB DT QĐ / NV BÁN CHÍNH', val: fmtRev(s.avgPerActive), bg: '#eff6ff', fg: '#1d4ed8', bd: '#93c5fd' },
      { lbl: 'TOP 5 ĐÓNG GÓP', val: `${fmtPct(s.top5Share)} (${fmtRev(s.top5Dt)})`, bg: '#fffbeb', fg: '#b45309', bd: '#fcd34d' }
    ];
    cards.forEach((c, i) => {
      const x = 36 + i * (statW + 18);
      rrect(ctx, x, statY, statW, 78, 14);
      ctx.fillStyle = c.bg;
      ctx.fill();
      ctx.strokeStyle = c.bd;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(c.lbl, x + 20, statY + 28, statW - 40);
      ctx.fillStyle = c.fg;
      ctx.font = `700 23px ${FONT}`;
      ctx.fillText(c.val, x + 20, statY + 60, statW - 40);
    });

    // Segmented bar
    const segY = 268;
    const segW = W - 72;
    const topW = s.totalStaff ? Math.round((s.tierCounts.top / s.totalStaff) * segW) : 0;
    const midW = s.totalStaff ? Math.round((s.tierCounts.mid / s.totalStaff) * segW) : 0;
    const lowW = Math.max(0, segW - topW - midW);
    ctx.save();
    rrect(ctx, 36, segY, segW, 12, 6);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.clip();
    if (topW > 0) { ctx.fillStyle = '#16a34a'; ctx.fillRect(36, segY, topW, 12); }
    if (midW > 0) { ctx.fillStyle = '#f59e0b'; ctx.fillRect(36 + topW, segY, midW, 12); }
    if (lowW > 0) { ctx.fillStyle = '#ef4444'; ctx.fillRect(36 + topW + midW, segY, lowW, 12); }
    ctx.restore();

    // Table
    const tblY = headerH;
    const tblH = tableHeadH + ranked.length * rowH;
    ctx.save();
    rrect(ctx, 36, tblY, W - 72, tblH, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(36, tblY, W - 72, tableHeadH);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('HẠNG', 56, tblY + 30);
    ctx.fillText('MÃ NV & HỌ TÊN', 132, tblY + 30);
    ctx.textAlign = 'right';
    ctx.fillText('SỐ LƯỢNG', 735, tblY + 30);
    ctx.fillText('DOANH THU QĐ', 930, tblY + 30);
    ctx.fillText('KHOẢN VAY', 1085, tblY + 30);
    ctx.textAlign = 'left';
    ctx.fillText('% TỈ TRỌNG', 1125, tblY + 30);
    ctx.textAlign = 'right';
    ctx.fillText('GT TB / SP', 1536, tblY + 30);
    ctx.textAlign = 'left';

    ranked.forEach((it, idx) => {
      const y = tblY + tableHeadH + idx * rowH;
      if ((it.dtQd || 0) < 0) {
        ctx.fillStyle = '#fef2f2';
        ctx.fillRect(36, y, W - 72, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(36, y, W - 72, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(W - 36, y);
      ctx.stroke();

      const col = (it.dtQd || 0) >= s.topThreshold ? '#15803d' : ((it.dtQd || 0) >= 20 ? '#d97706' : '#dc2626');
      ctx.fillStyle = idx < 3 ? '#b45309' : '#475569';
      ctx.font = `700 16.5px ${FONT}`;
      ctx.fillText(`#${idx + 1}`, 62, y + 32);

      // Mã NV + Họ tên
      let nx = 132;
      if (it.code) {
        ctx.font = `700 14px ${FONT}`;
        const cw = Math.ceil(ctx.measureText(it.code).width) + 16;
        rrect(ctx, nx, y + 13, cw, 24, 6);
        ctx.fillStyle = '#eff6ff';
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.fillText(it.code, nx + 8, y + 30);
        nx += cw + 10;
      }
      ctx.fillStyle = '#000000';
      ctx.font = `700 16.5px ${FONT}`;
      ctx.fillText(it.name, nx, y + 32, 620 - nx);

      ctx.textAlign = 'right';
      ctx.fillStyle = (it.qty !== null && it.qty < 0) ? '#dc2626' : '#334155';
      ctx.font = `700 16.5px ${FONT}`;
      ctx.fillText(it.qty !== null ? fmtInt(it.qty) : '—', 735, y + 32);

      ctx.fillStyle = (it.dtQd || 0) < 0 ? '#dc2626' : ((it.dtQd || 0) === 0 ? '#94a3b8' : '#0f172a');
      ctx.fillText(fmtRev(it.dtQd), 930, y + 32);

      ctx.fillStyle = (it.loanQd && it.loanQd > 0) ? '#1d4ed8' : '#94a3b8';
      ctx.fillText((it.loanQd && it.loanQd > 0) ? fmtRev(it.loanQd) : '0', 1085, y + 32);

      // Progress bar % tỉ trọng
      const bx = 1125;
      const bw = 175;
      rrect(ctx, bx, y + 19, bw, 12, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      if ((it.dtQd || 0) > 0) {
        const fw = Math.min(bw, Math.max(8, Math.round(((it.dtQd || 0) / s.maxDt) * bw)));
        rrect(ctx, bx, y + 19, fw, 12, 6);
        ctx.fillStyle = col;
        ctx.fill();
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = col;
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(fmtPct(it.sharePct), 1392, y + 32);

      ctx.fillStyle = '#475569';
      ctx.font = `700 15.5px ${FONT}`;
      ctx.fillText(it.avgPerUnit !== null ? `${fmtDec(it.avgPerUnit, 2)} tr` : '—', 1536, y + 32);
      ctx.textAlign = 'left';
    });
    ctx.restore();

    rrect(ctx, 36, tblY, W - 72, tblH, 16);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const fy = tblY + tblH + 22;
    ctx.fillStyle = '#15803d';
    ctx.font = `700 15.5px ${FONT}`;
    const topTip = s.top3.length
      ? `🏆 Top 3 dẫn đầu (${fmtPct(s.top3Share)}): ${s.top3.map((i) => `${i.name} (${fmtRev(i.dtQd)} • ${fmtPct(i.sharePct)})`).join('  •  ')}`
      : `👥 Tổng hợp ${s.totalStaff} nhân sự siêu thị.`;
    ctx.fillText(topTip, 42, fy + 16, W - 84);

    if (s.highTicket.length) {
      ctx.fillStyle = '#1d4ed8';
      ctx.font = `700 15px ${FONT}`;
      const tickTip = `💎 Giá trị TB / SP cao nhất: ${s.highTicket.map((i) => `${i.name} (${fmtDec(i.avgPerUnit, 2)} tr/SP • ${fmtInt(i.qty)} SP)`).join('  •  ')}`;
      ctx.fillText(tickTip, 42, fy + 44, W - 84);
    }

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Doanh Thu Quy Đổi NV${storeCode ? ` — ST ${storeCode}` : ''}`,
        fileName: 'doanh-thu-quy-doi-nhan-vien.png',
        dataUrl
      });
    }
  }

  function openSourceModal() {
    const modal = document.getElementById('skSourceModal');
    const imgEl = document.getElementById('skSourceImgEl');
    const rawEl = document.getElementById('skOcrRawText');
    if (!modal) return;
    if (imgEl) imgEl.src = nvState.sourceImageUrl || '';
    if (rawEl) rawEl.textContent = nvState.rawOcrDump || 'Chưa có dữ liệu OCR bảng nhân viên.';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  // ---------------- DÁN EXCEL & MODAL CHỈNH SỬA BẢNG DOANH THU QĐ NV ----------------
  function parsePastedStaffLines(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((line) => {
      let cols = line.includes('\t')
        ? line.split('\t')
        : (line.includes('|') ? line.split('|') : line.split(';'));
      cols = cols.map((c) => c.trim()).filter((c) => c !== '');

      if (cols.length >= 2) {
        const firstLow = stripVn(cols[0]);
        if ((firstLow.includes('nhan vien') || firstLow.includes('ho ten')) && parseNum(cols[1]) === null && parseNum(cols[2]) === null) {
          return;
        }
        // Dạng: [Mã NV | Họ tên | SL | DT QĐ | Khoản vay | % Tỉ trọng] HOẶC [266798 - Giang Như Ý | SL | DT QĐ | Vay | %]
        let code = '';
        let name = '';
        let numStartIdx = 1;
        if (/^\d{3,8}$/.test(cols[0]) && cols.length >= 3 && parseNum(cols[1]) === null) {
          code = cols[0];
          name = cols[1];
          numStartIdx = 2;
        } else {
          const sp = splitCodeAndName(cols[0]);
          code = sp.code;
          name = sp.name;
          numStartIdx = 1;
        }

        const numCols = [];
        for (let i = numStartIdx; i < cols.length; i++) {
          const isPct = /%$/.test(cols[i]);
          const val = parseNum(cols[i]);
          if (val !== null) numCols.push({ val, isPct });
        }
        if (!name && !code) return;
        let qty = 0, dtQd = 0, loanQd = 0, sharePct = null;
        if (numCols.length === 1) {
          dtQd = numCols[0].val;
        } else if (numCols.length >= 2) {
          qty = Math.round(numCols[0].val);
          dtQd = numCols[1].val;
          if (numCols[2] && !numCols[2].isPct) loanQd = numCols[2].val;
          else if (numCols[2] && numCols[2].isPct) sharePct = numCols[2].val;
          if (numCols[3]) sharePct = numCols[3].val;
        }
        out.push({ code, name, qty, dtQd, loanQd, sharePct });
      }
    });
    return out;
  }

  function renderEditRows() {
    const listEl = document.getElementById('skNvEditRows');
    if (!listEl) return;
    listEl.innerHTML = nvState.editDraftItems.map((it, idx) => `
      <div class="sk-nv-ed-row" data-nv-ed-idx="${idx}">
        <input type="text" class="sk-input" data-nv-f="code" value="${esc(it.code)}" placeholder="Mã NV">
        <input type="text" class="sk-input" data-nv-f="name" value="${esc(it.name)}" placeholder="Họ tên nhân viên">
        <input type="text" inputmode="numeric" class="sk-input" data-nv-f="qty" value="${it.qty ?? ''}" placeholder="SL">
        <input type="text" inputmode="decimal" class="sk-input" data-nv-f="dtQd" value="${it.dtQd ?? ''}" placeholder="DT QĐ (tr)">
        <input type="text" inputmode="decimal" class="sk-input" data-nv-f="loanQd" value="${it.loanQd ?? 0}" placeholder="Vay QĐ">
        <button type="button" class="sk-btn sk-btn-sm sk-btn-danger" data-nv-ed-del="${idx}" title="Xóa dòng">✕</button>
      </div>`).join('');

    listEl.querySelectorAll('[data-nv-ed-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        collectEditDraftFromDom();
        const i = Number(btn.getAttribute('data-nv-ed-del'));
        nvState.editDraftItems.splice(i, 1);
        renderEditRows();
      });
    });
  }

  function collectEditDraftFromDom() {
    const rows = document.querySelectorAll('#skNvEditRows .sk-nv-ed-row');
    if (!rows.length) return;
    const out = [];
    rows.forEach((row) => {
      out.push({
        code: String(row.querySelector('[data-nv-f="code"]').value || '').trim(),
        name: String(row.querySelector('[data-nv-f="name"]').value || '').trim(),
        qty: parseNum(row.querySelector('[data-nv-f="qty"]').value),
        dtQd: parseNum(row.querySelector('[data-nv-f="dtQd"]').value),
        loanQd: parseNum(row.querySelector('[data-nv-f="loanQd"]').value)
      });
    });
    nvState.editDraftItems = out;
  }

  function openEditModal() {
    const modal = document.getElementById('skStaffEditModal');
    if (!modal) return;
    const d = nvState.data;
    const tIn = document.getElementById('skNvEdTitle');
    const dtIn = document.getElementById('skNvEdDate');
    const pasteEl = document.getElementById('skNvPasteArea');
    if (tIn) tIn.value = (d && d.title) || 'DOANH THU HỢP NHẤT · NHÂN VIÊN · DT QUY ĐỔI';
    if (dtIn) dtIn.value = (d && (d.capturedAt || d.reportDate)) || `Tới ${new Date().toLocaleDateString('vi-VN')}`;
    if (pasteEl) pasteEl.value = '';
    nvState.editDraftItems = (d && d.items.length)
      ? d.items.map((x) => ({ ...x }))
      : [{ code: '', name: '', qty: '', dtQd: '', loanQd: 0 }];
    renderEditRows();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeEditModal() {
    const modal = document.getElementById('skStaffEditModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function submitEditModal() {
    collectEditDraftFromDom();
    const title = String((document.getElementById('skNvEdTitle') || {}).value || 'DOANH THU HỢP NHẤT · NHÂN VIÊN · DT QUY ĐỔI').trim();
    const dateTxt = String((document.getElementById('skNvEdDate') || {}).value || '').trim();
    const next = normalizeStaffData({
      title,
      reportDate: dateTxt,
      capturedAt: /\d{1,2}:\d{2}/.test(dateTxt) ? dateTxt : '',
      updatedAt: Date.now(),
      sourceMode: 'edited',
      items: nvState.editDraftItems
    });
    if (!next) {
      showToastMsg('Vui lòng nhập ít nhất 1 nhân viên có họ tên hợp lệ.', 'error');
      return;
    }
    nvState.data = next;
    render();
    closeEditModal();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      await window.SucKhoeModule.syncNow();
    }
    showToastMsg(`Đã lưu & đồng bộ bảng Doanh thu QĐ Nhân viên (${next.items.length} NV)!`, 'success');
  }

  function bindEvents() {
    if (nvState.initialized) return;
    nvState.initialized = true;

    const fileInp = document.getElementById('skNvInputFile');
    const btnPick = document.getElementById('skNvBtnPickImg');
    const btnOpenEd = document.getElementById('skNvBtnOpenEditor');
    const btnSample = document.getElementById('skNvBtnLoadSample');
    const btnEmptyEd = document.getElementById('skNvBtnEmptyEditor');
    const btnEmptySample = document.getElementById('skNvBtnEmptySample');
    const uploadCard = document.getElementById('skNvUploadCard');

    const loadSampleFn = async () => {
      nvState.data = normalizeStaffData({ ...SK_SAMPLE_STAFF, updatedAt: Date.now(), sourceMode: 'sample' });
      nvState.filter = 'all';
      nvState.sortBy = 'dt_desc';
      nvState.search = '';
      render();
      if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
        await window.SucKhoeModule.syncNow();
      }
      showToastMsg('Đã nạp dữ liệu mẫu Doanh thu QĐ Nhân viên (20 nhân sự)!', 'success');
    };

    if (btnPick && fileInp) btnPick.addEventListener('click', () => fileInp.click());
    if (fileInp) {
      fileInp.addEventListener('change', async (e) => {
        const f = e.target && e.target.files && e.target.files[0];
        if (!f) return;
        await analyzeStaffImageFile(f);
        fileInp.value = '';
      });
    }
    if (btnOpenEd) btnOpenEd.addEventListener('click', openEditModal);
    if (btnEmptyEd) btnEmptyEd.addEventListener('click', openEditModal);
    if (btnSample) btnSample.addEventListener('click', loadSampleFn);
    if (btnEmptySample) btnEmptySample.addEventListener('click', loadSampleFn);

    if (uploadCard) {
      ['dragenter', 'dragover'].forEach((evt) => {
        uploadCard.addEventListener(evt, (e) => {
          e.preventDefault();
          uploadCard.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        uploadCard.addEventListener(evt, (e) => {
          e.preventDefault();
          uploadCard.classList.remove('is-dragover');
        });
      });
      uploadCard.addEventListener('drop', async (e) => {
        const f = Array.from((e.dataTransfer && e.dataTransfer.files) || []).find((x) => x && x.type && x.type.startsWith('image/'));
        if (f) await analyzeStaffImageFile(f);
      });
    }

    const modal = document.getElementById('skStaffEditModal');
    const btnClose = document.getElementById('skNvBtnCloseEdit');
    const btnCancel = document.getElementById('skNvBtnCancelEdit');
    const btnSave = document.getElementById('skNvBtnSaveEdit');
    const btnAddRow = document.getElementById('skNvBtnAddRow');
    const btnParsePaste = document.getElementById('skNvBtnParsePaste');

    if (btnClose) btnClose.addEventListener('click', closeEditModal);
    if (btnCancel) btnCancel.addEventListener('click', closeEditModal);
    if (btnSave) btnSave.addEventListener('click', submitEditModal);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeEditModal();
      });
    }
    if (btnAddRow) {
      btnAddRow.addEventListener('click', () => {
        collectEditDraftFromDom();
        nvState.editDraftItems.push({ code: '', name: '', qty: '', dtQd: '', loanQd: 0 });
        renderEditRows();
      });
    }
    if (btnParsePaste) {
      btnParsePaste.addEventListener('click', () => {
        const ta = document.getElementById('skNvPasteArea');
        const parsed = parsePastedStaffLines(ta ? ta.value : '');
        if (!parsed.length) {
          showToastMsg('Không nhận diện được dòng nhân viên nào từ nội dung dán.', 'error');
          return;
        }
        collectEditDraftFromDom();
        const existingNonEmpty = nvState.editDraftItems.filter((x) => x.name || x.code);
        nvState.editDraftItems = existingNonEmpty.concat(parsed);
        renderEditRows();
        if (ta) ta.value = '';
        showToastMsg(`Đã đưa ${parsed.length} nhân viên vào danh sách bên dưới!`, 'success');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEvents);
  } else {
    bindEvents();
  }

  window.SucKhoeNhanVienModule = {
    SK_SAMPLE_STAFF,
    detectStaffTableGeometry,
    isStaffRevenueTableImage,
    buildSlotColumnStripCanvas,
    analyzeStaffTableCanvas,
    analyzeStaffImageFile,
    normalizeStaffData,
    computeStaffAnalytics,
    parsePastedStaffLines,
    exportStaffPng,
    copyStaffZalo,
    openEditModal,
    closeEditModal,
    render,
    loadSample: () => {
      nvState.data = normalizeStaffData({ ...SK_SAMPLE_STAFF, updatedAt: Date.now(), sourceMode: 'sample' });
      nvState.filter = 'all';
      nvState.sortBy = 'dt_desc';
      nvState.search = '';
      render();
      return nvState.data;
    },
    setData: (raw) => {
      nvState.data = normalizeStaffData(raw);
      render();
      return nvState.data;
    },
    clearData: () => {
      nvState.data = null;
      nvState.sourceImageUrl = '';
      nvState.rawOcrDump = '';
      nvState.filter = 'all';
      nvState.search = '';
      render();
    },
    getData: () => nvState.data
  };
})();
