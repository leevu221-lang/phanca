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
      if (typeof existing[k] === 'string') {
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
    return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.dataset && el.dataset.bbField);
  }

  function syncBbFilledClass(el, val) {
    if (!el || !el.classList) return;
    el.classList.toggle('is-filled', String(val == null ? '' : val).trim() !== '');
  }

  function syncBbMirroredTargets(el, val) {
    if (!el || !el.dataset || !el.dataset.bbSyncSrc) return;
    const key = el.dataset.bbSyncSrc;
    const pageEl = document.getElementById('stBbA4Page');
    if (!pageEl || typeof pageEl.querySelectorAll !== 'function') return;
    pageEl.querySelectorAll(`[data-bb-sync-target="${key}"]`).forEach(node => {
      node.textContent = String(val == null ? '' : val);
    });
  }

  function writeBbElToState(el, val) {
    const field = el && el.dataset ? el.dataset.bbField : '';
    if (!field) return;
    const state = getActiveTemplateState();
    state[field] = String(val == null ? '' : val);
    syncBbFilledClass(el, state[field]);
    syncBbMirroredTargets(el, state[field]);
    saveBbStore();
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
