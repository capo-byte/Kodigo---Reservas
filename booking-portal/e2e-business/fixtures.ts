export const BUSINESS_ID = 'e2e00000-0000-4000-8000-000000000001';
export const BRANCH_ID = 'e2e00000-0000-4000-8000-000000000002';
export const SERVICE_ID = 'e2e00000-0000-4000-8000-000000000003';
export const PUBLIC_SLUG = 'mibarberia503';

/** Token de pruebas, sembrado junto con el usuario admin de la base e2e. */
export const ADMIN_TOKEN =
  'e2e_business_token_9F3kL2mN8pQ7rS5tV1wX4yZ6aB0cD2eG';

export const API_PORT = 4100;
export const WEB_PORT = 3101;

export const TEST_DATABASE_URL =
  process.env.BUSINESS_TEST_DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:5432/reservas_business_e2e';
