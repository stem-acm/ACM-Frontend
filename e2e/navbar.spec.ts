import { expect, test } from './fixtures/test';

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
]) {
  test(`Settings is directly accessible beside the profile at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const navbar = page.getByRole('navigation', { name: 'Main navigation' });
    const settings = navbar.getByRole('link', { name: 'Settings', exact: true });
    await expect(settings).toBeVisible();
    await expect(settings).toHaveAttribute('href', '/setting');
    await expect(settings.locator('svg')).toBeVisible();
    await navbar.getByRole('button', { name: 'Open user menu' }).click();
    await expect(page.locator('#user-dropdown')).toBeVisible();
    await expect(
      page.locator('#user-dropdown').getByRole('link', { name: 'Settings' }),
    ).toHaveCount(0);
    await settings.click();
    await expect(page).toHaveURL(/\/setting$/);
    await expect(page.locator('#user-dropdown')).toHaveCount(0);
  });
}

test('Checkins navigation link is hidden on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const navbar = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navbar.getByRole('button', { name: 'Home', exact: true })).toBeVisible();
  await expect(navbar.locator('a[href="/checkin"]')).toBeHidden();
});

for (const viewport of [
  { name: 'tablet (1024px)', width: 1024, height: 1366 },
  { name: 'tablet (768px)', width: 768, height: 1024 },
  { name: 'mobile (390px)', width: 390, height: 844 },
]) {
  test(`Checkins navigation link is visible and opens /checkin on ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');
    const navbar = page.getByRole('navigation', { name: 'Main navigation' });
    const checkinLink = navbar.locator('a[href="/checkin"]');
    await expect(checkinLink).toBeHidden();

    await navbar.getByRole('button', { name: 'Open main menu' }).click();
    await expect(checkinLink).toBeVisible();
    await expect(checkinLink).toHaveText('Checkins');
    await expect(navbar.getByRole('button', { name: 'Home', exact: true })).toBeVisible();

    await checkinLink.click();
    await expect(page).toHaveURL(/\/checkin$/);
  });
}
