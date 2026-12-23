/* ============================================================================
   HỢP ĐỒNG MUA BÁN 2026 & BỘ HỒ SƠ ĐỒNG BỘ (4 TAB: HĐMB, BBNT, BBTL, TYCTT)
   Tách riêng từ sticker-giasoc.js để tối ưu bảo trì và tải trang.
   ============================================================================ */

(function () {
  'use strict';

  const __shared = window.__StickerSharedHelpers || {};
  const escapeHtml = __shared.escapeHtml || function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };
  const escapeTthhMultiline = __shared.escapeTthhMultiline || function (v) {
    return escapeHtml(v).replace(/\r?\n/g, '<br>');
  };
  const isTthhValueFilled = __shared.isTthhValueFilled || function (v) {
    return String(v == null ? '' : v).trim() !== '';
  };
  const autoResizeTthhTextarea = __shared.autoResizeTthhTextarea || function (el) {
    if (!el || !el.style) return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) el.style.height = el.scrollHeight + 'px';
  };
  const computeCaretAfterDotFormat = __shared.computeCaretAfterDotFormat || function (raw, pos, formatted) {
    return formatted.length;
  };
  const formatBaoGiaDateObj = __shared.formatBaoGiaDateObj || function (d) {
    const dt = d instanceof Date ? d : new Date();
    return String(dt.getDate()).padStart(2, '0') + '/' + String(dt.getMonth() + 1).padStart(2, '0') + '/' + dt.getFullYear();
  };
  const getDocStageInnerWidth = __shared.getDocStageInnerWidth || function (stageEl) {
    return stageEl && stageEl.clientWidth > 40 ? stageEl.clientWidth - 24 : 794;
  };
  const syncDocZoomBtnUi = __shared.syncDocZoomBtnUi || function () {};

  let hdMobileZoom = false;

  // --------------------------------------------------------------------------
  // 10. HỢP ĐỒNG MUA BÁN 2026 (3 TRANG A4 ĐỨNG — Ô TÔ VÀNG BÊN MUA & 2.2)
  // --------------------------------------------------------------------------

  const HD_STORAGE_KEY = 'phanca_hopdong2026_v1';
  const HD_MIN_ROWS = 1;
  const HD_MAX_ROWS = 25;

  const HD_SELLER_DEFAULT = {
    name: 'CHI NHÁNH CÔNG TY CỔ PHẦN ĐẦU TƯ ĐIỆN MÁY XANH',
    sigCompany: 'CÔNG TY CỔ PHẦN ĐẦU TƯ ĐIỆN MÁY XANH',
    addr: 'Số 2A, Đường Trần Hưng Đạo, Khóm 6, Phường Tân Thành, Tỉnh Cà Mau, Việt Nam.',
    office: 'ĐML_CMA_LVL - 155A Nguyễn Tất Thành',
    tax: '0303217354-006',
    phone: '18001060 – (+84) 8 38125957',
    account: '1243 666 888',
    bank: 'Vietcombank - CN Tân Bình',
    bankAddr: 'CN Tân Bình',
    repLine1: 'Ông/Bà: Đỗ Thị Thái Thanh',
    repLine2: 'Chức vụ: Giám Đốc Bán Hàng',
    repLine3: '(Theo giấy Uỷ Quyền số 12/2026/ĐMX/UQ ký ngày 24/03/2026)',
    sigName: 'ĐỖ THỊ THÁI THANH',
    sigRole: 'GIÁM ĐỐC BÁN HÀNG'
  };

  function getHopDongSellerInfo(st) {
    const s = st || hdState;
    const pick = (key, fallback) => (typeof s[key] === 'string' ? s[key] : fallback);
    const name = pick('sellerName', HD_SELLER_DEFAULT.name);
    const addr = pick('sellerAddr', HD_SELLER_DEFAULT.addr);
    const office = pick('sellerOffice', HD_SELLER_DEFAULT.office);
    const tax = pick('sellerTax', HD_SELLER_DEFAULT.tax);
    const phone = pick('sellerPhone', HD_SELLER_DEFAULT.phone);
    const account = pick('sellerAccount', HD_SELLER_DEFAULT.account);
    const bank = pick('sellerBank', HD_SELLER_DEFAULT.bank);
    const repLine1 = pick('sellerRepLine1', HD_SELLER_DEFAULT.repLine1);
    const repLine2 = pick('sellerRepLine2', HD_SELLER_DEFAULT.repLine2);
    const repLine3 = pick('sellerRepLine3', HD_SELLER_DEFAULT.repLine3);

    const nameTrim = name.trim();
    const sigCompany = nameTrim
      ? (nameTrim.replace(/^\s*CHI\s+NHÁNH\s+/i, '').trim().toUpperCase() || nameTrim.toUpperCase())
      : '';
    const repNameShort = repLine1.replace(/^\s*(?:Ông\/Bà|Ông|Bà)\s*:?\s*/i, '').trim();
    const repRoleShort = repLine2.replace(/^\s*Chức\s*vụ\s*:?\s*/i, '').trim();
    const sigName = repNameShort.toUpperCase();
    const sigRole = repRoleShort.toUpperCase();

    const bankTrim = bank.trim();
    const bankParts = bankTrim.split(/\s+[-–]\s+/);
    const bankShort = (bankParts[0] || '').trim() || bankTrim;
    const bankAddr = bankParts.length > 1
      ? bankParts.slice(1).join(' - ').trim()
      : (bankTrim === HD_SELLER_DEFAULT.bank ? HD_SELLER_DEFAULT.bankAddr : '');

    const isDefaultAddr = addr.trim() === HD_SELLER_DEFAULT.addr;
    const tycttAddrHtml = isDefaultAddr
      ? 'Số 2A, Đường Trần Hưng Đạo, Khóm 6, Phường<br>Tân Thành, Tỉnh Cà Mau, Việt Nam.'
      : escapeTthhMultiline(addr);
    const tycttAddrText = isDefaultAddr
      ? 'Số 2A, Đường Trần Hưng Đạo, Khóm 6, Phường\nTân Thành, Tỉnh Cà Mau, Việt Nam.'
      : addr;

    const isDefaultPhone = phone.trim() === HD_SELLER_DEFAULT.phone;
    let tycttTelHtml = ': 18001060 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; fax : (028) 38.125961';
    let tycttTelText = ': 18001060         fax : (028) 38.125961';
    if (!isDefaultPhone) {
      const phoneParts = phone.trim().split(/\s+[–-]\s+/);
      if (phoneParts.length >= 2) {
        tycttTelHtml = `: ${escapeHtml(phoneParts[0].trim())} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; fax : ${escapeHtml(phoneParts.slice(1).join(' - ').trim())}`;
        tycttTelText = `: ${phoneParts[0].trim()}         fax : ${phoneParts.slice(1).join(' - ').trim()}`;
      } else {
        tycttTelHtml = `: ${escapeHtml(phone.trim())}`;
        tycttTelText = `: ${phone.trim()}`;
      }
    }

    return {
      name,
      addr,
      office,
      tax,
      phone,
      account,
      bank,
      bankShort,
      bankAddr,
      repLine1,
      repLine2,
      repLine3,
      sigCompany,
      repNameShort,
      repRoleShort,
      sigName,
      sigRole,
      tycttAddrHtml,
      tycttAddrText,
      tycttTelHtml,
      tycttTelText
    };
  }

  function createHopDongRow(stt) {
    return {
      stt: stt || '',
      desc: '',
      qty: '',
      unitPrice: '',
      amountOverride: ''
    };
  }

  function createDefaultHopDongState() {
    return {
      contractNo: '',
      signDay: '',
      signMonth: '',
      signYear: '2026',
      buyerName: '',
      buyerAddr: '',
      buyerTax: '',
      buyerPhone: '',
      buyerAccount: '',
      buyerBank: '',
      buyerRepHonorific: 'Ông/Bà',
      buyerRepName: '',
      buyerRepRole: '',
      sellerName: HD_SELLER_DEFAULT.name,
      sellerAddr: HD_SELLER_DEFAULT.addr,
      sellerOffice: HD_SELLER_DEFAULT.office,
      sellerTax: HD_SELLER_DEFAULT.tax,
      sellerPhone: HD_SELLER_DEFAULT.phone,
      sellerAccount: HD_SELLER_DEFAULT.account,
      sellerBank: HD_SELLER_DEFAULT.bank,
      sellerRepLine1: HD_SELLER_DEFAULT.repLine1,
      sellerRepLine2: HD_SELLER_DEFAULT.repLine2,
      sellerRepLine3: HD_SELLER_DEFAULT.repLine3,
      deliveryAddr: '',
      vatRate: 8,
      amountWordsOverride: '',
      payDeadlineDay: '',
      payDeadlineMonth: '',
      autoSyncFromBaoGia: false,
      updatedDate: '',
      rows: [
        createHopDongRow('01'),
        createHopDongRow(''),
        createHopDongRow('')
      ]
    };
  }

  let hdState = createDefaultHopDongState();
  let hdActiveDocTab = 'hopdong';
  let hdResizeBound = false;
  let hdExportingPdf = false;

  function loadHopDongState() {
    const def = createDefaultHopDongState();
    try {
      const raw = localStorage.getItem(HD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const strKeys = [
            'contractNo', 'signDay', 'signMonth', 'signYear',
            'buyerName', 'buyerAddr', 'buyerTax', 'buyerPhone',
            'buyerAccount', 'buyerBank', 'buyerRepHonorific',
            'buyerRepName', 'buyerRepRole',
            'sellerName', 'sellerAddr', 'sellerOffice', 'sellerTax',
            'sellerPhone', 'sellerAccount', 'sellerBank',
            'sellerRepLine1', 'sellerRepLine2', 'sellerRepLine3',
            'deliveryAddr', 'amountWordsOverride',
            'payDeadlineDay', 'payDeadlineMonth', 'updatedDate'
          ];
          strKeys.forEach(k => {
            if (typeof parsed[k] === 'string') def[k] = parsed[k];
          });
          if (parsed.vatRate === 0 || parsed.vatRate === 8 || parsed.vatRate === 10) {
            def.vatRate = parsed.vatRate;
          }
          if (Array.isArray(parsed.rows) && parsed.rows.length > 0) {
            def.rows = parsed.rows.slice(0, HD_MAX_ROWS).map(r => ({
              stt: r && typeof r.stt === 'string' ? r.stt : '',
              desc: r && typeof r.desc === 'string' ? r.desc : '',
              qty: r && typeof r.qty === 'string' ? r.qty : '',
              unitPrice: r && typeof r.unitPrice === 'string' ? r.unitPrice : '',
              amountOverride: r && typeof r.amountOverride === 'string' ? r.amountOverride : ''
            }));
          }
        }
      }
    } catch (e) { }
    hdState = def;
  }

  function saveHopDongState() {
    try {
      localStorage.setItem(HD_STORAGE_KEY, JSON.stringify(hdState));
    } catch (e) { }
  }

  const HD_UPDATE_NOTICE_TEXT = 'HỢP ĐỒNG MUA BÁN CÔNG TY ĐƯỢC A MIÊNG 12233 CẬP NHẬT NGÀY 17/12/2026.';

  function formatHopDongTodayStr() {
    return formatBaoGiaDateObj(new Date());
  }

  function updateHopDongSyncBannerUi() {
    const banner = document.getElementById('stHdSyncBanner');
    const headEl = document.getElementById('stHdSyncHeadline');
    if (banner && banner.classList) {
      banner.classList.remove('is-idle');
    }
    if (headEl) headEl.textContent = HD_UPDATE_NOTICE_TEXT;
  }

  function parseHopDongInt(raw) {
    const digits = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!digits) return 0;
    const n = parseInt(digits, 10);
    return isFinite(n) ? n : 0;
  }

  function parseHopDongQty(raw) {
    const cleaned = String(raw == null ? '' : raw).trim().replace(/,/g, '.').replace(/[^0-9.]/g, '');
    if (!cleaned) return 0;
    const n = parseFloat(cleaned);
    return isFinite(n) ? n : 0;
  }

  function formatHopDongDots(raw) {
    if (typeof raw === 'number') {
      if (!isFinite(raw)) return '';
      const rounded = Math.round(raw);
      return rounded === 0 ? '0' : String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    const digits = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!digits) return '';
    const trimmed = digits.replace(/^0+(?=\d)/, '');
    return trimmed.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function computeHopDongRowAmount(row) {
    if (!row || typeof row !== 'object') return null;
    if (isTthhValueFilled(row.amountOverride)) {
      const ov = parseHopDongInt(row.amountOverride);
      return ov > 0 ? ov : null;
    }
    const qty = parseHopDongQty(row.qty);
    const price = parseHopDongInt(row.unitPrice);
    if (qty > 0 && price > 0) {
      return Math.round(qty * price);
    }
    return null;
  }

  function computeHopDongSummary(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) ? s.rows : [];
    let totalInclVat = 0;
    rows.forEach(r => {
      const amt = computeHopDongRowAmount(r);
      if (amt !== null && amt > 0) totalInclVat += amt;
    });
    const rate = (s.vatRate === 0 || s.vatRate === 8 || s.vatRate === 10) ? s.vatRate : 8;
    const preTax = totalInclVat > 0 ? Math.round(totalInclVat / (1 + rate / 100)) : 0;
    const vatAmount = totalInclVat - preTax;
    return {
      totalInclVat,
      preTax,
      vatAmount,
      vatRate: rate,
      words: totalInclVat > 0 ? numberToVietnameseVndWords(totalInclVat) : ''
    };
  }

  function numberToVietnameseVndWords(amount) {
    const n = Math.round(Number(amount) || 0);
    if (n <= 0) return '';
    const digits = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
    const readTriple = (num, hasHigher) => {
      const h = Math.floor(num / 100);
      const t = Math.floor((num % 100) / 10);
      const u = num % 10;
      const parts = [];
      if (h > 0 || hasHigher) {
        parts.push(`${digits[h]} trăm`);
      }
      if (t > 1) {
        parts.push(`${digits[t]} mươi`);
        if (u === 1) parts.push('mốt');
        else if (u === 5) parts.push('lăm');
        else if (u > 0) parts.push(digits[u]);
      } else if (t === 1) {
        parts.push('mười');
        if (u === 5) parts.push('lăm');
        else if (u > 0) parts.push(digits[u]);
      } else if (u > 0) {
        if (h > 0 || hasHigher) parts.push('lẻ');
        parts.push(digits[u]);
      }
      return parts.join(' ');
    };

    const units = ['', 'ngàn', 'triệu', 'tỷ', 'ngàn tỷ', 'triệu tỷ'];
    const groups = [];
    let temp = n;
    while (temp > 0) {
      groups.push(temp % 1000);
      temp = Math.floor(temp / 1000);
    }

    const words = [];
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (g === 0) continue;
      const hasHigher = words.length > 0;
      const chunk = readTriple(g, hasHigher);
      if (chunk) {
        words.push(units[i] ? `${chunk} ${units[i]}` : chunk);
      }
    }
    if (!words.length) return '';
    const joined = words.join(' ').replace(/\s+/g, ' ').trim();
    const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
    const suffix = (n % 1000 === 0) ? ' đồng chẵn' : ' đồng';
    return capitalized + suffix;
  }

  function buildHopDongFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `HDMB2026_${slug}` : 'HDMB2026';
  }

  function getHopDongRowAmountDisplay(row) {
    if (row && isTthhValueFilled(row.amountOverride)) {
      return formatHopDongDots(row.amountOverride) || String(row.amountOverride).trim();
    }
    const amt = computeHopDongRowAmount(row);
    return amt !== null ? formatHopDongDots(amt) : '';
  }

  function getHopDongBuyerRepPrintText(s) {
    const hon = String(s.buyerRepHonorific || 'Ông/Bà').trim();
    const name = String(s.buyerRepName || '').trim();
    const role = String(s.buyerRepRole || '').trim();
    if (!name && !role) return '';
    if (name && role) return `${hon} : ${name} - Chức vụ : ${role}`;
    if (name) return `${hon} : ${name}`;
    return `Chức vụ : ${role}`;
  }

  function buildHopDongStaticClausesPage2AfterDeliveryHtml(st) {
    const sel = getHopDongSellerInfo(st);
    return `
      <div class="hd-art-heading"><u>ĐIỀU 3: THANH TOÁN</u></div>
      <p class="hd-p">3.1 &nbsp;Bên A sẽ thanh toán 100% Giá Sản Phẩm cho Bên B bằng các chuyển khoản vào tài khoản ngân hàng của Bên B sau khi Hợp Đồng được ký kết. Thông tin tài khoản ngân hàng của Bên B:</p>
      <ul class="hd-sub-list is-bank-list">
        <li><span class="hd-sub-bullet">-</span><span>Chủ tài khoản: <span data-hd-sync="sellerSigCompany">${escapeHtml(sel.sigCompany)}</span></span></li>
        <li><span class="hd-sub-bullet">-</span><span>Số tài khoản: <strong data-hd-sync="sellerAccount">${escapeHtml(sel.account)}</strong></span></li>
        <li><span class="hd-sub-bullet">-</span><span>Tại ngân hàng: <strong data-hd-sync="sellerBank">${escapeHtml(sel.bank)}</strong></span></li>
        <li><span class="hd-sub-bullet">-</span><span>Địa chỉ ngân hàng: <strong data-hd-sync="sellerBankAddr">${escapeHtml(sel.bankAddr)}</strong></span></li>
      </ul>
      <p class="hd-p">3.2 &nbsp;Xuất hóa đơn:</p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span>Giao hàng khu vực Hồ Chí Minh: Bên B trực tiếp giao hàng và xuất hóa đơn cho Bên A</span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Giao hàng ở tỉnh: Bên B ủy quyền cho Chi nhánh của Bên B tại các tỉnh giao hàng và xuất hóa đơn cho Bên A.</span></li>
      </ul>

      <div class="hd-art-heading"><u>ĐIỀU 4:</u> CHÍNH SÁCH BẢO HÀNH, ĐỔI, TRẢ SẢN PHẨM VÀ HOÀN TIỀN</div>
      <p class="hd-p">4.1 &nbsp;Sản Phẩm do Bên B cung cấp sẽ được bảo hành theo tiêu chuẩn của nhà sản xuất hoặc nhà phân phối. Sản phẩm sẽ được kích hoạt bảo hành ngay tại thời điểm Bên B xuất hóa đơn VAT cho Bên A.</p>
      <p class="hd-p">4.2 &nbsp;Chính sách bảo hành của nhà sản xuất hoặc nhà phân phối được đính kèm theo sản phẩm hoặc có thể tham khảo tại website của nhà sản xuất hoặc nhà phân phối;</p>
      <p class="hd-p">4.3 &nbsp;Nếu sản phẩm có áp dụng chính sách đổi trả hoặc hoàn tiền của Bên B vui lòng xem chính sách tại website <u>https://www.dienmayxanh.com/bao-hanh-doi-tra</u> (hoặc <em><u>https://www.thegioididong.com/chinh-sach-bao-hanh-san-pham</u></em> áp dụng tùy từng loại sản phẩm). Bên B bảo lưu quyền thay đổi các chính sách này tại từng thời điểm và không cần sự chấp thuận của Bên A.</p>
      <p class="hd-p">4.4 &nbsp;Cho mục đích bảo hành hoặc khiếu nại về Sản Phẩm Bên A liên hệ số điện thoại như được công khai tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/.</p>

      <div class="hd-art-heading"><u>ĐIỀU 5:</u> NGHĨA VỤ CÁC BÊN</div>
      <p class="hd-p"><strong>5.1 &nbsp;&nbsp;&nbsp;Nghĩa vụ của Bên A:</strong></p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span>Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.</span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Thanh toán cho Bên A Giá Sản Phẩm và chi phí vật tư đúng và đầy đủ theo quy định Hợp Đồng này.</span></li>
        <li><span class="hd-sub-bullet">c.</span><span>Bên A đồng ý với chính sách thu thập thông tin và xử lý dữ liệu của Bên B theo các điều khoản và điều kiện đã được quy định tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/</span></li>
      </ul>
    `;
  }

  function buildHopDongStaticClausesPage3BeforeSigHtml() {
    return `
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">d.</span><span>Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.</span></li>
      </ul>
      <p class="hd-p"><strong>5.2 &nbsp;&nbsp;&nbsp;Nghĩa vụ của Bên B</strong></p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span>Đảm bảo cung cấp Sản Phẩm mới 100%, đúng với quy cách, giá cả, thời gian giao hàng theo cam kết tại Điều 1 và Điều 2 Hợp Đồng này.</span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.</span></li>
        <li><span class="hd-sub-bullet">c.</span><span>Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.</span></li>
      </ul>

      <div class="hd-art-heading"><u>ĐIỀU 6:</u> THỜI HẠN HỢP ĐỒNG</div>
      <p class="hd-p">Hợp Đồng này tự động chấm dứt trong trường hợp sau:</p>
      <p class="hd-p">6.1 &nbsp;Bên A không thực hiện nghĩa vụ thanh toán trong vòng 10 (mười) ngày làm việc kể từ Ngày Ký thì xem như Bên A không có nhu cầu mua hàng và Bên B không có nghĩa vụ giữ giá, hàng hóa cho Bên A. Khi đó, Hợp Đồng tự động chấm dứt. Trường hợp Bên A tiếp tục mua hàng thì Hai Bên phải ký lại Hợp Đồng mới; hoặc</p>
      <p class="hd-p">6.2 &nbsp;Bên A đã thực hiện nghĩa vụ thanh toán: Hợp đồng được tự động chấm dứt sau khi Hai Bên hoàn thành các nghĩa vụ quy định tại Hợp Đồng. Riêng các điều khoản về bảo hành vẫn có hiệu lực cho đến khi hết thời hạn bảo hành theo quy định của nhà sản xuất hoặc nhà phân phối.</p>

      <div class="hd-art-heading"><u>ĐIỀU 7:</u> CAM KẾT CHỐNG THAM NHŨNG</div>
      <p class="hd-p">7.1 &nbsp;Các bên cam kết tuân thủ luật pháp chống tham nhũng, không tham gia bất kỳ hành vi hối lộ, gian lận, tặng quà hoặc gợi ý tặng quà dưới bất kỳ hình thức nào cho nhân viên của bên kia nhằm đạt được lợi ích quá trình thực hiện hợp đồng. Nếu phát hiện vi phạm, bên bị vi phạm có quyền chấm dứt hợp đồng ngay lập tức, và bên vi phạm phải bồi thường mọi thiệt hại phát sinh.</p>
      <p class="hd-p">7.2 &nbsp;Bên Mua chỉ thanh toán số tiền đã được các bên thống nhất trong hợp đồng hoặc các văn bản thanh toán liên quan. Bên Mua chỉ thanh toán vào tài khoản của Bên Bán như trên và không được thanh toán vào bất kỳ tài khoản cá nhân/tổ chức nào khác.</p>

      <div class="hd-art-heading"><u>ĐIỀU 8:</u> CAM KẾT CHUNG</div>
      <p class="hd-p">8.1 &nbsp;Hai Bên cam kết thực hiện đúng những điều ghi trên Hợp Đồng này. Mọi sự thay đổi trong Hợp Đồng này phải lập phụ lục hợp đồng và phải có chữ ký xác nhận của cả Hai Bên. Nếu một trong Hai Bên cố ý vi phạm các điều khoản của Hợp Đồng này sẽ phải chịu trách nhiệm về các hành vi vi phạm đó.</p>
      <p class="hd-p">8.2 &nbsp;Trong trường hợp xảy ra tranh chấp, hai bên cố gắng cùng nhau bàn bạc các biện pháp giải quyết trên tinh thần hòa giải, có thiện chí và hợp tác. Nếu vẫn không thể thống nhất cách giải quyết thì hai bên sẽ đưa vụ việc ra Tòa án có thẩm quyền giải quyết, toàn bộ chi phí xét xử do bên thua chịu.</p>
      <p class="hd-p">8.3 &nbsp;Hợp đồng này được lập thành 02 (hai) bản, mỗi bên giữ 01 (một) bản có giá trị pháp lý như nhau.</p>
    `;
  }

  function buildHopDongStaticClausesPage2BeforeDeliveryHtml() {
    return `
      <p class="hd-p">1.2 &nbsp;Tổng tiền mà Bên A phải thanh toán cho Bên B theo quy định tại Điều 1.1 (“<strong>Giá Sản Phẩm</strong>”) là chi phí cố định không thay đổi trong suốt quá trình thực hiện Hợp Đồng và chưa bao gồm phần chi phí vật tư và/hoặc các chi phí khác phát sinh khi lắp đặt (nếu có). Các chi phí phát sinh này được quy định tại <strong>website: https://www.dienmayxanh.com/kinh-nghiem-hay/chinh-sach-giao-hang-lap-dat-1261528</strong> vào thời điểm lắp đặt.</p>
      <p class="hd-p">1.3 &nbsp;Giá Sản Phẩm được Bên A thanh toán cho Bên B theo quy định tại Điều 3 Hợp Đồng này. Chi phí vật tư và/hoặc chi phí khác phát sinh khi lắp đặt sẽ được thanh toán bằng tiền mặt/chuyển khoản ngay khi Bên B lắp đặt cho Bên A hoàn tất.</p>
      <p class="hd-p">1.4 &nbsp;Trường hợp Sản Phẩm cần lắp đặt thì Bên A chịu trách nhiệm chuẩn bị các thiết bị sau và điểm chờ đấu nối cụ thể:</p>
      <ul class="hd-sub-list">
        <li><span class="hd-sub-bullet">a.</span><span><strong>Điểm lắp đặt cao trên 4m (tính từ sàn)</strong> thì <strong>Bên A tự chuẩn bị thang phù hợp hoặc dàn giáo.</strong></span></li>
        <li><span class="hd-sub-bullet">b.</span><span>Liên quan đến thiết bị cần cấp và thoát nước, Bên A cần phải có <strong>ống âm chờ cấp vào máy</strong> và ra <strong>các thiết bị sẵn tại vị trí lắp máy</strong> (Đầu chờ nước cấp, đầu ra nóng, Bộ pha nước ra nóng lạnh, ống thoát nước, v.v.).</span></li>
      </ul>

      <div class="hd-art-heading"><u>ĐIỀU 2: THỜI GIAN VÀ ĐỊA ĐIỂM GIAO HÀNG</u></div>
      <p class="hd-p">2.1 &nbsp;<strong>Thời gian giao hàng:</strong> Bên B thực hiện giao Hàng hóa trong vòng ba (03) kể từ ngày Bên B được Ngân hàng báo có đúng, đầy đủ Giá Sản Phẩm vào tài khoản ngân hàng của Bên B. Trường hợp ngày Ngân hàng báo có rơi vào thứ bảy, chủ nhật hoặc ngày nghỉ Lễ, Tết theo quy định pháp luật thì thời hạn bắt đầu được tính từ ngày làm việc tiếp theo hoặc theo thông báo của Bên B (tùy trường hợp).</p>
    `;
  }

  function buildHopDongEditorHtml(st) {
    const s = st || hdState;
    const sel = getHopDongSellerInfo(s);
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createHopDongRow('01')];
    const sum = computeHopDongSummary(s);
    const fCls = (v) => (isTthhValueFilled(v) ? ' is-filled' : '');
    const repFilledCls = (isTthhValueFilled(s.buyerRepName) || isTthhValueFilled(s.buyerRepRole)) ? ' is-filled' : '';
    const wordsVal = isTthhValueFilled(s.amountWordsOverride) ? s.amountWordsOverride : sum.words;
    const preTaxTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
    const vatTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
    const totalTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';

    const canAdd = rows.length < HD_MAX_ROWS;
    const canDel = rows.length > HD_MIN_ROWS;

    const prodRowsHtml = rows.map((r, idx) => {
      const amtDisp = getHopDongRowAmountDisplay(r);
      const isFirst = idx === 0;
      const sttPh = isFirst ? '01' : '';
      return `
        <tr class="hd-prod-row${isFirst ? ' is-first-row' : ''}" data-hd-row-tr="${idx}">
          <td class="hd-prod-td${fCls(r.stt)}">
            <input type="text" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="stt" value="${escapeHtml(r.stt || '')}" placeholder="${sttPh}" autocomplete="off" aria-label="STT dòng ${idx + 1}">
          </td>
          <td class="hd-prod-td${fCls(r.desc)}">
            <textarea class="hd-inline-textarea" rows="1" data-hd-row="${idx}" data-hd-col="desc" placeholder="${isFirst ? 'Nhập tên sản phẩm, model...' : ''}" aria-label="Mô tả hàng hóa dòng ${idx + 1}">${escapeHtml(r.desc || '')}</textarea>
          </td>
          <td class="hd-prod-td${fCls(r.qty)}">
            <input type="text" inputmode="decimal" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="qty" data-hd-num="qty" value="${escapeHtml(r.qty || '')}" placeholder="${isFirst ? '1' : ''}" autocomplete="off" aria-label="Số lượng dòng ${idx + 1}">
          </td>
          <td class="hd-prod-td${fCls(r.unitPrice)}">
            <input type="text" inputmode="numeric" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="unitPrice" data-hd-num="money" value="${escapeHtml(r.unitPrice || '')}" placeholder="${isFirst ? 'Đơn giá' : ''}" autocomplete="off" aria-label="Đơn giá dòng ${idx + 1}">
          </td>
          <td class="hd-prod-td${fCls(amtDisp)}">
            <input type="text" inputmode="numeric" class="hd-inline-input" data-hd-row="${idx}" data-hd-col="amountOverride" data-hd-num="money" value="${escapeHtml(amtDisp)}" placeholder="${isFirst ? 'Tự tính' : ''}" autocomplete="off" aria-label="Thành tiền dòng ${idx + 1}">
            <div class="hd-prod-row-ctrls" aria-label="Thao tác dòng ${idx + 1}">
              <button type="button" class="tthh-row-ctrl-btn is-add" data-hd-row-action="add-after" data-hd-row-idx="${idx}" title="Thêm 1 dòng bên dưới"${canAdd ? '' : ' disabled'}>+</button>
              <button type="button" class="tthh-row-ctrl-btn is-del" data-hd-row-action="delete-row" data-hd-row-idx="${idx}" title="Xoá dòng ${idx + 1}"${canDel ? '' : ' disabled'}>&minus;</button>
            </div>
          </td>
        </tr>`;
    }).join('');

    const honOpts = ['Ông/Bà', 'Ông', 'Bà'].map(opt => (
      `<option value="${opt}"${(s.buyerRepHonorific || 'Ông/Bà') === opt ? ' selected' : ''}>${opt}</option>`
    )).join('');

    const sigBuyerNameHtml = isTthhValueFilled(s.buyerName)
      ? escapeHtml(String(s.buyerName).toUpperCase())
      : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên Bên Mua)</span>';
    const sigBuyerRepHtml = isTthhValueFilled(s.buyerRepName)
      ? escapeHtml(String(s.buyerRepName).toUpperCase())
      : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên đại diện)</span>';
    const sigBuyerRoleHtml = isTthhValueFilled(s.buyerRepRole)
      ? escapeHtml(String(s.buyerRepRole).toUpperCase())
      : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Chức vụ)</span>';

    const page1 = `
      <div class="hd-page-shell" data-hd-page-shell="1">
        <div class="hd-page-badge">Trang 1 / 3 — Thông tin Bên Mua, Bên Bán &amp; Điều 1</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page" data-hd-page="1">
            <div class="hd-page-body">
              <div class="hd-doc-title">HỢP ĐỒNG MUA BÁN</div>
              <div class="hd-doc-no">
                Số./No.: <input type="text" class="hd-inline-input hd-no-inp${fCls(s.contractNo)}" data-hd-doc-field="contractNo" value="${escapeHtml(s.contractNo || '')}" placeholder="____" autocomplete="off" aria-label="Số hợp đồng">-<input type="text" class="hd-inline-input hd-year-inp${fCls(s.signYear)}" data-hd-doc-field="signYear" value="${escapeHtml(s.signYear || '2026')}" placeholder="2026" maxlength="4" autocomplete="off" aria-label="Năm hợp đồng">/KD-TGDD/HĐMB
              </div>
              <div class="hd-doc-date-line">
                Hôm nay, ngày <input type="text" class="hd-inline-input hd-date-inp${fCls(s.signDay)}" data-hd-doc-field="signDay" value="${escapeHtml(s.signDay || '')}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Ngày ký"> / <input type="text" class="hd-inline-input hd-date-inp${fCls(s.signMonth)}" data-hd-doc-field="signMonth" value="${escapeHtml(s.signMonth || '')}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Tháng ký"> /<strong data-hd-sync="signYearText">${escapeHtml(s.signYear || '2026')}</strong> (“<strong>Ngày Ký</strong>”), chúng tôi gồm có:
              </div>

              <table class="hd-parties-table">
                <colgroup>
                  <col style="width: 24.5%;">
                  <col style="width: 2.5%;">
                  <col style="width: 73%;">
                </colgroup>
                <tbody>
                  <tr>
                    <td colspan="3" class="hd-party-head-cell">
                      <div class="hd-party-head-buyer">
                        <span>BÊN MUA (BÊN A):</span>
                        <input type="text" class="hd-inline-input${fCls(s.buyerName)}" data-hd-doc-field="buyerName" value="${escapeHtml(s.buyerName || '')}" placeholder="NHẬP TÊN BÊN MUA..." autocomplete="off" aria-label="Tên Bên Mua">
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Trụ sở đăng ký</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerAddr)}">
                      <textarea class="hd-inline-textarea" rows="1" data-hd-doc-field="buyerAddr" placeholder="Nhập địa chỉ trụ sở đăng ký Bên Mua...">${escapeHtml(s.buyerAddr || '')}</textarea>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Mã số thuế</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerTax)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerTax" value="${escapeHtml(s.buyerTax || '')}" placeholder="Nhập mã số thuế..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Điện thoại – Fax</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerPhone)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerPhone" value="${escapeHtml(s.buyerPhone || '')}" placeholder="Nhập điện thoại – Fax..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Số tài khoản</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerAccount)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerAccount" value="${escapeHtml(s.buyerAccount || '')}" placeholder="Nhập số tài khoản..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Tại ngân hàng</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${fCls(s.buyerBank)}">
                      <input type="text" class="hd-inline-input" data-hd-doc-field="buyerBank" value="${escapeHtml(s.buyerBank || '')}" placeholder="Nhập tên ngân hàng..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Đại diện bởi</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-buyer-cell${repFilledCls}" data-hd-rep-cell="1">
                      <div class="hd-buyer-rep-inline">
                        <select class="hd-rep-honorific" data-hd-doc-field="buyerRepHonorific" aria-label="Danh xưng">${honOpts}</select>
                        <span>:</span>
                        <input type="text" class="hd-inline-input hd-rep-name-inp" data-hd-doc-field="buyerRepName" value="${escapeHtml(s.buyerRepName || '')}" placeholder="Nhập họ tên người đại diện..." autocomplete="off">
                        <span>- Chức vụ :</span>
                        <input type="text" class="hd-inline-input hd-rep-role-inp" data-hd-doc-field="buyerRepRole" value="${escapeHtml(s.buyerRepRole || '')}" placeholder="Nhập chức vụ..." autocomplete="off">
                      </div>
                    </td>
                  </tr>
                  <tr class="hd-party-spacer"><td></td><td></td><td></td></tr>
                  <tr>
                    <td colspan="3" class="hd-party-head-cell">
                      <div class="hd-party-head-seller">
                        <span>BÊN BÁN (BÊN B):</span>
                        <input type="text" class="hd-seller-input" data-hd-doc-field="sellerName" value="${escapeHtml(sel.name)}" placeholder="NHẬP TÊN BÊN BÁN..." autocomplete="off" aria-label="Tên Bên Bán">
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Trụ sở đăng ký</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <textarea class="hd-seller-textarea" rows="1" data-hd-doc-field="sellerAddr" placeholder="Nhập địa chỉ trụ sở đăng ký Bên Bán...">${escapeHtml(sel.addr)}</textarea>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Văn phòng điều hành</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <textarea class="hd-seller-textarea" rows="1" data-hd-doc-field="sellerOffice" placeholder="Nhập văn phòng điều hành...">${escapeHtml(sel.office)}</textarea>
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Mã số thuế</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <input type="text" class="hd-seller-input" data-hd-doc-field="sellerTax" value="${escapeHtml(sel.tax)}" placeholder="Nhập mã số thuế Bên Bán..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Điện thoại – Fax</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <input type="text" class="hd-seller-input" data-hd-doc-field="sellerPhone" value="${escapeHtml(sel.phone)}" placeholder="Nhập điện thoại – Fax Bên Bán..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Số tài khoản</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <input type="text" class="hd-seller-input" data-hd-doc-field="sellerAccount" value="${escapeHtml(sel.account)}" placeholder="Nhập số tài khoản Bên Bán..." autocomplete="off">
                    </td>
                  </tr>
                  <tr>
                    <td class="hd-party-lbl">Tại ngân hàng</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <input type="text" class="hd-seller-input" data-hd-doc-field="sellerBank" value="${escapeHtml(sel.bank)}" placeholder="Nhập ngân hàng Bên Bán..." autocomplete="off">
                    </td>
                  </tr>
                  <tr class="hd-seller-rep-row">
                    <td class="hd-party-lbl">Đại diện bởi</td>
                    <td class="hd-party-colon">:</td>
                    <td class="hd-party-val is-seller-cell">
                      <input type="text" class="hd-seller-input hd-rep-bold" data-hd-doc-field="sellerRepLine1" value="${escapeHtml(sel.repLine1)}" placeholder="Ông/Bà: ..." autocomplete="off" aria-label="Người đại diện Bên Bán">
                      <input type="text" class="hd-seller-input hd-rep-bold" data-hd-doc-field="sellerRepLine2" value="${escapeHtml(sel.repLine2)}" placeholder="Chức vụ: ..." autocomplete="off" aria-label="Chức vụ đại diện Bên Bán">
                      <textarea class="hd-seller-textarea hd-rep-bold" rows="1" data-hd-doc-field="sellerRepLine3" placeholder="(Theo giấy Uỷ Quyền...)" aria-label="Giấy ủy quyền Bên Bán">${escapeHtml(sel.repLine3)}</textarea>
                    </td>
                  </tr>
                </tbody>
              </table>

              <p class="hd-intro-p">Sau khi bàn bạc, hai bên thống nhất ký kết Hợp Đồng Mua Bán này (“<strong>Hợp Đồng</strong>”) với các điều khoản sau:</p>

              <div class="hd-art-heading"><u>ĐIỀU 1:</u> ĐỐI TƯỢNG HỢP ĐỒNG</div>
              <p class="hd-p">1.1 &nbsp;Bên B đồng ý bán và Bên A đồng ý mua sản phẩm của Bên B với chủng loại, tính năng kỹ thuật và giá cả cụ thể như sau (Sau đây gọi tắt là “<strong>Sản Phẩm</strong>”):</p>

              <table class="hd-prod-table">
                <colgroup>
                  <col style="width: 11%;">
                  <col style="width: 42%;">
                  <col style="width: 15.5%;">
                  <col style="width: 15%;">
                  <col style="width: 16.5%;">
                </colgroup>
                <thead>
                  <tr>
                    <th>STT/NO.</th>
                    <th>Mô tả hàng hóa</th>
                    <th>Số lượng</th>
                    <th>Đơn giá<br>(VND)</th>
                    <th>Thành tiền<br>(VND)</th>
                  </tr>
                </thead>
                <tbody>
                  ${prodRowsHtml}
                  <tr class="hd-sum-row">
                    <td colspan="4">Tổng tiền (chưa thuế) : <span data-hd-sum="preTax">${escapeHtml(preTaxTxt)}</span></td>
                    <td></td>
                  </tr>
                  <tr class="hd-sum-row">
                    <td colspan="4">Thuế giá trị gia tăng : <span data-hd-sum="vatAmount">${escapeHtml(vatTxt)}</span></td>
                    <td></td>
                  </tr>
                  <tr class="hd-sum-row">
                    <td colspan="4">Tổng tiền (đã bao gồm VAT) : <span data-hd-sum="totalInclVat">${escapeHtml(totalTxt)}</span></td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="hd-page-footer">
              <span>Pháp Chế_111124_TGDD_VN</span>
              <span class="hd-footer-page-num">1</span>
            </div>
          </div>
        </div>
      </div>`;

    const page2 = `
      <div class="hd-page-shell" data-hd-page-shell="2">
        <div class="hd-page-badge">Trang 2 / 3 — Điều 1.2 – 5.1 &amp; 2.2 Địa điểm giao hàng</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page" data-hd-page="2">
            <div class="hd-page-body">
              <div class="hd-words-line">
                <span>Tổng giá bằng chữ:</span>
                <textarea class="hd-inline-textarea${fCls(wordsVal)}" rows="1" data-hd-doc-field="amountWordsOverride" placeholder="Tự động đọc bằng chữ khi nhập đơn giá...">${escapeHtml(wordsVal)}</textarea>
              </div>

              ${buildHopDongStaticClausesPage2BeforeDeliveryHtml()}

              <div class="hd-delivery-line">
                <span class="hd-delivery-lbl">2.2 &nbsp;<strong>Địa điểm giao hàng:</strong></span>
                <div class="hd-delivery-wrap">
                  <textarea class="hd-inline-textarea${fCls(s.deliveryAddr)}" rows="1" data-hd-doc-field="deliveryAddr" placeholder="Nhập địa chỉ giao hàng (VD: Tại địa chỉ: 47, Bùi Thị Trường, Phường Tân Thành, Tỉnh Cà Mau, Việt Nam)">${escapeHtml(s.deliveryAddr || '')}</textarea>
                </div>
              </div>

              ${buildHopDongStaticClausesPage2AfterDeliveryHtml(s)}
            </div>

            <div class="hd-page-footer">
              <span>Pháp Chế_111124_TGDD_VN</span>
              <span class="hd-footer-page-num">2</span>
            </div>
          </div>
        </div>
      </div>`;

    const page3 = `
      <div class="hd-page-shell" data-hd-page-shell="3">
        <div class="hd-page-badge">Trang 3 / 3 — Điều 5.2 – 8 &amp; Ký tên hai bên</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page" data-hd-page="3">
            <div class="hd-page-body">
              ${buildHopDongStaticClausesPage3BeforeSigHtml()}

              <table class="hd-sig-table">
                <tbody>
                  <tr>
                    <td class="hd-sig-head-cell">Đại Diện Bên A</td>
                    <td class="hd-sig-head-cell">Đại Diện Bên B</td>
                  </tr>
                  <tr>
                    <td class="hd-sig-info-cell">
                      <div>Bởi: <span data-hd-sync="sigBuyerName">${sigBuyerNameHtml}</span></div>
                      <div>Tên: <span data-hd-sync="sigBuyerRepName">${sigBuyerRepHtml}</span></div>
                      <div>Chức vụ: <span data-hd-sync="sigBuyerRepRole">${sigBuyerRoleHtml}</span></div>
                    </td>
                    <td class="hd-sig-info-cell">
                      <div>Bởi: <span data-hd-sync="sigSellerCompany">${escapeHtml(sel.sigCompany)}</span></div>
                      <div>Tên: <span data-hd-sync="sigSellerName">${escapeHtml(sel.sigName)}</span></div>
                      <div>Chức vụ: <span data-hd-sync="sigSellerRole">${escapeHtml(sel.sigRole)}</span></div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div class="hd-page-footer">
              <span>Pháp Chế_111124_TGDD_VN</span>
              <span class="hd-footer-page-num">3</span>
            </div>
          </div>
        </div>
      </div>`;

    return page1 + page2 + page3;
  }

  function buildHopDongPrintPagesHtml(st) {
    const s = st || hdState;
    const sel = getHopDongSellerInfo(s);
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createHopDongRow('01')];
    const sum = computeHopDongSummary(s);
    const wordsVal = isTthhValueFilled(s.amountWordsOverride) ? s.amountWordsOverride : sum.words;
    const preTaxTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
    const vatTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
    const totalTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const noStr = isTthhValueFilled(s.contractNo) ? `<strong>${escapeHtml(s.contractNo.trim())}</strong>` : '____';
    const dayStr = isTthhValueFilled(s.signDay) ? `<strong>${escapeHtml(s.signDay.trim())}</strong>` : '___';
    const monthStr = isTthhValueFilled(s.signMonth) ? `<strong>${escapeHtml(s.signMonth.trim())}</strong>` : '___';
    const repPrint = getHopDongBuyerRepPrintText(s);

    const prodRowsHtml = rows.map(r => {
      const amtDisp = getHopDongRowAmountDisplay(r);
      const hasAny = isTthhValueFilled(r.stt) || isTthhValueFilled(r.desc) || isTthhValueFilled(r.qty) || isTthhValueFilled(r.unitPrice) || isTthhValueFilled(amtDisp);
      return `
        <tr class="hd-p-row${hasAny ? '' : ' is-blank'}">
          <td>${escapeHtml(r.stt || '') || '&nbsp;'}</td>
          <td>${escapeTthhMultiline(r.desc || '') || '&nbsp;'}</td>
          <td>${escapeHtml(r.qty || '') || '&nbsp;'}</td>
          <td>${escapeHtml(r.unitPrice || '') || '&nbsp;'}</td>
          <td>${escapeHtml(amtDisp || '') || '&nbsp;'}</td>
        </tr>`;
    }).join('');

    const page1 = `
      <div class="hd-a4-page" data-hd-print-page="1">
        <div class="hd-page-body">
          <div class="hd-doc-title">HỢP ĐỒNG MUA BÁN</div>
          <div class="hd-doc-no">Số./No.: ${noStr}-<strong>${escapeHtml(yearStr)}</strong>/KD-TGDD/HĐMB</div>
          <div class="hd-doc-date-line">Hôm nay, ngày ${dayStr} / ${monthStr} /<strong>${escapeHtml(yearStr)}</strong> (“<strong>Ngày Ký</strong>”), chúng tôi gồm có:</div>

          <table class="hd-parties-table">
            <colgroup>
              <col style="width: 24.5%;">
              <col style="width: 2.5%;">
              <col style="width: 73%;">
            </colgroup>
            <tbody>
              <tr>
                <td colspan="3" class="hd-party-head-cell"><u>BÊN MUA (BÊN A): ${escapeHtml(String(s.buyerName || '').toUpperCase())}</u></td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Trụ sở đăng ký</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeTthhMultiline(s.buyerAddr || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Mã số thuế</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerTax || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Điện thoại – Fax</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerPhone || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Số tài khoản</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerAccount || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Tại ngân hàng</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(s.buyerBank || '') || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Đại diện bởi</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(repPrint) || '&nbsp;'}</td>
              </tr>
              <tr class="hd-party-spacer"><td></td><td></td><td></td></tr>
              <tr>
                <td colspan="3" class="hd-party-head-cell">BÊN BÁN (BÊN B): &nbsp;${escapeHtml(String(sel.name || '').toUpperCase())}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Trụ sở đăng ký</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeTthhMultiline(sel.addr) || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Văn phòng điều hành</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeTthhMultiline(sel.office) || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Mã số thuế</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(sel.tax) || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Điện thoại – Fax</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(sel.phone) || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Số tài khoản</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(sel.account) || '&nbsp;'}</td>
              </tr>
              <tr>
                <td class="hd-party-lbl">Tại ngân hàng</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">${escapeHtml(sel.bank) || '&nbsp;'}</td>
              </tr>
              <tr class="hd-seller-rep-row">
                <td class="hd-party-lbl">Đại diện bởi</td>
                <td class="hd-party-colon">:</td>
                <td class="hd-party-val">
                  <div class="hd-rep-bold">${escapeHtml(sel.repLine1)}</div>
                  <div class="hd-rep-bold">${escapeHtml(sel.repLine2)}</div>
                  <div class="hd-rep-bold">${escapeTthhMultiline(sel.repLine3)}</div>
                </td>
              </tr>
            </tbody>
          </table>

          <p class="hd-intro-p">Sau khi bàn bạc, hai bên thống nhất ký kết Hợp Đồng Mua Bán này (“<strong>Hợp Đồng</strong>”) với các điều khoản sau:</p>

          <div class="hd-art-heading"><u>ĐIỀU 1:</u> ĐỐI TƯỢNG HỢP ĐỒNG</div>
          <p class="hd-p">1.1 &nbsp;Bên B đồng ý bán và Bên A đồng ý mua sản phẩm của Bên B với chủng loại, tính năng kỹ thuật và giá cả cụ thể như sau (Sau đây gọi tắt là “<strong>Sản Phẩm</strong>”):</p>

          <table class="hd-prod-table">
            <colgroup>
              <col style="width: 11%;">
              <col style="width: 42%;">
              <col style="width: 15.5%;">
              <col style="width: 15%;">
              <col style="width: 16.5%;">
            </colgroup>
            <thead>
              <tr>
                <th>STT/NO.</th>
                <th>Mô tả hàng hóa</th>
                <th>Số lượng</th>
                <th>Đơn giá<br>(VND)</th>
                <th>Thành tiền<br>(VND)</th>
              </tr>
            </thead>
            <tbody>
              ${prodRowsHtml}
              <tr class="hd-sum-row">
                <td colspan="4">Tổng tiền (chưa thuế) : ${escapeHtml(preTaxTxt)}</td>
                <td></td>
              </tr>
              <tr class="hd-sum-row">
                <td colspan="4">Thuế giá trị gia tăng : ${escapeHtml(vatTxt)}</td>
                <td></td>
              </tr>
              <tr class="hd-sum-row">
                <td colspan="4">Tổng tiền (đã bao gồm VAT) : ${escapeHtml(totalTxt)}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="hd-page-footer">
          <span>Pháp Chế_111124_TGDD_VN</span>
          <span class="hd-footer-page-num">1</span>
        </div>
      </div>`;

    const page2 = `
      <div class="hd-a4-page" data-hd-print-page="2">
        <div class="hd-page-body">
          <div class="hd-p-words"><u>Tổng giá bằng chữ: ${escapeTthhMultiline(wordsVal || '')}</u></div>
          ${buildHopDongStaticClausesPage2BeforeDeliveryHtml()}
          <p class="hd-p">2.2 &nbsp;<strong>Địa điểm giao hàng:</strong> <strong class="hd-p-delivery-val">${escapeTthhMultiline(s.deliveryAddr || '')}</strong></p>
          ${buildHopDongStaticClausesPage2AfterDeliveryHtml(s)}
        </div>
        <div class="hd-page-footer">
          <span>Pháp Chế_111124_TGDD_VN</span>
          <span class="hd-footer-page-num">2</span>
        </div>
      </div>`;

    const page3 = `
      <div class="hd-a4-page" data-hd-print-page="3">
        <div class="hd-page-body">
          ${buildHopDongStaticClausesPage3BeforeSigHtml()}
          <table class="hd-sig-table">
            <tbody>
              <tr>
                <td class="hd-sig-head-cell">Đại Diện Bên A</td>
                <td class="hd-sig-head-cell">Đại Diện Bên B</td>
              </tr>
              <tr>
                <td class="hd-sig-info-cell">
                  <div>Bởi: ${escapeHtml(String(s.buyerName || '').toUpperCase())}</div>
                  <div>Tên: ${escapeHtml(String(s.buyerRepName || '').toUpperCase())}</div>
                  <div>Chức vụ: ${escapeHtml(String(s.buyerRepRole || '').toUpperCase())}</div>
                </td>
                <td class="hd-sig-info-cell">
                  <div>Bởi: ${escapeHtml(sel.sigCompany)}</div>
                  <div>Tên: ${escapeHtml(sel.sigName)}</div>
                  <div>Chức vụ: ${escapeHtml(sel.sigRole)}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="hd-page-footer">
          <span>Pháp Chế_111124_TGDD_VN</span>
          <span class="hd-footer-page-num">3</span>
        </div>
      </div>`;

    return page1 + page2 + page3;
  }

  function buildHopDongPrintStyleCss(forPdfCapture) {
    return `
    ${forPdfCapture ? '' : '@page { size: A4 portrait; margin: 0; }'}
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: 'Times New Roman', Times, Georgia, serif;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .hd-a4-page {
      width: 210mm;
      min-height: 297mm;
      padding: 13mm 15mm 11mm 15mm;
      background: #ffffff;
      color: #000000;
      font-family: 'Times New Roman', Times, Georgia, serif;
      font-size: 10.6pt;
      line-height: 1.34;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
    }
    .hd-a4-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .hd-page-body { flex: 1 1 auto; }
    .hd-page-footer {
      margin-top: auto;
      padding-top: 2mm;
      border-top: 0.75pt solid #9ca3af;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 8.8pt;
      color: #6b7280;
    }
    .hd-footer-page-num { padding-right: 28%; }
    .hd-doc-title { text-align: center; font-size: 13.8pt; font-weight: 700; letter-spacing: 0.02em; margin: 0; line-height: 1.2; }
    .hd-doc-no { text-align: center; font-size: 10.4pt; margin: 1mm 0 3.2mm 0; line-height: 1.25; }
    .hd-doc-date-line { font-size: 10.5pt; margin: 0 0 1.8mm 0; line-height: 1.3; }
    .hd-parties-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 2.8mm; font-size: 10.2pt; line-height: 1.28; }
    .hd-parties-table th, .hd-parties-table td { border: 1pt solid #000000; padding: 0.9mm 1.5mm; vertical-align: top; word-break: break-word; }
    .hd-party-head-cell { font-weight: 700; padding: 1mm 1.5mm !important; }
    .hd-party-lbl { font-weight: 700; }
    .hd-party-colon { text-align: center; font-weight: 700; padding-left: 0.4mm !important; padding-right: 0.4mm !important; }
    .hd-party-val { font-weight: 700; }
    .hd-seller-rep-row td { vertical-align: middle; }
    .hd-rep-normal { font-weight: 700; }
    .hd-rep-bold { font-weight: 700; }
    .hd-party-spacer td { height: 4.5mm; padding: 0 !important; }
    .hd-intro-p { margin: 0 0 2.4mm 0; font-size: 10.4pt; text-align: justify; }
    .hd-art-heading { font-size: 10.6pt; font-weight: 700; margin: 2.6mm 0 1.2mm 0; line-height: 1.28; }
    .hd-p { margin: 0 0 1.7mm 0; text-align: justify; font-size: 10.4pt; line-height: 1.33; }
    .hd-sub-list { margin: 0 0 1.6mm 0; padding: 0; list-style: none; }
    .hd-sub-list li { display: flex; align-items: flex-start; gap: 3mm; margin-bottom: 1.2mm; text-align: justify; font-size: 10.4pt; line-height: 1.33; }
    .hd-sub-list.is-bank-list { padding-left: 14mm; }
    .hd-sub-list.is-bank-list li { gap: 2.5mm; margin-bottom: 0.7mm; }
    .hd-sub-bullet { flex: 0 0 auto; min-width: 5.5mm; }
    .hd-sub-list.is-bank-list .hd-sub-bullet { min-width: 3.5mm; }
    .hd-prod-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 1.6mm; margin-bottom: 1.5mm; font-size: 10.2pt; line-height: 1.26; }
    .hd-prod-table th, .hd-prod-table td { border: 1pt solid #000000; padding: 1.1mm 1.4mm; vertical-align: top; word-break: break-word; font-weight: 700; }
    .hd-prod-table th { text-align: left; }
    .hd-p-row.is-blank td { height: 6.4mm; }
    .hd-sum-row td { font-weight: 700; padding: 1mm 1.5mm !important; }
    .hd-p-words { margin: 0 0 2.4mm 0; color: #dc2626; font-weight: 700; font-size: 10.6pt; }
    .hd-p-delivery-val { color: #dc2626; font-weight: 700; }
    .hd-sig-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 6mm; page-break-inside: avoid; break-inside: avoid; }
    .hd-sig-table td { width: 50%; vertical-align: top; padding: 2mm 2.2mm; border: none; }
    .hd-sig-head-cell { text-align: center; font-weight: 700; font-size: 10.6pt; height: 42mm; }
    .hd-sig-info-cell { font-weight: 700; font-size: 10.3pt; line-height: 1.38; }
    .bbnt-a4-page { padding: 18mm 17mm 16mm 17mm; font-size: 11pt; line-height: 1.38; }
    .bbnt-title { text-align: center; font-size: 13.6pt; font-weight: 700; letter-spacing: 0.015em; margin: 0; line-height: 1.25; }
    .bbnt-doc-no { text-align: center; font-size: 11pt; margin: 1.4mm 0 5.5mm 0; line-height: 1.3; }
    .bbnt-meta-list { margin: 0 0 4.5mm 0; padding-left: 7mm; list-style: none; }
    .bbnt-meta-list li { display: flex; align-items: baseline; gap: 4.5mm; margin-bottom: 1.2mm; font-size: 10.8pt; }
    .bbnt-meta-date { font-style: italic; }
    .bbnt-info-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4.2mm; font-size: 10.8pt; line-height: 1.34; }
    .bbnt-info-table td { border: none; padding: 1.1mm 1.5mm; vertical-align: top; word-break: break-word; }
    .bbnt-info-lbl { font-weight: 700; }
    .bbnt-info-colon { text-align: center; padding-left: 0.4mm !important; padding-right: 0.4mm !important; }
    .bbnt-info-val { font-weight: 400; }
    .bbnt-info-val.is-bold { font-weight: 700; }
    .bbnt-intro-p { margin: 0 0 3.2mm 0; font-size: 10.8pt; }
    .bbnt-prod-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 4.5mm; font-size: 10.8pt; line-height: 1.32; }
    .bbnt-prod-table th, .bbnt-prod-table td { border: 1.1pt solid #000000; padding: 1.5mm 2mm; vertical-align: middle; word-break: break-word; }
    .bbnt-prod-table th { font-weight: 700; text-align: center; }
    .bbnt-prod-table td { font-weight: 700; }
    .bbnt-col-stt { text-align: center; }
    .bbnt-col-desc { text-align: left; }
    .bbnt-col-qty { text-align: center; }
    .bbnt-confirm-p { margin: 0 0 2.5mm 0; font-size: 10.8pt; text-align: justify; line-height: 1.38; }
    .bbnt-sig-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-top: 7mm; page-break-inside: avoid; break-inside: avoid; }
    .bbnt-sig-table td { width: 50%; text-align: center; vertical-align: top; padding: 1.5mm 2mm; border: none; }
    .bbnt-sig-head { font-weight: 700; font-size: 11pt; }
    .bbnt-sig-space { height: 30mm; }
    .bbnt-sig-name { font-weight: 700; font-size: 11pt; }
    .bbtl-intro-p { margin: 0 0 2.4mm 0; padding-left: 7mm; font-size: 10.8pt; }
    .bbtl-art-p { margin: 0 0 1.4mm 0; font-size: 10.8pt; }
    .bbtl-sub-list { margin: 0 0 2.6mm 0; padding-left: 5mm; list-style: none; }
    .bbtl-sub-list li { display: flex; align-items: baseline; gap: 5.5mm; margin-bottom: 1.2mm; font-size: 10.8pt; line-height: 1.36; }
    .bbtl-sub-num { flex: 0 0 auto; min-width: 6.5mm; }
    .bbtl-money-val { color: #dc2626; font-weight: 700; }
    .tyctt-a4-page { padding: 15mm 16mm 16mm 16mm; font-size: 11pt; line-height: 1.4; }
    .tyctt-hdr-table { width: 100%; border-collapse: collapse; table-layout: fixed; margin-bottom: 8mm; }
    .tyctt-hdr-table td { border: none; padding: 0.9mm 1.5mm; vertical-align: middle; }
    .tyctt-logo-cell { width: 36%; padding: 0.5mm 1.2mm !important; vertical-align: top !important; }
    .tyctt-logo-img { width: 100%; height: auto; display: block; }
    .tyctt-co-name { font-weight: 700; font-size: 9.8pt; color: #000000; letter-spacing: 0.01em; }
    .tyctt-hdr-lbl { width: 11%; font-size: 10.2pt; color: #000000; white-space: nowrap; vertical-align: top !important; }
    .tyctt-hdr-addr { font-weight: 700; font-size: 10.2pt; text-align: center; line-height: 1.32; }
    .tyctt-hdr-tel { font-size: 10.2pt; }
    .tyctt-date-right { text-align: right; color: #000000; font-weight: 700; font-size: 10.8pt; margin: 0 0 3.2mm 0; }
    .tyctt-title { text-align: center; font-size: 14pt; font-weight: 700; color: #000000; letter-spacing: 0.015em; margin: 0 0 5.5mm 0; }
    .tyctt-red { color: #dc2626; }
    .tyctt-recip-p { margin: 0 0 1.2mm 0; font-size: 10.8pt; line-height: 1.36; }
    .tyctt-amount-p { margin: 5.5mm 0 2.5mm 0; font-size: 11.2pt; font-weight: 700; }
    .tyctt-words-p { margin: 0 0 8mm 0; padding-left: 2.5mm; font-size: 10.8pt; font-weight: 700; text-decoration: underline; }
    .tyctt-bank-intro { margin: 0 0 3.5mm 0; font-size: 10.8pt; }
    .tyctt-bank-list { margin: 0 0 5.5mm 0; padding-left: 5mm; list-style: none; }
    .tyctt-bank-list li { display: flex; align-items: baseline; gap: 3mm; margin-bottom: 1.8mm; font-size: 10.8pt; }
    .tyctt-chk { flex: 0 0 auto; font-weight: 700; font-size: 10.5pt; }
    .tyctt-bank-lbl { display: inline-block; min-width: 28mm; }
    .tyctt-deadline-p { margin: 0 0 4mm 0; font-size: 10.8pt; }
    .tyctt-closing-p { margin: 0 0 8mm 0; font-size: 10.8pt; }
    .tyctt-sig-company { margin: 0; padding-left: 36%; font-weight: 700; font-size: 10.8pt; color: #000000; }
    `;
  }

  function getHopDongFilledProductRows(st) {
    const s = st || hdState;
    const rows = Array.isArray(s.rows) ? s.rows : [];
    const filled = [];
    rows.forEach(r => {
      if (!r || typeof r !== 'object') return;
      const hasAny = isTthhValueFilled(r.desc) || isTthhValueFilled(r.qty) || isTthhValueFilled(r.unitPrice) || isTthhValueFilled(r.amountOverride);
      if (!hasAny) return;
      const idx = filled.length + 1;
      const sttFallback = idx < 10 ? `0${idx}` : String(idx);
      filled.push({
        stt: isTthhValueFilled(r.stt) ? String(r.stt).trim() : sttFallback,
        desc: String(r.desc || '').trim(),
        qty: String(r.qty || '').trim()
      });
    });
    return filled;
  }

  function formatHopDongTitleCase(val) {
    const str = String(val == null ? '' : val).trim().replace(/\s+/g, ' ');
    if (!str) return '';
    const lower = str.normalize('NFC').toLocaleLowerCase('vi-VN');
    try {
      return lower.replace(/(^|[\s\-\/(\[])(\p{L})/gu, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
    } catch (e) {
      return lower.replace(/(^|[\s\-\/(\[])([^\s\-\/(\[])/g, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
    }
  }

  function getBbntDerivedValues(st) {
    const s = st || hdState;
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const noClean = String(s.contractNo || '').trim();
    const dayClean = String(s.signDay || '').trim();
    const monthClean = String(s.signMonth || '').trim();
    return {
      noClean,
      dayClean,
      monthClean,
      yearStr,
      docNoHtml: noClean
        ? `Số: <strong>${escapeHtml(noClean)}</strong> - <strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/BBTL`
        : `Số: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; - <strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/BBTL`,
      docNoText: noClean
        ? `Số: ${noClean} - ${yearStr} /KD-ĐMX/BBTL`
        : `Số:         - ${yearStr} /KD-ĐMX/BBTL`,
      refContractHtml: noClean
        ? `Căn cứ Hợp đồng số <strong>${escapeHtml(noClean)}</strong>-<strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/HĐMB`
        : `Căn cứ Hợp đồng số &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>${escapeHtml(yearStr)}</strong> /KD-ĐMX/HĐMB`,
      refContractText: noClean
        ? `Căn cứ Hợp đồng số ${noClean}-${yearStr} /KD-ĐMX/HĐMB`
        : `Căn cứ Hợp đồng số           ${yearStr} /KD-ĐMX/HĐMB`,
      dateHtml: `Hôm nay ngày ${dayClean ? `<strong>${escapeHtml(dayClean)}</strong>` : '.....'} tháng ${monthClean ? `<strong>${escapeHtml(monthClean)}</strong>` : '.....'} năm <strong>${escapeHtml(yearStr)}</strong>`,
      dateText: `Hôm nay ngày ${dayClean || '.....'} tháng ${monthClean || '.....'} năm ${yearStr}`,
      buyerName: String(s.buyerName || '').trim().toUpperCase(),
      buyerAddr: String(s.buyerAddr || '').trim(),
      buyerTax: String(s.buyerTax || '').trim(),
      buyerRepName: formatHopDongTitleCase(s.buyerRepName),
      buyerRepRole: String(s.buyerRepRole || '').trim(),
      seller: getHopDongSellerInfo(s),
      sellerRepShort: getHopDongSellerInfo(s).repNameShort,
      sellerRoleShort: getHopDongSellerInfo(s).repRoleShort,
      products: getHopDongFilledProductRows(s)
    };
  }

  function buildBbntFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `BBNT_${slug}` : 'BBNT';
  }

  function buildBbntDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `BBNT_${cleaned}.docx` : 'BBNT.docx';
  }

  function buildBbntInnerHtml(st, isPrint) {
    const d = getBbntDerivedValues(st);
    const showVal = (val, ph, syncKey, multiline) => {
      const hasVal = isTthhValueFilled(val);
      const rendered = hasVal
        ? (multiline ? escapeTthhMultiline(val) : escapeHtml(val))
        : (isPrint ? '&nbsp;' : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`);
      return isPrint ? rendered : `<span data-bbnt-sync="${syncKey}">${rendered}</span>`;
    };

    const prodList = d.products.length ? d.products : [{ stt: isPrint ? '' : '01', desc: '', qty: '' }];
    const prodRowsHtml = prodList.map((p, idx) => {
      const sttCell = isTthhValueFilled(p.stt) ? escapeHtml(p.stt) : '&nbsp;';
      const descCell = isTthhValueFilled(p.desc)
        ? escapeTthhMultiline(p.desc)
        : (isPrint ? '&nbsp;' : (idx === 0 ? '<span class="hd-sig-sync-placeholder">(Tự đồng bộ sản phẩm từ mục Điều 1.1 Hợp Đồng)</span>' : '&nbsp;'));
      const qtyCell = isTthhValueFilled(p.qty) ? escapeHtml(p.qty) : '&nbsp;';
      return `
        <tr>
          <td class="bbnt-col-stt">${sttCell}</td>
          <td class="bbnt-col-desc">${descCell}</td>
          <td class="bbnt-col-qty">${qtyCell}</td>
        </tr>`;
    }).join('');

    return `
      <div class="hd-page-body">
        <div class="bbnt-title">BIÊN BẢN NGHIỆM THU, GIAO NHẬN HÀNG HÓA</div>
        <div class="bbnt-doc-no"${isPrint ? '' : ' data-bbnt-sync="docNo"'}>${d.docNoHtml}</div>

        <ul class="bbnt-meta-list">
          <li><span>-</span><span${isPrint ? '' : ' data-bbnt-sync="refContract"'}>${d.refContractHtml}</span></li>
          <li><span>-</span><span class="bbnt-meta-date"${isPrint ? '' : ' data-bbnt-sync="dateLine"'}>${d.dateHtml}</span></li>
        </ul>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN MUA (BÊN A)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', 'buyerName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Địa chỉ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', 'buyerAddr', true)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerTax, '(Đồng bộ Mã số thuế)', 'buyerTax', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepName, '(Đồng bộ Đại diện bởi)', 'buyerRepName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepRole, '(Đồng bộ Chức vụ)', 'buyerRepRole', false)}</td>
            </tr>
          </tbody>
        </table>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN BÁN (BÊN B)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(String(d.seller.name || '').toUpperCase())}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Trụ sở đăng ký</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeTthhMultiline(d.seller.addr)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Siêu thị bán hàng</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeTthhMultiline(d.seller.office)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(d.seller.tax)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRoleShort)}</td>
            </tr>
          </tbody>
        </table>

        <p class="bbnt-intro-p">Tiến hành bàn giao hàng hóa, sản phẩm/Dịch vụ như sau : Bên B giao cho bên A</p>

        <table class="bbnt-prod-table">
          <colgroup>
            <col style="width: 11%;">
            <col style="width: 73%;">
            <col style="width: 16%;">
          </colgroup>
          <thead>
            <tr>
              <th>STT</th>
              <th>Mô Tả Hàng Hóa</th>
              <th>Số Lượng</th>
            </tr>
          </thead>
          <tbody>
            ${prodRowsHtml}
          </tbody>
        </table>

        <p class="bbnt-confirm-p">Hai bên xác nhận số hàng hóa, sản phẩm trên đã được giao nhận đầy đủ và đúng theo yêu cầu và sẽ lập biên bản thanh lý hợp đồng này sau khi biên bản giao nhận được lập.</p>
        <p class="bbnt-confirm-p">Biên bản được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.</p>

        <table class="bbnt-sig-table">
          <tbody>
            <tr>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN A</td>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN B</td>
            </tr>
            <tr>
              <td class="bbnt-sig-space"></td>
              <td class="bbnt-sig-space"></td>
            </tr>
            <tr>
              <td class="bbnt-sig-name">${showVal(d.buyerRepName, '(Đồng bộ Đại diện Bên A)', 'sigBuyerRep', false)}</td>
              <td class="bbnt-sig-name">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  function buildBbntEditorHtml(st) {
    return `
      <div class="hd-page-shell" data-hd-page-shell="bbnt">
        <div class="hd-page-badge">Biên Bản Nghiệm Thu, Giao Nhận Hàng Hóa (1 trang — tự đồng bộ với Hợp Đồng)</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page bbnt-a4-page" data-hd-page="bbnt">
            ${buildBbntInnerHtml(st, false)}
          </div>
        </div>
      </div>`;
  }

  function buildBbntPrintHtml(st) {
    return `<div class="hd-a4-page bbnt-a4-page" data-hd-print-page="bbnt">${buildBbntInnerHtml(st, true)}</div>`;
  }

  function buildBbntDocxUint8Array(st) {
    const d = getBbntDerivedValues(st);
    const prodList = d.products.length ? d.products : [{ stt: '', desc: '', qty: '' }];

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 22;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      const before = typeof o.before === 'number' ? o.before : 0;
      const after = typeof o.after === 'number' ? o.after : 60;
      const line = typeof o.line === 'number' ? o.line : 276;
      pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('', { after: 0 })}</w:tc>`;
    };

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const tblBordersSolid = `
      <w:tblBorders>
        <w:top w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="8" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="8" w:space="0" w:color="000000"/>
      </w:tblBorders>`;

    const infoRow = (label, value, opts) => {
      const o = opts || {};
      const lblP = wPara(wRun(label, { sz: 22, b: true, u: !!o.uLabel }), { before: 0, after: 0, line: 260 });
      const colP = wPara(wRun(':', { sz: 22 }), { before: 0, after: 0, line: 260, jc: 'center' });
      const valP = wPara(wRun(value || '', { sz: 22, b: !!o.bVal }), { before: 0, after: 0, line: 260 });
      return `<w:tr>${wCell(lblP, 2380)}${wCell(colP, 300)}${wCell(valP, 7286)}</w:tr>`;
    };

    const buyerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN MUA (BÊN A)', d.buyerName, { uLabel: true, bVal: true })}
        ${infoRow('Địa chỉ', d.buyerAddr, { bVal: true })}
        ${infoRow('Mã số thuế', d.buyerTax, { bVal: true })}
        ${infoRow('Đại diện bởi', d.buyerRepName, { bVal: true })}
        ${infoRow('Chức Vụ', d.buyerRepRole, { bVal: true })}
      </w:tbl>`;

    const sellerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN BÁN (BÊN B)', String(d.seller.name || '').toUpperCase(), { uLabel: true, bVal: true })}
        ${infoRow('Trụ sở đăng ký', d.seller.addr)}
        ${infoRow('Siêu thị bán hàng', d.seller.office)}
        ${infoRow('Mã số thuế', d.seller.tax)}
        ${infoRow('Đại diện bởi', d.sellerRepShort, { bVal: true })}
        ${infoRow('Chức Vụ', d.sellerRoleShort, { bVal: true })}
      </w:tbl>`;

    const prodRowsXml = prodList.map(p => (
      `<w:tr><w:trPr><w:trHeight w:val="380" w:hRule="atLeast"/></w:trPr>` +
      wCell(wPara(wRun(p.stt || '', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1100, { vAlign: 'center' }) +
      wCell(wPara(wRun(p.desc || '', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'left' }), 7266, { vAlign: 'center' }) +
      wCell(wPara(wRun(p.qty || '', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1600, { vAlign: 'center' }) +
      '</w:tr>'
    )).join('');

    const prodTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersSolid}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="75" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="75" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="1100"/><w:gridCol w:w="7266"/><w:gridCol w:w="1600"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(wRun('STT', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1100, { vAlign: 'center' })}
          ${wCell(wPara(wRun('Mô Tả Hàng Hóa', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 7266, { vAlign: 'center' })}
          ${wCell(wPara(wRun('Số Lượng', { sz: 22, b: true }), { before: 0, after: 0, line: 260, jc: 'center' }), 1600, { vAlign: 'center' })}
        </w:tr>
        ${prodRowsXml}
      </w:tbl>`;

    const sigTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="4983"/><w:gridCol w:w="4983"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN A', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN B', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
        <w:tr>
          <w:trPr><w:trHeight w:val="1850" w:hRule="atLeast"/></w:trPr>
          ${wCell(wPara('', { after: 0 }), 4983)}
          ${wCell(wPara('', { after: 0 }), 4983)}
        </w:tr>
        <w:tr>
          ${wCell(wPara(wRun(d.buyerRepName || '', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun(d.sellerRepShort, { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
      </w:tbl>`;

    const docNoRuns = d.noClean
      ? [wRun('Số: ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun(' - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })]
      : [wRun('Số:         - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })];
    const refContractRuns = d.noClean
      ? [wRun('-    Căn cứ Hợp đồng số ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun('-', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })]
      : [wRun('-    Căn cứ Hợp đồng số           ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })];
    const dateLineRuns = [
      wRun('-    ', { sz: 22 }),
      wRun('Hôm nay ngày ', { sz: 22, i: true }),
      wRun(d.dayClean || '.....', { sz: 22, i: true, b: !!d.dayClean }),
      wRun(' tháng ', { sz: 22, i: true }),
      wRun(d.monthClean || '.....', { sz: 22, i: true, b: !!d.monthClean }),
      wRun(' năm ', { sz: 22, i: true }),
      wRun(d.yearStr, { sz: 22, i: true, b: true })
    ];

    const bodyParts = [
      wPara(wRun('BIÊN BẢN NGHIỆM THU, GIAO NHẬN HÀNG HÓA', { sz: 27, b: true }), { before: 0, after: 45, line: 260, jc: 'center' }),
      wPara(docNoRuns, { before: 0, after: 220, line: 260, jc: 'center' }),
      wPara(refContractRuns, { before: 0, after: 55, left: 420 }),
      wPara(dateLineRuns, { before: 0, after: 180, left: 420 }),
      buyerTbl,
      wPara('', { before: 0, after: 100, line: 120 }),
      sellerTbl,
      wPara(wRun('Tiến hành bàn giao hàng hóa, sản phẩm/Dịch vụ như sau : Bên B giao cho bên A', { sz: 22 }), { before: 120, after: 130 }),
      prodTbl,
      wPara(wRun('Hai bên xác nhận số hàng hóa, sản phẩm trên đã được giao nhận đầy đủ và đúng theo yêu cầu và sẽ lập biên bản thanh lý hợp đồng này sau khi biên bản giao nhận được lập.', { sz: 22 }), { before: 160, after: 100, jc: 'both' }),
      wPara(wRun('Biên bản được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.', { sz: 22 }), { before: 0, after: 260 }),
      sigTbl
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1020" w:right="970" w:bottom="900" w:left="970" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    return buildStoreZipBytes([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  }

  function getBbtlDerivedValues(st) {
    const s = st || hdState;
    const base = getBbntDerivedValues(s);
    const sum = computeHopDongSummary(s);
    const dayClean = String(s.signDay || '').trim();
    const monthClean = String(s.signMonth || '').trim();
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const handOverDate = (dayClean && monthClean) ? `${dayClean}/${monthClean}/${yearStr}` : '';
    const totalMoneyText = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';
    return Object.assign({}, base, {
      handOverDate,
      totalMoneyText
    });
  }

  function buildBbtlFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `BBTL_${slug}` : 'BBTL';
  }

  function buildBbtlDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `BBTL_${cleaned}.docx` : 'BBTL.docx';
  }

  function buildBbtlInnerHtml(st, isPrint) {
    const d = getBbtlDerivedValues(st);
    const showVal = (val, ph, syncKey, multiline) => {
      const hasVal = isTthhValueFilled(val);
      const rendered = hasVal
        ? (multiline ? escapeTthhMultiline(val) : escapeHtml(val))
        : (isPrint ? '&nbsp;' : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`);
      return isPrint ? rendered : `<span data-bbnt-sync="${syncKey}">${rendered}</span>`;
    };
    const handOverSpan = isPrint
      ? (d.handOverDate ? ` <strong>${escapeHtml(d.handOverDate)}</strong>` : '')
      : ` <strong data-bbnt-sync="handOverDate">${d.handOverDate ? escapeHtml(d.handOverDate) : ''}</strong>`;
    const totalValHtml = showVal(d.totalMoneyText, '(Đồng bộ Tổng tiền từ Hợp Đồng)', 'totalMoney', false);

    return `
      <div class="hd-page-body">
        <div class="bbnt-title">BIÊN BẢN THANH LÝ HỢP ĐỒNG</div>
        <div class="bbnt-doc-no"${isPrint ? '' : ' data-bbnt-sync="docNo"'}>${d.docNoHtml}</div>

        <ul class="bbnt-meta-list">
          <li><span>-</span><span${isPrint ? '' : ' data-bbnt-sync="refContract"'}>${d.refContractHtml}</span></li>
          <li><span>-</span><span>Căn cứ Biên bản giao nhận hàng hóa, sản phẩm/dịch vụ ngày:${handOverSpan}</span></li>
          <li><span>-</span><span class="bbnt-meta-date"${isPrint ? '' : ' data-bbnt-sync="dateLine"'}>${d.dateHtml}</span></li>
        </ul>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN MUA (BÊN A)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', 'buyerName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Trụ sở đăng ký</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', 'buyerAddr', true)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerTax, '(Đồng bộ Mã số thuế)', 'buyerTax', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepName, '(Đồng bộ Đại diện bởi)', 'buyerRepName', false)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${showVal(d.buyerRepRole, '(Đồng bộ Chức vụ)', 'buyerRepRole', false)}</td>
            </tr>
          </tbody>
        </table>

        <table class="bbnt-info-table">
          <colgroup>
            <col style="width: 24%;">
            <col style="width: 3%;">
            <col style="width: 73%;">
          </colgroup>
          <tbody>
            <tr>
              <td class="bbnt-info-lbl"><u>BÊN BÁN (BÊN B)</u></td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(String(d.seller.name || '').toUpperCase())}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Trụ sở đăng ký</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeTthhMultiline(d.seller.addr)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Siêu thị bán hàng</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeTthhMultiline(d.seller.office)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Mã số thuế</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val">${escapeHtml(d.seller.tax)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Đại diện bởi</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
            <tr>
              <td class="bbnt-info-lbl">Chức Vụ</td>
              <td class="bbnt-info-colon">:</td>
              <td class="bbnt-info-val is-bold">${escapeHtml(d.sellerRoleShort)}</td>
            </tr>
          </tbody>
        </table>

        <p class="bbtl-intro-p">Hai bên thống nhất thỏa thuận nội dung thanh lý hợp đồng như sau:</p>

        <p class="bbtl-art-p"><strong>Điều 1:</strong> Nội dung giao dịch</p>
        <ul class="bbtl-sub-list">
          <li><span class="bbtl-sub-num">1.1</span><span>Chất lượng và Quy cách hàng hóa, sản phẩm : đảm bảo đạt yêu cầu</span></li>
          <li><span class="bbtl-sub-num">1.2</span><span>Bên A đã nhận hóa đơn do bên B xuất theo quy định</span></li>
        </ul>

        <p class="bbtl-art-p"><strong>Điều 2:</strong> Giá trị thanh lý :</p>
        <ul class="bbtl-sub-list">
          <li><span class="bbtl-sub-num">2.1</span><span>Tổng giá trị thanh lý : <strong class="bbtl-money-val">${totalValHtml}</strong></span></li>
          <li><span class="bbtl-sub-num">2.2</span><span>Thời gian thanh toán : Trước khi bên B giao hàng</span></li>
        </ul>

        <p class="bbnt-confirm-p">Thanh lý hợp đồng này được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.</p>

        <table class="bbnt-sig-table">
          <tbody>
            <tr>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN A</td>
              <td class="bbnt-sig-head">ĐẠI DIỆN BÊN B</td>
            </tr>
            <tr>
              <td class="bbnt-sig-space"></td>
              <td class="bbnt-sig-space"></td>
            </tr>
            <tr>
              <td class="bbnt-sig-name">${showVal(d.buyerRepName, '(Đồng bộ Đại diện Bên A)', 'sigBuyerRep', false)}</td>
              <td class="bbnt-sig-name">${escapeHtml(d.sellerRepShort)}</td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  function buildBbtlEditorHtml(st) {
    return `
      <div class="hd-page-shell" data-hd-page-shell="bbtl">
        <div class="hd-page-badge">Biên Bản Thanh Lý Hợp Đồng (1 trang — tự đồng bộ với Hợp Đồng)</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page bbnt-a4-page" data-hd-page="bbtl">
            ${buildBbtlInnerHtml(st, false)}
          </div>
        </div>
      </div>`;
  }

  function buildBbtlPrintHtml(st) {
    return `<div class="hd-a4-page bbnt-a4-page" data-hd-print-page="bbtl">${buildBbtlInnerHtml(st, true)}</div>`;
  }

  function buildBbtlDocxUint8Array(st) {
    const d = getBbtlDerivedValues(st);

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 22;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      const before = typeof o.before === 'number' ? o.before : 0;
      const after = typeof o.after === 'number' ? o.after : 60;
      const line = typeof o.line === 'number' ? o.line : 276;
      pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('', { after: 0 })}</w:tc>`;
    };

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const infoRow = (label, value, opts) => {
      const o = opts || {};
      const lblP = wPara(wRun(label, { sz: 22, b: true, u: !!o.uLabel }), { before: 0, after: 0, line: 260 });
      const colP = wPara(wRun(':', { sz: 22 }), { before: 0, after: 0, line: 260, jc: 'center' });
      const valP = wPara(wRun(value || '', { sz: 22, b: !!o.bVal }), { before: 0, after: 0, line: 260 });
      return `<w:tr>${wCell(lblP, 2380)}${wCell(colP, 300)}${wCell(valP, 7286)}</w:tr>`;
    };

    const buyerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN MUA (BÊN A)', d.buyerName, { uLabel: true, bVal: true })}
        ${infoRow('Trụ sở đăng ký', d.buyerAddr, { bVal: true })}
        ${infoRow('Mã số thuế', d.buyerTax, { bVal: true })}
        ${infoRow('Đại diện bởi', d.buyerRepName, { bVal: true })}
        ${infoRow('Chức Vụ', d.buyerRepRole, { bVal: true })}
      </w:tbl>`;

    const sellerTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2380"/><w:gridCol w:w="300"/><w:gridCol w:w="7286"/></w:tblGrid>
        ${infoRow('BÊN BÁN (BÊN B)', String(d.seller.name || '').toUpperCase(), { uLabel: true, bVal: true })}
        ${infoRow('Trụ sở đăng ký', d.seller.addr)}
        ${infoRow('Siêu thị bán hàng', d.seller.office)}
        ${infoRow('Mã số thuế', d.seller.tax)}
        ${infoRow('Đại diện bởi', d.sellerRepShort, { bVal: true })}
        ${infoRow('Chức Vụ', d.sellerRoleShort, { bVal: true })}
      </w:tbl>`;

    const sigTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="9966" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="4983"/><w:gridCol w:w="4983"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN A', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun('ĐẠI DIỆN BÊN B', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
        <w:tr>
          <w:trPr><w:trHeight w:val="1850" w:hRule="atLeast"/></w:trPr>
          ${wCell(wPara('', { after: 0 }), 4983)}
          ${wCell(wPara('', { after: 0 }), 4983)}
        </w:tr>
        <w:tr>
          ${wCell(wPara(wRun(d.buyerRepName || '', { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
          ${wCell(wPara(wRun(d.sellerRepShort, { sz: 22, b: true }), { before: 0, after: 0, jc: 'center' }), 4983)}
        </w:tr>
      </w:tbl>`;

    const docNoRuns = d.noClean
      ? [wRun('Số: ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun(' - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })]
      : [wRun('Số:         - ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/BBTL', { sz: 22 })];
    const refContractRuns = d.noClean
      ? [wRun('-    Căn cứ Hợp đồng số ', { sz: 22 }), wRun(d.noClean, { sz: 22, b: true }), wRun('-', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })]
      : [wRun('-    Căn cứ Hợp đồng số           ', { sz: 22 }), wRun(d.yearStr, { sz: 22, b: true }), wRun(' /KD-ĐMX/HĐMB', { sz: 22 })];
    const handOverRuns = d.handOverDate
      ? [wRun('-    Căn cứ Biên bản giao nhận hàng hóa, sản phẩm/dịch vụ ngày: ', { sz: 22 }), wRun(d.handOverDate, { sz: 22, b: true })]
      : [wRun('-    Căn cứ Biên bản giao nhận hàng hóa, sản phẩm/dịch vụ ngày:', { sz: 22 })];
    const dateLineRuns = [
      wRun('-    ', { sz: 22 }),
      wRun('Hôm nay ngày ', { sz: 22, i: true }),
      wRun(d.dayClean || '.....', { sz: 22, i: true, b: !!d.dayClean }),
      wRun(' tháng ', { sz: 22, i: true }),
      wRun(d.monthClean || '.....', { sz: 22, i: true, b: !!d.monthClean }),
      wRun(' năm ', { sz: 22, i: true }),
      wRun(d.yearStr, { sz: 22, i: true, b: true })
    ];

    const bodyParts = [
      wPara(wRun('BIÊN BẢN THANH LÝ HỢP ĐỒNG', { sz: 27, b: true }), { before: 0, after: 45, line: 260, jc: 'center' }),
      wPara(docNoRuns, { before: 0, after: 220, line: 260, jc: 'center' }),
      wPara(refContractRuns, { before: 0, after: 55, left: 420 }),
      wPara(handOverRuns, { before: 0, after: 55, left: 420 }),
      wPara(dateLineRuns, { before: 0, after: 180, left: 420 }),
      buyerTbl,
      wPara('', { before: 0, after: 100, line: 120 }),
      sellerTbl,
      wPara(wRun('Hai bên thống nhất thỏa thuận nội dung thanh lý hợp đồng như sau:', { sz: 22 }), { before: 140, after: 90, left: 400 }),
      wPara([wRun('Điều 1:', { sz: 22, b: true }), wRun(' Nội dung giao dịch', { sz: 22 })], { before: 40, after: 60 }),
      wPara(wRun('1.1       Chất lượng và Quy cách hàng hóa, sản phẩm : đảm bảo đạt yêu cầu', { sz: 22 }), { before: 0, after: 45, left: 320 }),
      wPara(wRun('1.2       Bên A đã nhận hóa đơn do bên B xuất theo quy định', { sz: 22 }), { before: 0, after: 110, left: 320 }),
      wPara([wRun('Điều 2:', { sz: 22, b: true }), wRun(' Giá trị thanh lý :', { sz: 22 })], { before: 40, after: 60 }),
      wPara([wRun('2.1       Tổng giá trị thanh lý : ', { sz: 22 }), wRun(d.totalMoneyText || '', { sz: 22, b: true, color: 'DC2626' })], { before: 0, after: 45, left: 320 }),
      wPara(wRun('2.2       Thời gian thanh toán : Trước khi bên B giao hàng', { sz: 22 }), { before: 0, after: 120, left: 320 }),
      wPara(wRun('Thanh lý hợp đồng này được làm thành 2 bản, có giá trị như nhau. Mỗi bên giữ 1 bản.', { sz: 22 }), { before: 0, after: 280 }),
      sigTbl
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1020" w:right="970" w:bottom="900" w:left="970" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    return buildStoreZipBytes([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  }

  let tgddLogoDataUrl = '';
  let tgddLogoPngBytes = null;

  async function ensureTgddLogoAssets() {
    if (tgddLogoDataUrl && tgddLogoPngBytes) {
      return { dataUrl: tgddLogoDataUrl, pngBytes: tgddLogoPngBytes };
    }
    try {
      const resp = await fetch('assets/tgdd-logo-color.png?v=20261223_v1');
      if (resp && resp.ok) {
        const buf = await resp.arrayBuffer();
        tgddLogoPngBytes = new Uint8Array(buf);
        const blob = new Blob([tgddLogoPngBytes], { type: 'image/png' });
        tgddLogoDataUrl = await new Promise((resolve) => {
          const fr = new FileReader();
          fr.onload = () => resolve(typeof fr.result === 'string' ? fr.result : 'assets/tgdd-logo-color.png');
          fr.onerror = () => resolve('assets/tgdd-logo-color.png');
          fr.readAsDataURL(blob);
        });
      }
    } catch (e) { }
    return {
      dataUrl: tgddLogoDataUrl || 'assets/tgdd-logo-color.png',
      pngBytes: tgddLogoPngBytes
    };
  }

  function getTycttDerivedValues(st) {
    const s = st || hdState;
    const base = getBbtlDerivedValues(s);
    const sum = computeHopDongSummary(s);
    const now = new Date();
    const dayStr = String(s.signDay || '').trim() || String(now.getDate()).padStart(2, '0');
    const monthStr = String(s.signMonth || '').trim() || String(now.getMonth() + 1).padStart(2, '0');
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const rawWords = isTthhValueFilled(s.amountWordsOverride) ? String(s.amountWordsOverride).trim() : (sum.words || '');
    const wordsWithDot = rawWords ? (rawWords.endsWith('.') ? rawWords : `${rawWords}.`) : '';
    return Object.assign({}, base, {
      dayStr,
      monthStr,
      letterDateHtml: `Cà Mau, ngày &nbsp;<span class="tyctt-red">${escapeHtml(dayStr)}</span> &nbsp;tháng &nbsp;<span class="tyctt-red">${escapeHtml(monthStr)}</span> &nbsp;&nbsp;năm <span class="tyctt-red">${escapeHtml(yearStr)}</span>`,
      letterDateText: `Cà Mau, ngày  ${dayStr}  tháng  ${monthStr}   năm ${yearStr}`,
      yearStr,
      wordsWithDot,
      payDeadlineDay: String(s.payDeadlineDay || '').trim(),
      payDeadlineMonth: String(s.payDeadlineMonth || '').trim()
    });
  }

  function buildTycttFileBaseName(st) {
    const s = st || hdState;
    const raw = String(s.buyerName || '').trim();
    const slug = raw
      ? raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[đĐ]/g, 'D')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 60)
      : '';
    return slug ? `TYCTT_${slug}` : 'TYCTT';
  }

  function buildTycttDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `TYCTT_${cleaned}.docx` : 'TYCTT.docx';
  }

  function buildTycttInnerHtml(st, isPrint, logoSrcOverride) {
    const d = getTycttDerivedValues(st);
    const logoSrc = logoSrcOverride || tgddLogoDataUrl || 'assets/tgdd-logo-color.png';
    const showVal = (val, ph, syncKey, multiline) => {
      const hasVal = isTthhValueFilled(val);
      const rendered = hasVal
        ? (multiline ? escapeTthhMultiline(val) : escapeHtml(val))
        : (isPrint ? '' : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`);
      return isPrint ? rendered : `<span data-bbnt-sync="${syncKey}">${rendered}</span>`;
    };
    const fCls = (v) => (isTthhValueFilled(v) ? ' is-filled' : '');
    const deadlineHtml = isPrint
      ? `<strong class="tyctt-red">${d.payDeadlineDay ? escapeHtml(d.payDeadlineDay) : '&nbsp;&nbsp;&nbsp;&nbsp;'} / ${d.payDeadlineMonth ? escapeHtml(d.payDeadlineMonth) : '&nbsp;&nbsp;&nbsp;&nbsp;'}/${escapeHtml(d.yearStr)}</strong>`
      : `<input type="text" class="hd-inline-input tyctt-deadline-inp${fCls(d.payDeadlineDay)}" data-hd-doc-field="payDeadlineDay" value="${escapeHtml(d.payDeadlineDay)}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Ngày hạn thanh toán"><strong class="tyctt-red"> / </strong><input type="text" class="hd-inline-input tyctt-deadline-inp${fCls(d.payDeadlineMonth)}" data-hd-doc-field="payDeadlineMonth" value="${escapeHtml(d.payDeadlineMonth)}" placeholder="__" maxlength="2" autocomplete="off" aria-label="Tháng hạn thanh toán"><strong class="tyctt-red">/<span data-bbnt-sync="tycttYear">${escapeHtml(d.yearStr)}</span></strong>`;

    return `
      <div class="hd-page-body">
        <table class="tyctt-hdr-table">
          <colgroup>
            <col style="width: 36%;">
            <col style="width: 11%;">
            <col style="width: 53%;">
          </colgroup>
          <tbody>
            <tr>
              <td rowspan="3" class="tyctt-logo-cell">
                <img class="tyctt-logo-img" src="${logoSrc}" alt="thegioididong.com">
              </td>
              <td colspan="2" class="tyctt-co-name">${escapeHtml(String(d.seller.name || '').toUpperCase())}</td>
            </tr>
            <tr>
              <td class="tyctt-hdr-lbl">Địa chỉ</td>
              <td class="tyctt-hdr-addr">${d.seller.tycttAddrHtml}</td>
            </tr>
            <tr>
              <td class="tyctt-hdr-lbl">Tel</td>
              <td class="tyctt-hdr-tel">${d.seller.tycttTelHtml}</td>
            </tr>
          </tbody>
        </table>

        <div class="tyctt-date-right"${isPrint ? '' : ' data-bbnt-sync="tycttDate"'}>${d.letterDateHtml}</div>
        <div class="tyctt-title">THƯ YÊU CẦU THANH TOÁN</div>

        <p class="tyctt-recip-p"><strong><u>Kính gởi:</u></strong> &nbsp;<strong class="tyctt-red">${showVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', 'buyerName', false)}</strong></p>
        <p class="tyctt-recip-p">Địa chỉ: <strong class="tyctt-red">${showVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', 'buyerAddr', true)}</strong></p>
        <p class="tyctt-recip-p">Mã số thuế: <strong class="tyctt-red">${showVal(d.buyerTax, '(Đồng bộ Mã số thuế)', 'buyerTax', false)}</strong></p>

        <p class="tyctt-amount-p">Quý Công ty vui lòng thanh toán số tiền: <span class="tyctt-red">${showVal(d.totalMoneyText, '(Đồng bộ Tổng tiền từ Hợp Đồng)', 'totalMoney', false)}</span></p>
        <p class="tyctt-words-p">Bằng chữ: <span class="tyctt-red">${showVal(d.wordsWithDot, '(Đồng bộ Tổng giá bằng chữ)', 'tycttWords', false)}</span></p>

        <p class="tyctt-bank-intro">Bằng hình thức chuyển khoản theo thông tin sau :</p>
        <ul class="tyctt-bank-list">
          <li><span class="tyctt-chk">&#10003;</span><span><span class="tyctt-bank-lbl">Chủ tài khoản</span> : <strong>${escapeHtml(d.seller.sigCompany)}</strong></span></li>
          <li><span class="tyctt-chk">&#10003;</span><span><span class="tyctt-bank-lbl">Số tài khoản</span> : <strong>${escapeHtml(d.seller.account)}</strong></span></li>
          <li><span class="tyctt-chk">&#10003;</span><span><span class="tyctt-bank-lbl">Tại ngân hàng</span> : <strong>${escapeHtml(d.seller.bankShort)}</strong></span></li>
          <li><span class="tyctt-chk">&#10003;</span><span>Địa chỉ ngân hàng : ${escapeHtml(d.seller.bankAddr)}</span></li>
          <li><span class="tyctt-chk">&#10003;</span><span><span class="tyctt-bank-lbl">Swiffcode</span> : BFTVVNVX</span></li>
        </ul>

        <p class="tyctt-deadline-p">Quý công ty vui lòng thanh toán trước ngày &nbsp;${deadlineHtml} để chúng tôi giao hàng</p>
        <p class="tyctt-closing-p">Trân trọng !</p>
        <p class="tyctt-sig-company">${escapeHtml(String(d.seller.name || '').toUpperCase())}</p>
      </div>`;
  }

  function buildTycttEditorHtml(st) {
    return `
      <div class="hd-page-shell" data-hd-page-shell="tyctt">
        <div class="hd-page-badge">Thư Yêu Cầu Thanh Toán (1 trang — tự đồng bộ với Hợp Đồng)</div>
        <div class="hd-a4-scale-wrap">
          <div class="hd-a4-page tyctt-a4-page" data-hd-page="tyctt">
            ${buildTycttInnerHtml(st, false)}
          </div>
        </div>
      </div>`;
  }

  function buildTycttPrintHtml(st, logoSrcOverride) {
    return `<div class="hd-a4-page tyctt-a4-page" data-hd-print-page="tyctt">${buildTycttInnerHtml(st, true, logoSrcOverride)}</div>`;
  }

  function buildTycttDocxUint8Array(st, logoBytesOverride) {
    const d = getTycttDerivedValues(st);
    const pngBytes = logoBytesOverride instanceof Uint8Array ? logoBytesOverride : tgddLogoPngBytes;
    const hasLogo = !!(pngBytes && pngBytes.length > 0);
    const RED = 'DC2626';

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 22;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      const before = typeof o.before === 'number' ? o.before : 0;
      const after = typeof o.after === 'number' ? o.after : 60;
      const line = typeof o.line === 'number' ? o.line : 276;
      pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p><w:pPr>${pPr}</w:pPr>${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      if (o.gridSpan && o.gridSpan > 1) tcPr += `<w:gridSpan w:val="${o.gridSpan}"/>`;
      if (o.vMerge) tcPr += o.vMerge === 'restart' ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>';
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('', { after: 0 })}</w:tc>`;
    };

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const logoRunXml = hasLogo ? `
      <w:r>
        <w:drawing>
          <wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
            <wp:extent cx="2232000" cy="640800"/>
            <wp:docPr id="1" name="TGDD Logo"/>
            <wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>
            <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
              <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">
                <pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
                  <pic:nvPicPr><pic:cNvPr id="0" name="tgdd-logo-color.png"/><pic:cNvPicPr/></pic:nvPicPr>
                  <pic:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
                  <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2232000" cy="640800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
                </pic:pic>
              </a:graphicData>
            </a:graphic>
          </wp:inline>
        </w:drawing>
      </w:r>` : wRun('thegioididong.com', { sz: 26, b: true });

    const hdrTbl = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10086" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="70" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="3620"/><w:gridCol w:w="1080"/><w:gridCol w:w="5386"/></w:tblGrid>
        <w:tr>
          ${wCell(wPara(logoRunXml, { before: 0, after: 0, line: 240 }), 3620, { vMerge: 'restart' })}
          ${wCell(wPara(wRun(String(d.seller.name || '').toUpperCase(), { sz: 20, b: true }), { before: 0, after: 0, line: 245 }), 6466, { gridSpan: 2 })}
        </w:tr>
        <w:tr>
          ${wCell(wPara('', { after: 0 }), 3620, { vMerge: 'continue' })}
          ${wCell(wPara(wRun('Địa chỉ', { sz: 20 }), { before: 0, after: 0, line: 250 }), 1080)}
          ${wCell(wPara(wRun(d.seller.tycttAddrText, { sz: 20, b: true }), { before: 0, after: 0, line: 255, jc: 'center' }), 5386)}
        </w:tr>
        <w:tr>
          ${wCell(wPara('', { after: 0 }), 3620, { vMerge: 'continue' })}
          ${wCell(wPara(wRun('Tel', { sz: 20 }), { before: 0, after: 0, line: 250 }), 1080)}
          ${wCell(wPara(wRun(d.seller.tycttTelText, { sz: 20 }), { before: 0, after: 0, line: 250 }), 5386)}
        </w:tr>
      </w:tbl>`;

    const dlDay = d.payDeadlineDay || '     ';
    const dlMon = d.payDeadlineMonth || '     ';

    const bodyParts = [
      hdrTbl,
      wPara([
        wRun('Cà Mau, ngày  ', { sz: 22, b: true }),
        wRun(d.dayStr, { sz: 22, b: true, color: RED }),
        wRun('  tháng  ', { sz: 22, b: true }),
        wRun(d.monthStr, { sz: 22, b: true, color: RED }),
        wRun('   năm ', { sz: 22, b: true }),
        wRun(d.yearStr, { sz: 22, b: true, color: RED })
      ], { before: 320, after: 120, jc: 'right' }),
      wPara(wRun('THƯ YÊU CẦU THANH TOÁN', { sz: 28, b: true }), { before: 0, after: 220, jc: 'center' }),
      wPara([
        wRun('Kính gởi:', { sz: 22, b: true, u: true }),
        wRun(`  ${d.buyerName || ''}`, { sz: 22, b: true, color: RED })
      ], { before: 0, after: 45 }),
      wPara([
        wRun('Địa chỉ: ', { sz: 22 }),
        wRun(d.buyerAddr || '', { sz: 22, b: true, color: RED })
      ], { before: 0, after: 45 }),
      wPara([
        wRun('Mã số thuế: ', { sz: 22 }),
        wRun(d.buyerTax || '', { sz: 22, b: true, color: RED })
      ], { before: 0, after: 220 }),
      wPara([
        wRun('Quý Công ty vui lòng thanh toán số tiền: ', { sz: 23, b: true }),
        wRun(d.totalMoneyText || '', { sz: 23, b: true, color: RED })
      ], { before: 0, after: 110 }),
      wPara([
        wRun('Bằng chữ: ', { sz: 22, b: true, u: true }),
        wRun(d.wordsWithDot || '', { sz: 22, b: true, u: true, color: RED })
      ], { before: 0, after: 320, left: 160 }),
      wPara(wRun('Bằng hình thức chuyển khoản theo thông tin sau :', { sz: 22 }), { before: 0, after: 140 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun('Chủ tài khoản  : ', { sz: 22 }),
        wRun(d.seller.sigCompany, { sz: 22, b: true })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun('Số tài khoản    : ', { sz: 22 }),
        wRun(d.seller.account, { sz: 22, b: true })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun('Tại ngân hàng  : ', { sz: 22 }),
        wRun(d.seller.bankShort, { sz: 22, b: true })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun(`Địa chỉ ngân hàng : ${d.seller.bankAddr}`, { sz: 22 })
      ], { before: 0, after: 75, left: 320 }),
      wPara([
        wRun('✓   ', { sz: 22, b: true }),
        wRun('Swiffcode        : BFTVVNVX', { sz: 22 })
      ], { before: 0, after: 220, left: 320 }),
      wPara([
        wRun('Quý công ty vui lòng thanh toán trước ngày  ', { sz: 22 }),
        wRun(`${dlDay} / ${dlMon}/${d.yearStr}`, { sz: 22, b: true, color: RED }),
        wRun(' để chúng tôi giao hàng', { sz: 22 })
      ], { before: 0, after: 180 }),
      wPara(wRun('Trân trọng !', { sz: 22 }), { before: 0, after: 320 }),
      wPara(wRun(String(d.seller.name || '').toUpperCase(), { sz: 22, b: true }), { before: 0, after: 0, left: 3600 })
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="850" w:right="910" w:bottom="900" w:left="910" w:header="425" w:footer="425" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${hasLogo ? '<Default Extension="png" ContentType="image/png"/>' : ''}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${hasLogo ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>' : ''}
</Relationships>`;

    const entries = [
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ];
    if (hasLogo) {
      entries.push({ name: 'word/media/image1.png', data: pngBytes });
    }
    return buildStoreZipBytes(entries);
  }

  function applyHopDongPreviewScale() {
    const stageEl = document.getElementById('stHdPreviewStage');
    const stackEl = document.getElementById('stHdPagesStack');
    if (!stageEl || !stackEl) return;
    const wraps = stackEl.querySelectorAll('.hd-a4-scale-wrap');
    if (!wraps.length) return;
    const availW = getDocStageInnerWidth(stageEl);
    let anyNeedsScroll = false;
    wraps.forEach(wrap => {
      const pageEl = wrap.querySelector('.hd-a4-page');
      if (!pageEl) return;
      const natW = pageEl.offsetWidth || 794;
      const natH = pageEl.offsetHeight || 1122;
      const fitScale = Math.min(1, availW / natW);
      const scale = (hdMobileZoom && fitScale < 0.88) ? Math.min(1, 0.88) : fitScale;
      const scaledW = Math.ceil(natW * scale);
      const scaledH = Math.ceil(natH * scale);
      if (scaledW > availW + 2) anyNeedsScroll = true;
      pageEl.style.transformOrigin = 'top left';
      pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
      wrap.style.width = `${scaledW}px`;
      wrap.style.height = `${scaledH}px`;
    });
    stageEl.style.justifyContent = anyNeedsScroll ? 'flex-start' : 'center';
  }

  function syncHopDongFormInputsFromState() {
    const ws = document.getElementById('hdWorkspaceRoot');
    if (!ws) return;
    ws.querySelectorAll('[data-hd-form-field]').forEach(el => {
      const key = el.dataset.hdFormField;
      if (!key || !(key in hdState)) return;
      const val = String(hdState[key] == null ? '' : hdState[key]);
      if (document.activeElement !== el && el.value !== val) {
        el.value = val;
      }
      if (el.classList && el.classList.contains('hd-buyer-field')) {
        el.classList.toggle('is-filled', isTthhValueFilled(val));
      }
    });
    ws.querySelectorAll('[data-hd-vat]').forEach(btn => {
      const v = parseInt(btn.dataset.hdVat, 10);
      btn.classList.toggle('active', v === hdState.vatRate);
    });
  }

  function updateHopDongRowControlsUi() {
    const count = Array.isArray(hdState.rows) ? hdState.rows.length : 0;
    const pill = document.getElementById('stHdRowCountPill');
    if (pill) pill.textContent = `${count} dòng`;
    const btnAdd = document.getElementById('stHdBtnAddRow');
    if (btnAdd) btnAdd.disabled = count >= HD_MAX_ROWS;
    const btnDel = document.getElementById('stHdBtnDelRow');
    if (btnDel) btnDel.disabled = count <= HD_MIN_ROWS;
  }

  function syncHopDongDocTabsUi() {
    const tabsWrap = document.getElementById('stHdDocTabs');
    if (tabsWrap) {
      tabsWrap.querySelectorAll('[data-hd-doc-tab]').forEach(btn => {
        const isActive = btn.dataset.hdDocTab === hdActiveDocTab;
        if (btn.classList) btn.classList.toggle('active', isActive);
        if (typeof btn.setAttribute === 'function') {
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
      });
    }
    const isSingle = hdActiveDocTab === 'bbnt' || hdActiveDocTab === 'bbtl' || hdActiveDocTab === 'tyctt';
    const docLabel = hdActiveDocTab === 'bbnt'
      ? 'Biên Bản Nghiệm Thu'
      : (hdActiveDocTab === 'bbtl'
        ? 'Biên Bản Thanh Lý'
        : (hdActiveDocTab === 'tyctt' ? 'Thư Yêu Cầu Thanh Toán' : 'Hợp Đồng Mua Bán'));
    const docPrefix = hdActiveDocTab === 'bbnt'
      ? 'BBNT_BÊN MUA'
      : (hdActiveDocTab === 'bbtl'
        ? 'BBTL_BÊN MUA'
        : (hdActiveDocTab === 'tyctt' ? 'TYCTT_BÊN MUA' : 'HĐMB_BÊN MUA'));
    const btnPrint = document.getElementById('stHdBtnPrint');
    if (btnPrint) {
      btnPrint.innerHTML = isSingle
        ? '<i class="fa-solid fa-print"></i> In A4 (1 trang)'
        : '<i class="fa-solid fa-print"></i> In A4 (3 trang)';
      btnPrint.title = `In trực tiếp ${docLabel} (${isSingle ? '1' : '3'} trang A4 đứng)`;
    }
    const btnDocx = document.getElementById('stHdBtnExportDocx');
    if (btnDocx) {
      btnDocx.title = 'Xuất trọn bộ 4 file Word (.docx) nén thành file .zip theo tên BÊN A';
    }
    const btnPdf = document.getElementById('stHdBtnExportPdf');
    if (btnPdf) {
      btnPdf.title = `Xuất file PDF ${docLabel} (${isSingle ? '1' : '3'} trang A4 đứng)`;
    }
  }

  function setHopDongActiveDocTab(tabName) {
    hdActiveDocTab = (tabName === 'bbnt' || tabName === 'bbtl' || tabName === 'tyctt') ? tabName : 'hopdong';
    renderHopDong2026Tab();
  }

  function renderHopDong2026Tab() {
    const stackEl = document.getElementById('stHdPagesStack');
    if (!stackEl) return;
    stackEl.innerHTML = hdActiveDocTab === 'bbnt'
      ? buildBbntEditorHtml(hdState)
      : (hdActiveDocTab === 'bbtl'
        ? buildBbtlEditorHtml(hdState)
        : (hdActiveDocTab === 'tyctt' ? buildTycttEditorHtml(hdState) : buildHopDongEditorHtml(hdState)));
    stackEl.querySelectorAll('textarea.hd-inline-textarea, textarea.hd-seller-textarea').forEach(autoResizeTthhTextarea);
    syncHopDongDocTabsUi();
    syncHopDongFormInputsFromState();
    updateHopDongRowControlsUi();
    updateHopDongSyncBannerUi();
    applyHopDongPreviewScale();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        stackEl.querySelectorAll('textarea.hd-inline-textarea, textarea.hd-seller-textarea').forEach(autoResizeTthhTextarea);
        applyHopDongPreviewScale();
      });
    }
  }

  function insertHopDongRowAt(afterIdx) {
    if (!Array.isArray(hdState.rows)) hdState.rows = [createHopDongRow('01')];
    if (hdState.rows.length >= HD_MAX_ROWS) {
      if (typeof showToast === 'function') showToast(`Tối đa ${HD_MAX_ROWS} dòng hàng hóa`, 'warning');
      return;
    }
    const idx = typeof afterIdx === 'number' && afterIdx >= 0 && afterIdx < hdState.rows.length
      ? afterIdx + 1
      : hdState.rows.length;
    const nextNum = idx + 1;
    const sttStr = nextNum < 10 ? `0${nextNum}` : String(nextNum);
    hdState.rows.splice(idx, 0, createHopDongRow(sttStr));
    saveHopDongState();
    renderHopDong2026Tab();
    const stackEl = document.getElementById('stHdPagesStack');
    if (stackEl) {
      const target = stackEl.querySelector(`[data-hd-row="${idx}"][data-hd-col="desc"]`);
      if (target && typeof target.focus === 'function') target.focus();
    }
  }

  function deleteHopDongRowAt(rowIdx) {
    if (!Array.isArray(hdState.rows) || hdState.rows.length <= HD_MIN_ROWS) {
      if (typeof showToast === 'function') showToast('Bảng hàng hóa cần tối thiểu 1 dòng', 'info');
      return;
    }
    const idx = typeof rowIdx === 'number' && rowIdx >= 0 && rowIdx < hdState.rows.length
      ? rowIdx
      : hdState.rows.length - 1;
    hdState.rows.splice(idx, 1);
    saveHopDongState();
    renderHopDong2026Tab();
  }

  async function printHopDong2026A4() {
    let logoSrc = '';
    if (hdActiveDocTab === 'tyctt') {
      const assets = await ensureTgddLogoAssets();
      logoSrc = assets.dataUrl;
    }
    const pagesHtml = hdActiveDocTab === 'bbnt'
      ? buildBbntPrintHtml(hdState)
      : (hdActiveDocTab === 'bbtl'
        ? buildBbtlPrintHtml(hdState)
        : (hdActiveDocTab === 'tyctt' ? buildTycttPrintHtml(hdState, logoSrc) : buildHopDongPrintPagesHtml(hdState)));
    const fileBase = hdActiveDocTab === 'bbnt'
      ? buildBbntFileBaseName(hdState)
      : (hdActiveDocTab === 'bbtl'
        ? buildBbtlFileBaseName(hdState)
        : (hdActiveDocTab === 'tyctt' ? buildTycttFileBaseName(hdState) : buildHopDongFileBaseName(hdState)));
    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = '210mm';
    iframe.style.height = '297mm';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>${escapeHtml(fileBase)}</title>
  <style>${buildHopDongPrintStyleCss(false)}</style>
</head>
<body>${pagesHtml}</body>
</html>`);
    doc.close();

    iframe.onload = () => {
      setTimeout(() => {
        const prevTitle = document.title;
        try { document.title = fileBase; } catch (e) { }
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          try { document.title = prevTitle; } catch (e) { }
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 2000);
      }, 120);
    };
  }

  async function exportHopDong2026Pdf() {
    if (hdExportingPdf) return;
    const jspdfLib = window.jspdf && window.jspdf.jsPDF ? window.jspdf.jsPDF : null;
    const h2c = typeof window.html2canvas === 'function' ? window.html2canvas : null;
    if (!jspdfLib || !h2c) {
      if (typeof showToast === 'function') showToast('Đang mở hộp thoại Lưu PDF trình duyệt...', 'info');
      return printHopDong2026A4();
    }

    const btnPdf = document.getElementById('stHdBtnExportPdf');
    const prevBtnHtml = btnPdf ? btnPdf.innerHTML : '';
    hdExportingPdf = true;
    if (btnPdf) {
      btnPdf.disabled = true;
      btnPdf.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang xuất PDF...';
    }

    let host = null;
    try {
      let logoSrc = '';
      if (hdActiveDocTab === 'tyctt') {
        const assets = await ensureTgddLogoAssets();
        logoSrc = assets.dataUrl;
      }
      const fileBase = hdActiveDocTab === 'bbnt'
        ? buildBbntFileBaseName(hdState)
        : (hdActiveDocTab === 'bbtl'
          ? buildBbtlFileBaseName(hdState)
          : (hdActiveDocTab === 'tyctt' ? buildTycttFileBaseName(hdState) : buildHopDongFileBaseName(hdState)));
      const fileName = `${fileBase}.pdf`;
      const pagesHtml = hdActiveDocTab === 'bbnt'
        ? buildBbntPrintHtml(hdState)
        : (hdActiveDocTab === 'bbtl'
          ? buildBbtlPrintHtml(hdState)
          : (hdActiveDocTab === 'tyctt' ? buildTycttPrintHtml(hdState, logoSrc) : buildHopDongPrintPagesHtml(hdState)));

      host = document.createElement('div');
      host.setAttribute('aria-hidden', 'true');
      host.style.position = 'fixed';
      host.style.left = '-10000px';
      host.style.top = '0';
      host.style.width = '794px';
      host.style.background = '#ffffff';
      host.style.zIndex = '-1';
      host.innerHTML = `<style>${buildHopDongPrintStyleCss(true)}</style>${pagesHtml}`;
      document.body.appendChild(host);

      const pageNodes = Array.from(host.querySelectorAll('.hd-a4-page'));
      if (!pageNodes.length) throw new Error('Missing contract pages');

      const pdf = new jspdfLib({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });
      const pageWmm = 210;
      const pageHmm = 297;
      let pdfPageCount = 0;

      for (let i = 0; i < pageNodes.length; i++) {
        const node = pageNodes[i];
        node.style.width = '794px';
        node.style.minHeight = '1122px';
        const capW = node.offsetWidth || 794;
        const capH = Math.max(1122, node.scrollHeight || node.offsetHeight || 1122);
        const canvas = await h2c(node, {
          scale: 2.2,
          width: capW,
          height: capH,
          windowWidth: capW,
          windowHeight: capH,
          backgroundColor: '#ffffff',
          useCORS: true,
          allowTaint: false,
          logging: false
        });
        const imgHmm = (canvas.height * pageWmm) / canvas.width;
        if (imgHmm <= pageHmm + 4) {
          if (pdfPageCount > 0) pdf.addPage('a4', 'portrait');
          const fitRatio = imgHmm > pageHmm ? (pageHmm / imgHmm) : 1;
          const drawW = pageWmm * fitRatio;
          const drawH = imgHmm * fitRatio;
          const drawX = (pageWmm - drawW) / 2;
          pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', drawX, 0, drawW, drawH, `hd2026_p${pdfPageCount + 1}`, 'FAST');
          pdfPageCount++;
        } else {
          const sliceHpx = Math.floor((canvas.width * pageHmm) / pageWmm);
          let offsetY = 0;
          while (offsetY < canvas.height - 4) {
            const curH = Math.min(sliceHpx, canvas.height - offsetY);
            const sliceCanvas = document.createElement('canvas');
            sliceCanvas.width = canvas.width;
            sliceCanvas.height = curH;
            const sctx = sliceCanvas.getContext('2d');
            sctx.fillStyle = '#ffffff';
            sctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            sctx.drawImage(canvas, 0, offsetY, canvas.width, curH, 0, 0, canvas.width, curH);
            if (pdfPageCount > 0) pdf.addPage('a4', 'portrait');
            const curHmm = (curH * pageWmm) / canvas.width;
            pdf.addImage(sliceCanvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pageWmm, curHmm, `hd2026_p${pdfPageCount + 1}`, 'FAST');
            offsetY += sliceHpx;
            pdfPageCount++;
          }
        }
      }

      pdf.save(fileName);
      if (typeof showToast === 'function') {
        showToast(`Đã xuất file ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không xuất được PDF trực tiếp, đang mở hộp thoại In/Lưu PDF...', 'warning');
      }
      printHopDong2026A4();
    } finally {
      if (host && host.parentNode) host.parentNode.removeChild(host);
      hdExportingPdf = false;
      if (btnPdf) {
        btnPdf.disabled = false;
        btnPdf.innerHTML = prevBtnHtml;
      }
    }
  }

  function buildHopDongDocxFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `HĐMB_${cleaned}.docx` : 'HĐMB.docx';
  }

  function encodeUtf8Bytes(str) {
    const text = String(str == null ? '' : str);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text);
    }
    const out = [];
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length) {
        const next = text.charCodeAt(++i);
        c = ((c - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
      }
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else if (c < 0x10000) {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      } else {
        out.push(
          0xf0 | (c >> 18),
          0x80 | ((c >> 12) & 0x3f),
          0x80 | ((c >> 6) & 0x3f),
          0x80 | (c & 0x3f)
        );
      }
    }
    return new Uint8Array(out);
  }

  let hdCrc32Table = null;
  function computeCrc32(bytes) {
    if (!hdCrc32Table) {
      hdCrc32Table = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
          c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        hdCrc32Table[i] = c >>> 0;
      }
    }
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = hdCrc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildStoreZipBytes(entries) {
    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    entries.forEach(entry => {
      const nameBytes = encodeUtf8Bytes(entry.name);
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : encodeUtf8Bytes(entry.data);
      const crc = computeCrc32(dataBytes);
      const size = dataBytes.length;

      const lh = new Uint8Array(30 + nameBytes.length);
      const lhv = new DataView(lh.buffer);
      lhv.setUint32(0, 0x04034b50, true);
      lhv.setUint16(4, 20, true);
      lhv.setUint16(6, 0x0800, true);
      lhv.setUint16(8, 0, true);
      lhv.setUint16(10, dosTime, true);
      lhv.setUint16(12, dosDate, true);
      lhv.setUint32(14, crc, true);
      lhv.setUint32(18, size, true);
      lhv.setUint32(22, size, true);
      lhv.setUint16(26, nameBytes.length, true);
      lhv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const chv = new DataView(ch.buffer);
      chv.setUint32(0, 0x02014b50, true);
      chv.setUint16(4, 20, true);
      chv.setUint16(6, 20, true);
      chv.setUint16(8, 0x0800, true);
      chv.setUint16(10, 0, true);
      chv.setUint16(12, dosTime, true);
      chv.setUint16(14, dosDate, true);
      chv.setUint32(16, crc, true);
      chv.setUint32(20, size, true);
      chv.setUint32(24, size, true);
      chv.setUint16(28, nameBytes.length, true);
      chv.setUint16(30, 0, true);
      chv.setUint16(32, 0, true);
      chv.setUint16(34, 0, true);
      chv.setUint16(36, 0, true);
      chv.setUint32(38, 0, true);
      chv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    });

    const centralOffset = offset;
    let centralSize = 0;
    centralParts.forEach(p => { centralSize += p.length; });

    const eocd = new Uint8Array(22);
    const eocdv = new DataView(eocd.buffer);
    eocdv.setUint32(0, 0x06054b50, true);
    eocdv.setUint16(4, 0, true);
    eocdv.setUint16(6, 0, true);
    eocdv.setUint16(8, entries.length, true);
    eocdv.setUint16(10, entries.length, true);
    eocdv.setUint32(12, centralSize, true);
    eocdv.setUint32(16, centralOffset, true);
    eocdv.setUint16(20, 0, true);

    const totalLen = centralOffset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    localParts.forEach(p => { out.set(p, pos); pos += p.length; });
    centralParts.forEach(p => { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  function escapeXmlText(val) {
    return String(val == null ? '' : val)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function buildHopDongDocxUint8Array(st) {
    const s = st || hdState;
    const sel = getHopDongSellerInfo(s);
    const rows = Array.isArray(s.rows) && s.rows.length ? s.rows : [createHopDongRow('01')];
    const sum = computeHopDongSummary(s);
    const wordsVal = isTthhValueFilled(s.amountWordsOverride) ? s.amountWordsOverride : sum.words;
    const preTaxTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
    const vatTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
    const totalTxt = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';
    const yearStr = String(s.signYear || '2026').trim() || '2026';
    const noStr = isTthhValueFilled(s.contractNo) ? s.contractNo.trim() : '____';
    const dayStr = isTthhValueFilled(s.signDay) ? s.signDay.trim() : '___';
    const monthStr = isTthhValueFilled(s.signMonth) ? s.signMonth.trim() : '___';
    const repPrint = getHopDongBuyerRepPrintText(s);
    const buyerNameUpper = String(s.buyerName || '').trim().toUpperCase();
    const buyerRepUpper = String(s.buyerRepName || '').trim().toUpperCase();
    const buyerRoleUpper = String(s.buyerRepRole || '').trim().toUpperCase();

    const wRun = (text, opts) => {
      const o = opts || {};
      const font = o.font || 'Times New Roman';
      const sz = o.sz || 21;
      let rPr = `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`;
      if (o.b) rPr += '<w:b/><w:bCs/>';
      if (o.i) rPr += '<w:i/><w:iCs/>';
      if (o.color) rPr += `<w:color w:val="${o.color}"/>`;
      rPr += `<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
      if (o.u) rPr += '<w:u w:val="single"/>';
      const lines = String(text == null ? '' : text).replace(/\r\n/g, '\n').split('\n');
      const inner = lines.map((line, idx) => (
        `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXmlText(line)}</w:t>`
      )).join('');
      return `<w:r><w:rPr>${rPr}</w:rPr>${inner}</w:r>`;
    };

    const wPara = (runs, opts) => {
      const o = opts || {};
      let pPr = '';
      if (o.keepNext) pPr += '<w:keepNext/>';
      if (o.pageBreakBefore) pPr += '<w:pageBreakBefore/>';
      if (o.spacing !== false) {
        const before = typeof o.before === 'number' ? o.before : 0;
        const after = typeof o.after === 'number' ? o.after : 45;
        const line = typeof o.line === 'number' ? o.line : 262;
        pPr += `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>`;
      }
      if (typeof o.left === 'number' || typeof o.hanging === 'number') {
        const leftAttr = typeof o.left === 'number' ? ` w:left="${o.left}"` : '';
        const hangAttr = typeof o.hanging === 'number' ? ` w:hanging="${o.hanging}"` : '';
        pPr += `<w:ind${leftAttr}${hangAttr}/>`;
      }
      if (o.jc) pPr += `<w:jc w:val="${o.jc}"/>`;
      const pPrXml = pPr ? `<w:pPr>${pPr}</w:pPr>` : '';
      const body = Array.isArray(runs) ? runs.join('') : (runs || '');
      return `<w:p>${pPrXml}${body}</w:p>`;
    };

    const wCell = (parasHtml, widthTwips, opts) => {
      const o = opts || {};
      let tcPr = `<w:tcW w:w="${widthTwips}" w:type="dxa"/>`;
      if (o.gridSpan && o.gridSpan > 1) tcPr += `<w:gridSpan w:val="${o.gridSpan}"/>`;
      tcPr += `<w:vAlign w:val="${o.vAlign || 'top'}"/>`;
      return `<w:tc><w:tcPr>${tcPr}</w:tcPr>${parasHtml || wPara('')}</w:tc>`;
    };

    const tblBordersSolid = `
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:insideH w:val="single" w:sz="6" w:space="0" w:color="000000"/>
        <w:insideV w:val="single" w:sz="6" w:space="0" w:color="000000"/>
      </w:tblBorders>`;

    const tblBordersNone = `
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>`;

    const cellPara = (text, opts) => wPara(wRun(text, Object.assign({ sz: 20, b: true }, opts)), { before: 0, after: 0, line: 245 });

    const partyRow = (label, value, isMultiline) => {
      const valParas = isMultiline
        ? String(value || '').replace(/\r\n/g, '\n').split('\n').map(ln => cellPara(ln)).join('')
        : cellPara(value || '');
      return `<w:tr>${wCell(cellPara(label), 2500)}${wCell(wPara(wRun(':', { sz: 20, b: true }), { before: 0, after: 0, line: 245, jc: 'center' }), 260)}${wCell(valParas, 7446)}</w:tr>`;
    };

    const partiesTable = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10206" w:type="dxa"/>
          ${tblBordersSolid}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar>
            <w:top w:w="45" w:type="dxa"/><w:left w:w="85" w:type="dxa"/>
            <w:bottom w:w="45" w:type="dxa"/><w:right w:w="85" w:type="dxa"/>
          </w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="2500"/><w:gridCol w:w="260"/><w:gridCol w:w="7446"/></w:tblGrid>
        <w:tr>${wCell(wPara(wRun(`BÊN MUA (BÊN A): ${buyerNameUpper}`, { sz: 20, b: true, u: true }), { before: 0, after: 0, line: 245 }), 10206, { gridSpan: 3 })}</w:tr>
        ${partyRow('Trụ sở đăng ký', s.buyerAddr || '', true)}
        ${partyRow('Mã số thuế', s.buyerTax || '', false)}
        ${partyRow('Điện thoại – Fax', s.buyerPhone || '', false)}
        ${partyRow('Số tài khoản', s.buyerAccount || '', false)}
        ${partyRow('Tại ngân hàng', s.buyerBank || '', false)}
        ${partyRow('Đại diện bởi', repPrint || '', false)}
        <w:tr><w:trPr><w:trHeight w:val="220" w:hRule="atLeast"/></w:trPr>${wCell(cellPara(''), 2500)}${wCell(cellPara(''), 260)}${wCell(cellPara(''), 7446)}</w:tr>
        <w:tr>${wCell(wPara(wRun(`BÊN BÁN (BÊN B):  ${String(sel.name || '').toUpperCase()}`, { sz: 20, b: true }), { before: 0, after: 0, line: 245 }), 10206, { gridSpan: 3 })}</w:tr>
        ${partyRow('Trụ sở đăng ký', sel.addr, true)}
        ${partyRow('Văn phòng điều hành', sel.office, true)}
        ${partyRow('Mã số thuế', sel.tax, false)}
        ${partyRow('Điện thoại – Fax', sel.phone, false)}
        ${partyRow('Số tài khoản', sel.account, false)}
        ${partyRow('Tại ngân hàng', sel.bank, false)}
        <w:tr>${wCell(cellPara('Đại diện bởi'), 2500, { vAlign: 'center' })}${wCell(wPara(wRun(':', { sz: 20, b: true }), { before: 0, after: 0, line: 245, jc: 'center' }), 260, { vAlign: 'center' })}${wCell(cellPara(sel.repLine1, { b: true }) + cellPara(sel.repLine2, { b: true }) + cellPara(sel.repLine3, { b: true }), 7446, { vAlign: 'center' })}</w:tr>
      </w:tbl>`;

    const prodDataRowsXml = rows.map(r => {
      const amtDisp = getHopDongRowAmountDisplay(r);
      return `<w:tr><w:trPr><w:trHeight w:val="340" w:hRule="atLeast"/></w:trPr>` +
        wCell(cellPara(r.stt || ''), 1120) +
        wCell(cellPara(r.desc || ''), 4286) +
        wCell(cellPara(r.qty || ''), 1580) +
        wCell(cellPara(r.unitPrice || ''), 1540) +
        wCell(cellPara(amtDisp || ''), 1680) +
        '</w:tr>';
    }).join('');

    const prodTable = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10206" w:type="dxa"/>
          ${tblBordersSolid}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar>
            <w:top w:w="55" w:type="dxa"/><w:left w:w="80" w:type="dxa"/>
            <w:bottom w:w="55" w:type="dxa"/><w:right w:w="80" w:type="dxa"/>
          </w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="1120"/><w:gridCol w:w="4286"/><w:gridCol w:w="1580"/><w:gridCol w:w="1540"/><w:gridCol w:w="1680"/></w:tblGrid>
        <w:tr>
          ${wCell(cellPara('STT/NO.'), 1120)}
          ${wCell(cellPara('Mô tả hàng hóa'), 4286)}
          ${wCell(cellPara('Số lượng'), 1580)}
          ${wCell(cellPara('Đơn giá\n(VND)'), 1540)}
          ${wCell(cellPara('Thành tiền\n(VND)'), 1680)}
        </w:tr>
        ${prodDataRowsXml}
        <w:tr>${wCell(cellPara(`Tổng tiền (chưa thuế) : ${preTaxTxt}`), 8526, { gridSpan: 4 })}${wCell(cellPara(''), 1680)}</w:tr>
        <w:tr>${wCell(cellPara(`Thuế giá trị gia tăng : ${vatTxt}`), 8526, { gridSpan: 4 })}${wCell(cellPara(''), 1680)}</w:tr>
        <w:tr>${wCell(cellPara(`Tổng tiền (đã bao gồm VAT) : ${totalTxt}`), 8526, { gridSpan: 4 })}${wCell(cellPara(''), 1680)}</w:tr>
      </w:tbl>`;

    const sigTable = `
      <w:tbl>
        <w:tblPr>
          <w:tblW w:w="10206" w:type="dxa"/>
          ${tblBordersNone}
          <w:tblLayout w:type="fixed"/>
          <w:tblCellMar>
            <w:top w:w="80" w:type="dxa"/><w:left w:w="120" w:type="dxa"/>
            <w:bottom w:w="80" w:type="dxa"/><w:right w:w="120" w:type="dxa"/>
          </w:tblCellMar>
        </w:tblPr>
        <w:tblGrid><w:gridCol w:w="5103"/><w:gridCol w:w="5103"/></w:tblGrid>
        <w:tr>
          <w:trPr><w:trHeight w:val="2200" w:hRule="atLeast"/></w:trPr>
          ${wCell(wPara(wRun('Đại Diện Bên A', { sz: 21, b: true }), { before: 0, after: 0, jc: 'center' }), 5103)}
          ${wCell(wPara(wRun('Đại Diện Bên B', { sz: 21, b: true }), { before: 0, after: 0, jc: 'center' }), 5103)}
        </w:tr>
        <w:tr>
          ${wCell(
            wPara(wRun(`Bởi: ${buyerNameUpper}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Tên: ${buyerRepUpper}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Chức vụ: ${buyerRoleUpper}`, { sz: 21, b: true }), { before: 0, after: 0, line: 260 }),
            5103
          )}
          ${wCell(
            wPara(wRun(`Bởi: ${sel.sigCompany}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Tên: ${sel.sigName}`, { sz: 21, b: true }), { before: 0, after: 20, line: 260 }) +
            wPara(wRun(`Chức vụ: ${sel.sigRole}`, { sz: 21, b: true }), { before: 0, after: 0, line: 260 }),
            5103
          )}
        </w:tr>
      </w:tbl>`;

    const bodyParts = [
      // Trang 1
      wPara(wRun('HỢP ĐỒNG MUA BÁN', { sz: 28, b: true }), { before: 0, after: 25, line: 250, jc: 'center' }),
      wPara([
        wRun('Số./No.: ', { sz: 21 }),
        wRun(noStr, { sz: 21, b: isTthhValueFilled(s.contractNo) }),
        wRun('-', { sz: 21 }),
        wRun(yearStr, { sz: 21, b: true }),
        wRun('/KD-TGDD/HĐMB', { sz: 21 })
      ], { before: 0, after: 110, line: 250, jc: 'center' }),
      wPara([
        wRun('Hôm nay, ngày ', { sz: 21 }),
        wRun(dayStr, { sz: 21, b: isTthhValueFilled(s.signDay) }),
        wRun(' / ', { sz: 21 }),
        wRun(monthStr, { sz: 21, b: isTthhValueFilled(s.signMonth) }),
        wRun(' /', { sz: 21 }),
        wRun(yearStr, { sz: 21, b: true }),
        wRun(' (“', { sz: 21 }),
        wRun('Ngày Ký', { sz: 21, b: true }),
        wRun('”), chúng tôi gồm có:', { sz: 21 })
      ], { before: 0, after: 70, line: 255 }),
      partiesTable,
      wPara([
        wRun('Sau khi bàn bạc, hai bên thống nhất ký kết Hợp Đồng Mua Bán này (“', { sz: 21 }),
        wRun('Hợp Đồng', { sz: 21, b: true }),
        wRun('”) với các điều khoản sau:', { sz: 21 })
      ], { before: 100, after: 80, line: 255, jc: 'both' }),
      wPara([
        wRun('ĐIỀU 1:', { sz: 21, b: true, u: true }),
        wRun(' ĐỐI TƯỢNG HỢP ĐỒNG', { sz: 21, b: true })
      ], { before: 40, after: 50, line: 255, keepNext: true }),
      wPara([
        wRun('1.1  Bên B đồng ý bán và Bên A đồng ý mua sản phẩm của Bên B với chủng loại, tính năng kỹ thuật và giá cả cụ thể như sau (Sau đây gọi tắt là “', { sz: 21 }),
        wRun('Sản Phẩm', { sz: 21, b: true }),
        wRun('”):', { sz: 21 })
      ], { before: 0, after: 70, line: 255, jc: 'both' }),
      prodTable,

      // Trang 2
      wPara(wRun(`Tổng giá bằng chữ: ${wordsVal || ''}`, { sz: 21, b: true, u: true, color: 'DC2626' }), { before: 0, after: 90, line: 260, pageBreakBefore: true }),
      wPara([
        wRun('1.2  Tổng tiền mà Bên A phải thanh toán cho Bên B theo quy định tại Điều 1.1 (“', { sz: 21 }),
        wRun('Giá Sản Phẩm', { sz: 21, b: true }),
        wRun('”) là chi phí cố định không thay đổi trong suốt quá trình thực hiện Hợp Đồng và chưa bao gồm phần chi phí vật tư và/hoặc các chi phí khác phát sinh khi lắp đặt (nếu có). Các chi phí phát sinh này được quy định tại ', { sz: 21 }),
        wRun('website: https://www.dienmayxanh.com/kinh-nghiem-hay/chinh-sach-giao-hang-lap-dat-1261528', { sz: 21, b: true }),
        wRun(' vào thời điểm lắp đặt.', { sz: 21 })
      ], { before: 0, after: 65, line: 262, jc: 'both' }),
      wPara(wRun('1.3  Giá Sản Phẩm được Bên A thanh toán cho Bên B theo quy định tại Điều 3 Hợp Đồng này. Chi phí vật tư và/hoặc chi phí khác phát sinh khi lắp đặt sẽ được thanh toán bằng tiền mặt/chuyển khoản ngay khi Bên B lắp đặt cho Bên A hoàn tất.', { sz: 21 }), { before: 0, after: 65, line: 262, jc: 'both' }),
      wPara(wRun('1.4  Trường hợp Sản Phẩm cần lắp đặt thì Bên A chịu trách nhiệm chuẩn bị các thiết bị sau và điểm chờ đấu nối cụ thể:', { sz: 21 }), { before: 0, after: 50, line: 262, jc: 'both' }),
      wPara([
        wRun('a.    ', { sz: 21 }),
        wRun('Điểm lắp đặt cao trên 4m (tính từ sàn)', { sz: 21, b: true }),
        wRun(' thì ', { sz: 21 }),
        wRun('Bên A tự chuẩn bị thang phù hợp hoặc dàn giáo.', { sz: 21, b: true })
      ], { before: 0, after: 45, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara([
        wRun('b.    Liên quan đến thiết bị cần cấp và thoát nước, Bên A cần phải có ', { sz: 21 }),
        wRun('ống âm chờ cấp vào máy', { sz: 21, b: true }),
        wRun(' và ra ', { sz: 21 }),
        wRun('các thiết bị sẵn tại vị trí lắp máy', { sz: 21, b: true }),
        wRun(' (Đầu chờ nước cấp, đầu ra nóng, Bộ pha nước ra nóng lạnh, ống thoát nước, v.v.).', { sz: 21 })
      ], { before: 0, after: 80, line: 262, left: 360, hanging: 360, jc: 'both' }),

      wPara(wRun('ĐIỀU 2: THỜI GIAN VÀ ĐỊA ĐIỂM GIAO HÀNG', { sz: 21, b: true, u: true }), { before: 40, after: 55, line: 260, keepNext: true }),
      wPara([
        wRun('2.1  ', { sz: 21 }),
        wRun('Thời gian giao hàng:', { sz: 21, b: true }),
        wRun(' Bên B thực hiện giao Hàng hóa trong vòng ba (03) kể từ ngày Bên B được Ngân hàng báo có đúng, đầy đủ Giá Sản Phẩm vào tài khoản ngân hàng của Bên B. Trường hợp ngày Ngân hàng báo có rơi vào thứ bảy, chủ nhật hoặc ngày nghỉ Lễ, Tết theo quy định pháp luật thì thời hạn bắt đầu được tính từ ngày làm việc tiếp theo hoặc theo thông báo của Bên B (tùy trường hợp).', { sz: 21 })
      ], { before: 0, after: 65, line: 262, jc: 'both' }),
      wPara([
        wRun('2.2  ', { sz: 21 }),
        wRun('Địa điểm giao hàng: ', { sz: 21, b: true }),
        wRun(s.deliveryAddr || '', { sz: 21, b: true, color: 'DC2626' })
      ], { before: 0, after: 95, line: 262, jc: 'both' }),

      wPara(wRun('ĐIỀU 3: THANH TOÁN', { sz: 21, b: true, u: true }), { before: 40, after: 55, line: 260, keepNext: true }),
      wPara(wRun('3.1  Bên A sẽ thanh toán 100% Giá Sản Phẩm cho Bên B bằng các chuyển khoản vào tài khoản ngân hàng của Bên B sau khi Hợp Đồng được ký kết. Thông tin tài khoản ngân hàng của Bên B:', { sz: 21 }), { before: 0, after: 45, line: 262, jc: 'both' }),
      wPara(wRun(`-   Chủ tài khoản: ${sel.sigCompany}`, { sz: 21 }), { before: 0, after: 30, line: 258, left: 820, hanging: 240 }),
      wPara([wRun('-   Số tài khoản: ', { sz: 21 }), wRun(sel.account, { sz: 21, b: true })], { before: 0, after: 30, line: 258, left: 820, hanging: 240 }),
      wPara([wRun('-   Tại ngân hàng: ', { sz: 21 }), wRun(sel.bank, { sz: 21, b: true })], { before: 0, after: 30, line: 258, left: 820, hanging: 240 }),
      wPara([wRun('-   Địa chỉ ngân hàng: ', { sz: 21 }), wRun(sel.bankAddr, { sz: 21, b: true })], { before: 0, after: 55, line: 258, left: 820, hanging: 240 }),
      wPara(wRun('3.2  Xuất hóa đơn:', { sz: 21 }), { before: 0, after: 40, line: 262 }),
      wPara(wRun('a.    Giao hàng khu vực Hồ Chí Minh: Bên B trực tiếp giao hàng và xuất hóa đơn cho Bên A', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('b.    Giao hàng ở tỉnh: Bên B ủy quyền cho Chi nhánh của Bên B tại các tỉnh giao hàng và xuất hóa đơn cho Bên A.', { sz: 21 }), { before: 0, after: 90, line: 262, left: 360, hanging: 360, jc: 'both' }),

      wPara([wRun('ĐIỀU 4:', { sz: 21, b: true, u: true }), wRun(' CHÍNH SÁCH BẢO HÀNH, ĐỔI, TRẢ SẢN PHẨM VÀ HOÀN TIỀN', { sz: 21, b: true })], { before: 40, after: 55, line: 260, keepNext: true }),
      wPara(wRun('4.1  Sản Phẩm do Bên B cung cấp sẽ được bảo hành theo tiêu chuẩn của nhà sản xuất hoặc nhà phân phối. Sản phẩm sẽ được kích hoạt bảo hành ngay tại thời điểm Bên B xuất hóa đơn VAT cho Bên A.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('4.2  Chính sách bảo hành của nhà sản xuất hoặc nhà phân phối được đính kèm theo sản phẩm hoặc có thể tham khảo tại website của nhà sản xuất hoặc nhà phân phối;', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara([
        wRun('4.3  Nếu sản phẩm có áp dụng chính sách đổi trả hoặc hoàn tiền của Bên B vui lòng xem chính sách tại website ', { sz: 21 }),
        wRun('https://www.dienmayxanh.com/bao-hanh-doi-tra', { sz: 21, u: true }),
        wRun(' (hoặc ', { sz: 21 }),
        wRun('https://www.thegioididong.com/chinh-sach-bao-hanh-san-pham', { sz: 21, i: true, u: true }),
        wRun(' áp dụng tùy từng loại sản phẩm). Bên B bảo lưu quyền thay đổi các chính sách này tại từng thời điểm và không cần sự chấp thuận của Bên A.', { sz: 21 })
      ], { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('4.4  Cho mục đích bảo hành hoặc khiếu nại về Sản Phẩm Bên A liên hệ số điện thoại như được công khai tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/.', { sz: 21 }), { before: 0, after: 75, line: 262, jc: 'both' }),

      wPara([wRun('ĐIỀU 5:', { sz: 21, b: true, u: true }), wRun(' NGHĨA VỤ CÁC BÊN', { sz: 21, b: true })], { before: 30, after: 45, line: 260, keepNext: true }),
      wPara(wRun('5.1    Nghĩa vụ của Bên A:', { sz: 21, b: true }), { before: 0, after: 40, line: 260, keepNext: true }),
      wPara(wRun('a.    Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('b.    Thanh toán cho Bên A Giá Sản Phẩm và chi phí vật tư đúng và đầy đủ theo quy định Hợp Đồng này.', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('c.    Bên A đồng ý với chính sách thu thập thông tin và xử lý dữ liệu của Bên B theo các điều khoản và điều kiện đã được quy định tại website https://www.dienmayxanh.com/ hoặc https://www.thegioididong.com/', { sz: 21 }), { before: 0, after: 35, line: 262, left: 360, hanging: 360, jc: 'both' }),

      // Trang 3
      wPara(wRun('d.    Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.', { sz: 21 }), { before: 0, after: 55, line: 262, left: 360, hanging: 360, jc: 'both', pageBreakBefore: true }),
      wPara(wRun('5.2    Nghĩa vụ của Bên B', { sz: 21, b: true }), { before: 0, after: 45, line: 260, keepNext: true }),
      wPara(wRun('a.    Đảm bảo cung cấp Sản Phẩm mới 100%, đúng với quy cách, giá cả, thời gian giao hàng theo cam kết tại Điều 1 và Điều 2 Hợp Đồng này.', { sz: 21 }), { before: 0, after: 40, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('b.    Cam kết không tiết lộ cho bên thứ ba bất kỳ thông tin nào có liên quan đến việc thực hiện Hợp đồng này.', { sz: 21 }), { before: 0, after: 40, line: 262, left: 360, hanging: 360, jc: 'both' }),
      wPara(wRun('c.    Thực hiện đúng các cam kết được ghi trong Hợp Đồng này.', { sz: 21 }), { before: 0, after: 95, line: 262, left: 360, hanging: 360, jc: 'both' }),

      wPara([wRun('ĐIỀU 6:', { sz: 21, b: true, u: true }), wRun(' THỜI HẠN HỢP ĐỒNG', { sz: 21, b: true })], { before: 40, after: 50, line: 260, keepNext: true }),
      wPara(wRun('Hợp Đồng này tự động chấm dứt trong trường hợp sau:', { sz: 21 }), { before: 0, after: 45, line: 262, jc: 'both' }),
      wPara(wRun('6.1  Bên A không thực hiện nghĩa vụ thanh toán trong vòng 10 (mười) ngày làm việc kể từ Ngày Ký thì xem như Bên A không có nhu cầu mua hàng và Bên B không có nghĩa vụ giữ giá, hàng hóa cho Bên A. Khi đó, Hợp Đồng tự động chấm dứt. Trường hợp Bên A tiếp tục mua hàng thì Hai Bên phải ký lại Hợp Đồng mới; hoặc', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('6.2  Bên A đã thực hiện nghĩa vụ thanh toán: Hợp đồng được tự động chấm dứt sau khi Hai Bên hoàn thành các nghĩa vụ quy định tại Hợp Đồng. Riêng các điều khoản về bảo hành vẫn có hiệu lực cho đến khi hết thời hạn bảo hành theo quy định của nhà sản xuất hoặc nhà phân phối.', { sz: 21 }), { before: 0, after: 95, line: 262, jc: 'both' }),

      wPara([wRun('ĐIỀU 7:', { sz: 21, b: true, u: true }), wRun(' CAM KẾT CHỐNG THAM NHŨNG', { sz: 21, b: true })], { before: 40, after: 50, line: 260, keepNext: true }),
      wPara(wRun('7.1  Các bên cam kết tuân thủ luật pháp chống tham nhũng, không tham gia bất kỳ hành vi hối lộ, gian lận, tặng quà hoặc gợi ý tặng quà dưới bất kỳ hình thức nào cho nhân viên của bên kia nhằm đạt được lợi ích quá trình thực hiện hợp đồng. Nếu phát hiện vi phạm, bên bị vi phạm có quyền chấm dứt hợp đồng ngay lập tức, và bên vi phạm phải bồi thường mọi thiệt hại phát sinh.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('7.2  Bên Mua chỉ thanh toán số tiền đã được các bên thống nhất trong hợp đồng hoặc các văn bản thanh toán liên quan. Bên Mua chỉ thanh toán vào tài khoản của Bên Bán như trên và không được thanh toán vào bất kỳ tài khoản cá nhân/tổ chức nào khác.', { sz: 21 }), { before: 0, after: 95, line: 262, jc: 'both' }),

      wPara([wRun('ĐIỀU 8:', { sz: 21, b: true, u: true }), wRun(' CAM KẾT CHUNG', { sz: 21, b: true })], { before: 40, after: 50, line: 260, keepNext: true }),
      wPara(wRun('8.1  Hai Bên cam kết thực hiện đúng những điều ghi trên Hợp Đồng này. Mọi sự thay đổi trong Hợp Đồng này phải lập phụ lục hợp đồng và phải có chữ ký xác nhận của cả Hai Bên. Nếu một trong Hai Bên cố ý vi phạm các điều khoản của Hợp Đồng này sẽ phải chịu trách nhiệm về các hành vi vi phạm đó.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('8.2  Trong trường hợp xảy ra tranh chấp, hai bên cố gắng cùng nhau bàn bạc các biện pháp giải quyết trên tinh thần hòa giải, có thiện chí và hợp tác. Nếu vẫn không thể thống nhất cách giải quyết thì hai bên sẽ đưa vụ việc ra Tòa án có thẩm quyền giải quyết, toàn bộ chi phí xét xử do bên thua chịu.', { sz: 21 }), { before: 0, after: 55, line: 262, jc: 'both' }),
      wPara(wRun('8.3  Hợp đồng này được lập thành 02 (hai) bản, mỗi bên giữ 01 (một) bản có giá trị pháp lý như nhau.', { sz: 21 }), { before: 0, after: 180, line: 262, jc: 'both' }),
      sigTable
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:footerReference w:type="default" r:id="rId2"/>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="720" w:right="850" w:bottom="720" w:left="850" w:header="425" w:footer="450" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:pBdr><w:top w:val="single" w:sz="4" w:space="4" w:color="9CA3AF"/></w:pBdr>
      <w:tabs><w:tab w:val="left" w:pos="6900"/></w:tabs>
      <w:spacing w:before="0" w:after="0"/>
    </w:pPr>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      <w:t xml:space="preserve">Pháp Chế_111124_TGDD_VN</w:t>
    </w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      <w:tab/>
    </w:r>
    <w:r><w:fldChar w:fldCharType="begin"/></w:r>
    <w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>
    <w:r><w:fldChar w:fldCharType="separate"/></w:r>
    <w:r>
      <w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="6B7280"/><w:sz w:val="18"/><w:szCs w:val="18"/></w:rPr>
      <w:t>1</w:t>
    </w:r>
    <w:r><w:fldChar w:fldCharType="end"/></w:r>
  </w:p>
</w:ftr>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>
        <w:color w:val="000000"/>
        <w:sz w:val="21"/>
        <w:szCs w:val="21"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:spacing w:before="0" w:after="45" w:line="260" w:lineRule="auto"/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
</w:styles>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>`;

    return buildStoreZipBytes([
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: rootRelsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/footer1.xml', data: footerXml },
      { name: 'word/document.xml', data: documentXml }
    ]);
  }

  function buildHopDongZipFileName(st) {
    const s = st || hdState;
    const cleaned = String(s.buyerName || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase()
      .slice(0, 80)
      .replace(/[. ]+$/, '');
    return cleaned ? `${cleaned}.zip` : 'HO_SO_HOP_DONG_2026.zip';
  }

  function buildHopDongBundleZipUint8Array(st, logoBytesOverride) {
    const s = st || hdState;
    const hdBytes = buildHopDongDocxUint8Array(s);
    const bbntBytes = buildBbntDocxUint8Array(s);
    const bbtlBytes = buildBbtlDocxUint8Array(s);
    const tycttBytes = buildTycttDocxUint8Array(s, logoBytesOverride);
    return buildStoreZipBytes([
      { name: `1. ${buildHopDongDocxFileName(s)}`, data: hdBytes },
      { name: `2. ${buildBbntDocxFileName(s)}`, data: bbntBytes },
      { name: `3. ${buildBbtlDocxFileName(s)}`, data: bbtlBytes },
      { name: `4. ${buildTycttDocxFileName(s)}`, data: tycttBytes }
    ]);
  }

  async function exportHopDong2026Docx() {
    try {
      let logoBytes = null;
      try {
        const assets = await ensureTgddLogoAssets();
        logoBytes = assets.pngBytes;
      } catch (logoErr) { }
      const fileName = buildHopDongZipFileName(hdState);
      const bytes = buildHopDongBundleZipUint8Array(hdState, logoBytes);
      const blob = new Blob([bytes], {
        type: 'application/zip'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        if (link.parentNode) link.parentNode.removeChild(link);
        try { URL.revokeObjectURL(url); } catch (e) { }
      }, 1500);
      if (typeof showToast === 'function') {
        showToast(`Đã xuất bộ 4 file Word (.docx): ${fileName}`, 'success');
      }
    } catch (err) {
      if (typeof showToast === 'function') {
        showToast('Không thể xuất file nén (.zip) bộ hồ sơ Word: ' + (err && err.message ? err.message : err), 'error');
      }
    }
  }

  function bindHopDong2026Events() {
    const ws = document.getElementById('hdWorkspaceRoot');
    const stackEl = document.getElementById('stHdPagesStack');

    const syncHdFilledClass = (el, val) => {
      if (!el) return;
      const filled = isTthhValueFilled(val);
      const td = typeof el.closest === 'function' ? el.closest('.hd-party-val.is-buyer-cell, .hd-prod-td') : null;
      if (td && td.classList) {
        if (td.dataset && td.dataset.hdRepCell === '1') {
          const repFilled = isTthhValueFilled(hdState.buyerRepName) || isTthhValueFilled(hdState.buyerRepRole);
          td.classList.toggle('is-filled', repFilled);
        } else {
          td.classList.toggle('is-filled', filled);
        }
      }
      if (el.classList && (el.classList.contains('hd-inline-input') || el.classList.contains('hd-inline-textarea') || el.classList.contains('hd-buyer-field'))) {
        el.classList.toggle('is-filled', filled);
      }
    };

    const syncHdFieldAcrossViews = (key, val, sourceEl) => {
      if (!ws) return;
      ws.querySelectorAll(`[data-hd-form-field="${key}"], [data-hd-doc-field="${key}"]`).forEach(el => {
        if (el !== sourceEl && el.value !== val) {
          el.value = val;
          if (el.tagName === 'TEXTAREA' && (el.classList.contains('hd-inline-textarea') || el.classList.contains('hd-seller-textarea'))) {
            autoResizeTthhTextarea(el);
          }
        }
        syncHdFilledClass(el, val);
      });

      if (stackEl) {
        if (key === 'signYear') {
          const yrSpan = stackEl.querySelector('[data-hd-sync="signYearText"]');
          if (yrSpan) yrSpan.textContent = val || '2026';
        } else if (key === 'buyerName') {
          const sigEl = stackEl.querySelector('[data-hd-sync="sigBuyerName"]');
          if (sigEl) {
            sigEl.innerHTML = isTthhValueFilled(val)
              ? escapeHtml(String(val).toUpperCase())
              : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên Bên Mua)</span>';
          }
        } else if (key === 'buyerRepName') {
          const sigEl = stackEl.querySelector('[data-hd-sync="sigBuyerRepName"]');
          if (sigEl) {
            sigEl.innerHTML = isTthhValueFilled(val)
              ? escapeHtml(String(val).toUpperCase())
              : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Tên đại diện)</span>';
          }
        } else if (key === 'buyerRepRole') {
          const sigEl = stackEl.querySelector('[data-hd-sync="sigBuyerRepRole"]');
          if (sigEl) {
            sigEl.innerHTML = isTthhValueFilled(val)
              ? escapeHtml(String(val).toUpperCase())
              : '<span class="hd-sig-sync-placeholder">(Tự đồng bộ Chức vụ)</span>';
          }
        } else if (key.indexOf('seller') === 0) {
          const sel = getHopDongSellerInfo(hdState);
          const setHdText = (k, txt) => {
            stackEl.querySelectorAll(`[data-hd-sync="${k}"]`).forEach(el => { el.textContent = txt; });
          };
          setHdText('sellerSigCompany', sel.sigCompany);
          setHdText('sellerAccount', sel.account);
          setHdText('sellerBank', sel.bank);
          setHdText('sellerBankAddr', sel.bankAddr);
          setHdText('sigSellerCompany', sel.sigCompany);
          setHdText('sigSellerName', sel.sigName);
          setHdText('sigSellerRole', sel.sigRole);
        }

        if (hdActiveDocTab === 'bbnt' || hdActiveDocTab === 'bbtl' || hdActiveDocTab === 'tyctt') {
          const d = getTycttDerivedValues(hdState);
          const setBbntHtml = (k, html) => {
            const el = stackEl.querySelector(`[data-bbnt-sync="${k}"]`);
            if (el) el.innerHTML = html;
          };
          const phVal = (v, ph, ml) => (
            isTthhValueFilled(v)
              ? (ml ? escapeTthhMultiline(v) : escapeHtml(v))
              : `<span class="hd-sig-sync-placeholder">${escapeHtml(ph)}</span>`
          );
          setBbntHtml('docNo', d.docNoHtml);
          setBbntHtml('refContract', d.refContractHtml);
          setBbntHtml('handOverDate', d.handOverDate ? escapeHtml(d.handOverDate) : '');
          setBbntHtml('dateLine', d.dateHtml);
          setBbntHtml('tycttDate', d.letterDateHtml);
          setBbntHtml('tycttYear', escapeHtml(d.yearStr));
          setBbntHtml('buyerName', phVal(d.buyerName, '(Đồng bộ Tên Bên Mua từ Hợp Đồng)', false));
          setBbntHtml('buyerAddr', phVal(d.buyerAddr, '(Đồng bộ Trụ sở đăng ký)', true));
          setBbntHtml('buyerTax', phVal(d.buyerTax, '(Đồng bộ Mã số thuế)', false));
          setBbntHtml('buyerRepName', phVal(d.buyerRepName, '(Đồng bộ Đại diện bởi)', false));
          setBbntHtml('buyerRepRole', phVal(d.buyerRepRole, '(Đồng bộ Chức vụ)', false));
          setBbntHtml('sigBuyerRep', phVal(d.buyerRepName, '(Đồng bộ Đại diện Bên A)', false));
          setBbntHtml('totalMoney', phVal(d.totalMoneyText, '(Đồng bộ Tổng tiền từ Hợp Đồng)', false));
          setBbntHtml('tycttWords', phVal(d.wordsWithDot, '(Đồng bộ Tổng giá bằng chữ)', false));
          applyHopDongPreviewScale();
        }
      }
    };

    const syncHdCalculatedTotals = (changedRowIdx) => {
      if (!stackEl) return;
      if (typeof changedRowIdx === 'number' && hdState.rows[changedRowIdx]) {
        const amtInput = stackEl.querySelector(`[data-hd-row="${changedRowIdx}"][data-hd-col="amountOverride"]`);
        if (amtInput && document.activeElement !== amtInput) {
          const disp = getHopDongRowAmountDisplay(hdState.rows[changedRowIdx]);
          amtInput.value = disp;
          syncHdFilledClass(amtInput, disp);
        }
      }
      const sum = computeHopDongSummary(hdState);
      const preEl = stackEl.querySelector('[data-hd-sum="preTax"]');
      const vatEl = stackEl.querySelector('[data-hd-sum="vatAmount"]');
      const totEl = stackEl.querySelector('[data-hd-sum="totalInclVat"]');
      if (preEl) preEl.textContent = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.preTax)} vnd` : '';
      if (vatEl) vatEl.textContent = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.vatAmount)} vnd` : '';
      if (totEl) totEl.textContent = sum.totalInclVat > 0 ? `${formatHopDongDots(sum.totalInclVat)} vnd` : '';

      const wordsEl = stackEl.querySelector('[data-hd-doc-field="amountWordsOverride"]');
      if (wordsEl && document.activeElement !== wordsEl && !isTthhValueFilled(hdState.amountWordsOverride)) {
        wordsEl.value = sum.words;
        syncHdFilledClass(wordsEl, sum.words);
        autoResizeTthhTextarea(wordsEl);
      }
    };

    const handleFieldChange = (el) => {
      if (!el || !el.dataset) return;
      const key = el.dataset.hdFormField || el.dataset.hdDocField;
      if (key && (key in hdState)) {
        const val = el.value;
        hdState[key] = val;
        hdState.updatedDate = formatHopDongTodayStr();
        saveHopDongState();
        syncHdFieldAcrossViews(key, val, el);
        updateHopDongSyncBannerUi();
        if (el.tagName === 'TEXTAREA' && (el.classList.contains('hd-inline-textarea') || el.classList.contains('hd-seller-textarea'))) {
          autoResizeTthhTextarea(el);
          applyHopDongPreviewScale();
        }
        return;
      }

      if (typeof el.dataset.hdRow !== 'undefined' && el.dataset.hdCol) {
        const rowIdx = parseInt(el.dataset.hdRow, 10);
        const colKey = el.dataset.hdCol;
        if (isNaN(rowIdx) || !hdState.rows[rowIdx]) return;
        let val = el.value;
        if (el.dataset.hdNum === 'money') {
          const prevPos = typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
          const formatted = formatHopDongDots(val);
          if (formatted !== val) {
            el.value = formatted;
            if (typeof el.setSelectionRange === 'function') {
              const nextPos = computeCaretAfterDotFormat(val, formatted, prevPos);
              try { el.setSelectionRange(nextPos, nextPos); } catch (err) { }
            }
          }
          val = formatted;
        }
        hdState.rows[rowIdx][colKey] = val;
        hdState.updatedDate = formatHopDongTodayStr();
        if (colKey === 'qty' || colKey === 'unitPrice') {
          hdState.rows[rowIdx].amountOverride = '';
          hdState.amountWordsOverride = '';
          syncHdCalculatedTotals(rowIdx);
        } else if (colKey === 'amountOverride') {
          hdState.amountWordsOverride = '';
          syncHdCalculatedTotals(rowIdx);
        }
        syncHdFilledClass(el, val);
        updateHopDongSyncBannerUi();
        if (el.tagName === 'TEXTAREA') {
          autoResizeTthhTextarea(el);
          applyHopDongPreviewScale();
        }
        saveHopDongState();
      }
    };

    if (ws) {
      ws.addEventListener('input', (e) => {
        const el = e && e.target ? e.target : null;
        if (!el || !el.dataset) return;
        if (el.dataset.hdFormField || el.dataset.hdDocField || (typeof el.dataset.hdRow !== 'undefined' && el.dataset.hdCol)) {
          handleFieldChange(el);
        }
      });

      ws.addEventListener('change', (e) => {
        const el = e && e.target ? e.target : null;
        if (!el || !el.dataset) return;
        if (el.tagName === 'SELECT' && (el.dataset.hdFormField || el.dataset.hdDocField)) {
          handleFieldChange(el);
        }
      });
    }

    if (stackEl) {
      stackEl.addEventListener('click', (e) => {
        const target = e && e.target ? e.target : null;
        if (!target) return;
        const rowBtn = typeof target.closest === 'function' ? target.closest('[data-hd-row-action]') : null;
        if (rowBtn && rowBtn.dataset) {
          e.stopPropagation();
          const act = rowBtn.dataset.hdRowAction;
          const idx = parseInt(rowBtn.dataset.hdRowIdx, 10);
          if (act === 'add-after') insertHopDongRowAt(idx);
          else if (act === 'delete-row') deleteHopDongRowAt(idx);
          return;
        }
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
        const cell = typeof target.closest === 'function' ? target.closest('.hd-party-val.is-buyer-cell, .hd-party-val.is-seller-cell, .hd-prod-td') : null;
        if (cell) {
          const inp = cell.querySelector('input, textarea');
          if (inp && typeof inp.focus === 'function') inp.focus();
        }
      });
    }

    const vatWrap = document.getElementById('hdVatPills');
    if (vatWrap) {
      vatWrap.addEventListener('click', (e) => {
        const btn = e && e.target && typeof e.target.closest === 'function' ? e.target.closest('[data-hd-vat]') : null;
        if (!btn) return;
        const rate = parseInt(btn.dataset.hdVat, 10);
        if (rate === 0 || rate === 8 || rate === 10) {
          hdState.vatRate = rate;
          hdState.amountWordsOverride = '';
          hdState.updatedDate = formatHopDongTodayStr();
          saveHopDongState();
          syncHopDongFormInputsFromState();
          syncHdCalculatedTotals();
          updateHopDongSyncBannerUi();
        }
      });
    }

    const btnToday = document.getElementById('hdBtnFillToday');
    if (btnToday) {
      btnToday.addEventListener('click', () => {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = String(now.getFullYear());
        hdState.signDay = dd;
        hdState.signMonth = mm;
        hdState.signYear = yyyy;
        saveHopDongState();
        syncHdFieldAcrossViews('signDay', dd, null);
        syncHdFieldAcrossViews('signMonth', mm, null);
        syncHdFieldAcrossViews('signYear', yyyy, null);
      });
    }

    const btnCopyAddr = document.getElementById('hdBtnCopyBuyerAddr');
    if (btnCopyAddr) {
      btnCopyAddr.addEventListener('click', () => {
        const raw = String(hdState.buyerAddr || '').trim();
        if (!raw) {
          if (typeof showToast === 'function') showToast('Hãy nhập Trụ sở đăng ký của Bên Mua trước', 'info');
          return;
        }
        const prefixed = /^tại địa chỉ\s*:/i.test(raw) ? raw : `Tại địa chỉ: ${raw}`;
        hdState.deliveryAddr = prefixed;
        saveHopDongState();
        syncHdFieldAcrossViews('deliveryAddr', prefixed, null);
        applyHopDongPreviewScale();
      });
    }

    const docTabsWrap = document.getElementById('stHdDocTabs');
    if (docTabsWrap) {
      docTabsWrap.addEventListener('click', (e) => {
        const btn = e && e.target && typeof e.target.closest === 'function'
          ? e.target.closest('[data-hd-doc-tab]')
          : null;
        if (!btn || !btn.dataset) return;
        setHopDongActiveDocTab(btn.dataset.hdDocTab);
      });
    }

    const btnAdd = document.getElementById('stHdBtnAddRow');
    if (btnAdd) btnAdd.addEventListener('click', () => insertHopDongRowAt());

    const btnDel = document.getElementById('stHdBtnDelRow');
    if (btnDel) btnDel.addEventListener('click', () => deleteHopDongRowAt());

    const btnReset = document.getElementById('stHdBtnReset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        hdState = createDefaultHopDongState();
        saveHopDongState();
        renderHopDong2026Tab();
      });
    }

    const btnZoom = document.getElementById('stHdBtnZoom');
    if (btnZoom) {
      btnZoom.addEventListener('click', () => {
        hdMobileZoom = !hdMobileZoom;
        syncDocZoomBtnUi('stHdBtnZoom', hdMobileZoom);
        applyHopDongPreviewScale();
        const stg = document.getElementById('stHdPreviewStage');
        if (stg) stg.scrollLeft = 0;
      });
    }

    const btnDocx = document.getElementById('stHdBtnExportDocx');
    if (btnDocx) btnDocx.addEventListener('click', exportHopDong2026Docx);

    const btnPdf = document.getElementById('stHdBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportHopDong2026Pdf);

    const btnPrint = document.getElementById('stHdBtnPrint');
    if (btnPrint) btnPrint.addEventListener('click', printHopDong2026A4);
  }


  let hdModuleInitialized = false;

  function initHopDong2026Module() {
    if (hdModuleInitialized) return;
    hdModuleInitialized = true;
    loadHopDongState();
    bindHopDong2026Events();
    renderHopDong2026Tab();
  }

  if (document.readyState === 'loading' || typeof document.readyState === 'undefined') {
    document.addEventListener('DOMContentLoaded', initHopDong2026Module);
  } else {
    initHopDong2026Module();
  }

  window.HopDong2026Module = {
    getState: () => JSON.parse(JSON.stringify(hdState)),
    setState: (next) => {
      if (next && typeof next === 'object') {
        hdState = Object.assign(createDefaultHopDongState(), next);
        if (!Array.isArray(hdState.rows) || !hdState.rows.length) {
          hdState.rows = [createHopDongRow('01'), createHopDongRow(''), createHopDongRow('')];
        }
        saveHopDongState();
        renderHopDong2026Tab();
      }
    },
    computeHopDongRowAmount,
    computeHopDongSummary,
    numberToVietnameseVndWords,
    formatHopDongDots,
    buildHopDongEditorHtml,
    buildHopDongPrintPagesHtml,
    buildHopDongPrintStyleCss,
    buildHopDongFileBaseName,
    buildHopDongDocxFileName,
    buildHopDongDocxUint8Array,
    buildHopDongZipFileName,
    buildHopDongBundleZipUint8Array,
    setActiveDocTab: setHopDongActiveDocTab,
    getActiveDocTab: () => hdActiveDocTab,
    buildBbntEditorHtml,
    buildBbntPrintHtml,
    buildBbntFileBaseName,
    buildBbntDocxFileName,
    buildBbntDocxUint8Array,
    buildBbtlEditorHtml,
    buildBbtlPrintHtml,
    buildBbtlFileBaseName,
    buildBbtlDocxFileName,
    buildBbtlDocxUint8Array,
    buildTycttEditorHtml,
    buildTycttPrintHtml,
    buildTycttFileBaseName,
    buildTycttDocxFileName,
    buildTycttDocxUint8Array,
    updateHopDongSyncBannerUi,
    insertHopDongRowAt,
    deleteHopDongRowAt,
    renderHopDong2026Tab,
    applyHopDongPreviewScale,
    printHopDong2026A4,
    exportHopDong2026Pdf,
    exportHopDong2026Docx
  };

})();
