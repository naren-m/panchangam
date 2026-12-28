import { test, expect } from '@playwright/test';

// "Verses that speak of" on the Book page (#256). Nothing here needs the Go service.
for (const width of [375, 1200]) {
  test(`lists the verses for a term by keyboard at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#calendar');
    await page.getByRole('button', { name: 'Switch to Read the book view' }).click();

    const terms = page.getByRole('group', { name: 'Verses that speak of' });
    await page.getByRole('searchbox').focus();
    await page.keyboard.press('Tab');
    await expect(terms.getByRole('button', { name: 'the Moon' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Found by a program. Some may be wrong or missing.')).toBeVisible();
    await expect(page.locator('#book-14-12')).toBeVisible();

    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(terms.getByRole('button', { name: 'tithis' })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(page.locator('#book-14-14')).toBeVisible();
    await expect(page.locator('#book-1-37')).toHaveCount(0);

    for (const button of await terms.getByRole('button').all()) {
      const box = (await button.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
