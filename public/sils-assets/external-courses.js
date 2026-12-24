/**
 * SILS extended-courses page renderer.
 *
 * Self-contained on purpose: it does not touch paper.js routing or BOOK_DATA,
 * so the 41-chapter reader stays untouched. Language preference reuses the
 * same localStorage key as the main site (SILS.language).
 */
(function () {
  'use strict';

  var DATA = window.EXTERNAL_COURSES;
  var STORAGE_KEY = 'SILS.language';
  var LANGS = ['zh', 'en', 'es'];
  var LANG_NAMES = { zh: '中文', en: 'English', es: 'Español' };
  var filter = 'all';

  function currentLang() {
    var saved = '';
    try { saved = localStorage.getItem(STORAGE_KEY) || ''; } catch (_) { /* storage disabled */ }
    saved = saved.toLowerCase();
    if (saved.indexOf('zh') === 0) return 'zh';
    if (saved.indexOf('es') === 0) return 'es';
    if (saved.indexOf('en') === 0) return 'en';
    return 'zh';
  }

  function ui() { return DATA.ui[currentLang()] || DATA.ui.zh; }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /* 语言状态由站点共享的 i18n.js 持有（同一存储键、同一套三语）：本页不再自己
     写存储、不再 reload、不再改 <html lang>（交给 i18n，en 统一成 en-US），只跟通知重绘。 */
  function renderHeader() {
    setText('backLink', '← ' + ui().back);
    var backEl = document.getElementById('backLink');
    if (backEl) backEl.setAttribute('href', '/learn');
  }

  function renderFilters() {
    if (!document.getElementById('filters')) return;
    var labels = ui();
    var options = [
      { key: 'all', label: labels.filterAll },
      { key: 'shared', label: labels.filterShared },
      { key: 'sils', label: labels.filterSils },
      { key: 'mymaic', label: labels.filterMymaic }
    ];
    document.getElementById('filters').innerHTML = options.map(function (opt) {
      return '<button type="button" data-filter="' + opt.key + '"' +
        (opt.key === filter ? ' aria-pressed="true" class="is-active"' : ' aria-pressed="false"') +
        '>' + esc(opt.label) + '</button>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#filters button'), function (btn) {
      btn.addEventListener('click', function () { filter = btn.dataset.filter; render(); });
    });
  }

  function renderCourses() {
    var labels = ui();
    var lang = currentLang();
    var list = DATA.courses.filter(function (course) {
      if (filter === 'all') return true;
      return course.audience === filter || course.audience === 'shared';
    });

    if (!list.length) {
      document.getElementById('courseGrid').innerHTML = '<p class="empty">' + esc(labels.empty) + '</p>';
      return;
    }

    document.getElementById('courseGrid').innerHTML = list.map(function (course) {
      var chapters = course.silsChapters.map(function (n) {
        return '<a href="/learn#chapter-' + n + '">' + String(n).padStart(2, '0') + '</a>';
      }).join('');
      return '<article class="course-card">' +
        '<div class="course-top"><span class="course-repo">' + esc(course.repo) + '</span>' +
        '<span class="course-license">' + esc(labels.license) + ': ' + esc(course.license) + '</span></div>' +
        '<h2>' + esc((course.title[lang] || course.title.zh)) + '</h2>' +
        '<p class="course-summary">' + esc((course.summary[lang] || course.summary.zh)) + '</p>' +
        '<dl class="course-meta">' +
        '<div><dt>' + esc(labels.lessons) + '</dt><dd>' + esc(course.lessons) + '</dd></div>' +
        '<div><dt>' + esc(labels.language) + '</dt><dd>' + esc(course.languages) + '</dd></div>' +
        '<div><dt>' + esc(labels.stars) + '</dt><dd>' + course.stars.toLocaleString('en-US') + '</dd></div>' +
        '<div><dt>' + esc(labels.relevance) + '</dt><dd>SILS ' + course.relevance.sils + '/5 · MyMAIC ' + course.relevance.mymaic + '/5</dd></div>' +
        '</dl>' +
        '<p class="course-chapters"><span>' + esc(labels.chapters) + ':</span>' + chapters + '</p>' +
        '<a class="course-open" href="' + esc(course.url) + '" target="_blank" rel="noopener noreferrer">' +
        esc(labels.openRepo) + '</a>' +
        (course.mymaicUrl ? '<a class="course-open course-open--mymaic" href="' + esc(course.mymaicUrl) + '" target="_blank" rel="noopener noreferrer">' +
        esc(labels.openInMymaic || '在 MyMAIC 生成这节课 ↗') + '</a>' : '') +
        '</article>';
    }).join('');
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function render() {
    if (!document.getElementById('courseGrid')) return;
    var labels = ui();
    document.title = labels.pageTitle + ' · MyMAIC';
    setText('pageTitle', labels.pageTitle);
    setText('pageSubtitle', labels.pageSubtitle);
    setText('policy', labels.policy);
    setText('sharedNote', labels.sharedNote || '');
    setText('verified', labels.verified + ': ' + DATA.verifiedOn);
    renderHeader();
    renderFilters();
    renderCourses();
  }

  if (!DATA) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
  else render();
  /* 头部下拉框一换语言就重绘本页正文（i18n 先写存储再通知，currentLang 读到的已是最新值）。 */
  if (window.MSI18N) window.MSI18N.on(render);
})();
