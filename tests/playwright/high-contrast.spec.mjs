import { expect, test } from 'playwright/test';

const ROUTES = [
  '/',
  '/explore',
  '/practice',
  '/pricing',
  '/settings',
  '/mentor',
  '/guide',
  '/auth',
  '/dashboard',
  '/courses',
  '/generation-preview',
  '/pptx-preview',
  '/does-not-exist',
];
const BINARY_COLORS = new Set([
  'rgb(0, 0, 0)',
  'rgb(255, 255, 255)',
  'rgba(0, 0, 0, 0)',
  'transparent',
  'none',
]);

function highContrastStore() {
  return JSON.stringify({ state: { themeId: 'high-contrast' }, version: 0 });
}

async function collectViolations(page) {
  return page.evaluate((allowed) => {
    const allowedColors = new Set(allowed);
    const violations = [];
    const elements = [...document.querySelectorAll('body, body *')];

    for (const element of elements) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width <= 0 || rect.height <= 0 || style.display === 'none' || style.visibility === 'hidden') continue;

      const properties = {
        color: style.color,
        backgroundColor: style.backgroundColor,
        borderTopColor: style.borderTopColor,
        borderRightColor: style.borderRightColor,
        fill: style.fill,
        stroke: style.stroke,
        outlineColor: style.outlineColor,
      };

      for (const [property, value] of Object.entries(properties)) {
        if (!allowedColors.has(value)) {
          violations.push({
            tag: element.tagName,
            className: String(element.className || '').slice(0, 120),
            property,
            text: String(element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
            value,
          });
        }
      }

      if (style.backgroundImage !== 'none') {
        violations.push({ tag: element.tagName, className: String(element.className || '').slice(0, 120), property: 'backgroundImage', text: '', value: style.backgroundImage });
      }

      if (style.boxShadow !== 'none') {
        violations.push({ tag: element.tagName, className: String(element.className || '').slice(0, 120), property: 'boxShadow', text: '', value: style.boxShadow });
      }
    }

    for (const media of document.querySelectorAll('img, picture, video, canvas')) {
      const style = getComputedStyle(media);
      const rect = media.getBoundingClientRect();
      if (style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0) {
        violations.push({ tag: media.tagName, className: String(media.className || '').slice(0, 120), property: 'mediaVisibility', text: '', value: 'visible media' });
      }
    }

    return violations.slice(0, 40);
  }, [...BINARY_COLORS]);
}

test.describe('strict high-contrast theme', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript((store) => localStorage.setItem('mymaic-theme', store), highContrastStore());
  });

  for (const route of ROUTES) {
    test(`${route} renders with black and white only`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'high-contrast');
      await page.waitForTimeout(300);

      const violations = await collectViolations(page);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });
  }
});
