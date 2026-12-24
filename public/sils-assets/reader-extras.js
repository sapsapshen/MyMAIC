/* Reader extras: bookmarks, key-point review + "ask this chapter" AI.
 *
 * Kept out of paper.js on purpose: paper.js owns routing and rendering, and a
 * failure here must not take the reader down. Everything is guarded, and the
 * buttons only appear once a chapter is on screen.
 */
(() => {
  'use strict';
  const STORE = 'sils.bookmarks.v1';
  const COPY = {
    zh: {
      bookmark: '收藏', saved: '已收藏', bookmarks: '我的收藏', empty: '还没有收藏。读到一个想回看的章节时，点「收藏」。',
      remove: '移除', review: '复习', reviewPoints: '复习要点', reviewEmpty: '暂时没有可列出的要点，先回到原文读一遍吧。',
      backToBookmarks: '返回收藏', chapterLabel: '第 {n} 章',
      ask: '问 AI', askTitle: '问这一章', askPlaceholder: '例如：这一章的方法在什么情况下会失效？',
      send: '提问', thinking: '正在读这一章…', failed: 'AI 暂时不可用，请稍后再试。', tooShort: '问题太短了。',
      askDisabled: 'AI 问答尚未开放，可以先阅读本章原文。',
      close: '关闭', noChapter: '请先打开一章再提问。', open: '打开',
    },
    en: {
      bookmark: 'Save', saved: 'Saved', bookmarks: 'Saved chapters', empty: 'Nothing saved yet. Use “Save” on a chapter you want to revisit.',
      remove: 'Remove', review: 'Review', reviewPoints: 'Review points', reviewEmpty: 'No key points to list yet. Go back to the chapter for a read-through.',
      backToBookmarks: 'Back to saved chapters', chapterLabel: 'Chapter {n}',
      ask: 'Ask AI', askTitle: 'Ask this chapter', askPlaceholder: 'e.g. When does the method in this chapter break down?',
      send: 'Ask', thinking: 'Reading the chapter…', failed: 'AI is unavailable. Please try again.', tooShort: 'That question is too short.',
      askDisabled: 'AI Q&A is not enabled yet. The chapter text is available to read.',
      close: 'Close', noChapter: 'Open a chapter before asking.', open: 'Open',
    },
    es: {
      bookmark: 'Guardar', saved: 'Guardado', bookmarks: 'Capítulos guardados', empty: 'Aún no hay nada guardado. Usa «Guardar» en un capítulo que quieras repasar.',
      remove: 'Quitar', review: 'Repasar', reviewPoints: 'Puntos clave para repasar', reviewEmpty: 'Aún no hay puntos clave que listar. Vuelve al capítulo para repasarlo.',
      backToBookmarks: 'Volver a guardados', chapterLabel: 'Capítulo {n}',
      ask: 'Preguntar a la IA', askTitle: 'Pregunta sobre este capítulo', askPlaceholder: 'p. ej. ¿Cuándo falla el método de este capítulo?',
      send: 'Preguntar', thinking: 'Leyendo el capítulo…', failed: 'La IA no está disponible. Inténtalo de nuevo.', tooShort: 'La pregunta es demasiado corta.',
      askDisabled: 'Las preguntas con IA aún no están activas. Puedes leer el texto del capítulo.',
      close: 'Cerrar', noChapter: 'Abre un capítulo antes de preguntar.', open: 'Abrir',
    },
  };
  const lang = () => (window.MSI18N && window.MSI18N.lang) || 'zh';
  const t = (key, vars) => {
    let value = (COPY[lang()] || COPY.zh)[key];
    if (typeof value !== 'string') value = COPY.zh[key] || key;
    if (!vars) return value;
    for (const name of Object.keys(vars)) value = value.split('{' + name + '}').join(String(vars[name]));
    return value;
  };

  const read = () => {
    try { return JSON.parse(localStorage.getItem(STORE) || '[]').filter((x) => x && x.id); }
    catch { return []; }
  };
  const write = (list) => {
    try { localStorage.setItem(STORE, JSON.stringify(list.slice(-120))); } catch { /* storage disabled */ }
  };
  const currentId = () => {
    const match = location.hash.match(/chapter-(\d+)/);
    return match ? `chapter-${Number(match[1])}` : '';
  };
  const currentTitle = () => (document.getElementById('chapterTitle')?.textContent || '').trim();
  const chapterHref = (id) => `#${id}`;
  const chapterNumber = (id) => Number(String(id).replace(/^chapter-/, ''));
  const chapterLabel = (item) => t('chapterLabel', { n: chapterNumber(item.id) });
  const chapterKey = (id) => 'chapterTitle.' + String(chapterNumber(id)).padStart(2, '0');
  const articleKey = (text) => String(text).replace(/\s+/g, ' ').trim();
  function chapterTitleFor(item) {
    const i18n = window.MSI18N;
    const key = chapterKey(item.id);
    if (i18n && typeof i18n.has === 'function' && i18n.has(key)) return i18n.t(key);
    return item.title || item.id;
  }
  function articleMap(chapterId) {
    const pack = window.MS_ARTICLE && window.MS_ARTICLE[lang()];
    return (pack && pack[chapterId]) || null;
  }

  function style() {
    if (document.getElementById('readerExtrasStyle')) return;
    const el = document.createElement('style');
    el.id = 'readerExtrasStyle';
    el.textContent = `
      .re-panel{position:fixed;right:18px;bottom:18px;z-index:80;width:min(380px,calc(100vw - 24px));max-height:70vh;overflow:auto;
        background:var(--surface,#fff);color:var(--ink,#171412);border:1px solid var(--line,rgba(23,20,18,.16));border-radius:16px;
        box-shadow:0 18px 50px rgba(0,0,0,.18);padding:16px;font:14px/1.6 system-ui,sans-serif}
      .re-panel[hidden]{display:none}
      .re-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
      .re-head h2{font-size:16px;margin:0}
      .re-x{border:0;background:transparent;color:inherit;font-size:20px;cursor:pointer;line-height:1}
      .re-list{list-style:none;margin:0;padding:0;display:grid;gap:8px}
      .re-item{display:flex;gap:8px;justify-content:space-between;align-items:flex-start;border-bottom:1px solid var(--line,rgba(0,0,0,.08));padding-bottom:8px}
      .re-item a{color:inherit;text-decoration:none;font-weight:600}
      .re-item-actions{display:flex;gap:8px;flex-shrink:0}
      .re-item button{border:0;background:transparent;color:#b42318;cursor:pointer;font-size:12px;padding:0}
      .re-item .re-review{color:var(--brand,#8a580c)}
      .re-empty{color:var(--ink-2,#6b625c);margin:8px 0}
      .re-review-title{margin:0 0 8px;color:var(--ink-2,#6b625c)}
      .re-review-list{margin:8px 0 4px;padding-left:20px;display:grid;gap:6px}
      .re-review-list a{color:inherit;text-decoration:none}
      .re-review-list a:hover, .re-review-list a:focus-visible{text-decoration:underline}
      .re-back{margin-top:12px;border:1px solid var(--line,rgba(0,0,0,.18));background:transparent;color:inherit;border-radius:999px;padding:6px 14px;cursor:pointer}
      .re-ask textarea{width:100%;min-height:76px;resize:vertical;border:1px solid var(--line,rgba(0,0,0,.18));border-radius:10px;padding:8px 10px;font:inherit;background:transparent;color:inherit}
      .re-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:8px}
      .re-actions button{border:1px solid var(--line,rgba(0,0,0,.18));background:transparent;color:inherit;border-radius:999px;padding:6px 14px;cursor:pointer}
      .re-actions .re-primary{background:var(--brand,#8a580c);border-color:transparent;color:#fff}
      .re-actions button:disabled{opacity:.55;cursor:not-allowed}
      .re-answer{white-space:pre-wrap;margin-top:10px;border-top:1px solid var(--line,rgba(0,0,0,.08));padding-top:10px}
      .re-status{font-size:12px;color:var(--ink-2,#6b625c);margin-top:6px}
      .re-tools{display:inline-flex;gap:6px;margin-left:6px}
      @media(max-width:640px){.re-panel{right:8px;bottom:8px;max-height:76vh}}
    `;
    document.head.appendChild(el);
  }

  function syncBookmarkButton() {
    const saved = document.querySelector('[data-re-bookmark]');
    if (!saved) return;
    const on = read().some((x) => x.id === currentId());
    saved.textContent = t(on ? 'saved' : 'bookmark');
    saved.setAttribute('aria-pressed', String(on));
  }

  function buttons() {
    const tools = document.querySelector('.reading-tools');
    if (!tools) return;
    const existing = tools.querySelector('.re-tools');
    if (existing) {
      const shelf = existing.querySelector('[data-re-shelf]');
      const ask = existing.querySelector('[data-re-ask]');
      if (shelf) shelf.textContent = t('bookmarks');
      if (ask) ask.textContent = t('ask');
      syncBookmarkButton();
      return;
    }
    const saved = document.createElement('button');
    saved.type = 'button';
    saved.dataset.reBookmark = '1';
    saved.addEventListener('click', () => {
      const id = currentId();
      if (!id) return;
      const list = read();
      const exists = list.some((x) => x.id === id);
      const next = exists ? list.filter((x) => x.id !== id) : [...list, { id, title: currentTitle(), at: Date.now() }];
      write(next);
      syncBookmarkButton();
      if (panelMode === 'bookmarks' && panel && !panel.hidden) renderBookmarks();
    });
    const shelf = document.createElement('button');
    shelf.type = 'button';
    shelf.dataset.reShelf = '1';
    shelf.addEventListener('click', () => togglePanel());
    const ask = document.createElement('button');
    ask.type = 'button';
    ask.dataset.reAsk = '1';
    ask.addEventListener('click', () => openAsk());
    const wrap = document.createElement('span');
    wrap.className = 're-tools';
    wrap.append(saved, shelf, ask);
    tools.appendChild(wrap);
    syncBookmarkButton();
    shelf.textContent = t('bookmarks');
    ask.textContent = t('ask');
  }

  let panel;
  let panelMode = '';
  let reviewItem = null;
  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement('section');
    panel.className = 're-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    document.body.appendChild(panel);
    return panel;
  }

  function panelHead(titleText) {
    const head = document.createElement('div');
    head.className = 're-head';
    const title = document.createElement('h2');
    title.textContent = titleText;
    const close = document.createElement('button');
    close.className = 're-x';
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', t('close'));
    close.addEventListener('click', () => { panel.hidden = true; panelMode = ''; });
    head.append(title, close);
    return head;
  }

  function renderBookmarks() {
    panelMode = 'bookmarks';
    reviewItem = null;
    const el = ensurePanel();
    el.replaceChildren();
    el.appendChild(panelHead(t('bookmarks')));
    const list = read().sort((a, b) => b.at - a.at);
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 're-empty';
      p.textContent = t('empty');
      el.appendChild(p);
      return;
    }
    const ul = document.createElement('ul');
    ul.className = 're-list';
    list.forEach((item) => {
      const li = document.createElement('li');
      li.className = 're-item';
      const a = document.createElement('a');
      a.href = chapterHref(item.id);
      a.textContent = `${chapterLabel(item)} · ${chapterTitleFor(item)}`;
      a.addEventListener('click', () => { location.hash = chapterHref(item.id); el.hidden = true; panelMode = ''; });
      const actions = document.createElement('div');
      actions.className = 're-item-actions';
      const review = document.createElement('button');
      review.type = 'button';
      review.className = 're-review';
      review.textContent = t('review');
      review.addEventListener('click', () => renderReview(item));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = t('remove');
      remove.addEventListener('click', () => {
        write(read().filter((x) => x.id !== item.id));
        syncBookmarkButton();
        renderBookmarks();
      });
      actions.append(review, remove);
      li.append(a, actions);
      ul.appendChild(li);
    });
    el.appendChild(ul);
  }

  function renderReview(item) {
    panelMode = 'review';
    reviewItem = item;
    const el = ensurePanel();
    el.replaceChildren();
    el.appendChild(panelHead(t('reviewPoints')));
    const label = document.createElement('p');
    label.className = 're-review-title';
    label.textContent = `${chapterLabel(item)} · ${chapterTitleFor(item)}`;
    el.appendChild(label);
    const chapter = ((window.BOOK_DATA && window.BOOK_DATA.chapters) || []).find((c) => c.id === item.id);
    const headings = chapter ? (chapter.headings || []).filter((h) => h.text && h.text.trim()) : [];
    if (!headings.length) {
      const p = document.createElement('p');
      p.className = 're-empty';
      p.textContent = t('reviewEmpty');
      el.appendChild(p);
    } else {
      const map = articleMap(item.id);
      const list = document.createElement('ol');
      list.className = 're-review-list';
      headings.forEach((heading) => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        const key = articleKey(heading.text);
        const translated = map && typeof map[key] === 'string' ? map[key] : heading.text;
        a.href = `#${item.id}/${heading.id}`;
        a.textContent = translated;
        a.addEventListener('click', () => { el.hidden = true; panelMode = ''; });
        li.appendChild(a);
        list.appendChild(li);
      });
      el.appendChild(list);
    }
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 're-back';
    back.textContent = t('backToBookmarks');
    back.addEventListener('click', renderBookmarks);
    el.appendChild(back);
  }

  function togglePanel() {
    const el = ensurePanel();
    if (!el.hidden && panelMode === 'bookmarks') { el.hidden = true; panelMode = ''; return; }
    renderBookmarks();
    el.hidden = false;
  }

  let askEnabled = null;
  function checkAskEnabled() {
    if (askEnabled !== null) return Promise.resolve(askEnabled);
    if (typeof fetch !== 'function') return Promise.resolve(null);
    return fetch('/api/sils/session', { credentials: 'same-origin' })
      .then((response) => (response && response.ok ? response.json() : null))
      .then((data) => {
        if (data && typeof data.askEnabled === 'boolean') askEnabled = data.askEnabled;
        return askEnabled;
      })
      .catch(() => null);
  }

  function openAsk() {
    const id = currentId();
    if (!id) { window.alert(t('noChapter')); return; }
    panelMode = 'ask';
    reviewItem = null;
    const el = ensurePanel();
    el.replaceChildren();
    el.appendChild(panelHead(t('askTitle')));
    const form = document.createElement('form');
    form.className = 're-ask';
    const area = document.createElement('textarea');
    area.placeholder = t('askPlaceholder');
    area.required = true;
    const actions = document.createElement('div');
    actions.className = 're-actions';
    const send = document.createElement('button');
    send.type = 'submit'; send.className = 're-primary'; send.textContent = t('send');
    actions.appendChild(send);
    const status = document.createElement('p');
    status.className = 're-status';
    const answer = document.createElement('div');
    answer.className = 're-answer';
    form.append(area, actions, status);
    el.append(form, answer);
    el.hidden = false;
    area.focus();
    checkAskEnabled().then((enabled) => {
      if (enabled === false && panelMode === 'ask') {
        status.textContent = t('askDisabled');
        send.disabled = true;
        area.disabled = true;
      }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const question = area.value.trim();
      if (question.length < 3) { status.textContent = t('tooShort'); return; }
      send.disabled = true;
      status.textContent = t('thinking');
      answer.textContent = '';
      try {
        const response = await fetch('/api/sils/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, chapter: id, language: lang() }),
        });
        if (response.status === 503) {
          askEnabled = false;
          status.textContent = t('askDisabled');
          return;
        }
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.answer) throw new Error('failed');
        answer.textContent = payload.answer;
        status.textContent = '';
      } catch {
        status.textContent = t('failed');
      } finally {
        if (askEnabled !== false) send.disabled = false;
      }
    });
  }

  function boot() {
    style();
    const sync = () => {
      buttons();
      syncBookmarkButton();
      if (panel && !panel.hidden) {
        if (panelMode === 'bookmarks') renderBookmarks();
        else if (panelMode === 'review' && reviewItem) renderReview(reviewItem);
      }
    };
    sync();
    window.addEventListener('hashchange', () => setTimeout(sync, 80));
    if (window.MSI18N && window.MSI18N.on) window.MSI18N.on(sync);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
