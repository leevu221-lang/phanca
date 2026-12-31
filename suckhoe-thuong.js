/* ==========================================================================
   MODULE PHỤ TRỢ: TNB - RULE TÍNH THƯỞNG THI ĐUA 2027 (LŨY KẾ SIÊU THỊ)
   (suckhoe-thuong.js)
   - Hiển thị bên Tab Sức Khoẻ Siêu Thị -> chế độ LŨY KẾ (ngay dưới BC Thi đua)
   - Tính hệ số ghi nhận từng ngành hàng theo Rule Thưởng Thi Đua 2027 (mặc định):
     • < 100%: giữ nguyên tỉ lệ % thực tế (VD: 86.3% -> 0.863) hoặc tùy chỉnh về 0
     • 100% – <110%: 1.0 | 110% – <120%: 1.1 | 120% – <130%: 1.2
     • 130% – <140%: 1.3 | 140% – <150%: 1.4 | >= 150%: 1.5 (kịch trần)
   - Có nút "⚙️ Cấu hình hệ số" cho phép chỉnh mốc %, giá trị hệ số, thêm/xóa bậc,
     chọn cách tính nhóm dưới mốc thấp nhất (thực tế hay 0), khôi phục mặc định
     và tự đồng bộ Cloud theo mã siêu thị
   - Tổng Tỉ Lệ Hoàn Thành All Nhóm Hàng Thi Đua / Tổng Nhóm Hàng Thi Đua
   - Hỗ trợ chuyển đổi nhanh tính theo % HT Dự kiến (mặc định) hoặc % HT Lũy kế
   - Gợi ý các ngành hàng sát mốc lên bậc hệ số kế tiếp để ưu tiên kéo điểm
   - Kèm bảng quy định Top 50% siêu thị có thưởng theo 5 kênh (ĐML 28, ĐMM 77,
     ĐMS 114, TGD 78, TZ 7 • Tổng Vùng 304 ST) và khung chia thưởng 60% / 30% / 10%
   - Xuất ảnh PNG 2x sắc nét (UTM Avo Bold) mở khung xem trước dán Zalo
   ========================================================================== */

(function () {
  'use strict';

  const SK_REWARD_PREF_PREFIX = 'PHANCA_SUCKHOE_REWARD2027_PREF_';

  const CHANNELS_2027 = [
    { id: 'DML', label: 'ĐML', top50: 28 },
    { id: 'DMM', label: 'ĐMM', top50: 77 },
    { id: 'DMS', label: 'ĐMS', top50: 114 },
    { id: 'TGD', label: 'TGD', top50: 78 },
    { id: 'TZ', label: 'TZ', top50: 7 }
  ];
  const REGION_TOTAL_TOP50 = 304;

  const SPLIT_RULES = [
    { id: 'team', label: 'Tập Thể Siêu Thị', pct: 60, icon: '🏪', tone: 'is-team' },
    { id: 'manager', label: 'Quản Lý', pct: 30, icon: '👔', tone: 'is-mgr' },
    { id: 'shift', label: 'All Trưởng Ca', pct: 10, icon: '⭐', tone: 'is-shift' }
  ];

  const RULE_CONFIG_SCHEMA_VERSION = 2;

  const DEFAULT_RULE_CONFIG = {
    schemaVersion: RULE_CONFIG_SCHEMA_VERSION,
    subMode: 'zero', // 'zero' (chỉ cộng hệ số từ 1.0 trở lên, dưới 100% = 0) | 'actual' (cộng cả % thực tế dưới 100%)
    tiers: [
      { minPct: 100, coeff: 1.0 },
      { minPct: 110, coeff: 1.1 },
      { minPct: 120, coeff: 1.2 },
      { minPct: 130, coeff: 1.3 },
      { minPct: 140, coeff: 1.4 },
      { minPct: 150, coeff: 1.5 }
    ],
    updatedAt: 0
  };

  const rwState = {
    mode: 'proj', // 'proj' (% HT Dự kiến) | 'cum' (% HT Lũy kế)
    filter: 'all', // 'all' | 'cap' | 'tier' | 'sub' | 'near_up'
    sortBy: 'default', // 'default' | 'rec_desc' | 'rec_asc' | 'near_up'
    selectedChannel: '',
    fundInput: '', // Quỹ thưởng dự kiến (triệu đồng)
    ruleConfig: cloneDefaultRuleConfig(),
    draftConfig: null,
    collapsed: false,
    ruleNoteOpen: false,
    loadedPrefStore: ''
  };

  function cloneDefaultRuleConfig() {
    return {
      schemaVersion: RULE_CONFIG_SCHEMA_VERSION,
      subMode: DEFAULT_RULE_CONFIG.subMode,
      tiers: DEFAULT_RULE_CONFIG.tiers.map((t) => ({ minPct: t.minPct, coeff: t.coeff })),
      updatedAt: 0
    };
  }

  function normalizeRuleConfig(raw) {
    if (!raw || typeof raw !== 'object') return cloneDefaultRuleConfig();
    const rawVer = Number(raw.schemaVersion) || 1;
    // Tự nâng cấp cấu hình cũ (< v2) sang chuẩn mới "chỉ cộng hệ số từ 1.0 trở lên" (subMode = 'zero')
    const subMode = (rawVer >= RULE_CONFIG_SCHEMA_VERSION && raw.subMode === 'actual') ? 'actual' : 'zero';
    const rawTiers = Array.isArray(raw.tiers) ? raw.tiers : [];
    const byMin = new Map();
    rawTiers.forEach((t) => {
      if (!t || typeof t !== 'object') return;
      const minPct = Math.round(Number(t.minPct) * 10) / 10;
      const coeff = Math.round(Number(t.coeff) * 1000) / 1000;
      if (!Number.isFinite(minPct) || minPct <= 0 || minPct > 1000) return;
      if (!Number.isFinite(coeff) || coeff < 0 || coeff > 20) return;
      byMin.set(minPct, { minPct, coeff });
    });
    const tiers = Array.from(byMin.values()).sort((a, b) => a.minPct - b.minPct);
    if (!tiers.length) return cloneDefaultRuleConfig();
    return {
      schemaVersion: RULE_CONFIG_SCHEMA_VERSION,
      subMode,
      tiers,
      updatedAt: Number(raw.updatedAt) || 0
    };
  }

  function isCustomRuleConfig(cfg) {
    const norm = normalizeRuleConfig(cfg);
    if (norm.subMode !== DEFAULT_RULE_CONFIG.subMode) return true;
    if (norm.tiers.length !== DEFAULT_RULE_CONFIG.tiers.length) return true;
    for (let i = 0; i < norm.tiers.length; i++) {
      if (Math.abs(norm.tiers[i].minPct - DEFAULT_RULE_CONFIG.tiers[i].minPct) > 0.001) return true;
      if (Math.abs(norm.tiers[i].coeff - DEFAULT_RULE_CONFIG.tiers[i].coeff) > 0.001) return true;
    }
    return false;
  }

  function getActiveRuleConfig() {
    return normalizeRuleConfig(rwState.ruleConfig);
  }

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
      .toUpperCase();
  }

  function showToastMsg(msg, type = 'info') {
    if (window.SucKhoeModule && typeof window.SucKhoeModule.showToast === 'function') {
      window.SucKhoeModule.showToast(msg, type);
    } else if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  function getStoreState() {
    if (window.SucKhoeModule && typeof window.SucKhoeModule.getState === 'function') {
      return window.SucKhoeModule.getState() || {};
    }
    return {};
  }

  function loadStorePref(storeCode) {
    const code = String(storeCode || '').trim();
    if (!code || rwState.loadedPrefStore === code) return;
    rwState.loadedPrefStore = code;
    try {
      const raw = localStorage.getItem(`${SK_REWARD_PREF_PREFIX}${code}`);
      if (!raw) return;
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') {
        if (typeof obj.selectedChannel === 'string') rwState.selectedChannel = obj.selectedChannel;
        if (typeof obj.fundInput === 'string') rwState.fundInput = obj.fundInput;
        if (obj.ruleConfig && Number(obj.ruleConfig.updatedAt) > 0 && (!rwState.ruleConfig || !rwState.ruleConfig.updatedAt)) {
          rwState.ruleConfig = normalizeRuleConfig(obj.ruleConfig);
        }
      }
    } catch (e) { }
  }

  function saveStorePref(storeCode) {
    const code = String(storeCode || '').trim();
    if (!code) return;
    try {
      localStorage.setItem(`${SK_REWARD_PREF_PREFIX}${code}`, JSON.stringify({
        selectedChannel: rwState.selectedChannel || '',
        fundInput: rwState.fundInput || '',
        ruleConfig: getActiveRuleConfig()
      }));
    } catch (e) { }
  }

  function detectChannelFromPath(storePath) {
    const norm = stripVn(storePath || '');
    if (!norm) return '';
    if (/\bDML\b|DML_/.test(norm)) return 'DML';
    if (/\bDMM\b|DMM_/.test(norm)) return 'DMM';
    if (/\bDMS\b|DMS_/.test(norm)) return 'DMS';
    if (/\bTGD\b|TGD_|TGDD/.test(norm)) return 'TGD';
    if (/\bTZ\b|TZ_|TOPZONE/.test(norm)) return 'TZ';
    return '';
  }

  function fmtVal(val, unit) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    const n = Number(val);
    if (unit === 'SL') return Math.round(n).toLocaleString('en-US');
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtPct1(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    const n = Math.round(Number(val) * 10) / 10;
    return `${n.toFixed(1)}%`;
  }

  function fmtPct2(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    const n = Math.round(Number(val) * 100) / 100;
    return `${n.toFixed(2)}%`;
  }

  function fmtPctClean(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    const n = Math.round(Number(val) * 10) / 10;
    return Number.isInteger(n) ? `${n}%` : `${n.toFixed(1)}%`;
  }

  function fmtCoeffShort(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    const n = Math.round(Number(val) * 1000) / 1000;
    const s = n.toFixed(2);
    return s.endsWith('0') ? n.toFixed(1) : s;
  }

  function fmtCoeff(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
    return Number(val).toFixed(3).replace(/0$/, '');
  }

  function fmtMoneyMillion(mVal) {
    if (!Number.isFinite(mVal) || mVal <= 0) return null;
    const vnd = Math.round(mVal * 1000000);
    const mStr = (Math.round(mVal * 100) / 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
    return {
      tr: `${mStr} tr`,
      vnd: `${vnd.toLocaleString('vi-VN')} đ`
    };
  }

  function toneForTierIndex(idx, totalTiers) {
    if (idx === totalTiers - 1) return 'is-t15';
    const ratio = totalTiers > 1 ? idx / (totalTiers - 1) : 1;
    if (ratio >= 0.6) return 'is-t13';
    return 'is-t10';
  }

  // ---------------- CÔNG THỨC HỆ SỐ GHI NHẬN TNB 2027 (HỖ TRỢ CẤU HÌNH ĐỘNG) ----------------
  function calcTierInfo(rawPct, ruleConfig) {
    const cfg = normalizeRuleConfig(ruleConfig || rwState.ruleConfig);
    const tiers = cfg.tiers;
    const firstTier = tiers[0];
    const topTier = tiers[tiers.length - 1];

    if (rawPct === null || rawPct === undefined || !Number.isFinite(Number(rawPct))) {
      return {
        pct: null,
        tierId: 'none',
        tierIdx: -1,
        tierLabel: 'Chưa có %',
        tierBadge: '—',
        tone: 'is-none',
        recognized: 0,
        recognizedPct: 0,
        isCapped: false,
        isTiered: false,
        nextTargetPct: firstTier.minPct,
        nextCoeff: firstTier.coeff,
        deltaPctToNext: null,
        gainCoeffAtNext: null
      };
    }

    const pct = Math.max(0, Number(rawPct));

    // Kịch trần: đạt từ mốc cao nhất trở lên
    if (pct >= topTier.minPct) {
      return {
        pct,
        tierId: `tier_${tiers.length - 1}`,
        tierIdx: tiers.length - 1,
        tierLabel: `≥ ${fmtPctClean(topTier.minPct)} (Tối đa)`,
        tierBadge: fmtCoeffShort(topTier.coeff),
        tone: 'is-t15',
        recognized: topTier.coeff,
        recognizedPct: Math.round(topTier.coeff * 1000) / 10,
        isCapped: true,
        isTiered: true,
        nextTargetPct: null,
        nextCoeff: null,
        deltaPctToNext: null,
        gainCoeffAtNext: 0
      };
    }

    // Các bậc ở giữa: tiers[k].minPct <= pct < tiers[k+1].minPct
    if (pct >= firstTier.minPct) {
      let matchedIdx = 0;
      for (let i = tiers.length - 2; i >= 0; i--) {
        if (pct >= tiers[i].minPct) {
          matchedIdx = i;
          break;
        }
      }
      const cur = tiers[matchedIdx];
      const nxt = tiers[matchedIdx + 1];
      const deltaPct = Math.max(0.1, Math.round((nxt.minPct - pct) * 10) / 10);
      const gainCoeff = Math.round((nxt.coeff - cur.coeff) * 1000) / 1000;
      return {
        pct,
        tierId: `tier_${matchedIdx}`,
        tierIdx: matchedIdx,
        tierLabel: `${fmtPctClean(cur.minPct)}–${fmtPctClean(nxt.minPct)}`,
        tierBadge: fmtCoeffShort(cur.coeff),
        tone: toneForTierIndex(matchedIdx, tiers.length),
        recognized: cur.coeff,
        recognizedPct: Math.round(cur.coeff * 1000) / 10,
        isCapped: false,
        isTiered: true,
        nextTargetPct: nxt.minPct,
        nextCoeff: nxt.coeff,
        deltaPctToNext: deltaPct,
        gainCoeffAtNext: gainCoeff
      };
    }

    // Dưới mốc thấp nhất (mặc định < 100%)
    const isZeroSub = cfg.subMode === 'zero';
    const recognized = isZeroSub ? 0 : Math.round((pct / 100) * 10000) / 10000;
    const recognizedPct = isZeroSub ? 0 : Math.round(pct * 10) / 10;
    const deltaPct = Math.max(0.1, Math.round((firstTier.minPct - pct) * 10) / 10);
    const gainCoeff = Math.round((firstTier.coeff - recognized) * 1000) / 1000;
    return {
      pct,
      tierId: 'sub',
      tierIdx: -1,
      tierLabel: isZeroSub ? `< ${fmtPctClean(firstTier.minPct)} (= 0)` : `Thực tế (<${fmtPctClean(firstTier.minPct)})`,
      tierBadge: isZeroSub ? '0' : `${pct.toFixed(1)}%`,
      tone: pct >= firstTier.minPct * 0.8 ? 'is-sub-near' : 'is-sub-miss',
      recognized,
      recognizedPct,
      isCapped: false,
      isTiered: false,
      nextTargetPct: firstTier.minPct,
      nextCoeff: firstTier.coeff,
      deltaPctToNext: deltaPct,
      gainCoeffAtNext: gainCoeff
    };
  }

  function computeRewardRuleStats(contest, mode = 'proj', ruleConfig) {
    const cfg = normalizeRuleConfig(ruleConfig || rwState.ruleConfig);
    const tiers = cfg.tiers;
    const topTier = tiers[tiers.length - 1];
    const firstTier = tiers[0];
    const rawItems = (contest && Array.isArray(contest.items)) ? contest.items : [];

    const tierCounts = { sub: 0 };
    tiers.forEach((_, idx) => { tierCounts[`tier_${idx}`] = 0; });

    const items = rawItems.map((it, idx) => {
      const cumVal = (it.cumPct !== null && Number.isFinite(Number(it.cumPct)))
        ? Number(it.cumPct)
        : ((it.actual !== null && it.target !== null && Number(it.target) > 0)
          ? Math.round(((Number(it.actual) / Number(it.target)) * 100) * 10) / 10
          : null);
      const projVal = (it.projPct !== null && Number.isFinite(Number(it.projPct)))
        ? Number(it.projPct)
        : cumVal;
      const usedPct = mode === 'cum' ? cumVal : projVal;
      const tier = calcTierInfo(usedPct, cfg);
      if (tierCounts[tier.tierId] !== undefined) tierCounts[tier.tierId]++;

      let needUnitToNext = null;
      if (tier.nextTargetPct !== null && it.target !== null && Number(it.target) > 0 && usedPct !== null) {
        if (mode === 'cum' && it.actual !== null) {
          const targetAtNext = (Number(it.target) * tier.nextTargetPct) / 100;
          needUnitToNext = Math.max(0, targetAtNext - Number(it.actual));
        } else if (usedPct > 0 && it.actual !== null) {
          const ratio = tier.deltaPctToNext / usedPct;
          needUnitToNext = Math.max(0, Number(it.actual) * ratio);
        }
      }

      return {
        ...it,
        origIdx: idx,
        usedPct,
        cumVal,
        projVal,
        tier,
        needUnitToNext
      };
    });

    const total = items.length;
    const validPctItems = items.filter((i) => i.usedPct !== null);
    const eligibleSum = items.reduce((s, i) => {
      const rec = i.tier.recognized || 0;
      if (cfg.subMode === 'zero' && rec < 1.0) return s;
      return s + rec;
    }, 0);
    const sumRecognized = Math.round(eligibleSum * 10000) / 10000;
    const sumRecognizedPct = Math.round(sumRecognized * 10000) / 100;
    const avgRecognized = total > 0 ? Math.round((sumRecognized / total) * 10000) / 10000 : 0;
    const avgRecognizedPct = total > 0 ? Math.round((avgRecognized * 100) * 100) / 100 : 0;

    const rawAvgPct = validPctItems.length > 0
      ? Math.round((validPctItems.reduce((s, i) => s + i.usedPct, 0) / validPctItems.length) * 100) / 100
      : 0;
    const capDiffPct = Math.round((avgRecognizedPct - rawAvgPct) * 100) / 100;

    const tieredCount = items.filter((i) => i.tier.isTiered).length;
    const cappedCount = items.filter((i) => i.tier.isCapped).length;
    const subCount = tierCounts.sub || 0;

    const quickWins = items
      .filter((i) => i.tier.deltaPctToNext !== null && i.tier.deltaPctToNext > 0 && i.tier.deltaPctToNext <= 12)
      .sort((a, b) => (a.tier.deltaPctToNext - b.tier.deltaPctToNext) || (b.tier.gainCoeffAtNext - a.tier.gainCoeffAtNext));

    return {
      mode,
      ruleConfig: cfg,
      firstMinPct: firstTier.minPct,
      topMinPct: topTier.minPct,
      topCoeff: topTier.coeff,
      minCoeff: firstTier.coeff,
      total,
      items,
      tierCounts,
      tieredCount,
      cappedCount,
      subCount,
      sumRecognized,
      sumRecognizedPct,
      avgRecognized,
      avgRecognizedPct,
      rawAvgPct,
      capDiffPct,
      quickWins
    };
  }

  function getFilteredRows(stats) {
    let list = [...stats.items];
    if (rwState.filter === 'cap') list = list.filter((i) => i.tier.isCapped);
    else if (rwState.filter === 'tier') list = list.filter((i) => i.tier.isTiered && !i.tier.isCapped);
    else if (rwState.filter === 'sub') list = list.filter((i) => !i.tier.isTiered);
    else if (rwState.filter === 'near_up') list = list.filter((i) => i.tier.deltaPctToNext !== null && i.tier.deltaPctToNext <= 10);

    if (rwState.sortBy === 'rec_desc') {
      list.sort((a, b) => (b.tier.recognized - a.tier.recognized) || ((b.usedPct || 0) - (a.usedPct || 0)));
    } else if (rwState.sortBy === 'rec_asc') {
      list.sort((a, b) => (a.tier.recognized - b.tier.recognized) || ((a.usedPct || 0) - (b.usedPct || 0)));
    } else if (rwState.sortBy === 'near_up') {
      list.sort((a, b) => (a.tier.deltaPctToNext ?? 9999) - (b.tier.deltaPctToNext ?? 9999));
    }
    return list;
  }

  function parseFundMillion(raw) {
    const s = String(raw || '').replace(/,/g, '.').replace(/[^\d.]/g, '');
    if (!s) return null;
    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n >= 100000 ? (n / 1000000) : n;
  }

  // ---------------- MODAL CẤU HÌNH HỆ SỐ GHI NHẬN ----------------
  function ensureConfigModalElement() {
    let modal = document.getElementById('skRewardConfigModal');
    if (modal) return modal;
    if (!document.body) return null;
    modal = document.createElement('div');
    modal.id = 'skRewardConfigModal';
    modal.className = 'sk-modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'skRwCfgTitle');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="sk-modal-card sk-rw-cfg-modal-card">
        <div class="sk-modal-head">
          <h3 id="skRwCfgTitle">⚙️ Cấu Hình Hệ Số Ghi Nhận (Rule Thi Đua)</h3>
          <button type="button" class="sk-modal-close" id="skRwCfgBtnClose" aria-label="Đóng">&times;</button>
        </div>
        <div class="sk-modal-body" id="skRwCfgBody"></div>
        <div class="sk-modal-foot sk-rw-cfg-foot">
          <button type="button" class="sk-btn" id="skRwCfgBtnReset">↺ Khôi phục mặc định 2027</button>
          <div class="sk-rw-cfg-foot-right">
            <button type="button" class="sk-btn" id="skRwCfgBtnCancel">Hủy</button>
            <button type="button" class="sk-btn sk-btn-primary" id="skRwCfgBtnSave">💾 Lưu &amp; Áp dụng</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeConfigModal();
    });
    const btnClose = modal.querySelector('#skRwCfgBtnClose');
    const btnCancel = modal.querySelector('#skRwCfgBtnCancel');
    const btnReset = modal.querySelector('#skRwCfgBtnReset');
    const btnSave = modal.querySelector('#skRwCfgBtnSave');
    if (btnClose) btnClose.addEventListener('click', closeConfigModal);
    if (btnCancel) btnCancel.addEventListener('click', closeConfigModal);
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        rwState.draftConfig = cloneDefaultRuleConfig();
        renderConfigModalBody();
      });
    }
    if (btnSave) btnSave.addEventListener('click', saveConfigModal);
    return modal;
  }

  function renderConfigModalBody() {
    const body = document.getElementById('skRwCfgBody');
    if (!body || !rwState.draftConfig) return;

    const draft = rwState.draftConfig;
    const sortedPreview = [...draft.tiers].sort((a, b) => (Number(a.minPct) || 0) - (Number(b.minPct) || 0));
    const firstMin = sortedPreview.length && Number.isFinite(Number(sortedPreview[0].minPct))
      ? Number(sortedPreview[0].minPct)
      : 100;

    const rowsHtml = draft.tiers.map((t, idx) => {
      const nextT = draft.tiers[idx + 1];
      const upperTxt = nextT && Number.isFinite(Number(nextT.minPct))
        ? `< ${fmtPctClean(Number(nextT.minPct))}`
        : 'Trở lên (Kịch trần)';
      return `
        <tr data-rw-draft-row="${idx}">
          <td class="sk-rw-cfg-td-idx">${idx + 1}</td>
          <td>
            <div class="sk-rw-cfg-inp-unit">
              <input type="number" step="0.5" min="1" max="1000" class="sk-input sk-rw-cfg-inp" data-rw-field="minPct" data-rw-idx="${idx}" value="${esc(t.minPct)}">
              <span>%</span>
            </div>
          </td>
          <td class="sk-rw-cfg-td-range">${esc(upperTxt)}</td>
          <td>
            <input type="number" step="0.05" min="0" max="20" class="sk-input sk-rw-cfg-inp is-coeff" data-rw-field="coeff" data-rw-idx="${idx}" value="${esc(t.coeff)}">
          </td>
          <td class="sk-rw-cfg-td-del">
            <button type="button" class="sk-rw-cfg-del-btn" data-rw-del="${idx}" title="Xóa bậc này"${draft.tiers.length <= 1 ? ' disabled' : ''}>✕</button>
          </td>
        </tr>`;
    }).join('');

    body.innerHTML = `
      <div class="sk-rw-cfg-section">
        <div class="sk-rw-cfg-lbl">1. Cách ghi nhận nhóm hàng dưới mốc thấp nhất (&lt; ${esc(fmtPctClean(firstMin))}):</div>
        <div class="sk-rw-cfg-submode">
          <label class="sk-rw-cfg-radio${draft.subMode === 'zero' ? ' is-active' : ''}">
            <input type="radio" name="skRwSubMode" value="zero"${draft.subMode === 'zero' ? ' checked' : ''}>
            <span><strong>Chỉ cộng hệ số từ 1.0 trở lên</strong> <small>(Mặc định — ngành dưới ${esc(fmtPctClean(firstMin))} tính bằng 0)</small></span>
          </label>
          <label class="sk-rw-cfg-radio${draft.subMode === 'actual' ? ' is-active' : ''}">
            <input type="radio" name="skRwSubMode" value="actual"${draft.subMode === 'actual' ? ' checked' : ''}>
            <span><strong>Cộng cả % thực tế nhóm dưới ${esc(fmtPctClean(firstMin))}</strong> <small>(VD: 86.3% → ghi nhận 0.863)</small></span>
          </label>
        </div>
      </div>

      <div class="sk-rw-cfg-section">
        <div class="sk-rw-cfg-head-row">
          <div class="sk-rw-cfg-lbl">2. Các bậc hệ số ghi nhận (khi đạt từ mốc % trở lên):</div>
          <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skRwCfgBtnAddTier">➕ Thêm bậc hệ số</button>
        </div>
        <div class="sk-rw-cfg-table-wrap">
          <table class="sk-rw-cfg-table">
            <thead>
              <tr>
                <th style="width:42px;text-align:center;">Bậc</th>
                <th>Mốc từ (%)</th>
                <th>Phạm vi áp dụng</th>
                <th>Hệ số ghi nhận</th>
                <th style="width:44px;text-align:center;">Xóa</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <p class="sk-rw-cfg-tip">💡 Khi bấm <strong>Lưu &amp; Áp dụng</strong>, hệ thống tự sắp xếp các bậc từ thấp đến cao, tính lại ngay toàn bộ bảng Rule Thưởng và đồng bộ cho tất cả thiết bị của siêu thị.</p>
      </div>`;

    body.querySelectorAll('input[name="skRwSubMode"]').forEach((rad) => {
      rad.addEventListener('change', () => {
        draft.subMode = rad.value === 'zero' ? 'zero' : 'actual';
        renderConfigModalBody();
      });
    });

    body.querySelectorAll('[data-rw-field]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const idx = Number(inp.getAttribute('data-rw-idx'));
        const field = inp.getAttribute('data-rw-field');
        if (!Number.isInteger(idx) || !draft.tiers[idx]) return;
        const val = inp.value;
        draft.tiers[idx][field] = val === '' ? '' : Number(val);
        // Cập nhật nhãn phạm vi dòng trước đó ngay lập tức mà không mất focus
        if (field === 'minPct' && idx > 0) {
          const prevRange = body.querySelector(`tr[data-rw-draft-row="${idx - 1}"] .sk-rw-cfg-td-range`);
          const num = Number(val);
          if (prevRange) prevRange.textContent = Number.isFinite(num) && num > 0 ? `< ${fmtPctClean(num)}` : '—';
        }
      });
    });

    body.querySelectorAll('[data-rw-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (draft.tiers.length <= 1) return;
        const idx = Number(btn.getAttribute('data-rw-del'));
        if (Number.isInteger(idx)) {
          draft.tiers.splice(idx, 1);
          renderConfigModalBody();
        }
      });
    });

    const btnAdd = document.getElementById('skRwCfgBtnAddTier');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        const last = draft.tiers[draft.tiers.length - 1] || { minPct: 100, coeff: 1.0 };
        const nextMin = Math.round(((Number(last.minPct) || 100) + 10) * 10) / 10;
        const nextCoeff = Math.round(((Number(last.coeff) || 1.0) + 0.1) * 100) / 100;
        draft.tiers.push({ minPct: nextMin, coeff: nextCoeff });
        renderConfigModalBody();
      });
    }
  }

  function openConfigModal() {
    const modal = ensureConfigModalElement();
    if (!modal) return;
    const active = getActiveRuleConfig();
    rwState.draftConfig = {
      subMode: active.subMode,
      tiers: active.tiers.map((t) => ({ minPct: t.minPct, coeff: t.coeff })),
      updatedAt: active.updatedAt
    };
    renderConfigModalBody();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function closeConfigModal() {
    const modal = document.getElementById('skRewardConfigModal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  async function saveConfigModal() {
    if (!rwState.draftConfig) return;
    const validRaw = rwState.draftConfig.tiers.filter((t) => (
      t && Number.isFinite(Number(t.minPct)) && Number(t.minPct) > 0 &&
      Number.isFinite(Number(t.coeff)) && Number(t.coeff) >= 0
    ));
    if (!validRaw.length) {
      showToastMsg('Vui lòng nhập ít nhất 1 bậc hệ số hợp lệ (Mốc % > 0 và Hệ số ≥ 0).', 'error');
      return;
    }

    rwState.ruleConfig = normalizeRuleConfig({
      schemaVersion: RULE_CONFIG_SCHEMA_VERSION,
      subMode: rwState.draftConfig.subMode,
      tiers: validRaw,
      updatedAt: Date.now()
    });
    const st = getStoreState();
    saveStorePref(st.storeCode || '');
    closeConfigModal();
    render();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      await window.SucKhoeModule.syncNow(['rewardRuleConfig']);
    }
    showToastMsg(`Đã lưu cấu hình ${rwState.ruleConfig.tiers.length} bậc hệ số ghi nhận & đồng bộ!`, 'success');
  }

  // ---------------- DỰNG GIAO DIỆN BẢNG RULE THƯỞNG THI ĐUA 2027 ----------------
  function render() {
    const host = document.getElementById('skRewardRuleHost');
    if (!host) return;

    const st = getStoreState();
    const isRealtime = st.storePeriod === 'realtime';
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const cumContest = (tdMod && typeof tdMod.getContest === 'function')
      ? tdMod.getContest('cumulative')
      : null;

    if (isRealtime || !cumContest || !Array.isArray(cumContest.items) || !cumContest.items.length) {
      host.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }

    const storeCode = st.storeCode || '';
    loadStorePref(storeCode);
    const autoChannel = detectChannelFromPath(cumContest.storePath || '');
    const activeChannelId = rwState.selectedChannel || autoChannel || 'DML';
    const activeChannel = CHANNELS_2027.find((c) => c.id === activeChannelId) || CHANNELS_2027[0];

    host.classList.add('is-visible');

    const cfg = getActiveRuleConfig();
    const isCustom = isCustomRuleConfig(cfg);
    const stats = computeRewardRuleStats(cumContest, rwState.mode, cfg);
    const rows = getFilteredRows(stats);
    const avgTone = cfg.subMode === 'zero'
      ? (stats.avgRecognizedPct >= 75 ? 'is-pass' : (stats.avgRecognizedPct >= 50 ? 'is-near' : 'is-miss'))
      : (stats.avgRecognizedPct >= 100 ? 'is-pass' : (stats.avgRecognizedPct >= 85 ? 'is-near' : 'is-miss'));
    const sumCleanStr = String(Math.round(stats.sumRecognized * 100) / 100);
    const fundMillion = parseFundMillion(rwState.fundInput);

    // Dải tra cứu bậc hệ số động (từ cao xuống thấp + bậc < mốc thấp nhất)
    const tiersDesc = cfg.tiers.map((t, idx) => ({ t, idx })).reverse();
    const scaleItems = tiersDesc.map(({ t, idx }) => {
      const isTop = idx === cfg.tiers.length - 1;
      const nxt = cfg.tiers[idx + 1];
      const lbl = isTop ? `≥ ${fmtPctClean(t.minPct)}` : `${fmtPctClean(t.minPct)}–${fmtPctClean(nxt.minPct)}`;
      const tone = toneForTierIndex(idx, cfg.tiers.length);
      const cnt = stats.tierCounts[`tier_${idx}`] || 0;
      return `
        <div class="sk-rw-scale-chip ${tone}${cnt > 0 ? ' has-items' : ''}">
          <span class="sk-rw-scale-rng">${esc(lbl)}</span>
          <strong class="sk-rw-scale-val">${esc(fmtCoeffShort(t.coeff))}</strong>
          <span class="sk-rw-scale-cnt">${cnt} NH</span>
        </div>`;
    });
    scaleItems.push(`
      <div class="sk-rw-scale-chip is-sub${stats.subCount > 0 ? ' has-items' : ''}">
        <span class="sk-rw-scale-rng">&lt; ${esc(fmtPctClean(stats.firstMinPct))}</span>
        <strong class="sk-rw-scale-val">${cfg.subMode === 'zero' ? '0' : 'Thực tế'}</strong>
        <span class="sk-rw-scale-cnt">${stats.subCount} NH</span>
      </div>`);
    const tierScaleHtml = scaleItems.join('');

    const quickWinHtml = stats.quickWins.length
      ? `<div class="sk-rw-quickwin">
          <span class="sk-rw-qw-ico">⚡</span>
          <div class="sk-rw-qw-body">
            <strong>Ưu tiên kéo để tăng hệ số nhanh nhất (${stats.quickWins.length} NH sát mốc):</strong>
            ${stats.quickWins.slice(0, 4).map((it) => {
              const nextTag = !it.tier.isTiered
                ? `chạm <strong>${fmtCoeffShort(it.tier.nextCoeff)}</strong>`
                : `lên bậc <strong>${fmtCoeffShort(it.tier.nextCoeff)}</strong>`;
              const avgBoost = stats.total > 0 ? ((it.tier.gainCoeffAtNext / stats.total) * 100).toFixed(2) : '0';
              return `<span class="sk-rw-qw-item">${it.star ? '★ ' : ''}${esc(it.name)} (<em>${fmtPct1(it.usedPct)}</em> → thiếu <strong>+${it.tier.deltaPctToNext.toFixed(1)}%</strong> để ${nextTag}, +${avgBoost}% điểm TB)</span>`;
            }).join(' • ')}
          </div>
        </div>`
      : '';

    const rowsHtml = rows.map((it, idx) => {
      const t = it.tier;
      const pctStr = fmtPct1(it.usedPct);
      const recScoreStr = t.isTiered ? fmtCoeffShort(t.recognized) : (cfg.subMode === 'zero' ? '0' : t.recognized.toFixed(3));
      const recPctStr = `${t.recognizedPct.toFixed(1)}%`;

      let nextHtml = `<span class="sk-rw-next-cap">✓ Kịch trần ${esc(fmtCoeffShort(stats.topCoeff))}</span>`;
      if (t.nextTargetPct !== null && t.deltaPctToNext !== null) {
        const isHot = t.deltaPctToNext <= 8;
        const needExtra = (it.needUnitToNext !== null && it.needUnitToNext > 0)
          ? ` (~+${it.unit === 'SL' ? Math.ceil(it.needUnitToNext) : it.needUnitToNext.toFixed(1)} ${it.unit === 'SL' ? 'SP' : 'tr'})`
          : '';
        nextHtml = `<span class="sk-rw-next-chip${isHot ? ' is-hot' : ''}">+${t.deltaPctToNext.toFixed(1)}% → <strong>${esc(fmtCoeffShort(t.nextCoeff))}</strong>${esc(needExtra)}</span>`;
      }

      return `
        <tr class="${t.isCapped ? 'is-rw-cap-row' : ''}">
          <td class="sk-td-stt-col">${idx + 1}</td>
          <td class="sk-td-col-name">
            <div class="sk-td-prog-cell">
              ${it.star ? '<span class="sk-td-star" title="Trọng điểm">★</span>' : `<span class="sk-td-dot ${t.isTiered ? 'is-pass' : (t.pct >= stats.firstMinPct * 0.8 ? 'is-near' : 'is-miss')}"></span>`}
              <span class="sk-td-prog-name">${esc(it.name)}</span>
              <span class="sk-td-unit-tag${it.unit === 'SL' ? ' is-sl' : ''}">${esc(it.unit)}</span>
            </div>
          </td>
          <td class="sk-td-num sk-rw-td-th">${fmtVal(it.actual, it.unit)} / ${fmtVal(it.target, it.unit)}</td>
          <td class="sk-td-num sk-rw-td-pct"><strong>${pctStr}</strong></td>
          <td class="sk-td-num sk-rw-td-tier"><span class="sk-rw-tier-pill ${t.tone}">${esc(t.tierLabel)}</span></td>
          <td class="sk-td-num sk-rw-td-rec">
            <span class="sk-rw-rec-val ${t.tone}">${recScoreStr}</span>
            <span class="sk-rw-rec-sub">(${recPctStr})</span>
          </td>
          <td class="sk-td-num sk-rw-td-next">${nextHtml}</td>
        </tr>`;
    }).join('');

    const splitCardsHtml = SPLIT_RULES.map((sp) => {
      const money = fundMillion !== null ? fmtMoneyMillion((fundMillion * sp.pct) / 100) : null;
      return `
        <div class="sk-rw-split-box ${sp.tone}">
          <div class="sk-rw-split-top">
            <span class="sk-rw-split-lbl">${sp.icon} ${esc(sp.label)}</span>
            <span class="sk-rw-split-pct">${sp.pct}%</span>
          </div>
          <div class="sk-rw-split-amt">${money ? money.tr : `${sp.pct}% quỹ thưởng`}</div>
          ${money ? `<div class="sk-rw-split-vnd">${money.vnd}</div>` : '<div class="sk-rw-split-vnd">Nhập quỹ thưởng dự kiến để tự tính</div>'}
        </div>`;
    }).join('');

    const channelsHtml = CHANNELS_2027.map((ch) => {
      const isAct = ch.id === activeChannel.id;
      return `
        <button type="button" class="sk-rw-ch-chip${isAct ? ' is-active' : ''}" data-rw-channel="${ch.id}">
          <strong>${esc(ch.label)}</strong>
          <span>Top ${ch.top50} ST</span>
        </button>`;
    }).join('');

    const nearUpCount = stats.items.filter((i) => i.tier.deltaPctToNext !== null && i.tier.deltaPctToNext <= 10).length;
    const midTierCount = stats.tieredCount - stats.cappedCount;

    host.innerHTML = `
      <section class="sk-td-card sk-rw-card" id="skRewardRuleCard">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">🏅 TNB · RULE THƯỞNG THI ĐUA 2027 (LŨY KẾ)</h4>
            <div class="sk-td-sub">
              ${storeCode ? `<span>🏬 MÃ ST: ${esc(storeCode)}</span>` : ''}
              <span>📐 Công thức: <strong>Tổng Tỉ Lệ Ghi Nhận / ${stats.total} Nhóm Hàng</strong></span>
              <span>🎯 Kênh <strong>${esc(activeChannel.label)}</strong>: Top <strong>${activeChannel.top50}</strong> ST có thưởng (50% kênh • Vùng ${REGION_TOTAL_TOP50} ST)</span>
            </div>
          </div>
          <div class="sk-td-header-actions sk-rw-header-actions">
            <div class="sk-rw-mode-seg" role="group" aria-label="Chọn nguồn % tính hệ số">
              <button type="button" class="sk-rw-mode-btn${rwState.mode === 'proj' ? ' is-active' : ''}" data-rw-mode="proj">% HT Dự kiến</button>
              <button type="button" class="sk-rw-mode-btn${rwState.mode === 'cum' ? ' is-active' : ''}" data-rw-mode="cum">% HT Lũy kế</button>
            </div>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-primary" id="skRwBtnConfig">⚙️ Cấu hình hệ số${isCustom ? ' •' : ''}</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skRwBtnExportPng">📸 Xuất ảnh PNG</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skRwBtnToggle">${rwState.collapsed ? '🔽 Mở bảng' : '🔼 Thu gọn'}</button>
          </div>
        </div>

        ${rwState.collapsed ? '' : `
        <!-- 4 Ô Tổng Kết Điểm Thi Đua Rule 2027 -->
        <div class="sk-td-summary-grid sk-rw-kpi-grid">
          <div class="sk-td-stat" style="background:#eff6ff;border-color:#93c5fd;">
            <span class="sk-td-stat-lbl">Tổng Hệ Số Ghi Nhận (Rule 2027)</span>
            <span class="sk-td-stat-val" style="color:#1d4ed8;">${sumCleanStr}</span>
            <span class="sk-td-stat-sub">${cfg.subMode === 'zero' ? `<strong>${stats.tieredCount}/${stats.total} NH ≥ 1.0</strong> • ` : ''}TB <strong>${fmtCoeff(stats.avgRecognized)}</strong>/NH (${fmtPct2(stats.avgRecognizedPct)})</span>
          </div>
          <div class="sk-td-stat is-pass">
            <span class="sk-td-stat-lbl">Nhóm Hàng Đạt Hệ Số (≥ ${esc(fmtPctClean(stats.firstMinPct))})</span>
            <span class="sk-td-stat-val">${stats.tieredCount} / ${stats.total} NH</span>
            <span class="sk-td-stat-sub">${stats.cappedCount} NH kịch trần ${esc(fmtCoeffShort(stats.topCoeff))} • ${stats.subCount} NH &lt; ${esc(fmtPctClean(stats.firstMinPct))}</span>
          </div>
          <div class="sk-td-stat">
            <span class="sk-td-stat-lbl">So Với TB % Gốc (Chưa Trần ${esc(fmtCoeffShort(stats.topCoeff))})</span>
            <span class="sk-td-stat-val" style="color:#1e3a8a;">${fmtPct1(stats.rawAvgPct)}</span>
            <span class="sk-td-stat-sub">${stats.capDiffPct < 0 ? `Giảm ${Math.abs(stats.capDiffPct).toFixed(1)}% do áp rule hệ số` : (stats.capDiffPct > 0 ? `Tăng +${stats.capDiffPct.toFixed(1)}% nhờ hệ số` : 'Bằng mức TB gốc')}</span>
          </div>
          <div class="sk-td-stat is-near">
            <span class="sk-td-stat-lbl">Mục Tiêu Nhận Thưởng (${esc(activeChannel.label)})</span>
            <span class="sk-td-stat-val">Top ${activeChannel.top50} ST</span>
            <span class="sk-td-stat-sub">50% ST cao nhất kênh • Tổng Vùng ${REGION_TOTAL_TOP50} ST</span>
          </div>
        </div>

        <!-- Bảng tra cứu bậc hệ số động + nút Cấu hình hệ số -->
        <div class="sk-rw-scale-wrap">
          <div class="sk-rw-scale-head">
            <div class="sk-rw-scale-title">⚖️ Hệ Số Ghi Nhận Từng Nhóm Hàng${isCustom ? ' <span class="sk-rw-custom-tag">Đã tùy chỉnh</span>' : ' (Mặc định 2027)'}:</div>
            <button type="button" class="sk-rw-rule-toggle" id="skRwBtnConfigInline">⚙️ Chỉnh hệ số</button>
          </div>
          <div class="sk-rw-scale-grid" style="--rw-scale-cols:${Math.min(8, cfg.tiers.length + 1)};">${tierScaleHtml}</div>
        </div>

        ${quickWinHtml}

        <!-- Bộ lọc & sắp xếp -->
        <div class="sk-td-toolbar">
          <div class="sk-td-pills">
            <button type="button" class="sk-td-pill${rwState.filter === 'all' ? ' is-active' : ''}" data-rw-filter="all">Tất cả (${stats.total})</button>
            <button type="button" class="sk-td-pill is-pass${rwState.filter === 'cap' ? ' is-active' : ''}" data-rw-filter="cap">🏆 Kịch trần ${esc(fmtCoeffShort(stats.topCoeff))} (${stats.cappedCount})</button>
            ${cfg.tiers.length > 1 ? `<button type="button" class="sk-td-pill is-pass${rwState.filter === 'tier' ? ' is-active' : ''}" data-rw-filter="tier">✓ Đạt bậc (${midTierCount})</button>` : ''}
            <button type="button" class="sk-td-pill is-miss${rwState.filter === 'sub' ? ' is-active' : ''}" data-rw-filter="sub">✕ Dưới ${esc(fmtPctClean(stats.firstMinPct))} (${stats.subCount})</button>
            <button type="button" class="sk-td-pill is-near${rwState.filter === 'near_up' ? ' is-active' : ''}" data-rw-filter="near_up">⚡ Sát mốc lên bậc (${nearUpCount})</button>
          </div>
          <select id="skRwSortSelect" class="sk-td-sort" aria-label="Sắp xếp bảng rule thưởng 2027">
            <option value="default"${rwState.sortBy === 'default' ? ' selected' : ''}>Thứ tự gốc</option>
            <option value="rec_desc"${rwState.sortBy === 'rec_desc' ? ' selected' : ''}>Hệ số ghi nhận: Cao → Thấp</option>
            <option value="rec_asc"${rwState.sortBy === 'rec_asc' ? ' selected' : ''}>Hệ số ghi nhận: Thấp → Cao</option>
            <option value="near_up"${rwState.sortBy === 'near_up' ? ' selected' : ''}>Gần lên bậc kế tiếp nhất</option>
          </select>
        </div>

        <!-- Bảng chi tiết hệ số ghi nhận từng ngành hàng -->
        <div class="sk-td-table-scroll sk-rw-table-scroll">
          <table class="sk-td-table sk-rw-table">
            <thead>
              <tr>
                <th class="sk-ct-th-stt">STT</th>
                <th>NGÀNH HÀNG THI ĐUA</th>
                <th class="sk-td-num">TH / TARGET</th>
                <th class="sk-td-num">${rwState.mode === 'cum' ? '% HT LŨY KẾ' : '% HT DỰ KIẾN'}</th>
                <th class="sk-td-num">BẬC HỆ SỐ</th>
                <th class="sk-td-num">HỆ SỐ GHI NHẬN</th>
                <th class="sk-td-num">LÊN BẬC KẾ TIẾP</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="7" style="text-align:center;padding:22px;color:#64748b;">Không có ngành hàng nào phù hợp bộ lọc.</td></tr>`}
            </tbody>
            <tfoot>
              <tr class="sk-rw-foot-row">
                <td class="sk-td-stt-col">Σ</td>
                <td colspan="2"><strong>TỔNG GHI NHẬN ALL NHÓM HÀNG / ${stats.total} NHÓM HÀNG</strong></td>
                <td class="sk-td-num">TB gốc: ${fmtPct1(stats.rawAvgPct)}</td>
                <td class="sk-td-num">Đạt ≥${esc(fmtPctClean(stats.firstMinPct))}: ${stats.tieredCount}/${stats.total}</td>
                <td class="sk-td-num">
                  <strong class="sk-rw-foot-score">Tổng: ${sumCleanStr}</strong>
                </td>
                <td class="sk-td-num">TB: <strong>${fmtCoeff(stats.avgRecognized)}</strong> / ${stats.total} NH (${fmtPct2(stats.avgRecognizedPct)})</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Phần 1 & 2 theo biểu mẫu TNB 2027: Chia Thưởng 60/30/10 & 50% Siêu Thị Có Thưởng Theo Kênh -->
        <div class="sk-rw-bottom-grid">
          <div class="sk-rw-panel">
            <div class="sk-rw-panel-head">
              <h5>💰 1. TỈ LỆ CHIA THƯỞNG THI ĐUA (60% / 30% / 10%)</h5>
              <label class="sk-rw-fund-input-wrap">
                <span>Quỹ thưởng dự kiến (triệu):</span>
                <input type="text" inputmode="decimal" id="skRwFundInput" class="sk-input sk-rw-fund-input"
                  value="${esc(rwState.fundInput)}" placeholder="VD: 30">
              </label>
            </div>
            <div class="sk-rw-split-grid">${splitCardsHtml}</div>
          </div>

          <div class="sk-rw-panel">
            <div class="sk-rw-panel-head">
              <h5>🏬 2. TOP 50% SIÊU THỊ CÓ THƯỞNG THEO KÊNH (VÙNG: ${REGION_TOTAL_TOP50} ST)</h5>
              <button type="button" class="sk-rw-rule-toggle" id="skRwBtnRuleNote">${rwState.ruleNoteOpen ? 'Ẩn thể lệ' : 'Xem thể lệ phân bổ quỹ'}</button>
            </div>
            <div class="sk-rw-ch-grid">${channelsHtml}</div>
            ${rwState.ruleNoteOpen ? `
            <div class="sk-rw-rule-note">
              <p>• <strong>Quỹ thi đua chia theo 5 kênh:</strong> ĐML – ĐMM – ĐMS – TGD – TZ.</p>
              <p>• <strong>Phân bổ quỹ mỗi kênh:</strong> 50% Tỉ trọng đóng góp Doanh thu cho Vùng + 50% Tỉ trọng Số lượng Siêu thị → Điều chỉnh theo Số lượng nhóm hàng kênh tham gia / Tổng nhóm hàng thi đua theo chuỗi → Điều chỉnh theo Hệ số kênh.</p>
              <p>• <strong>Điều kiện nhận thưởng:</strong> Trong mỗi kênh, 50% số lượng siêu thị có <em>Tổng Tỉ Lệ Hoàn Thành All Nhóm Hàng Thi Đua / Tổng Nhóm Hàng Thi Đua</em> cao nhất được nhận thưởng.</p>
            </div>` : ''}
          </div>
        </div>`}
      </section>`;

    host.querySelectorAll('[data-rw-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rwState.mode = btn.getAttribute('data-rw-mode') === 'cum' ? 'cum' : 'proj';
        render();
      });
    });

    host.querySelectorAll('[data-rw-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rwState.filter = btn.getAttribute('data-rw-filter') || 'all';
        render();
      });
    });

    const sortSel = document.getElementById('skRwSortSelect');
    if (sortSel) {
      sortSel.addEventListener('change', () => {
        rwState.sortBy = sortSel.value || 'default';
        render();
      });
    }

    host.querySelectorAll('[data-rw-channel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        rwState.selectedChannel = btn.getAttribute('data-rw-channel') || 'DML';
        saveStorePref(storeCode);
        render();
      });
    });

    const fundInp = document.getElementById('skRwFundInput');
    if (fundInp) {
      fundInp.addEventListener('input', () => {
        rwState.fundInput = fundInp.value || '';
        saveStorePref(storeCode);
        const caret = fundInp.selectionStart;
        render();
        const nextInp = document.getElementById('skRwFundInput');
        if (nextInp) {
          nextInp.focus();
          try { nextInp.setSelectionRange(caret, caret); } catch (e) { }
        }
      });
    }

    const btnCfg = document.getElementById('skRwBtnConfig');
    if (btnCfg) btnCfg.addEventListener('click', openConfigModal);
    const btnCfgInline = document.getElementById('skRwBtnConfigInline');
    if (btnCfgInline) btnCfgInline.addEventListener('click', openConfigModal);

    const btnToggle = document.getElementById('skRwBtnToggle');
    if (btnToggle) {
      btnToggle.addEventListener('click', () => {
        rwState.collapsed = !rwState.collapsed;
        render();
      });
    }

    const btnRuleNote = document.getElementById('skRwBtnRuleNote');
    if (btnRuleNote) {
      btnRuleNote.addEventListener('click', () => {
        rwState.ruleNoteOpen = !rwState.ruleNoteOpen;
        render();
      });
    }

    const btnPng = document.getElementById('skRwBtnExportPng');
    if (btnPng) btnPng.addEventListener('click', exportRewardRulePng);
  }

  // ---------------- XUẤT ẢNH PNG 2X SẮC NÉT (UTM AVO BOLD) ----------------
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

  function tierPngColor(tier) {
    if (tier.isCapped) return { bg: '#dcfce7', fg: '#15803d' };
    if (tier.tone === 'is-t13') return { bg: '#d1fae5', fg: '#047857' };
    if (tier.isTiered) return { bg: '#dbeafe', fg: '#1d4ed8' };
    if (tier.tone === 'is-sub-near') return { bg: '#fef3c7', fg: '#b45309' };
    if (tier.tierId === 'sub') return { bg: '#fee2e2', fg: '#dc2626' };
    return { bg: '#f1f5f9', fg: '#64748b' };
  }

  async function exportRewardRulePng() {
    const tdMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaModule : null;
    const cumContest = (tdMod && typeof tdMod.getContest === 'function')
      ? tdMod.getContest('cumulative')
      : null;
    if (!cumContest || !cumContest.items || !cumContest.items.length) return;

    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        const sample = 'TNB RULE THƯỞNG THI ĐUA 2027 · 96.45% · 1.5';
        await Promise.all([
          document.fonts.load('700 13.5px "UTM Avo"', sample),
          document.fonts.load('700 15.5px "UTM Avo"', sample),
          document.fonts.load('700 20px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const st = getStoreState();
    const storeCode = st.storeCode || '';
    const autoChannel = detectChannelFromPath(cumContest.storePath || '');
    const activeChannel = CHANNELS_2027.find((c) => c.id === (rwState.selectedChannel || autoChannel || 'DML')) || CHANNELS_2027[0];
    const cfg = getActiveRuleConfig();
    const stats = computeRewardRuleStats(cumContest, rwState.mode, cfg);
    const rows = getFilteredRows(stats);

    const DPR = 2;
    const W = 1040;
    const padX = 20;
    const innerW = W - padX * 2;
    const bannerH = 84;
    const kpiH = 68;
    const scaleBarH = 34;
    const tblHeadH = 42;
    const rowH = 42;
    const footH = 46;

    const kpiY = 18 + bannerH + 12;
    const scaleY = kpiY + kpiH + 10;
    const tblY = scaleY + scaleBarH + 10;
    const tblH = tblHeadH + rows.length * rowH + footH;
    const H = tblY + tblH + 26;

    const canvas = document.createElement('canvas');
    canvas.width = W * DPR;
    canvas.height = H * DPR;
    const ctx = canvas.getContext('2d');
    ctx.scale(DPR, DPR);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, W, H);

    const grad = ctx.createLinearGradient(padX, 18, W - padX, 18 + bannerH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1d4ed8');
    grad.addColorStop(1, '#0284c7');
    rrect(ctx, padX, 18, innerW, bannerH, 16);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('🏅 TNB · RULE THƯỞNG THI ĐUA 2027 (LŨY KẾ)', padX + 22, 18 + 35);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 13px ${FONT}`;
    const subTxt = [
      storeCode ? `MÃ ST: ${storeCode}` : '',
      rwState.mode === 'cum' ? 'Nguồn: % HT Lũy kế' : 'Nguồn: % HT Dự kiến',
      `Kênh ${activeChannel.label}: Top ${activeChannel.top50} ST có thưởng (Vùng ${REGION_TOTAL_TOP50} ST)`,
      `Trần: ${fmtCoeffShort(stats.topCoeff)} (từ ${fmtPctClean(stats.topMinPct)})`
    ].filter(Boolean).join('  •  ');
    ctx.fillText(subTxt, padX + 22, 18 + 63, innerW - 44);

    const sumCleanPng = String(Math.round(stats.sumRecognized * 100) / 100);
    const kpiGap = 10;
    const kpiW = (innerW - kpiGap * 3) / 4;
    const kpis = [
      { lbl: 'TỔNG HỆ SỐ GHI NHẬN', val: sumCleanPng, sub: `${stats.tieredCount}/${stats.total} NH ≥ 1.0 · TB ${fmtCoeff(stats.avgRecognized)} (${fmtPct2(stats.avgRecognizedPct)})`, bg: '#eff6ff', bd: '#93c5fd', col: '#1d4ed8' },
      { lbl: `NHÓM ĐẠT HỆ SỐ (≥${fmtPctClean(stats.firstMinPct)})`, val: `${stats.tieredCount} / ${stats.total} NH`, sub: `${stats.cappedCount} kịch trần ${fmtCoeffShort(stats.topCoeff)} • ${stats.subCount} <${fmtPctClean(stats.firstMinPct)}`, bg: '#f0fdf4', bd: '#86efac', col: '#15803d' },
      { lbl: 'TB % GỐC (CHƯA TRẦN)', val: fmtPct1(stats.rawAvgPct), sub: stats.capDiffPct < 0 ? `Áp rule: ${stats.capDiffPct.toFixed(1)}%` : (stats.capDiffPct > 0 ? `Áp rule: +${stats.capDiffPct.toFixed(1)}%` : 'Bằng TB gốc'), bg: '#ffffff', bd: '#cbd5e1', col: '#0f172a' },
      { lbl: `MỤC TIÊU KÊNH ${activeChannel.label}`, val: `Top ${activeChannel.top50} ST`, sub: `50% kênh • Vùng ${REGION_TOTAL_TOP50} ST`, bg: '#fffbeb', bd: '#fcd34d', col: '#b45309' }
    ];
    kpis.forEach((k, idx) => {
      const kx = padX + idx * (kpiW + kpiGap);
      rrect(ctx, kx, kpiY, kpiW, kpiH, 12);
      ctx.fillStyle = k.bg;
      ctx.fill();
      ctx.strokeStyle = k.bd;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#64748b';
      ctx.font = `700 10.5px ${FONT}`;
      ctx.fillText(k.lbl, kx + 12, kpiY + 19);
      ctx.fillStyle = k.col;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText(k.val, kx + 12, kpiY + 44);
      ctx.fillStyle = '#475569';
      ctx.font = `700 10.5px ${FONT}`;
      ctx.fillText(k.sub, kx + 12, kpiY + 60, kpiW - 20);
    });

    // Dải tra cứu Hệ số ghi nhận đang áp dụng
    rrect(ctx, padX, scaleY, innerW, scaleBarH, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.stroke();
    const scaleSegs = [
      `<${fmtPctClean(stats.firstMinPct)}: ${cfg.subMode === 'zero' ? '0' : 'Thực tế'}`
    ];
    cfg.tiers.forEach((t, idx) => {
      const isTop = idx === cfg.tiers.length - 1;
      const nxt = cfg.tiers[idx + 1];
      const rng = isTop ? `≥${fmtPctClean(t.minPct)}` : `${fmtPctClean(t.minPct)}–${fmtPctClean(nxt.minPct)}`;
      scaleSegs.push(`${rng}: ${fmtCoeffShort(t.coeff)}`);
    });
    ctx.fillStyle = '#1e3a8a';
    ctx.font = `700 11.5px ${FONT}`;
    ctx.fillText(`Hệ số ghi nhận:  ${scaleSegs.join('   |   ')}`, padX + 14, scaleY + 21, innerW - 28);

    ctx.save();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(padX, tblY, innerW, tblHeadH);

    const xStt = padX + 26;
    const xName = padX + 54;
    const xThRight = padX + 525;
    const xPctRight = padX + 635;
    const xTierRight = padX + 765;
    const xRecRight = padX + 875;
    const xNextRight = padX + innerW - 14;

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 12.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('STT', xStt, tblY + 26);
    ctx.textAlign = 'left';
    ctx.fillText('NGÀNH HÀNG THI ĐUA', xName, tblY + 26);
    ctx.textAlign = 'right';
    ctx.fillText('TH / TARGET', xThRight, tblY + 26);
    ctx.fillText(rwState.mode === 'cum' ? '% HT LK' : '% HT DK', xPctRight, tblY + 26);
    ctx.fillText('BẬC HỆ SỐ', xTierRight, tblY + 26);
    ctx.fillText('GHI NHẬN', xRecRight, tblY + 26);
    ctx.fillText('LÊN BẬC', xNextRight, tblY + 26);
    ctx.textAlign = 'left';

    rows.forEach((it, idx) => {
      const y = tblY + tblHeadH + idx * rowH;
      if (it.tier.isCapped) {
        ctx.fillStyle = '#f0fdf4';
        ctx.fillRect(padX, y, innerW, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(padX, y, innerW, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(padX, y);
      ctx.lineTo(W - padX, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = `700 13.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(idx + 1), xStt, y + 26);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 14px ${FONT}`;
      const nm = `${it.star ? '★ ' : ''}${it.name} (${it.unit})`;
      ctx.fillText(nm, xName, y + 26, 330);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(`${fmtVal(it.actual, it.unit)} / ${fmtVal(it.target, it.unit)}`, xThRight, y + 26);

      ctx.fillStyle = '#0f172a';
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(fmtPct1(it.usedPct), xPctRight, y + 26);

      const tc = tierPngColor(it.tier);
      const pw = 112;
      rrect(ctx, xTierRight - pw, y + 9, pw, 24, 12);
      ctx.fillStyle = tc.bg;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = tc.fg;
      ctx.font = `700 12px ${FONT}`;
      ctx.fillText(it.tier.tierLabel, xTierRight - pw / 2, y + 25);

      ctx.textAlign = 'right';
      ctx.fillStyle = tc.fg;
      ctx.font = `700 14.5px ${FONT}`;
      ctx.fillText(it.tier.isTiered ? fmtCoeffShort(it.tier.recognized) : (cfg.subMode === 'zero' ? '0' : it.tier.recognized.toFixed(3)), xRecRight, y + 26);

      ctx.fillStyle = it.tier.isCapped ? '#15803d' : (it.tier.deltaPctToNext <= 8 ? '#b45309' : '#64748b');
      ctx.font = `700 12px ${FONT}`;
      const nxt = it.tier.isCapped ? `Kịch trần ${fmtCoeffShort(stats.topCoeff)}` : `+${it.tier.deltaPctToNext.toFixed(1)}% → ${fmtCoeffShort(it.tier.nextCoeff)}`;
      ctx.fillText(nxt, xNextRight, y + 26);
      ctx.textAlign = 'left';
    });

    const fy = tblY + tblHeadH + rows.length * rowH;
    ctx.fillStyle = '#eff6ff';
    ctx.fillRect(padX, fy, innerW, footH);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, fy);
    ctx.lineTo(W - padX, fy);
    ctx.stroke();

    ctx.fillStyle = '#1e3a8a';
    ctx.font = `700 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('Σ', xStt, fy + 28);
    ctx.textAlign = 'left';
    ctx.fillText(`TỔNG GHI NHẬN / ${stats.total} NHÓM HÀNG THI ĐUA`, xName, fy + 28);
    ctx.textAlign = 'right';
    ctx.fillText(`TB gốc: ${fmtPct1(stats.rawAvgPct)}`, xPctRight, fy + 28);
    ctx.fillStyle = '#1d4ed8';
    ctx.font = `700 15.5px ${FONT}`;
    ctx.fillText(`Tổng: ${sumCleanPng}  (TB ${fmtCoeff(stats.avgRecognized)} / ${stats.total} NH · ${fmtPct2(stats.avgRecognizedPct)})`, xNextRight, fy + 28);

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Rule Thưởng Thi Đua 2027${storeCode ? ` — ST ${storeCode}` : ''}`,
        fileName: 'rule-thuong-thi-dua-2027.png',
        dataUrl
      });
    }
  }

  window.SucKhoeThuongModule = {
    CHANNELS_2027,
    SPLIT_RULES,
    DEFAULT_RULE_CONFIG,
    normalizeRuleConfig,
    isCustomRuleConfig,
    calcTierInfo,
    computeRewardRuleStats,
    openConfigModal,
    closeConfigModal,
    exportRewardRulePng,
    render,
    getRuleConfig: () => getActiveRuleConfig(),
    setRuleConfig: (raw) => {
      rwState.ruleConfig = (raw && Number(raw.updatedAt) > 0)
        ? normalizeRuleConfig(raw)
        : cloneDefaultRuleConfig();
      render();
      return rwState.ruleConfig;
    },
    clearRuleConfig: () => {
      rwState.ruleConfig = cloneDefaultRuleConfig();
      rwState.loadedPrefStore = '';
      rwState.selectedChannel = '';
      rwState.fundInput = '';
      render();
    }
  };
})();
