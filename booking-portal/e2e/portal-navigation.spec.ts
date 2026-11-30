import { expect, test } from '@playwright/test';

test('el enlace del portal navega sin recargar ni errores de módulos', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.evaluate(() => { (window as Window & { portalNavigationMarker?: boolean }).portalNavigationMarker = true; });
  await page.getByRole('link', { name: 'Ver portal cliente' }).click();
  await expect(page).toHaveURL(/\/barberia-studio-sv$/);
  await expect(page.getByRole('heading', { name: 'Studio 503 Barber & Hair' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Corte Clásico/ })).toBeVisible();
  expect(await page.evaluate(() => (window as Window & { portalNavigationMarker?: boolean }).portalNavigationMarker)).toBe(true);
  expect(errors).toEqual([]);
});
