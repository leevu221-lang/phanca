(function () {
  'use strict';

  const EXT_VERSION = '1.0.0';

  function announceReady() {
    try {
      if (document.documentElement) {
        document.documentElement.dataset.ssgDmclExt = EXT_VERSION;
      }
      window.postMessage({ type: 'SSG_DMCL_EXT_READY', version: EXT_VERSION }, '*');
    } catch (e) { }
  }

  announceReady();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', announceReady);
  }

  window.addEventListener('message', (ev) => {
    if (!ev || ev.source !== window || !ev.data) return;
    const data = ev.data;
    if (data.type === 'SSG_DMCL_EXT_PING') {
      announceReady();
      return;
    }
    if (data.type !== 'SSG_DMCL_EXT_REQ' || !data.reqId) return;

    try {
      chrome.runtime.sendMessage(
        { type: 'SSG_DMCL_SEARCH', query: String(data.query || ''), forceFresh: Boolean(data.forceFresh) },
        (resp) => {
          const lastErr = chrome.runtime && chrome.runtime.lastError ? chrome.runtime.lastError.message : '';
          if (lastErr || !resp) {
            window.postMessage({
              type: 'SSG_DMCL_EXT_RES',
              reqId: data.reqId,
              ok: false,
              error: lastErr || 'Tiện ích chưa phản hồi',
              items: []
            }, '*');
            return;
          }
          window.postMessage({
            type: 'SSG_DMCL_EXT_RES',
            reqId: data.reqId,
            ok: Boolean(resp.ok),
            items: Array.isArray(resp.items) ? resp.items : [],
            error: resp.error || '',
            cached: Boolean(resp.cached)
          }, '*');
        }
      );
    } catch (err) {
      window.postMessage({
        type: 'SSG_DMCL_EXT_RES',
        reqId: data.reqId,
        ok: false,
        error: String(err && err.message ? err.message : err),
        items: []
      }, '*');
    }
  });
})();
