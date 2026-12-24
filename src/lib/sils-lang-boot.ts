/**
 * Inline, framework-independent language controller for SILS pages.
 * Runs during HTML parsing (before React hydration) so language buttons work
 * even when clicked immediately on a slow-hydrating page.
 */
export function buildSilsLangBootScript(): string {
  return `(function(){
  if (window.__silsLang) return;
  window.__silsLangHandledEvents = new WeakSet();
  window.__silsLangIntent = 0;

  function normalize(c) {
    c = String(c || '').toLowerCase();
    if (c.indexOf('en') === 0) return 'en';
    if (c.indexOf('es') === 0) return 'es';
    return 'zh';
  }

  function paintButtons(code) {
    try {
      var btns = document.querySelectorAll('[data-sils-lang]');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var on = b.getAttribute('data-sils-lang') === code;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    } catch (e) {}
  }

  window.__silsLang = function(rawCode) {
    var code = normalize(rawCode);
    var uiLang = code === 'en' ? 'en-US' : code === 'es' ? 'es-ES' : 'zh-CN';
    var intent = ++window.__silsLangIntent;

    // 1. Persist to SILS storage FIRST: i18n.js reads this key on init.
    try { localStorage.setItem('SILS.language', code); } catch (e) {}
    // 2. Persist MyMAIC UI language so top bar & left rail labels follow immediately (once React is live)
    //    and across future reloads.
    try {
      localStorage.setItem('mymaic:ui-language', uiLang);
      document.cookie = 'mymaic-ui-language=' + uiLang + '; path=/; max-age=31536000; samesite=lax';
      window.dispatchEvent(new Event('mymaic:ui-preferences-changed'));
    } catch (e) {}

    paintButtons(code);
    try { window.dispatchEvent(new CustomEvent('sils:lang-changed', { detail: code })); } catch (e) {}

    // 3. Switch ONLY after preloaded language packs are in memory (no on-demand translation or half-painted page).
    var deadline = Date.now() + 60000;
    function doSet(m) {
      try {
        Promise.resolve(m.set(code)).then(function(){
          if (intent === window.__silsLangIntent && m.lang !== code && Date.now() <= deadline) setTimeout(applyMsi, 300);
        }).catch(function(){
          if (intent === window.__silsLangIntent && Date.now() <= deadline) setTimeout(applyMsi, 300);
        });
      } catch (e) {
        if (intent === window.__silsLangIntent && Date.now() <= deadline) setTimeout(applyMsi, 300);
      }
    }
    function applyMsi() {
      if (intent !== window.__silsLangIntent || Date.now() > deadline) return;
      var m = window.MSI18N;
      var loader = window.AssetLoader;
      if (!m || (code !== 'zh' && !loader)) {
        setTimeout(applyMsi, 300);
        return;
      }
      // If packs are already preloading, await that promise so texts are ready in memory before painting.
      if (window.__silsPacksPromise) {
        window.__silsPacksPromise.then(function(){
          if (intent !== window.__silsLangIntent) return;
          doSet(m);
        }, function(){
          if (intent !== window.__silsLangIntent) return;
          doSet(m);
        });
        return;
      }
      doSet(m);
    }
    applyMsi();
  };

  // Capture-phase native handler: works even before React hydration finishes.
  document.addEventListener('click', function(ev) {
    try {
      var t = ev.target;
      var btn = t && t.closest ? t.closest('[data-sils-lang]') : null;
      if (!btn) return;
      ev.preventDefault();
      window.__silsLangHandledEvents.add(ev);
      window.__silsLang(btn.getAttribute('data-sils-lang'));
    } catch (e) {}
  }, true);

  // If a preferred non-zh language is already stored, reflect active button once DOM is parsed.
  function bootSync() {
    try {
      var saved = localStorage.getItem('SILS.language');
      if (saved) paintButtons(normalize(saved));
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootSync);
  else bootSync();
})();`;
}
