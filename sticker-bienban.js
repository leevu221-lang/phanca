/* ============================================================================
   BIÊN BẢN CÁC LOẠI (NHÓM HÀNH CHÍNH)
   - Hỗ trợ thanh menu xổ xuống chọn nhiều mẫu biên bản khác nhau
   - Nhập liệu trực tiếp ngay trên mẫu A4 (không cần form nhập liệu riêng)
   - Ô chưa nhập hiển thị nền đỏ nhẹ dễ nhận biết; nhập xong quay về nền trắng;
     khi in ra chữ đen hoàn toàn trên nền trắng sạch
   - Click vào ô đã có chữ sẽ để trống tạm để nhập mới (nếu không nhập gì sẽ
     giữ nguyên dữ liệu cũ), tự động viết hoa chữ cái đầu cho họ tên và đồng bộ
     xuống mục ký tên
   - Kiến trúc Registry (BIENBAN_TEMPLATES) dễ mở rộng thêm mẫu biên bản mới
   ============================================================================ */

(function () {
  'use strict';

  const BB_STORAGE_KEY = 'phanca_bienban_cacloai_v1';
  const BB_TGDD_LOGO_PATH = 'assets/tgdd-logo-color.png';
  const BB_SVG_BLACK_BG = '<svg class="bb-logo-bg-svg" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="40" fill="#000000"/></svg>';

  let bbTgddLogoDataUrl = null;
  let bbInitialized = false;
  let bbMobileZoom = false;

  function escapeHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeMultilineHtml(val) {
    return escapeHtml(val).replace(/\r?\n/g, '<br>');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getTodayParts() {
    const now = new Date();
    return {
      hour: pad2(now.getHours()),
      minute: pad2(now.getMinutes()),
      day: pad2(now.getDate()),
      month: pad2(now.getMonth() + 1),
      year: String(now.getFullYear())
    };
  }

  function capitalizeVietnameseWords(str) {
    const raw = String(str == null ? '' : str);
    if (!raw) return '';
    return raw.replace(/(^|[\s\-/(.,:;])([^\s\-/(.,:;])/gu, (m, sep, ch) => sep + ch.toLocaleUpperCase('vi-VN'));
  }

  function filledCls(val) {
    return String(val == null ? '' : val).trim() !== '' ? ' is-filled' : '';
  }

  function renderInlineInput(field, val, opts) {
    const o = opts || {};
    const v = String(val == null ? '' : val);
    const cls = [
      'bb-inline-input',
      o.extraClass || '',
      o.autoCap ? 'bb-auto-cap' : '',
      filledCls(v)
    ].filter(Boolean).join(' ');
    const capAttr = o.autoCap ? ' data-bb-cap="1"' : '';
    const syncAttr = o.syncKey ? ` data-bb-sync-src="${escapeHtml(o.syncKey)}"` : '';
    const inputModeAttr = o.inputMode ? ` inputmode="${escapeHtml(o.inputMode)}"` : '';
    const maxLenAttr = o.maxLength ? ` maxlength="${o.maxLength}"` : '';
    const ph = o.placeholder ? ` placeholder="${escapeHtml(o.placeholder)}"` : '';
    const aria = o.ariaLabel ? ` aria-label="${escapeHtml(o.ariaLabel)}"` : '';
    return `<input type="text" class="${cls}" data-bb-field="${escapeHtml(field)}"${capAttr}${syncAttr}${inputModeAttr}${maxLenAttr} value="${escapeHtml(v)}"${ph} autocomplete="off"${aria}>`;
  }

  function renderInlineTextarea(field, val, opts) {
    const o = opts || {};
    const v = String(val == null ? '' : val);
    const cls = [
      'bb-inline-ta',
      o.extraClass || '',
      o.autoCap ? 'bb-auto-cap' : '',
      filledCls(v)
    ].filter(Boolean).join(' ');
    const capAttr = o.autoCap ? ' data-bb-cap="1"' : '';
    const syncAttr = o.syncKey ? ` data-bb-sync-src="${escapeHtml(o.syncKey)}"` : '';
    const ph = o.placeholder ? ` placeholder="${escapeHtml(o.placeholder)}"` : '';
    const aria = o.ariaLabel ? ` aria-label="${escapeHtml(o.ariaLabel)}"` : '';
    return `<textarea class="${cls}" rows="1" data-bb-field="${escapeHtml(field)}"${capAttr}${syncAttr}${ph}${aria}>${escapeHtml(v)}</textarea>`;
  }

  const BB_TUONG_TRINH_LINES = 24;
  const BB_KY_LUAT_LINES = 19;
  const BB_CAM_KET_LINES = 25;
  const BB_THOI_VIEC_LINES = 3;
  const BB_HUY_HANG_DEFAULT_ROWS = 11;
  const BB_HUY_HANG_MIN_ROWS = 1;
  const BB_HUY_HANG_MAX_ROWS = 25;

  function createEmptyHuyHangRow() {
    return { store: '', code: '', name: '', status: '', qty: '' };
  }

  function createDefaultHuyHangRows(count) {
    const n = Math.max(BB_HUY_HANG_MIN_ROWS, count || BB_HUY_HANG_DEFAULT_ROWS);
    const rows = [];
    for (let i = 0; i < n; i++) rows.push(createEmptyHuyHangRow());
    return rows;
  }

  function computeHuyHangTotalQty(rows) {
    const list = Array.isArray(rows) ? rows : [];
    let sum = 0;
    for (let i = 0; i < list.length; i++) {
      const raw = String(list[i] && list[i].qty != null ? list[i].qty : '').trim().replace(/,/g, '.').replace(/[^0-9.\-]/g, '');
      const num = parseFloat(raw);
      if (Number.isFinite(num)) sum += num;
    }
    if (!Number.isFinite(sum) || sum === 0) return '0';
    return Number.isInteger(sum) ? String(sum) : sum.toFixed(2).replace(/\.?0+$/, '');
  }
  const BB_KL_PENALTIES = [
    { key: 'optKhienTrachMieng', label: 'Khiển trách miệng' },
    { key: 'optKhienTrachVanBan', label: 'Khiển trách bằng văn bản' },
    { key: 'optKhienTrachLanCuoi', label: 'Khiển trách lần cuối' },
    { key: 'optChuyenCongViec', label: 'Chuyển công việc với mức lương thấp hơn' }
  ];
  const BB_KL_WORDMARK_SVG = '<svg class="bb-kl-logo-svg" viewBox="0 0 210 38" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect width="210" height="38" fill="#000000"/><text x="105" y="25.5" text-anchor="middle" fill="#ffd400" font-family="Arial, Helvetica, sans-serif" font-size="16.2" font-weight="800" font-style="italic" letter-spacing="-0.2">www.thegioididong.com</text></svg>';

  function buildRuledLinesHtml(count, rowClass) {
    const n = Math.max(1, count || BB_TUONG_TRINH_LINES);
    const cls = rowClass || 'bb-tt-ruled-row';
    let out = '';
    for (let i = 0; i < n; i++) {
      out += `<div class="${cls}"></div>`;
    }
    return out;
  }

  function renderPrintField(val, extraClass) {
    const v = String(val == null ? '' : val).trim();
    const cls = ['bb-p-field', extraClass || '', v ? 'has-val' : 'is-empty'].filter(Boolean).join(' ');
    return `<span class="${cls}">${v ? escapeMultilineHtml(v) : '&nbsp;'}</span>`;
  }

  // ==========================================================================
  // DANH SÁCH CÁC MẪU BIÊN BẢN (REGISTRY — DỄ DÀNG THÊM MẪU MỚI)
  // ==========================================================================

  const BIENBAN_TEMPLATES = [
    {
      id: 'khong_khui_seal_apple',
      name: 'Biên bản xác nhận không khui seal sản phẩm Apple',
      code: 'Phụ lục 01 • TGDĐ-ĐMX/2019/CS05',
      printTitle: 'BIÊN BẢN XÁC NHẬN KHÔNG KHUI SEAL SẢN PHẨM APPLE',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        return {
          hour: isBlankReset ? '' : t.hour,
          minute: isBlankReset ? '' : t.minute,
          day: isBlankReset ? '' : t.day,
          month: isBlankReset ? '' : t.month,
          year: isBlankReset ? '' : t.year,
          storeAddress: '',
          repName: '',
          repMsnv: '',
          repRole: 'Quản lý siêu thị.',
          custName: '',
          custCompany: '',
          custTax: '',
          custIdCard: '',
          custAddress: '',
          custPhone: '',
          productName: '',
          productImei: '',
          invoiceNo: '',
          invoiceDate: isBlankReset ? '' : `${t.day}/${t.month}/${t.year}`
        };
      },
      buildEditorHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        return `
          <div class="bb-tpl-apple">
            <table class="bb-hdr-table">
              <colgroup>
                <col class="bb-hdr-c1">
                <col class="bb-hdr-c2">
                <col class="bb-hdr-c3">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-hdr-td bb-hdr-logo-td">
                    <div class="bb-hdr-logo-box">
                      ${BB_SVG_BLACK_BG}
                      <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                    </div>
                  </td>
                  <td class="bb-hdr-td bb-hdr-mid-td">
                    <div class="bb-hdr-phuluc">PHỤ LỤC 01</div>
                    <div class="bb-hdr-sub">BIÊN BẢN XÁC NHẬN TÌNH<br>TRẠNG HÀNG HÓA</div>
                  </td>
                  <td class="bb-hdr-td bb-hdr-right-td">
                    <div class="bb-hdr-code">TGDĐ-ĐMX/2019/CS05</div>
                    <div class="bb-hdr-meta">Ban hành lần: 02</div>
                    <div class="bb-hdr-meta">Trang: 1/1</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <h1 class="bb-doc-title">BIÊN BẢN XÁC NHẬN KHÔNG KHUI SEAL SẢN PHẨM APPLE</h1>

            <div class="bb-doc-body">
              <div class="bb-line bb-time-line">
                <span>Hôm nay, vào lúc</span>
                ${renderInlineInput('hour', s.hour, { extraClass: 'is-w-xs is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'giờ', ariaLabel: 'Giờ' })}
                <span>giờ</span>
                ${renderInlineInput('minute', s.minute, { extraClass: 'is-w-xs is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'phút', ariaLabel: 'Phút' })}
                <span>phút, ngày</span>
                ${renderInlineInput('day', s.day, { extraClass: 'is-w-xs is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'ngày', ariaLabel: 'Ngày' })}
                <span>tháng</span>
                ${renderInlineInput('month', s.month, { extraClass: 'is-w-xs is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'tháng', ariaLabel: 'Tháng' })}
                <span>năm</span>
                ${renderInlineInput('year', s.year, { extraClass: 'is-w-sm is-center', inputMode: 'numeric', maxLength: 4, placeholder: 'năm', ariaLabel: 'Năm' })}
              </div>

              <div class="bb-line">Tại Cửa hàng/Chi Nhánh Công Ty Cổ Phần Thế giới Di động</div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Địa chỉ:</span>
                ${renderInlineTextarea('storeAddress', s.storeAddress, { extraClass: 'is-grow', placeholder: 'Nhập địa chỉ cửa hàng / chi nhánh...', ariaLabel: 'Địa chỉ cửa hàng' })}
              </div>

              <div class="bb-section-head">Chúng tôi gồm:</div>
              <div class="bb-line"><strong>Bên A:</strong> Đại diện công ty Cổ Phần Thế giới di động</div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Người đại diện:</span>
                ${renderInlineInput('repName', s.repName, { extraClass: 'is-grow is-bold-val', autoCap: true, syncKey: 'repName', placeholder: 'Nhập họ tên người đại diện Bên A...', ariaLabel: 'Người đại diện Bên A' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Mã số nhân viên:</span>
                ${renderInlineInput('repMsnv', s.repMsnv, { extraClass: 'is-grow', placeholder: 'Nhập mã số nhân viên...', ariaLabel: 'Mã số nhân viên Bên A' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Chức vụ:</span>
                ${renderInlineInput('repRole', s.repRole, { extraClass: 'is-grow is-no-dots-when-filled', placeholder: 'Quản lý siêu thị.', ariaLabel: 'Chức vụ người đại diện Bên A' })}
              </div>

              <div class="bb-line bb-gap-top"><strong>Bên B:</strong> Khách hàng</div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Tên khách hàng:</span>
                ${renderInlineInput('custName', s.custName, { extraClass: 'is-grow is-bold-val', autoCap: true, syncKey: 'custName', placeholder: 'Nhập họ tên khách hàng...', ariaLabel: 'Tên khách hàng' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Công ty (nếu có):</span>
                ${renderInlineTextarea('custCompany', s.custCompany, { extraClass: 'is-grow', placeholder: 'Nhập tên công ty (nếu có)...', ariaLabel: 'Công ty khách hàng' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Mã số thuế (nếu có):</span>
                ${renderInlineInput('custTax', s.custTax, { extraClass: 'is-grow', placeholder: 'Nhập mã số thuế (nếu có)...', ariaLabel: 'Mã số thuế khách hàng' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Số CMND:</span>
                ${renderInlineInput('custIdCard', s.custIdCard, { extraClass: 'is-grow', placeholder: 'Nhập số CMND / CCCD...', ariaLabel: 'Số CMND / CCCD' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Địa chỉ:</span>
                ${renderInlineTextarea('custAddress', s.custAddress, { extraClass: 'is-grow', placeholder: 'Nhập địa chỉ khách hàng...', ariaLabel: 'Địa chỉ khách hàng' })}
              </div>

              <div class="bb-line bb-flex-line">
                <span class="bb-lbl">Số điện thoại liên lạc:</span>
                ${renderInlineInput('custPhone', s.custPhone, { extraClass: 'is-grow', inputMode: 'tel', placeholder: 'Nhập số điện thoại liên lạc...', ariaLabel: 'Số điện thoại liên lạc' })}
              </div>

              <div class="bb-section-head">Chúng tôi (bên A và bên B) cùng xác nhận sự việc như sau:</div>
              <div class="bb-line">Hôm nay, <strong>Bên B</strong> có mua sản phẩm Apple tại cửa hàng của <strong>Bên A</strong>, chi tiết sản phẩm như sau:</div>

              <div class="bb-line bb-dual-line">
                <div class="bb-dual-part is-major">
                  <span class="bb-lbl">Tên hàng hóa:</span>
                  ${renderInlineInput('productName', s.productName, { extraClass: 'is-grow is-bold-val', placeholder: 'VD: iPhone 16 Pro Max 256GB...', ariaLabel: 'Tên hàng hóa' })}
                </div>
                <div class="bb-dual-part is-minor">
                  <span class="bb-lbl">Imei:</span>
                  ${renderInlineInput('productImei', s.productImei, { extraClass: 'is-grow', placeholder: 'Nhập số IMEI / Serial...', ariaLabel: 'Số IMEI' })}
                </div>
              </div>

              <div class="bb-line bb-dual-line">
                <div class="bb-dual-part is-half">
                  <span class="bb-lbl">Số hóa đơn:</span>
                  ${renderInlineInput('invoiceNo', s.invoiceNo, { extraClass: 'is-grow', placeholder: 'Nhập số hóa đơn...', ariaLabel: 'Số hóa đơn' })}
                </div>
                <div class="bb-dual-part is-half">
                  <span class="bb-lbl">Ngày hóa đơn:</span>
                  ${renderInlineInput('invoiceDate', s.invoiceDate, { extraClass: 'is-grow', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày hóa đơn' })}
                </div>
              </div>

              <div class="bb-line bb-status-line">
                <strong>Tình trạng hàng hóa:&nbsp;&nbsp;CÒN NGUYÊN SEAL, CHƯA KHUI</strong>
              </div>

              <div class="bb-line bb-para">
                <strong>Bên B</strong> có yêu cầu Nhân Viên Siêu Thị <strong>Bên A</strong> <strong class="bb-underline">không khui hộp/thùng để kiểm tra</strong>.
              </div>

              <div class="bb-line bb-para">
                Nếu khi về sản phẩm có phát sinh cấn, trầy, bể, vỡ, không đủ phụ kiện,… <strong>Bên B</strong> đồng ý chấp nhận và <strong>Bên A</strong> sẽ không chịu trách nhiệm về những vấn đề phát sinh sau khi <strong>Bên B</strong> rời khỏi cửa hàng. Biên bản này lập ra 02 bản, mỗi bên giữ 01 bản.
              </div>

              <div class="bb-line bb-para bb-gap-top">
                Chúng tôi cam kết sự việc mô tả trên biên bản hoàn toàn có thật, trường hợp có sai sót, chúng tôi xin chịu trách nhiệm trước pháp luật.
              </div>

              <div class="bb-sig-grid">
                <div class="bb-sig-col">
                  <div class="bb-sig-title">Đại diện Bên A</div>
                  <div class="bb-sig-note">(Ký và ghi rõ họ tên)</div>
                  <div class="bb-sig-space"></div>
                  <div class="bb-sig-name" data-bb-sync-target="repName">${escapeHtml(s.repName || '')}</div>
                </div>
                <div class="bb-sig-col">
                  <div class="bb-sig-title">Đại diện Bên B</div>
                  <div class="bb-sig-note">(Ký và ghi rõ họ tên)</div>
                  <div class="bb-sig-space"></div>
                  <div class="bb-sig-name" data-bb-sync-target="custName">${escapeHtml(s.custName || '')}</div>
                </div>
              </div>
            </div>
          </div>
        `;
      },
      buildPrintHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        return `
          <div class="bb-a4-print-page">
            <div class="bb-tpl-apple">
              <table class="bb-hdr-table">
                <colgroup>
                  <col class="bb-hdr-c1">
                  <col class="bb-hdr-c2">
                  <col class="bb-hdr-c3">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-hdr-td bb-hdr-logo-td">
                      <div class="bb-hdr-logo-box">
                        ${BB_SVG_BLACK_BG}
                        <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                      </div>
                    </td>
                    <td class="bb-hdr-td bb-hdr-mid-td">
                      <div class="bb-hdr-phuluc">PHỤ LỤC 01</div>
                      <div class="bb-hdr-sub">BIÊN BẢN XÁC NHẬN TÌNH<br>TRẠNG HÀNG HÓA</div>
                    </td>
                    <td class="bb-hdr-td bb-hdr-right-td">
                      <div class="bb-hdr-code">TGDĐ-ĐMX/2019/CS05</div>
                      <div class="bb-hdr-meta">Ban hành lần: 02</div>
                      <div class="bb-hdr-meta">Trang: 1/1</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <h1 class="bb-doc-title">BIÊN BẢN XÁC NHẬN KHÔNG KHUI SEAL SẢN PHẨM APPLE</h1>

              <div class="bb-doc-body">
                <div class="bb-line bb-time-line">
                  <span>Hôm nay, vào lúc</span>
                  ${renderPrintField(s.hour, 'is-w-xs is-center')}
                  <span>giờ</span>
                  ${renderPrintField(s.minute, 'is-w-xs is-center')}
                  <span>phút, ngày</span>
                  ${renderPrintField(s.day, 'is-w-xs is-center')}
                  <span>tháng</span>
                  ${renderPrintField(s.month, 'is-w-xs is-center')}
                  <span>năm</span>
                  ${renderPrintField(s.year, 'is-w-sm is-center')}
                </div>

                <div class="bb-line">Tại Cửa hàng/Chi Nhánh Công Ty Cổ Phần Thế giới Di động</div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Địa chỉ:</span>
                  ${renderPrintField(s.storeAddress, 'is-grow')}
                </div>

                <div class="bb-section-head">Chúng tôi gồm:</div>
                <div class="bb-line"><strong>Bên A:</strong> Đại diện công ty Cổ Phần Thế giới di động</div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Người đại diện:</span>
                  ${renderPrintField(s.repName, 'is-grow is-bold-val')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Mã số nhân viên:</span>
                  ${renderPrintField(s.repMsnv, 'is-grow')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Chức vụ:</span>
                  ${renderPrintField(s.repRole, 'is-grow is-no-dots-when-filled')}
                </div>

                <div class="bb-line bb-gap-top"><strong>Bên B:</strong> Khách hàng</div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Tên khách hàng:</span>
                  ${renderPrintField(s.custName, 'is-grow is-bold-val')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Công ty (nếu có):</span>
                  ${renderPrintField(s.custCompany, 'is-grow')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Mã số thuế (nếu có):</span>
                  ${renderPrintField(s.custTax, 'is-grow')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Số CMND:</span>
                  ${renderPrintField(s.custIdCard, 'is-grow')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Địa chỉ:</span>
                  ${renderPrintField(s.custAddress, 'is-grow')}
                </div>

                <div class="bb-line bb-flex-line">
                  <span class="bb-lbl">Số điện thoại liên lạc:</span>
                  ${renderPrintField(s.custPhone, 'is-grow')}
                </div>

                <div class="bb-section-head">Chúng tôi (bên A và bên B) cùng xác nhận sự việc như sau:</div>
                <div class="bb-line">Hôm nay, <strong>Bên B</strong> có mua sản phẩm Apple tại cửa hàng của <strong>Bên A</strong>, chi tiết sản phẩm như sau:</div>

                <div class="bb-line bb-dual-line">
                  <div class="bb-dual-part is-major">
                    <span class="bb-lbl">Tên hàng hóa:</span>
                    ${renderPrintField(s.productName, 'is-grow is-bold-val')}
                  </div>
                  <div class="bb-dual-part is-minor">
                    <span class="bb-lbl">Imei:</span>
                    ${renderPrintField(s.productImei, 'is-grow')}
                  </div>
                </div>

                <div class="bb-line bb-dual-line">
                  <div class="bb-dual-part is-half">
                    <span class="bb-lbl">Số hóa đơn:</span>
                    ${renderPrintField(s.invoiceNo, 'is-grow')}
                  </div>
                  <div class="bb-dual-part is-half">
                    <span class="bb-lbl">Ngày hóa đơn:</span>
                    ${renderPrintField(s.invoiceDate, 'is-grow')}
                  </div>
                </div>

                <div class="bb-line bb-status-line">
                  <strong>Tình trạng hàng hóa:&nbsp;&nbsp;CÒN NGUYÊN SEAL, CHƯA KHUI</strong>
                </div>

                <div class="bb-line bb-para">
                  <strong>Bên B</strong> có yêu cầu Nhân Viên Siêu Thị <strong>Bên A</strong> <strong class="bb-underline">không khui hộp/thùng để kiểm tra</strong>.
                </div>

                <div class="bb-line bb-para">
                  Nếu khi về sản phẩm có phát sinh cấn, trầy, bể, vỡ, không đủ phụ kiện,… <strong>Bên B</strong> đồng ý chấp nhận và <strong>Bên A</strong> sẽ không chịu trách nhiệm về những vấn đề phát sinh sau khi <strong>Bên B</strong> rời khỏi cửa hàng. Biên bản này lập ra 02 bản, mỗi bên giữ 01 bản.
                </div>

                <div class="bb-line bb-para bb-gap-top">
                  Chúng tôi cam kết sự việc mô tả trên biên bản hoàn toàn có thật, trường hợp có sai sót, chúng tôi xin chịu trách nhiệm trước pháp luật.
                </div>

                <div class="bb-sig-grid">
                  <div class="bb-sig-col">
                    <div class="bb-sig-title">Đại diện Bên A</div>
                    <div class="bb-sig-note">(Ký và ghi rõ họ tên)</div>
                    <div class="bb-sig-space"></div>
                    <div class="bb-sig-name">${escapeHtml(s.repName || '')}</div>
                  </div>
                  <div class="bb-sig-col">
                    <div class="bb-sig-title">Đại diện Bên B</div>
                    <div class="bb-sig-note">(Ký và ghi rõ họ tên)</div>
                    <div class="bb-sig-space"></div>
                    <div class="bb-sig-name">${escapeHtml(s.custName || '')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    },
    {
      id: 'ban_tuong_trinh_su_viec',
      name: 'Bản tường trình sự việc',
      code: 'Biểu mẫu: F-KL-01 • Ban hành lần: 01',
      printTitle: 'BẢN TƯỜNG TRÌNH SỰ VIỆC',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        const todayStr = `${t.day}/${t.month}/${t.year}`;
        return {
          msnv: '',
          unit: '',
          empName: '',
          department: '',
          position: '',
          reportDate: isBlankReset ? '' : todayStr,
          content: '',
          signName: '',
          signDate: isBlankReset ? '' : todayStr
        };
      },
      buildEditorHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        const contentVal = String(s.content || '');
        const contentFilled = filledCls(contentVal);
        return `
          <div class="bb-tpl-tuongtrinh">
            <table class="bb-tt-hdr-table">
              <colgroup>
                <col class="bb-tt-hc1">
                <col class="bb-tt-hc2">
                <col class="bb-tt-hc3">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-tt-hdr-td bb-tt-logo-td">
                    <div class="bb-tt-logo-box">
                      ${BB_SVG_BLACK_BG}
                      <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                    </div>
                  </td>
                  <td class="bb-tt-hdr-td bb-tt-title-td">
                    <div class="bb-tt-title">BẢN TƯỜNG TRÌNH SỰ VIỆC</div>
                  </td>
                  <td class="bb-tt-hdr-td bb-tt-meta-td">
                    <div class="bb-tt-meta-top">Biểu mẫu: <strong>F-KL -01</strong></div>
                    <div class="bb-tt-meta-bot">Ban hành lần : 01</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <table class="bb-tt-info-table">
              <colgroup>
                <col class="bb-tt-ic1">
                <col class="bb-tt-ic2">
                <col class="bb-tt-ic3">
                <col class="bb-tt-ic4">
                <col class="bb-tt-ic5">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-tt-lbl-td">MSNV</td>
                  <td class="bb-tt-val-td">
                    ${renderInlineInput('msnv', s.msnv, { extraClass: 'bb-tt-input is-grow', placeholder: 'Nhập MSNV...', ariaLabel: 'MSNV' })}
                  </td>
                  <td class="bb-tt-gap-td"></td>
                  <td class="bb-tt-lbl-td">Đơn vị</td>
                  <td class="bb-tt-val-td">
                    ${renderInlineInput('unit', s.unit, { extraClass: 'bb-tt-input is-grow', placeholder: 'Nhập đơn vị...', ariaLabel: 'Đơn vị' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-tt-lbl-td">Họ tên nhân viên</td>
                  <td class="bb-tt-val-td">
                    ${renderInlineInput('empName', s.empName, { extraClass: 'bb-tt-input is-grow is-bold-val', autoCap: true, syncKey: 'ttEmpName', placeholder: 'Nhập họ tên nhân viên...', ariaLabel: 'Họ tên nhân viên' })}
                  </td>
                  <td class="bb-tt-gap-td"></td>
                  <td class="bb-tt-lbl-td">Bộ phận / Phòng ban</td>
                  <td class="bb-tt-val-td">
                    ${renderInlineInput('department', s.department, { extraClass: 'bb-tt-input is-grow', placeholder: 'Nhập bộ phận / phòng ban...', ariaLabel: 'Bộ phận / Phòng ban' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-tt-lbl-td">Vị trí</td>
                  <td class="bb-tt-val-td">
                    ${renderInlineInput('position', s.position, { extraClass: 'bb-tt-input is-grow', placeholder: 'Nhập vị trí công tác...', ariaLabel: 'Vị trí' })}
                  </td>
                  <td class="bb-tt-gap-td"></td>
                  <td class="bb-tt-lbl-td">Ngày</td>
                  <td class="bb-tt-val-td">
                    ${renderInlineInput('reportDate', s.reportDate, { extraClass: 'bb-tt-input is-grow', syncKey: 'ttReportDate', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày lập bản tường trình' })}
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="bb-tt-body-label">Nội dung tường trình</div>
            <div class="bb-tt-ruled-box">
              <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(BB_TUONG_TRINH_LINES)}</div>
              <textarea class="bb-tt-ruled-ta${contentFilled}" data-bb-field="content" data-bb-keep-on-focus="1" placeholder="Bấm vào đây để gõ nội dung tường trình trực tiếp (hoặc để trống để in giấy chấm bi viết tay)..." aria-label="Nội dung tường trình">${escapeHtml(contentVal)}</textarea>
            </div>

            <div class="bb-tt-pledge">
              Tôi cam đoan đã tường trình đúng sự việc, nếu có bất cứ điều gì gian dối, tôi xin chịu hoàn toàn trách nhiệm.
            </div>

            <table class="bb-tt-sig-table">
              <colgroup>
                <col class="bb-tt-sc1">
                <col class="bb-tt-sc2">
                <col class="bb-tt-sc3">
                <col class="bb-tt-sc4">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-tt-sig-lbl">
                    <div>Nhân viên ký tên</div>
                    <div>(Ghi rõ họ tên )</div>
                  </td>
                  <td class="bb-tt-sig-val">
                    <input type="text" class="bb-inline-input bb-tt-input bb-tt-sig-input is-grow is-center is-bold-val bb-auto-cap${filledCls(s.signName)}" data-bb-field="signName" data-bb-cap="1" data-bb-sync-input="ttEmpName" value="${escapeHtml(s.signName || '')}" placeholder="Ký &amp; ghi rõ họ tên..." autocomplete="off" aria-label="Nhân viên ký tên">
                  </td>
                  <td class="bb-tt-sig-date-lbl">Ngày:</td>
                  <td class="bb-tt-sig-val">
                    <input type="text" class="bb-inline-input bb-tt-input bb-tt-sig-input is-grow is-center${filledCls(s.signDate)}" data-bb-field="signDate" data-bb-sync-input="ttReportDate" value="${escapeHtml(s.signDate || '')}" placeholder="DD/MM/YYYY" autocomplete="off" aria-label="Ngày ký tên">
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        `;
      },
      buildPrintHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        const contentVal = String(s.content || '');
        const lineCount = Math.max(BB_TUONG_TRINH_LINES, contentVal ? contentVal.split(/\r?\n/).length : BB_TUONG_TRINH_LINES);
        return `
          <div class="bb-a4-print-page bb-a4-print-tt">
            <div class="bb-tpl-tuongtrinh">
              <table class="bb-tt-hdr-table">
                <colgroup>
                  <col class="bb-tt-hc1">
                  <col class="bb-tt-hc2">
                  <col class="bb-tt-hc3">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-tt-hdr-td bb-tt-logo-td">
                      <div class="bb-tt-logo-box">
                        ${BB_SVG_BLACK_BG}
                        <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                      </div>
                    </td>
                    <td class="bb-tt-hdr-td bb-tt-title-td">
                      <div class="bb-tt-title">BẢN TƯỜNG TRÌNH SỰ VIỆC</div>
                    </td>
                    <td class="bb-tt-hdr-td bb-tt-meta-td">
                      <div class="bb-tt-meta-top">Biểu mẫu: <strong>F-KL -01</strong></div>
                      <div class="bb-tt-meta-bot">Ban hành lần : 01</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table class="bb-tt-info-table">
                <colgroup>
                  <col class="bb-tt-ic1">
                  <col class="bb-tt-ic2">
                  <col class="bb-tt-ic3">
                  <col class="bb-tt-ic4">
                  <col class="bb-tt-ic5">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-tt-lbl-td">MSNV</td>
                    <td class="bb-tt-val-td bb-tt-p-val">${escapeHtml(s.msnv || '') || '&nbsp;'}</td>
                    <td class="bb-tt-gap-td"></td>
                    <td class="bb-tt-lbl-td">Đơn vị</td>
                    <td class="bb-tt-val-td bb-tt-p-val">${escapeHtml(s.unit || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-tt-lbl-td">Họ tên nhân viên</td>
                    <td class="bb-tt-val-td bb-tt-p-val is-bold-val">${escapeHtml(s.empName || '') || '&nbsp;'}</td>
                    <td class="bb-tt-gap-td"></td>
                    <td class="bb-tt-lbl-td">Bộ phận / Phòng ban</td>
                    <td class="bb-tt-val-td bb-tt-p-val">${escapeHtml(s.department || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-tt-lbl-td">Vị trí</td>
                    <td class="bb-tt-val-td bb-tt-p-val">${escapeHtml(s.position || '') || '&nbsp;'}</td>
                    <td class="bb-tt-gap-td"></td>
                    <td class="bb-tt-lbl-td">Ngày</td>
                    <td class="bb-tt-val-td bb-tt-p-val">${escapeHtml(s.reportDate || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>

              <div class="bb-tt-body-label">Nội dung tường trình</div>
              <div class="bb-tt-ruled-box is-print">
                <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(lineCount)}</div>
                <div class="bb-tt-ruled-print-text">${escapeHtml(contentVal)}</div>
              </div>

              <div class="bb-tt-pledge">
                Tôi cam đoan đã tường trình đúng sự việc, nếu có bất cứ điều gì gian dối, tôi xin chịu hoàn toàn trách nhiệm.
              </div>

              <table class="bb-tt-sig-table">
                <colgroup>
                  <col class="bb-tt-sc1">
                  <col class="bb-tt-sc2">
                  <col class="bb-tt-sc3">
                  <col class="bb-tt-sc4">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-tt-sig-lbl">
                      <div>Nhân viên ký tên</div>
                      <div>(Ghi rõ họ tên )</div>
                    </td>
                    <td class="bb-tt-sig-val bb-tt-p-sig-val is-bold-val">${escapeHtml(s.signName || '') || '&nbsp;'}</td>
                    <td class="bb-tt-sig-date-lbl">Ngày:</td>
                    <td class="bb-tt-sig-val bb-tt-p-sig-val">${escapeHtml(s.signDate || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    },
    {
      id: 'bien_ban_xu_ly_ky_luat',
      name: 'Biên bản xử lý kỷ luật',
      code: 'Biểu mẫu: F-06-03 • Ban hành lần: 01',
      printTitle: 'BIÊN BẢN XỬ LÝ KỶ LUẬT',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        const todayStr = `${t.day}/${t.month}/${t.year}`;
        return {
          msnv: '',
          unit: '',
          empName: '',
          department: '',
          position: '',
          reportDate: isBlankReset ? '' : todayStr,
          violationContent: '',
          optKhienTrachMieng: false,
          optKhienTrachVanBan: false,
          optKhienTrachLanCuoi: false,
          optChuyenCongViec: false,
          effectiveMonths: '',
          empSignName: '',
          empSignDate: isBlankReset ? '' : todayStr,
          managerSignName: '',
          managerSignDate: '',
          hrSignName: '',
          hrSignDate: ''
        };
      },
      buildEditorHtml(s) {
        const contentVal = String(s.violationContent || '');
        const contentFilled = filledCls(contentVal);
        const penaltiesHtml = BB_KL_PENALTIES.map(opt => {
          const checked = !!s[opt.key];
          return `
            <label class="bb-kl-chk-row${checked ? ' is-checked' : ''}">
              <input type="checkbox" class="bb-kl-chk-native" data-bb-chk="${opt.key}"${checked ? ' checked' : ''}>
              <span class="bb-kl-chk-box" aria-hidden="true">${checked ? '&#10003;' : ''}</span>
              <span class="bb-kl-chk-text">${escapeHtml(opt.label)}</span>
            </label>`;
        }).join('');

        return `
          <div class="bb-tpl-kyluat">
            <table class="bb-kl-hdr-table">
              <colgroup>
                <col class="bb-kl-hc1">
                <col class="bb-kl-hc2">
                <col class="bb-kl-hc3">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-kl-hdr-td bb-kl-logo-td">
                    <div class="bb-kl-logo-box">
                      ${BB_KL_WORDMARK_SVG}
                    </div>
                  </td>
                  <td class="bb-kl-hdr-td bb-kl-title-td">
                    <div class="bb-kl-title">BIÊN BẢN XỬ LÝ KỶ LUẬT</div>
                  </td>
                  <td class="bb-kl-hdr-td bb-kl-meta-td">
                    <div class="bb-kl-meta-top">Biểu mẫu: <strong>F-06-03</strong></div>
                    <div class="bb-kl-meta-bot">Ban hành lần : 01</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <table class="bb-kl-info-table">
              <colgroup>
                <col class="bb-kl-ic1">
                <col class="bb-kl-ic2">
                <col class="bb-kl-ic3">
                <col class="bb-kl-ic4">
                <col class="bb-kl-ic5">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-kl-lbl-td">MSNV</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('msnv', s.msnv, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập MSNV...', ariaLabel: 'MSNV' })}
                  </td>
                  <td class="bb-kl-gap-td"></td>
                  <td class="bb-kl-lbl-td">Đơn vị</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('unit', s.unit, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập đơn vị...', ariaLabel: 'Đơn vị' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-kl-lbl-td">Họ tên nhân viên</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('empName', s.empName, { extraClass: 'bb-kl-input is-grow is-bold-val', autoCap: true, syncKey: 'klEmpName', placeholder: 'Nhập họ tên nhân viên...', ariaLabel: 'Họ tên nhân viên' })}
                  </td>
                  <td class="bb-kl-gap-td"></td>
                  <td class="bb-kl-lbl-td">Bộ phận / Phòng ban</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('department', s.department, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập bộ phận / phòng ban...', ariaLabel: 'Bộ phận / Phòng ban' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-kl-lbl-td">Vị trí</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('position', s.position, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập vị trí công tác...', ariaLabel: 'Vị trí' })}
                  </td>
                  <td class="bb-kl-gap-td"></td>
                  <td class="bb-kl-lbl-td">Ngày</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('reportDate', s.reportDate, { extraClass: 'bb-kl-input is-grow', syncKey: 'klReportDate', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày lập biên bản' })}
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="bb-kl-sec-title">Nội dung vi phạm</div>
            <div class="bb-kl-ruled-box">
              <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(BB_KY_LUAT_LINES, 'bb-kl-ruled-row')}</div>
              <textarea class="bb-kl-ruled-ta${contentFilled}" data-bb-field="violationContent" data-bb-keep-on-focus="1" placeholder="Bấm vào đây để gõ nội dung vi phạm trực tiếp (hoặc để trống để in giấy chấm bi viết tay)..." aria-label="Nội dung vi phạm">${escapeHtml(contentVal)}</textarea>
            </div>

            <div class="bb-kl-sec-title">Đề nghị hình thức xử lý kỷ luật</div>
            <div class="bb-kl-chk-list">
              ${penaltiesHtml}
            </div>

            <div class="bb-kl-note-line bb-kl-effective-line">
              <span>Biên bản này có hiệu lực trong thời gian</span>
              ${renderInlineInput('effectiveMonths', s.effectiveMonths, { extraClass: 'bb-kl-months-input is-center is-bold-val', inputMode: 'numeric', maxLength: 3, placeholder: '...', ariaLabel: 'Số tháng hiệu lực' })}
              <span>tháng, tham chiếu khi đánh giá năng lực nhân viên</span>
            </div>

            <div class="bb-kl-note-line bb-kl-commit-line">
              Tôi đã được thông báo về vi phạm nói trên và cam kết sửa đổi hành vi, thái độ hành xử của tôi.
            </div>

            <table class="bb-kl-sig-table">
              <colgroup>
                <col class="bb-kl-sc1">
                <col class="bb-kl-sc2">
                <col class="bb-kl-sc3">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-kl-sig-td">
                    <div class="bb-kl-sig-cell-flex">
                      <span class="bb-kl-sig-lbl">Nhân viên:</span>
                      <input type="text" class="bb-inline-input bb-kl-box-input is-grow is-bold-val bb-auto-cap${filledCls(s.empSignName)}" data-bb-field="empSignName" data-bb-cap="1" data-bb-sync-input="klEmpName" value="${escapeHtml(s.empSignName || '')}" placeholder="Ký &amp; ghi rõ họ tên..." autocomplete="off" aria-label="Nhân viên ký tên">
                    </div>
                  </td>
                  <td class="bb-kl-sig-td bb-kl-sig-date-lbl">Ngày:</td>
                  <td class="bb-kl-sig-td bb-kl-sig-date-td">
                    <input type="text" class="bb-inline-input bb-kl-box-input is-grow is-center${filledCls(s.empSignDate)}" data-bb-field="empSignDate" data-bb-sync-input="klReportDate" value="${escapeHtml(s.empSignDate || '')}" placeholder="DD/MM/YYYY" autocomplete="off" aria-label="Ngày nhân viên ký">
                  </td>
                </tr>
                <tr>
                  <td class="bb-kl-sig-td">
                    <div class="bb-kl-sig-cell-flex">
                      <span class="bb-kl-sig-lbl">Trưởng đơn vị / Trưởng bộ phận:</span>
                      <input type="text" class="bb-inline-input bb-kl-box-input is-grow is-bold-val bb-auto-cap${filledCls(s.managerSignName)}" data-bb-field="managerSignName" data-bb-cap="1" value="${escapeHtml(s.managerSignName || '')}" placeholder="Ký &amp; ghi rõ họ tên..." autocomplete="off" aria-label="Trưởng đơn vị / Trưởng bộ phận">
                    </div>
                  </td>
                  <td class="bb-kl-sig-td bb-kl-sig-date-lbl">Ngày:</td>
                  <td class="bb-kl-sig-td bb-kl-sig-date-td">
                    <input type="text" class="bb-inline-input bb-kl-box-input is-grow is-center${filledCls(s.managerSignDate)}" data-bb-field="managerSignDate" value="${escapeHtml(s.managerSignDate || '')}" placeholder="DD/MM/YYYY" autocomplete="off" aria-label="Ngày trưởng đơn vị ký">
                  </td>
                </tr>
                <tr>
                  <td class="bb-kl-sig-td">
                    <div class="bb-kl-sig-cell-flex">
                      <span class="bb-kl-sig-lbl">Trưởng phòng Nhân sự:</span>
                      <input type="text" class="bb-inline-input bb-kl-box-input is-grow is-bold-val bb-auto-cap${filledCls(s.hrSignName)}" data-bb-field="hrSignName" data-bb-cap="1" value="${escapeHtml(s.hrSignName || '')}" placeholder="Ký &amp; ghi rõ họ tên..." autocomplete="off" aria-label="Trưởng phòng Nhân sự">
                    </div>
                  </td>
                  <td class="bb-kl-sig-td bb-kl-sig-date-lbl">Ngày:</td>
                  <td class="bb-kl-sig-td bb-kl-sig-date-td">
                    <input type="text" class="bb-inline-input bb-kl-box-input is-grow is-center${filledCls(s.hrSignDate)}" data-bb-field="hrSignDate" value="${escapeHtml(s.hrSignDate || '')}" placeholder="DD/MM/YYYY" autocomplete="off" aria-label="Ngày trưởng phòng Nhân sự ký">
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        `;
      },
      buildPrintHtml(s) {
        const contentVal = String(s.violationContent || '');
        const lineCount = Math.max(BB_KY_LUAT_LINES, contentVal ? contentVal.split(/\r?\n/).length : BB_KY_LUAT_LINES);
        const penaltiesHtml = BB_KL_PENALTIES.map(opt => {
          const checked = !!s[opt.key];
          return `
            <div class="bb-kl-chk-row${checked ? ' is-checked' : ''}">
              <span class="bb-kl-chk-box">${checked ? '&#10003;' : ''}</span>
              <span class="bb-kl-chk-text">${escapeHtml(opt.label)}</span>
            </div>`;
        }).join('');
        const monthsVal = String(s.effectiveMonths || '').trim();

        return `
          <div class="bb-a4-print-page bb-a4-print-kl">
            <div class="bb-tpl-kyluat">
              <table class="bb-kl-hdr-table">
                <colgroup>
                  <col class="bb-kl-hc1">
                  <col class="bb-kl-hc2">
                  <col class="bb-kl-hc3">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-kl-hdr-td bb-kl-logo-td">
                      <div class="bb-kl-logo-box">
                        ${BB_KL_WORDMARK_SVG}
                      </div>
                    </td>
                    <td class="bb-kl-hdr-td bb-kl-title-td">
                      <div class="bb-kl-title">BIÊN BẢN XỬ LÝ KỶ LUẬT</div>
                    </td>
                    <td class="bb-kl-hdr-td bb-kl-meta-td">
                      <div class="bb-kl-meta-top">Biểu mẫu: <strong>F-06-03</strong></div>
                      <div class="bb-kl-meta-bot">Ban hành lần : 01</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table class="bb-kl-info-table">
                <colgroup>
                  <col class="bb-kl-ic1">
                  <col class="bb-kl-ic2">
                  <col class="bb-kl-ic3">
                  <col class="bb-kl-ic4">
                  <col class="bb-kl-ic5">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-kl-lbl-td">MSNV</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.msnv || '') || '&nbsp;'}</td>
                    <td class="bb-kl-gap-td"></td>
                    <td class="bb-kl-lbl-td">Đơn vị</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.unit || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-kl-lbl-td">Họ tên nhân viên</td>
                    <td class="bb-kl-val-td bb-kl-p-val is-bold-val">${escapeHtml(s.empName || '') || '&nbsp;'}</td>
                    <td class="bb-kl-gap-td"></td>
                    <td class="bb-kl-lbl-td">Bộ phận / Phòng ban</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.department || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-kl-lbl-td">Vị trí</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.position || '') || '&nbsp;'}</td>
                    <td class="bb-kl-gap-td"></td>
                    <td class="bb-kl-lbl-td">Ngày</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.reportDate || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>

              <div class="bb-kl-sec-title">Nội dung vi phạm</div>
              <div class="bb-kl-ruled-box">
                <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(lineCount, 'bb-kl-ruled-row')}</div>
                <div class="bb-kl-ruled-print-text">${escapeHtml(contentVal)}</div>
              </div>

              <div class="bb-kl-sec-title">Đề nghị hình thức xử lý kỷ luật</div>
              <div class="bb-kl-chk-list">
                ${penaltiesHtml}
              </div>

              <div class="bb-kl-note-line bb-kl-effective-line">
                <span>Biên bản này có hiệu lực trong thời gian</span>
                <span class="bb-kl-p-months${monthsVal ? ' is-bold-val' : ''}">${monthsVal ? escapeHtml(monthsVal) : '&nbsp;'}</span>
                <span>tháng, tham chiếu khi đánh giá năng lực nhân viên</span>
              </div>

              <div class="bb-kl-note-line bb-kl-commit-line">
                Tôi đã được thông báo về vi phạm nói trên và cam kết sửa đổi hành vi, thái độ hành xử của tôi.
              </div>

              <table class="bb-kl-sig-table">
                <colgroup>
                  <col class="bb-kl-sc1">
                  <col class="bb-kl-sc2">
                  <col class="bb-kl-sc3">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-kl-sig-td">
                      <span class="bb-kl-sig-lbl">Nhân viên:</span>
                      <span class="bb-kl-p-sig-name">${escapeHtml(s.empSignName || '')}</span>
                    </td>
                    <td class="bb-kl-sig-td bb-kl-sig-date-lbl">Ngày:</td>
                    <td class="bb-kl-sig-td bb-kl-p-sig-date">${escapeHtml(s.empSignDate || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-kl-sig-td">
                      <span class="bb-kl-sig-lbl">Trưởng đơn vị / Trưởng bộ phận:</span>
                      <span class="bb-kl-p-sig-name">${escapeHtml(s.managerSignName || '')}</span>
                    </td>
                    <td class="bb-kl-sig-td bb-kl-sig-date-lbl">Ngày:</td>
                    <td class="bb-kl-sig-td bb-kl-p-sig-date">${escapeHtml(s.managerSignDate || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-kl-sig-td">
                      <span class="bb-kl-sig-lbl">Trưởng phòng Nhân sự:</span>
                      <span class="bb-kl-p-sig-name">${escapeHtml(s.hrSignName || '')}</span>
                    </td>
                    <td class="bb-kl-sig-td bb-kl-sig-date-lbl">Ngày:</td>
                    <td class="bb-kl-sig-td bb-kl-p-sig-date">${escapeHtml(s.hrSignDate || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    },
    {
      id: 'bang_cam_ket',
      name: 'Bảng cam kết',
      code: 'Biểu mẫu: F-03-13 • Ban hành lần: 01',
      printTitle: 'BẢNG CAM KẾT',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        const todayStr = `${t.day}/${t.month}/${t.year}`;
        return {
          msnv: '',
          unit: '',
          empName: '',
          department: '',
          position: '',
          reportDate: isBlankReset ? '' : todayStr,
          content: '',
          signPlace: '',
          signDay: isBlankReset ? '' : t.day,
          signMonth: isBlankReset ? '' : t.month,
          signYear: isBlankReset ? '' : t.year
        };
      },
      buildEditorHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        const contentVal = String(s.content || '');
        const contentFilled = filledCls(contentVal);
        return `
          <div class="bb-tpl-camket">
            <table class="bb-kl-hdr-table">
              <colgroup>
                <col class="bb-kl-hc1">
                <col class="bb-kl-hc2">
                <col class="bb-kl-hc3">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-kl-hdr-td bb-tt-logo-td">
                    <div class="bb-tt-logo-box">
                      ${BB_SVG_BLACK_BG}
                      <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                    </div>
                  </td>
                  <td class="bb-kl-hdr-td bb-kl-title-td">
                    <div class="bb-kl-title">BẢNG CAM KẾT</div>
                  </td>
                  <td class="bb-kl-hdr-td bb-kl-meta-td">
                    <div class="bb-kl-meta-top">Biểu mẫu: <strong>F-03-13</strong></div>
                    <div class="bb-kl-meta-bot">Ban hành lần : 01</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <table class="bb-kl-info-table">
              <colgroup>
                <col class="bb-kl-ic1">
                <col class="bb-kl-ic2">
                <col class="bb-kl-ic3">
                <col class="bb-kl-ic4">
                <col class="bb-kl-ic5">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-kl-lbl-td">MSNV</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('msnv', s.msnv, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập MSNV...', ariaLabel: 'MSNV' })}
                  </td>
                  <td class="bb-kl-gap-td"></td>
                  <td class="bb-kl-lbl-td">Đơn vị</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('unit', s.unit, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập đơn vị...', ariaLabel: 'Đơn vị' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-kl-lbl-td">Họ tên nhân viên</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('empName', s.empName, { extraClass: 'bb-kl-input is-grow is-bold-val', autoCap: true, syncKey: 'ckEmpName', placeholder: 'Nhập họ tên nhân viên...', ariaLabel: 'Họ tên nhân viên' })}
                  </td>
                  <td class="bb-kl-gap-td"></td>
                  <td class="bb-kl-lbl-td">Bộ phận / Phòng ban</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('department', s.department, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập bộ phận / phòng ban...', ariaLabel: 'Bộ phận / Phòng ban' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-kl-lbl-td">Vị trí</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('position', s.position, { extraClass: 'bb-kl-input is-grow', placeholder: 'Nhập vị trí công tác...', ariaLabel: 'Vị trí' })}
                  </td>
                  <td class="bb-kl-gap-td"></td>
                  <td class="bb-kl-lbl-td">Ngày</td>
                  <td class="bb-kl-val-td">
                    ${renderInlineInput('reportDate', s.reportDate, { extraClass: 'bb-kl-input is-grow', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày lập bảng cam kết' })}
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="bb-kl-sec-title">Nội dung:</div>
            <div class="bb-ck-ruled-box">
              <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(BB_CAM_KET_LINES, 'bb-ck-ruled-row')}</div>
              <textarea class="bb-ck-ruled-ta${contentFilled}" data-bb-field="content" data-bb-keep-on-focus="1" placeholder="Bấm vào đây để gõ nội dung cam kết trực tiếp (hoặc để trống để in giấy chấm bi viết tay)..." aria-label="Nội dung cam kết">${escapeHtml(contentVal)}</textarea>
            </div>

            <div class="bb-ck-footer">
              <div class="bb-ck-date-line">
                ${renderInlineInput('signPlace', s.signPlace, { extraClass: 'bb-ck-place-input is-center', autoCap: true, placeholder: 'Địa điểm', ariaLabel: 'Địa điểm ký cam kết' })}
                <span>, Ngày</span>
                ${renderInlineInput('signDay', s.signDay, { extraClass: 'bb-ck-d-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'ngày', ariaLabel: 'Ngày ký' })}
                <span>tháng</span>
                ${renderInlineInput('signMonth', s.signMonth, { extraClass: 'bb-ck-d-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'tháng', ariaLabel: 'Tháng ký' })}
                <span>năm</span>
                ${renderInlineInput('signYear', s.signYear, { extraClass: 'bb-ck-y-input is-center', inputMode: 'numeric', maxLength: 4, placeholder: 'năm', ariaLabel: 'Năm ký' })}
              </div>
              <div class="bb-ck-sig-block">
                <div class="bb-ck-sig-title">Nhân viên cam kết</div>
                <div class="bb-ck-sig-note">(Ký, ghi rõ họ tên)</div>
                <div class="bb-ck-sig-space"></div>
                <div class="bb-ck-sig-name" data-bb-sync-target="ckEmpName">${escapeHtml(s.empName || '')}</div>
              </div>
            </div>
          </div>
        `;
      },
      buildPrintHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        const contentVal = String(s.content || '');
        const lineCount = Math.max(BB_CAM_KET_LINES, contentVal ? contentVal.split(/\r?\n/).length : BB_CAM_KET_LINES);
        return `
          <div class="bb-a4-print-page bb-a4-print-kl">
            <div class="bb-tpl-camket">
              <table class="bb-kl-hdr-table">
                <colgroup>
                  <col class="bb-kl-hc1">
                  <col class="bb-kl-hc2">
                  <col class="bb-kl-hc3">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-kl-hdr-td bb-tt-logo-td">
                      <div class="bb-tt-logo-box">
                        ${BB_SVG_BLACK_BG}
                        <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                      </div>
                    </td>
                    <td class="bb-kl-hdr-td bb-kl-title-td">
                      <div class="bb-kl-title">BẢNG CAM KẾT</div>
                    </td>
                    <td class="bb-kl-hdr-td bb-kl-meta-td">
                      <div class="bb-kl-meta-top">Biểu mẫu: <strong>F-03-13</strong></div>
                      <div class="bb-kl-meta-bot">Ban hành lần : 01</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table class="bb-kl-info-table">
                <colgroup>
                  <col class="bb-kl-ic1">
                  <col class="bb-kl-ic2">
                  <col class="bb-kl-ic3">
                  <col class="bb-kl-ic4">
                  <col class="bb-kl-ic5">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-kl-lbl-td">MSNV</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.msnv || '') || '&nbsp;'}</td>
                    <td class="bb-kl-gap-td"></td>
                    <td class="bb-kl-lbl-td">Đơn vị</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.unit || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-kl-lbl-td">Họ tên nhân viên</td>
                    <td class="bb-kl-val-td bb-kl-p-val is-bold-val">${escapeHtml(s.empName || '') || '&nbsp;'}</td>
                    <td class="bb-kl-gap-td"></td>
                    <td class="bb-kl-lbl-td">Bộ phận / Phòng ban</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.department || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-kl-lbl-td">Vị trí</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.position || '') || '&nbsp;'}</td>
                    <td class="bb-kl-gap-td"></td>
                    <td class="bb-kl-lbl-td">Ngày</td>
                    <td class="bb-kl-val-td bb-kl-p-val">${escapeHtml(s.reportDate || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>

              <div class="bb-kl-sec-title">Nội dung:</div>
              <div class="bb-ck-ruled-box">
                <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(lineCount, 'bb-ck-ruled-row')}</div>
                <div class="bb-ck-ruled-print-text">${escapeHtml(contentVal)}</div>
              </div>

              <div class="bb-ck-footer">
                <div class="bb-ck-date-line">
                  ${renderPrintField(s.signPlace, 'bb-ck-p-place is-center')}
                  <span>, Ngày</span>
                  ${renderPrintField(s.signDay, 'bb-ck-p-d is-center')}
                  <span>tháng</span>
                  ${renderPrintField(s.signMonth, 'bb-ck-p-d is-center')}
                  <span>năm</span>
                  ${renderPrintField(s.signYear, 'bb-ck-p-y is-center')}
                </div>
                <div class="bb-ck-sig-block">
                  <div class="bb-ck-sig-title">Nhân viên cam kết</div>
                  <div class="bb-ck-sig-note">(Ký, ghi rõ họ tên)</div>
                  <div class="bb-ck-sig-space"></div>
                  <div class="bb-ck-sig-name">${escapeHtml(s.empName || '')}</div>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    },
    {
      id: 'don_xin_thoi_viec',
      name: 'Đơn xin thôi việc',
      code: 'Đơn xin thôi việc • A4 đứng',
      printTitle: 'ĐƠN XIN THÔI VIỆC',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        const todayStr = `${t.day}/${t.month}/${t.year}`;
        return {
          docDay: isBlankReset ? '' : t.day,
          docMonth: isBlankReset ? '' : t.month,
          docYear: isBlankReset ? '' : t.year,
          empName: '',
          msnv: '',
          department: '',
          position: '',
          region: '',
          workplace: '',
          phone: '',
          email: '',
          resignDay: '',
          resignMonth: '',
          resignYear: '',
          reason: '',
          creatorSignDate: isBlankReset ? '' : todayStr,
          managerSignDate: '',
          kt1Content: '', kt1Signer: '', kt1Date: '',
          kt2Content: '', kt2Signer: '', kt2Date: '',
          kt3Content: '', kt3Signer: '', kt3Date: '',
          ns1Content: '', ns1Signer: '', ns1Date: '',
          ns2Content: '', ns2Signer: '', ns2Date: ''
        };
      },
      buildEditorHtml(s) {
        const reasonVal = String(s.reason || '');
        const reasonFilled = filledCls(reasonVal);
        const renderDebtCells = (prefix, label) => `
          <td class="bb-tv-debt-td">
            <input type="text" class="bb-tv-cell-input${filledCls(s[prefix + 'Content'])}" data-bb-field="${prefix}Content" value="${escapeHtml(s[prefix + 'Content'] || '')}" autocomplete="off" aria-label="Nội dung ${label}">
          </td>
          <td class="bb-tv-debt-td">
            <input type="text" class="bb-tv-cell-input is-center bb-auto-cap${filledCls(s[prefix + 'Signer'])}" data-bb-field="${prefix}Signer" data-bb-cap="1" value="${escapeHtml(s[prefix + 'Signer'] || '')}" autocomplete="off" aria-label="Người xác nhận ${label}">
          </td>
          <td class="bb-tv-debt-td">
            <input type="text" class="bb-tv-cell-input is-center${filledCls(s[prefix + 'Date'])}" data-bb-field="${prefix}Date" value="${escapeHtml(s[prefix + 'Date'] || '')}" autocomplete="off" aria-label="Ngày xác nhận ${label}">
          </td>`;

        return `
          <div class="bb-tpl-thoiviec">
            <div class="bb-tv-motto-wrap">
              <div class="bb-tv-country">CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
              <div class="bb-tv-motto">Độc lập – Tự do – Hạnh phúc</div>
              <div class="bb-tv-motto-rule"></div>
            </div>

            <h1 class="bb-tv-main-title">ĐƠN XIN THÔI VIỆC</h1>

            <div class="bb-tv-top-date">
              <span>Ngày</span>
              ${renderInlineInput('docDay', s.docDay, { extraClass: 'bb-tv-d-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'ngày', ariaLabel: 'Ngày lập đơn' })}
              <span>Tháng</span>
              ${renderInlineInput('docMonth', s.docMonth, { extraClass: 'bb-tv-d-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'tháng', ariaLabel: 'Tháng lập đơn' })}
              <span>Năm</span>
              ${renderInlineInput('docYear', s.docYear, { extraClass: 'bb-tv-y-input is-center', inputMode: 'numeric', maxLength: 4, placeholder: 'năm', ariaLabel: 'Năm lập đơn' })}
            </div>

            <table class="bb-tv-main-table">
              <colgroup>
                <col class="bb-tv-mc1">
                <col class="bb-tv-mc2">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Họ và Tên:</span>
                      ${renderInlineInput('empName', s.empName, { extraClass: 'bb-tv-line-input is-grow is-bold-val', autoCap: true, syncKey: 'tvEmpName', placeholder: 'Nhập họ và tên...', ariaLabel: 'Họ và Tên' })}
                    </div>
                  </td>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">MSNV:</span>
                      ${renderInlineInput('msnv', s.msnv, { extraClass: 'bb-tv-line-input is-grow', placeholder: 'Nhập MSNV...', ariaLabel: 'MSNV' })}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Phòng ban:</span>
                      ${renderInlineInput('department', s.department, { extraClass: 'bb-tv-line-input is-grow', placeholder: 'Nhập phòng ban...', ariaLabel: 'Phòng ban' })}
                    </div>
                  </td>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Chức vụ:</span>
                      ${renderInlineInput('position', s.position, { extraClass: 'bb-tv-line-input is-grow', placeholder: 'Nhập chức vụ...', ariaLabel: 'Chức vụ' })}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Khu vực:</span>
                      ${renderInlineInput('region', s.region, { extraClass: 'bb-tv-line-input is-grow', placeholder: 'Nhập khu vực...', ariaLabel: 'Khu vực' })}
                    </div>
                  </td>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Nơi làm việc:</span>
                      ${renderInlineInput('workplace', s.workplace, { extraClass: 'bb-tv-line-input is-grow', placeholder: 'Nhập nơi làm việc...', ariaLabel: 'Nơi làm việc' })}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Số ĐT liên hệ:</span>
                      ${renderInlineInput('phone', s.phone, { extraClass: 'bb-tv-line-input is-grow', inputMode: 'tel', placeholder: 'Nhập số điện thoại...', ariaLabel: 'Số ĐT liên hệ' })}
                    </div>
                  </td>
                  <td class="bb-tv-info-td">
                    <div class="bb-tv-field-row">
                      <span class="bb-tv-lbl">Email:</span>
                      ${renderInlineInput('email', s.email, { extraClass: 'bb-tv-line-input is-grow', inputMode: 'email', placeholder: 'Nhập địa chỉ email...', ariaLabel: 'Email' })}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" class="bb-tv-reason-td">
                    <div class="bb-tv-resign-date-line">
                      <span>Ngày nghỉ việc chính thức:</span>
                      ${renderInlineInput('resignDay', s.resignDay, { extraClass: 'bb-tv-d-input is-center is-bold-val', inputMode: 'numeric', maxLength: 2, placeholder: 'ngày', ariaLabel: 'Ngày nghỉ việc chính thức' })}
                      <span>/</span>
                      ${renderInlineInput('resignMonth', s.resignMonth, { extraClass: 'bb-tv-d-input is-center is-bold-val', inputMode: 'numeric', maxLength: 2, placeholder: 'tháng', ariaLabel: 'Tháng nghỉ việc chính thức' })}
                      <span>/</span>
                      ${renderInlineInput('resignYear', s.resignYear, { extraClass: 'bb-tv-y-input is-center is-bold-val', inputMode: 'numeric', maxLength: 4, placeholder: 'năm', ariaLabel: 'Năm nghỉ việc chính thức' })}
                    </div>
                    <div class="bb-tv-reason-lbl">Lý do thôi việc:</div>
                    <div class="bb-tv-ruled-box">
                      <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(BB_THOI_VIEC_LINES, 'bb-tv-ruled-row')}</div>
                      <textarea class="bb-tv-ruled-ta${reasonFilled}" data-bb-field="reason" data-bb-keep-on-focus="1" placeholder="Bấm vào đây để nhập lý do thôi việc..." aria-label="Lý do thôi việc">${escapeHtml(reasonVal)}</textarea>
                    </div>
                    <div class="bb-tv-closing">
                      Nay tôi xin viết đơn này, đề nghị công ty cho tôi xin chấm dứt Hợp đồng lao động với công ty, từ ngày nêu trên.
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <table class="bb-tv-sig-table">
              <colgroup>
                <col class="bb-tv-mc1">
                <col class="bb-tv-mc2">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-tv-sig-td">
                    <div class="bb-tv-sig-inner">
                      <div class="bb-tv-sig-head">
                        <div class="bb-tv-sig-role">Người tạo đơn</div>
                        <div class="bb-tv-sig-sub">(Ký ghi rõ họ tên)</div>
                      </div>
                      <div class="bb-tv-sig-mid">
                        <div class="bb-tv-sig-sync-name" data-bb-sync-target="tvEmpName">${escapeHtml(s.empName || '')}</div>
                      </div>
                      <div class="bb-tv-sig-date-row">
                        <span class="bb-tv-lbl">Ngày:</span>
                        ${renderInlineInput('creatorSignDate', s.creatorSignDate, { extraClass: 'bb-tv-sig-date-input', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày người tạo đơn ký' })}
                      </div>
                    </div>
                  </td>
                  <td class="bb-tv-sig-td">
                    <div class="bb-tv-sig-inner">
                      <div class="bb-tv-sig-head">
                        <div class="bb-tv-sig-role">Quản lý trực tiếp</div>
                        <div class="bb-tv-sig-sub">(Ký ghi rõ họ tên)</div>
                      </div>
                      <div class="bb-tv-sig-mid"></div>
                      <div class="bb-tv-sig-date-row">
                        <span class="bb-tv-lbl">Ngày:</span>
                        ${renderInlineInput('managerSignDate', s.managerSignDate, { extraClass: 'bb-tv-sig-date-input', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày quản lý trực tiếp ký' })}
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="bb-tv-debt-heading">
              <strong><u>Xác nhận công nợ:</u></strong> <em>(Các khoản nợ tiền, nợ công cụ, dụng cụ, tài liệu…)</em>
            </div>

            <table class="bb-tv-debt-table">
              <colgroup>
                <col class="bb-tv-dc1">
                <col class="bb-tv-dc2">
                <col class="bb-tv-dc3">
                <col class="bb-tv-dc4">
              </colgroup>
              <thead>
                <tr>
                  <th class="bb-tv-debt-th"><u>Đơn vị</u></th>
                  <th class="bb-tv-debt-th"><u>Nội dung</u> <em>(Ghi rõ không nợ gì / hoặc nợ cụ thể khoản gì?)</em></th>
                  <th class="bb-tv-debt-th"><u>Người xác nhận</u><br><em>(Ký, ghi rõ họ tên)</em></th>
                  <th class="bb-tv-debt-th"><u>Ngày xác nhận</u></th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td rowspan="3" class="bb-tv-debt-unit">Kế toán</td>
                  ${renderDebtCells('kt1', 'Kế toán dòng 1')}
                </tr>
                <tr>${renderDebtCells('kt2', 'Kế toán dòng 2')}</tr>
                <tr>${renderDebtCells('kt3', 'Kế toán dòng 3')}</tr>
                <tr>
                  <td rowspan="2" class="bb-tv-debt-unit">Nhân sự</td>
                  ${renderDebtCells('ns1', 'Nhân sự dòng 1')}
                </tr>
                <tr>${renderDebtCells('ns2', 'Nhân sự dòng 2')}</tr>
              </tbody>
            </table>
          </div>
        `;
      },
      buildPrintHtml(s) {
        const reasonVal = String(s.reason || '');
        const lineCount = Math.max(BB_THOI_VIEC_LINES, reasonVal ? reasonVal.split(/\r?\n/).length : BB_THOI_VIEC_LINES);
        const renderDebtPrintCells = (prefix) => `
          <td class="bb-tv-debt-td bb-tv-p-debt">${escapeHtml(s[prefix + 'Content'] || '') || '&nbsp;'}</td>
          <td class="bb-tv-debt-td bb-tv-p-debt is-center">${escapeHtml(s[prefix + 'Signer'] || '') || '&nbsp;'}</td>
          <td class="bb-tv-debt-td bb-tv-p-debt is-center">${escapeHtml(s[prefix + 'Date'] || '') || '&nbsp;'}</td>`;

        return `
          <div class="bb-a4-print-page bb-a4-print-tv">
            <div class="bb-tpl-thoiviec">
              <div class="bb-tv-motto-wrap">
                <div class="bb-tv-country">CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div class="bb-tv-motto">Độc lập – Tự do – Hạnh phúc</div>
                <div class="bb-tv-motto-rule"></div>
              </div>

              <h1 class="bb-tv-main-title">ĐƠN XIN THÔI VIỆC</h1>

              <div class="bb-tv-top-date">
                <span>Ngày</span>
                ${renderPrintField(s.docDay, 'bb-tv-p-d is-center')}
                <span>Tháng</span>
                ${renderPrintField(s.docMonth, 'bb-tv-p-d is-center')}
                <span>Năm</span>
                ${renderPrintField(s.docYear, 'bb-tv-p-y is-center')}
              </div>

              <table class="bb-tv-main-table">
                <colgroup>
                  <col class="bb-tv-mc1">
                  <col class="bb-tv-mc2">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Họ và Tên:</span>
                        ${renderPrintField(s.empName, 'is-grow is-bold-val')}
                      </div>
                    </td>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">MSNV:</span>
                        ${renderPrintField(s.msnv, 'is-grow')}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Phòng ban:</span>
                        ${renderPrintField(s.department, 'is-grow')}
                      </div>
                    </td>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Chức vụ:</span>
                        ${renderPrintField(s.position, 'is-grow')}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Khu vực:</span>
                        ${renderPrintField(s.region, 'is-grow')}
                      </div>
                    </td>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Nơi làm việc:</span>
                        ${renderPrintField(s.workplace, 'is-grow')}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Số ĐT liên hệ:</span>
                        ${renderPrintField(s.phone, 'is-grow')}
                      </div>
                    </td>
                    <td class="bb-tv-info-td">
                      <div class="bb-tv-field-row">
                        <span class="bb-tv-lbl">Email:</span>
                        ${renderPrintField(s.email, 'is-grow')}
                      </div>
                    </td>
                  </tr>
                  <tr>
                    <td colspan="2" class="bb-tv-reason-td">
                      <div class="bb-tv-resign-date-line">
                        <span>Ngày nghỉ việc chính thức:</span>
                        ${renderPrintField(s.resignDay, 'bb-tv-p-d is-center is-bold-val')}
                        <span>/</span>
                        ${renderPrintField(s.resignMonth, 'bb-tv-p-d is-center is-bold-val')}
                        <span>/</span>
                        ${renderPrintField(s.resignYear, 'bb-tv-p-y is-center is-bold-val')}
                      </div>
                      <div class="bb-tv-reason-lbl">Lý do thôi việc:</div>
                      <div class="bb-tv-ruled-box">
                        <div class="bb-tt-ruled-lines" aria-hidden="true">${buildRuledLinesHtml(lineCount, 'bb-tv-ruled-row')}</div>
                        <div class="bb-tv-ruled-print-text">${escapeHtml(reasonVal)}</div>
                      </div>
                      <div class="bb-tv-closing">
                        Nay tôi xin viết đơn này, đề nghị công ty cho tôi xin chấm dứt Hợp đồng lao động với công ty, từ ngày nêu trên.
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <table class="bb-tv-sig-table">
                <colgroup>
                  <col class="bb-tv-mc1">
                  <col class="bb-tv-mc2">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-tv-sig-td">
                      <div class="bb-tv-sig-inner">
                        <div class="bb-tv-sig-head">
                          <div class="bb-tv-sig-role">Người tạo đơn</div>
                          <div class="bb-tv-sig-sub">(Ký ghi rõ họ tên)</div>
                        </div>
                        <div class="bb-tv-sig-mid">
                          <div class="bb-tv-sig-sync-name">${escapeHtml(s.empName || '')}</div>
                        </div>
                        <div class="bb-tv-sig-date-row">
                          <span class="bb-tv-lbl">Ngày:</span>
                          <span class="bb-tv-p-sig-date">${escapeHtml(s.creatorSignDate || '')}</span>
                        </div>
                      </div>
                    </td>
                    <td class="bb-tv-sig-td">
                      <div class="bb-tv-sig-inner">
                        <div class="bb-tv-sig-head">
                          <div class="bb-tv-sig-role">Quản lý trực tiếp</div>
                          <div class="bb-tv-sig-sub">(Ký ghi rõ họ tên)</div>
                        </div>
                        <div class="bb-tv-sig-mid"></div>
                        <div class="bb-tv-sig-date-row">
                          <span class="bb-tv-lbl">Ngày:</span>
                          <span class="bb-tv-p-sig-date">${escapeHtml(s.managerSignDate || '')}</span>
                        </div>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <div class="bb-tv-debt-heading">
                <strong><u>Xác nhận công nợ:</u></strong> <em>(Các khoản nợ tiền, nợ công cụ, dụng cụ, tài liệu…)</em>
              </div>

              <table class="bb-tv-debt-table">
                <colgroup>
                  <col class="bb-tv-dc1">
                  <col class="bb-tv-dc2">
                  <col class="bb-tv-dc3">
                  <col class="bb-tv-dc4">
                </colgroup>
                <thead>
                  <tr>
                    <th class="bb-tv-debt-th"><u>Đơn vị</u></th>
                    <th class="bb-tv-debt-th"><u>Nội dung</u> <em>(Ghi rõ không nợ gì / hoặc nợ cụ thể khoản gì?)</em></th>
                    <th class="bb-tv-debt-th"><u>Người xác nhận</u><br><em>(Ký, ghi rõ họ tên)</em></th>
                    <th class="bb-tv-debt-th"><u>Ngày xác nhận</u></th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td rowspan="3" class="bb-tv-debt-unit">Kế toán</td>
                    ${renderDebtPrintCells('kt1')}
                  </tr>
                  <tr>${renderDebtPrintCells('kt2')}</tr>
                  <tr>${renderDebtPrintCells('kt3')}</tr>
                  <tr>
                    <td rowspan="2" class="bb-tv-debt-unit">Nhân sự</td>
                    ${renderDebtPrintCells('ns1')}
                  </tr>
                  <tr>${renderDebtPrintCells('ns2')}</tr>
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    },
    {
      id: 'bien_ban_huy_hang',
      name: 'Biên bản hủy hàng',
      code: 'Biên bản hủy hàng • A4 đứng',
      printTitle: 'BIÊN BẢN HỦY HÀNG',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        return {
          day: isBlankReset ? '' : t.day,
          month: isBlankReset ? '' : t.month,
          year: isBlankReset ? '' : t.year,
          ktName: '',
          ktDept: 'KTCN',
          ktRole: 'Nhân viên',
          qlName: '',
          qlDept: 'Siêu thị/ Kho',
          qlRole: 'Quản lý',
          khoName: '',
          khoDept: 'Siêu thị/ Kho',
          khoRole: 'Nhân viên',
          category: '',
          method: '',
          startHour: '',
          startMin: '',
          endHour: '',
          endMin: '',
          items: createDefaultHuyHangRows(BB_HUY_HANG_DEFAULT_ROWS)
        };
      },
      buildEditorHtml(s) {
        const rows = Array.isArray(s.items) && s.items.length ? s.items : createDefaultHuyHangRows(BB_HUY_HANG_DEFAULT_ROWS);
        const totalQty = computeHuyHangTotalQty(rows);
        const canAdd = rows.length < BB_HUY_HANG_MAX_ROWS;
        const canDel = rows.length > BB_HUY_HANG_MIN_ROWS;

        const rowsHtml = rows.map((r, idx) => `
          <tr class="bb-hh-item-tr">
            <td class="bb-hh-td">
              <input type="text" class="bb-hh-cell-input${filledCls(r.store)}" data-bb-row-idx="${idx}" data-bb-row-col="store" value="${escapeHtml(r.store || '')}" autocomplete="off" aria-label="Kho/Siêu thị dòng ${idx + 1}">
            </td>
            <td class="bb-hh-td">
              <input type="text" class="bb-hh-cell-input is-center${filledCls(r.code)}" data-bb-row-idx="${idx}" data-bb-row-col="code" value="${escapeHtml(r.code || '')}" autocomplete="off" aria-label="Mã hàng hóa dòng ${idx + 1}">
            </td>
            <td class="bb-hh-td">
              <input type="text" class="bb-hh-cell-input${filledCls(r.name)}" data-bb-row-idx="${idx}" data-bb-row-col="name" value="${escapeHtml(r.name || '')}" autocomplete="off" aria-label="Tên hàng hóa dòng ${idx + 1}">
            </td>
            <td class="bb-hh-td">
              <input type="text" class="bb-hh-cell-input is-center${filledCls(r.status)}" data-bb-row-idx="${idx}" data-bb-row-col="status" value="${escapeHtml(r.status || '')}" autocomplete="off" aria-label="Trạng thái dòng ${idx + 1}">
            </td>
            <td class="bb-hh-td bb-hh-qty-td">
              <input type="text" inputmode="decimal" class="bb-hh-cell-input is-right is-bold-val${filledCls(r.qty)}" data-bb-row-idx="${idx}" data-bb-row-col="qty" value="${escapeHtml(r.qty || '')}" autocomplete="off" aria-label="SL hủy dòng ${idx + 1}">
              <div class="bb-hh-row-ctrl" aria-label="Thao tác dòng ${idx + 1}">
                <button type="button" class="bb-hh-ctrl-btn is-add" data-bb-row-action="add-after" data-bb-row-idx="${idx}" title="Thêm 1 dòng bên dưới"${canAdd ? '' : ' disabled'}>+</button>
                <button type="button" class="bb-hh-ctrl-btn is-del" data-bb-row-action="delete-row" data-bb-row-idx="${idx}" title="Xoá dòng ${idx + 1}"${canDel ? '' : ' disabled'}>&minus;</button>
              </div>
            </td>
          </tr>`).join('');

        return `
          <div class="bb-tpl-huyhang">
            <div class="bb-hh-header">
              <div class="bb-hh-country">Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam</div>
              <div class="bb-hh-motto">Độc Lập – Tự Do – Hạnh Phúc</div>
              <h1 class="bb-hh-title">BIÊN BẢN HỦY HÀNG</h1>
            </div>

            <div class="bb-hh-date-line">
              <span>Hôm nay, ngày</span>
              ${renderInlineInput('day', s.day, { extraClass: 'bb-hh-d-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'ngày', ariaLabel: 'Ngày lập biên bản' })}
              <span>tháng</span>
              ${renderInlineInput('month', s.month, { extraClass: 'bb-hh-d-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'tháng', ariaLabel: 'Tháng lập biên bản' })}
              <span>năm</span>
              ${renderInlineInput('year', s.year, { extraClass: 'bb-hh-y-input is-center', inputMode: 'numeric', maxLength: 4, placeholder: 'năm', ariaLabel: 'Năm lập biên bản' })}
              <span>. Chúng tôi gồm có :</span>
            </div>

            <table class="bb-hh-staff-table">
              <colgroup>
                <col class="bb-hh-sc1">
                <col class="bb-hh-sc2">
                <col class="bb-hh-sc3">
              </colgroup>
              <thead>
                <tr>
                  <th class="bb-hh-th">Họ và Tên</th>
                  <th class="bb-hh-th">Bộ phận</th>
                  <th class="bb-hh-th">Chức vụ</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="bb-hh-td">
                    ${renderInlineInput('ktName', s.ktName, { extraClass: 'bb-hh-staff-input is-center is-bold-val', autoCap: true, syncKey: 'hhKtName', placeholder: 'Nhập họ tên...', ariaLabel: 'Họ tên Kế toán' })}
                  </td>
                  <td class="bb-hh-td">
                    ${renderInlineInput('ktDept', s.ktDept, { extraClass: 'bb-hh-staff-input is-center', placeholder: 'KTCN', ariaLabel: 'Bộ phận Kế toán' })}
                  </td>
                  <td class="bb-hh-td">
                    ${renderInlineInput('ktRole', s.ktRole, { extraClass: 'bb-hh-staff-input is-center', placeholder: 'Nhân viên', ariaLabel: 'Chức vụ Kế toán' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-hh-td">
                    ${renderInlineInput('qlName', s.qlName, { extraClass: 'bb-hh-staff-input is-center is-bold-val', autoCap: true, syncKey: 'hhQlName', placeholder: 'Nhập họ tên...', ariaLabel: 'Họ tên Quản lý' })}
                  </td>
                  <td class="bb-hh-td">
                    ${renderInlineInput('qlDept', s.qlDept, { extraClass: 'bb-hh-staff-input is-center', placeholder: 'Siêu thị/ Kho', ariaLabel: 'Bộ phận Quản lý' })}
                  </td>
                  <td class="bb-hh-td">
                    ${renderInlineInput('qlRole', s.qlRole, { extraClass: 'bb-hh-staff-input is-center', placeholder: 'Quản lý', ariaLabel: 'Chức vụ Quản lý' })}
                  </td>
                </tr>
                <tr>
                  <td class="bb-hh-td">
                    ${renderInlineInput('khoName', s.khoName, { extraClass: 'bb-hh-staff-input is-center is-bold-val', autoCap: true, syncKey: 'hhKhoName', placeholder: 'Nhập họ tên...', ariaLabel: 'Họ tên Nhân viên Kho' })}
                  </td>
                  <td class="bb-hh-td">
                    ${renderInlineInput('khoDept', s.khoDept, { extraClass: 'bb-hh-staff-input is-center', placeholder: 'Siêu thị/ Kho', ariaLabel: 'Bộ phận Kho' })}
                  </td>
                  <td class="bb-hh-td">
                    ${renderInlineInput('khoRole', s.khoRole, { extraClass: 'bb-hh-staff-input is-center', placeholder: 'Nhân viên', ariaLabel: 'Chức vụ Kho' })}
                  </td>
                </tr>
              </tbody>
            </table>

            <div class="bb-hh-details">
              <div class="bb-hh-line">Có tiến hành hủy hàng theo quyết định thành lập hội đồng hủy hàng của Giám Đốc Công ty.</div>
              <div class="bb-hh-line bb-hh-flex">
                <span class="bb-hh-lbl">Danh mục hàng hủy :</span>
                ${renderInlineInput('category', s.category, { extraClass: 'bb-hh-dot-input is-grow', placeholder: 'Nhập danh mục hàng hủy...', ariaLabel: 'Danh mục hàng hủy' })}
              </div>
              <div class="bb-hh-line bb-hh-flex">
                <span class="bb-hh-lbl">Hình thức hủy :</span>
                ${renderInlineInput('method', s.method, { extraClass: 'bb-hh-dot-input is-grow', placeholder: 'Nhập hình thức hủy...', ariaLabel: 'Hình thức hủy' })}
              </div>
              <div class="bb-hh-line bb-hh-time-row">
                <span>Thời gian bắt đầu :</span>
                ${renderInlineInput('startHour', s.startHour, { extraClass: 'bb-hh-hm-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'giờ', ariaLabel: 'Giờ bắt đầu' })}
                <span>h</span>
                ${renderInlineInput('startMin', s.startMin, { extraClass: 'bb-hh-hm-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'phút', ariaLabel: 'Phút bắt đầu' })}
              </div>
              <div class="bb-hh-line bb-hh-time-row">
                <span>Thời gian kết thúc :</span>
                ${renderInlineInput('endHour', s.endHour, { extraClass: 'bb-hh-hm-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'giờ', ariaLabel: 'Giờ kết thúc' })}
                <span>h</span>
                ${renderInlineInput('endMin', s.endMin, { extraClass: 'bb-hh-hm-input is-center', inputMode: 'numeric', maxLength: 2, placeholder: 'phút', ariaLabel: 'Phút kết thúc' })}
              </div>
              <div class="bb-hh-line">Kết quả : Toàn bộ hàng hóa đã cắt hủy hoàn toàn và không có khả năng sử dụng.</div>
              <div class="bb-hh-line">Biên bản được lập thành 02 bản, được đọc lên và được các thành viên đồng ý ký tên.</div>
            </div>

            <table class="bb-hh-items-table">
              <colgroup>
                <col class="bb-hh-ic1">
                <col class="bb-hh-ic2">
                <col class="bb-hh-ic3">
                <col class="bb-hh-ic4">
                <col class="bb-hh-ic5">
              </colgroup>
              <thead>
                <tr>
                  <th class="bb-hh-th">Kho/ Siêu Thị</th>
                  <th class="bb-hh-th">Mã hàng hóa</th>
                  <th class="bb-hh-th">Tên hàng hóa</th>
                  <th class="bb-hh-th">Trạng thái</th>
                  <th class="bb-hh-th">SL hủy</th>
                </tr>
              </thead>
              <tbody>
                ${rowsHtml}
                <tr class="bb-hh-total-tr">
                  <td colspan="3" class="bb-hh-total-lbl">Tổng cộng</td>
                  <td class="bb-hh-td"></td>
                  <td class="bb-hh-total-val" id="stBbHhTotalQty">${escapeHtml(totalQty)}</td>
                </tr>
              </tbody>
            </table>

            <table class="bb-hh-sig-table">
              <colgroup>
                <col class="bb-hh-sc1">
                <col class="bb-hh-sc2">
                <col class="bb-hh-sc3">
              </colgroup>
              <thead>
                <tr>
                  <th class="bb-hh-th">Kế toán</th>
                  <th class="bb-hh-th">Quản lý</th>
                  <th class="bb-hh-th">Kho</th>
                </tr>
              </thead>
              <tbody>
                <tr class="bb-hh-sig-space-tr">
                  <td class="bb-hh-td"></td>
                  <td class="bb-hh-td"></td>
                  <td class="bb-hh-td"></td>
                </tr>
                <tr class="bb-hh-sig-name-tr">
                  <td class="bb-hh-td bb-hh-sig-name-td" data-bb-sync-target="hhKtName">${escapeHtml(s.ktName || '')}</td>
                  <td class="bb-hh-td bb-hh-sig-name-td" data-bb-sync-target="hhQlName">${escapeHtml(s.qlName || '')}</td>
                  <td class="bb-hh-td bb-hh-sig-name-td" data-bb-sync-target="hhKhoName">${escapeHtml(s.khoName || '')}</td>
                </tr>
              </tbody>
            </table>
          </div>
        `;
      },
      buildPrintHtml(s) {
        const rows = Array.isArray(s.items) && s.items.length ? s.items : createDefaultHuyHangRows(BB_HUY_HANG_DEFAULT_ROWS);
        const totalQty = computeHuyHangTotalQty(rows);
        const rowsHtml = rows.map(r => `
          <tr class="bb-hh-item-tr">
            <td class="bb-hh-td bb-hh-p-cell">${escapeHtml(r.store || '') || '&nbsp;'}</td>
            <td class="bb-hh-td bb-hh-p-cell is-center">${escapeHtml(r.code || '') || '&nbsp;'}</td>
            <td class="bb-hh-td bb-hh-p-cell">${escapeHtml(r.name || '') || '&nbsp;'}</td>
            <td class="bb-hh-td bb-hh-p-cell is-center">${escapeHtml(r.status || '') || '&nbsp;'}</td>
            <td class="bb-hh-td bb-hh-p-cell is-right is-bold-val">${escapeHtml(r.qty || '') || '&nbsp;'}</td>
          </tr>`).join('');

        return `
          <div class="bb-a4-print-page bb-a4-print-hh">
            <div class="bb-tpl-huyhang">
              <div class="bb-hh-header">
                <div class="bb-hh-country">Cộng Hòa Xã Hội Chủ Nghĩa Việt Nam</div>
                <div class="bb-hh-motto">Độc Lập – Tự Do – Hạnh Phúc</div>
                <h1 class="bb-hh-title">BIÊN BẢN HỦY HÀNG</h1>
              </div>

              <div class="bb-hh-date-line">
                <span>Hôm nay, ngày</span>
                ${renderPrintField(s.day, 'bb-hh-p-d is-center')}
                <span>tháng</span>
                ${renderPrintField(s.month, 'bb-hh-p-d is-center')}
                <span>năm</span>
                ${renderPrintField(s.year, 'bb-hh-p-y is-center')}
                <span>. Chúng tôi gồm có :</span>
              </div>

              <table class="bb-hh-staff-table">
                <colgroup>
                  <col class="bb-hh-sc1">
                  <col class="bb-hh-sc2">
                  <col class="bb-hh-sc3">
                </colgroup>
                <thead>
                  <tr>
                    <th class="bb-hh-th">Họ và Tên</th>
                    <th class="bb-hh-th">Bộ phận</th>
                    <th class="bb-hh-th">Chức vụ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td class="bb-hh-td bb-hh-p-staff is-bold-val">${escapeHtml(s.ktName || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-p-staff">${escapeHtml(s.ktDept || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-p-staff">${escapeHtml(s.ktRole || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-hh-td bb-hh-p-staff is-bold-val">${escapeHtml(s.qlName || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-p-staff">${escapeHtml(s.qlDept || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-p-staff">${escapeHtml(s.qlRole || '') || '&nbsp;'}</td>
                  </tr>
                  <tr>
                    <td class="bb-hh-td bb-hh-p-staff is-bold-val">${escapeHtml(s.khoName || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-p-staff">${escapeHtml(s.khoDept || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-p-staff">${escapeHtml(s.khoRole || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>

              <div class="bb-hh-details">
                <div class="bb-hh-line">Có tiến hành hủy hàng theo quyết định thành lập hội đồng hủy hàng của Giám Đốc Công ty.</div>
                <div class="bb-hh-line bb-hh-flex">
                  <span class="bb-hh-lbl">Danh mục hàng hủy :</span>
                  ${renderPrintField(s.category, 'is-grow')}
                </div>
                <div class="bb-hh-line bb-hh-flex">
                  <span class="bb-hh-lbl">Hình thức hủy :</span>
                  ${renderPrintField(s.method, 'is-grow')}
                </div>
                <div class="bb-hh-line bb-hh-time-row">
                  <span>Thời gian bắt đầu :</span>
                  ${renderPrintField(s.startHour, 'bb-hh-p-hm is-center')}
                  <span>h</span>
                  ${renderPrintField(s.startMin, 'bb-hh-p-hm is-center')}
                </div>
                <div class="bb-hh-line bb-hh-time-row">
                  <span>Thời gian kết thúc :</span>
                  ${renderPrintField(s.endHour, 'bb-hh-p-hm is-center')}
                  <span>h</span>
                  ${renderPrintField(s.endMin, 'bb-hh-p-hm is-center')}
                </div>
                <div class="bb-hh-line">Kết quả : Toàn bộ hàng hóa đã cắt hủy hoàn toàn và không có khả năng sử dụng.</div>
                <div class="bb-hh-line">Biên bản được lập thành 02 bản, được đọc lên và được các thành viên đồng ý ký tên.</div>
              </div>

              <table class="bb-hh-items-table">
                <colgroup>
                  <col class="bb-hh-ic1">
                  <col class="bb-hh-ic2">
                  <col class="bb-hh-ic3">
                  <col class="bb-hh-ic4">
                  <col class="bb-hh-ic5">
                </colgroup>
                <thead>
                  <tr>
                    <th class="bb-hh-th">Kho/ Siêu Thị</th>
                    <th class="bb-hh-th">Mã hàng hóa</th>
                    <th class="bb-hh-th">Tên hàng hóa</th>
                    <th class="bb-hh-th">Trạng thái</th>
                    <th class="bb-hh-th">SL hủy</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml}
                  <tr class="bb-hh-total-tr">
                    <td colspan="3" class="bb-hh-total-lbl">Tổng cộng</td>
                    <td class="bb-hh-td"></td>
                    <td class="bb-hh-total-val">${escapeHtml(totalQty)}</td>
                  </tr>
                </tbody>
              </table>

              <table class="bb-hh-sig-table">
                <colgroup>
                  <col class="bb-hh-sc1">
                  <col class="bb-hh-sc2">
                  <col class="bb-hh-sc3">
                </colgroup>
                <thead>
                  <tr>
                    <th class="bb-hh-th">Kế toán</th>
                    <th class="bb-hh-th">Quản lý</th>
                    <th class="bb-hh-th">Kho</th>
                  </tr>
                </thead>
                <tbody>
                  <tr class="bb-hh-sig-space-tr">
                    <td class="bb-hh-td"></td>
                    <td class="bb-hh-td"></td>
                    <td class="bb-hh-td"></td>
                  </tr>
                  <tr class="bb-hh-sig-name-tr">
                    <td class="bb-hh-td bb-hh-sig-name-td">${escapeHtml(s.ktName || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-sig-name-td">${escapeHtml(s.qlName || '') || '&nbsp;'}</td>
                    <td class="bb-hh-td bb-hh-sig-name-td">${escapeHtml(s.khoName || '') || '&nbsp;'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        `;
      }
    },
    {
      id: 'xac_nhan_tinh_trang_apple',
      name: 'Biên bản xác nhận tình trạng hàng hóa (Khui seal Apple)',
      code: 'TGDĐ-ĐMX/2019/CS05 • Ban hành lần: 02',
      printTitle: 'BIÊN BẢN XÁC NHẬN TÌNH TRẠNG HÀNG HÓA',
      orientation: 'portrait',
      createDefaultState(isBlankReset) {
        const t = getTodayParts();
        const todayStr = `${t.day}/${t.month}/${t.year}`;
        return {
          hour: isBlankReset ? '' : t.hour,
          minute: isBlankReset ? '' : t.minute,
          day: isBlankReset ? '' : t.day,
          month: isBlankReset ? '' : t.month,
          year: isBlankReset ? '' : t.year,
          storeName: isBlankReset ? '' : '976 - TGD_BLI_GRA - Hộ Phòng.',
          storeAddress: isBlankReset ? '' : '148B, Khóm 2, Phường Hộ Phòng, TX. Giá Rai, Bạc Liêu',
          repName: '',
          repMsnv: '',
          repRole: isBlankReset ? '' : 'Trưởng ca siêu thị.',
          custName: '',
          custCompany: '',
          custTax: '',
          custIdCard: '',
          custAddress: '',
          custPhone: '',
          productName1: '',
          productImei1: '',
          productName2: '',
          productImei2: '',
          invoiceNo: '',
          invoiceDate: isBlankReset ? '' : todayStr,
          itemStatus: '',
          accessoryStatus: '',
          otherIssues: '',
          decision: ''
        };
      },
      buildEditorHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        return `
          <div class="bb-tpl-xnapple">
            <table class="bb-xna-hdr-table">
              <colgroup>
                <col class="bb-xna-hc1">
                <col class="bb-xna-hc2">
                <col class="bb-xna-hc3">
              </colgroup>
              <tbody>
                <tr>
                  <td class="bb-xna-hdr-td bb-xna-logo-td">
                    <div class="bb-xna-logo-box">
                      ${BB_SVG_BLACK_BG}
                      <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                    </div>
                  </td>
                  <td class="bb-xna-hdr-td bb-xna-mid-td">
                    <div class="bb-xna-hdr-sub">BIÊN BẢN XÁC NHẬN<br>TÌNH TRẠNG HÀNG HÓA</div>
                  </td>
                  <td class="bb-xna-hdr-td bb-xna-right-td">
                    <div class="bb-xna-hdr-code">TGDĐ-ĐMX/2019/CS05</div>
                    <div class="bb-xna-hdr-meta">Ban hành lần: 02</div>
                    <div class="bb-xna-hdr-meta">Trang: &nbsp; 1/1</div>
                  </td>
                </tr>
              </tbody>
            </table>

            <h1 class="bb-xna-title">BIÊN BẢN XÁC NHẬN TÌNH TRẠNG HÀNG HÓA</h1>

            <div class="bb-xna-body">
              <div class="bb-xna-line bb-xna-time-line">
                <span>Hôm nay, vào lúc</span>
                ${renderInlineInput('hour', s.hour, { extraClass: 'bb-xna-input is-w-xs is-center is-bold-val', inputMode: 'numeric', maxLength: 2, placeholder: 'giờ', ariaLabel: 'Giờ' })}
                <span>giờ</span>
                ${renderInlineInput('minute', s.minute, { extraClass: 'bb-xna-input is-w-xs is-center is-bold-val', inputMode: 'numeric', maxLength: 2, placeholder: 'phút', ariaLabel: 'Phút' })}
                <span>phút, ngày</span>
                ${renderInlineInput('day', s.day, { extraClass: 'bb-xna-input is-w-xs is-center is-bold-val', inputMode: 'numeric', maxLength: 2, placeholder: 'ngày', ariaLabel: 'Ngày' })}
                <span>tháng</span>
                ${renderInlineInput('month', s.month, { extraClass: 'bb-xna-input is-w-xs is-center is-bold-val', inputMode: 'numeric', maxLength: 2, placeholder: 'tháng', ariaLabel: 'Tháng' })}
                <span>năm</span>
                ${renderInlineInput('year', s.year, { extraClass: 'bb-xna-input is-w-sm is-center is-bold-val', inputMode: 'numeric', maxLength: 4, placeholder: 'năm', ariaLabel: 'Năm' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Tại Cửa hàng :</span>
                ${renderInlineInput('storeName', s.storeName, { extraClass: 'bb-xna-input is-grow is-bold-val is-no-dots-when-filled', placeholder: 'Nhập mã & tên siêu thị...', ariaLabel: 'Tên cửa hàng' })}
                <span class="bb-xna-store-suffix">/Chi Nhánh Công Ty Cổ Phần Thế giới Di động</span>
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Địa chỉ:</span>
                ${renderInlineTextarea('storeAddress', s.storeAddress, { extraClass: 'bb-xna-ta is-grow is-bold-val is-no-dots-when-filled', placeholder: 'Nhập địa chỉ cửa hàng...', ariaLabel: 'Địa chỉ cửa hàng' })}
              </div>

              <div class="bb-xna-line">Chúng tôi gồm:</div>
              <div class="bb-xna-line">Bên A: Đại diện công ty Cổ Phần Thế giới di động</div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Người đại diện:</span>
                ${renderInlineInput('repName', s.repName, { extraClass: 'bb-xna-input is-grow is-bold-val', autoCap: true, syncKey: 'xnaRepName', placeholder: 'Nhập họ tên người đại diện Bên A...', ariaLabel: 'Người đại diện Bên A' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Mã số nhân viên:</span>
                ${renderInlineInput('repMsnv', s.repMsnv, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập mã số nhân viên...', ariaLabel: 'Mã số nhân viên' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Chức vụ:</span>
                ${renderInlineInput('repRole', s.repRole, { extraClass: 'bb-xna-input is-grow is-bold-val is-no-dots-when-filled', placeholder: 'Trưởng ca siêu thị.', ariaLabel: 'Chức vụ' })}
              </div>

              <div class="bb-xna-line bb-xna-gap-top">Bên B: Khách hàng</div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Tên khách hàng:</span>
                ${renderInlineInput('custName', s.custName, { extraClass: 'bb-xna-input is-grow is-bold-val', autoCap: true, syncKey: 'xnaCustName', placeholder: 'Nhập họ tên khách hàng...', ariaLabel: 'Tên khách hàng' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Công ty (nếu có):</span>
                ${renderInlineInput('custCompany', s.custCompany, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập tên công ty (nếu có)...', ariaLabel: 'Công ty khách hàng' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Mã số thuế (nếu có):</span>
                ${renderInlineInput('custTax', s.custTax, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập mã số thuế (nếu có)...', ariaLabel: 'Mã số thuế' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Số CMND:</span>
                ${renderInlineInput('custIdCard', s.custIdCard, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập số CMND / CCCD...', ariaLabel: 'Số CMND' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Địa chỉ:</span>
                ${renderInlineTextarea('custAddress', s.custAddress, { extraClass: 'bb-xna-ta is-grow is-bold-val', placeholder: 'Nhập địa chỉ khách hàng...', ariaLabel: 'Địa chỉ khách hàng' })}
              </div>

              <div class="bb-xna-line bb-xna-flex-line">
                <span class="bb-lbl">Số điện thoại liên lạc:</span>
                ${renderInlineInput('custPhone', s.custPhone, { extraClass: 'bb-xna-input is-grow is-bold-val', inputMode: 'tel', placeholder: 'Nhập số điện thoại...', ariaLabel: 'Số điện thoại liên lạc' })}
              </div>

              <div class="bb-xna-line bb-xna-gap-top">Chúng tôi (bên A và bên B) cùng xác nhận sự việc như sau:</div>

              <div class="bb-xna-indent-para">
                1. Sau khi bên B ký xác nhận lên “Thỏa thuận đồng ý mua hàng”, bên A tiến hành xuất hóa đơn, thu tiền của bên B. Bên A giao hàng cho bên B.
              </div>
              <div class="bb-xna-indent-para">
                2. Tại thời điểm giao hàng, tình trạng vỏ bên ngoài hàng hóa còn mới 100%, còn nguyên niêm phong (lớp nhựa bóng bao bọc bên ngoài vỏ hộp), bên A và bên B tiến hành (mở) khui hộp thì phát hiện hàng hóa không đúng chuẩn của nhà sản xuất (Apple) cụ thể như sau:
              </div>

              <div class="bb-xna-line bb-xna-dual-line">
                <div class="bb-dual-part is-major">
                  <span class="bb-lbl">Tên hàng hóa:</span>
                  ${renderInlineInput('productName1', s.productName1, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'VD: iPhone 13 128GB màu trắng...', ariaLabel: 'Tên hàng hóa 1' })}
                </div>
                <div class="bb-dual-part is-minor">
                  <span class="bb-lbl"><strong><u>Imei1</u></strong>:</span>
                  ${renderInlineInput('productImei1', s.productImei1, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập IMEI / Serial 1...', ariaLabel: 'IMEI 1' })}
                </div>
              </div>

              <div class="bb-xna-line bb-xna-dual-line">
                <div class="bb-dual-part is-major">
                  <span class="bb-lbl">Tên hàng hóa:</span>
                  ${renderInlineInput('productName2', s.productName2, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập tên hàng hóa 2 (nếu có)...', ariaLabel: 'Tên hàng hóa 2' })}
                </div>
                <div class="bb-dual-part is-minor">
                  <span class="bb-lbl"><strong><u>Imei2</u></strong>:</span>
                  ${renderInlineInput('productImei2', s.productImei2, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập IMEI / Serial 2 (nếu có)...', ariaLabel: 'IMEI 2' })}
                </div>
              </div>

              <div class="bb-xna-line bb-xna-dual-line">
                <div class="bb-dual-part is-half">
                  <span class="bb-lbl">Số hóa đơn:</span>
                  ${renderInlineInput('invoiceNo', s.invoiceNo, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'Nhập số hóa đơn...', ariaLabel: 'Số hóa đơn' })}
                </div>
                <div class="bb-dual-part is-half">
                  <span class="bb-lbl">Ngày hóa đơn:</span>
                  ${renderInlineInput('invoiceDate', s.invoiceDate, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'DD/MM/YYYY', ariaLabel: 'Ngày hóa đơn' })}
                </div>
              </div>

              <div class="bb-xna-line bb-xna-bullet-line">
                <span class="bb-xna-dash">-</span>
                <span class="bb-lbl">Tình trạng hàng hóa:</span>
                ${renderInlineTextarea('itemStatus', s.itemStatus, { extraClass: 'bb-xna-ta is-grow is-bold-val', placeholder: 'VD: VỆT DÀI VÀ BỤI BÊN TRONG CAMERA...', ariaLabel: 'Tình trạng hàng hóa' })}
              </div>

              <div class="bb-xna-line bb-xna-bullet-line">
                <span class="bb-xna-dash">-</span>
                <span class="bb-lbl">Tình trạng phụ kiện:</span>
                ${renderInlineInput('accessoryStatus', s.accessoryStatus, { extraClass: 'bb-xna-input is-grow is-bold-val', placeholder: 'VD: NGUYÊN SEAL...', ariaLabel: 'Tình trạng phụ kiện' })}
              </div>

              <div class="bb-xna-line bb-xna-bullet-line">
                <span class="bb-xna-dash">-</span>
                <span class="bb-lbl">Phát sinh khác:</span>
                ${renderInlineTextarea('otherIssues', s.otherIssues, { extraClass: 'bb-xna-ta is-grow is-bold-val', placeholder: 'VD: KHÔNG...', ariaLabel: 'Phát sinh khác' })}
              </div>

              <div class="bb-xna-line bb-xna-decision-wrap">
                <span>3. Nhân viên của bên A đã thông báo cho Trưởng ngành hàng chuyên trách và nhận quyết định xử lý đối với hàng hóa bị lỗi bên trên như sau:</span>
                ${renderInlineTextarea('decision', s.decision, { extraClass: 'bb-xna-ta bb-xna-decision-ta is-bold-val', placeholder: 'Nhập quyết định xử lý...', ariaLabel: 'Quyết định xử lý' })}
              </div>

              <div class="bb-xna-line bb-xna-para">
                Chúng tôi cam kết sự việc mô tả trên biên bản hoàn toàn có thật, trường hợp có sai sót, chúng tôi xin chịu trách nhiệm trước pháp luật.
              </div>

              <div class="bb-xna-sig-grid">
                <div class="bb-xna-sig-col">
                  <div class="bb-xna-sig-title">Đại diện Bên A</div>
                  <div class="bb-xna-sig-note">(Ký và ghi rõ họ tên)</div>
                  <div class="bb-xna-sig-space"></div>
                  <div class="bb-xna-sig-name" data-bb-sync-target="xnaRepName">${escapeHtml(s.repName || '')}</div>
                </div>
                <div class="bb-xna-sig-col">
                  <div class="bb-xna-sig-title">Đại diện Bên B</div>
                  <div class="bb-xna-sig-note">(Ký và ghi rõ họ tên)</div>
                  <div class="bb-xna-sig-space"></div>
                  <div class="bb-xna-sig-name" data-bb-sync-target="xnaCustName">${escapeHtml(s.custName || '')}</div>
                </div>
              </div>
            </div>
          </div>
        `;
      },
      buildPrintHtml(s, ctx) {
        const logoSrc = (ctx && ctx.tgddLogoSrc) || BB_TGDD_LOGO_PATH;
        return `
          <div class="bb-a4-print-page bb-a4-print-xna">
            <div class="bb-tpl-xnapple">
              <table class="bb-xna-hdr-table">
                <colgroup>
                  <col class="bb-xna-hc1">
                  <col class="bb-xna-hc2">
                  <col class="bb-xna-hc3">
                </colgroup>
                <tbody>
                  <tr>
                    <td class="bb-xna-hdr-td bb-xna-logo-td">
                      <div class="bb-xna-logo-box">
                        ${BB_SVG_BLACK_BG}
                        <img class="bb-tgdd-logo-img" src="${logoSrc}" alt="thegioididong.com">
                      </div>
                    </td>
                    <td class="bb-xna-hdr-td bb-xna-mid-td">
                      <div class="bb-xna-hdr-sub">BIÊN BẢN XÁC NHẬN<br>TÌNH TRẠNG HÀNG HÓA</div>
                    </td>
                    <td class="bb-xna-hdr-td bb-xna-right-td">
                      <div class="bb-xna-hdr-code">TGDĐ-ĐMX/2019/CS05</div>
                      <div class="bb-xna-hdr-meta">Ban hành lần: 02</div>
                      <div class="bb-xna-hdr-meta">Trang: &nbsp; 1/1</div>
                    </td>
                  </tr>
                </tbody>
              </table>

              <h1 class="bb-xna-title">BIÊN BẢN XÁC NHẬN TÌNH TRẠNG HÀNG HÓA</h1>

              <div class="bb-xna-body">
                <div class="bb-xna-line bb-xna-time-line">
                  <span>Hôm nay, vào lúc</span>
                  ${renderPrintField(s.hour, 'is-w-xs is-center is-bold-val')}
                  <span>giờ</span>
                  ${renderPrintField(s.minute, 'is-w-xs is-center is-bold-val')}
                  <span>phút, ngày</span>
                  ${renderPrintField(s.day, 'is-w-xs is-center is-bold-val')}
                  <span>tháng</span>
                  ${renderPrintField(s.month, 'is-w-xs is-center is-bold-val')}
                  <span>năm</span>
                  ${renderPrintField(s.year, 'is-w-sm is-center is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Tại Cửa hàng :</span>
                  ${renderPrintField(s.storeName, 'is-grow is-bold-val is-no-dots-when-filled')}
                  <span class="bb-xna-store-suffix">/Chi Nhánh Công Ty Cổ Phần Thế giới Di động</span>
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Địa chỉ:</span>
                  ${renderPrintField(s.storeAddress, 'is-grow is-bold-val is-no-dots-when-filled')}
                </div>

                <div class="bb-xna-line">Chúng tôi gồm:</div>
                <div class="bb-xna-line">Bên A: Đại diện công ty Cổ Phần Thế giới di động</div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Người đại diện:</span>
                  ${renderPrintField(s.repName, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Mã số nhân viên:</span>
                  ${renderPrintField(s.repMsnv, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Chức vụ:</span>
                  ${renderPrintField(s.repRole, 'is-grow is-bold-val is-no-dots-when-filled')}
                </div>

                <div class="bb-xna-line bb-xna-gap-top">Bên B: Khách hàng</div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Tên khách hàng:</span>
                  ${renderPrintField(s.custName, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Công ty (nếu có):</span>
                  ${renderPrintField(s.custCompany, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Mã số thuế (nếu có):</span>
                  ${renderPrintField(s.custTax, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Số CMND:</span>
                  ${renderPrintField(s.custIdCard, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Địa chỉ:</span>
                  ${renderPrintField(s.custAddress, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-flex-line">
                  <span class="bb-lbl">Số điện thoại liên lạc:</span>
                  ${renderPrintField(s.custPhone, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-gap-top">Chúng tôi (bên A và bên B) cùng xác nhận sự việc như sau:</div>

                <div class="bb-xna-indent-para">
                  1. Sau khi bên B ký xác nhận lên “Thỏa thuận đồng ý mua hàng”, bên A tiến hành xuất hóa đơn, thu tiền của bên B. Bên A giao hàng cho bên B.
                </div>
                <div class="bb-xna-indent-para">
                  2. Tại thời điểm giao hàng, tình trạng vỏ bên ngoài hàng hóa còn mới 100%, còn nguyên niêm phong (lớp nhựa bóng bao bọc bên ngoài vỏ hộp), bên A và bên B tiến hành (mở) khui hộp thì phát hiện hàng hóa không đúng chuẩn của nhà sản xuất (Apple) cụ thể như sau:
                </div>

                <div class="bb-xna-line bb-xna-dual-line">
                  <div class="bb-dual-part is-major">
                    <span class="bb-lbl">Tên hàng hóa:</span>
                    ${renderPrintField(s.productName1, 'is-grow is-bold-val')}
                  </div>
                  <div class="bb-dual-part is-minor">
                    <span class="bb-lbl"><strong><u>Imei1</u></strong>:</span>
                    ${renderPrintField(s.productImei1, 'is-grow is-bold-val')}
                  </div>
                </div>

                <div class="bb-xna-line bb-xna-dual-line">
                  <div class="bb-dual-part is-major">
                    <span class="bb-lbl">Tên hàng hóa:</span>
                    ${renderPrintField(s.productName2, 'is-grow is-bold-val')}
                  </div>
                  <div class="bb-dual-part is-minor">
                    <span class="bb-lbl"><strong><u>Imei2</u></strong>:</span>
                    ${renderPrintField(s.productImei2, 'is-grow is-bold-val')}
                  </div>
                </div>

                <div class="bb-xna-line bb-xna-dual-line">
                  <div class="bb-dual-part is-half">
                    <span class="bb-lbl">Số hóa đơn:</span>
                    ${renderPrintField(s.invoiceNo, 'is-grow is-bold-val')}
                  </div>
                  <div class="bb-dual-part is-half">
                    <span class="bb-lbl">Ngày hóa đơn:</span>
                    ${renderPrintField(s.invoiceDate, 'is-grow is-bold-val')}
                  </div>
                </div>

                <div class="bb-xna-line bb-xna-bullet-line">
                  <span class="bb-xna-dash">-</span>
                  <span class="bb-lbl">Tình trạng hàng hóa:</span>
                  ${renderPrintField(s.itemStatus, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-bullet-line">
                  <span class="bb-xna-dash">-</span>
                  <span class="bb-lbl">Tình trạng phụ kiện:</span>
                  ${renderPrintField(s.accessoryStatus, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-bullet-line">
                  <span class="bb-xna-dash">-</span>
                  <span class="bb-lbl">Phát sinh khác:</span>
                  ${renderPrintField(s.otherIssues, 'is-grow is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-decision-print">
                  <span>3. Nhân viên của bên A đã thông báo cho Trưởng ngành hàng chuyên trách và nhận quyết định xử lý đối với hàng hóa bị lỗi bên trên như sau: </span>
                  ${renderPrintField(s.decision, 'bb-xna-p-decision is-bold-val')}
                </div>

                <div class="bb-xna-line bb-xna-para">
                  Chúng tôi cam kết sự việc mô tả trên biên bản hoàn toàn có thật, trường hợp có sai sót, chúng tôi xin chịu trách nhiệm trước pháp luật.
                </div>

                <div class="bb-xna-sig-grid">
                  <div class="bb-xna-sig-col">
                    <div class="bb-xna-sig-title">Đại diện Bên A</div>
                    <div class="bb-xna-sig-note">(Ký và ghi rõ họ tên)</div>
                    <div class="bb-xna-sig-space"></div>
                    <div class="bb-xna-sig-name">${escapeHtml(s.repName || '')}</div>
                  </div>
                  <div class="bb-xna-sig-col">
                    <div class="bb-xna-sig-title">Đại diện Bên B</div>
                    <div class="bb-xna-sig-note">(Ký và ghi rõ họ tên)</div>
                    <div class="bb-xna-sig-space"></div>
                    <div class="bb-xna-sig-name">${escapeHtml(s.custName || '')}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    }
  ];

  // ==========================================================================
  // STATE & LƯU TRỮ ĐỘC LẬP THEO TỪNG MẪU BIÊN BẢN
  // ==========================================================================

  function getTemplateById(id) {
    return BIENBAN_TEMPLATES.find(t => t.id === id) || BIENBAN_TEMPLATES[0];
  }

  let bbStore = {
    activeTemplateId: BIENBAN_TEMPLATES[0].id,
    dataByTemplate: {}
  };

  function ensureTemplateData(tplId, isBlankReset) {
    const tpl = getTemplateById(tplId);
    const def = tpl.createDefaultState(!!isBlankReset);
    if (isBlankReset || !bbStore.dataByTemplate[tpl.id]) {
      bbStore.dataByTemplate[tpl.id] = def;
      return bbStore.dataByTemplate[tpl.id];
    }
    const existing = bbStore.dataByTemplate[tpl.id];
    const merged = Object.assign({}, def);
    Object.keys(def).forEach(k => {
      if (Array.isArray(def[k]) && Array.isArray(existing[k]) && existing[k].length) {
        merged[k] = existing[k].map(item => Object.assign({}, item));
      } else if (typeof def[k] === 'boolean' && typeof existing[k] === 'boolean') {
        merged[k] = existing[k];
      } else if (typeof existing[k] === 'string') {
        merged[k] = existing[k];
      }
    });
    bbStore.dataByTemplate[tpl.id] = merged;
    return merged;
  }

  function loadBbStore() {
    try {
      const raw = localStorage.getItem(BB_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed.activeTemplateId && BIENBAN_TEMPLATES.some(t => t.id === parsed.activeTemplateId)) {
            bbStore.activeTemplateId = parsed.activeTemplateId;
          }
          if (parsed.dataByTemplate && typeof parsed.dataByTemplate === 'object') {
            bbStore.dataByTemplate = parsed.dataByTemplate;
          }
        }
      }
    } catch (e) { }
    ensureTemplateData(bbStore.activeTemplateId, false);
  }

  function saveBbStore() {
    try {
      localStorage.setItem(BB_STORAGE_KEY, JSON.stringify(bbStore));
    } catch (e) { }
  }

  function getActiveTemplate() {
    return getTemplateById(bbStore.activeTemplateId);
  }

  function getActiveTemplateState() {
    const tpl = getActiveTemplate();
    return ensureTemplateData(tpl.id, false);
  }

  // ==========================================================================
  // RENDER DROPDOWN MENU & TRANG A4 NHẬP LIỆU TRỰC TIẾP
  // ==========================================================================

  function populateTemplateSelect() {
    const sel = document.getElementById('stBbTemplateSelect');
    if (!sel) return;
    const activeId = bbStore.activeTemplateId;
    sel.innerHTML = BIENBAN_TEMPLATES.map((tpl, idx) => {
      const prefix = BIENBAN_TEMPLATES.length > 1 ? `${idx + 1}. ` : '';
      const selected = tpl.id === activeId ? ' selected' : '';
      return `<option value="${escapeHtml(tpl.id)}"${selected}>${escapeHtml(prefix + tpl.name)}</option>`;
    }).join('');
    sel.value = activeId;
  }

  function autoResizeBbTextarea(ta) {
    if (!ta || !ta.style) return;
    ta.style.height = 'auto';
    const sh = ta.scrollHeight || 0;
    if (sh > 0) ta.style.height = `${sh}px`;
  }

  function autoResizeAllBbTextareas() {
    const pageEl = document.getElementById('stBbA4Page');
    if (!pageEl || typeof pageEl.querySelectorAll !== 'function') return;
    pageEl.querySelectorAll('textarea.bb-inline-ta').forEach(autoResizeBbTextarea);
  }

  function getBbStageInnerWidth(stageEl) {
    if (!stageEl) return 794;
    const cw = stageEl.clientWidth || 0;
    if (cw > 40) {
      let padX = 24;
      try {
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
          const cs = window.getComputedStyle(stageEl);
          padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
        }
      } catch (e) { }
      return Math.max(240, cw - padX - 4);
    }
    const vw = (typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 794;
    return Math.max(240, vw - 28);
  }

  function applyBienBanPreviewScale() {
    const stage = document.getElementById('stBbPreviewStage');
    const scaleWrap = document.getElementById('stBbScaleWrap');
    const pageEl = document.getElementById('stBbA4Page');
    if (!stage || !scaleWrap || !pageEl) return;

    const tpl = getActiveTemplate();
    const isLandscape = tpl.orientation === 'landscape';
    const pageW = pageEl.offsetWidth || (isLandscape ? 1122.5 : 793.7);
    const pageH = pageEl.offsetHeight || (isLandscape ? 793.7 : 1122.5);
    const availW = getBbStageInnerWidth(stage);
    const fitScale = Math.min(1, availW / pageW);
    const scale = (bbMobileZoom && fitScale < 0.85) ? Math.min(1, 0.85) : fitScale;

    const scaledW = Math.ceil(pageW * scale);
    const scaledH = Math.ceil(pageH * scale);
    const needsScroll = scaledW > availW + 2;

    pageEl.style.transformOrigin = 'top left';
    pageEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(4)})` : 'none';
    scaleWrap.style.width = `${scaledW}px`;
    scaleWrap.style.height = `${scaledH}px`;
    stage.style.justifyContent = needsScroll ? 'flex-start' : 'center';
  }

  function syncBbZoomBtnUi() {
    const btn = document.getElementById('stBbBtnZoom');
    if (!btn) return;
    btn.classList.toggle('is-active', bbMobileZoom);
    btn.innerHTML = bbMobileZoom
      ? '<i class="fa-solid fa-magnifying-glass-minus"></i> <span>Thu gọn</span>'
      : '<i class="fa-solid fa-magnifying-glass-plus"></i> <span>Phóng to</span>';
  }

  function renderBienBanTab() {
    populateTemplateSelect();
    const tpl = getActiveTemplate();
    const state = getActiveTemplateState();
    const pageEl = document.getElementById('stBbA4Page');
    const badgeEl = document.getElementById('stBbTemplateCodeBadge');
    const printBtn = document.getElementById('stBbBtnPrint');

    if (badgeEl) {
      badgeEl.textContent = tpl.code || '';
      badgeEl.classList.toggle('hidden', !tpl.code);
    }
    if (printBtn) {
      const label = tpl.orientation === 'landscape' ? 'In A4 ngang' : 'In A4 đứng';
      printBtn.innerHTML = `<i class="fa-solid fa-print"></i> ${label}`;
      printBtn.title = `In trực tiếp khổ giấy ${label.toLowerCase()}`;
    }

    if (!pageEl) return;
    pageEl.classList.toggle('is-landscape', tpl.orientation === 'landscape');
    pageEl.innerHTML = tpl.buildEditorHtml(state, {
      tgddLogoSrc: bbTgddLogoDataUrl || BB_TGDD_LOGO_PATH
    });

    autoResizeAllBbTextareas();
    applyBienBanPreviewScale();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        autoResizeAllBbTextareas();
        applyBienBanPreviewScale();
      });
    }
  }

  function selectBienBanTemplate(templateId) {
    const tpl = getTemplateById(templateId);
    bbStore.activeTemplateId = tpl.id;
    ensureTemplateData(tpl.id, false);
    saveBbStore();
    renderBienBanTab();
  }

  function resetCurrentBienBanTemplate() {
    const tpl = getActiveTemplate();
    ensureTemplateData(tpl.id, true);
    saveBbStore();
    renderBienBanTab();
    if (typeof showToast === 'function') {
      showToast('Đã xoá trắng dữ liệu mẫu biên bản hiện tại', 'info');
    }
  }

  // ==========================================================================
  // IN TRỰC TIẾP A4 (CHỮ ĐEN SẮC NÉT, GIỮ LOGO MÀU & ĐƯỜNG CHẤM BI)
  // ==========================================================================

  async function ensureBbTgddLogoDataUrl() {
    if (bbTgddLogoDataUrl) return bbTgddLogoDataUrl;
    try {
      const resp = await fetch(BB_TGDD_LOGO_PATH);
      if (resp && resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
        if (dataUrl) {
          bbTgddLogoDataUrl = dataUrl;
          return dataUrl;
        }
      }
    } catch (e) { }
    return BB_TGDD_LOGO_PATH;
  }

  function buildBbPrintStyles(orientation) {
    const isLand = orientation === 'landscape';
    const pageW = isLand ? '297mm' : '210mm';
    const pageH = isLand ? '210mm' : '297mm';
    return `
      @page { size: A4 ${isLand ? 'landscape' : 'portrait'}; margin: 0; }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: ${pageW};
        background: #ffffff;
        color: #000000;
        font-family: 'Calibri', 'Carlito', 'Plus Jakarta Sans', Arial, sans-serif;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bb-a4-print-page {
        width: ${pageW};
        min-height: ${isLand ? '209mm' : '296mm'};
        padding: 15mm 18mm 16mm 18mm;
        background: #ffffff;
        color: #000000;
      }
      .bb-tpl-apple {
        width: 100%;
        color: #000000;
        font-size: 11.5pt;
        line-height: 1.55;
      }
      .bb-hdr-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 6mm;
      }
      .bb-hdr-c1 { width: 38.5%; }
      .bb-hdr-c2 { width: 33.5%; }
      .bb-hdr-c3 { width: 28%; }
      .bb-hdr-td {
        border: 0.75pt solid #000000;
        vertical-align: middle;
        padding: 2mm 2.5mm;
        text-align: center;
      }
      .bb-hdr-logo-td {
        padding: 1.2mm;
      }
      .bb-hdr-logo-box {
        position: relative;
        width: 100%;
        height: 18mm;
        background: #000000 !important;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.5mm 2.5mm;
        overflow: hidden;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bb-logo-bg-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }
      .bb-tgdd-logo-img {
        position: relative;
        z-index: 1;
        max-width: 96%;
        max-height: 14mm;
        width: auto;
        height: auto;
        object-fit: contain;
        display: block;
      }
      .bb-hdr-phuluc {
        font-size: 10.8pt;
        font-weight: 700;
        text-decoration: underline;
        line-height: 1.3;
        margin-bottom: 1.2mm;
      }
      .bb-hdr-sub {
        font-size: 10.6pt;
        font-weight: 700;
        font-style: italic;
        line-height: 1.3;
      }
      .bb-hdr-code {
        font-size: 10.5pt;
        font-weight: 700;
        line-height: 1.35;
      }
      .bb-hdr-meta {
        font-size: 10.4pt;
        font-weight: 400;
        line-height: 1.35;
      }
      .bb-doc-title {
        margin: 0 0 4.5mm 0;
        text-align: center;
        font-size: 14.2pt;
        font-weight: 700;
        letter-spacing: 0.01em;
        line-height: 1.28;
        color: #000000;
      }
      .bb-doc-body {
        width: 100%;
      }
      .bb-line {
        margin: 0 0 1.3mm 0;
        font-size: 11.4pt;
        line-height: 1.52;
        color: #000000;
      }
      .bb-gap-top {
        margin-top: 3.5mm;
      }
      .bb-section-head {
        margin: 4mm 0 1.2mm 0;
        font-size: 11.4pt;
        font-weight: 700;
        line-height: 1.45;
      }
      .bb-time-line {
        display: flex;
        align-items: baseline;
        flex-wrap: nowrap;
        gap: 1.2mm;
      }
      .bb-flex-line {
        display: flex;
        align-items: baseline;
        gap: 1.6mm;
      }
      .bb-dual-line {
        display: flex;
        align-items: baseline;
        gap: 4mm;
      }
      .bb-dual-part {
        display: flex;
        align-items: baseline;
        gap: 1.6mm;
        min-width: 0;
      }
      .bb-dual-part.is-major { flex: 1.28; }
      .bb-dual-part.is-minor { flex: 0.92; }
      .bb-dual-part.is-half { flex: 1; }
      .bb-lbl {
        flex-shrink: 0;
        white-space: nowrap;
      }
      .bb-p-field {
        display: inline-block;
        min-height: 5.5mm;
        padding: 0 1.2mm 0.2mm 1.2mm;
        border-bottom: 0.8pt dotted #000000;
        color: #000000;
        line-height: 1.4;
        vertical-align: baseline;
        word-break: break-word;
      }
      .bb-p-field.is-grow {
        flex: 1 1 auto;
        min-width: 14mm;
      }
      .bb-p-field.is-w-xs {
        width: 11mm;
        flex-shrink: 0;
      }
      .bb-p-field.is-w-sm {
        width: 15mm;
        flex-shrink: 0;
      }
      .bb-p-field.is-center {
        text-align: center;
      }
      .bb-p-field.is-bold-val {
        font-weight: 700;
      }
      .bb-p-field.is-no-dots-when-filled.has-val {
        border-bottom-color: transparent;
        padding-left: 0;
      }
      .bb-status-line {
        margin-top: 1.6mm;
        margin-bottom: 1.4mm;
      }
      .bb-underline {
        text-decoration: underline;
      }
      .bb-para {
        text-align: justify;
        line-height: 1.5;
      }
      .bb-sig-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12mm;
        margin-top: 6mm;
        text-align: center;
        page-break-inside: avoid;
      }
      .bb-sig-title {
        font-size: 11.4pt;
        font-weight: 700;
        line-height: 1.35;
      }
      .bb-sig-note {
        font-size: 11pt;
        font-weight: 400;
        line-height: 1.35;
      }
      .bb-sig-space {
        height: 24mm;
      }
      .bb-sig-name {
        font-size: 11.4pt;
        font-weight: 700;
        min-height: 5.5mm;
      }

      /* --- Mẫu 2: Bản tường trình sự việc (F-KL-01) --- */
      .bb-a4-print-tt {
        padding: 13mm 16mm 13mm 16mm;
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
      }
      .bb-tpl-tuongtrinh {
        width: 100%;
        color: #000000;
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 10.5pt;
        line-height: 1.4;
      }
      .bb-tt-hdr-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 5mm;
      }
      .bb-tt-hc1 { width: 27.5%; }
      .bb-tt-hc2 { width: 49%; }
      .bb-tt-hc3 { width: 23.5%; }
      .bb-tt-hdr-td {
        border: 1.1pt solid #000000;
        vertical-align: middle;
        padding: 1.5mm 2.2mm;
      }
      .bb-tt-logo-td {
        padding: 1.6mm 2.4mm;
      }
      .bb-tt-logo-box {
        position: relative;
        width: 100%;
        height: 13mm;
        background: #000000 !important;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.2mm 2mm;
        overflow: hidden;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bb-tt-logo-box .bb-tgdd-logo-img {
        max-height: 10.4mm;
      }
      .bb-tt-title-td {
        text-align: center;
      }
      .bb-tt-title {
        font-size: 13.5pt;
        font-weight: 700;
        color: #555555;
        letter-spacing: 0.01em;
        line-height: 1.2;
      }
      .bb-tt-meta-td {
        text-align: left;
        vertical-align: top;
        padding: 1.4mm 2.2mm;
        color: #555555;
        font-size: 9.8pt;
        line-height: 1.3;
      }
      .bb-tt-meta-top {
        margin-bottom: 4.2mm;
      }
      .bb-tt-info-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 6mm;
      }
      .bb-tt-ic1 { width: 19.5%; }
      .bb-tt-ic2 { width: 31%; }
      .bb-tt-ic3 { width: 3.5%; }
      .bb-tt-ic4 { width: 24%; }
      .bb-tt-ic5 { width: 22%; }
      .bb-tt-lbl-td {
        font-size: 10.3pt;
        color: #000000;
        padding: 1.4mm 1.5mm 0.8mm 0;
        vertical-align: bottom;
        white-space: nowrap;
      }
      .bb-tt-val-td {
        padding: 1.4mm 1mm 0.5mm 1mm;
        border-bottom: 0.9pt solid #000000;
        vertical-align: bottom;
      }
      .bb-tt-p-val {
        font-size: 10.5pt;
        color: #000000;
        min-height: 6.4mm;
        word-break: break-word;
      }
      .bb-tt-p-val.is-bold-val {
        font-weight: 700;
      }
      .bb-tt-body-label {
        font-size: 10.5pt;
        font-weight: 700;
        color: #000000;
        margin-bottom: 1mm;
      }
      .bb-tt-ruled-box {
        position: relative;
        width: 100%;
        min-height: 165.6mm;
        margin-bottom: 5.5mm;
      }
      .bb-tt-ruled-lines {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 0;
      }
      .bb-tt-ruled-row {
        height: 6.9mm;
        border-bottom: 0.85pt dotted #000000;
        box-sizing: border-box;
      }
      .bb-tt-ruled-print-text {
        position: relative;
        z-index: 1;
        width: 100%;
        min-height: 165.6mm;
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 10.5pt;
        line-height: 6.9mm;
        padding-top: 1.1mm;
        color: #000000;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .bb-tt-pledge {
        font-size: 10.3pt;
        font-weight: 700;
        line-height: 1.4;
        color: #000000;
        margin-bottom: 4.5mm;
      }
      .bb-tt-sig-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        page-break-inside: avoid;
      }
      .bb-tt-sc1 { width: 22.5%; }
      .bb-tt-sc2 { width: 41.5%; }
      .bb-tt-sc3 { width: 10%; }
      .bb-tt-sc4 { width: 26%; }
      .bb-tt-sig-lbl {
        font-size: 10.2pt;
        font-style: italic;
        line-height: 1.32;
        color: #000000;
        vertical-align: bottom;
        padding-right: 1.5mm;
      }
      .bb-tt-sig-date-lbl {
        font-size: 10.2pt;
        font-style: italic;
        color: #000000;
        vertical-align: bottom;
        text-align: right;
        padding-right: 2mm;
        white-space: nowrap;
      }
      .bb-tt-sig-val {
        border-bottom: 0.9pt solid #000000;
        vertical-align: bottom;
        padding: 0 1.5mm 0.6mm 1.5mm;
      }
      .bb-tt-p-sig-val {
        font-size: 10.5pt;
        text-align: center;
        color: #000000;
      }
      .bb-tt-p-sig-val.is-bold-val {
        font-weight: 700;
      }

      /* --- Mẫu 3: Biên bản xử lý kỷ luật (Biểu mẫu F-06-03) --- */
      .bb-a4-print-kl {
        padding: 12mm 16mm 12mm 16mm;
        font-family: 'Times New Roman', Times, Georgia, serif;
      }
      .bb-tpl-kyluat {
        width: 100%;
        color: #000000;
        font-family: 'Times New Roman', Times, Georgia, serif;
        font-size: 11.2pt;
        line-height: 1.38;
      }
      .bb-kl-hdr-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 4.5mm;
      }
      .bb-kl-hc1 { width: 28%; }
      .bb-kl-hc2 { width: 50%; }
      .bb-kl-hc3 { width: 22%; }
      .bb-kl-hdr-td {
        border: 1.1pt solid #000000;
        vertical-align: middle;
        padding: 1.4mm 2mm;
      }
      .bb-kl-logo-td {
        padding: 2mm 1.5mm;
      }
      .bb-kl-logo-box {
        width: 100%;
        height: 9.2mm;
        background: #000000 !important;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bb-kl-logo-svg {
        width: 100%;
        height: 100%;
        display: block;
      }
      .bb-kl-title-td {
        text-align: center;
      }
      .bb-kl-title {
        font-size: 13.5pt;
        font-weight: 700;
        color: #666666;
        letter-spacing: 0.01em;
        line-height: 1.2;
      }
      .bb-kl-meta-td {
        text-align: left;
        vertical-align: top;
        padding: 1.2mm 2mm;
        color: #666666;
        font-size: 10.2pt;
        line-height: 1.3;
      }
      .bb-kl-meta-top {
        margin-bottom: 3.6mm;
      }
      .bb-kl-info-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 5mm;
      }
      .bb-kl-ic1 { width: 19.5%; }
      .bb-kl-ic2 { width: 32%; }
      .bb-kl-ic3 { width: 3.5%; }
      .bb-kl-ic4 { width: 23.5%; }
      .bb-kl-ic5 { width: 21.5%; }
      .bb-kl-lbl-td {
        font-size: 11pt;
        color: #000000;
        padding: 1.2mm 1.5mm 0.6mm 0;
        vertical-align: bottom;
        white-space: nowrap;
      }
      .bb-kl-val-td {
        padding: 1.2mm 1mm 0.4mm 1mm;
        border-bottom: 0.9pt solid #000000;
        vertical-align: bottom;
      }
      .bb-kl-p-val {
        font-size: 11pt;
        color: #000000;
        min-height: 6mm;
        word-break: break-word;
      }
      .bb-kl-p-val.is-bold-val {
        font-weight: 700;
      }
      .bb-kl-sec-title {
        font-size: 11.2pt;
        font-weight: 700;
        color: #000000;
        margin: 0 0 1mm 0;
      }
      .bb-kl-ruled-box {
        position: relative;
        width: 100%;
        min-height: 119.7mm;
        margin-bottom: 3.5mm;
      }
      .bb-kl-ruled-row {
        height: 6.3mm;
        border-bottom: 0.85pt dotted #000000;
        box-sizing: border-box;
      }
      .bb-kl-ruled-print-text {
        position: relative;
        z-index: 1;
        width: 100%;
        min-height: 119.7mm;
        font-family: 'Times New Roman', Times, Georgia, serif;
        font-size: 11pt;
        line-height: 6.3mm;
        padding-top: 0.9mm;
        color: #000000;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .bb-kl-chk-list {
        padding-left: 10mm;
        margin: 1mm 0 3.2mm 0;
        display: flex;
        flex-direction: column;
        gap: 1.2mm;
      }
      .bb-kl-chk-row {
        display: flex;
        align-items: center;
        gap: 2.2mm;
        font-size: 11pt;
        line-height: 1.35;
        color: #000000;
      }
      .bb-kl-chk-box {
        width: 3.5mm;
        height: 3.5mm;
        border: 0.85pt solid #000000;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 9.5pt;
        font-weight: 700;
        line-height: 1;
        flex-shrink: 0;
      }
      .bb-kl-note-line {
        font-size: 11pt;
        line-height: 1.45;
        color: #000000;
      }
      .bb-kl-effective-line {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 1.2mm;
        margin-bottom: 2.4mm;
      }
      .bb-kl-p-months {
        display: inline-block;
        min-width: 11mm;
        padding: 0 1.2mm;
        border-bottom: 0.85pt solid #000000;
        text-align: center;
        line-height: 1.25;
      }
      .bb-kl-p-months.is-bold-val {
        font-weight: 700;
      }
      .bb-kl-commit-line {
        margin-bottom: 3.5mm;
      }
      .bb-kl-sig-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        page-break-inside: avoid;
      }
      .bb-kl-sc1 { width: 65%; }
      .bb-kl-sc2 { width: 10.5%; }
      .bb-kl-sc3 { width: 24.5%; }
      .bb-kl-sig-td {
        border: 1.1pt solid #000000;
        padding: 2mm 2.2mm;
        vertical-align: middle;
        height: 9.4mm;
      }
      .bb-kl-sig-lbl {
        font-size: 11pt;
        font-style: italic;
        color: #000000;
        margin-right: 1.5mm;
      }
      .bb-kl-sig-date-lbl {
        font-size: 11pt;
        font-style: italic;
        color: #000000;
        white-space: nowrap;
      }
      .bb-kl-p-sig-name {
        font-size: 11pt;
        font-weight: 700;
        color: #000000;
      }
      .bb-kl-p-sig-date {
        font-size: 11pt;
        text-align: center;
        color: #000000;
      }

      /* --- Mẫu 4: Bảng cam kết (Biểu mẫu F-03-13) --- */
      .bb-tpl-camket {
        width: 100%;
        color: #000000;
        font-family: 'Times New Roman', Times, Georgia, serif;
        font-size: 11.2pt;
        line-height: 1.38;
      }
      .bb-ck-ruled-box {
        position: relative;
        width: 100%;
        min-height: 160mm;
        margin-bottom: 3.5mm;
      }
      .bb-ck-ruled-row {
        height: 6.4mm;
        border-bottom: 0.85pt dotted #000000;
        box-sizing: border-box;
      }
      .bb-ck-ruled-print-text {
        position: relative;
        z-index: 1;
        width: 100%;
        min-height: 160mm;
        font-family: 'Times New Roman', Times, Georgia, serif;
        font-size: 11pt;
        line-height: 6.4mm;
        padding-top: 0.9mm;
        color: #000000;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .bb-ck-footer {
        margin-left: auto;
        width: 82mm;
        text-align: center;
        page-break-inside: avoid;
      }
      .bb-ck-date-line {
        display: flex;
        align-items: baseline;
        justify-content: center;
        flex-wrap: nowrap;
        gap: 1mm;
        font-size: 10.8pt;
        line-height: 1.4;
        margin-bottom: 1.4mm;
        white-space: nowrap;
      }
      .bb-ck-p-place { width: 22mm; flex-shrink: 0; }
      .bb-ck-p-d { width: 8.5mm; flex-shrink: 0; }
      .bb-ck-p-y { width: 12mm; flex-shrink: 0; }
      .bb-ck-sig-block {
        text-align: center;
      }
      .bb-ck-sig-title {
        font-size: 11.2pt;
        font-weight: 700;
        line-height: 1.35;
      }
      .bb-ck-sig-note {
        font-size: 10.8pt;
        font-weight: 400;
        line-height: 1.35;
      }
      .bb-ck-sig-space {
        height: 19mm;
      }
      .bb-ck-sig-name {
        font-size: 11.2pt;
        font-weight: 700;
        min-height: 5.5mm;
      }

      /* --- Mẫu 5: Đơn xin thôi việc --- */
      .bb-a4-print-tv {
        padding: 13mm 16mm 13mm 16mm;
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
      }
      .bb-tpl-thoiviec {
        width: 100%;
        color: #000000;
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 10.4pt;
        line-height: 1.4;
      }
      .bb-tv-motto-wrap {
        text-align: center;
        color: #6b7280;
        margin-bottom: 3.5mm;
      }
      .bb-tv-country {
        font-size: 10.6pt;
        font-weight: 700;
        line-height: 1.35;
      }
      .bb-tv-motto {
        font-size: 10.2pt;
        font-weight: 700;
        line-height: 1.35;
      }
      .bb-tv-motto-rule {
        width: 36mm;
        margin: 1.5mm auto 0 auto;
        border-bottom: 1.2pt dashed #737373;
      }
      .bb-tv-main-title {
        margin: 2.5mm 0 3.5mm 0;
        text-align: center;
        font-size: 18pt;
        font-weight: 700;
        color: #6b7280;
        letter-spacing: 0.02em;
        line-height: 1.2;
      }
      .bb-tv-top-date {
        display: flex;
        align-items: baseline;
        justify-content: flex-end;
        gap: 1.2mm;
        margin-bottom: 3.5mm;
        font-size: 10.4pt;
        color: #000000;
      }
      .bb-tv-p-d { width: 10mm; flex-shrink: 0; }
      .bb-tv-p-y { width: 13.5mm; flex-shrink: 0; }
      .bb-tv-main-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 4.5mm;
      }
      .bb-tv-mc1 { width: 50%; }
      .bb-tv-mc2 { width: 50%; }
      .bb-tv-info-td {
        border: 1pt solid #000000;
        padding: 1.8mm 2.2mm;
        vertical-align: middle;
      }
      .bb-tv-field-row {
        display: flex;
        align-items: baseline;
        gap: 1.5mm;
      }
      .bb-tv-lbl {
        flex-shrink: 0;
        white-space: nowrap;
        color: #000000;
      }
      .bb-tv-reason-td {
        border: 1pt solid #000000;
        padding: 2mm 2.4mm 2.6mm 2.4mm;
        vertical-align: top;
      }
      .bb-tv-resign-date-line {
        display: flex;
        align-items: baseline;
        gap: 1.2mm;
        margin-bottom: 1.2mm;
      }
      .bb-tv-reason-lbl {
        margin-bottom: 0.8mm;
      }
      .bb-tv-ruled-box {
        position: relative;
        width: 100%;
        min-height: 20.4mm;
        margin-bottom: 2.2mm;
      }
      .bb-tv-ruled-row {
        height: 6.8mm;
        border-bottom: 0.85pt dotted #000000;
        box-sizing: border-box;
      }
      .bb-tv-ruled-print-text {
        position: relative;
        z-index: 1;
        width: 100%;
        min-height: 20.4mm;
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 10.4pt;
        line-height: 6.8mm;
        padding-top: 1mm;
        color: #000000;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .bb-tv-closing {
        font-size: 10.4pt;
        line-height: 1.48;
        color: #000000;
      }
      .bb-tv-sig-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        margin-bottom: 5.5mm;
        page-break-inside: avoid;
      }
      .bb-tv-sig-td {
        border: 1pt solid #000000;
        padding: 2mm 2.4mm;
        vertical-align: top;
        height: 38mm;
      }
      .bb-tv-sig-inner {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        height: 34mm;
      }
      .bb-tv-sig-head {
        text-align: center;
      }
      .bb-tv-sig-role {
        font-size: 10.6pt;
        text-decoration: underline;
        line-height: 1.35;
      }
      .bb-tv-sig-sub {
        font-size: 10pt;
        font-style: italic;
        line-height: 1.35;
      }
      .bb-tv-sig-mid {
        flex: 1;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding-bottom: 1.5mm;
      }
      .bb-tv-sig-sync-name {
        font-size: 10.5pt;
        font-weight: 700;
        color: #000000;
      }
      .bb-tv-sig-date-row {
        display: flex;
        align-items: baseline;
        gap: 1.5mm;
        font-size: 10.2pt;
      }
      .bb-tv-p-sig-date {
        font-size: 10.2pt;
        color: #000000;
      }
      .bb-tv-debt-heading {
        font-size: 10.4pt;
        margin-bottom: 1.8mm;
        color: #000000;
      }
      .bb-tv-debt-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
        page-break-inside: avoid;
      }
      .bb-tv-dc1 { width: 19%; }
      .bb-tv-dc2 { width: 37%; }
      .bb-tv-dc3 { width: 26.5%; }
      .bb-tv-dc4 { width: 17.5%; }
      .bb-tv-debt-th {
        border: 1pt solid #000000;
        padding: 1.4mm 1.6mm;
        text-align: center;
        vertical-align: middle;
        font-size: 10pt;
        font-weight: 400;
        line-height: 1.32;
        color: #000000;
      }
      .bb-tv-debt-unit {
        border: 1pt solid #000000;
        text-align: center;
        vertical-align: middle;
        font-size: 10.4pt;
        color: #000000;
      }
      .bb-tv-debt-td {
        border: 1pt solid #000000;
        padding: 1.5mm 2mm;
        height: 11.2mm;
        vertical-align: middle;
      }
      .bb-tv-p-debt {
        font-size: 10pt;
        color: #000000;
        word-break: break-word;
      }
      .bb-tv-p-debt.is-center {
        text-align: center;
      }

      /* --- Mẫu 6: Biên bản hủy hàng --- */
      .bb-a4-print-hh {
        padding: 11mm 13mm 11mm 13mm;
        font-family: 'Times New Roman', Times, Georgia, serif;
      }
      .bb-tpl-huyhang {
        width: 100%;
        color: #000000;
        font-family: 'Times New Roman', Times, Georgia, serif;
        font-size: 10.8pt;
        line-height: 1.38;
      }
      .bb-hh-header {
        text-align: center;
        margin-bottom: 3mm;
      }
      .bb-hh-country,
      .bb-hh-motto {
        font-size: 10.8pt;
        line-height: 1.32;
        color: #000000;
      }
      .bb-hh-title {
        margin: 2.5mm 0 0 0;
        font-size: 16.5pt;
        font-weight: 700;
        letter-spacing: 0.01em;
        line-height: 1.25;
        color: #000000;
      }
      .bb-hh-date-line {
        display: flex;
        align-items: baseline;
        flex-wrap: nowrap;
        gap: 1mm;
        margin-bottom: 3.5mm;
        font-size: 10.8pt;
      }
      .bb-hh-p-d { width: 11mm; flex-shrink: 0; }
      .bb-hh-p-y { width: 13mm; flex-shrink: 0; }
      .bb-hh-p-hm { width: 9mm; flex-shrink: 0; }
      .bb-hh-staff-table,
      .bb-hh-items-table,
      .bb-hh-sig-table {
        width: 100%;
        border-collapse: collapse;
        table-layout: fixed;
      }
      .bb-hh-staff-table { margin-bottom: 3.5mm; }
      .bb-hh-items-table { margin-bottom: 6mm; }
      .bb-hh-sig-table { page-break-inside: avoid; }
      .bb-hh-sc1 { width: 25%; }
      .bb-hh-sc2 { width: 51%; }
      .bb-hh-sc3 { width: 24%; }
      .bb-hh-ic1 { width: 25%; }
      .bb-hh-ic2 { width: 23%; }
      .bb-hh-ic3 { width: 28%; }
      .bb-hh-ic4 { width: 15.5%; }
      .bb-hh-ic5 { width: 8.5%; }
      .bb-hh-th {
        border: 0.8pt solid #000000;
        padding: 1.5mm 1.5mm;
        text-align: center;
        vertical-align: middle;
        font-weight: 700;
        font-size: 10.6pt;
        color: #000000;
      }
      .bb-hh-td {
        border: 0.8pt solid #000000;
        padding: 1.2mm 1.6mm;
        vertical-align: middle;
        height: 6.4mm;
      }
      .bb-hh-p-staff {
        text-align: center;
        font-size: 10.6pt;
        color: #000000;
      }
      .bb-hh-p-staff.is-bold-val { font-weight: 700; }
      .bb-hh-details {
        margin-bottom: 2.5mm;
      }
      .bb-hh-line {
        margin: 0 0 0.8mm 0;
        font-size: 10.8pt;
        line-height: 1.42;
        color: #000000;
      }
      .bb-hh-flex {
        display: flex;
        align-items: baseline;
        gap: 1.4mm;
      }
      .bb-hh-time-row {
        display: flex;
        align-items: baseline;
        gap: 0.9mm;
      }
      .bb-hh-lbl {
        flex-shrink: 0;
        white-space: nowrap;
      }
      .bb-hh-p-cell {
        font-size: 10.3pt;
        color: #000000;
        word-break: break-word;
      }
      .bb-hh-p-cell.is-center { text-align: center; }
      .bb-hh-p-cell.is-right { text-align: right; }
      .bb-hh-p-cell.is-bold-val { font-weight: 700; }
      .bb-hh-total-lbl {
        border: 0.8pt solid #000000;
        text-align: center;
        font-weight: 700;
        font-size: 10.8pt;
        color: #dc2626;
        padding: 1.4mm 1.5mm;
      }
      .bb-hh-total-val {
        border: 0.8pt solid #000000;
        background: #fce4d6 !important;
        text-align: right;
        font-weight: 700;
        font-size: 10.8pt;
        color: #dc2626;
        padding: 1.4mm 1.8mm;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bb-hh-sig-space-tr td {
        height: 24mm;
      }
      .bb-hh-sig-name-td {
        text-align: center;
        font-weight: 700;
        font-size: 10.6pt;
        height: 6.8mm;
        color: #000000;
      }

      /* --- Mẫu 7: Biên bản xác nhận tình trạng hàng hóa (Khui seal Apple) --- */
      .bb-a4-print-xna {
        padding: 11mm 16mm 12mm 16mm;
        font-family: 'Times New Roman', Times, Georgia, serif;
      }
      .bb-tpl-xnapple {
        width: 100%;
        color: #000000;
        font-family: 'Times New Roman', Times, Georgia, serif;
        font-size: 11pt;
        line-height: 1.4;
      }
      .bb-xna-hdr-table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 1px;
        border: 1.4pt solid #000000;
        table-layout: fixed;
        margin-bottom: 3.5mm;
      }
      .bb-xna-hc1 { width: 39%; }
      .bb-xna-hc2 { width: 33.5%; }
      .bb-xna-hc3 { width: 27.5%; }
      .bb-xna-hdr-td {
        border: 0.75pt solid #000000;
        vertical-align: middle;
        padding: 1.5mm 2mm;
        text-align: center;
      }
      .bb-xna-logo-td {
        padding: 0.8mm;
      }
      .bb-xna-logo-box {
        position: relative;
        width: 100%;
        height: 16.5mm;
        background: #000000 !important;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.4mm 2.2mm;
        overflow: hidden;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .bb-xna-hdr-sub {
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 10.2pt;
        font-weight: 700;
        font-style: italic;
        color: #6b7280;
        line-height: 1.32;
      }
      .bb-xna-hdr-code {
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 9.8pt;
        font-weight: 700;
        color: #6b7280;
        line-height: 1.32;
        white-space: nowrap;
      }
      .bb-xna-hdr-meta {
        font-family: Arial, 'Plus Jakarta Sans', Helvetica, sans-serif;
        font-size: 9.8pt;
        color: #6b7280;
        line-height: 1.32;
      }
      .bb-xna-title {
        margin: 0 0 3mm 0;
        text-align: center;
        font-size: 13.5pt;
        font-weight: 700;
        line-height: 1.25;
        color: #000000;
      }
      .bb-xna-line {
        margin: 0 0 1mm 0;
        font-size: 11pt;
        line-height: 1.4;
        color: #000000;
      }
      .bb-xna-gap-top {
        margin-top: 3.2mm;
      }
      .bb-xna-time-line {
        display: flex;
        align-items: baseline;
        flex-wrap: nowrap;
        gap: 1mm;
      }
      .bb-xna-flex-line {
        display: flex;
        align-items: baseline;
        gap: 1.4mm;
      }
      .bb-xna-store-suffix {
        flex-shrink: 0;
        white-space: nowrap;
      }
      .bb-xna-indent-para {
        margin: 0 0 1mm 0;
        padding-left: 7mm;
        font-size: 11pt;
        line-height: 1.4;
        text-align: justify;
        color: #000000;
      }
      .bb-xna-dual-line {
        display: flex;
        align-items: baseline;
        gap: 3.5mm;
      }
      .bb-xna-bullet-line {
        display: flex;
        align-items: baseline;
        gap: 1.6mm;
      }
      .bb-xna-dash {
        width: 8mm;
        flex-shrink: 0;
      }
      .bb-xna-decision-print {
        margin-top: 1.4mm;
        text-align: justify;
        line-height: 1.44;
      }
      .bb-xna-p-decision {
        min-width: 48mm;
      }
      .bb-xna-para {
        margin-top: 1mm;
        text-align: justify;
        line-height: 1.42;
      }
      .bb-xna-sig-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12mm;
        margin-top: 3mm;
        text-align: center;
        page-break-inside: avoid;
      }
      .bb-xna-sig-title {
        font-size: 11pt;
        font-weight: 400;
        line-height: 1.35;
      }
      .bb-xna-sig-note {
        font-size: 10.8pt;
        font-weight: 400;
        line-height: 1.35;
      }
      .bb-xna-sig-space {
        height: 20mm;
      }
      .bb-xna-sig-name {
        font-size: 11pt;
        font-weight: 700;
        min-height: 5.5mm;
      }
    `;
  }

  async function printBienBanA4() {
    const tpl = getActiveTemplate();
    const state = getActiveTemplateState();
    const logoSrc = await ensureBbTgddLogoDataUrl();
    const contentHtml = tpl.buildPrintHtml(state, { tgddLogoSrc: logoSrc });
    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
    const isLand = tpl.orientation === 'landscape';

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.left = '-10000px';
    iframe.style.top = '0';
    iframe.style.width = isLand ? '297mm' : '210mm';
    iframe.style.height = isLand ? '210mm' : '297mm';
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
  <title>${escapeHtml(tpl.printTitle || tpl.name)}</title>
  <style>${buildBbPrintStyles(tpl.orientation)}</style>
</head>
<body>${contentHtml}</body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } catch (e) { }
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    };

    const imgs = Array.from(doc.querySelectorAll('img'));
    if (!imgs.length) {
      setTimeout(triggerPrint, 120);
      return;
    }
    let pending = imgs.length;
    let done = false;
    const finishOne = () => {
      pending -= 1;
      if (pending <= 0 && !done) {
        done = true;
        setTimeout(triggerPrint, 120);
      }
    };
    imgs.forEach(img => {
      if (img.complete) finishOne();
      else {
        img.addEventListener('load', finishOne, { once: true });
        img.addEventListener('error', finishOne, { once: true });
      }
    });
    setTimeout(() => {
      if (!done) {
        done = true;
        triggerPrint();
      }
    }, 1500);
  }

  // ==========================================================================
  // XỬ LÝ SỰ KIỆN NHẬP TRỰC TIẾP TRÊN MẪU (CLICK-TO-CLEAR, AUTO-CAP, SYNC TÊN)
  // ==========================================================================

  function isBbEditableEl(el) {
    return !!(
      el &&
      (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') &&
      el.dataset &&
      (el.dataset.bbField || (el.dataset.bbRowIdx !== undefined && el.dataset.bbRowCol))
    );
  }

  function syncBbFilledClass(el, val) {
    if (!el || !el.classList) return;
    el.classList.toggle('is-filled', String(val == null ? '' : val).trim() !== '');
  }

  function syncBbMirroredTargets(el, val) {
    if (!el || !el.dataset || !el.dataset.bbSyncSrc) return;
    const key = el.dataset.bbSyncSrc;
    const strVal = String(val == null ? '' : val);
    const pageEl = document.getElementById('stBbA4Page');
    if (!pageEl || typeof pageEl.querySelectorAll !== 'function') return;
    pageEl.querySelectorAll(`[data-bb-sync-target="${key}"]`).forEach(node => {
      node.textContent = strVal;
    });
    const state = getActiveTemplateState();
    pageEl.querySelectorAll(`[data-bb-sync-input="${key}"]`).forEach(inp => {
      inp.value = strVal;
      syncBbFilledClass(inp, strVal);
      if (inp.dataset && inp.dataset.bbField) {
        state[inp.dataset.bbField] = strVal;
      }
    });
  }

  function writeBbElToState(el, val) {
    const state = getActiveTemplateState();
    const strVal = String(val == null ? '' : val);
    if (el && el.dataset && el.dataset.bbRowIdx !== undefined && el.dataset.bbRowCol) {
      const idx = parseInt(el.dataset.bbRowIdx, 10);
      const col = el.dataset.bbRowCol;
      if (!Array.isArray(state.items)) state.items = createDefaultHuyHangRows(BB_HUY_HANG_DEFAULT_ROWS);
      if (Number.isFinite(idx) && idx >= 0 && idx < state.items.length) {
        state.items[idx][col] = strVal;
      }
      syncBbFilledClass(el, strVal);
      if (col === 'qty') {
        const totalEl = document.getElementById('stBbHhTotalQty');
        if (totalEl) totalEl.textContent = computeHuyHangTotalQty(state.items);
      }
      saveBbStore();
      return;
    }
    const field = el && el.dataset ? el.dataset.bbField : '';
    if (!field) return;
    state[field] = strVal;
    syncBbFilledClass(el, state[field]);
    syncBbMirroredTargets(el, state[field]);
    saveBbStore();
  }

  function mutateHuyHangRows(action, idx) {
    const state = getActiveTemplateState();
    if (!Array.isArray(state.items)) return;
    if (action === 'add-after' && state.items.length < BB_HUY_HANG_MAX_ROWS) {
      const insertIdx = Number.isFinite(idx) ? Math.max(0, Math.min(state.items.length, idx + 1)) : state.items.length;
      state.items.splice(insertIdx, 0, createEmptyHuyHangRow());
      saveBbStore();
      renderBienBanTab();
    } else if (action === 'delete-row' && state.items.length > BB_HUY_HANG_MIN_ROWS) {
      const delIdx = Number.isFinite(idx) ? Math.max(0, Math.min(state.items.length - 1, idx)) : state.items.length - 1;
      state.items.splice(delIdx, 1);
      saveBbStore();
      renderBienBanTab();
    }
  }

  function applyBbAutoCap(el) {
    if (!el) return '';
    const raw = el.value;
    if (el.dataset && el.dataset.bbCap === '1') {
      const formatted = capitalizeVietnameseWords(raw);
      if (formatted !== raw) {
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : formatted.length;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : formatted.length;
        el.value = formatted;
        try {
          if (typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(start, end);
          }
        } catch (e) { }
      }
      return formatted;
    }
    return raw;
  }

  function bindBienBanEvents() {
    const sel = document.getElementById('stBbTemplateSelect');
    if (sel) {
      sel.addEventListener('change', () => {
        selectBienBanTemplate(sel.value);
      });
    }

    const btnReset = document.getElementById('stBbBtnReset');
    if (btnReset) {
      btnReset.addEventListener('click', resetCurrentBienBanTemplate);
    }

    const btnPrint = document.getElementById('stBbBtnPrint');
    if (btnPrint) {
      btnPrint.addEventListener('click', printBienBanA4);
    }

    const btnZoom = document.getElementById('stBbBtnZoom');
    if (btnZoom) {
      btnZoom.addEventListener('click', () => {
        bbMobileZoom = !bbMobileZoom;
        syncBbZoomBtnUi();
        applyBienBanPreviewScale();
        const stg = document.getElementById('stBbPreviewStage');
        if (stg) stg.scrollLeft = 0;
      });
    }

    const pageEl = document.getElementById('stBbA4Page');
    if (pageEl) {
      pageEl.addEventListener('compositionstart', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBbEditableEl(el)) return;
        el.dataset.composing = '1';
      });

      pageEl.addEventListener('compositionend', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBbEditableEl(el)) return;
        el.dataset.composing = '0';
        el.dataset.userEdited = '1';
        const val = applyBbAutoCap(el);
        writeBbElToState(el, val);
        if (el.tagName === 'TEXTAREA') {
          autoResizeBbTextarea(el);
          applyBienBanPreviewScale();
        }
      });

      pageEl.addEventListener('focusin', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBbEditableEl(el)) return;
        el.dataset.composing = '0';
        el.dataset.prevValue = el.value;
        el.dataset.prevPlaceholder = el.placeholder || '';
        el.dataset.userEdited = '0';
        if (el.dataset.bbKeepOnFocus === '1') {
          return;
        }
        if (el.value !== '') {
          el.placeholder = el.value;
          el.value = '';
        }
        syncBbFilledClass(el, '');
      });

      pageEl.addEventListener('keydown', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBbEditableEl(el)) return;
        if (e && (e.key === 'Backspace' || e.key === 'Delete')) {
          el.dataset.userEdited = '1';
          if (el.value === '') {
            el.placeholder = el.dataset.prevPlaceholder || '';
            writeBbElToState(el, '');
            if (el.tagName === 'TEXTAREA') {
              autoResizeBbTextarea(el);
              applyBienBanPreviewScale();
            }
          }
        } else if (e && e.key === 'Escape') {
          if (typeof el.dataset.prevValue === 'string') {
            el.value = el.dataset.prevValue;
            el.dataset.userEdited = '0';
            writeBbElToState(el, el.dataset.prevValue);
          }
          if (typeof el.dataset.prevPlaceholder === 'string') {
            el.placeholder = el.dataset.prevPlaceholder;
          }
          if (el.tagName === 'TEXTAREA') {
            autoResizeBbTextarea(el);
            applyBienBanPreviewScale();
          }
          if (typeof el.blur === 'function') el.blur();
        }
      });

      pageEl.addEventListener('input', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBbEditableEl(el)) return;
        el.dataset.userEdited = '1';
        const isComposing = !!(e && e.isComposing) || el.dataset.composing === '1';
        const val = isComposing
          ? (el.dataset.bbCap === '1' ? capitalizeVietnameseWords(el.value) : el.value)
          : applyBbAutoCap(el);
        writeBbElToState(el, val);
        if (el.tagName === 'TEXTAREA') {
          autoResizeBbTextarea(el);
          applyBienBanPreviewScale();
        }
      });

      pageEl.addEventListener('change', (e) => {
        const el = e && e.target ? e.target : null;
        if (!el || el.tagName !== 'INPUT' || el.type !== 'checkbox' || !el.dataset || !el.dataset.bbChk) return;
        const key = el.dataset.bbChk;
        const checked = !!el.checked;
        const state = getActiveTemplateState();
        state[key] = checked;
        const row = typeof el.closest === 'function' ? el.closest('.bb-kl-chk-row') : null;
        if (row) {
          if (row.classList) row.classList.toggle('is-checked', checked);
          const box = typeof row.querySelector === 'function' ? row.querySelector('.bb-kl-chk-box') : null;
          if (box) box.innerHTML = checked ? '&#10003;' : '';
        }
        saveBbStore();
      });

      pageEl.addEventListener('click', (e) => {
        const target = e && e.target ? e.target : null;
        if (!target || typeof target.closest !== 'function') return;
        const btn = target.closest('[data-bb-row-action]');
        if (!btn || !btn.dataset) return;
        e.stopPropagation();
        const action = btn.dataset.bbRowAction;
        const idx = parseInt(btn.dataset.bbRowIdx, 10);
        mutateHuyHangRows(action, idx);
      });

      pageEl.addEventListener('focusout', (e) => {
        const el = e && e.target ? e.target : null;
        if (!isBbEditableEl(el)) return;
        el.dataset.composing = '0';
        if (el.dataset.userEdited !== '1' && el.value === '' && el.dataset.prevValue) {
          el.value = el.dataset.prevValue;
        } else if (el.dataset.userEdited === '1' && el.value !== '') {
          const val = applyBbAutoCap(el);
          writeBbElToState(el, val);
        }
        syncBbFilledClass(el, el.value);
        if (typeof el.dataset.prevPlaceholder === 'string') {
          el.placeholder = el.dataset.prevPlaceholder;
        }
        if (el.tagName === 'TEXTAREA') {
          autoResizeBbTextarea(el);
          applyBienBanPreviewScale();
        }
      });
    }
  }

  function initBienBanModule() {
    if (bbInitialized) return;
    bbInitialized = true;
    loadBbStore();
    populateTemplateSelect();
    bindBienBanEvents();
  }

  if (document.readyState === 'loading' || typeof document.readyState === 'undefined') {
    document.addEventListener('DOMContentLoaded', initBienBanModule);
  } else {
    initBienBanModule();
  }

  window.BienBanCacLoaiModule = {
    TEMPLATES: BIENBAN_TEMPLATES,
    capitalizeVietnameseWords,
    getActiveTemplate,
    getActiveTemplateState,
    selectTemplate: selectBienBanTemplate,
    resetCurrent: resetCurrentBienBanTemplate,
    renderBienBanTab,
    applyBienBanPreviewScale,
    printBienBanA4
  };
})();
