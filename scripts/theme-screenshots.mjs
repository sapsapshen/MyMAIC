import { chromium } from 'playwright';
import { mkdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const OUTDIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'tmp', 'theme-screenshots');
mkdirSync(OUTDIR, { recursive: true });

const baseUrl = process.env.BASE_URL || 'http://localhost:8881';

async function screenshot(page, name) {
  await page.screenshot({ path: `${OUTDIR}/${name}.png`, fullPage: true });
  console.log(`Screenshot saved: ${OUTDIR}/${name}.png`);
}

async function setTheme(page, themeId) {
  await page.evaluate((id) => {
    localStorage.setItem('mymaic-theme', JSON.stringify({ state: { themeId: id }, version: 0 }));
    document.documentElement.setAttribute('data-theme', id);
  }, themeId);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Warm theme - homepage
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await screenshot(page, 'warm-home');

  // Warm theme - practice
  await page.goto(`${baseUrl}/practice`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await screenshot(page, 'warm-practice');

  // High contrast - homepage
  await setTheme(page, 'high-contrast');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await screenshot(page, 'contrast-home');

  // High contrast - practice
  await page.goto(`${baseUrl}/practice`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await screenshot(page, 'contrast-practice');

  // Mobile warm
  await setTheme(page, 'vivid');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await screenshot(page, 'warm-home-mobile');

  // Mobile contrast
  await setTheme(page, 'high-contrast');
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);
  await screenshot(page, 'contrast-home-mobile');

  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
