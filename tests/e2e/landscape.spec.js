import { test, expect } from '@playwright/test';

test('双击取景、悬停预览与暂停续播共享任务时钟', async ({ page }) => {
  await page.goto('/?inspect=1');
  const stage = page.locator('#stage');
  await expect(stage).toHaveAttribute('data-ready','true');
  const state = () => page.evaluate(() => window.__PAGODAX__.state());
  await expect(page.locator('#art')).toHaveCount(0);
  await page.screenshot({path: "test-results/ink-opening.png", fullPage:true});
  await stage.dblclick();
  expect((await state()).cameraZoom).toBe(2.4);
  await stage.dblclick();
  expect((await state()).zoomMode).toBe('auto');
  await page.locator('#progress').hover();
  await expect(page.locator('#preview-time')).toContainText('39.0s');
  expect((await state()).time).toBe(0);
  await page.locator('#play').click();
  await expect.poll(async () => (await state()).time).toBeGreaterThan(.1);
  await page.locator('#hold').click();
  const paused = await state();
  expect(paused.playing).toBe(false);
  await page.getByRole('button',{name:'Resume flight'}).click();
  await expect.poll(async () => (await state()).time).toBeGreaterThan(paused.time);
  await stage.press('Space');
  expect((await state()).playing).toBe(false);
});

test('山景缺失仍展示含塔的独立水墨静帧', async ({ page }) => {
  await page.route('**/changan.webp', route => route.abort());
  await page.goto('/');
  await expect(page.locator('#stage')).toHaveAttribute('data-ready','fallback');
  await expect(page.locator('#play')).toBeDisabled();
  const still=page.locator('.fallback-scroll');
  await expect(still).toHaveAttribute('src',/scroll.webp$/);
  expect(await still.evaluate(img=>img.complete && img.naturalWidth>1000)).toBe(true);
});
