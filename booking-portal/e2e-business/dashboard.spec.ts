import { expect, test, type Page } from '@playwright/test';
import {
  ADMIN_TOKEN,
  BRANCH_ID,
  BUSINESS_ID,
  PUBLIC_SLUG,
  SERVICE_ID,
} from './fixtures';

function todayInSalon(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/El_Salvador',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function addDays(dateKey: string, days: number): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days, 12));
  return date.toISOString().slice(0, 10);
}

function nextBusinessDay(): string {
  let date = addDays(todayInSalon(), 1);
  while (new Date(`${date}T12:00:00Z`).getUTCDay() === 0) {
    date = addDays(date, 1);
  }
  return date;
}

async function connect(page: Page) {
  await page.goto(`/negocio/${PUBLIC_SLUG}`);
  await expect(
    page.getByRole('heading', { name: 'Conectar con la API' })
  ).toBeVisible({ timeout: 20_000 });

  await page.getByLabel('Business ID').fill(BUSINESS_ID);
  await page.getByLabel('Branch ID').fill(BRANCH_ID);
  await page.getByLabel('Identificador público').fill(PUBLIC_SLUG);
  await page.getByLabel('Token de acceso').fill(ADMIN_TOKEN);
  await page.getByRole('button', { name: 'Conectar panel' }).click();

  await expect(page.getByText('CITAS DE HOY')).toBeVisible({
    timeout: 25_000,
  });
}

test('resumen y agenda muestran los datos reales de la API', async ({ page }) => {
  await connect(page);

  await expect(
    page.getByRole('heading', { name: 'Agenda de hoy' })
  ).toBeVisible();
  for (const name of [
    'Ana Pérez',
    'Luis Ramírez',
    'Marta López',
    'Jorge Mejía',
    'Diego Santos',
  ]) {
    await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible();
  }
  await expect(page.getByText('Ingresos registrados')).toBeVisible();
  await expect(page.getByText('Pagos por revisar')).toBeVisible();

  await page.getByRole('link', { name: 'Ver agenda' }).click();
  await expect(
    page.getByRole('heading', { name: 'Agenda', level: 1 })
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Ana Pérez/ })).toBeVisible();
  await page.getByRole('button', { name: 'Semana' }).click();
  await expect(page.getByText('Cerrado', { exact: true })).toBeVisible();
});

test('completar una cita desde la agenda', async ({ page }) => {
  await connect(page);

  await page.getByRole('link', { name: 'Abrir agenda' }).click();
  await expect(
    page.getByRole('heading', { name: 'Agenda', level: 1 })
  ).toBeVisible();
  await page.getByRole('button', { name: 'Periodo anterior' }).click();

  await expect(
    page.getByRole('button', { name: /Rosa Antigua/ })
  ).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /Rosa Antigua/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Rosa Antigua' })
  ).toBeVisible();

  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Atendida' }).click();
  await expect(page.getByText('Cita marcada como atendida')).toBeVisible({
    timeout: 15_000,
  });
});

test('crear una reserva con disponibilidad real', async ({ page }) => {
  await connect(page);

  await page
    .getByRole('button', { name: 'Nueva reserva', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Nueva reserva' })
  ).toBeVisible();

  await page.getByLabel('Nombre', { exact: true }).fill('E2E');
  await page.getByLabel('Apellido', { exact: true }).fill('Reserva');
  await page.getByLabel('UUID del servicio').fill(SERVICE_ID);
  await page.getByLabel('Fecha').fill(nextBusinessDay());
  await page.getByRole('button', { name: 'Consultar disponibilidad' }).click();

  await expect(page.getByText('Horarios ofrecidos')).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: '08:30', exact: true }).first().click();
  await page.getByRole('button', { name: 'Crear reserva' }).click();

  await expect(page.getByText('Reserva creada')).toBeVisible({
    timeout: 15_000,
  });
});

test('pagos muestra ingresos y revisiones abiertas', async ({ page }) => {
  await connect(page);

  await page.getByRole('link', { name: 'Pagos' }).click();
  await expect(
    page.getByRole('heading', { name: 'Pagos', level: 1 })
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Ingresos por receptor' })
  ).toBeVisible();
  await expect(page.getByText('Posible duplicado').first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Autorizar' }).first()
  ).toBeVisible();
});

test('actualizar la tarifa por UUID', async ({ page }) => {
  await connect(page);

  await page.getByRole('link', { name: 'Tarifas' }).click();
  await expect(
    page.getByRole('heading', { name: 'Tarifas', level: 1 })
  ).toBeVisible();
  await page.getByLabel('UUID del servicio').fill(SERVICE_ID);
  await page.getByLabel('Nuevo precio (USD)').fill('15.00');
  await page.getByRole('button', { name: 'Guardar tarifa' }).click();

  await expect(page.getByText('Tarifa actualizada')).toBeVisible({
    timeout: 15_000,
  });
});
