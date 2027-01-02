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
    { id: 'team', label: 'Tập Thể Nhân Viên Siêu Thị', pct: 60, icon: '🏪', tone: 'is-team' },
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
    loadedPrefStore: '',
    // Trạng thái bảng Hệ Số Thi Đua Nhân Viên (Tab 2)
    staffSearch: '',
    staffSortKey: 'sum', // 'sum' | 'avg' | 'dat' | 'cap' | 'name'
    staffSortDir: 'desc',
    staffCollapsed: false,
    staffExpandedKeys: {},
    staffFundInput: '',
    staffTopPctInput: '100',
    prefsUpdatedAt: 0
  };
  let rwPrefsSyncTimer = null;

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
        const localTs = Number(obj.prefsUpdatedAt) || 0;
        if (!rwState.prefsUpdatedAt || localTs > rwState.prefsUpdatedAt) {
          if (typeof obj.selectedChannel === 'string') rwState.selectedChannel = obj.selectedChannel;
          if (typeof obj.fundInput === 'string') rwState.fundInput = migrateLegacyMillionInput(obj.fundInput);
          if (typeof obj.staffFundInput === 'string') rwState.staffFundInput = migrateLegacyMillionInput(obj.staffFundInput);
          if (typeof obj.staffTopPctInput === 'string') rwState.staffTopPctInput = obj.staffTopPctInput;
          if (localTs > 0) rwState.prefsUpdatedAt = localTs;
        }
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
        staffFundInput: rwState.staffFundInput || '',
        staffTopPctInput: rwState.staffTopPctInput || '',
        prefsUpdatedAt: Number(rwState.prefsUpdatedAt) || 0,
        ruleConfig: getActiveRuleConfig()
      }));
    } catch (e) { }
  }

  function getRewardPrefs() {
    const st = getStoreState();
    if (st.storeCode) loadStorePref(st.storeCode);
    return {
      fundInput: formatVndLiveInput(rwState.fundInput || ''),
      staffFundInput: formatVndLiveInput(rwState.staffFundInput || ''),
      staffTopPctInput: fmtTopPctClean(parseTopPct(rwState.staffTopPctInput)),
      selectedChannel: rwState.selectedChannel || '',
      updatedAt: Number(rwState.prefsUpdatedAt) || 0
    };
  }

  function setRewardPrefs(raw, opts = {}) {
    if (!raw || typeof raw !== 'object') return false;
    const st = getStoreState();
    const storeCode = st.storeCode || '';
    if (storeCode) loadStorePref(storeCode);
    const incTs = Number(raw.updatedAt) || 0;
    const curTs = Number(rwState.prefsUpdatedAt) || 0;
    if (incTs < curTs) return false;

    const nextFund = typeof raw.fundInput === 'string'
      ? formatVndLiveInput(migrateLegacyMillionInput(raw.fundInput))
      : rwState.fundInput;
    const nextStaffFund = typeof raw.staffFundInput === 'string'
      ? formatVndLiveInput(migrateLegacyMillionInput(raw.staffFundInput))
      : '';
    const nextTop = (typeof raw.staffTopPctInput === 'string' && raw.staffTopPctInput.trim())
      ? fmtTopPctClean(parseTopPct(raw.staffTopPctInput))
      : (rwState.staffTopPctInput || '100');
    const nextChannel = typeof raw.selectedChannel === 'string'
      ? raw.selectedChannel.trim()
      : rwState.selectedChannel;

    const changed = nextFund !== (rwState.fundInput || '')
      || nextStaffFund !== (rwState.staffFundInput || '')
      || nextTop !== (rwState.staffTopPctInput || '100')
      || nextChannel !== (rwState.selectedChannel || '');

    rwState.fundInput = nextFund;
    rwState.staffFundInput = nextStaffFund;
    rwState.staffTopPctInput = nextTop;
    rwState.selectedChannel = nextChannel;
    if (incTs > curTs) rwState.prefsUpdatedAt = incTs;
    saveStorePref(storeCode);

    if (changed && !opts.silent) {
      render();
      renderStaff();
    }
    return changed;
  }

  function getActiveElId() {
    try {
      return (typeof document !== 'undefined' && document.activeElement && document.activeElement.id) || '';
    } catch (e) {
      return '';
    }
  }

  function scheduleRewardPrefsCloudSync(immediate = false) {
    const st = getStoreState();
    const storeCode = st.storeCode || '';
    rwState.prefsUpdatedAt = Math.max((Number(rwState.prefsUpdatedAt) || 0) + 1, Date.now());
    if (rwPrefsSyncTimer) {
      clearTimeout(rwPrefsSyncTimer);
      rwPrefsSyncTimer = null;
    }
    const flush = () => {
      saveStorePref(storeCode);
      if (window.SucKhoeModule && typeof window.SucKhoeModule.syncRewardPrefsNow === 'function') {
        window.SucKhoeModule.syncRewardPrefsNow(getRewardPrefs());
      }
    };
    if (immediate) {
      flush();
    } else {
      rwPrefsSyncTimer = setTimeout(() => {
        rwPrefsSyncTimer = null;
        flush();
      }, 600);
    }
  }

  function detectChannelFromPath(storePath) {
    const norm = stripVn(storePath || '');
    if (!norm) return '';
    if (/\bDML\d?\b|DML\d?_/.test(norm)) return 'DML';
    if (/\bDMM\d?\b|DMM\d?_/.test(norm)) return 'DMM';
    if (/\bDMS\d?\b|DMS\d?_/.test(norm)) return 'DMS';
    if (/\bTGD\d?\b|TGD\d?_|TGDD/.test(norm)) return 'TGD';
    if (/\bTZ\d?\b|TZ\d?_|TOPZONE/.test(norm)) return 'TZ';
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

  function formatVndLiveInput(raw) {
    const digits = String(raw || '').replace(/\D+/g, '').replace(/^0+(?=\d)/, '');
    if (!digits) return '';
    return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function caretAfterDigits(formatted, digitCount) {
    if (digitCount <= 0) return 0;
    let seen = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (/\d/.test(formatted[i])) {
        seen++;
        if (seen >= digitCount) return i + 1;
      }
    }
    return formatted.length;
  }

  function migrateLegacyMillionInput(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    const cleaned = s.replace(/,/g, '.');
    if (/^\d{1,3}(?:\.\d{1,2})?$/.test(cleaned)) {
      const n = Number(cleaned);
      if (Number.isFinite(n) && n > 0 && n < 1000) {
        return formatVndLiveInput(String(Math.round(n * 1000000)));
      }
    }
    return formatVndLiveInput(s);
  }

  function parseFundVnd(raw) {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return null;
    const vnd = Number(digits);
    if (!Number.isFinite(vnd) || vnd <= 0) return null;
    return Math.round(vnd);
  }

  function parseFundMillion(raw) {
    const vnd = parseFundVnd(raw);
    if (vnd === null) return null;
    return vnd / 1000000;
  }

  function sanitizeTopPctInput(raw) {
    const s = String(raw == null ? '' : raw).replace(/,/g, '.').replace(/[^\d.]+/g, '');
    if (!s) return '';
    const parts = s.split('.');
    if (parts.length <= 1) return parts[0].slice(0, 3);
    return `${parts[0].slice(0, 3)}.${parts.slice(1).join('').slice(0, 1)}`;
  }

  function parseTopPct(raw) {
    const s = String(raw == null ? '' : raw).trim().replace(/,/g, '.');
    if (!s) return 100;
    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) return 100;
    if (n >= 100) return 100;
    return Math.round(n * 10) / 10;
  }

  function fmtTopPctClean(val) {
    const n = Math.round(Number(val) * 10) / 10;
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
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
    renderStaff();
    if (window.SucKhoeModule && typeof window.SucKhoeModule.syncNow === 'function') {
      await window.SucKhoeModule.syncNow(['rewardRuleConfig']);
    }
    showToastMsg(`Đã lưu cấu hình ${rwState.ruleConfig.tiers.length} bậc hệ số ghi nhận & đồng bộ!`, 'success');
  }

  // ---------------- DỰNG GIAO DIỆN BẢNG RULE THƯỞNG THI ĐUA 2027 ----------------
  function buildTab1SplitCardsHtml(fundMillion) {
    return SPLIT_RULES.map((sp) => {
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
  }

  function updateTab1SplitDomInPlace() {
    const grid = document.getElementById('skRwSplitGrid');
    if (!grid) return false;
    const fundMillion = parseFundMillion(rwState.fundInput);
    grid.innerHTML = buildTab1SplitCardsHtml(fundMillion);
    const inp = document.getElementById('skRwFundInput');
    if (inp && getActiveElId() !== 'skRwFundInput') {
      const formatted = formatVndLiveInput(rwState.fundInput);
      if (inp.value !== formatted) inp.value = formatted;
    }
    return true;
  }

  function render() {
    const host = document.getElementById('skRewardRuleHost');
    if (!host) return;
    if (getActiveElId() === 'skRwFundInput' && updateTab1SplitDomInPlace()) {
      return;
    }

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
      ? `<div class="sk-rw-quickwin" hidden style="display:none;">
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

    const splitCardsHtml = buildTab1SplitCardsHtml(fundMillion);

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

        <!-- Bảng tra cứu bậc hệ số động + nút Cấu hình hệ số (đã ẩn theo yêu cầu) -->
        <div class="sk-rw-scale-wrap" hidden style="display:none;">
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
                <span>Quỹ thưởng dự kiến (VNĐ):</span>
                <input type="text" inputmode="numeric" id="skRwFundInput" class="sk-input sk-rw-fund-input"
                  value="${esc(formatVndLiveInput(rwState.fundInput))}" placeholder="VD: 30.000.000">
              </label>
            </div>
            <div class="sk-rw-split-grid" id="skRwSplitGrid">${splitCardsHtml}</div>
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
        scheduleRewardPrefsCloudSync(true);
        render();
      });
    });

    const fundInp = document.getElementById('skRwFundInput');
    if (fundInp) {
      fundInp.addEventListener('input', () => {
        const rawVal = fundInp.value || '';
        const rawCaret = fundInp.selectionStart ?? rawVal.length;
        const digitsBefore = rawVal.slice(0, rawCaret).replace(/\D+/g, '').length;
        const formatted = formatVndLiveInput(rawVal);
        rwState.fundInput = formatted;
        if (fundInp.value !== formatted) {
          fundInp.value = formatted;
          const nextPos = caretAfterDigits(formatted, digitsBefore);
          try { fundInp.setSelectionRange(nextPos, nextPos); } catch (e) { }
        }
        updateTab1SplitDomInPlace();
        updateStaffDynamicDomInPlace();
        scheduleRewardPrefsCloudSync(false);
      });
      fundInp.addEventListener('blur', () => {
        scheduleRewardPrefsCloudSync(true);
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

  // ==========================================================================
  // MỤC 5 (TAB SỨC KHOẺ NHÂN VIÊN): BẢNG HỆ SỐ THI ĐUA NHÂN VIÊN (RULE 2027)
  // ==========================================================================
  function computeStaffRewardRuleStats(ruleConfig) {
    const cfg = normalizeRuleConfig(ruleConfig || rwState.ruleConfig);
    const tiers = cfg.tiers;
    const firstTier = tiers[0];
    const topTier = tiers[tiers.length - 1];

    const tdnvMod = typeof window !== 'undefined' ? window.SucKhoeThiDuaNhanVienModule : null;
    const rawData = (tdnvMod && typeof tdnvMod.getData === 'function') ? tdnvMod.getData() : null;
    if (!rawData || !Array.isArray(rawData.programs) || !rawData.programs.length || typeof tdnvMod.computeStats !== 'function') {
      return { hasData: false, rows: [], totalCols: 0, ruleConfig: cfg };
    }

    const tdnvStats = tdnvMod.computeStats(rawData);
    const matrix = (typeof tdnvMod.buildSummaryMatrixModel === 'function')
      ? tdnvMod.buildSummaryMatrixModel(tdnvStats, '')
      : null;

    const matrixRows = (matrix && Array.isArray(matrix.rows) && matrix.rows.length) ? matrix.rows : [];
    const totalCols = (matrix && matrix.totalCols > 0) ? matrix.totalCols : 0;
    if (!matrixRows.length || !totalCols) {
      return { hasData: false, rows: [], totalCols: 0, ruleConfig: cfg };
    }

    const st = getStoreState();
    const storeCode = st.storeCode || '';
    const totalFundVnd = parseFundVnd(rwState.fundInput);
    const splitTeamGrossVnd = totalFundVnd !== null ? Math.round(totalFundVnd * 0.6) : null;
    const splitManagerVnd = totalFundVnd !== null ? Math.round(totalFundVnd * 0.3) : null;
    const splitShiftVnd = totalFundVnd !== null ? Math.round(totalFundVnd * 0.1) : null;
    const splitStoreFundVnd = splitTeamGrossVnd !== null ? Math.round(splitTeamGrossVnd * 0.5) : null;
    const splitTeamVnd = splitTeamGrossVnd !== null ? (splitTeamGrossVnd - splitStoreFundVnd) : null;
    const autoStaffFundVnd = splitTeamVnd;

    const manualStaffFund = parseFundMillion(rwState.staffFundInput);
    const inheritedFund = (manualStaffFund === null && autoStaffFundVnd !== null && autoStaffFundVnd > 0)
      ? (autoStaffFundVnd / 1000000)
      : null;
    const fundTeamMillion = manualStaffFund !== null ? manualStaffFund : inheritedFund;
    const fundFromTotal = manualStaffFund === null && inheritedFund !== null;

    const staffRows = matrixRows.map((row, idx) => {
      const tierBreakdown = {}; // { tierIdx: count }
      let sumRecognized = 0;
      let tieredCount = 0;
      let cappedCount = 0;
      const details = (row.cells || []).map((cell) => {
        const pct = Number.isFinite(cell.projPct) ? cell.projPct : null;
        const tier = calcTierInfo(pct, cfg);
        const rec = tier.recognized || 0;
        const counted = cfg.subMode === 'zero' ? (rec >= 1.0 ? rec : 0) : rec;
        sumRecognized += counted;
        if (tier.isTiered && (cfg.subMode !== 'zero' || rec >= 1.0)) {
          tieredCount++;
          tierBreakdown[tier.tierIdx] = (tierBreakdown[tier.tierIdx] || 0) + 1;
        }
        if (tier.isCapped) cappedCount++;
        return {
          progKey: cell.progKey,
          progName: cell.progName,
          unit: cell.unit,
          projPct: pct,
          tier,
          counted
        };
      });

      const cleanSum = Math.round(sumRecognized * 10000) / 10000;
      const avgCoeff = totalCols > 0 ? Math.round((cleanSum / totalCols) * 10000) / 10000 : 0;
      const avgPct = totalCols > 0 ? Math.round((avgCoeff * 100) * 100) / 100 : 0;

      // Sắp chi tiết bậc từ cao xuống thấp để hiện chip gọn (VD: 3×1.5 • 2×1.1)
      const tierChips = [];
      for (let ti = tiers.length - 1; ti >= 0; ti--) {
        const cnt = tierBreakdown[ti] || 0;
        if (cnt > 0) {
          tierChips.push({
            tierIdx: ti,
            coeff: tiers[ti].coeff,
            count: cnt,
            tone: toneForTierIndex(ti, tiers.length)
          });
        }
      }

      return {
        key: row.key || row.code || row.name || `nv_${idx}`,
        code: row.code || '',
        name: row.name || '',
        role: row.role || '',
        inRoster: row.inRoster,
        rosterOrder: row.rosterOrder ?? idx,
        origIdx: idx,
        totalCols,
        tieredCount,
        cappedCount,
        sumRecognized: cleanSum,
        avgRecognized: avgCoeff,
        avgRecognizedPct: avgPct,
        tierChips,
        details
      };
    });

    const teamTotalSum = Math.round(staffRows.reduce((s, r) => s + r.sumRecognized, 0) * 10000) / 10000;
    const teamAvgPerStaff = staffRows.length ? Math.round((teamTotalSum / staffRows.length) * 100) / 100 : 0;
    const teamAvgPerProg = staffRows.length
      ? Math.round((staffRows.reduce((s, r) => s + r.avgRecognized, 0) / staffRows.length) * 10000) / 10000
      : 0;
    const teamAvgPerProgPct = Math.round((teamAvgPerProg * 100) * 100) / 100;
    const teamTotalTiered = staffRows.reduce((s, r) => s + r.tieredCount, 0);
    const teamTotalCapped = staffRows.reduce((s, r) => s + r.cappedCount, 0);

    // Xếp hạng chuẩn theo Tổng hệ số giảm dần -> Số ngành đạt -> Kịch trần
    const byRank = [...staffRows].sort((a, b) => (
      (b.sumRecognized - a.sumRecognized) ||
      (b.tieredCount - a.tieredCount) ||
      (b.cappedCount - a.cappedCount) ||
      (a.rosterOrder - b.rosterOrder)
    ));
    const rankMap = new Map();
    byRank.forEach((r, idx) => rankMap.set(r.key, idx + 1));
    staffRows.forEach((r) => { r.rank = rankMap.get(r.key) || 1; });

    // Xác định số lượng NV thuộc Top % được chia thưởng (VD: Top 50%, Top 100%, hoặc % tùy nhập)
    const topPct = parseTopPct(rwState.staffTopPctInput);
    const eligibleCount = topPct >= 100
      ? staffRows.length
      : Math.min(staffRows.length, Math.max(1, Math.round((staffRows.length * topPct) / 100)));

    let eligibleTotalSum = 0;
    staffRows.forEach((r) => {
      r.isEligible = r.rank <= eligibleCount;
      if (r.isEligible) eligibleTotalSum += r.sumRecognized;
    });
    eligibleTotalSum = Math.round(eligibleTotalSum * 10000) / 10000;

    // Gắn tỷ lệ hệ số (Hệ số NV / Tổng hệ số nhóm được chia) & thưởng dự kiến = tỷ lệ × Quỹ thưởng
    staffRows.forEach((r) => {
      if (r.isEligible && eligibleTotalSum > 0 && r.sumRecognized > 0) {
        r.shareRatio = r.sumRecognized / eligibleTotalSum;
        r.sharePct = Math.round((r.shareRatio * 100) * 10) / 10;
        r.estRewardMillion = fundTeamMillion !== null ? (fundTeamMillion * r.shareRatio) : null;
        r.estRewardVnd = r.estRewardMillion !== null
          ? Math.round((r.estRewardMillion * 1000000) / 1000) * 1000
          : null;
      } else {
        r.shareRatio = 0;
        r.sharePct = 0;
        r.estRewardMillion = fundTeamMillion !== null ? 0 : null;
        r.estRewardVnd = fundTeamMillion !== null ? 0 : null;
      }
    });

    // Sắp xếp hiển thị theo cột người dùng chọn
    const sk = rwState.staffSortKey || 'sum';
    const dir = rwState.staffSortDir === 'asc' ? 1 : -1;
    staffRows.sort((a, b) => {
      if (sk === 'name') return dir * stripVn(a.name).localeCompare(stripVn(b.name));
      if (sk === 'dat') return dir * ((a.tieredCount - b.tieredCount) || (a.sumRecognized - b.sumRecognized));
      if (sk === 'cap') return dir * ((a.cappedCount - b.cappedCount) || (a.sumRecognized - b.sumRecognized));
      if (sk === 'avg') {
        return dir * (
          ((a.isEligible ? 1 : 0) - (b.isEligible ? 1 : 0)) ||
          (a.shareRatio - b.shareRatio) ||
          (a.sumRecognized - b.sumRecognized)
        );
      }
      return dir * ((a.sumRecognized - b.sumRecognized) || (a.tieredCount - b.tieredCount) || (a.cappedCount - b.cappedCount));
    });

    const top1 = byRank[0] || null;

    return {
      hasData: true,
      storeCode,
      ruleConfig: cfg,
      firstMinPct: firstTier.minPct,
      topMinPct: topTier.minPct,
      topCoeff: topTier.coeff,
      totalStaff: staffRows.length,
      totalCols,
      rows: staffRows,
      top1,
      teamTotalSum,
      teamAvgPerStaff,
      teamAvgPerProg,
      teamAvgPerProgPct,
      teamTotalTiered,
      teamTotalCapped,
      totalFundVnd,
      splitTeamGrossVnd,
      splitTeamVnd,
      splitManagerVnd,
      splitShiftVnd,
      splitStoreFundVnd,
      autoStaffFundVnd,
      fundTeamMillion,
      fundFromTab1: fundFromTotal,
      fundFromTotal,
      topPct,
      eligibleCount,
      eligibleTotalSum
    };
  }

  function fmtVndShort(vnd) {
    if (vnd === null || vnd === undefined || !Number.isFinite(Number(vnd))) return '—';
    return `${Math.round(Number(vnd)).toLocaleString('vi-VN')} đ`;
  }

  function buildStaffTableBodyAndFooterHtml(stats) {
    const hasFund = stats.fundTeamMillion !== null && stats.fundTeamMillion > 0;
    const isFilteredTop = stats.topPct < 100 && stats.eligibleCount < stats.totalStaff;
    const topPctLabel = fmtTopPctClean(stats.topPct);
    const sumTeamStr = String(Math.round(stats.teamTotalSum * 100) / 100);
    const eligibleSumStr = String(Math.round(stats.eligibleTotalSum * 100) / 100);

    const q = stripVn(rwState.staffSearch || '').trim();
    const visibleRows = q
      ? stats.rows.filter((r) => stripVn(`${r.code} ${r.name} ${r.role || ''}`).includes(q))
      : stats.rows;

    const showCutoffLine = isFilteredTop && !q
      && ((rwState.staffSortKey || 'sum') === 'sum' || rwState.staffSortKey === 'avg')
      && rwState.staffSortDir !== 'asc';
    const firstExcludedIdx = showCutoffLine ? visibleRows.findIndex((r) => !r.isEligible) : -1;
    const colSpanTotal = 6;

    const rowsHtml = visibleRows.map((r, rowIdx) => {
      const rankCls = r.rank === 1 ? 'is-top1' : (r.rank === 2 ? 'is-top2' : (r.rank === 3 ? 'is-top3' : ''));
      const rankTxt = r.rank === 1 ? '🥇 1' : (r.rank === 2 ? '🥈 2' : (r.rank === 3 ? '🥉 3' : `#${r.rank}`));
      const sumStr = String(Math.round(r.sumRecognized * 100) / 100);
      const isOpen = Boolean(rwState.staffExpandedKeys[r.key]);
      const chipsHtml = r.tierChips.length
        ? r.tierChips.map((ch) => `<span class="sk-rwnv-tier-chip ${ch.tone}">${ch.count}×${esc(fmtCoeffShort(ch.coeff))}</span>`).join('')
        : '<span class="sk-sum-muted">Chưa có NH ≥ 1.0</span>';

      const sumTone = r.sumRecognized >= stats.teamAvgPerStaff && r.sumRecognized > 0 ? 'is-pass' : (r.sumRecognized > 0 ? 'is-near' : 'is-miss');
      let rewardCellHtml = '';
      if (!r.isEligible) {
        rewardCellHtml = `<span class="sk-rwnv-out-tag">Ngoài Top ${esc(topPctLabel)}%</span>`;
      } else if (hasFund && r.estRewardVnd !== null) {
        rewardCellHtml = `<strong style="color:#15803d;">${esc(fmtVndShort(r.estRewardVnd))}</strong> <span class="sk-rw-rec-sub">(${r.sharePct.toFixed(1)}%)</span>`;
      } else {
        rewardCellHtml = `<strong>${r.sharePct.toFixed(1)}%</strong> <span class="sk-rw-rec-sub">(tỷ lệ)</span>`;
      }

      const rowCls = [
        'sk-rwnv-row',
        isOpen ? 'is-open' : '',
        !r.isEligible ? 'is-rwnv-excluded' : '',
        rowIdx === firstExcludedIdx ? 'is-rwnv-cutoff' : ''
      ].filter(Boolean).join(' ');

      let detailTr = '';
      if (isOpen) {
        const sortedDetails = [...r.details].sort((a, b) => (b.counted - a.counted) || ((b.projPct || -1) - (a.projPct || -1)));
        const itemsHtml = sortedDetails.map((d) => {
          const pctTxt = d.projPct !== null ? fmtPct1(d.projPct) : '—';
          const cTxt = d.counted > 0 ? (d.tier.isTiered ? fmtCoeffShort(d.counted) : d.counted.toFixed(3)) : '0';
          return `
            <div class="sk-rwnv-det-item ${d.counted > 0 ? d.tier.tone : 'is-zero'}">
              <span class="sk-rwnv-det-name">${esc(d.progName)}</span>
              <span class="sk-rwnv-det-nums">${pctTxt} → <strong>${cTxt}</strong></span>
            </div>`;
        }).join('');
        detailTr = `
          <tr class="sk-rwnv-detail-row">
            <td colspan="${colSpanTotal}">
              <div class="sk-rwnv-detail-box">
                <div class="sk-rwnv-detail-head">📋 Chi tiết hệ số từng ngành hàng của <strong>${esc(r.name)}</strong> (${r.tieredCount}/${r.totalCols} NH đạt ≥ 1.0 • Tổng <strong>${sumStr}</strong>):</div>
                <div class="sk-rwnv-detail-grid">${itemsHtml}</div>
              </div>
            </td>
          </tr>`;
      }

      return `
        <tr class="${rowCls}" data-rwnv-toggle="${esc(r.key)}" title="Bấm để xem chi tiết hệ số từng ngành hàng">
          <td class="sk-nv-td-rank"><span class="sk-nv-rank-badge ${rankCls}">${rankTxt}</span></td>
          <td class="sk-td-col-name sk-sum-td-name">
            <div class="sk-td-prog-cell">
              <span class="sk-nv-rank-badge sk-nv-rank-mob ${rankCls}">${rankTxt}</span>
              <span class="sk-nv-meta-pills">
                ${r.code ? `<span class="sk-nv-code-pill">${esc(r.code)}</span>` : '<span class="sk-td-dot is-near"></span>'}
              </span>
              <span class="sk-td-prog-name">${esc(r.name)}</span>
              <span class="sk-rwnv-expand-ico">${isOpen ? '▴' : '▾'}</span>
            </div>
          </td>
          <td class="sk-td-num"><strong>${r.tieredCount}/${r.totalCols}</strong></td>
          <td class="sk-rwnv-td-chips"><div class="sk-rwnv-chip-wrap">${chipsHtml}</div></td>
          <td class="sk-td-num"><span class="sk-rwnv-sum-pill ${sumTone}">${sumStr}</span></td>
          <td class="sk-td-num" data-rwnv-reward-cell="${esc(r.key)}">${rewardCellHtml}</td>
        </tr>${detailTr}`;
    }).join('');

    const tbodyHtml = rowsHtml || `<tr><td colspan="${colSpanTotal}" style="text-align:center;padding:22px;color:#64748b;">Không có nhân viên nào phù hợp từ khóa tìm kiếm.</td></tr>`;
    const tfootHtml = (!q && visibleRows.length > 0)
      ? `<tr class="sk-sum-foot-row">
          <td class="sk-nv-td-rank">Σ</td>
          <td class="sk-td-col-name sk-sum-td-name"><strong>${isFilteredTop ? `TỔNG (Top ${esc(topPctLabel)}%: ${stats.eligibleCount}/${stats.totalStaff} NV)` : `TỔNG / TB (${stats.totalStaff} NV)`}</strong></td>
          <td class="sk-td-num"><strong>${stats.teamTotalTiered} lượt</strong></td>
          <td><strong>${stats.teamTotalCapped} lượt kịch trần ${esc(fmtCoeffShort(stats.topCoeff))}</strong></td>
          <td class="sk-td-num">${isFilteredTop ? `<strong class="sk-rw-foot-score">${eligibleSumStr}</strong> <span class="sk-rw-rec-sub">(Top ${esc(topPctLabel)}% / ${sumTeamStr})</span>` : `<strong class="sk-rw-foot-score">${sumTeamStr}</strong> <span class="sk-rw-rec-sub">(TB ${stats.teamAvgPerStaff})</span>`}</td>
          <td class="sk-td-num" id="skRwNvFootReward">${hasFund ? `<strong style="color:#15803d;">${esc(fmtVndShort(Math.round(stats.fundTeamMillion * 1000000)))}</strong>${isFilteredTop ? ` <span class="sk-rw-rec-sub">(${stats.eligibleCount}/${stats.totalStaff} NV)</span>` : ''}` : `<strong>100%</strong> <span class="sk-rw-rec-sub">(${isFilteredTop ? `Top ${esc(topPctLabel)}%: ${stats.eligibleCount} NV` : 'nhập quỹ'})</span>`}</td>
        </tr>`
      : '';

    return { tbodyHtml, tfootHtml, isFilteredTop, topPctLabel, hasFund };
  }

  function bindStaffRowToggles(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    container.querySelectorAll('[data-rwnv-toggle]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const k = tr.getAttribute('data-rwnv-toggle');
        if (!k) return;
        rwState.staffExpandedKeys[k] = !rwState.staffExpandedKeys[k];
        updateStaffDynamicDomInPlace({ rebuildTable: true });
      });
    });
  }

  function updateStaffDynamicDomInPlace(opts = {}) {
    const tbody = document.getElementById('skRwNvTbody');
    const tfoot = document.getElementById('skRwNvTfoot');
    const teamAmtEl = document.getElementById('skRwNvSplitTeamAmt');
    if (!tbody || !teamAmtEl) return false;

    const cfg = getActiveRuleConfig();
    const stats = computeStaffRewardRuleStats(cfg);
    if (!stats.hasData || !stats.rows.length) return false;

    const activeId = getActiveElId();
    const setAmt = (id, vnd) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = vnd !== null ? `<strong>${esc(fmtVndShort(vnd))}</strong>` : '<span class="sk-rwnv-split-empty">—</span>';
    };
    setAmt('skRwNvSplitTeamAmt', stats.splitTeamVnd);
    setAmt('skRwNvSplitMgrAmt', stats.splitManagerVnd);
    setAmt('skRwNvSplitShiftAmt', stats.splitShiftVnd);
    setAmt('skRwNvSplitStoreAmt', stats.splitStoreFundVnd);

    const totalInp = document.getElementById('skRwNvTotalFundInput');
    if (totalInp && activeId !== 'skRwNvTotalFundInput') {
      const formatted = formatVndLiveInput(rwState.fundInput);
      if (totalInp.value !== formatted) totalInp.value = formatted;
    }

    const staffFundInpEl = document.getElementById('skRwNvFundInput');
    if (staffFundInpEl && activeId !== 'skRwNvFundInput') {
      const manualVal = formatVndLiveInput(rwState.staffFundInput);
      if (staffFundInpEl.value !== manualVal) staffFundInpEl.value = manualVal;
      staffFundInpEl.placeholder = stats.autoStaffFundVnd !== null
        ? formatVndLiveInput(String(stats.autoStaffFundVnd))
        : 'VD: 9.000.000';
    }
    const autoHintEl = document.getElementById('skRwNvFundAutoHint');
    if (autoHintEl) {
      autoHintEl.textContent = stats.fundFromTotal
        ? `(tự lấy từ Tập Thể NV Siêu Thị: ${fmtVndShort(stats.autoStaffFundVnd)})`
        : '';
      if (autoHintEl.style) autoHintEl.style.display = stats.fundFromTotal ? '' : 'none';
    }

    const topInp = document.getElementById('skRwNvTopPctInput');
    if (topInp && activeId !== 'skRwNvTopPctInput') {
      if (topInp.value !== rwState.staffTopPctInput) topInp.value = rwState.staffTopPctInput;
    }

    const isFilteredTop = stats.topPct < 100 && stats.eligibleCount < stats.totalStaff;
    const topPctLabel = fmtTopPctClean(stats.topPct);
    const pctCountEl = document.getElementById('skRwNvTopPctCount');
    if (pctCountEl) {
      pctCountEl.textContent = `${stats.eligibleCount}/${stats.totalStaff} NV`;
      if (pctCountEl.classList && typeof pctCountEl.classList.toggle === 'function') {
        pctCountEl.classList.toggle('is-filtered', isFilteredTop);
      }
    }
    const subTopEl = document.getElementById('skRwNvSubTopTag');
    if (subTopEl) {
      subTopEl.textContent = isFilteredTop ? `🏆 Chia Top ${topPctLabel}% (${stats.eligibleCount}/${stats.totalStaff} NV)` : '';
      if (subTopEl.style) subTopEl.style.display = isFilteredTop ? '' : 'none';
    }
    const cardEl = document.getElementById('skStaffRewardRuleCard');
    if (cardEl && typeof cardEl.querySelectorAll === 'function') {
      cardEl.querySelectorAll('[data-rwnv-toppct]').forEach((btn) => {
        const v = Number(btn.getAttribute('data-rwnv-toppct'));
        if (btn.classList && typeof btn.classList.toggle === 'function') {
          btn.classList.toggle('is-active', stats.topPct === v);
        }
      });
    }

    if (opts.rewardsOnly && typeof tbody.querySelectorAll === 'function') {
      const hasFund = stats.fundTeamMillion !== null && stats.fundTeamMillion > 0;
      const byKey = new Map();
      stats.rows.forEach((r) => byKey.set(String(r.key), r));
      tbody.querySelectorAll('[data-rwnv-reward-cell]').forEach((td) => {
        const r = byKey.get(td.getAttribute('data-rwnv-reward-cell') || '');
        if (!r) return;
        if (!r.isEligible) {
          td.innerHTML = `<span class="sk-rwnv-out-tag">Ngoài Top ${esc(topPctLabel)}%</span>`;
        } else if (hasFund && r.estRewardVnd !== null) {
          td.innerHTML = `<strong style="color:#15803d;">${esc(fmtVndShort(r.estRewardVnd))}</strong> <span class="sk-rw-rec-sub">(${r.sharePct.toFixed(1)}%)</span>`;
        } else {
          td.innerHTML = `<strong>${r.sharePct.toFixed(1)}%</strong> <span class="sk-rw-rec-sub">(tỷ lệ)</span>`;
        }
      });
      const footReward = document.getElementById('skRwNvFootReward');
      if (footReward) {
        footReward.innerHTML = hasFund
          ? `<strong style="color:#15803d;">${esc(fmtVndShort(Math.round(stats.fundTeamMillion * 1000000)))}</strong>${isFilteredTop ? ` <span class="sk-rw-rec-sub">(${stats.eligibleCount}/${stats.totalStaff} NV)</span>` : ''}`
          : `<strong>100%</strong> <span class="sk-rw-rec-sub">(${isFilteredTop ? `Top ${esc(topPctLabel)}%: ${stats.eligibleCount} NV` : 'nhập quỹ'})</span>`;
      }
      return true;
    }

    const built = buildStaffTableBodyAndFooterHtml(stats);
    tbody.innerHTML = built.tbodyHtml;
    if (tfoot) tfoot.innerHTML = built.tfootHtml;
    bindStaffRowToggles(tbody);
    return true;
  }

  function renderStaff() {
    const host = document.getElementById('skStaffRewardRuleHost');
    if (!host) return;

    const activeId = getActiveElId();
    if ((activeId === 'skRwNvTotalFundInput' || activeId === 'skRwNvFundInput' || activeId === 'skRwNvTopPctInput' || activeId === 'skRwNvSearchInput')
        && updateStaffDynamicDomInPlace({
          rebuildTable: activeId !== 'skRwNvTotalFundInput' && activeId !== 'skRwNvFundInput',
          rewardsOnly: activeId === 'skRwNvTotalFundInput' || activeId === 'skRwNvFundInput'
        })) {
      return;
    }

    const st = getStoreState();
    const storeCode = st.storeCode || '';
    loadStorePref(storeCode);

    const cfg = getActiveRuleConfig();
    const stats = computeStaffRewardRuleStats(cfg);
    if (!stats.hasData || !stats.rows.length) {
      host.classList.remove('is-visible');
      host.innerHTML = '';
      return;
    }

    host.classList.add('is-visible');
    const isCustom = isCustomRuleConfig(cfg);
    const built = buildStaffTableBodyAndFooterHtml(stats);
    const { tbodyHtml, tfootHtml, isFilteredTop, topPctLabel } = built;

    const sortIco = (k) => {
      if ((rwState.staffSortKey || 'sum') !== k) return '<span class="sk-sum-sort-ico is-idle">⇅</span>';
      return `<span class="sk-sum-sort-ico is-active">${rwState.staffSortDir === 'asc' ? '▲' : '▼'}</span>`;
    };

    // Dải tra cứu bậc hệ số đang áp dụng
    const tiersDesc = cfg.tiers.map((t, idx) => ({ t, idx })).reverse();
    const scaleItems = tiersDesc.map(({ t, idx }) => {
      const isTop = idx === cfg.tiers.length - 1;
      const nxt = cfg.tiers[idx + 1];
      const lbl = isTop ? `≥ ${fmtPctClean(t.minPct)}` : `${fmtPctClean(t.minPct)}–${fmtPctClean(nxt.minPct)}`;
      const tone = toneForTierIndex(idx, cfg.tiers.length);
      return `
        <div class="sk-rw-scale-chip ${tone} has-items">
          <span class="sk-rw-scale-rng">${esc(lbl)}</span>
          <strong class="sk-rw-scale-val">${esc(fmtCoeffShort(t.coeff))}</strong>
        </div>`;
    });
    scaleItems.push(`
      <div class="sk-rw-scale-chip is-sub has-items">
        <span class="sk-rw-scale-rng">&lt; ${esc(fmtPctClean(stats.firstMinPct))}</span>
        <strong class="sk-rw-scale-val">${cfg.subMode === 'zero' ? '0' : 'Thực tế'}</strong>
      </div>`);

    host.innerHTML = `
      <section class="sk-td-card sk-nv-card sk-rw-card sk-rwnv-card" id="skStaffRewardRuleCard">
        <div class="sk-td-header">
          <div class="sk-td-header-left">
            <h4 class="sk-td-title">🏅 5. HỆ SỐ THI ĐUA NHÂN VIÊN (RULE 2027)</h4>
            <div class="sk-td-sub">
              ${stats.storeCode ? `<span>🏬 MÃ ST: ${esc(stats.storeCode)}</span>` : ''}
              <span>👤 ${stats.totalStaff} NV × ${stats.totalCols} ngành hàng</span>
              <span>⚖️ ${cfg.subMode === 'zero' ? 'Chỉ cộng hệ số từ 1.0 trở lên' : `Cộng cả % thực tế < ${fmtPctClean(stats.firstMinPct)}`}</span>
              <span id="skRwNvSubTopTag"${isFilteredTop ? '' : ' style="display:none;"'}>${isFilteredTop ? `🏆 Chia Top ${esc(topPctLabel)}% (${stats.eligibleCount}/${stats.totalStaff} NV)` : ''}</span>
            </div>
          </div>
          <div class="sk-td-header-actions sk-rw-header-actions">
            <button type="button" class="sk-btn sk-btn-sm sk-btn-primary" id="skRwNvBtnConfig">⚙️ Cấu hình hệ số${isCustom ? ' •' : ''}</button>
            <button type="button" class="sk-btn sk-btn-sm sk-btn-blue" id="skRwNvBtnExportPng">📸 Xuất ảnh PNG</button>
            <button type="button" class="sk-btn sk-btn-sm" id="skRwNvBtnToggle">${rwState.staffCollapsed ? '🔽 Mở bảng' : '🔼 Thu gọn'}</button>
          </div>
        </div>

        ${rwState.staffCollapsed ? '' : `
        <!-- 1. TỈ LỆ CHIA THƯỞNG (thay thế 4 ô tổng kết theo biểu mẫu) -->
        <div class="sk-rwnv-split-card">
          <div class="sk-rwnv-split-head">
            <h5 class="sk-rwnv-split-title">1. TỈ LỆ CHIA THƯỞNG</h5>
            <label class="sk-rwnv-total-input-wrap" for="skRwNvTotalFundInput">
              <span>Tổng thưởng (VNĐ):</span>
              <input type="text" inputmode="numeric" id="skRwNvTotalFundInput" class="sk-input sk-rwnv-total-input"
                value="${esc(formatVndLiveInput(rwState.fundInput))}" placeholder="VD: 30.000.000"
                aria-label="Nhập tổng thưởng siêu thị (VNĐ)">
            </label>
          </div>
          <div class="sk-rwnv-split-table-wrap">
            <table class="sk-rwnv-split-table">
              <tbody>
                <tr class="is-team">
                  <td class="sk-rwnv-split-name">Tập Thể Nhân Viên Siêu Thị</td>
                  <td class="sk-rwnv-split-pct"><strong>30%</strong> <span class="sk-rwnv-split-note">(1/2 của 60%)</span></td>
                  <td class="sk-rwnv-split-amt" id="skRwNvSplitTeamAmt">${stats.splitTeamVnd !== null ? `<strong>${esc(fmtVndShort(stats.splitTeamVnd))}</strong>` : '<span class="sk-rwnv-split-empty">—</span>'}</td>
                </tr>
                <tr class="is-mgr">
                  <td class="sk-rwnv-split-name">Quản Lý</td>
                  <td class="sk-rwnv-split-pct"><strong>30%</strong></td>
                  <td class="sk-rwnv-split-amt" id="skRwNvSplitMgrAmt">${stats.splitManagerVnd !== null ? `<strong>${esc(fmtVndShort(stats.splitManagerVnd))}</strong>` : '<span class="sk-rwnv-split-empty">—</span>'}</td>
                </tr>
                <tr class="is-shift">
                  <td class="sk-rwnv-split-name">All Trưởng Ca</td>
                  <td class="sk-rwnv-split-pct"><strong>10%</strong></td>
                  <td class="sk-rwnv-split-amt" id="skRwNvSplitShiftAmt">${stats.splitShiftVnd !== null ? `<strong>${esc(fmtVndShort(stats.splitShiftVnd))}</strong>` : '<span class="sk-rwnv-split-empty">—</span>'}</td>
                </tr>
                <tr class="is-store-fund">
                  <td class="sk-rwnv-split-name">Quỹ Siêu Thị</td>
                  <td class="sk-rwnv-split-pct"><span class="sk-rwnv-split-subratio"><strong>30%</strong> <span class="sk-rwnv-split-note">(1/2 Tập Thể Nhân Viên Siêu Thị)</span></span></td>
                  <td class="sk-rwnv-split-amt" id="skRwNvSplitStoreAmt">${stats.splitStoreFundVnd !== null ? `<strong>${esc(fmtVndShort(stats.splitStoreFundVnd))}</strong>` : '<span class="sk-rwnv-split-empty">—</span>'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- Dải bậc hệ số đang áp dụng chung với Tab 1 (đã ẩn theo yêu cầu) -->
        <div class="sk-rw-scale-wrap" hidden style="display:none;">
          <div class="sk-rw-scale-head">
            <div class="sk-rw-scale-title">⚖️ Bậc Hệ Số Đang Áp Dụng (dùng chung với Sức Khoẻ Siêu Thị)${isCustom ? ' <span class="sk-rw-custom-tag">Đã tùy chỉnh</span>' : ''}:</div>
            <button type="button" class="sk-rw-rule-toggle" id="skRwNvBtnConfigInline">⚙️ Chỉnh hệ số</button>
          </div>
          <div class="sk-rw-scale-grid" style="--rw-scale-cols:${Math.min(8, cfg.tiers.length + 1)};">${scaleItems.join('')}</div>
        </div>

        <!-- Thanh nhập Quỹ thưởng chia NV, Top % chia thưởng & tìm kiếm -->
        <div class="sk-td-toolbar sk-rwnv-toolbar">
          <div class="sk-rwnv-fund-controls">
            <label class="sk-rw-fund-input-wrap" for="skRwNvFundInput" title="Mặc định lấy theo Tập Thể Nhân Viên Siêu Thị (30% Tổng thưởng), anh có thể gõ tay thay đổi nếu cần">
              <span>💰 Quỹ thưởng chia NV (VNĐ):</span>
              <input type="text" inputmode="numeric" id="skRwNvFundInput" class="sk-input sk-rw-fund-input"
                value="${esc(formatVndLiveInput(rwState.staffFundInput))}"
                placeholder="${stats.autoStaffFundVnd !== null ? esc(formatVndLiveInput(String(stats.autoStaffFundVnd))) : 'VD: 9.000.000'}"
                aria-label="Quỹ thưởng chia nhân viên (VNĐ)">
              <span id="skRwNvFundAutoHint" class="sk-rw-rec-sub"${stats.fundFromTotal ? '' : ' style="display:none;"'}>${stats.fundFromTotal ? `(tự lấy từ Tập Thể NV Siêu Thị: ${esc(fmtVndShort(stats.autoStaffFundVnd))})` : ''}</span>
            </label>
            <div class="sk-rwnv-toppct-wrap" title="Nhập % danh sách nhân viên đứng đầu được chia thưởng (VD: 50 = Top 50%, 100 = toàn bộ NV)">
              <label class="sk-rw-fund-input-wrap" for="skRwNvTopPctInput">
                <span>🏆 Top chia thưởng:</span>
                <span class="sk-rwnv-pct-field">
                  <input type="text" inputmode="decimal" id="skRwNvTopPctInput" class="sk-input sk-rw-toppct-input"
                    value="${esc(rwState.staffTopPctInput)}" placeholder="100" aria-label="Phần trăm Top nhân viên được chia thưởng">
                  <span class="sk-rwnv-pct-unit">%</span>
                </span>
              </label>
              <div class="sk-rwnv-pct-presets" role="group" aria-label="Chọn nhanh Top chia thưởng">
                <button type="button" class="sk-rwnv-pct-preset${stats.topPct === 50 ? ' is-active' : ''}" data-rwnv-toppct="50">50%</button>
                <button type="button" class="sk-rwnv-pct-preset${stats.topPct === 100 ? ' is-active' : ''}" data-rwnv-toppct="100">100%</button>
              </div>
              <span id="skRwNvTopPctCount" class="sk-rwnv-pct-count${isFilteredTop ? ' is-filtered' : ''}">${stats.eligibleCount}/${stats.totalStaff} NV</span>
            </div>
          </div>
          <div class="sk-nv-toolbar-right">
            <input type="search" id="skRwNvSearchInput" class="sk-input sk-ta-search"
              value="${esc(rwState.staffSearch)}" placeholder="🔍 Tìm mã NV hoặc tên...">
          </div>
        </div>

        <!-- Bảng Hệ Số Thi Đua từng Nhân Viên -->
        <div class="sk-td-table-scroll sk-sum-table-scroll">
          <table class="sk-td-table sk-nv-table sk-sum-table sk-rwnv-table">
            <thead>
              <tr>
                <th class="sk-nv-th-rank"><span class="sk-th-desk">HẠNG</span><span class="sk-th-mob">#</span></th>
                <th class="sk-sum-th-sort sk-sum-th-name${rwState.staffSortKey === 'name' ? ' is-sorted' : ''}" data-rwnv-sort="name">MÃ NV &amp; HỌ TÊN ${sortIco('name')}</th>
                <th class="sk-td-num sk-sum-th-sort${rwState.staffSortKey === 'dat' ? ' is-sorted' : ''}" data-rwnv-sort="dat">ĐẠT (≥ 1.0) ${sortIco('dat')}</th>
                <th>CHI TIẾT BẬC HỆ SỐ <span style="font-weight:600;color:#64748b;font-size:0.68rem;">(bấm dòng để mở)</span></th>
                <th class="sk-td-num sk-sum-th-sort${rwState.staffSortKey === 'sum' ? ' is-sorted' : ''}" data-rwnv-sort="sum">TỔNG HỆ SỐ ${sortIco('sum')}</th>
                <th class="sk-td-num sk-sum-th-sort${rwState.staffSortKey === 'avg' ? ' is-sorted' : ''}" data-rwnv-sort="avg" title="Thưởng = (Hệ số NV / Tổng hệ số) × Quỹ thưởng">THƯỞNG DỰ KIẾN ${sortIco('avg')}</th>
              </tr>
            </thead>
            <tbody id="skRwNvTbody">${tbodyHtml}</tbody>
            <tfoot id="skRwNvTfoot">${tfootHtml}</tfoot>
          </table>
        </div>`}
      </section>`;

    host.querySelectorAll('[data-rwnv-sort]').forEach((th) => {
      th.addEventListener('click', () => {
        const nextKey = th.getAttribute('data-rwnv-sort') || 'sum';
        if (rwState.staffSortKey === nextKey) {
          rwState.staffSortDir = rwState.staffSortDir === 'desc' ? 'asc' : 'desc';
        } else {
          rwState.staffSortKey = nextKey;
          rwState.staffSortDir = nextKey === 'name' ? 'asc' : 'desc';
        }
        renderStaff();
      });
    });

    bindStaffRowToggles(document.getElementById('skRwNvTbody') || host);

    const searchInp = document.getElementById('skRwNvSearchInput');
    if (searchInp) {
      searchInp.addEventListener('input', () => {
        rwState.staffSearch = searchInp.value || '';
        if (!updateStaffDynamicDomInPlace({ rebuildTable: true })) {
          renderStaff();
        }
      });
    }

    const totalFundInp = document.getElementById('skRwNvTotalFundInput');
    if (totalFundInp) {
      totalFundInp.addEventListener('input', () => {
        const rawVal = totalFundInp.value || '';
        const rawCaret = totalFundInp.selectionStart ?? rawVal.length;
        const digitsBefore = rawVal.slice(0, rawCaret).replace(/\D+/g, '').length;
        const formatted = formatVndLiveInput(rawVal);
        rwState.fundInput = formatted;
        rwState.staffFundInput = '';
        if (totalFundInp.value !== formatted) {
          totalFundInp.value = formatted;
          const nextPos = caretAfterDigits(formatted, digitsBefore);
          try { totalFundInp.setSelectionRange(nextPos, nextPos); } catch (e) { }
        }
        if (!updateStaffDynamicDomInPlace({ rewardsOnly: true })) {
          renderStaff();
        }
        updateTab1SplitDomInPlace();
        scheduleRewardPrefsCloudSync(false);
      });
      totalFundInp.addEventListener('blur', () => {
        scheduleRewardPrefsCloudSync(true);
      });
      totalFundInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          scheduleRewardPrefsCloudSync(true);
        }
      });
    }

    const staffFundInp = document.getElementById('skRwNvFundInput');
    if (staffFundInp) {
      staffFundInp.addEventListener('input', () => {
        const rawVal = staffFundInp.value || '';
        const rawCaret = staffFundInp.selectionStart ?? rawVal.length;
        const digitsBefore = rawVal.slice(0, rawCaret).replace(/\D+/g, '').length;
        const formatted = formatVndLiveInput(rawVal);
        rwState.staffFundInput = formatted;
        if (staffFundInp.value !== formatted) {
          staffFundInp.value = formatted;
          const nextPos = caretAfterDigits(formatted, digitsBefore);
          try { staffFundInp.setSelectionRange(nextPos, nextPos); } catch (e) { }
        }
        if (!updateStaffDynamicDomInPlace({ rewardsOnly: true })) {
          renderStaff();
        }
        scheduleRewardPrefsCloudSync(false);
      });
      staffFundInp.addEventListener('blur', () => {
        scheduleRewardPrefsCloudSync(true);
      });
      staffFundInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          scheduleRewardPrefsCloudSync(true);
        }
      });
    }

    const topPctInp = document.getElementById('skRwNvTopPctInput');
    if (topPctInp) {
      topPctInp.addEventListener('input', () => {
        const rawVal = topPctInp.value || '';
        const rawCaret = topPctInp.selectionStart ?? rawVal.length;
        const cleanedBefore = sanitizeTopPctInput(rawVal.slice(0, rawCaret));
        const cleaned = sanitizeTopPctInput(rawVal);
        rwState.staffTopPctInput = cleaned;
        if (topPctInp.value !== cleaned) {
          topPctInp.value = cleaned;
          const nextPos = Math.min(cleanedBefore.length, cleaned.length);
          try { topPctInp.setSelectionRange(nextPos, nextPos); } catch (e) { }
        }
        if (!updateStaffDynamicDomInPlace({ rebuildTable: true })) {
          renderStaff();
        }
        scheduleRewardPrefsCloudSync(false);
      });
      topPctInp.addEventListener('blur', () => {
        const normalized = fmtTopPctClean(parseTopPct(rwState.staffTopPctInput));
        if (rwState.staffTopPctInput !== normalized) {
          rwState.staffTopPctInput = normalized;
          topPctInp.value = normalized;
          if (!updateStaffDynamicDomInPlace({ rebuildTable: true })) {
            renderStaff();
          }
        }
        scheduleRewardPrefsCloudSync(true);
      });
    }

    host.querySelectorAll('[data-rwnv-toppct]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-rwnv-toppct') || '100';
        rwState.staffTopPctInput = val;
        if (!updateStaffDynamicDomInPlace({ rebuildTable: true })) {
          renderStaff();
        }
        scheduleRewardPrefsCloudSync(true);
      });
    });

    const btnCfg = document.getElementById('skRwNvBtnConfig');
    if (btnCfg) btnCfg.addEventListener('click', openConfigModal);
    const btnCfgInline = document.getElementById('skRwNvBtnConfigInline');
    if (btnCfgInline) btnCfgInline.addEventListener('click', openConfigModal);
    const btnToggle = document.getElementById('skRwNvBtnToggle');
    if (btnToggle) {
      btnToggle.addEventListener('click', () => {
        rwState.staffCollapsed = !rwState.staffCollapsed;
        renderStaff();
      });
    }
    const btnPng = document.getElementById('skRwNvBtnExportPng');
    if (btnPng) btnPng.addEventListener('click', exportStaffRewardPng);
  }

  async function exportStaffRewardPng() {
    const cfg = getActiveRuleConfig();
    const stats = computeStaffRewardRuleStats(cfg);
    if (!stats.hasData || !stats.rows.length) return;

    const FONT = '"UTM Avo", "Be Vietnam Pro", Arial, sans-serif';
    if (document.fonts) {
      try {
        const sample = 'HỆ SỐ THI ĐUA NHÂN VIÊN RULE 2027 · 18.5';
        await Promise.all([
          document.fonts.load('700 13.5px "UTM Avo"', sample),
          document.fonts.load('700 15.5px "UTM Avo"', sample),
          document.fonts.load('700 20px "UTM Avo"', sample),
          document.fonts.ready
        ]);
      } catch (e) { }
    }

    const rows = stats.rows;
    const hasFund = stats.fundTeamMillion !== null && stats.fundTeamMillion > 0;
    const isFilteredTop = stats.topPct < 100 && stats.eligibleCount < stats.totalStaff;
    const topPctLabel = fmtTopPctClean(stats.topPct);
    const sumTeamStr = String(Math.round(stats.teamTotalSum * 100) / 100);
    const eligibleSumStr = String(Math.round(stats.eligibleTotalSum * 100) / 100);
    const showCutoffLine = isFilteredTop
      && ((rwState.staffSortKey || 'sum') === 'sum' || rwState.staffSortKey === 'avg')
      && rwState.staffSortDir !== 'asc';
    const firstExcludedIdx = showCutoffLine ? rows.findIndex((r) => !r.isEligible) : -1;

    const DPR = 2;
    const W = 1080;
    const padX = 20;
    const innerW = W - padX * 2;
    const bannerH = 84;
    const scaleBarH = 34;
    const tblHeadH = 42;
    const rowH = 44;
    const footH = 46;

    const scaleY = 18 + bannerH + 12;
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
    ctx.fillText('🏅 5. HỆ SỐ THI ĐUA NHÂN VIÊN (RULE 2027)', padX + 22, 18 + 35);

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = `700 13px ${FONT}`;
    const subParts = [
      stats.storeCode ? `MÃ ST: ${stats.storeCode}` : '',
      `${stats.totalStaff} NV × ${stats.totalCols} ngành hàng`,
      cfg.subMode === 'zero' ? 'Chỉ cộng hệ số từ 1.0 trở lên' : `Cộng cả % thực tế < ${fmtPctClean(stats.firstMinPct)}`,
      isFilteredTop ? `Chia Top ${topPctLabel}% (${stats.eligibleCount}/${stats.totalStaff} NV)` : '',
      hasFund ? `Quỹ chia NV: ${fmtVndShort(Math.round(stats.fundTeamMillion * 1000000))}` : ''
    ].filter(Boolean);
    ctx.fillText(subParts.join('  •  '), padX + 22, 18 + 63, innerW - 44);

    // Scale strip
    rrect(ctx, padX, scaleY, innerW, scaleBarH, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.stroke();
    const scaleSegs = [`<${fmtPctClean(stats.firstMinPct)}: ${cfg.subMode === 'zero' ? '0' : 'Thực tế'}`];
    cfg.tiers.forEach((t, idx) => {
      const isTop = idx === cfg.tiers.length - 1;
      const nxt = cfg.tiers[idx + 1];
      const rng = isTop ? `≥${fmtPctClean(t.minPct)}` : `${fmtPctClean(t.minPct)}–${fmtPctClean(nxt.minPct)}`;
      scaleSegs.push(`${rng}: ${fmtCoeffShort(t.coeff)}`);
    });
    ctx.fillStyle = '#1e3a8a';
    ctx.font = `700 11.5px ${FONT}`;
    ctx.fillText(`Hệ số ghi nhận:  ${scaleSegs.join('   |   ')}`, padX + 14, scaleY + 21, innerW - 28);

    // Table
    ctx.save();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(padX, tblY, innerW, tblHeadH);

    const xRank = padX + 30;
    const xName = padX + 64;
    const xDatRight = padX + 430;
    const xChipsLeft = padX + 452;
    const xSumRight = padX + innerW - 185;
    const xRewardRight = padX + innerW - 18;

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 12.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('HẠNG', xRank, tblY + 26);
    ctx.textAlign = 'left';
    ctx.fillText('MÃ NV & HỌ TÊN', xName, tblY + 26);
    ctx.textAlign = 'right';
    ctx.fillText('ĐẠT (≥1.0)', xDatRight, tblY + 26);
    ctx.textAlign = 'left';
    ctx.fillText('CHI TIẾT BẬC HỆ SỐ', xChipsLeft, tblY + 26);
    ctx.textAlign = 'right';
    ctx.fillText('TỔNG HỆ SỐ', xSumRight, tblY + 26);
    ctx.fillText(hasFund ? 'THƯỞNG DỰ KIẾN' : 'TỶ LỆ HỆ SỐ', xRewardRight, tblY + 26);
    ctx.textAlign = 'left';

    rows.forEach((r, idx) => {
      const y = tblY + tblHeadH + idx * rowH;
      const isExcluded = !r.isEligible;
      if (isExcluded) {
        ctx.fillStyle = idx % 2 === 1 ? '#f1f5f9' : '#f8fafc';
        ctx.fillRect(padX, y, innerW, rowH);
      } else if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(padX, y, innerW, rowH);
      }
      if (idx === firstExcludedIdx) {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(W - padX, y);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(W - padX, y);
        ctx.stroke();
      }

      ctx.fillStyle = isExcluded ? '#94a3b8' : (r.rank <= 3 ? '#b45309' : '#475569');
      ctx.font = `700 14.5px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`#${r.rank}`, xRank, y + 27);
      ctx.textAlign = 'left';

      let nx = xName;
      if (r.code) {
        ctx.font = `700 12.5px ${FONT}`;
        const cw = Math.max(60, Math.ceil(ctx.measureText(r.code).width) + 12);
        rrect(ctx, nx, y + 10, cw, 23, 6);
        ctx.fillStyle = isExcluded ? '#e2e8f0' : '#eff6ff';
        ctx.fill();
        ctx.fillStyle = isExcluded ? '#64748b' : '#1d4ed8';
        ctx.textAlign = 'center';
        ctx.fillText(r.code, nx + cw / 2, y + 26);
        ctx.textAlign = 'left';
        nx += cw + 8;
      }
      ctx.fillStyle = isExcluded ? '#64748b' : '#0f172a';
      ctx.font = `700 14.5px ${FONT}`;
      ctx.fillText(r.name, nx, y + 27, Math.max(100, xDatRight - 80 - nx));

      ctx.textAlign = 'right';
      ctx.fillStyle = isExcluded ? '#64748b' : '#0f172a';
      ctx.font = `700 14px ${FONT}`;
      ctx.fillText(`${r.tieredCount}/${r.totalCols}`, xDatRight, y + 27);

      ctx.textAlign = 'left';
      const chipTxt = r.tierChips.length
        ? r.tierChips.map((ch) => `${ch.count}×${fmtCoeffShort(ch.coeff)}`).join('  •  ')
        : '—';
      ctx.fillStyle = isExcluded ? '#94a3b8' : (r.tierChips.length ? '#334155' : '#94a3b8');
      ctx.font = `700 12.5px ${FONT}`;
      ctx.fillText(chipTxt, xChipsLeft, y + 27, Math.max(120, xSumRight - 96 - xChipsLeft));

      const sumStr = String(Math.round(r.sumRecognized * 100) / 100);
      const pw = 76;
      const pillBg = isExcluded
        ? '#e2e8f0'
        : (r.sumRecognized >= stats.teamAvgPerStaff && r.sumRecognized > 0 ? '#dcfce7' : (r.sumRecognized > 0 ? '#dbeafe' : '#fee2e2'));
      const pillFg = isExcluded
        ? '#64748b'
        : (r.sumRecognized >= stats.teamAvgPerStaff && r.sumRecognized > 0 ? '#15803d' : (r.sumRecognized > 0 ? '#1d4ed8' : '#dc2626'));
      rrect(ctx, xSumRight - pw, y + 9, pw, 26, 13);
      ctx.fillStyle = pillBg;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = pillFg;
      ctx.font = `700 14.5px ${FONT}`;
      ctx.fillText(sumStr, xSumRight - pw / 2, y + 27);

      ctx.textAlign = 'right';
      if (isExcluded) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `700 12px ${FONT}`;
        ctx.fillText(`Ngoài Top ${topPctLabel}%`, xRewardRight, y + 27);
      } else if (hasFund && r.estRewardVnd !== null) {
        ctx.fillStyle = '#15803d';
        ctx.font = `700 13.5px ${FONT}`;
        ctx.fillText(`${fmtVndShort(r.estRewardVnd)}`, xRewardRight, y + 27);
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.font = `700 13.5px ${FONT}`;
        ctx.fillText(`${r.sharePct.toFixed(1)}%`, xRewardRight, y + 27);
      }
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
    ctx.fillText('Σ', xRank, fy + 28);
    ctx.textAlign = 'left';
    const footLbl = isFilteredTop
      ? `TỔNG (Top ${topPctLabel}%: ${stats.eligibleCount}/${stats.totalStaff} NV)`
      : `TỔNG / TB (${stats.totalStaff} NV)`;
    ctx.fillText(footLbl, xName, fy + 28, Math.max(140, xDatRight - 84 - xName));
    ctx.textAlign = 'right';
    ctx.fillText(`${stats.teamTotalTiered} lượt`, xDatRight, fy + 28);
    ctx.textAlign = 'left';
    ctx.fillText(`${stats.teamTotalCapped} lượt kịch trần ${fmtCoeffShort(stats.topCoeff)}`, xChipsLeft, fy + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1d4ed8';
    ctx.font = `700 15.5px ${FONT}`;
    ctx.fillText(isFilteredTop ? `${eligibleSumStr} / ${sumTeamStr}` : sumTeamStr, xSumRight, fy + 28);
    ctx.fillStyle = hasFund ? '#15803d' : '#1e3a8a';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(hasFund ? fmtVndShort(Math.round(stats.fundTeamMillion * 1000000)) : '100%', xRewardRight, fy + 28);

    ctx.restore();
    rrect(ctx, padX, tblY, innerW, tblH, 14);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const dataUrl = canvas.toDataURL('image/png');
    if (window.SucKhoeModule && typeof window.SucKhoeModule.openPngPreview === 'function') {
      window.SucKhoeModule.openPngPreview({
        title: `Xem Trước Ảnh Hệ Số Thi Đua Nhân Viên 2027${stats.storeCode ? ` — ST ${stats.storeCode}` : ''}`,
        fileName: 'he-so-thi-dua-nhan-vien-2027.png',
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
    computeStaffRewardRuleStats,
    openConfigModal,
    closeConfigModal,
    exportRewardRulePng,
    exportStaffRewardPng,
    render,
    renderStaff,
    getRuleConfig: () => getActiveRuleConfig(),
    getRewardPrefs,
    setRewardPrefs,
    setRuleConfig: (raw) => {
      rwState.ruleConfig = (raw && Number(raw.updatedAt) > 0)
        ? normalizeRuleConfig(raw)
        : cloneDefaultRuleConfig();
      render();
      renderStaff();
      return rwState.ruleConfig;
    },
    clearRuleConfig: () => {
      if (rwPrefsSyncTimer) {
        clearTimeout(rwPrefsSyncTimer);
        rwPrefsSyncTimer = null;
      }
      rwState.ruleConfig = cloneDefaultRuleConfig();
      rwState.loadedPrefStore = '';
      rwState.selectedChannel = '';
      rwState.fundInput = '';
      rwState.staffFundInput = '';
      rwState.staffTopPctInput = '100';
      rwState.prefsUpdatedAt = 0;
      rwState.staffExpandedKeys = {};
      render();
      renderStaff();
    }
  };
})();
