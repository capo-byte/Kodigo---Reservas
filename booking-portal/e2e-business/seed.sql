\set ON_ERROR_STOP on

-- Datos deterministas para el panel de negocio. El token es solo de pruebas.
INSERT INTO businesses (id, slug)
VALUES ('e2e00000-0000-4000-8000-000000000001', 'mibarberia503');

INSERT INTO branches (business_id, id, name)
VALUES ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'Centro');

INSERT INTO services (business_id, branch_id, id, name, price_minor, active)
VALUES (
  'e2e00000-0000-4000-8000-000000000001',
  'e2e00000-0000-4000-8000-000000000002',
  'e2e00000-0000-4000-8000-000000000003',
  'Corte de prueba',
  1000,
  true
);

INSERT INTO schedules (business_id, branch_id, weekday)
SELECT 'e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', weekday
FROM generate_series(1, 6) AS weekday;

INSERT INTO users (id) VALUES
  ('e2e00000-0000-4000-8000-000000000004'),
  ('e2e00000-0000-4000-8000-000000000005');

INSERT INTO memberships (business_id, user_id) VALUES
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000004'),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000005');

INSERT INTO branch_roles (business_id, branch_id, user_id, role) VALUES
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000000004', 'admin'),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000000005', 'receptionist');

-- Token fijo de pruebas: e2e_business_token_9F3kL2mN8pQ7rS5tV1wX4yZ6aB0cD2eG
INSERT INTO access_tokens (digest, user_id, expires_at)
VALUES (
  decode('d64865a767594550c8f027cd9331b08b2dff0c93f523638aa5c1434af1d46d60', 'hex'),
  'e2e00000-0000-4000-8000-000000000004',
  now() + interval '1 day'
);

-- Citas de hoy. Las fechas se interpretan en UTC−6 igual que la API.
INSERT INTO appointments
  (business_id, branch_id, id, service_id, first_name, last_name, price_minor, starts_at, status, expires_at, rescheduled)
VALUES
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001001', 'e2e00000-0000-4000-8000-000000000003', 'Ana', 'Pérez', 1000,
   (((now() AT TIME ZONE 'America/El_Salvador')::date + time '08:00') AT TIME ZONE 'America/El_Salvador'), 'confirmed', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001002', 'e2e00000-0000-4000-8000-000000000003', 'Luis', 'Ramírez', 1000,
   (((now() AT TIME ZONE 'America/El_Salvador')::date + time '09:00') AT TIME ZONE 'America/El_Salvador'), 'confirmed', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001003', 'e2e00000-0000-4000-8000-000000000003', 'Marta', 'López', 1000,
   (((now() AT TIME ZONE 'America/El_Salvador')::date + time '10:00') AT TIME ZONE 'America/El_Salvador'), 'completed', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001004', 'e2e00000-0000-4000-8000-000000000003', 'Jorge', 'Mejía', 1000,
   (((now() AT TIME ZONE 'America/El_Salvador')::date + time '11:00') AT TIME ZONE 'America/El_Salvador'), 'no_show', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001005', 'e2e00000-0000-4000-8000-000000000003', 'Carla', 'Ruiz', 1000,
   (((now() AT TIME ZONE 'America/El_Salvador')::date + time '12:00') AT TIME ZONE 'America/El_Salvador'), 'cancelled', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001006', 'e2e00000-0000-4000-8000-000000000003', 'Diego', 'Santos', 700,
   (((now() AT TIME ZONE 'America/El_Salvador')::date + time '13:00') AT TIME ZONE 'America/El_Salvador'), 'pending', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001007', 'e2e00000-0000-4000-8000-000000000003', 'Futura', 'Cliente', 1000,
   ((((now() AT TIME ZONE 'America/El_Salvador')::date + 1) + time '10:00') AT TIME ZONE 'America/El_Salvador'), 'confirmed', NULL, false),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000001008', 'e2e00000-0000-4000-8000-000000000003', 'Rosa', 'Antigua', 1000,
   ((((now() AT TIME ZONE 'America/El_Salvador')::date - 1) + time '08:00') AT TIME ZONE 'America/El_Salvador'), 'confirmed', NULL, false);

INSERT INTO occupations (business_id, branch_id, starts_at, appointment_id)
SELECT business_id, branch_id, starts_at, id
FROM appointments
WHERE business_id = 'e2e00000-0000-4000-8000-000000000001'
  AND id IN (
    'e2e00000-0000-4000-8000-000000001001',
    'e2e00000-0000-4000-8000-000000001002',
    'e2e00000-0000-4000-8000-000000001006',
    'e2e00000-0000-4000-8000-000000001007',
    'e2e00000-0000-4000-8000-000000001008'
  );

INSERT INTO payments
  (business_id, branch_id, id, appointment_id, reference, status, recipient, amount_minor, method, requires_review)
VALUES
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000002001', 'e2e00000-0000-4000-8000-000000001003', 'e2e-recibo-marta', 'paid', 'branch', 1000, 'cash', true),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000002002', 'e2e00000-0000-4000-8000-000000001006', 'e2e-recibo-diego', 'pending', 'branch', 700, 'external', true),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000002003', 'e2e00000-0000-4000-8000-000000001001', 'e2e-recibo-ana', 'paid', 'platform', 1000, 'external', false);

INSERT INTO payment_reviews (business_id, branch_id, payment_id, reason) VALUES
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000002001', 'duplicate'),
  ('e2e00000-0000-4000-8000-000000000001', 'e2e00000-0000-4000-8000-000000000002', 'e2e00000-0000-4000-8000-000000002002', 'pending');
