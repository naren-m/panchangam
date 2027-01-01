import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// The sky window as the first page (#211). The API is answered here, so no Go service is needed.
const NOW = Date.parse('2026-12-26T19:50:00Z');
const HOUR = 3_600_000;

const place = (longitude: number) => ({
  sidereal_longitude: longitude, sign: Math.floor(longitude / 30) + 1, nakshatra: Math.floor(longitude / (360 / 27)) + 1, retrograde: false,
});

const snapshot = (ms: number, moon = 135) => ({
  timestamp: new Date(ms).toISOString(),
  ayanamsa: { name: 'Lahiri', degrees: 24.23 },
  local_sidereal_time: 273,
  bodies: [
    { id: 'sun', ecliptic_coords: { longitude: 275, latitude: 0 }, horizontal_coords: { azimuth: 170, altitude: 28 }, is_visible: true, ...place(251) },
    { id: 'moon', ecliptic_coords: { longitude: moon, latitude: 1 }, horizontal_coords: { azimuth: 300, altitude: -20 }, is_visible: false, ...place(moon - 24) },
  ],
  nodes: { rahu: place(300), ketu: place(120) },
});

/** Counts every call to the browser's location, and leaves the call to run. */
async function open(page: Page, moon?: number) {
  await page.addInitScript(() => {
    const calls = window as unknown as { locationAsked: number };
    calls.locationAsked = 0;
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    navigator.geolocation.getCurrentPosition = (...args) => { calls.locationAsked += 1; real(...args); };
  });
  await page.route('**/api/v1/sky-view*', route => {
    const query = new URL(route.request().url()).searchParams;
    const start = Date.parse(`${query.get('date')}T${query.get('time')}Z`);
    const step = Number(query.get('step_minutes')) * 60_000;
    return route.fulfill({ json: { snapshots: Array.from({ length: Number(query.get('count')) }, (_, i) => snapshot(start + i * step, moon)) } });
  });
  await page.route('**/api/v1/panchangam*', route => route.fulfill({ json: {
    date: new URL(route.request().url()).searchParams.get('date'),
    tithi: 'Krishna Chaturthi', nakshatra: 'Ashlesha', yoga: 'Vaidhriti', karana: 'Balava',
    sunrise_time: '07:20:00', sunset_time: '16:55:00', events: [],
    muhurtas: [{ start: new Date(NOW - 6 * HOUR).toISOString(), end: new Date(NOW + 18 * HOUR).toISOString() }],
  } }));
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
}

const asked = (page: Page) => page.evaluate(() => (window as unknown as { locationAsked: number }).locationAsked);
const title = (page: Page) => page.getByRole('heading', { level: 1 });

test('the first visit shows the sky now at the chosen place, and asks for no location', async ({ page }) => {
  await open(page);

  await expect(title(page)).toHaveText('The sky above Milpitas');
  await expect(page.locator('#when')).toHaveText(/^Milpitas, Sat, Dec 26, 2026(,| at) 11:50 AM \(now\)$/);
  await expect(page.getByLabel('Standing in').locator('option:checked')).toHaveText('Milpitas, California');
  // the sky has been drawn, so everything that runs on opening has run
  await expect(page.locator('#tags span', { hasText: 'Sun' }).first()).toBeVisible();
  expect(await asked(page)).toBe(0);
});

test('shows the place, time and words while the 3D code is still on its way', async ({ page }) => {
  let arrive = () => {};
  const held = new Promise<void>(resolve => { arrive = resolve; });
  // the module in `npm run dev`, the chunk in a build
  await page.route(/\/SkyWindow(\.tsx|-[\w-]+\.js)(\?.*)?$/, async route => { await held; await route.continue(); });
  await open(page);

  await expect(title(page)).toHaveText('The sky above Milpitas');
  await expect(page.locator('#when')).toContainText('11:50 AM');
  await expect(page.getByText('Loading the sky picture')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What the Surya Siddhanta says' })).toBeVisible();
  await expect(page.locator('#gl')).toHaveCount(0);

  arrive();
  await expect(page.locator('#gl')).toBeVisible();
});

test('a name has no transition, and is at its final place on the first frame', async ({ page }) => {
  // Measures the first name as soon as it is given a place, before that frame is painted, and again later.
  await page.addInitScript(() => {
    const seen = window as unknown as { firstName?: { duration: string; first: number[]; later: number[] } };
    const observer = new MutationObserver(() => {
      const tag = document.querySelector<HTMLElement>('#tags span:not([hidden])[style*="translate"]');
      if (!tag) return;
      observer.disconnect();
      // the middle, which a late font cannot move
      const middle = () => { const box = tag.getBoundingClientRect(); return [box.x + box.width / 2, box.y + box.height / 2]; };
      const duration = getComputedStyle(tag).transitionDuration, first = middle();
      setTimeout(() => { seen.firstName = { duration, first, later: middle() }; }, 500);
    });
    observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
  });
  await open(page);

  const found = await page.waitForFunction(() => (window as unknown as { firstName?: unknown }).firstName);
  const name = await found.jsonValue() as { duration: string; first: number[]; later: number[] };
  expect(name.duration).toBe('0s');
  expect(name.first[0]).toBeCloseTo(name.later[0], 0);
  expect(name.first[1]).toBeCloseTo(name.later[1], 0);
});

test('the line about this moment opens its verse where it can be read', async ({ page }) => {
  await open(page, 280);
  await expect(page.locator('#speaks')).toContainText('The Moon is lost near the Sun.');
  await page.getByRole('button', { name: 'Read verse 10.01' }).click();
  await expect(page.getByRole('button', { name: 'Back to verse 12.53' })).toBeFocused();
  await expect(page.locator('.verse .sa')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.verse .mean')).toBeInViewport({ ratio: 1 });
});

test.describe('use my location', () => {
  test.describe('allowed', () => {
    test.use({ permissions: ['geolocation'], geolocation: { latitude: 17.5, longitude: 78.25 }, timezoneId: 'Asia/Kolkata' });

    test('moves the sky to where the person is', async ({ page }) => {
      await open(page);
      const request = page.waitForRequest(r => r.url().includes('/sky-view') && r.url().includes('lat=17.5&'));
      await page.getByRole('button', { name: 'Use my location' }).click();

      // the device's own zone, which browsers name either way
      expect(new URL((await request).url()).searchParams.get('tz')).toMatch(/^Asia\/(Kolkata|Calcutta)$/);
      await expect(title(page)).toHaveText('The sky above your location');
      await expect(page.getByLabel('Standing in').locator('option:checked')).toHaveText('My location');
      expect(await asked(page)).toBe(1);
    });
  });

  test.describe('refused', () => {
    test.use({ permissions: [] });

    test('keeps the chosen place and says so', async ({ page }) => {
      await open(page);
      await page.getByLabel('Standing in').selectOption({ label: 'London, England' });
      await page.getByRole('button', { name: 'Use my location' }).click();

      await expect(page.getByRole('status')).toHaveText('Could not get your location. Still showing London.');
      await expect(title(page)).toHaveText('The sky above London');
    });
  });
});

const PAGES: [view: string, heading: RegExp | null][] = [
  ['Calendar', null],
  ['Table', /Table View/],
  ['Analytics', /Analytics/],
  ['Birthdays', /^Birthdays$/],
  ['Planets', /^Planets$/],
  ['Read the book', /^Read the book$/],
];

for (const how of ['mouse', 'keyboard'] as const) {
  for (const [view, heading] of PAGES) {
    test(`${view} opens from the first page by ${how}`, async ({ page }) => {
      await open(page);
      // wait for the picture: a control that is focused while it loads can lose the focus
      await expect(page.locator('#gl')).toBeVisible();
      const press = async (name: string, role: 'link' | 'button') => {
        const control = page.getByRole(role, { name, exact: true });
        if (how === 'mouse') return control.click();
        // Tab until it has the focus, so a control that the keyboard cannot reach fails here.
        for (let i = 0; i < 80; i++) {
          if (await control.evaluate(element => element === document.activeElement)) break;
          await page.keyboard.press('Tab');
        }
        await expect(control).toBeFocused();
        await page.keyboard.press('Enter');
      };

      await press('Calendar and other pages', 'link');
      await expect(page.getByText('Hindu Calendar & Astronomical Almanac')).toBeVisible();
      await press(`Switch to ${view} view`, 'button');
      await expect(page.getByRole('button', { name: `Switch to ${view} view` })).toHaveAttribute('aria-pressed', 'true');
      if (heading) await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
    });
  }
}

test('#sky-window still opens the sky window, and Back returns to it from the calendar', async ({ page }) => {
  await open(page);
  await page.goto('/#sky-window');
  await expect(title(page)).toHaveText('The sky above Milpitas');
  await page.getByRole('link', { name: 'Calendar and other pages' }).click();
  await expect(page.getByText('Hindu Calendar & Astronomical Almanac')).toBeVisible();
  await page.goBack();
  await expect(title(page)).toHaveText('The sky above Milpitas');
});

// The "right now" widget and the Day and Month tabs (#301), on a day as the app's own API answered it.
for (const [width, height] of [[1280, 800], [390, 844]]) {
  test(`the widget, the tabs and the space view at ${width} px`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const { days } = JSON.parse(readFileSync(new URL('../src/components/SkyWindow/rightNow.fixture.json', import.meta.url), 'utf8'));
    await page.route('**/api/v1/panchangam*', route => route.fulfill({ json: {
      tithi: '', nakshatra: '', yoga: '', karana: '', sunset_time: '16:58:53', ...days['Milpitas 2026-12-31'],
    } }));
    await page.clock.setFixedTime(Date.parse('2026-12-31T20:00:00Z'));
    await page.reload();

    const widget = page.getByRole('complementary', { name: 'Right now' });
    await expect(widget).toContainText('Madhyahna');
    await expect(widget).toContainText('Abhijit Muhurta');
    await expect(widget).toContainText('Parabhava, Shaka 1948');
    // over the picture's corner on a wide screen, under the picture on a phone
    const [card, stage] = [await widget.boundingBox(), await page.locator('#stage').boundingBox()];
    if (width > 680) expect(card!.x + card!.width).toBeLessThan(stage!.x + stage!.width);
    else expect(card!.y).toBeGreaterThanOrEqual(stage!.y + stage!.height);

    await page.getByRole('button', { name: 'What to do today' }).click();
    await page.getByRole('button', { name: /Rahu Kalam/ }).click();
    await expect(page.locator('#when')).toContainText('1:23 PM');
    await page.getByRole('tab', { name: 'Month' }).click();
    await expect(page.getByRole('heading', { name: 'Margashirsha' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    await page.getByRole('button', { name: 'Pull back to space' }).click();
    await expect(title(page)).toHaveText('Sun, Moon and tithi');
    await expect(widget.getByText('What to do today')).toBeHidden();
    await page.getByRole('button', { name: 'Back to the ground' }).click();
    await expect(title(page)).toHaveText('The sky above Milpitas');
    expect(errors).toEqual([]);
  });
}
