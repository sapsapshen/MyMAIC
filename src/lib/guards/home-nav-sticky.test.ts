import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * 首页导航 sticky 守卫。
 *
 * 首页是 window 滚动（110 层把 html 设为 overflow-y: scroll）。这个模型下
 * body 必须保持 overflow-y: visible —— 否则 body（foundation 层默认 auto）
 * 会变成一个从不滚动的滚动容器，sticky 的 .plat-chrome 锚在 body 里，
 * 表现为「导航栏跟着页面一起滚走」。这个退化在界面上毫无报错，只有滚一下
 * 首页才看得见，所以用文件级断言钉住。
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function read(path: string) {
  return readFileSync(`${ROOT}${path}`, 'utf-8');
}

test('homepage body never becomes a scroll container', () => {
  const source = read('src/app/styles/110-home-command-center.css');
  const rule = source.match(/body:has\(\.home-command-center\)\s*\{[^}]*\}/);
  assert.notEqual(rule, null, '110 层必须有 body:has(.home-command-center) 规则');
  assert.match(
    rule![0],
    /overflow-y:\s*visible/,
    '首页 body 必须 overflow-y: visible；auto/scroll 会让 sticky 导航跟着窗口滚走',
  );
});

test('the homepage keeps window scrolling and a sticky chrome', () => {
  const source = read('src/app/styles/110-home-command-center.css');
  assert.match(
    source,
    /html:has\(\.home-command-center\)[^{]*\{[^}]*overflow-y:\s*scroll/,
    '首页的 window 滚动模型被移除了（滚动行为会随之改变，需同步评审本守卫）',
  );
  assert.match(
    source,
    /\.plat-chrome\s*\{[^}]*position:\s*sticky/,
    '.plat-chrome 在首页不再 sticky —— 导航会失去吸顶能力',
  );
});

test('no later stylesheet re-introduces overflow on the homepage body', () => {
  // 110 之后的层（111/112/115）任何人给首页 body 写 overflow-y 都会重新破坏
  // sticky（visible + 非 visible 组合会回退成 auto），直接拦下。
  for (const file of ['111-route-quality-pass.css', '112-site-system.css', '115-apple-design-system.css']) {
    const source = read(`src/app/styles/${file}`);
    const blocks = source.match(/[^{}]*\{[^}]*\}/g) ?? [];
    const offender = blocks.find(
      (block) => /body:has\(\.home-command-center\)/.test(block) && /overflow-y:/.test(block),
    );
    assert.equal(
      offender,
      undefined,
      `${file} 给首页 body 写了 overflow-y —— 会覆盖 110 层的 visible 修复，让 sticky 导航跟着窗口滚走`,
    );
  }
});
