/**
 * Compliance & billing guard.
 *
 * 2026-11 审计整改（对外可售的最低门槛）：
 *   1. 免登录可见：/privacy /terms /demo 必须在 proxy 白名单里，首页 hero
 *      指向 /demo（样例课堂不能再落登录墙后面的硬编码 id）；
 *   2. 合规文案：全站页脚必须带隐私政策与服务协议链接；
 *   3. AI 生成内容显式标识：PPT 导出与视频用 PPT 的封面必须引用
 *      ai-content-label（标识被删掉等于合规回退）；
 *   4. 结账：支付宝必须排在 PayPal 之前（人民币定价的买家在国内），
 *      扫码后必须轮询订单状态自动开通，不得只留「手点刷新」；
 *   5. 数电票：发票 API 必须校验登录，且拒绝未支付订单。
 *
 * 这些约束的共同点是「无声退化」：没有任何报错，只是对外变差。守卫把它们钉住。
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function read(path: string) {
  return readFileSync(`${ROOT}src/${path}`, 'utf-8');
}

test('proxy lets privacy, terms, and the demo classroom through without login', () => {
  const proxy = read('proxy.ts');
  for (const path of ['/demo', '/privacy', '/terms']) {
    assert.match(proxy, new RegExp(`pathname.startsWith\\('${path}'\\)`), `${path} must be public`);
  }
});

test('the home hero links to the public sample classroom, not a login-walled id', () => {
  const home = read('app/page.tsx');
  assert.match(home, /href="\/demo"/, 'hero secondary CTA must point to /demo');
  assert.doesNotMatch(home, /classroom-xi68e3ai/, 'hardcoded login-walled classroom id must go');
});

test('the site footer links to privacy policy and terms of service', () => {
  const footer = read('components/subscribe-footer.tsx');
  assert.match(footer, /href="\/privacy"/);
  assert.match(footer, /href="\/terms"/);
});

test('PPT exports carry the explicit AI-generated content label', () => {
  const label = read('lib/ai-content-label.ts');
  assert.match(label, /aiContentCoverLabel/);
  assert.match(label, /aiContentNotice/);

  const classroomExport = read('lib/classroom-export.ts');
  assert.match(classroomExport, /aiContentCoverLabel\(language\)/, 'classroom PPT cover must be labeled');
  assert.match(classroomExport, /aiContentNotice\(language\)/, 'classroom PPT closing slide must carry the notice');

  const videoPpt = read('lib/server/video-ppt.ts');
  assert.match(videoPpt, /aiContentCoverLabel\(input\.language\)/, 'video PPT cover must be labeled');
});

test('alipay sorts before paypal and is the default rail on the pricing page', () => {
  const pricing = read('app/pricing/page.tsx');
  assert.match(pricing, /useState<PaymentMethodId>\('alipay'\)/, 'default payment rail must be alipay');
  const order = pricing.match(/const methodOrder: PaymentMethodId\[\] = \[(.*?)\]/)?.[1] ?? '';
  assert.ok(order.indexOf("'alipay'") < order.indexOf("'paypal'"), 'alipay must sort before paypal');
});

test('QR checkout polls the order status and activates entitlements automatically', () => {
  const pricing = read('app/pricing/page.tsx');
  assert.match(pricing, /\/api\/billing\/orders\/\$\{qrOrderId\}/, 'QR checkout must poll order status');
  assert.match(pricing, /order\?\.status === 'paid'/, 'polling must react to the paid status');
  const orderRoute = read('app/api/billing/orders/[id]/route.ts');
  assert.match(orderRoute, /getRequestSession/, 'order status route must require a session');
});

test('the invoice API refuses to run without a session and validates paid orders', () => {
  const route = read('app/api/billing/invoices/route.ts');
  assert.match(route, /getRequestSession/, 'invoice API must require a session');
  const service = read('modules/billing/invoices.ts');
  assert.match(service, /ORDER_NOT_PAID/, 'invoice requests must require a paid order');
  assert.match(service, /user_id = \$2/, 'invoice requests must be scoped to the owner');
});
