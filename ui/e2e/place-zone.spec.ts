import { test, expect, type Page } from '@playwright/test';

// San Marcos, California: not a built-in city. No Go service and no place search are needed.
const sanMarcos = { lat: '33.1434', lon: '-117.1661', address: { city: 'San Marcos', state: 'California', country: 'United States' } };

/** Collects the time zones that the calendar uses for San Marcos. */
async function askedZones(page: Page) {
  const zones = new Set<string | null>();
  await page.route('**/api/v1/panchangam*', route => {
    const { searchParams } = new URL(route.request().url());
    if (searchParams.get('lat') === sanMarcos.lat) zones.add(searchParams.get('tz'));
    return route.fulfill({ status: 400, json: {} });
  });
  await page.route('https://nominatim.openstreetmap.org/search*', route => route.fulfill({ json: [sanMarcos] }));
  return zones;
}

test('a searched city gets the zone of its coordinates', async ({ page }) => {
  const zones = await askedZones(page);
  await page.goto('/#calendar');
  await page.getByTitle('Milpitas, California').click();
  await page.getByPlaceholder('Search cities worldwide...').fill('San Marcos');
  await page.getByRole('button', { name: /San Marcos, California.*Los Angeles/ }).click();

  await expect(page.getByText('method for San Marcos, California')).toBeVisible();
  await expect.poll(() => [...zones]).toEqual(['America/Los_Angeles']);
});

test('a saved place with a guessed zone is corrected before any time is asked for', async ({ page }) => {
  const zones = await askedZones(page);
  await page.addInitScript(() => localStorage.setItem('panchangam.settings.v1', JSON.stringify({
    location: { name: 'San Marcos, California', latitude: 33.1434, longitude: -117.1661, timezone: 'America/Denver', region: 'California' },
    region: 'California', locale: 'en', time_format: '12',
  })));
  await page.goto('/#calendar');

  await expect(page.getByText('method for San Marcos, California')).toBeVisible();
  await expect.poll(() => [...zones]).toEqual(['America/Los_Angeles']);
});
