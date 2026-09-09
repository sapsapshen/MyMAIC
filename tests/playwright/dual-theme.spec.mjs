import { expect, test } from 'playwright/test';

/**
 * MyMAIC dual-theme contract.
 *
 * Every static route must render in both `campus-light` and `charter-navy`,
 * at 390 / 768 / 1440 viewports, with:
 *   - the correct `data-theme` attribute on <html>
 *   - a visible page and main content
 *   - no horizontal overflow
 *   - no page errors or console errors
 * Theme switching must not destroy in-page state (form input continuity).
 */

const THEMES = ['campus-light', 'charter-navy'];

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

const STATIC_ROUTES = [
  '/',
  '/auth',
  '/pricing',
  '/guide',
  '/courses',
  '/dashboard',
  '/explore',
  '/practice',
  '/generation-preview',
  '/pptx-preview',
  '/tutor',
  '/mentor',
  '/settings',
  '/does-not-exist',
];

function themeStore(theme) {
  return JSON.stringify({ state: { themeId: theme }, version: 0 });
}

async function seedTheme(page, theme) {
  await page.addInitScript((store) => localStorage.setItem('mymaic-theme', store), themeStore(theme));
}

function collectPageErrors(page) {
  const errors = [];
  const onError = (error) => errors.push(`pageerror: ${error.message}`);
  const onConsole = (message) => {
    // The not-found route legitimately logs 404 resource loads; those are not app errors.
    if (message.type() === 'error' && !message.text().includes('404 (Not Found)')) {
      errors.push(`console: ${message.text()}`);
    }
  };
  page.on('pageerror', onError);
  page.on('console', onConsole);
  return () => {
    page.off('pageerror', onError);
    page.off('console', onConsole);
    return errors;
  };
}

test.describe('dual-theme contract', () => {
  for (const theme of THEMES) {
    for (const viewport of VIEWPORTS) {
      test.describe(`${theme} @ ${viewport.name}`, () => {
        test.use({ viewport: { width: viewport.width, height: viewport.height } });

        for (const route of STATIC_ROUTES) {
          test(`${route} renders with ${theme}`, async ({ page }) => {
            await seedTheme(page, theme);
            const finalizeErrors = collectPageErrors(page);

            await page.goto(route);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);

            // Page is visible and has a main content landmark
            await expect(page.locator('#main-content')).toBeVisible();

            // Wait for client hydration to settle before measuring overflow
            await page.waitForTimeout(400);

            const overflow = await page.evaluate(() => {
              const root = document.documentElement;
              return {
                scrollWidth: root.scrollWidth,
                clientWidth: root.clientWidth,
              };
            });
            expect(
              overflow.scrollWidth,
              `horizontal overflow on ${route} (scroll ${overflow.scrollWidth} > client ${overflow.clientWidth})`,
            ).toBeLessThanOrEqual(overflow.clientWidth + 1);

            const errors = finalizeErrors();
            expect(errors, `page/console errors on ${route}`).toEqual([]);
          });
        }
      });
    }
  }

  test('theme switching preserves form state', async ({ page }) => {
    await seedTheme(page, 'campus-light');
    await page.goto('/practice');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'campus-light');

    const composer = page.locator('#requirement-composer-input');
    await expect(composer).toBeVisible();
    await composer.fill('A physics lesson on momentum for a high school class');

    // Switch theme IN PLACE via the nav theme menu — no navigation, no state loss
    const themeTrigger = page.getByRole('button', { name: '页面风格' }).first();
    await themeTrigger.click();
    await page.getByRole('menuitem', { name: /charter navy|宪章海军/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'charter-navy');

    await expect(composer).toHaveValue('A physics lesson on momentum for a high school class');
  });
});
