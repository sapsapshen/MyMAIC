import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * 苹果字体栈守卫：防止旧 UI 字体（黑体 / Montserrat / Inter）或 90 层的衬线
 * --font-display 覆盖被重新引入。字体栈统一为系统字体，不加载 webfont。
 */

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function read(path: string) {
  return readFileSync(`${ROOT}${path}`, 'utf-8');
}

const UI_FONT_FILES = [
  'src/styles/design-system/tokens.css',
  'src/styles/tokens-unified.css',
  'src/app/styles/90-redesign-global.css',
  'src/app/styles/95-platform-ui.css',
  'src/app/styles/102-oscar-apple-gaps.css',
  'src/app/styles/110-home-command-center.css',
  'src/app/styles/115-apple-design-system.css',
  'src/app/tutor/tutor.module.css',
  'src/app/pricing/pricing.module.css',
  'src/app/guide/guide.module.css',
  'src/app/settings/settings.module.css',
  'src/app/auth/page.tsx',
  'src/lib/island/content/theme.ts',
  'src/lib/island/surface.tsx',
] as const;

test('UI font stacks never use legacy sans or Chinese black-body fonts', () => {
  const banned = /Microsoft YaHei|SimHei|Heiti|黑体|Montserrat|"Inter"|'Inter'|\bInter,/;
  for (const file of UI_FONT_FILES) {
    assert.doesNotMatch(read(file), banned, `${file} 重新引入了被禁止的主 UI 字体`);
  }
});

test('tokens.css and the final Apple layer use the system Apple stack', () => {
  for (const file of ['src/styles/design-system/tokens.css', 'src/app/styles/115-apple-design-system.css']) {
    const source = read(file);
    assert.match(source, /-apple-system/, `${file} 缺少 -apple-system`);
    assert.match(source, /PingFang SC/, `${file} 缺少 PingFang SC`);
  }
});

test('the redesign body no longer overrides display typography with a serif stack', () => {
  const source = read('src/app/styles/90-redesign-global.css');
  const serifOverride = source
    .split(/\r?\n/)
    .find(
      (line) =>
        /--font-(display|body|mono)\s*:/.test(line) &&
        /(Georgia|Iowan|Palatino|Book Antiqua|(?:^|[,\s])serif\b)/.test(line),
    );
  assert.equal(
    serifOverride,
    undefined,
    'body.mymaic-redesign-body 不能再用 Georgia/Iowan 衬线字体覆盖 --font-display',
  );
  assert.match(source, /--font-display\s*:[^;]*-apple-system[^;]*PingFang SC/);
});

test('the final Apple layer keeps font smoothing on the global body', () => {
  const source = read('src/app/styles/115-apple-design-system.css');
  assert.match(source, /-webkit-font-smoothing:\s*antialiased/);
  assert.match(source, /-moz-osx-font-smoothing:\s*grayscale/);
});
