/* ==========================================================================
   MODULE PHỤ TRỢ: BẢNG TỔNG HỢP SỨC KHOẺ NHÂN VIÊN — ĐẦU TAB SỨC KHOẺ NHÂN VIÊN
   (suckhoe-tonghop-nv.js)
   - Tổng hợp 1 bảng duy nhất ghép dữ liệu theo từng nhân viên từ cả 3 nguồn:
     1) Doanh thu Quy đổi NV (Mục 1): DT QĐ & % HT Dự kiến
     2) BC Thi đua Nhân viên (Mục 2): Đạt (Số ngành) & Tỷ lệ (% Số ngành)
     3) Tỷ Trọng Trả Góp (Mục 4): Tỷ trọng trả góp %
   - Tự khớp theo Mã NV -> Họ tên chuẩn không dấu -> Khớp gần đúng theo Roster
   - Tự động cập nhật tức thì mỗi khi bất kỳ bảng nguồn, Cấu hình DS NV hoặc
     Target DT bên Tab Sức Khoẻ Siêu Thị thay đổi
   - Bấm tiêu đề cột để sắp xếp linh hoạt, tìm kiếm nhanh, dòng Tổng/TB ở cuối bảng
   - Xuất ảnh PNG 2x sắc nét (UTM Avo Bold) mở khung xem trước dán Zalo
   ========================================================================== */

(function () {
  'use strict';

  const sumState = {
    sortKey: 'auto', // 'auto' | 'name' | 'dtQd' | 'htPct' | 'passCount' | 'rate' | 'traGopPct'
    sortDir: 'desc', // 'desc' | 'asc'
    search: '',
    collapsed: false
  };

  function esc(str) {
    return String(str == null ? '' : str)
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

  function normalizeCodeKey(code) {
    const digits = String(code || '').replace(/\D+/g, '');
    if (!digits) return '';
    return digits.replace(/^0+(?=\d)/, '');
  }

  function normalizeNameKey(name) {
    return stripVn(String(name || ''))
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (!m) return n;
    if (!n) return m;
    const prev = new Uint16Array(n + 1);
    const curr = new Uint16Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= n; j++) prev[j] = curr[j];
    }
    return prev[n];
  }

  // Chuẩn định dạng doanh thu: < 1000 là tr, >= 1000 là X,XXX tỷ
  function fmtRev(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const num = Number(v);
    const neg = num < 0;
    const abs = Math.abs(num);
    if (abs >= 1000) {
      const ty = abs / 1000;
      const s = ty.toFixed(3).replace('.', ',');
      return `${neg ? '-' : ''}${s} tỷ`;
    }
    const rounded = Math.round(abs * 10) / 10;
    const txt = Number.isInteger(rounded)
      ? rounded.toLocaleString('en-US')
      : rounded.toFixed(1);
    return `${neg ? '-' : ''}${txt} tr`;
  }

  function fmtPct1(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = Math.round(Number(v) * 10) / 10;
    return `${n.toFixed(1)}%`;
  }

  function fmtPct2(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = Math.round(Number(v) * 100) / 100;
    return `${n}%`;
  }

  function getStoreCode() {
    if (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function') {
      const st = window.SucKhoeModule.getState();
      return (st && st.storeCode) ? String(st.storeCode) : '';
    }
    return '';
  }

  function getRateTone(rate) {
    if (rate === null || rate === undefined || !Number.isFinite(Number(rate))) return 'is-none';
    const n = Number(rate);
    if (n >= 80) return 'is-pass';
    if (n >= 40) return 'is-near';
    return 'is-miss';
  }

  function getHtTone(ht) {
    if (ht === null || ht === undefined || !Number.isFinite(Number(ht))) return 'is-none';
    const n = Number(ht);
    if (n >= 100) return 'is-pass';
    if (n >= 80) return 'is-near';
    return 'is-miss';
  }

  function getTraGopTone(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(Number(pct))) return 'is-none';
    const n = Number(pct);
    if (n >= 40) return 'is-pass';
    if (n >= 30) return 'is-near';
    return 'is-miss';
  }

  // ---------------- GHÉP DỮ LIỆU TỪ 3 NGUỒN (DT QĐ NV • THI ĐUA NV • TỶ TRỌNG TRẢ GÓP) ----------------
  function buildCombinedStaffModel() {
    const nvMod = typeof window !== 'undefined' ? window.SucKhoeNhanVienModule : null;
    const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
    const tgMod = typeof window !== 'undefined' ? window.SucKhoeTraGopModule : null;

    const roster = (nvMod && typeof nvMod.getRoster === 'function')
      ? (nvMod.getRoster() || { onlyListed: true, members: [] })
      : { onlyListed: true, members: [] };
    const rosterMembers = Array.isArray(roster.members) ? roster.members : [];
    const hasRoster = rosterMembers.length > 0;
    const onlyListed = Boolean(hasRoster && roster.onlyListed !== false);

    // 1. Nguồn 1: DT QĐ NV
    const nvRaw = (nvMod && typeof nvMod.getData === 'function') ? nvMod.getData() : null;
    const nvStats = (nvRaw && Array.isArray(nvRaw.items) && nvRaw.items.length && typeof nvMod.computeStaffAnalytics === 'function')
      ? nvMod.computeStaffAnalytics(nvRaw)
      : null;

    // 2. Nguồn 2: BC Thi đua NV (dùng đúng model ma trận Bảng 2 để khớp tuyệt đối ĐẠT & TỶ LỆ)
    const tdnvRaw = (tdnvMod && typeof tdnvMod.getData === 'function') ? tdnvMod.getData() : null;
    let tdnvStats = null;
    let tdnvMatrix = null;
    if (tdnvRaw && Array.isArray(tdnvRaw.programs) && tdnvRaw.programs.length && typeof tdnvMod.computeStats === 'function') {
      tdnvStats = tdnvMod.computeStats(tdnvRaw);
      if (typeof tdnvMod.buildSummaryMatrixModel === 'function') {
        tdnvMatrix = tdnvMod.buildSummaryMatrixModel(tdnvStats, '');
      }
    }
    const tdnvRows = (tdnvMatrix && Array.isArray(tdnvMatrix.rows) && tdnvMatrix.rows.length)
      ? tdnvMatrix.rows
      : ((tdnvStats && Array.isArray(tdnvStats.staffMatrix) && tdnvStats.staffMatrix.length)
        ? tdnvStats.staffMatrix.map((rec) => ({
            code: rec.code || '',
            name: rec.name || '',
            role: rec.role || '',
            inRoster: rec.inRoster,
            rosterOrder: rec.rosterOrder,
            passCount: rec.passCount || 0,
            totalCols: Array.isArray(rec.entries) ? rec.entries.length : 0,
            rate: Number.isFinite(rec.passRate) ? rec.passRate : 0
          }))
        : []);
    const totalContestCols = (tdnvMatrix && tdnvMatrix.totalCols > 0)
      ? tdnvMatrix.totalCols
      : (tdnvRows.length ? Math.max(...tdnvRows.map((r) => r.totalCols || 0)) : 0);

    // 3. Nguồn 3: Tỷ Trọng Trả Góp
    const tgRaw = (tgMod && typeof tgMod.getData === 'function') ? tgMod.getData() : null;
    const tgStats = (tgRaw && Array.isArray(tgRaw.items) && tgRaw.items.length && typeof tgMod.computeInstallmentAnalytics === 'function')
      ? tgMod.computeInstallmentAnalytics(tgRaw)
      : null;

    const hasNv = Boolean(nvStats && nvStats.items && nvStats.items.length);
    const hasTd = Boolean(tdnvRows.length && totalContestCols > 0);
    const hasTg = Boolean(tgStats && tgStats.items && tgStats.items.length);

    if (!hasNv && !hasTd && !hasTg) {
      return {
        hasAny: false,
        hasNv: false,
        hasTd: false,
        hasTg: false,
        rows: [],
        totalContestCols: 0
      };
    }

    // Dựng bản đồ hợp nhất nhân viên theo Mã NV -> Tên chuẩn -> Khớp gần đúng
    const records = [];
    const byCode = new Map();
    const byName = new Map();
    const rosterOrderByCode = new Map();
    const rosterOrderByName = new Map();
    rosterMembers.forEach((m, idx) => {
      const ck = normalizeCodeKey(m.code);
      const nk = normalizeNameKey(m.name);
      if (ck && !rosterOrderByCode.has(ck)) rosterOrderByCode.set(ck, idx);
      if (nk && !rosterOrderByName.has(nk)) rosterOrderByName.set(nk, idx);
    });

    function findOrCreateRecord(src) {
      let code = String(src.code || '').trim();
      let name = String(src.name || '').trim();
      let role = String(src.role || '').trim();
      let inRoster = src.inRoster;

      // Chuẩn hóa qua Roster nếu khớp
      if (hasRoster && nvMod && typeof nvMod.findRosterMatch === 'function') {
        const rm = nvMod.findRosterMatch({ code, name }, roster);
        if (rm) {
          if (rm.code) code = rm.code;
          if (rm.name) name = rm.name;
          if (rm.role) role = rm.role;
          inRoster = true;
        } else if (inRoster === undefined) {
          inRoster = false;
        }
      }

      const ck = normalizeCodeKey(code);
      const nk = normalizeNameKey(name);
      let rec = null;
      if (ck && byCode.has(ck)) rec = byCode.get(ck);
      if (!rec && nk && byName.has(nk)) rec = byName.get(nk);

      // Khớp gần đúng tên (sửa sai dấu nhẹ giữa các nguồn OCR)
      if (!rec && nk) {
        const toks = nk.split(' ').filter(Boolean);
        if (toks.length >= 2) {
          let best = null;
          let bestSim = 0;
          for (let i = 0; i < records.length; i++) {
            const cand = records[i];
            const cNk = normalizeNameKey(cand.name);
            if (!cNk) continue;
            const cToks = cNk.split(' ').filter(Boolean);
            if (Math.abs(cToks.length - toks.length) > 1) continue;
            const dist = levenshtein(nk, cNk);
            const sim = 1 - (dist / Math.max(1, Math.max(nk.length, cNk.length)));
            const lastDist = levenshtein(toks[toks.length - 1], cToks[cToks.length - 1]);
            if (sim >= 0.84 && lastDist <= 1 && sim > bestSim) {
              bestSim = sim;
              best = cand;
            }
          }
          rec = best;
        }
      }

      if (!rec) {
        const rOrder = (ck && rosterOrderByCode.has(ck))
          ? rosterOrderByCode.get(ck)
          : ((nk && rosterOrderByName.has(nk)) ? rosterOrderByName.get(nk) : 9999);
        rec = {
          code,
          name: name || (code ? `NV ${code}` : 'Nhân viên'),
          role,
          inRoster: hasRoster ? Boolean(inRoster) : true,
          rosterOrder: rOrder,
          dtQd: null,
          targetQd: null,
          htTargetPct: null,
          targetStatus: 'none',
          passCount: null,
          totalCols: totalContestCols > 0 ? totalContestCols : null,
          rate: null,
          traGopPct: null,
          traGopStatus: 'none',
          origIdx: records.length
        };
        records.push(rec);
      } else {
        if (!rec.code && code) rec.code = code;
        if (name && name.length > rec.name.length) rec.name = name;
        if (!rec.role && role) rec.role = role;
        if (inRoster) rec.inRoster = true;
      }

      const finalCk = normalizeCodeKey(rec.code);
      const finalNk = normalizeNameKey(rec.name);
      if (finalCk && !byCode.has(finalCk)) byCode.set(finalCk, rec);
      if (finalNk && !byName.has(finalNk)) byName.set(finalNk, rec);
      return rec;
    }

    // Nạp Nguồn 1: DT QĐ NV
    if (hasNv) {
      nvStats.items.forEach((it) => {
        const rec = findOrCreateRecord(it);
        rec.dtQd = Number.isFinite(Number(it.dtQd)) ? Number(it.dtQd) : 0;
        rec.targetQd = it.targetQd !== null && Number.isFinite(Number(it.targetQd)) ? Number(it.targetQd) : null;
        rec.htTargetPct = it.htTargetPct !== null && Number.isFinite(Number(it.htTargetPct)) ? Number(it.htTargetPct) : null;
        rec.targetStatus = it.targetStatus || getHtTone(rec.htTargetPct).replace(/^is-/, '');
      });
    }

    // Nạp Nguồn 2: BC Thi đua NV
    if (hasTd) {
      tdnvRows.forEach((r) => {
        const rec = findOrCreateRecord(r);
        rec.passCount = Number.isFinite(Number(r.passCount)) ? Number(r.passCount) : 0;
        rec.totalCols = Number.isFinite(Number(r.totalCols)) && r.totalCols > 0 ? Number(r.totalCols) : totalContestCols;
        rec.rate = Number.isFinite(Number(r.rate))
          ? Number(r.rate)
          : (rec.totalCols > 0 ? Math.round(((rec.passCount / rec.totalCols) * 100) * 10) / 10 : 0);
      });
    }

    // Nạp Nguồn 3: Tỷ Trọng Trả Góp
    if (hasTg) {
      tgStats.items.forEach((it) => {
        const rec = findOrCreateRecord(it);
        rec.traGopPct = Number.isFinite(Number(it.pct)) ? Number(it.pct) : 0;
        rec.traGopStatus = it.status || getTraGopTone(rec.traGopPct).replace(/^is-/, '');
      });
    }

    const activeRows = onlyListed ? records.filter((r) => r.inRoster) : records;

    // Tính chỉ số tổng hợp cho dòng Footer & header
    const withDt = activeRows.filter((r) => r.dtQd !== null);
    const totalDt = withDt.length
      ? Math.round(withDt.reduce((a, r) => a + r.dtQd, 0) * 100) / 100
      : null;
    const storeProjPct = (nvStats && nvStats.storeProjPct !== null && Number.isFinite(nvStats.storeProjPct))
      ? nvStats.storeProjPct
      : null;
    const withHt = activeRows.filter((r) => r.htTargetPct !== null);
    const avgHtPct = withHt.length
      ? Math.round((withHt.reduce((a, r) => a + r.htTargetPct, 0) / withHt.length) * 10) / 10
      : null;

    const withTd = activeRows.filter((r) => r.passCount !== null && r.totalCols > 0);
    const avgPassCount = withTd.length
      ? Math.round((withTd.reduce((a, r) => a + r.passCount, 0) / withTd.length) * 10) / 10
      : null;
    const avgRate = withTd.length
      ? Math.round((withTd.reduce((a, r) => a + (r.rate || 0), 0) / withTd.length) * 10) / 10
      : null;

    const withTgPos = activeRows.filter((r) => r.traGopPct !== null && r.traGopPct > 0);
    const withTgAll = activeRows.filter((r) => r.traGopPct !== null);
    const avgTraGop = withTgPos.length
      ? Math.round((withTgPos.reduce((a, r) => a + r.traGopPct, 0) / withTgPos.length) * 100) / 100
      : (withTgAll.length ? 0 : null);

    // Xác định khóa sắp xếp hiệu lực (auto -> ưu tiên DT QĐ -> Số ngành đạt -> Trả góp)
    const effectiveSortKey = sumState.sortKey === 'auto'
      ? (hasNv ? 'dtQd' : (hasTd ? 'passCount' : 'traGopPct'))
      : sumState.sortKey;

    const dir = sumState.sortDir === 'asc' ? 1 : -1;
    const numCompare = (va, vb) => {
      const aOk = va !== null && Number.isFinite(va);
      const bOk = vb !== null && Number.isFinite(vb);
      if (aOk && !bOk) return -1; // Luôn giữ dòng có dữ liệu lên trên dòng trống "—"
      if (!aOk && bOk) return 1;
      if (!aOk && !bOk) return 0;
      return dir * (va - vb);
    };

    const sorted = [...activeRows].sort((a, b) => {
      if (effectiveSortKey === 'name') {
        return dir * stripVn(a.name).localeCompare(stripVn(b.name));
      }
      if (effectiveSortKey === 'htPct') {
        const c = numCompare(a.htTargetPct, b.htTargetPct);
        if (c !== 0) return c;
      } else if (effectiveSortKey === 'passCount') {
        const c = numCompare(a.passCount, b.passCount);
        if (c !== 0) return c;
        const rC = numCompare(a.rate, b.rate);
        if (rC !== 0) return rC;
      } else if (effectiveSortKey === 'rate') {
        const c = numCompare(a.rate, b.rate);
        if (c !== 0) return c;
        const pC = numCompare(a.passCount, b.passCount);
        if (pC !== 0) return pC;
      } else if (effectiveSortKey === 'traGopPct') {
        const c = numCompare(a.traGopPct, b.traGopPct);
        if (c !== 0) return c;
      } else {
        const c = numCompare(a.dtQd, b.dtQd);
        if (c !== 0) return c;
      }
      // Tie-breakers ổn định
      if (a.dtQd !== null && b.dtQd !== null && a.dtQd !== b.dtQd) return b.dtQd - a.dtQd;
      if (a.passCount !== null && b.passCount !== null && a.passCount !== b.passCount) return b.passCount - a.passCount;
      if (a.traGopPct !== null && b.traGopPct !== null && a.traGopPct !== b.traGopPct) return b.traGopPct - a.traGopPct;
      return (a.rosterOrder - b.rosterOrder) || (a.origIdx - b.origIdx);
    });

    const rankedRows = sorted.map((r, idx) => ({ ...r, rank: idx + 1 }));

    return {
      hasAny: true,
      hasNv,
      hasTd,
      hasTg,
      hasRoster,
      onlyListed,
      storeCode: getStoreCode(),
      projInfo: (nvStats && nvStats.projInfo) || (tdnvRaw && tdnvRaw.projInfo) || null,
      nvCount: nvStats ? nvStats.totalStaff : 0,
      tdStaffCount: tdnvRows.length,
      totalContestCols,
      tgCount: tgStats ? tgStats.totalStaff : 0,
      rows: rankedRows,
      totalStaff: rankedRows.length,
      totalDt,
      storeProjPct,
      avgHtPct,
      avgPassCount,
      avgRate,
      avgTraGop
    };
  }

  // ---------------- DỰNG GIAO DIỆN BẢNG TỔNG HỢP ĐẦU TAB SỨC KHOẺ NHÂN VIÊN ----------------
  function render() {
    const host = document.getElementById('skStaffSummaryHost');
    if (!host) return;

    const model = buildCombinedStaffModel();
    if (!model.hasAny || !model.rows.length) {
      host.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }

    host.classList.add('is-visible');

    const effectiveSortKey = sumState.sortKey === 'auto'
      ? (model.hasNv ? 'dtQd' : (model.hasTd ? 'passCount' : 'traGopPct'))
      : sumState.sortKey;

    const sortIco = (k) => {
      if (effectiveSortKey !== k) return '<span class="sk-sum-sort-ico is-idle">⇅</span>';
      return `<span class="sk-sum-sort-ico is-active">${sumState.sortDir === 'asc' ? '▲' : '▼'}</span>`;
    };

    const q = stripVn(sumState.search || '').trim();
    const visibleRows = q
      ? model.rows.filter((r) => stripVn(`${r.code} ${r.name} ${r.role || ''}`).includes(q))
      : model.rows;

    const srcBadges = [
      `<span class="sk-sum-src-pill ${model.hasNv ? 'is-ok' : 'is-wait'}">${model.hasNv ? '✓' : '○'} DT QĐ${model.hasNv ? ` (${model.nvCount})` : ''}</span>`,
      `<span class="sk-sum-src-pill ${model.hasTd ? 'is-ok' : 'is-wait'}">${model.hasTd ? '✓' : '○'} Thi đua${model.hasTd ? ` (${model.totalContestCols} ngành)` : ''}</span>`,
      `<span class="sk-sum-src-pill ${model.hasTg ? 'is-ok' : 'is-wait'}">${model.hasTg ? '✓' : '○'} Trả góp${model.hasTg ? ` (${model.tgCount})` : ''}</span>`
    ].join('');

    const bodyHtml = visibleRows.map((it) => {
      const rankCls = it.rank === 1 ? 'is-top1' : (it.rank === 2 ? 'is-top2' : (it.rank === 3 ? 'is-top3' : ''));
      const rankTxt = it.rank === 1 ? '🥇 1' : (it.rank === 2 ? '🥈 2' : (it.rank === 3 ? '🥉 3' : `#${it.rank}`));
      const dtCls = it.dtQd !== null && it.dtQd < 0 ? 'sk-nv-neg' : (it.dtQd === 0 ? 'sk-td-gap-muted' : '');
      const htTone = getHtTone(it.htTargetPct);
      const rateTone = getRateTone(it.rate);
      const tgTone = getTraGopTone(it.traGopPct);
      const roleChipHtml = (model.hasRoster && !it.inRoster)
        ? '<span class="sk-nv-role-chip is-outside">Ngoài DS</span>'
        : '';

      return `
        <tr>
          <td class="sk-nv-td-rank"><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-td-col-name sk-sum-td-name">
            <div class="sk-td-prog-cell">
              <span class="sk-nv-rank-badge sk-nv-rank-mob ${rankCls}">${rankTxt}</span>
              <span class="sk-nv-meta-pills">
                ${it.code ? `<span class="sk-nv-code-pill">${esc(it.code)}</span>` : '<span class="sk-td-dot is-near"></span>'}
                ${roleChipHtml}
              </span>
              <span class="sk-td-prog-name">${esc(it.name)}</span>
            </div>
          </td>
          <td class="sk-td-num sk-sum-td-dt ${dtCls}">${fmtRev(it.dtQd)}</td>
          <td class="sk-td-num sk-sum-td-ht">
            ${it.htTargetPct !== null
              ? `<span class="sk-nv-ht-pill ${htTone}">${fmtPct1(it.htTargetPct)}</span>`
              : '<span class="sk-sum-muted">—</span>'}
          </td>
          <td class="sk-td-num sk-sum-td-dat">
            ${it.passCount !== null && it.totalCols > 0
              ? `<strong>${it.passCount}/${it.totalCols}</strong>`
              : '<span class="sk-sum-muted">—</span>'}
          </td>
          <td class="sk-td-num sk-sum-td-rate">
            ${it.rate !== null
              ? `<span class="sk-nv-ht-pill ${rateTone}">${fmtPct1(it.rate)}</span>`
              : '<span class="sk-sum-muted">—</span>'}
          </td>
          <td class="sk-td-num sk-sum-td-tg">
            ${it.traGopPct !== null
              ? `<span class="sk-nv-ht-pill ${tgTone}">${fmtPct2(it.traGopPct)}</span>`
              : '<span class="sk-sum-muted">—</span>'}
          </td>
        </tr>`;
    }).join('');

    const footHtVal = model.storeProjPct !== null ? model.storeProjPct : model.avgHtPct;
    const footHtTone = getHtTone(footHtVal);
    const footRateTone = getRateTone(model.avgRate);
    const footTgTone = getTraGopTone(model.avgTraGop);

    host.innerHTML = `
      <section class="sk-td-card sk-nv-card sk-sum-nv-card" id="skStaffSummaryCard">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">📊 TỔNG HỢP SỨC KHOẺ NHÂN VIÊN</h4>
            <div class="sk-td-sub sk-sum-sub">
              ${model.storeCode ? `<span>🏬 MÃ ST: ${esc(model.storeCode)}</span>` : ''}
              <span>👤 ${model.totalStaff} NV</span>
              <span class="sk-sum-src-group">${srcBadges}</span>
            </div>
          </div>
          <div class="sk-td-header-actions sk-sum-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skSumBtnExportPng">📸 Xuất ảnh Tổng hợp</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skSumBtnToggle">${sumState.collapsed ? '🔽 Mở bảng' : '🔼 Thu gọn'}</button>
          </div>
        </div>

        ${sumState.collapsed ? '' : `
        <div class="sk-td-toolbar sk-sum-toolbar">
          <div class="sk-sum-hint">💡 Bấm trực tiếp vào tiêu đề từng cột để sắp xếp Cao ↔ Thấp</div>
          <div class="sk-nv-toolbar-right">
            <input type="search" id="skSumSearchInput" class="sk-input sk-ta-search"
              value="${esc(sumState.search)}" placeholder="🔍 Tìm mã NV hoặc tên...">
            <select id="skSumSortSelect" class="sk-td-sort" aria-label="Sắp xếp bảng tổng hợp nhân viên">
              <option value="dtQd"${effectiveSortKey === 'dtQd' ? ' selected' : ''}>Sắp theo: DT Quy đổi</option>
              <option value="htPct"${effectiveSortKey === 'htPct' ? ' selected' : ''}>Sắp theo: % HT Dự kiến</option>
              <option value="passCount"${effectiveSortKey === 'passCount' ? ' selected' : ''}>Sắp theo: Số ngành đạt</option>
              <option value="rate"${effectiveSortKey === 'rate' ? ' selected' : ''}>Sắp theo: Tỷ lệ NH %</option>
              <option value="traGopPct"${effectiveSortKey === 'traGopPct' ? ' selected' : ''}>Sắp theo: Tỷ trọng trả góp</option>
              <option value="name"${effectiveSortKey === 'name' ? ' selected' : ''}>Sắp theo: Tên NV (A-Z)</option>
            </select>
          </div>
        </div>

        <div class="sk-td-table-scroll sk-sum-table-scroll">
          <table class="sk-td-table sk-nv-table sk-sum-table">
            <thead>
              <tr>
                <th class="sk-nv-th-rank"><span class="sk-th-desk">HẠNG</span><span class="sk-th-mob">#</span></th>
                <th class="sk-sum-th-sort sk-sum-th-name${effectiveSortKey === 'name' ? ' is-sorted' : ''}" data-sum-sort="name">
                  <span class="sk-th-desk">MÃ NV &amp; HỌ TÊN</span><span class="sk-th-mob">NHÂN VIÊN</span> ${sortIco('name')}
                </th>
                <th class="sk-td-num sk-sum-th-sort${effectiveSortKey === 'dtQd' ? ' is-sorted' : ''}" data-sum-sort="dtQd" title="Doanh thu quy đổi (Mục 1)">
                  <span class="sk-th-desk">DT QUY ĐỔI</span><span class="sk-th-mob">DT QĐ</span> ${sortIco('dtQd')}
                </th>
                <th class="sk-td-num sk-sum-th-sort${effectiveSortKey === 'htPct' ? ' is-sorted' : ''}" data-sum-sort="htPct" title="% Hoàn thành dự kiến DT QĐ (Mục 1)">
                  <span class="sk-th-desk">% HT DK</span><span class="sk-th-mob">% HT DK</span> ${sortIco('htPct')}
                </th>
                <th class="sk-td-num sk-sum-th-sort${effectiveSortKey === 'passCount' ? ' is-sorted' : ''}" data-sum-sort="passCount" title="Số ngành hàng đạt thi đua (Mục 2)">
                  <span class="sk-th-desk">ĐẠT (NGÀNH)</span><span class="sk-th-mob">ĐẠT</span> ${sortIco('passCount')}
                </th>
                <th class="sk-td-num sk-sum-th-sort${effectiveSortKey === 'rate' ? ' is-sorted' : ''}" data-sum-sort="rate" title="Tỷ lệ % số ngành hàng đạt (Mục 2)">
                  <span class="sk-th-desk">TỶ LỆ NH</span><span class="sk-th-mob">TỶ LỆ NH</span> ${sortIco('rate')}
                </th>
                <th class="sk-td-num sk-sum-th-sort${effectiveSortKey === 'traGopPct' ? ' is-sorted' : ''}" data-sum-sort="traGopPct" title="Tỷ trọng trả góp % (Mục 4)">
                  <span class="sk-th-desk">TỶ TRỌNG TRẢ GÓP</span><span class="sk-th-mob">TRẢ GÓP</span> ${sortIco('traGopPct')}
                </th>
              </tr>
            </thead>
            <tbody>
              ${bodyHtml || `<tr><td colspan="7" style="text-align:center;padding:22px;color:#64748b;">Không có nhân viên nào phù hợp từ khóa tìm kiếm.</td></tr>`}
            </tbody>
            ${!q && visibleRows.length > 0 ? `
            <tfoot>
              <tr class="sk-sum-foot-row">
                <td class="sk-nv-td-rank">Σ</td>
                <td class="sk-td-col-name sk-sum-td-name"><strong>TỔNG / TRUNG BÌNH (${model.totalStaff} NV)</strong></td>
                <td class="sk-td-num sk-sum-td-dt"><strong>${fmtRev(model.totalDt)}</strong></td>
                <td class="sk-td-num sk-sum-td-ht">
                  ${footHtVal !== null ? `<span class="sk-nv-ht-pill ${footHtTone}">${fmtPct1(footHtVal)}</span>` : '<span class="sk-sum-muted">—</span>'}
                </td>
                <td class="sk-td-num sk-sum-td-dat">
                  ${model.avgPassCount !== null ? `<strong>TB ${model.avgPassCount}/${model.totalContestCols}</strong>` : '<span class="sk-sum-muted">—</span>'}
                </td>
                <td class="sk-td-num sk-sum-td-rate">
                  ${model.avgRate !== null ? `<span class="sk-nv-ht-pill ${footRateTone}">TB ${fmtPct1(model.avgRate)}</span>` : '<span class="sk-sum-muted">—</span>'}
                </td>
                <td class="sk-td-num sk-sum-td-tg">
                  ${model.avgTraGop !== null ? `<span class="sk-nv-ht-pill ${footTgTone}">TB ${fmtPct2(model.avgTraGop)}</span>` : '<span class="sk-sum-muted">—</span>'}
                </td>
              </tr>
            </tfoot>` : ''}
          </table>
        </div>`}
      </section>`;

    host.querySelectorAll('[data-sum-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const nextKey = th.getAttribute('data-sum-sort') || 'dtQd';
        if (effectiveSortKey === nextKey) {
          sumState.sortKey = nextKey;
          sumState.sortDir = sumState.sortDir === 'desc' ? 'asc' : 'desc';
        } else {
          sumState.sortKey = nextKey;
          sumState.sortDir = nextKey === 'name' ? 'asc' : 'desc';
        }
        render();
      });
    });

    const sortSel = document.getElementById('skSumSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        const nextKey = sortSel.value || 'dtQd';
        sumState.sortKey = nextKey;
        sumState.sortDir = nextKey === 'name' ? 'asc' : 'desc';
        render();
      });
    }

    const searchInp = document.getElementById('skSumSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        sumState.search = searchInp.value || '';
        const caret = searchInp.selectionStart;
        render();
        const nextInp = document.getElementById('skSumSearchInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }

    const btnToggle = document.getElementById('skSumBtnToggle');
    if (btnToggle) {
      btnToggle.addEventListener('click', () => {
        sumState.collapsed = !sumState.collapsed;
        render();
      });
    }

    const btnPng = document.getElementById('skSumBtnExportPng');
    if (btnPng) btnPng.addEventListener('click', exportSummaryPng);
  }

  // ---------------- XUẤT ẢNH PNG TỔNG HỢP 2X SẮC NÉT (UTM AVO BOLD) ----------------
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

  function pillColors(tone) {
    if (tone === 'is-pass') return { bg: '#dcfce7', fg: '#15803d' };
    if (tone === 'is-near') return { bg: '#fef3c7', fg: '#b45309' };
    if (tone === 'is-miss') return { bg: '#fee2e2', fg: '#dc2626' };
    return { bg: '#f1f5f9', fg: '#94a3b8' };
  }

  async function exportSummaryPng() {
    const model = buildCombinedStaffModel();
    if (!model.hasAny || !model.rows.length) return;

    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        const sample = 'TỔNG HỢP SỨC KHOẺ NHÂN VIÊN · Nguyễn Diễm My · 65.32%';
        await Promise.all([
          document.fonts.load('700 13.5px "UTM Avo"', sample),
          document.fonts.load('700 15.5px "UTM Avo"', sample),
          document.fonts.load('700 20px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const rows = model.rows;
    const DPR = 2;
    const padX = 20;
    const tblPadL = 16;
    const tblPadR = 16;

    const mCanvas = document.createElement('canvas');
    const mctx = mCanvas.getContext('2d');
    const measureW = (txt, font) => {
      mctx.font = font;
      return Math.ceil(mctx.measureText(String(txt || '')).width);
    };

    const headFont = `700 13.5px ${FONT}`;
    const nameFont = `700 15.5px ${FONT}`;
    const numFont = `700 15.5px ${FONT}`;
    const codeFont = `700 13px ${FONT}`;
    const pillFont = `700 14px ${FONT}`;

    let maxCodeW = 0;
    let maxNameW = measureW('TỔNG / TRUNG BÌNH (20 NV)', nameFont);
    rows.forEach((it) => {
      if (it.code) maxCodeW = Math.max(maxCodeW, measureW(it.code, codeFont) + 14);
    });
    const uniformCodeW = Math.min(maxCodeW, 76);
    rows.forEach((it) => {
      let nw = 0;
      if (it.code) nw += Math.max(uniformCodeW, measureW(it.code, codeFont) + 14) + 8;
      nw += measureW(it.name, nameFont);
      if (nw > maxNameW) maxNameW = nw;
    });

    const colRankW = 48;
    const colNameW = Math.max(240, Math.min(360, maxNameW + 12));
    const colDtW = 104;
    const colHtW = 94;
    const colDatW = 108;
    const colRateW = 94;
    const colTgW = 128;
    const gap = 16;

    const tableW = tblPadL + colRankW + gap + colNameW + gap + colDtW + gap + colHtW + gap + colDatW + gap + colRateW + gap + colTgW + tblPadR;
    const W = Math.max(920, tableW + padX * 2);
    const innerW = W - padX * 2;
    const finalNameW = colNameW + Math.max(0, innerW - tableW);

    const bannerH = 82;
    const tableHeadH = 44;
    const rowH = 44;
    const footRowH = 46;
    const tblY = 18 + bannerH + 14;
    const tblH = tableHeadH + rows.length * rowH + footRowH;
    const H = tblY + tblH + 24;

    const canvas = document.createElement('canvas');
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    // Header gradient banner
    const grad = ctx.createLinearGradient(padX, 18, W - padX, 18 + bannerH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1d4ed8');
    grad.addColorStop(1, '#0284c7');
    rrect(ctx, padX, 18, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('📊 TỔNG HỢP SỨC KHOẺ NHÂN VIÊN', padX + 22, 18 + 35);

    const now = new Date();
    const pad2 = (n) => String(n).padStart(2, '0');
    const nowStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())} ${pad2(now.getDate())}/${pad2(now.getMonth() + 1)}/${now.getFullYear()}`;
    const subParts = [
      model.storeCode ? `MÃ ST: ${model.storeCode}` : '',
      `${model.totalStaff} NV`,
      model.hasNv ? `Tổng DT QĐ: ${fmtRev(model.totalDt)}` : '',
      model.hasTd ? `${model.totalContestCols} ngành thi đua` : '',
      model.hasTg && model.avgTraGop !== null ? `TB Trả góp: ${fmtPct2(model.avgTraGop)}` : '',
      `Cập nhật: ${nowStr}`
    ].filter(Boolean);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(subParts.join('  •  '), padX + 22, 18 + 62, innerW - 44);

    // Table container
    ctx.save();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(padX, tblY, innerW, tableHeadH);

    const xRankCenter = padX + tblPadL + colRankW / 2;
    const xName = padX + tblPadL + colRankW + gap;
    const xDtRight = xName + finalNameW + gap + colDtW;
    const xHtRight = xDtRight + gap + colHtW;
    const xDatRight = xHtRight + gap + colDatW;
    const xRateRight = xDatRight + gap + colRateW;
    const xTgRight = xRateRight + gap + colTgW;

    ctx.fillStyle = '#0f172a';
    ctx.font = headFont;
    ctx.textAlign = 'center';
    ctx.fillText('HẠNG', xRankCenter, tblY + 27);
    ctx.textAlign = 'left';
    ctx.fillText('MÃ NV & HỌ TÊN', xName, tblY + 27);
    ctx.textAlign = 'right';
    ctx.fillText('DT QUY ĐỔI', xDtRight, tblY + 27);
    ctx.fillText('% HT DK', xHtRight, tblY + 27);
    ctx.fillText('ĐẠT (NGÀNH)', xDatRight, tblY + 27);
    ctx.fillText('TỶ LỆ NH', xRateRight, tblY + 27);
    ctx.fillText('TRẢ GÓP %', xTgRight, tblY + 27);
    ctx.textAlign = 'left';

    const drawPill = (xRight, y, pillW, txt, tone) => {
      const col = pillColors(tone);
      const px = xRight - pillW;
      rrect(ctx, px, y + 9, pillW, 26, 13);
      ctx.fillStyle = col.bg;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = col.fg;
      ctx.font = pillFont;
      ctx.fillText(txt, px + pillW / 2, y + 27);
      ctx.textAlign = 'left';
    };

    rows.forEach((it, idx) => {
      const y = tblY + tableHeadH + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(padX, y, innerW, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(W - padX, y);
      ctx.stroke();

      ctx.fillStyle = idx < 3 ? '#b45309' : '#475569';
      ctx.font = numFont;
      ctx.textAlign = 'center';
      ctx.fillText(`#${it.rank}`, xRankCenter, y + 28);
      ctx.textAlign = 'left';

      let nx = xName;
      if (it.code) {
        ctx.font = codeFont;
        const cw = Math.max(uniformCodeW, Math.ceil(ctx.measureText(it.code).width) + 14);
        rrect(ctx, nx, y + 10, cw, 24, 6);
        ctx.fillStyle = '#eff6ff';
        ctx.fill();
        ctx.fillStyle = '#1d4ed8';
        ctx.textAlign = 'center';
        ctx.fillText(it.code, nx + cw / 2, y + 27);
        ctx.textAlign = 'left';
        nx += cw + 8;
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = nameFont;
      ctx.fillText(it.name, nx, y + 28, Math.max(100, (xName + finalNameW) - nx));

      ctx.textAlign = 'right';
      ctx.font = numFont;
      ctx.fillStyle = it.dtQd !== null && it.dtQd < 0 ? '#dc2626' : (it.dtQd === null ? '#94a3b8' : '#0f172a');
      ctx.fillText(fmtRev(it.dtQd), xDtRight, y + 28);

      if (it.htTargetPct !== null) drawPill(xHtRight, y, 86, fmtPct1(it.htTargetPct), getHtTone(it.htTargetPct));
      else {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('—', xHtRight - 10, y + 28);
      }

      ctx.textAlign = 'right';
      ctx.font = numFont;
      ctx.fillStyle = it.passCount !== null && it.totalCols > 0 ? '#0f172a' : '#94a3b8';
      ctx.fillText(it.passCount !== null && it.totalCols > 0 ? `${it.passCount}/${it.totalCols}` : '—', xDatRight, y + 28);

      if (it.rate !== null) drawPill(xRateRight, y, 86, fmtPct1(it.rate), getRateTone(it.rate));
      else {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('—', xRateRight - 10, y + 28);
      }

      if (it.traGopPct !== null) drawPill(xTgRight, y, 88, fmtPct2(it.traGopPct), getTraGopTone(it.traGopPct));
      else {
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('—', xTgRight - 10, y + 28);
      }
      ctx.textAlign = 'left';
    });

    // Footer summary row
    const fy = tblY + tableHeadH + rows.length * rowH;
    ctx.fillStyle = '#eff6ff';
    ctx.fillRect(padX, fy, innerW, footRowH);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, fy);
    ctx.lineTo(W - padX, fy);
    ctx.stroke();

    ctx.fillStyle = '#1e3a8a';
    ctx.font = numFont;
    ctx.textAlign = 'center';
    ctx.fillText('Σ', xRankCenter, fy + 29);
    ctx.textAlign = 'left';
    ctx.fillText(`TỔNG / TRUNG BÌNH (${model.totalStaff} NV)`, xName, fy + 29);

    ctx.textAlign = 'right';
    ctx.fillText(fmtRev(model.totalDt), xDtRight, fy + 29);

    const footHtVal = model.storeProjPct !== null ? model.storeProjPct : model.avgHtPct;
    if (footHtVal !== null) drawPill(xHtRight, fy + 1, 86, fmtPct1(footHtVal), getHtTone(footHtVal));

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1e3a8a';
    ctx.font = numFont;
    ctx.fillText(model.avgPassCount !== null ? `TB ${model.avgPassCount}/${model.totalContestCols}` : '—', xDatRight, fy + 29);

    if (model.avgRate !== null) drawPill(xRateRight, fy + 1, 86, fmtPct1(model.avgRate), getRateTone(model.avgRate));
    if (model.avgTraGop !== null) drawPill(xTgRight, fy + 1, 88, fmtPct2(model.avgTraGop), getTraGopTone(model.avgTraGop));

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Tổng Hợp Sức Khoẻ Nhân Viên${model.storeCode ? ` — ST ${model.storeCode}` : ''}`,
        fileName: 'tong-hop-suc-khoe-nhan-vien.png',
        dataUrl
      });
    }
  }

  window.SucKhoeTongHopNhanVienModule = {
    buildCombinedStaffModel,
    exportSummaryPng,
    render
  };
})();
