import { test, expect, type Page } from '@playwright/test';

// The sky somebody was born under (#246). The API is answered here, so no Go service is needed.
const NOW = Date.parse('2026-12-26T19:50:00Z');
const HOUR = 3_600_000;
const vijayawada = { name: 'Vijayawada, India', latitude: 16.5062, longitude: 80.648, timezone: 'Asia/Kolkata' };

/** Invented births, and the sky at each: tropical Sun and Moon, Moon's latitude, local sidereal time. */
const BIRTHS = {
  Asha: { date: '2014-11-13', time: '09:00', moment: '2014-11-13T03:30:00Z', sky: [230.672, 124.402, -5.02, 185.325] },
  Kiran: { date: '2014-10-12', time: '19:30', moment: '2014-10-12T14:00:00Z', sky: [199.17, 72.17, -4.24, 311.7] },
} as const;
const people = [
  ...Object.entries(BIRTHS).map(([name, { date, time }]) => ({ id: name, name, birthDate: date, birthTime: time, place: vijayawada })),
  // 40 letters without a space
  { id: 'long', name: 'Ashalata'.repeat(5), birthDate: '2014-11-13', birthTime: '09:00', place: vijayawada },
  { id: 'Tara', name: 'Tara', birthDate: '2014-11-13', place: vijayawada },
];

/** Opens the page with these people saved, and answers with the sky of the nearest birth. */
async function open(page: Page, path = '/') {
  const asked: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/')) asked.push(request.url() + (request.postData() ?? '')); });
  await page.addInitScript(saved => localStorage.setItem('panchangam.birthdays.v1', saved), JSON.stringify({ version: 1, people }));
  await page.route('**/api/v1/sky-view*', route => {
    const query = new URL(route.request().url()).searchParams;
    const start = Date.parse(`${query.get('date')}T${query.get('time')}Z`), step = Number(query.get('step_minutes')) * 60_000;
    const near = Object.values(BIRTHS).sort((a, b) => Math.abs(Date.parse(a.moment) - start) - Math.abs(Date.parse(b.moment) - start))[0];
    const [sun, moon, latitude, sidereal] = near.sky;
    return route.fulfill({ json: { snapshots: Array.from({ length: Number(query.get('count')) }, (_, i) => {
      const ms = start + i * step, hours = (ms - Date.parse(near.moment)) / HOUR;
      return {
        timestamp: new Date(ms).toISOString(), ayanamsa: { name: 'Lahiri', degrees: 24.06 }, nodes: { rahu: { sidereal_longitude: 0 } },
        local_sidereal_time: sidereal + hours * 15.041,
        bodies: [
          { id: 'sun', ecliptic_coords: { longitude: sun + hours * .041, latitude: 0 } },
          { id: 'moon', ecliptic_coords: { longitude: moon + hours * .55, latitude } },
        ],
      };
    }) } });
  });
  await page.route('**/api/v1/panchangam*', route => {
    const query = new URL(route.request().url()).searchParams;
    const sunrise = Date.parse(`${query.get('date')}T06:00:00Z`) - Math.round(Number(query.get('lng')) / 15) * HOUR;
    return route.fulfill({ json: {
      date: query.get('date'), tithi: 'x', nakshatra: 'x', yoga: 'Shukla', karana: 'Vishti', sunrise_time: '06:00:00', sunset_time: '18:00:00', events: [],
      muhurtas: [{ start: new Date(sunrise).toISOString(), end: new Date(sunrise + 24 * HOUR).toISOString() }],
    } });
  });
  await page.route('**/api/v1/indian-birthday', route => route.fulfill({ json: {
    birth: { tithi: { name: 'Saptami', paksha: 'Krishna' }, lunar_month: 'Kartika', is_adhika_month: false }, birthdays: [], warnings: [],
  } }));
  await page.clock.setSystemTime(NOW);
  await page.goto(path);
  return asked;
}

async function choose(page: Page, name: string) {
  await page.getByRole('button', { name: 'Birth sky' }).click();
  await page.getByRole('list', { name: 'Whose birth sky' }).getByRole('button', { name, exact: true }).click();
}

const title = (page: Page) => page.getByRole('heading', { level: 1 });
const seeThrough = (page: Page) => page.getByRole('button', { name: 'See through' });
const STARS = 'The stars were there all along. The Sun was too bright to see them.';

test('a birth by day shows the day, then the stars by itself, then space, then now again', async ({ page }) => {
  await open(page);
  await choose(page, 'Asha');
  await expect(title(page)).toHaveText('The sky when Asha was born');
  await expect(page.locator('#when')).toHaveText(/^Vijayawada, Thu, Nov 13, 2014(,| at) 9:00 AM$/);
  await expect(seeThrough(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText(STARS)).toHaveCount(0);

  await expect(seeThrough(page)).toHaveAttribute('aria-pressed', 'true', { timeout: 10_000 });
  await expect(page.getByText(STARS)).toBeVisible();
  await expect(page.locator('#facts')).toContainText('Pushya, pada 3 of 4');
  await expect(page.locator('#facts')).toContainText('Karka');

  await page.getByRole('button', { name: 'Pull back to space' }).click();
  await expect(title(page)).toHaveText('Sun, Moon and tithi');
  await expect(page.locator('#when')).toContainText('Nov 13, 2014');
  await page.getByRole('button', { name: 'Back to now' }).click();
  await expect(page.locator('#when')).toContainText('(now)');
});

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('nothing changes by itself, and "See through" reaches both skies', async ({ page }) => {
    await open(page);
    await choose(page, 'Asha');
    await expect(title(page)).toHaveText('The sky when Asha was born');
    await page.waitForTimeout(6000);
    await expect(seeThrough(page)).toHaveAttribute('aria-pressed', 'false');
    await seeThrough(page).click();
    await expect(page.getByText(STARS)).toBeVisible();
    await seeThrough(page).click();
    await expect(page.getByText(STARS)).toHaveCount(0);
  });
});

test('a Moon below the horizon is said, and a missing time is asked for', async ({ page }) => {
  await open(page);
  await choose(page, 'Kiran');
  await expect(page.getByText('The Moon was below your feet, in Rohini.')).toBeVisible();

  await choose(page, 'Tara');
  await expect(title(page)).toHaveText('The day Tara was born');
  await expect(page.getByRole('heading', { name: 'Where the Moon was that day' })).toBeVisible();
  await expect(page.getByText(/pada/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Add the birth time' }).click();
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Tara');
});

for (const colorScheme of ['dark', 'light'] as const) {
  test.describe(`375 px wide, ${colorScheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme });

    test('opens from the Birthdays page, fits, and sends no name or birth time', async ({ page }) => {
      const said: string[] = [];
      page.on('console', message => said.push(message.text()));
      const asked = await open(page, '/#calendar');
      await page.getByRole('button', { name: 'Switch to Birthdays view' }).click();
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      await page.getByRole('button', { name: 'See the birth sky of Asha', exact: true }).waitFor();
      expect(await fits()).toBe(true);
      asked.length = 0; // the Birthdays page itself asks for the Indian birthday, as before
      await page.getByRole('button', { name: 'See the birth sky of Asha', exact: true }).click();

      await expect(page.getByRole('heading', { name: 'The sky when Asha was born' })).toBeVisible();
      await expect(page.locator('#facts')).toContainText('Pushya');
      expect(await fits()).toBe(true);
      await page.getByRole('button', { name: 'Birth sky' }).click();
      await page.getByRole('button', { name: 'Someone new' }).click();
      expect(await fits()).toBe(true);

      await page.getByRole('button', { name: 'Birth sky' }).click();
      await choose(page, 'Ashalata'.repeat(5));
      await expect(title(page)).toContainText('Ashalata');
      expect(await title(page).evaluate(h1 => h1.scrollWidth <= h1.clientWidth)).toBe(true);

      const sent = asked.filter(url => url.includes('lat=16.5062')).map(decodeURIComponent);
      expect(sent.length).toBeGreaterThan(0);
      for (const text of [...sent, ...said, page.url()]) expect(text).not.toMatch(/Asha|09:00|03:30:00/);
      expect(page.url()).not.toContain('2014');
    });
  });
}
