import { expect, test, type Page } from '@playwright/test';

// Requires an isolated API and database seeded with mibarberia503.
test.skip(!process.env.BOOKING_E2E_URL, 'Requiere una API y base de pruebas aisladas.');
test.use({ baseURL: process.env.BOOKING_E2E_URL || 'http://127.0.0.1:3100' });
test.describe.configure({ mode: 'serial' });

async function reachConfirmation(page: Page) {
  await page.goto('/mibarberia503');
  const service = page.getByRole('button', { name: /^Corte/ });
  const next = page.getByRole('button', { name: 'Continuar' });
  await expect(async () => {
    if (!(await next.isEnabled())) await service.click();
    await expect(next).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
  await next.click();

  const dates = page.getByRole('region', { name: 'Fechas disponibles' }).getByRole('button');
  const slots = page.getByRole('region', { name: 'Horarios disponibles' }).getByRole('button');
  let found = false;
  for (let index = 1; index < 8; index++) {
    await dates.nth(index).click();
    try {
      await slots.first().waitFor({ timeout: 2_000 });
      found = true;
      break;
    } catch {
      // Busca otro día si la sucursal está cerrada o no tiene espacios.
    }
  }
  expect(found).toBe(true);
  await slots.first().click();
  await next.click();
  await page.getByLabel('Nombre completo').fill('Ana Pérez');
  await page.getByLabel('Teléfono (WhatsApp / SMS)').fill('+503 7000 0000');
  await page.getByLabel('Correo electrónico').fill('ana@example.test');
  const responsePromise = page.waitForResponse((response) =>
    response.request().method() === 'POST' && response.url().endsWith('/reservas') && response.status() === 201,
  );
  await page.getByRole('button', { name: 'Confirmar reserva', exact: true }).click();
  const response = await responsePromise;
  const { id } = await response.json() as { id: string };
  await expect(page.getByRole('heading', { name: '¡Cita confirmada!' })).toBeVisible();
  return id;
}

test('la confirmación aparece en Mis citas y sobrevive a una recarga', async ({ page }) => {
  const id = await reachConfirmation(page);
  await page.getByRole('link', { name: 'Ver mis citas' }).last().click();
  await expect(page.getByText(id)).toBeVisible();
  await expect(page.getByText('No se actualizan automáticamente.', { exact: false })).toBeVisible();
  await expect(page.getByText('Corte', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(id)).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem('kodigo_confirmed_bookings_v1'));
  expect(stored).not.toContain('ana@example.test');
  expect(stored).not.toContain('7000 0000');
  expect(stored).not.toContain('Ana Pérez');
  await page.goto('/booking/history?salon=otro');
  await expect(page.getByText('Todavía no tienes citas guardadas en este navegador.')).toBeVisible();
});

test('un fallo de almacenamiento no invalida una reserva confirmada', async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'kodigo_confirmed_bookings_v1') throw new Error('Almacenamiento deshabilitado');
      return original.call(this, key, value);
    };
  });
  const id = await reachConfirmation(page);
  await expect(page.getByText(id)).toBeVisible();
  await expect(page.getByText('Tu cita está confirmada, pero no pudimos guardarla', { exact: false })).toBeVisible();
});
