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
    { name: 'Moonrise', time: '12:41:00', event_type: 'MOONRISE' },
    { name: 'Festival: Vaikuntha Ekadashi', time: '00:00:00', event_type: 'FESTIVAL' },
    { name: 'Rahu Kalam', time: '09:00:00', event_type: 'RAHU_KALAM' },
    { name: 'Tithi ends: a very long event name that used to widen the whole day view on a phone', time: '03:44:00', event_type: 'TITHI' },
    { name: 'Raasi: Makara', time: '00:00:00', event_type: 'RAASI' },
    { name: 'Moon Phase: Waxing Gibbous (93.1% illuminated)', time: '00:00:00', event_type: 'MOON_PHASE' },
  ],
  limb_intervals: [
    { kind: 'tithi', number: 6, name: 'Shukla Shashthi', start: '2026-12-26T07:20:42-08:00', end: '2026-12-27T03:44:00-08:00' },
    { kind: 'tithi', number: 7, name: 'Shukla Saptami', start: '2026-12-27T03:44:00-08:00', end: '2026-12-28T01:00:00-08:00' },
    { kind: 'nakshatra', number: 22, name: 'Shravana', start: '2026-12-25T20:00:00-08:00', end: '2026-12-26T18:00:00-08:00' },
    { kind: 'nakshatra', number: 23, name: 'Dhanishta', start: '2026-12-26T18:00:00-08:00', end: '2026-12-27T17:00:00-08:00' },
    { kind: 'yoga', number: 17, name: 'Vaidhriti', start: '2026-12-25T14:45:00-08:00', end: '2026-12-26T10:51:00-08:00' },
  ],
  lunar_month: {
    amanta: 'Margashirsha', purnimanta: 'Pausha',
    amanta_full_moon_nakshatra: 6, purnimanta_full_moon_nakshatra: 8,
  },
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
  // Noon on the fixture's date, so the card shows its "Now:" names.
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00-08:00'));
  await page.goto('/#calendar');
  await expect(page.locator('h1').first()).toContainText('Panchangam');
  // The month view: every day is loaded, nothing is cut off and the page does not scroll sideways.
  await expect(page.getByRole('button', { name: /festival: Vaikuntha Ekadashi/ })).toHaveCount(42);
  expect(await page.evaluate(() => {
    const el = document.documentElement;
    return el.scrollWidth <= el.clientWidth;
  })).toBe(true);
  expect(await page.getByRole('button', { name: /festival:/ }).evaluateAll(cells =>
    cells.every(cell => cell.scrollWidth <= cell.clientWidth),
  )).toBe(true);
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
    await expect(page.getByRole('button', { name: /^Tithi / }).first()).toBeVisible();
    await expect(page.getByText('Something went wrong')).toHaveCount(0);

    if (size.width === 375) {
      const area = page.locator('.overflow-y-auto').filter({ hasText: 'Daily Events & Timings' }).first();
      const noSideScroll = () =>
        area.evaluate(el => el.scrollWidth <= el.clientWidth);
      expect(await noSideScroll()).toBe(true);
      // The Moonrise label and its time do not cover each other.
      const timings = page.getByRole('heading', { name: 'Lunar & Solar Timings' }).locator('..');
      const label = timings.getByText('Moonrise', { exact: true });
      const [a, b] = [(await label.boundingBox())!, (await label.locator('+ span').boundingBox())!];
      expect(a.x + a.width <= b.x || a.y + a.height <= b.y).toBe(true);
      // Touch targets: every name on the day bar, and the "Now:" names on the card.
      const barNames = page.getByRole('region', { name: 'Day bar' }).getByRole('button');
      const nowNames = page.getByText(/^Now:/).getByRole('button');
      await expect(barNames).toHaveCount(7); // 5 segments (yoga too) and 2 "changes to" names
      await expect(nowNames).toHaveCount(2);
      const monthNames = page.getByRole('region', { name: 'Lunar month' }).getByRole('button');
      await expect(monthNames).toHaveCount(2);
      for (const button of [...(await barNames.all()), ...(await nowNames.all()), ...(await monthNames.all())]) {
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(24);
      }
      await page.getByRole('button', { name: 'Show the 30 muhurtas' }).click();
      expect(await noSideScroll()).toBe(true);
    }
  });
}
