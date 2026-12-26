import { test, expect, type Page } from '@playwright/test';

// One HH:MM:SS per event, as the API sends them. No Go service needed.
const fixture = {
  date: '2026-12-26',
  tithi: 'Shukla Shashthi',
  nakshatra: 'Shravana',
  yoga: 'Vaidhriti',
  karana: 'Kaulava',
  sunrise_time: '07:20:42',
  sunset_time: '16:55:00',
  timezone: 'America/Los_Angeles',
  events: [
    { name: 'Sunrise', time: '07:20:42', event_type: 'SUNRISE' },
    { name: 'Sunset', time: '16:55:00', event_type: 'SUNSET' },
    { name: 'Rahu Kalam', time: '09:00:00', event_type: 'RAHU_KALAM' },
    { name: 'Tithi ends: a very long event name that used to widen the whole day view on a phone', time: '03:44:00', event_type: 'TITHI' },
    { name: 'Raasi: Makara', time: '00:00:00', event_type: 'RAASI' },
    { name: 'Moon Phase: Waxing', time: '00:00:00', event_type: 'MOON_PHASE' },
  ],
  limb_intervals: [
    { kind: 'tithi', number: 6, name: 'Shukla Shashthi', start: '2026-12-26T07:20:42-08:00', end: '2026-12-27T03:44:00-08:00' },
    { kind: 'yoga', number: 17, name: 'Vaidhriti', start: '2026-12-25T14:45:00-08:00', end: '2026-12-26T10:51:00-08:00' },
  ],
  muhurtas: Array.from({ length: 30 }, (_, i) => ({
    number: i + 1,
    name: `Muhurta ${i + 1}`,
    is_night: i >= 15,
    start: '2026-12-26T07:20:42-08:00',
    end: '2026-12-26T08:00:00-08:00',
  })),
};

async function openDay(page: Page) {
  await page.route('**/api/v1/panchangam*', route =>
    route.fulfill({ json: fixture }),
  );
  await page.goto('/');
  await expect(page.locator('h1').first()).toContainText('Panchangam');
  await page.getByText(/^15$/).first().click();
}

for (const [name, size] of [
  ['desktop', { width: 1280, height: 800 }],
  ['375px', { width: 375, height: 800 }],
] as const) {
  test(`day view opens without the error box at ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openDay(page);

    await expect(page.getByText('Daily Events & Timings')).toBeVisible();
    await expect(page.getByRole('img', { name: /^Tithi / }).first()).toBeVisible();
    await expect(page.getByText('Something went wrong')).toHaveCount(0);

    if (size.width === 375) {
      const area = page.locator('.overflow-y-auto').filter({ hasText: 'Daily Events & Timings' }).first();
      const noSideScroll = () =>
        area.evaluate(el => el.scrollWidth <= el.clientWidth);
      expect(await noSideScroll()).toBe(true);
      await page.getByRole('button', { name: 'Show the 30 muhurtas' }).click();
      expect(await noSideScroll()).toBe(true);
    }
  });
}
