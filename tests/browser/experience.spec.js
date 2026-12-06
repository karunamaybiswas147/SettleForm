import { test, expect } from '@playwright/test';

const uncaught = new WeakMap();
test.beforeEach(async ({ page }) => {
  const errors = [];
  uncaught.set(page, errors);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
});
test.afterEach(async ({ page }) => {
  expect(uncaught.get(page), 'Uncaught browser errors').toEqual([]);
});

async function checkViewport(page) {
  const widths = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(widths.content).toBeLessThanOrEqual(widths.viewport + 1);
}

test('desktop walkthrough, animation controls and section navigation', async ({ page }) => {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await checkViewport(page);
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await expect(page.locator('#core')).toHaveAttribute('data-renderer', 'webgl');
  await expect(page.locator('#sound-toggle, .hud-sound')).toHaveCount(0);
  expect(await canvas.evaluate(el => el.width > 150 && el.height > 150)).toBeTruthy();
  const initialCanvas = await canvas.screenshot();
  await page.waitForTimeout(450);
  expect(await canvas.screenshot()).not.toEqual(initialCanvas);
  await page.getByRole('button', { name: /pause/i }).first().click();
  await page.getByRole('button', { name: /play|resume/i }).first().click();
  await page.getByRole('link', { name: /explore the system/i }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
  await expect(page.locator('#stage-readout')).toContainText('Exploded');
  await page.getByRole('tab', { name: /guard ambiguous/i }).click();
  await expect(page.locator('#inspector-title')).toContainText('Guard ambiguous');
  await page.getByRole('button', { name: 'Engine', exact: true }).click();
  await expect(page.getByRole('heading', { name: /deterministic/i })).toBeInViewport();
  await page.getByRole('tab', { name: /STL-1048/i }).click();
  await expect(page.locator('#sim-status')).toContainText('Needs review');
  await page.getByRole('button', { name: 'Audit', exact: true }).click();
  await expect(page.getByRole('heading', { name: /follow the difference/i })).toBeInViewport();
  await expect(page.locator('#stage-readout')).toContainText('Audit');
  await page.getByRole('link', { name: /sample report/i }).first().click();
  await expect(page.getByRole('heading', { name: /follow the difference/i })).toBeInViewport();
  await page.getByRole('link', { name: /back to top/i }).click();
  await expect(page.getByRole('heading', {level:1})).toBeInViewport();
});

test('local walkthrough video plays and closes by keyboard', async ({page}) => {
  const trigger = page.getByRole('button', {name:'Watch walkthrough'});
  await trigger.click();
  const film = page.getByRole('dialog', {name:'Reconciliation walkthrough'});
  await expect(film).toBeVisible();
  const video = page.locator('#film video');
  await expect.poll(() => video.evaluate(el => el.readyState)).toBeGreaterThanOrEqual(2);
  await video.evaluate(el => el.play());
  await expect.poll(() => video.evaluate(el => el.currentTime)).toBeGreaterThan(0.2);
  await page.keyboard.press('Escape');
  await expect(film).toBeHidden();
  await expect(trigger).toBeFocused();
  expect(await video.evaluate(el => el.paused)).toBeTruthy();
});

test('without WebGL the fallback renders and the workspace remains accessible', async ({page}) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...options) {
      return type.startsWith('webgl') ? null : get.call(this, type, ...options);
    };
  });
  await page.reload();
  await expect(page.locator('#core')).toHaveAttribute('data-renderer','canvas2d');
  await expect(page.locator('#core canvas')).toBeVisible();
  await page.getByRole('button', {name:/launch workspace/i}).first().click();
  await expect(page.getByRole('dialog', {name:'Payout reconciliation'})).toBeVisible();
});

test.describe('mobile', () => {
  test.use({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  test('reduced-motion walkthrough and workspace are usable on a narrow screen', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await checkViewport(page);
    expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBeTruthy();
    const canvas = page.locator('#core canvas');
    await expect(canvas).toBeVisible();
    await canvas.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const firstFrame = await canvas.screenshot();
    expect(await canvas.screenshot()).toEqual(firstFrame);
    const launch = page.getByRole('button', { name: /launch workspace/i }).first();
    await launch.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await checkViewport(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });
});
