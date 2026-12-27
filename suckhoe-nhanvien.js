/* ==========================================================================
   MODULE PHỤ TRỢ: SỨC KHOẺ NHÂN VIÊN (suckhoe-nhanvien.js)
   - Nằm trong Tab "SỨC KHOẺ NHÂN VIÊN" thuộc Sức Khoẻ Siêu Thị
   - Hỗ trợ: Tải ảnh bảng KPI nhân viên (OCR), nhập tay hoặc dán nhiều dòng từ
     Excel / Google Sheets / Zalo, xem thử dữ liệu mẫu
   - Áp dụng quy tắc hiển thị doanh thu: < 1000 là tr, >= 1000 là X,XXX tỷ
   - Tự tính % HT Target, Còn thiếu / Vượt, xếp hạng, lọc/sắp xếp, gợi ý kèm cặp
   - Xuất ảnh PNG 1600px sắc nét (UTM Avo Bold) mở khung xem trước copy dán Zalo
   - Đồng bộ realtime theo từng mã siêu thị thông qua SucKhoeModule.syncNow()
   ========================================================================== */

(function () {
  'use strict';

  const SK_SAMPLE_STAFF = {
    title: 'SỨC KHOẺ NHÂN VIÊN · THÁNG 12/2026 · LŨY KẾ',
    reportDate: 'Tới 26/12/2026',
    updatedAt: Date.now(),
    sourceMode: 'sample',
    items: [
      { name: 'Nguyễn Minh Quân', role: 'Tư vấn CE', actual: 1185, target: 920, note: '198 bill • BH 14%' },
      { name: 'Trần Thị Thu Hà', role: 'Tư vấn Gia dụng', actual: 945, target: 810, note: '215 bill • 3 combo' },
      { name: 'Lê Hoàng Phúc', role: 'Tư vấn Điện thoại', actual: 860, target: 780, note: '164 bill • Sim 18%' },
      { name: 'Phạm Ngọc Ánh', role: 'Thu ngân', actual: 690, target: 650, note: '312 bill • E-bill 9%' },
      { name: 'Võ Thành Đạt', role: 'Tư vấn CE', actual: 745, target: 800, note: '132 bill • 2 combo' },
      { name: 'Đặng Mỹ Linh', role: 'Tư vấn Phụ kiện', actual: 465, target: 520, note: '240 bill • BH 11%' },
      { name: 'Huỳnh Quốc Bảo', role: 'Kho / Hỗ trợ bán', actual: 380, target: 510, note: '86 bill • 1 combo' },
      { name: 'Bùi Thanh Tâm', role: 'Tư vấn mới', actual: 295, target: 450, note: '68 bill • Cần kèm' }
    ]
  };

  const nvState = {
    data: null,
    sourceImageUrl: '',
    rawOcrText: '',
    filter: 'all', // 'all' | 'pass' | 'near' | 'miss'
    sortBy: 'pct_desc', // 'pct_desc' | 'pct_asc' | 'actual_desc' | 'default'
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

  function fmtSignedRev(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    const num = Math.round(Number(n));
    return `${num > 0 ? '+' : ''}${fmtRev(num)}`;
  }

  function fmtPct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return '—';
    return `${Math.round(Number(n) * 10) / 10}%`;
  }

  function classifyStatus(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return 'miss';
    const p = Number(pct);
    if (p >= 100) return 'pass';
    if (p >= 80) return 'near';
    return 'miss';
  }

  function normalizeStaffItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').trim();
    if (!name) return null;
    const role = String(raw.role || '').trim();
    const actual = (raw.actual === null || raw.actual === undefined || raw.actual === '') ? null : Number(raw.actual);
    const target = (raw.target === null || raw.target === undefined || raw.target === '') ? null : Number(raw.target);
    let pct = (raw.pct === null || raw.pct === undefined || raw.pct === '') ? null : Number(raw.pct);
    if (Number.isFinite(actual) && Number.isFinite(target) && target > 0) {
      pct = Math.round(((actual / target) * 100) * 10) / 10;
    } else if (!Number.isFinite(pct)) {
      pct = null;
    }
    const gap = (Number.isFinite(actual) && Number.isFinite(target))
      ? Math.round((target - actual) * 100) / 100
      : null;
    return {
      name,
      role,
      actual: Number.isFinite(actual) ? actual : null,
      target: Number.isFinite(target) ? target : null,
      pct,
      gap,
      status: classifyStatus(pct),
      note: String(raw.note || '').trim()
    };
  }

  function normalizeStaffData(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const items = Array.isArray(raw.items) ? raw.items.map(normalizeStaffItem).filter(Boolean) : [];
    if (!items.length) return null;
    return {
      title: String(raw.title || 'SỨC KHOẺ NHÂN VIÊN · LŨY KẾ').trim().toLocaleUpperCase('vi-VN'),
      reportDate: String(raw.reportDate || '').trim(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
      sourceMode: String(raw.sourceMode || 'manual'),
      items
    };
  }

  function computeStaffAnalytics(data) {
    const items = (data && Array.isArray(data.items)) ? data.items : [];
    const total = items.length;
    const passItems = items.filter((i) => i.status === 'pass');
    const nearItems = items.filter((i) => i.status === 'near');
    const missItems = items.filter((i) => i.status === 'miss');
    const sumActual = items.reduce((acc, i) => acc + (Number.isFinite(i.actual) ? i.actual : 0), 0);
    const sumTarget = items.reduce((acc, i) => acc + (Number.isFinite(i.target) ? i.target : 0), 0);
    const avgPct = sumTarget > 0
      ? Math.round(((sumActual / sumTarget) * 100) * 10) / 10
      : (total ? Math.round((items.reduce((a, i) => a + (i.pct || 0), 0) / total) * 10) / 10 : 0);

    const ranked = [...items].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    const topLeaders = ranked.filter((i) => i.status === 'pass').slice(0, 3);
    const nearSorted = [...nearItems].sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
    const needHelp = [...missItems].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0));

    return {
      total,
      passCount: passItems.length,
      nearCount: nearItems.length,
      missCount: missItems.length,
      passRate: total ? Math.round((passItems.length / total) * 1000) / 10 : 0,
      sumActual,
      sumTarget,
      avgPct,
      topLeaders,
      nearSorted,
      needHelp
    };
  }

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

  function getDisplayRows(data) {
    const items = (data && Array.isArray(data.items)) ? data.items.map((it, origIdx) => ({ ...it, origIdx })) : [];
    const byPct = [...items].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    const rankMap = new Map();
    byPct.forEach((it, i) => rankMap.set(it.origIdx, i + 1));

    let list = items.map((it) => ({ ...it, rank: rankMap.get(it.origIdx) || (it.origIdx + 1) }));
    if (nvState.filter !== 'all') {
      list = list.filter((it) => it.status === nvState.filter);
    }
    const q = stripVn(nvState.search || '').trim();
    if (q) {
      list = list.filter((it) => stripVn(`${it.name} ${it.role} ${it.note}`).includes(q));
    }

    if (nvState.sortBy === 'pct_desc') list.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    else if (nvState.sortBy === 'pct_asc') list.sort((a, b) => (a.pct ?? 9999) - (b.pct ?? 9999));
    else if (nvState.sortBy === 'actual_desc') list.sort((a, b) => (b.actual ?? -1) - (a.actual ?? -1));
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
    const rows = getDisplayRows(d);
    const storeCode = (window.SucKhoeModule && window.SucKhoeModule.getState)
      ? (window.SucKhoeModule.getState().storeCode || '')
      : '';

    const passW = stats.total ? ((stats.passCount / stats.total) * 100).toFixed(1) : '0';
    const nearW = stats.total ? ((stats.nearCount / stats.total) * 100).toFixed(1) : '0';
    const missW = stats.total ? ((stats.missCount / stats.total) * 100).toFixed(1) : '0';

    const rowsHtml = rows.map((it) => {
      const tone = it.status === 'pass' ? 'is-pass' : (it.status === 'near' ? 'is-near' : 'is-miss');
      const rankCls = it.rank === 1 ? 'is-top1' : (it.rank === 2 ? 'is-top2' : (it.rank === 3 ? 'is-top3' : ''));
      const rankTxt = it.rank === 1 ? '🥇 1' : (it.rank === 2 ? '🥈 2' : (it.rank === 3 ? '🥉 3' : `#${it.rank}`));
      const barW = Math.min(100, Math.max(4, it.pct || 0));
      let gapHtml = '<span class="sk-td-gap-muted">—</span>';
      if (it.gap !== null) {
        if (it.gap > 0) {
          gapHtml = `<span class="sk-td-gap ${it.status === 'miss' ? 'is-miss' : 'is-near'}">Thiếu ${fmtRev(it.gap)}</span>`;
        } else {
          gapHtml = `<span class="sk-td-gap is-pass">Vượt ${fmtSignedRev(Math.abs(it.gap))}</span>`;
        }
      }
      return `
        <tr>
          <td><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-td-col-name">
            <div class="sk-td-prog-cell">
              <span class="sk-td-dot ${tone}"></span>
              <span class="sk-td-prog-name">${esc(it.name)}</span>
              ${it.role ? `<span class="sk-nv-role-tag">${esc(it.role)}</span>` : ''}
            </div>
          </td>
          <td class="sk-td-num">${fmtRev(it.actual)}</td>
          <td class="sk-td-num sk-td-target">${fmtRev(it.target)}</td>
          <td class="sk-td-num">${gapHtml}</td>
          <td class="sk-td-col-prog">
            <div class="sk-td-prog-wrap">
              <div class="sk-td-bar-box">
                <div class="sk-td-bar-track">
                  <div class="sk-td-bar-fill ${tone}" style="width:${barW.toFixed(1)}%;"></div>
                </div>
              </div>
              <span class="sk-td-proj-val ${tone}">${fmtPct(it.pct)}</span>
            </div>
          </td>
          <td class="sk-nv-note-cell">${esc(it.note || '—')}</td>
          <td style="text-align:right;white-space:nowrap;">
            <span class="sk-nv-row-actions">
              <button type="button" class="sk-nv-icon-btn" data-nv-edit-idx="${it.origIdx}" title="Chỉnh sửa">✏️</button>
              <button type="button" class="sk-nv-icon-btn is-del" data-nv-del-idx="${it.origIdx}" title="Xóa nhân viên">✕</button>
            </span>
          </td>
        </tr>`;
    }).join('');

    const topHtml = stats.topLeaders.length
      ? stats.topLeaders.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.pct)} • ${fmtRev(i.actual)})`).join(' • ')
      : 'Chưa có nhân viên đạt ≥ 100% target.';
    const nearHtml = stats.nearSorted.length
      ? stats.nearSorted.map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.pct)}, thiếu <strong>${fmtRev(i.gap)}</strong>)`).join(' • ')
      : 'Không có nhân sự ở nhóm cận đích.';
    const helpHtml = stats.needHelp.length
      ? stats.needHelp.slice(0, 5).map((i) => `<strong>${esc(i.name)}</strong> (${fmtPct(i.pct)}, thiếu ${fmtRev(i.gap)})`).join(' • ')
      : 'Toàn bộ nhân sự đều đạt từ 80% trở lên!';

    host.innerHTML = `
      <section class="sk-td-card">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">👥 ${esc(d.title)}</h4>
            <div class="sk-td-sub">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              ${d.reportDate ? `<span>📅 ${esc(d.reportDate)}</span>` : ''}
              <span>👤 ${stats.total} nhân viên</span>
              ${d.sourceMode === 'sample' ? `<span>⚡ Dữ liệu mẫu</span>` : ''}
            </div>
          </div>
          <div class="sk-td-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skNvBtnExportPng">📸 Xuất ảnh Sức khoẻ NV</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnCopyZalo">📋 Copy Zalo</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skNvBtnEditAll">✏️ Sửa / Dán bảng NV</button>
            ${nvState.sourceImageUrl ? `<button type="button" class="sk-btn sk-btn-sm" id="skNvBtnViewSource">🖼️ Ảnh gốc</button>` : ''}
          </div>
        </div>

        <!-- 4 Ô Tổng Quan Đội Ngũ -->
        <div class="sk-td-summary-grid">
          <div class="sk-td-stat">
            <span class="sk-td-stat-lbl">Tổng DT Thực Hiện</span>
            <span class="sk-td-stat-val" style="font-size:1.3rem;">${fmtRev(stats.sumActual)}</span>
            <span class="sk-td-stat-sub">Target nhóm: ${fmtRev(stats.sumTarget)}</span>
          </div>
          <div class="sk-td-stat ${stats.avgPct >= 100 ? 'is-pass' : (stats.avgPct >= 80 ? 'is-near' : 'is-miss')}">
            <span class="sk-td-stat-lbl">TB % HT Target Nhóm</span>
            <span class="sk-td-stat-val">${fmtPct(stats.avgPct)}</span>
            <span class="sk-td-stat-sub">${stats.total} nhân sự tham gia</span>
          </div>
          <div class="sk-td-stat is-pass">
            <span class="sk-td-stat-lbl">Đạt Đích (≥ 100%)</span>
            <span class="sk-td-stat-val">${stats.passCount} NV</span>
            <span class="sk-td-stat-sub">Chiếm ${stats.passRate}% quân số</span>
          </div>
          <div class="sk-td-stat ${stats.missCount > 0 ? 'is-miss' : 'is-near'}">
            <span class="sk-td-stat-lbl">Cận Đích / Cần Kèm</span>
            <span class="sk-td-stat-val">${stats.nearCount} / ${stats.missCount}</span>
            <span class="sk-td-stat-sub">${stats.nearCount} cận đích • ${stats.missCount} dưới 80%</span>
          </div>
        </div>

        <!-- Thanh phân bổ 3 màu -->
        <div class="sk-td-seg-wrap">
          <div class="sk-td-seg-bar">
            <div class="sk-td-seg is-pass" style="width:${passW}%;" title="Đạt: ${stats.passCount} NV"></div>
            <div class="sk-td-seg is-near" style="width:${nearW}%;" title="Cận đích: ${stats.nearCount} NV"></div>
            <div class="sk-td-seg is-miss" style="width:${missW}%;" title="Cần kèm: ${stats.missCount} NV"></div>
          </div>
          <div class="sk-td-seg-legend">
            <span class="is-pass">● Đạt ≥ 100%: ${stats.passCount} NV (${passW}%)</span>
            <span class="is-near">● Cận đích 80–99%: ${stats.nearCount} NV (${nearW}%)</span>
            <span class="is-miss">● Cần kèm cặp &lt; 80%: ${stats.missCount} NV (${missW}%)</span>
          </div>
        </div>

        <!-- Bộ lọc, tìm kiếm & sắp xếp -->
        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${nvState.filter === 'all' ? ' is-active' : ''}" data-nv-filter="all">Tất cả (${stats.total})</button>
            <button type="button" class="sk-td-pill is-pass${nvState.filter === 'pass' ? ' is-active' : ''}" data-nv-filter="pass">✓ Đạt (${stats.passCount})</button>
            <button type="button" class="sk-td-pill is-near${nvState.filter === 'near' ? ' is-active' : ''}" data-nv-filter="near">● Cận đích (${stats.nearCount})</button>
            <button type="button" class="sk-td-pill is-miss${nvState.filter === 'miss' ? ' is-active' : ''}" data-nv-filter="miss">✕ Cần kèm (${stats.missCount})</button>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="search" id="skNvSearchInput" class="sk-input sk-ta-search" style="max-width:210px;"
              value="${esc(nvState.search)}" placeholder="🔍 Tìm tên NV / bộ phận...">
            <select id="skNvSortSelect" class="sk-td-sort" aria-label="Sắp xếp nhân viên">
              <option value="pct_desc"${nvState.sortBy === 'pct_desc' ? ' selected' : ''}>% HT: Cao → Thấp</option>
              <option value="pct_asc"${nvState.sortBy === 'pct_asc' ? ' selected' : ''}>% HT: Thấp → Cao</option>
              <option value="actual_desc"${nvState.sortBy === 'actual_desc' ? ' selected' : ''}>Doanh thu: Cao → Thấp</option>
              <option value="default"${nvState.sortBy === 'default' ? ' selected' : ''}>Thứ tự gốc</option>
            </select>
          </div>
        </div>

        <!-- Bảng chi tiết từng nhân viên -->
        <div class="sk-td-table-scroll">
          <table class="sk-td-table">
            <thead>
              <tr>
                <th>HẠNG</th>
                <th>NHÂN VIÊN</th>
                <th class="sk-td-num">DT THỰC HIỆN</th>
                <th class="sk-td-num">TARGET</th>
                <th class="sk-td-num">CÒN THIẾU / VƯỢT</th>
                <th>% HT TARGET</th>
                <th>HIỆU SUẤT PHỤ</th>
                <th style="text-align:right;">THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="8" style="text-align:center;padding:24px;color:#64748b;">Không có nhân viên nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
          </table>
        </div>

        <!-- Gợi ý quản trị & kèm cặp -->
        <div class="sk-insights-list" style="margin-top:4px;">
          <div class="sk-insight-item is-good">
            <span class="sk-insight-ico">🏆</span>
            <div class="sk-insight-body"><strong>Top dẫn đầu siêu thị:</strong> ${topHtml}</div>
          </div>
          <div class="sk-insight-item is-warn">
            <span class="sk-insight-ico">🔥</span>
            <div class="sk-insight-body"><strong>Nhóm cận đích (80–99%) — ưu tiên đẩy về đích:</strong> ${nearHtml}</div>
          </div>
          <div class="sk-insight-item ${stats.missCount ? 'is-risk' : 'is-good'}">
            <span class="sk-insight-ico">⚠️</span>
            <div class="sk-insight-body"><strong>Nhân sự cần kèm cặp (&lt; 80%):</strong> ${helpHtml}</div>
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
        nvState.sortBy = sortSel.value || 'pct_desc';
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
        showToastMsg(`Đã xóa ${removed.name} khỏi danh sách.`, 'info');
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

  // ---------------- COPY ZALO & XUẤT ẢNH PNG SỨC KHOẺ NV (MỞ KHUNG XEM TRƯỚC) ----------------
  function copyStaffZalo() {
    if (!nvState.data || !nvState.data.items.length) return;
    const d = nvState.data;
    const s = computeStaffAnalytics(d);
    const ranked = [...d.items].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    const lines = [
      `👥 ${d.title}${d.reportDate ? ` (${d.reportDate})` : ''}`,
      `📊 Tổng DT: ${fmtRev(s.sumActual)} / Target ${fmtRev(s.sumTarget)} (${fmtPct(s.avgPct)})`,
      `✅ Đạt: ${s.passCount} NV | 🟡 Cận đích: ${s.nearCount} NV | 🔴 Cần kèm: ${s.missCount} NV`,
      ``
    ];
    ranked.forEach((it, idx) => {
      const medal = idx === 0 ? '🥇' : (idx === 1 ? '🥈' : (idx === 2 ? '🥉' : `${idx + 1}.`));
      const gapStr = it.gap !== null ? (it.gap > 0 ? `thiếu ${fmtRev(it.gap)}` : `vượt ${fmtSignedRev(Math.abs(it.gap))}`) : '';
      lines.push(`${medal} ${it.name}${it.role ? ` (${it.role})` : ''}: ${fmtRev(it.actual)} / ${fmtRev(it.target)} → ${fmtPct(it.pct)}${gapStr ? ` (${gapStr})` : ''}`);
    });
    const txt = lines.join('\n');
    const ok = () => showToastMsg('Đã copy báo cáo Sức Khoẻ Nhân Viên để dán vào Zalo!', 'success');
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
    const ranked = [...d.items].sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    const storeCode = (window.SucKhoeModule && window.SucKhoeModule.getState)
      ? (window.SucKhoeModule.getState().storeCode || '')
      : '';

    const W = 1600;
    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    const rowH = 54;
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
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(`👥 ${d.title}`, 64, 82, W - 128);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 17px ${FONT}`;
    const subTxt = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      d.reportDate || '',
      `${s.total} nhân sự • Tổng DT ${fmtRev(s.sumActual)} / Target ${fmtRev(s.sumTarget)} (${fmtPct(s.avgPct)})`
    ].filter(Boolean).join('   •   ');
    ctx.fillText(subTxt, 64, 122, W - 128);

    // 4 Stat Pills
    const statY = 178;
    const statW = (W - 72 - 54) / 4;
    const cards = [
      { lbl: 'TỔNG DT THỰC HIỆN', val: fmtRev(s.sumActual), bg: '#ffffff', fg: '#0f172a', bd: '#cbd5e1' },
      { lbl: 'TB % HT TARGET NHÓM', val: fmtPct(s.avgPct), bg: '#eff6ff', fg: '#1d4ed8', bd: '#93c5fd' },
      { lbl: 'ĐẠT ĐÍCH (≥ 100%)', val: `${s.passCount} NV (${s.passRate}%)`, bg: '#f0fdf4', fg: '#15803d', bd: '#86efac' },
      { lbl: 'CẬN ĐÍCH / CẦN KÈM', val: `${s.nearCount} / ${s.missCount} NV`, bg: '#fef2f2', fg: '#dc2626', bd: '#fca5a5' }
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
      ctx.font = `700 13.5px ${FONT}`;
      ctx.fillText(c.lbl, x + 20, statY + 28);
      ctx.fillStyle = c.fg;
      ctx.font = `700 24px ${FONT}`;
      ctx.fillText(c.val, x + 20, statY + 60);
    });

    // Segmented bar
    const segY = 268;
    const segW = W - 72;
    const passW = s.total ? Math.round((s.passCount / s.total) * segW) : 0;
    const nearW = s.total ? Math.round((s.nearCount / s.total) * segW) : 0;
    const missW = Math.max(0, segW - passW - nearW);
    ctx.save();
    rrect(ctx, 36, segY, segW, 12, 6);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.clip();
    if (passW > 0) { ctx.fillStyle = '#16a34a'; ctx.fillRect(36, segY, passW, 12); }
    if (nearW > 0) { ctx.fillStyle = '#f59e0b'; ctx.fillRect(36 + passW, segY, nearW, 12); }
    if (missW > 0) { ctx.fillStyle = '#ef4444'; ctx.fillRect(36 + passW + nearW, segY, missW, 12); }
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
    ctx.fillText('NHÂN VIÊN', 132, tblY + 30);
    ctx.textAlign = 'right';
    ctx.fillText('DT THỰC HIỆN', 680, tblY + 30);
    ctx.fillText('TARGET', 845, tblY + 30);
    ctx.fillText('CÒN THIẾU / VƯỢT', 1065, tblY + 30);
    ctx.textAlign = 'left';
    ctx.fillText('% HT TARGET', 1105, tblY + 30);
    ctx.fillText('GHI CHÚ', 1375, tblY + 30);

    ranked.forEach((it, idx) => {
      const y = tblY + tableHeadH + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(36, y, W - 72, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(W - 36, y);
      ctx.stroke();

      const col = it.status === 'pass' ? '#15803d' : (it.status === 'near' ? '#d97706' : '#dc2626');
      ctx.fillStyle = idx < 3 ? '#b45309' : '#475569';
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(`#${idx + 1}`, 62, y + 34);

      ctx.fillStyle = '#000000';
      ctx.font = `700 17px ${FONT}`;
      const nameStr = it.role ? `${it.name} (${it.role})` : it.name;
      ctx.fillText(nameStr, 132, y + 34, 410);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(fmtRev(it.actual), 680, y + 34);
      ctx.fillStyle = '#475569';
      ctx.fillText(fmtRev(it.target), 845, y + 34);

      const gapStr = it.gap !== null ? (it.gap > 0 ? `Thiếu ${fmtRev(it.gap)}` : `Vượt ${fmtSignedRev(Math.abs(it.gap))}`) : '—';
      ctx.fillStyle = it.gap !== null ? (it.gap > 0 ? (it.status === 'miss' ? '#dc2626' : '#b45309') : '#15803d') : '#94a3b8';
      ctx.fillText(gapStr, 1065, y + 34);

      const bx = 1105;
      const bw = 155;
      rrect(ctx, bx, y + 21, bw, 12, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      const fw = Math.min(bw, Math.max(8, Math.round((Math.min(100, it.pct || 0) / 100) * bw)));
      rrect(ctx, bx, y + 21, fw, 12, 6);
      ctx.fillStyle = col;
      ctx.fill();

      ctx.textAlign = 'right';
      ctx.fillStyle = col;
      ctx.font = `700 18px ${FONT}`;
      ctx.fillText(fmtPct(it.pct), 1352, y + 34);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = `400 14px ${FONT}`;
      ctx.fillText(it.note || '—', 1375, y + 33, 170);
    });
    ctx.restore();

    rrect(ctx, 36, tblY, W - 72, tblH, 16);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const fy = tblY + tblH + 24;
    ctx.fillStyle = '#15803d';
    ctx.font = `700 15.5px ${FONT}`;
    const topTip = s.topLeaders.length
      ? `🏆 Top dẫn đầu: ${s.topLeaders.map((i) => `${i.name} (${fmtPct(i.pct)})`).join('  •  ')}`
      : `👥 Tổng hợp ${s.total} nhân sự siêu thị.`;
    ctx.fillText(topTip, 42, fy + 18, W - 84);
    if (s.needHelp.length) {
      ctx.fillStyle = '#dc2626';
      ctx.font = `700 15px ${FONT}`;
      const helpTip = `⚠️ Cần kèm cặp (< 80%): ${s.needHelp.slice(0, 4).map((i) => `${i.name} (${fmtPct(i.pct)}, thiếu ${fmtRev(i.gap)})`).join('  •  ')}`;
      ctx.fillText(helpTip, 42, fy + 44, W - 84);
    }

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Sức Khoẻ Nhân Viên${storeCode ? ` — ST ${storeCode}` : ''}`,
        fileName: 'suc-khoe-nhan-vien.png',
        dataUrl
      });
    }
  }

  // ---------------- OCR ẢNH BẢNG NHÂN VIÊN ----------------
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

  function parsePastedStaffLines(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((line) => {
      // Hỗ trợ dán từ Excel (Tab), dấu | hoặc ;
      let cols = line.includes('\t')
        ? line.split('\t')
        : (line.includes('|') ? line.split('|') : line.split(';'));
      cols = cols.map((c) => c.trim()).filter((c) => c !== '');

      if (cols.length >= 2) {
        // Bỏ qua dòng tiêu đề nếu có chữ "tên" / "nhân viên" & không có số
        const firstLow = stripVn(cols[0]);
        if ((firstLow.includes('nhan vien') || firstLow.includes('ho ten')) && parseNum(cols[1]) === null && parseNum(cols[2]) === null) {
          return;
        }
        // Dò các cột số để phân biệt tên / bộ phận / DT / Target / Ghi chú
        const name = cols[0].replace(/^\d+[.)]\s*/, '').trim();
        let role = '';
        const nums = [];
        const notes = [];
        for (let i = 1; i < cols.length; i++) {
          const n = parseNum(cols[i]);
          if (n !== null && !/%$/.test(cols[i])) {
            nums.push(n);
          } else if (!role && nums.length === 0) {
            role = cols[i];
          } else {
            notes.push(cols[i]);
          }
        }
        if (name && (nums.length >= 1 || role)) {
          out.push({
            name,
            role,
            actual: nums[0] !== undefined ? nums[0] : null,
            target: nums[1] !== undefined ? nums[1] : null,
            note: notes.join(' • ')
          });
        }
      } else {
        // Fallback phân tích dòng OCR text tự do: "Nguyễn Văn A  820  700  117%"
        const m = line.match(/^([A-Za-zÀ-ỹĐđ\s.]{3,42}?)\s+(\d[\d.,]*)\s+(\d[\d.,]*)(?:\s+(.*))?$/);
        if (m) {
          const name = m[1].trim();
          const a = parseNum(m[2]);
          const t = parseNum(m[3]);
          if (name && a !== null && t !== null) {
            out.push({ name, role: '', actual: a, target: t, note: (m[4] || '').trim() });
          }
        }
      }
    });
    return out;
  }

  async function analyzeStaffImageFile(file) {
    if (!file || nvState.scanning) return;
    nvState.scanning = true;
    setNvProgress(true, 'Đang đọc ảnh bảng nhân viên...', 12);
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error('Không đọc được ảnh.'));
        r.onload = () => resolve(String(r.result || ''));
        r.readAsDataURL(file);
      });
      nvState.sourceImageUrl = dataUrl;
      setNvProgress(true, 'Đang khởi tạo bộ đọc OCR Tiếng Việt...', 28);

      const ensureTess = (window.SucKhoeModule && typeof window.SucKhoeModule.ensureTesseractLoaded === 'function')
        ? window.SucKhoeModule.ensureTesseractLoaded
        : null;
      if (!ensureTess) throw new Error('Chưa sẵn sàng bộ đọc OCR.');
      const Tesseract = await ensureTess();
      let worker = null;
      try {
        worker = await Tesseract.createWorker('vie+eng');
      } catch (e) {
        worker = await Tesseract.createWorker('eng');
      }
      let rawText = '';
      try {
        setNvProgress(true, 'Đang nhận diện danh sách & chỉ số nhân viên...', 62);
        const res = await worker.recognize(dataUrl);
        rawText = (res && res.data && res.data.text) ? res.data.text.trim() : '';
      } finally {
        if (worker && typeof worker.terminate === 'function') {
          try { await worker.terminate(); } catch (e) { }
        }
      }
      nvState.rawOcrText = rawText;
      const parsed = parsePastedStaffLines(rawText);
      setNvProgress(false, '', 100);
      if (parsed.length) {
        nvState.data = normalizeStaffData({
          title: 'SỨC KHOẺ NHÂN VIÊN · PHÂN TÍCH TỪ ẢNH',
          reportDate: new Date().toLocaleDateString('vi-VN'),
          updatedAt: Date.now(),
          sourceMode: 'ocr',
          items: parsed
        });
        render();
        if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
          await window.SucKhoeModule.syncNow();
        }
        showToastMsg(`Đọc được ${parsed.length} nhân viên từ ảnh & đã đồng bộ! Bạn bấm "Sửa / Dán bảng NV" nếu cần chỉnh thêm.`, 'success');
      } else {
        showToastMsg('Chưa tách tự động được bảng từ ảnh này — đã mở khung nhập / dán nhanh để bạn bổ sung.', 'info');
        openEditModal();
      }
    } catch (err) {
      setNvProgress(false, '', 0);
      showToastMsg('Lỗi đọc ảnh bảng NV: ' + (err && err.message ? err.message : err), 'error');
    } finally {
      nvState.scanning = false;
    }
  }

  function openSourceModal() {
    const modal = document.getElementById('skSourceModal');
    const imgEl = document.getElementById('skSourceImgEl');
    const rawEl = document.getElementById('skOcrRawText');
    if (!modal) return;
    if (imgEl) imgEl.src = nvState.sourceImageUrl || '';
    if (rawEl) rawEl.textContent = nvState.rawOcrText || 'Chưa có dữ liệu OCR bảng nhân viên.';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  // ---------------- MODAL NHẬP / CHỈNH SỬA / DÁN EXCEL BẢNG NHÂN VIÊN ----------------
  function renderEditRows() {
    const listEl = document.getElementById('skNvEditRows');
    if (!listEl) return;
    listEl.innerHTML = nvState.editDraftItems.map((it, idx) => `
      <div class="sk-nv-ed-row" data-nv-ed-idx="${idx}">
        <input type="text" class="sk-input" data-nv-f="name" value="${esc(it.name)}" placeholder="Họ tên NV">
        <input type="text" class="sk-input" data-nv-f="role" value="${esc(it.role)}" placeholder="Bộ phận">
        <input type="text" inputmode="decimal" class="sk-input" data-nv-f="actual" value="${it.actual ?? ''}" placeholder="DT (tr)">
        <input type="text" inputmode="decimal" class="sk-input" data-nv-f="target" value="${it.target ?? ''}" placeholder="Target (tr)">
        <input type="text" class="sk-input" data-nv-f="note" value="${esc(it.note)}" placeholder="Bill / Ghi chú">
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
        name: String(row.querySelector('[data-nv-f="name"]').value || '').trim(),
        role: String(row.querySelector('[data-nv-f="role"]').value || '').trim(),
        actual: parseNum(row.querySelector('[data-nv-f="actual"]').value),
        target: parseNum(row.querySelector('[data-nv-f="target"]').value),
        note: String(row.querySelector('[data-nv-f="note"]').value || '').trim()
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
    if (tIn) tIn.value = (d && d.title) || 'SỨC KHOẺ NHÂN VIÊN · LŨY KẾ';
    if (dtIn) dtIn.value = (d && d.reportDate) || `Tới ${new Date().toLocaleDateString('vi-VN')}`;
    if (pasteEl) pasteEl.value = '';
    nvState.editDraftItems = (d && d.items.length)
      ? d.items.map((x) => ({ ...x }))
      : [{ name: '', role: '', actual: '', target: '', note: '' }];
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
    const title = String((document.getElementById('skNvEdTitle') || {}).value || 'SỨC KHOẺ NHÂN VIÊN · LŨY KẾ').trim();
    const reportDate = String((document.getElementById('skNvEdDate') || {}).value || '').trim();
    const next = normalizeStaffData({
      title,
      reportDate,
      updatedAt: Date.now(),
      sourceMode: 'manual',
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
    showToastMsg(`Đã lưu & đồng bộ bảng Sức Khoẻ Nhân Viên (${next.items.length} NV)!`, 'success');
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
      nvState.sortBy = 'pct_desc';
      nvState.search = '';
      render();
      if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
        await window.SucKhoeModule.syncNow();
      }
      showToastMsg('Đã nạp dữ liệu mẫu Sức Khoẻ Nhân Viên (8 nhân sự)!', 'success');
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

    // Modal controls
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
        nvState.editDraftItems.push({ name: '', role: '', actual: '', target: '', note: '' });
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
        const existingNonEmpty = nvState.editDraftItems.filter((x) => x.name);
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
    normalizeStaffData,
    computeStaffAnalytics,
    parsePastedStaffLines,
    analyzeStaffImageFile,
    exportStaffPng,
    copyStaffZalo,
    openEditModal,
    closeEditModal,
    render,
    loadSample: () => {
      nvState.data = normalizeStaffData({ ...SK_SAMPLE_STAFF, updatedAt: Date.now(), sourceMode: 'sample' });
      nvState.filter = 'all';
      nvState.sortBy = 'pct_desc';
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
      nvState.rawOcrText = '';
      nvState.filter = 'all';
      nvState.search = '';
      render();
    },
    getData: () => nvState.data
  };
})();
