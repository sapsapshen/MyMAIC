#!/usr/bin/env node
/**
 * Import SILS sources into MyMAIC for the pure-Next single-process runtime:
 *  - public/sils-assets/            static JS/CSS/images/vendor (served by Next)
 *  - src/lib/sils-pages/pages.json  server-rendered HTML fragments + script lists
 *  - sils/                          SILS source project (content sources, scripts, reference backend)
 *
 * Usage: node scripts/import-sils-assets.mjs [sourceDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(process.argv[2] || path.join(ROOT, 'sils-source-input'));
const PUB = path.join(ROOT, 'public', 'sils-assets');
const PAGES_JSON = path.join(ROOT, 'src', 'lib', 'sils-pages', 'pages.json');
const SILS_DIR = path.join(ROOT, 'sils');

if (!fs.existsSync(path.join(SRC, 'assets', 'content.js'))) {
  console.error(`Source assets/content.js not found in ${SRC}`);
  process.exit(1);
}

// 1. Copy static assets into public/sils-assets
if (!process.env.SKIP_ASSETS_COPY) {
  fs.rmSync(PUB, { recursive: true, force: true });
  fs.cpSync(path.join(SRC, 'assets'), PUB, { recursive: true });
}

const API_NAMES = '(session|logout|wishes|entries|chapters|exercises|leads|ask|analytics|admin|certificate)';
const apiRe = new RegExp(`(['"\`])\\/api\\/${API_NAMES}(?=[/'"?]|$)`, 'g');

function rewriteJs(text) {
  let out = text.replace(apiRe, '$1/api/sils/$2');
  // asset paths inside JS strings and template HTML
  out = out
    .replace(/src="assets\//g, 'src="/sils-assets/')
    .replace(/src='assets\//g, "src='/sils-assets/")
    .replace(/href="assets\//g, 'href="/sils-assets/')
    .replace(/href='assets\//g, "href='/sils-assets/")
    .replace(/(['"`])assets\//g, '$1/sils-assets/')
    .replace(/src=\\"assets\//g, 'src=\\"/sils-assets/')
    .replace(/href=\\"assets\//g, 'href=\\"/sils-assets/')
    .split('http' + '://120.53.222.178/practice?').join('/practice?');
  return out;
}

function walk(dir, cb) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, cb);
    else cb(p);
  }
}

let jsCount = 0, cssCount = 0;
if (!process.env.SKIP_JS_REWRITE) walk(PUB, (p) => {
  const ext = path.extname(p).toLowerCase();
  if (ext === '.js') {
    fs.writeFileSync(p, rewriteJs(fs.readFileSync(p, 'utf8')), 'utf8');
    jsCount++;
  } else if (ext === '.css') {
    const t = fs.readFileSync(p, 'utf8').replace(/url\((['"]?)\/assets\//gi, 'url($1/sils-assets/');
    fs.writeFileSync(p, t, 'utf8');
    cssCount++;
  }
});

// 2. Build page templates
const PAGE_MAP = {
  index: 'index.html',
  courses: 'courses.html',
  teams: 'assets/teams.html',
  cases: 'assets/cases.html',
  certificate: 'assets/certificate.html',
  analytics: 'assets/analytics.html',
  admin: 'assets/admin.html',
};

function rewriteHref(raw, isIndex) {
  let v = raw.trim();
  if (!v || v.startsWith('javascript:') || v.startsWith('mailto:') || v.startsWith('data:')) return raw;
  if (v.startsWith('http' + '://120.53.222.178/practice?')) return v.replace('http' + '://120.53.222.178', '');
  if (v.startsWith('/sils-assets/') || v.startsWith('/api/')) return v;
  if (v.startsWith('assets/')) return '/sils-assets/' + v.slice('assets/'.length);
  if (v.startsWith('/assets/')) return '/sils-assets/' + v.slice('/assets/'.length);
  if (v.startsWith('/auth/login')) return '/auth?redirect=' + encodeURIComponent(isIndex ? '/learn' : '/learn');

  const hashIdx = v.indexOf('#');
  const h = hashIdx >= 0 ? v.slice(hashIdx) : '';
  const p = (hashIdx >= 0 ? v.slice(0, hashIdx) : v).replace(/\/+$/, '');

  if (!p) {
    // pure hash (#chapter-7 or #contents)
    return isIndex ? (h || '#home') : ('/learn' + (h || '#home'));
  }
  const pl = p.toLowerCase();
  if (pl === '/index.html' || pl === '/index.htm' || pl === 'index.html' || pl === '/') return '/learn' + h;
  if (pl === '/courses' || pl === '/courses.html' || pl === 'courses.html') return '/learn/courses' + h;
  if (pl === '/teams' || pl === '/teams.html') return '/learn/teams' + h;
  if (pl === '/cases' || pl === '/cases.html') return '/learn/cases' + h;
  if (pl === '/certificate') return '/learn/certificate' + h;
  if (pl === '/analytics') return '/learn/analytics' + h;
  if (pl === '/admin') return '/learn/admin' + h;
  return v;
}

function processHtmlFragment(frag, isIndex, inlineScripts, scripts) {
  // Remove script tags, collecting them
  let html = frag.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_m, attrs, code) => {
    const srcMatch = /\bsrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
    if (srcMatch) {
      const srcVal = srcMatch[2] !== undefined ? srcMatch[2] : srcMatch[3];
      const mapped = rewriteHref(srcVal, isIndex);
      scripts.push(mapped.startsWith('/') ? mapped : '/sils-assets/' + mapped.replace(/^\/+/, ''));
    } else if (code.trim()) {
      inlineScripts.push(code);
    }
    return '';
  });

  // Remove SILS own footers (MyMAIC renders SubscribeFooter below)
  html = html.replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, '');
  // Remove SILS own login page blocks if any inside body
  html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');

  // Rewrite attributes on tags (and style tags separately)
  html = html.replace(/(<style\b[^>]*>[\s\S]*?<\/style>)|(<(?!style\b|!--)[^>]*>)/gi, (full, styleBlock, tag) => {
    if (styleBlock) return styleBlock.replace(/url\((['"]?)\/assets\//gi, 'url($1/sils-assets/');
    return tag.replace(/\b(href|src|poster)=("([^"]*)"|'([^']*)')/gi, (m, attr, _q, dq, sq) => {
      const val = dq !== undefined ? dq : sq;
      const mapped = attr.toLowerCase() === 'href' ? rewriteHref(val, isIndex) : rewriteHref(val, isIndex);
      const quote = dq !== undefined ? '"' : "'";
      return `${attr}=${quote}${mapped}${quote}`;
    });
  });
  return html;
}

const pagesOut = {};
for (const [key, rel] of Object.entries(PAGE_MAP)) {
  const filePath = path.join(SRC, rel);
  const raw = fs.readFileSync(filePath, 'utf8');
  const isIndex = key === 'index';

  // Collect stylesheet links and inline styles from head in document order
  const headMatch = raw.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i);
  const headHtml = headMatch ? headMatch[1] : '';
  const styleParts = [];
  for (const m of headHtml.matchAll(/(<link\b[^>]*rel=("|')stylesheet\2[^>]*>|<style\b[^>]*>[\s\S]*?<\/style>)/gi)) {
    let tag = m[0];
    tag = tag.replace(/\bhref=("([^"]*)"|'([^']*)')/gi, (mm, q, a, b) => {
      const val = a !== undefined ? a : b;
      return `href="${rewriteHref(val, isIndex)}"`;
    });
    styleParts.push(tag);
  }

  // Collect ALL scripts across the whole document in order
  const scripts = [];
  const inlineScripts = [];
  for (const m of raw.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1], code = m[2];
    const srcMatch = /\bsrc\s*=\s*("([^"]*)"|'([^']*)')/i.exec(attrs);
    if (srcMatch) {
      const srcVal = srcMatch[2] !== undefined ? srcMatch[2] : srcMatch[3];
      const mapped = rewriteHref(srcVal, isIndex);
      scripts.push(mapped.startsWith('/') ? mapped : '/sils-assets/' + mapped.replace(/^\/+/g, ''));
    } else if (code.trim()) {
      inlineScripts.push(code);
    }
  }

  const bodyMatch = raw.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let bodyInner = bodyMatch ? bodyMatch[1] : raw;
  // remove scripts and style blocks from body markup (styles already collected above)
  bodyInner = bodyInner.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  bodyInner = bodyInner.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  bodyInner = bodyInner.replace(/<link\b[^>]*>/gi, '');
  bodyInner = processHtmlFragment(bodyInner, isIndex, [], []);

  pagesOut[key] = { html: styleParts.join('\n') + '\n' + bodyInner, scripts, inlineScripts };
  console.log(`page ${key}: html=${(pagesOut[key].html.length / 1024).toFixed(1)}KB scripts=${scripts.length} inline=${inlineScripts.length}`);
}

fs.mkdirSync(path.dirname(PAGES_JSON), { recursive: true });
fs.writeFileSync(PAGES_JSON, JSON.stringify(pagesOut), 'utf8');

// 3. Preserve SILS source project under sils/ (without duplicated assets which live in public/sils-assets)
fs.rmSync(SILS_DIR, { recursive: true, force: true });
fs.mkdirSync(SILS_DIR, { recursive: true });
const copyList = ['app.py', 'accounts.py', 'requirements.txt', 'Dockerfile', 'Dockerfile', 'CONTRIBUTING.md', 'AUTH-AND-DISCUSSION.md', 'content', 'chapters', 'scripts', 'tests', 'docs'];
for (const item of copyList) {
  const s = path.join(SRC, item);
  if (!fs.existsSync(s)) continue;
  fs.cpSync(s, path.join(SILS_DIR, item), { recursive: true });
}
fs.writeFileSync(path.join(SILS_DIR, 'README-MERGED.md'), `# SILS 源码已并入 MyMAIC\n\n- 运行时：纯 Next.js 单进程。教材页面位于 \`src/app/learn/\`，API 位于 \`src/app/api/sils/\`（TypeScript 实现，PostgreSQL 存储，共用 MyMAIC 账号）。\n- 静态资源与原 \`assets/\` 对应目录：\`public/sils-assets/\`。\n- 本目录保留原 SILS 内容源（\`content/source-html\`、练习 JSON）、构建脚本（\`scripts/\`）与原 Python 参考实现（\`app.py\`），原 Python 服务已不在生产运行。\n- 修改教材源或资源后，可运行 \`node scripts/import-sils-assets.mjs sils\` 重新导入页面与静态资源（注意该脚本以源目录含 assets/ 为前提，维护时以 \`public/sils-assets/\` 为准）。\n`, 'utf8');

console.log(`Done: copied assets (${jsCount} JS rewritten, ${cssCount} CSS), pages.json and sils/ sources.`);
