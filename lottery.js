// ==========================================================================
// TAB 4: PHIẾU BỐC THĂM TRÚNG THƯỞNG (EXACT REFERENCE + A4 4-UP PDF EXPORT)
// Completely isolated module; does not modify Schedule / Flyer / 8NTTT tabs.
// ==========================================================================

(function () {
  'use strict';

  const LT_STORAGE_KEY = 'phanca_lottery_config_v2';
  const LT_PER_PAGE = 4;
  const LT_A4_W = 794;
  const LT_A4_H = 1123;
  const LT_TICKET_W = 600;
  const LT_TICKET_H = 261;

  const DEFAULT_STATE = {
    campaignHeadline: '12.12',
    campaignName: 'NGÀY ĐÔI SALE ĐẠIiiii',
    logoMode: 'badge', // 'badge' | 'upload' | 'text'
    customLogoDataUrl: '',
    customLogoName: '',
    syncDateToHeadline: true,
    showDateOnTicket: true,
    drawTime: '19:00',
    showDrawTimeOnTicket: true,
    day: '12',
    month: '12',
    year: '2026',
    purchaseProduct: 'Bộ hộp nhựa',
    prizeProduct: 'Nồi cơm điện tử 1,8L',
    quantity: 100,
    startCode: '001',
    viewMode: 'a4', // 'a4' | 'single'
    currentPage: 1
  };

  let ltState = Object.assign({}, DEFAULT_STATE);
  let cachedHeaderTextureUrl = null;
  let cachedDmxLogoUrl = null;
  let cachedBadgeKey = '';
  let cachedBadgeDataUrl = '';
  let isExportingPdf = false;
  let resizeTimer = null;

  // --------------------------------------------------------------------------
  // 1. PERSISTENCE & CODE FORMATTING HELPERS
  // --------------------------------------------------------------------------

  function loadLotteryState() {
    try {
      const raw = localStorage.getItem(LT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        ltState = Object.assign({}, DEFAULT_STATE, parsed);
      }
    } catch (e) {
      // Ignore storage errors
    }
  }

  function saveLotteryState() {
    try {
      localStorage.setItem(LT_STORAGE_KEY, JSON.stringify(ltState));
    } catch (e) {
      // Ignore quota errors (e.g., very large custom uploaded logo)
      try {
        const light = Object.assign({}, ltState, { customLogoDataUrl: '' });
        localStorage.setItem(LT_STORAGE_KEY, JSON.stringify(light));
      } catch (e2) {}
    }
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseStartCodeSpec(startStr) {
    const cleaned = String(startStr == null ? '' : startStr).trim();
    const digitsOnly = cleaned.replace(/\D/g, '');
    if (!digitsOnly) {
      return { startNum: 1, padLen: 3 };
    }
    const startNum = parseInt(digitsOnly, 10);
    const padLen = Math.max(1, digitsOnly.length);
    return { startNum: isNaN(startNum) ? 1 : startNum, padLen };
  }

  function formatTicketCode(offsetIndex) {
    const { startNum, padLen } = parseStartCodeSpec(ltState.startCode);
    const num = startNum + offsetIndex;
    return String(num).padStart(padLen, '0');
  }

  function getSafeQuantity() {
    const q = parseInt(ltState.quantity, 10);
    if (isNaN(q) || q < 1) return 1;
    if (q > 1000) return 1000;
    return q;
  }

  function getTotalPages() {
    return Math.max(1, Math.ceil(getSafeQuantity() / LT_PER_PAGE));
  }

  function pad2(val, fallback) {
    const n = parseInt(val, 10);
    if (isNaN(n) || n < 1) return fallback;
    return n < 10 ? '0' + n : String(n);
  }

  function getDateBadgeText() {
    const dd = pad2(ltState.day, '12');
    const mm = pad2(ltState.month, '12');
    return dd + '.' + mm;
  }

  function getFullDateDisplayText() {
    const dd = pad2(ltState.day, '12');
    const mm = pad2(ltState.month, '12');
    const yyyy = String(parseInt(ltState.year, 10) || 2026);
    return `${dd}.${mm}.${yyyy}`;
  }

  function getFormattedDateSlug() {
    const dd = pad2(ltState.day, '12');
    const mm = pad2(ltState.month, '12');
    const yyyy = String(parseInt(ltState.year, 10) || 2026);
    return `${dd}-${mm}-${yyyy}`;
  }

  // --------------------------------------------------------------------------
  // 2. PROCEDURAL HEADER TEXTURE (HORIZONTAL BROKEN LINES + FINE GRAIN)
  //    Matches exact vertical line positions measured from reference image.
  // --------------------------------------------------------------------------

  function getHeaderTextureDataUrl() {
    if (cachedHeaderTextureUrl) return cachedHeaderTextureUrl;
    const w = 600;
    const h = 104; // 2x vertical resolution for 52px header
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // Deterministic seeded PRNG so texture never jitters across renders
    let seed = 12122026;
    function rand() {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // Subtle fine monochrome noise speckles across the slate header
    for (let i = 0; i < 1900; i++) {
      const nx = Math.floor(rand() * w);
      const ny = Math.floor(rand() * h);
      const isDark = rand() > 0.38;
      ctx.fillStyle = isDark
        ? `rgba(0,0,0,${(0.06 + rand() * 0.14).toFixed(3)})`
        : `rgba(255,255,255,${(0.03 + rand() * 0.08).toFixed(3)})`;
      ctx.fillRect(nx, ny, 1 + Math.floor(rand() * 3), 1);
    }

    // Exact broken horizontal scanlines matching reference header bands
    const lineBands = [
      { yPct: 0.05, alpha: 0.50, thickness: 1.5, dashMin: 18, dashMax: 52, gapMin: 6, gapMax: 22 },
      { yPct: 0.15, alpha: 0.22, thickness: 1.0, dashMin: 12, dashMax: 36, gapMin: 12, gapMax: 30 },
      { yPct: 0.26, alpha: 0.34, thickness: 1.2, dashMin: 14, dashMax: 40, gapMin: 8, gapMax: 24 },
      { yPct: 0.32, alpha: 0.20, thickness: 1.0, dashMin: 10, dashMax: 28, gapMin: 14, gapMax: 32 },
      { yPct: 0.45, alpha: 0.36, thickness: 1.8, dashMin: 14, dashMax: 44, gapMin: 10, gapMax: 26 },
      { yPct: 0.55, alpha: 0.34, thickness: 1.2, dashMin: 16, dashMax: 42, gapMin: 9, gapMax: 22 },
      { yPct: 0.69, alpha: 0.46, thickness: 1.4, dashMin: 18, dashMax: 50, gapMin: 7, gapMax: 20 },
      { yPct: 0.74, alpha: 0.48, thickness: 1.4, dashMin: 20, dashMax: 54, gapMin: 6, gapMax: 18 },
      { yPct: 0.87, alpha: 0.46, thickness: 1.4, dashMin: 18, dashMax: 48, gapMin: 7, gapMax: 20 },
      { yPct: 0.97, alpha: 0.28, thickness: 1.2, dashMin: 16, dashMax: 44, gapMin: 10, gapMax: 26 }
    ];

    lineBands.forEach((band) => {
      const y = Math.round(band.yPct * h);
      let x = -Math.floor(rand() * 14);
      while (x < w) {
        const dashLen = band.dashMin + rand() * (band.dashMax - band.dashMin);
        const gapLen = band.gapMin + rand() * (band.gapMax - band.gapMin);
        const jitterA = band.alpha * (0.78 + rand() * 0.35);
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.68, jitterA).toFixed(3)})`;
        ctx.fillRect(Math.round(x), y, Math.round(dashLen), band.thickness);
        x += dashLen + gapLen;
      }
    });

    cachedHeaderTextureUrl = canvas.toDataURL('image/png');
    return cachedHeaderTextureUrl;
  }

  // --------------------------------------------------------------------------
  // 3. PROCEDURAL HIGH-DPI "12.12 NGÀY ĐÔI SALE ĐẠIiiii" CAMPAIGN BADGE
  //    Pure HTML5 Canvas -> Data URL so Preview, html2canvas PDF, and Print
  //    render 100% identically with crisp thick rounded black outlines.
  // --------------------------------------------------------------------------

  function splitCampaignSubtitle(fullText) {
    const cleaned = String(fullText || '').trim();
    if (!cleaned) return { left: '', right: '' };

    // Exact split for default or phrases containing "SALE"
    const saleIdx = cleaned.toUpperCase().indexOf('SALE');
    if (saleIdx > 0) {
      return {
        left: cleaned.slice(0, saleIdx).trim(),
        right: cleaned.slice(saleIdx).trim()
      };
    }

    const words = cleaned.split(/\s+/);
    if (words.length <= 1) return { left: cleaned, right: '' };
    const splitAt = Math.ceil(words.length / 2);
    return {
      left: words.slice(0, splitAt).join(' '),
      right: words.slice(splitAt).join(' ')
    };
  }

  function drawSparkle(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // 4-point star flare
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r * 1.15 : r * 0.22;
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function renderCampaignBadgeDataUrl() {
    const topRaw = String(ltState.campaignHeadline || '').trim();
    const subRaw = String(ltState.campaignName || '').trim();
    const key = topRaw + '||' + subRaw;
    if (key === cachedBadgeKey && cachedBadgeDataUrl) {
      return cachedBadgeDataUrl;
    }

    const W = 564; // 3x of 188px slot
    const H = 201; // 3x of 67px slot
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.clearRect(0, 0, W, H);
    const heavyFont = "'Montserrat', 'Plus Jakarta Sans', 'Arial Black', sans-serif";

    const hasTop = topRaw.length > 0;
    const hasSub = subRaw.length > 0;

    // 1. TOP CHUNKY DISPLAY HEADLINE (e.g., "12.12")
    if (hasTop) {
      ctx.save();
      let topSize = hasSub ? 114 : 126;
      ctx.font = `900 ${topSize}px ${heavyFont}`;
      const maxTopW = W - 52;
      while (ctx.measureText(topRaw).width * 0.94 > maxTopW && topSize > 34) {
        topSize -= 2;
        ctx.font = `900 ${topSize}px ${heavyFont}`;
      }

      const cx = W * 0.455;
      const baselineY = hasSub ? 112 : 142;
      ctx.translate(cx, baselineY);
      ctx.rotate(-0.028); // Subtle energetic tilt matching reference 12.12
      ctx.scale(0.94, 1.05); // Tall chunky block proportions matching reference
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Thick outer black contour
      const strokeW = Math.max(14, Math.round(topSize * 0.25));
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = strokeW;
      ctx.strokeText(topRaw, 0, 0);
      ctx.strokeText(topRaw, 0, 4);

      // Crisp pure white fill
      ctx.fillStyle = '#ffffff';
      ctx.fillText(topRaw, 0, 0);
      ctx.restore();
    }

    // 2. BOTTOM BANNER LOCKUP (e.g., "NGÀY ĐÔI" white + "SALE ĐẠIiiii" metallic silver)
    if (hasSub) {
      const { left, right } = splitCampaignSubtitle(subRaw);
      const subBaselineY = hasTop ? 168 : 128;

      // Detect trailing ascending "iiii" pattern for exact reference fidelity
      let rightMain = right;
      let trailingIs = '';
      const iMatch = right.match(/^(.*?)(i{2,})$/);
      if (iMatch) {
        rightMain = iMatch[1];
        trailingIs = iMatch[2];
      }

      let subSize = hasTop ? 48 : 54;
      const maxSubW = W - 24;
      const gapW = left && right ? 11 : 0;

      function measureSubtitle(sz) {
        ctx.font = `900 ${sz}px ${heavyFont}`;
        const wL = left ? ctx.measureText(left).width : 0;
        const wRM = rightMain ? ctx.measureText(rightMain).width : 0;
        let wIs = 0;
        if (trailingIs) {
          for (let k = 0; k < trailingIs.length; k++) {
            const scaleK = 0.88 + (k / Math.max(1, trailingIs.length - 1)) * 0.34;
            ctx.font = `900 ${Math.round(sz * scaleK)}px ${heavyFont}`;
            wIs += ctx.measureText(trailingIs[k]).width * 0.85;
          }
        }
        return { total: wL + gapW + wRM + wIs, wL, wRM, wIs };
      }

      let dims = measureSubtitle(subSize);
      while (dims.total > maxSubW && subSize > 18) {
        subSize -= 1;
        dims = measureSubtitle(subSize);
      }

      const startX = Math.max(12, (W - dims.total) / 2);
      const outlineW = Math.max(12, Math.round(subSize * 0.44));

      // Draw continuous black contour backing pass first so letters merge into one unified badge silhouette
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = outlineW;

      ctx.font = `900 ${subSize}px ${heavyFont}`;
      if (left) {
        ctx.strokeText(left, startX, subBaselineY);
      }
      const rightStartX = startX + dims.wL + gapW;
      if (rightMain) {
        ctx.strokeText(rightMain, rightStartX, subBaselineY);
      }
      if (trailingIs) {
        let ix = rightStartX + dims.wRM;
        for (let k = 0; k < trailingIs.length; k++) {
          const scaleK = 0.88 + (k / Math.max(1, trailingIs.length - 1)) * 0.34;
          const kSz = Math.round(subSize * scaleK);
          ctx.font = `900 ${kSz}px ${heavyFont}`;
          ctx.lineWidth = Math.max(12, Math.round(kSz * 0.42));
          ctx.strokeText(trailingIs[k], ix, subBaselineY);
          ix += ctx.measureText(trailingIs[k]).width * 0.85;
        }
      }

      // Fill pass: pure white for left phrase ("NGÀY ĐÔI")
      ctx.font = `900 ${subSize}px ${heavyFont}`;
      if (left) {
        ctx.fillStyle = '#ffffff';
        ctx.fillText(left, startX, subBaselineY);
      }

      // Metallic silver-grey vertical gradient for right phrase ("SALE ĐẠIiiii")
      const silverGrad = ctx.createLinearGradient(0, subBaselineY - subSize, 0, subBaselineY + 6);
      silverGrad.addColorStop(0.0, '#dcdcdc');
      silverGrad.addColorStop(0.42, '#a3a3a3');
      silverGrad.addColorStop(0.75, '#c8c8c8');
      silverGrad.addColorStop(1.0, '#8a8a8a');

      if (rightMain) {
        ctx.fillStyle = silverGrad;
        ctx.fillText(rightMain, rightStartX, subBaselineY);
      }

      let sparkleX = rightStartX + dims.wRM;
      let sparkleY = subBaselineY - subSize * 0.85;
      if (trailingIs) {
        let ix = rightStartX + dims.wRM;
        for (let k = 0; k < trailingIs.length; k++) {
          const scaleK = 0.88 + (k / Math.max(1, trailingIs.length - 1)) * 0.34;
          const kSz = Math.round(subSize * scaleK);
          ctx.font = `900 ${kSz}px ${heavyFont}`;
          ctx.fillStyle = silverGrad;
          ctx.fillText(trailingIs[k], ix, subBaselineY);
          if (k === trailingIs.length - 1) {
            sparkleX = ix + ctx.measureText(trailingIs[k]).width * 0.55;
            sparkleY = subBaselineY - kSz * 0.78;
          }
          ix += ctx.measureText(trailingIs[k]).width * 0.85;
        }
      }

      // Subtle glossy highlight flare on bottom of "SALE" & star sparkle on trailing "iiii"
      if (right) {
        drawSparkle(ctx, sparkleX, sparkleY, Math.max(7, subSize * 0.24));
        const gleamGrad = ctx.createRadialGradient(
          rightStartX + dims.wRM * 0.52,
          subBaselineY - 2,
          1,
          rightStartX + dims.wRM * 0.52,
          subBaselineY - 2,
          Math.max(18, dims.wRM * 0.32)
        );
        gleamGrad.addColorStop(0, 'rgba(255,255,255,0.75)');
        gleamGrad.addColorStop(0.4, 'rgba(255,255,255,0.22)');
        gleamGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gleamGrad;
        ctx.fillRect(rightStartX, subBaselineY - 12, dims.wRM + dims.wIs, 18);
      }
      ctx.restore();
    }

    cachedBadgeKey = key;
    cachedBadgeDataUrl = canvas.toDataURL('image/png');
    return cachedBadgeDataUrl;
  }

  // --------------------------------------------------------------------------
  // 4. OFFICIAL ĐIỆN MÁY XANH LOGO PRELOADER (DATA URL FOR SAFE PDF/PRINT)
  // --------------------------------------------------------------------------

  async function ensureDmxLogoDataUrl() {
    if (cachedDmxLogoUrl) return cachedDmxLogoUrl;
    try {
      const resp = await fetch('assets/dmx-logo-white.png');
      if (resp.ok) {
        const blob = await resp.blob();
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        if (dataUrl) {
          cachedDmxLogoUrl = dataUrl;
          return cachedDmxLogoUrl;
        }
      }
    } catch (e) {
      // Fallback to relative asset path (works cleanly in browsers & file://)
    }
    return 'assets/dmx-logo-white.png';
  }

  function getDmxLogoSrc() {
    return cachedDmxLogoUrl || 'assets/dmx-logo-white.png';
  }

  // --------------------------------------------------------------------------
  // 5. TICKET & A4 PAGE HTML BUILDER (SINGLE SOURCE OF TRUTH FOR PREVIEW & PDF)
  // --------------------------------------------------------------------------

  function buildCampaignSlotHtml() {
    if (ltState.logoMode === 'upload' && ltState.customLogoDataUrl) {
      return `<img class="lt-campaign-img" src="${ltState.customLogoDataUrl}" alt="Logo chương trình">`;
    }
    if (ltState.logoMode === 'text') {
      const topTxt = escapeHtml(ltState.campaignHeadline || '');
      const subTxt = escapeHtml(ltState.campaignName || '');
      return `
        <div class="lt-campaign-plain">
          ${topTxt ? `<div class="lt-campaign-plain-top">${topTxt}</div>` : ''}
          ${subTxt ? `<div class="lt-campaign-plain-sub">${subTxt}</div>` : ''}
        </div>
      `;
    }
    const badgeUrl = renderCampaignBadgeDataUrl();
    return `<img class="lt-campaign-img" src="${badgeUrl}" alt="${escapeHtml(ltState.campaignHeadline + ' ' + ltState.campaignName)}">`;
  }

  function getCodeFontSize(codeStr) {
    const len = String(codeStr).length;
    if (len <= 3) return '27.5px';
    if (len === 4) return '23.5px';
    if (len === 5) return '19.5px';
    return '16.5px';
  }

  function buildSingleTicketHtml(codeStr) {
    const texUrl = getHeaderTextureDataUrl();
    const texStyle = texUrl ? `style="background-image: url('${texUrl}');"` : '';
    const dmxLogoSrc = getDmxLogoSrc();
    const campaignHtml = buildCampaignSlotHtml();
    const purchaseText = escapeHtml(ltState.purchaseProduct || ' ');
    const prizeText = escapeHtml(ltState.prizeProduct || ' ');
    const codeFontSize = getCodeFontSize(codeStr);
    const dateHtml = ltState.showDateOnTicket !== false
      ? `<div class="lt-ticket-date">${escapeHtml(getFullDateDisplayText())}</div>`
      : '';
    const drawTimeVal = String(ltState.drawTime || '').trim();
    const hasDrawTime = ltState.showDrawTimeOnTicket !== false && drawTimeVal.length > 0;
    const drawTimeHtml = hasDrawTime
      ? `<div class="lt-draw-time"><span class="lt-draw-time-text">Giờ bốc thăm: <strong>${escapeHtml(drawTimeVal)}</strong></span></div>`
      : '';

    return `
      <div class="lt-ticket${hasDrawTime ? ' has-draw-time' : ''}" data-code="${escapeHtml(codeStr)}">
        <div class="lt-ticket-divider" aria-hidden="true"></div>

        <!-- PHẦN ĐẦU PHIẾU (~19.9%) -->
        <div class="lt-header">
          <div class="lt-header-half lt-header-left">
            <div class="lt-header-texture" ${texStyle}></div>
            <div class="lt-header-title">PHIẾU MUA HÀNG GIÁ SỐC</div>
          </div>
          <div class="lt-header-half lt-header-right">
            <div class="lt-header-texture" ${texStyle}></div>
            <div class="lt-header-title">PHIẾU RÚT THĂM TRÚNG THƯỞNG</div>
          </div>
        </div>

        <!-- PHẦN NỘI DUNG (~64.4%) -->
        <div class="lt-body">
          <!-- Nửa trái: Phiếu mua hàng giá sốc -->
          <div class="lt-body-half lt-body-left">
            <div class="lt-campaign-slot">
              ${campaignHtml}
            </div>
            <div class="lt-code-box">
              <div class="lt-code-label">MÃ SỐ</div>
              <div class="lt-code-value" style="font-size: ${codeFontSize};">${escapeHtml(codeStr)}</div>
            </div>
            ${dateHtml}
            <div class="lt-item-slot">
              <div class="lt-item-text lt-fit-item" data-role="purchase">${purchaseText}</div>
            </div>
            ${drawTimeHtml}
          </div>

          <!-- Nửa phải: Phiếu rút thăm trúng thưởng -->
          <div class="lt-body-half lt-body-right">
            <div class="lt-trung-slot">
              <span class="lt-trung-text">TRÚNG</span>
            </div>
            <div class="lt-code-box">
              <div class="lt-code-label">MÃ SỐ</div>
              <div class="lt-code-value" style="font-size: ${codeFontSize};">${escapeHtml(codeStr)}</div>
            </div>
            ${dateHtml}
            <div class="lt-item-slot">
              <div class="lt-item-text lt-fit-item" data-role="prize">${prizeText}</div>
            </div>
            ${drawTimeHtml}
          </div>
        </div>

        <!-- PHẦN CHÂN PHIẾU (~15.7%) -->
        <div class="lt-footer">
          <div class="lt-footer-half">
            <img class="lt-dmx-logo" src="${dmxLogoSrc}" alt="Điện máy XANH">
          </div>
          <div class="lt-footer-half">
            <img class="lt-dmx-logo" src="${dmxLogoSrc}" alt="Điện máy XANH">
          </div>
        </div>
      </div>
    `;
  }

  function buildA4PageHtml(pageNumber) {
    const qty = getSafeQuantity();
    const startIdx = (pageNumber - 1) * LT_PER_PAGE;
    const endIdx = Math.min(qty, startIdx + LT_PER_PAGE);
    let inner = '';

    for (let idx = startIdx; idx < endIdx; idx++) {
      const codeStr = formatTicketCode(idx);
      inner += buildSingleTicketHtml(codeStr);
      if (idx < endIdx - 1) {
        inner += `
          <div class="lt-cut-row" aria-hidden="true">
            <span class="lt-cut-scissor left">&#9986;</span>
            <div class="lt-cut-line"></div>
            <span class="lt-cut-scissor right">&#9986;</span>
          </div>
        `;
      }
    }

    return `<div class="lt-a4-page" data-page="${pageNumber}">${inner}</div>`;
  }

  // --------------------------------------------------------------------------
  // 6. AUTO-FIT TEXT ENGINE (PREVENTS ANY OVERFLOW FOR LONG PRODUCT NAMES)
  // --------------------------------------------------------------------------

  function autoFitSingleElement(el, maxFont, minSingleFont, minMultiFont) {
    if (!el || !el.parentElement) return;
    const slot = el.parentElement;
    const maxW = slot.clientWidth || 274;
    const maxH = slot.clientHeight || 60;

    el.classList.remove('lt-multiline');
    el.style.whiteSpace = 'nowrap';
    el.style.lineHeight = '1.14';

    let fs = maxFont;
    el.style.fontSize = fs + 'px';

    // Phase 1: Fit cleanly on a single line down to minSingleFont
    while (el.scrollWidth > maxW && fs > minSingleFont) {
      fs = Math.max(minSingleFont, fs - 0.5);
      el.style.fontSize = fs + 'px';
    }

    // Phase 2: If still overflowing at minSingleFont, allow 2 clean wrapped lines
    if (el.scrollWidth > maxW) {
      el.classList.add('lt-multiline');
      el.style.whiteSpace = 'normal';
      el.style.lineHeight = '1.12';
      fs = Math.min(24, maxFont);
      el.style.fontSize = fs + 'px';

      while ((el.scrollHeight > maxH + 1 || el.scrollWidth > maxW + 1) && fs > minMultiFont) {
        fs = Math.max(minMultiFont, fs - 0.5);
        el.style.fontSize = fs + 'px';
      }
    }
  }

  function autoFitContainer(container) {
    if (!container) return;
    const items = container.querySelectorAll('.lt-fit-item');
    items.forEach((el) => {
      autoFitSingleElement(el, 36.5, 20, 13.5);
    });

    // Also auto-fit plain campaign text if in 'text' mode
    const plainTops = container.querySelectorAll('.lt-campaign-plain-top');
    plainTops.forEach((el) => autoFitSingleElement(el, 28, 14, 12));
    const plainSubs = container.querySelectorAll('.lt-campaign-plain-sub');
    plainSubs.forEach((el) => autoFitSingleElement(el, 12.5, 8.5, 8));

    // Also auto-fit draw time text if user enters a long schedule string
    const drawTimeTexts = container.querySelectorAll('.lt-draw-time-text');
    drawTimeTexts.forEach((el) => autoFitSingleElement(el, 12, 8.5, 8));
  }

  // --------------------------------------------------------------------------
  // 7. LIVE PREVIEW RENDERER & RESPONSIVE A4 SCALING (NEVER DISTORTS RATIO)
  // --------------------------------------------------------------------------

  function applyPreviewScaling() {
    const stage = document.getElementById('ltPreviewStage');
    if (!stage) return;
    const availW = Math.max(280, stage.clientWidth - 40);

    if (ltState.viewMode === 'a4') {
      const scaleBox = stage.querySelector('.lt-a4-scale-box');
      const pageEl = stage.querySelector('.lt-a4-page-preview');
      if (!scaleBox || !pageEl) return;
      const scale = Math.min(1, availW / LT_A4_W);
      pageEl.style.transform = `scale(${scale})`;
      scaleBox.style.width = Math.round(LT_A4_W * scale) + 'px';
      scaleBox.style.height = Math.round(LT_A4_H * scale) + 'px';
    } else {
      const frame = stage.querySelector('.lt-single-zoom-frame');
      if (!frame) return;
      const naturalW = LT_TICKET_W + 24;
      const scale = Math.min(1.42, availW / naturalW);
      frame.style.transform = `scale(${scale})`;
      frame.style.marginBottom = Math.round((LT_TICKET_H + 24) * (scale - 1)) + 'px';
    }
  }

  function updateSummaryAndPagerUI() {
    const qty = getSafeQuantity();
    const totalPages = getTotalPages();
    if (ltState.currentPage > totalPages) ltState.currentPage = totalPages;
    if (ltState.currentPage < 1) ltState.currentPage = 1;

    const firstCode = formatTicketCode(0);
    const lastCode = formatTicketCode(qty - 1);

    const elTotalTickets = document.getElementById('ltStatTickets');
    const elTotalPages = document.getElementById('ltStatPages');
    const elRange = document.getElementById('ltStatRange');
    if (elTotalTickets) elTotalTickets.textContent = String(qty);
    if (elTotalPages) elTotalPages.textContent = String(totalPages);
    if (elRange) elRange.textContent = qty === 1 ? firstCode : `${firstCode}–${lastCode}`;

    const pagerWrap = document.getElementById('ltPagerControls');
    const prevBtn = document.getElementById('ltBtnPrevPage');
    const nextBtn = document.getElementById('ltBtnNextPage');
    const pageInfo = document.getElementById('ltPageInfoText');
    const jumpInput = document.getElementById('ltPageJumpInput');

    if (pagerWrap) {
      pagerWrap.style.display = ltState.viewMode === 'a4' ? 'inline-flex' : 'none';
    }
    if (prevBtn) prevBtn.disabled = ltState.currentPage <= 1;
    if (nextBtn) nextBtn.disabled = ltState.currentPage >= totalPages;
    if (jumpInput) {
      jumpInput.max = String(totalPages);
      jumpInput.value = String(ltState.currentPage);
    }

    const pageStartIdx = (ltState.currentPage - 1) * LT_PER_PAGE;
    const pageEndIdx = Math.min(qty - 1, pageStartIdx + LT_PER_PAGE - 1);
    const pFirst = formatTicketCode(pageStartIdx);
    const pLast = formatTicketCode(pageEndIdx);
    if (pageInfo) {
      pageInfo.textContent = `/ ${totalPages} (Mã ${pFirst}–${pLast})`;
    }

    // Active view buttons
    const btnA4 = document.getElementById('ltBtnViewA4');
    const btnSingle = document.getElementById('ltBtnViewSingle');
    if (btnA4) btnA4.classList.toggle('active', ltState.viewMode === 'a4');
    if (btnSingle) btnSingle.classList.toggle('active', ltState.viewMode === 'single');

    // Preset quantity active highlight
    document.querySelectorAll('.lt-preset-btn').forEach((btn) => {
      btn.classList.toggle('active', parseInt(btn.dataset.qty, 10) === qty);
    });

    // Preset draw time active highlight
    const curDrawTime = String(ltState.drawTime || '').trim();
    document.querySelectorAll('.lt-time-preset-btn').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.time || '').trim() === curDrawTime);
    });
  }

  function renderLotteryPreview() {
    const stage = document.getElementById('ltPreviewStage');
    if (!stage) return;

    updateSummaryAndPagerUI();

    if (ltState.viewMode === 'a4') {
      const pageHtml = buildA4PageHtml(ltState.currentPage);
      stage.innerHTML = `
        <div class="lt-a4-scale-host">
          <div class="lt-a4-scale-box">
            <div class="lt-a4-page-preview">${pageHtml}</div>
          </div>
        </div>
      `;
    } else {
      const firstCode = formatTicketCode((ltState.currentPage - 1) * LT_PER_PAGE);
      stage.innerHTML = `
        <div class="lt-single-preview-wrap">
          <div class="lt-single-zoom-frame">
            ${buildSingleTicketHtml(firstCode)}
          </div>
          <div class="lt-single-caption">
            Xem phóng to 1 bộ phiếu (Mã ${escapeHtml(firstCode)}) • Tỷ lệ chuẩn mẫu tham chiếu (600×261)
          </div>
        </div>
      `;
    }

    autoFitContainer(stage);
    applyPreviewScaling();
  }

  // --------------------------------------------------------------------------
  // 8. DIRECT MULTI-PAGE A4 PDF EXPORT (jsPDF + html2canvas)
  // --------------------------------------------------------------------------

  async function exportLotteryPdf() {
    if (isExportingPdf) return;
    if (typeof window.html2canvas !== 'function') {
      alert('Không tải được thư viện html2canvas. Vui lòng kiểm tra kết nối mạng và tải lại trang.');
      return;
    }
    if (!window.jspdf || !window.jspdf.jsPDF) {
      alert('Không tải được thư viện jsPDF. Vui lòng kiểm tra kết nối mạng và tải lại trang.');
      return;
    }

    isExportingPdf = true;
    const btnPdf = document.getElementById('ltBtnExportPdf');
    const progWrap = document.getElementById('ltPdfProgressWrap');
    const progLabel = document.getElementById('ltPdfProgressLabel');
    const progPct = document.getElementById('ltPdfProgressPct');
    const progFill = document.getElementById('ltPdfProgressFill');

    if (btnPdf) btnPdf.disabled = true;
    if (progWrap) progWrap.classList.add('visible');

    let captureHost = document.getElementById('ltPdfCaptureHost');
    if (!captureHost) {
      captureHost = document.createElement('div');
      captureHost.id = 'ltPdfCaptureHost';
      document.body.appendChild(captureHost);
    }

    try {
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      await ensureDmxLogoDataUrl();

      const totalPages = getTotalPages();
      const qty = getSafeQuantity();
      const firstCode = formatTicketCode(0);
      const lastCode = formatTicketCode(qty - 1);

      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const captureScale = totalPages <= 40 ? 2 : 1.75;

      for (let p = 1; p <= totalPages; p++) {
        const pct = Math.round(((p - 1) / totalPages) * 100);
        if (progLabel) progLabel.textContent = `Đang xuất trang A4 ${p}/${totalPages}...`;
        if (progPct) progPct.textContent = pct + '%';
        if (progFill) progFill.style.width = pct + '%';

        captureHost.innerHTML = buildA4PageHtml(p);
        const pageEl = captureHost.querySelector('.lt-a4-page');
        autoFitContainer(pageEl);

        // Wait for images inside pageEl
        const imgs = Array.from(pageEl.querySelectorAll('img'));
        await Promise.all(
          imgs.map(
            (img) =>
              img.complete
                ? Promise.resolve()
                : new Promise((res) => {
                    img.onload = res;
                    img.onerror = res;
                  })
          )
        );

        const canvas = await window.html2canvas(pageEl, {
          scale: captureScale,
          width: LT_A4_W,
          height: LT_A4_H,
          windowWidth: LT_A4_W,
          windowHeight: LT_A4_H,
          backgroundColor: '#ffffff',
          useCORS: true,
          allowTaint: false,
          logging: false
        });

        if (p > 1) {
          pdf.addPage('a4', 'portrait');
        }

        const usePng = totalPages <= 30;
        const imgData = usePng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.95);
        pdf.addImage(imgData, usePng ? 'PNG' : 'JPEG', 0, 0, 210, 297, undefined, 'FAST');

        // Release canvas memory & keep UI responsive
        canvas.width = 0;
        canvas.height = 0;
        await new Promise((r) => setTimeout(r, 12));
      }

      if (progLabel) progLabel.textContent = `Hoàn tất ${totalPages} trang A4 (${qty} bộ phiếu)!`;
      if (progPct) progPct.textContent = '100%';
      if (progFill) progFill.style.width = '100%';

      const fileName = `Phieu_Boc_Tham_${getFormattedDateSlug()}_${firstCode}-${lastCode}.pdf`;
      pdf.save(fileName);

      if (typeof showToast === 'function') {
        showToast(`Đã xuất file ${fileName} (${totalPages} trang A4)`, 'success');
      }
    } catch (err) {
      console.error('Lỗi xuất PDF phiếu bốc thăm:', err);
      alert('Có lỗi khi xuất PDF: ' + (err && err.message ? err.message : err));
    } finally {
      if (captureHost) captureHost.innerHTML = '';
      isExportingPdf = false;
      if (btnPdf) btnPdf.disabled = false;
      setTimeout(() => {
        if (progWrap) progWrap.classList.remove('visible');
      }, 2200);
    }
  }

  // --------------------------------------------------------------------------
  // 9. DIRECT A4 PRINT (ISOLATED IFRAME — IMMUNE TO flyer.css @media print)
  // --------------------------------------------------------------------------

  async function printLotteryA4() {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    await ensureDmxLogoDataUrl();

    const totalPages = getTotalPages();
    let allPagesHtml = '';
    for (let p = 1; p <= totalPages; p++) {
      allPagesHtml += buildA4PageHtml(p);
    }

    const baseHref = (typeof window.__PHANCA_APP_ROOT_HREF === 'string' && window.__PHANCA_APP_ROOT_HREF)
      ? window.__PHANCA_APP_ROOT_HREF
      : window.location.href.replace(/[^/]*$/, '');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <base href="${escapeHtml(baseHref)}">
  <title>In Phiếu Bốc Thăm A4 (${getSafeQuantity()} bộ)</title>
  <link rel="stylesheet" href="lottery.css?v=20261222_v7">
  <style>
    @page { size: A4 portrait; margin: 0; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: auto;
      background: #ffffff;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .lt-a4-page {
      width: 210mm;
      height: min(296mm, 99.6vh);
      max-height: 99.6vh;
      margin: 0 auto;
      zoom: 1;
      overflow: hidden;
    }
    .lt-a4-page + .lt-a4-page {
      page-break-before: always;
      break-before: page;
    }
  </style>
</head>
<body>${allPagesHtml}</body>
</html>`);
    doc.close();

    const triggerPrint = async () => {
      try {
        if (doc.fonts && doc.fonts.ready) {
          await doc.fonts.ready;
        }
      } catch (e) {}
      autoFitContainer(doc.body);
      setTimeout(() => {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }, 220);
    };

    iframe.onload = triggerPrint;
  }

  // --------------------------------------------------------------------------
  // 10. FORM BINDINGS & INITIALIZATION
  // --------------------------------------------------------------------------

  function syncInputsFromState() {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val == null ? '' : val;
    };

    setVal('ltInputCampaignHeadline', ltState.campaignHeadline);
    setVal('ltInputCampaignName', ltState.campaignName);
    setVal('ltInputPurchaseProduct', ltState.purchaseProduct);
    setVal('ltInputPrizeProduct', ltState.prizeProduct);
    setVal('ltInputQuantity', ltState.quantity);
    setVal('ltInputStartCode', ltState.startCode);
    setVal('ltInputDay', ltState.day);
    setVal('ltInputMonth', ltState.month);
    setVal('ltInputYear', ltState.year);
    setVal('ltInputDrawTime', ltState.drawTime);

    const chkSync = document.getElementById('ltChkSyncDateHeadline');
    if (chkSync) chkSync.checked = !!ltState.syncDateToHeadline;

    const chkShowDate = document.getElementById('ltChkShowDateOnTicket');
    if (chkShowDate) chkShowDate.checked = ltState.showDateOnTicket !== false;

    const chkShowDrawTime = document.getElementById('ltChkShowDrawTimeOnTicket');
    if (chkShowDrawTime) chkShowDrawTime.checked = ltState.showDrawTimeOnTicket !== false;

    document.querySelectorAll('.lt-mode-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === ltState.logoMode);
    });

    const uploadWrap = document.getElementById('ltCustomLogoUploadWrap');
    if (uploadWrap) {
      uploadWrap.style.display = ltState.logoMode === 'upload' ? 'flex' : 'none';
    }

    const thumbRow = document.getElementById('ltUploadPreviewRow');
    const thumbImg = document.getElementById('ltUploadThumbImg');
    if (thumbRow && thumbImg) {
      if (ltState.customLogoDataUrl) {
        thumbImg.src = ltState.customLogoDataUrl;
        thumbRow.style.display = 'flex';
      } else {
        thumbRow.style.display = 'none';
      }
    }
  }

  function handleDateChanged() {
    if (ltState.syncDateToHeadline) {
      ltState.campaignHeadline = getDateBadgeText();
      const el = document.getElementById('ltInputCampaignHeadline');
      if (el) el.value = ltState.campaignHeadline;
    }
    saveLotteryState();
    renderLotteryPreview();
  }

  function bindLotteryEvents() {
    const onInput = (id, handler) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', handler);
    };

    onInput('ltInputCampaignHeadline', (e) => {
      ltState.campaignHeadline = e.target.value;
      // Turn off auto-date sync if user manually types a custom headline
      if (ltState.syncDateToHeadline && e.target.value.trim() !== getDateBadgeText()) {
        ltState.syncDateToHeadline = false;
        const chk = document.getElementById('ltChkSyncDateHeadline');
        if (chk) chk.checked = false;
      }
      saveLotteryState();
      renderLotteryPreview();
    });

    onInput('ltInputCampaignName', (e) => {
      ltState.campaignName = e.target.value;
      saveLotteryState();
      renderLotteryPreview();
    });

    onInput('ltInputPurchaseProduct', (e) => {
      ltState.purchaseProduct = e.target.value;
      saveLotteryState();
      renderLotteryPreview();
    });

    onInput('ltInputPrizeProduct', (e) => {
      ltState.prizeProduct = e.target.value;
      saveLotteryState();
      renderLotteryPreview();
    });

    onInput('ltInputQuantity', (e) => {
      const val = parseInt(e.target.value, 10);
      ltState.quantity = isNaN(val) ? 1 : Math.min(1000, Math.max(1, val));
      saveLotteryState();
      renderLotteryPreview();
    });

    onInput('ltInputStartCode', (e) => {
      ltState.startCode = e.target.value;
      saveLotteryState();
      renderLotteryPreview();
    });

    onInput('ltInputDay', (e) => {
      ltState.day = e.target.value;
      handleDateChanged();
    });

    onInput('ltInputMonth', (e) => {
      ltState.month = e.target.value;
      handleDateChanged();
    });

    onInput('ltInputYear', (e) => {
      ltState.year = e.target.value;
      saveLotteryState();
      renderLotteryPreview();
    });

    const chkShowDate = document.getElementById('ltChkShowDateOnTicket');
    if (chkShowDate) {
      chkShowDate.addEventListener('change', (e) => {
        ltState.showDateOnTicket = !!e.target.checked;
        saveLotteryState();
        renderLotteryPreview();
      });
    }

    onInput('ltInputDrawTime', (e) => {
      ltState.drawTime = e.target.value;
      saveLotteryState();
      renderLotteryPreview();
    });

    const chkShowDrawTime = document.getElementById('ltChkShowDrawTimeOnTicket');
    if (chkShowDrawTime) {
      chkShowDrawTime.addEventListener('change', (e) => {
        ltState.showDrawTimeOnTicket = !!e.target.checked;
        saveLotteryState();
        renderLotteryPreview();
      });
    }

    document.querySelectorAll('.lt-time-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = (btn.dataset.time || '').trim();
        if (!t) return;
        ltState.drawTime = t;
        ltState.showDrawTimeOnTicket = true;
        const tInput = document.getElementById('ltInputDrawTime');
        if (tInput) tInput.value = t;
        const tChk = document.getElementById('ltChkShowDrawTimeOnTicket');
        if (tChk) tChk.checked = true;
        saveLotteryState();
        renderLotteryPreview();
      });
    });

    const chkSync = document.getElementById('ltChkSyncDateHeadline');
    if (chkSync) {
      chkSync.addEventListener('change', (e) => {
        ltState.syncDateToHeadline = !!e.target.checked;
        if (ltState.syncDateToHeadline) {
          ltState.campaignHeadline = getDateBadgeText();
          const hInput = document.getElementById('ltInputCampaignHeadline');
          if (hInput) hInput.value = ltState.campaignHeadline;
        }
        saveLotteryState();
        renderLotteryPreview();
      });
    }

    // Logo display mode pills
    document.querySelectorAll('.lt-mode-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        ltState.logoMode = btn.dataset.mode || 'badge';
        syncInputsFromState();
        saveLotteryState();
        renderLotteryPreview();
      });
    });

    // Custom campaign logo upload
    const fileInput = document.getElementById('ltInputCustomLogoFile');
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          ltState.customLogoDataUrl = reader.result;
          ltState.customLogoName = file.name;
          ltState.logoMode = 'upload';
          syncInputsFromState();
          saveLotteryState();
          renderLotteryPreview();
        };
        reader.readAsDataURL(file);
      });
    }

    const btnClearLogo = document.getElementById('ltBtnClearCustomLogo');
    if (btnClearLogo) {
      btnClearLogo.addEventListener('click', () => {
        ltState.customLogoDataUrl = '';
        ltState.customLogoName = '';
        ltState.logoMode = 'badge';
        if (fileInput) fileInput.value = '';
        syncInputsFromState();
        saveLotteryState();
        renderLotteryPreview();
      });
    }

    // Quantity presets
    document.querySelectorAll('.lt-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = parseInt(btn.dataset.qty, 10);
        if (!isNaN(q) && q >= 1) {
          ltState.quantity = q;
          const qInput = document.getElementById('ltInputQuantity');
          if (qInput) qInput.value = String(q);
          saveLotteryState();
          renderLotteryPreview();
        }
      });
    });

    // View mode toggle (A4 4-up vs Single Zoomed)
    const btnA4 = document.getElementById('ltBtnViewA4');
    const btnSingle = document.getElementById('ltBtnViewSingle');
    if (btnA4) {
      btnA4.addEventListener('click', () => {
        ltState.viewMode = 'a4';
        saveLotteryState();
        renderLotteryPreview();
      });
    }
    if (btnSingle) {
      btnSingle.addEventListener('click', () => {
        ltState.viewMode = 'single';
        saveLotteryState();
        renderLotteryPreview();
      });
    }

    // Pagination controls
    const btnPrev = document.getElementById('ltBtnPrevPage');
    const btnNext = document.getElementById('ltBtnNextPage');
    const jumpInput = document.getElementById('ltPageJumpInput');
    if (btnPrev) {
      btnPrev.addEventListener('click', () => {
        if (ltState.currentPage > 1) {
          ltState.currentPage -= 1;
          renderLotteryPreview();
        }
      });
    }
    if (btnNext) {
      btnNext.addEventListener('click', () => {
        if (ltState.currentPage < getTotalPages()) {
          ltState.currentPage += 1;
          renderLotteryPreview();
        }
      });
    }
    if (jumpInput) {
      jumpInput.addEventListener('change', (e) => {
        const p = parseInt(e.target.value, 10);
        const maxP = getTotalPages();
        ltState.currentPage = isNaN(p) ? 1 : Math.min(maxP, Math.max(1, p));
        renderLotteryPreview();
      });
    }

    // Export PDF, Print, Reset
    const btnPdf = document.getElementById('ltBtnExportPdf');
    if (btnPdf) btnPdf.addEventListener('click', exportLotteryPdf);

    const btnPrint = document.getElementById('ltBtnPrintA4');
    if (btnPrint) btnPrint.addEventListener('click', printLotteryA4);

    const btnReset = document.getElementById('ltBtnResetDefault');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        ltState = Object.assign({}, DEFAULT_STATE);
        cachedBadgeKey = '';
        cachedBadgeDataUrl = '';
        if (fileInput) fileInput.value = '';
        syncInputsFromState();
        saveLotteryState();
        renderLotteryPreview();
      });
    }

    window.addEventListener('resize', () => {
      const sec = document.getElementById('sectionLottery');
      if (!sec || sec.style.display === 'none') return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(applyPreviewScaling, 60);
    });
  }

  function initLotteryModule() {
    if (!document.getElementById('sectionLottery')) return;
    loadLotteryState();
    syncInputsFromState();
    bindLotteryEvents();

    // Preload official logo & custom fonts, then refresh badge & auto-fit cleanly
    ensureDmxLogoDataUrl().then(() => {
      const sec = document.getElementById('sectionLottery');
      if (sec && sec.style.display !== 'none') {
        renderLotteryPreview();
      }
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        cachedBadgeKey = '';
        cachedBadgeDataUrl = '';
        const sec = document.getElementById('sectionLottery');
        if (sec && sec.style.display !== 'none') {
          renderLotteryPreview();
        }
      });
    }
  }

  // Expose entry point called when switching to tab 'lottery'
  window.renderLotteryTab = function () {
    cachedBadgeKey = '';
    cachedBadgeDataUrl = '';
    renderLotteryPreview();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        cachedBadgeKey = '';
        cachedBadgeDataUrl = '';
        renderLotteryPreview();
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLotteryModule);
  } else {
    initLotteryModule();
  }
})();
