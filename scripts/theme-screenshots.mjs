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

const ROUTES = ['', 'practice', 'pricing', 'explore', 'settings', 'mentor', 'auth', 'guide'];

async function run() {
  const browser = await chromium.launch({ headless: true });

  for (const theme of ['campus-light', 'charter-navy']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    for (const route of ROUTES) {
      await page.goto(`${baseUrl}/${route}`, { waitUntil: 'networkidle' });
      await setTheme(page, theme);
      await page.waitForTimeout(700);
      await screenshot(page, `${theme}-${route || 'home'}`);
    }
    await context.close();
  }

  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
