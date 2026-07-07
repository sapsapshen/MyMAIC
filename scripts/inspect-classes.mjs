import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL || 'http://localhost:8881';

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  // High contrast home
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('mymaic-theme', JSON.stringify({ state: { themeId: 'high-contrast' }, version: 0 }));
    document.documentElement.setAttribute('data-theme', 'high-contrast');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const homeSelectors = [
    '.home-hero',
    '.home-stats',
    '.home-features',
    '.home-feature',
    '.home-feature__icon',
    '[class*="section"]',
    '[class*="dark"]',
    '[class*="showcase"]',
    '[class*="news"]',
  ];

  console.log('=== HOME ===');
  for (const sel of homeSelectors) {
    const els = await page.locator(sel).all();
    console.log(`\n--- ${sel} (${els.length}) ---`);
    for (let i = 0; i < Math.min(els.length, 4); i++) {
      const el = els[i];
      const className = await el.getAttribute('class');
      const computed = await el.evaluate((e) => {
        const s = window.getComputedStyle(e);
        return {
          backgroundColor: s.backgroundColor,
          color: s.color,
          borderColor: s.borderColor,
        };
      });
      console.log(`  ${className}:`, JSON.stringify(computed));
    }
  }

  // High contrast practice
  await page.goto(`${baseUrl}/practice`, { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    localStorage.setItem('mymaic-theme', JSON.stringify({ state: { themeId: 'high-contrast' }, version: 0 }));
    document.documentElement.setAttribute('data-theme', 'high-contrast');
  });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const practiceSelectors = [
    '[class*="agent"]',
    '[class*="capability"]',
    '[class*="toggle"]',
    '[class*="pill"]',
    '[class*="chip"]',
    '[class*="option"]',
    '[class*="card"]',
    '.practice',
  ];

  console.log('\n\n=== PRACTICE ===');
  for (const sel of practiceSelectors) {
    const els = await page.locator(sel).all();
    console.log(`\n--- ${sel} (${els.length}) ---`);
    for (let i = 0; i < Math.min(els.length, 5); i++) {
      const el = els[i];
      const className = await el.getAttribute('class');
      const computed = await el.evaluate((e) => {
        const s = window.getComputedStyle(e);
        return {
          backgroundColor: s.backgroundColor,
          color: s.color,
          borderColor: s.borderColor,
        };
      });
      console.log(`  ${className}:`, JSON.stringify(computed));
    }
  }

  await browser.close();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
