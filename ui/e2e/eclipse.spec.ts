import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

// The eclipse view (#237, #238). The API is answered here, from real answers for the eclipse of 2027-02-06,
// so no Go service is needed.
const fixture = JSON.parse(readFileSync(new URL('../src/components/SkyWindow/eclipses.fixture.json', import.meta.url), 'utf8'));
const NOW = Date.parse('2026-12-26T20:00:00Z');
const eclipse = fixture.eclipses[0];
const sky = fixture.skies['2027-02-06'][1];
const inAccra = { visible: true, fraction: .84, start: '2027-02-06T16:42:07Z', middle: '2027-02-06T17:50:07Z', end: '2027-02-06T18:12:01Z' };

async function open(page: Page) {
  // the eclipse's middle, at whatever time is asked
  await page.route('**/api/v1/sky-view*', route => {
    const query = new URL(route.request().url()).searchParams;
    const start = Date.parse(`${query.get('date')}T${query.get('time')}Z`);
    const step = Number(query.get('step_minutes')) * 60_000;
    return route.fulfill({ json: { snapshots: Array.from({ length: Number(query.get('count')) },
      (_, i) => ({ ...sky, timestamp: new Date(start + i * step).toISOString() })) } });
  });
  // Milpitas does not see it, and Accra does
  await page.route('**/api/v1/eclipses*', route => route.fulfill({ json: { eclipses: [
    route.request().url().includes('lat=5.6&') ? { ...eclipse, local: inAccra } : eclipse,
  ] } }));
  await page.route('**/api/v1/panchangam*', route => route.fulfill({ status: 503, json: {} }));
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
}

for (const width of [375, 1200]) {
  test(`Next eclipse shows it with Rahu and Ketu, and Close returns, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const noSidewaysScroll = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.getByRole('button', { name: 'Next eclipse' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ring eclipse of the Sun');
    await expect(page.locator('#when')).toContainText('Milpitas time, Sat, Feb 6, 2027');
    await noSidewaysScroll();

    await page.getByRole('button', { name: 'Whole picture' }).click();
    // Rahu's name, not the shape under it, is what a tap or the keyboard reaches
    await page.locator('#tags span', { hasText: 'Rahu' }).focus();
    await expect(page.getByRole('tooltip')).toContainText('going north');
    await expect(page.locator('#tags span', { hasText: 'Ketu' })).toBeVisible();
    await noSidewaysScroll();

    // the panel: a verse with its sum, and no word marked as checked
    await page.getByRole('button', { name: 'Who covers whom' }).click();
    await expect(page.locator('.verse')).toContainText('No demon is needed');
    await expect(page.locator('.verse')).toContainText('Meaning not checked yet');

    await page.getByRole('button', { name: 'Stand in Accra' }).click();
    await expect(page.locator('#when')).toHaveText('Accra, Sat, Feb 6, 2027, 5:50 PM');
    await expect(page.locator('#eCap')).toContainText('From Accra:');
    await noSidewaysScroll();
    await page.getByRole('button', { name: 'See it from space' }).click();
    await expect(page.locator('#when')).toContainText('Milpitas time, Sat, Feb 6, 2027');

    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The sky above Milpitas');
    await expect(page.getByRole('button', { name: 'Next eclipse' })).toBeVisible();
  });
}

test('the race runs to the eclipse, and the view plays it', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Next eclipse' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('When shadows line up');
  await expect(page.getByLabel('Slide time')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ring eclipse of the Sun');
});
