import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Pool } from 'pg';
import { makeApp } from '../src/app.js';

const connectionString = process.env.TEST_DATABASE_URL;

/**
 * Cubre la superficie que consume el panel de negocio:
 * agenda, reprogramación, asistencia, pagos, revisiones, ingresos,
 * reembolsos, tarifas y aislamiento por negocio/sucursal.
 */
test('panel de negocio: agenda, acciones, pagos y permisos', { skip: !connectionString }, async t => {
  process.env.STRIPE_SECRET_KEY ??= 'sk_test_business_admin';

  const schema = 'test_business_' + randomBytes(8).toString('hex');
  const root = new Pool({ connectionString });
  t.after(async () => {
    try {
      await root.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    } finally {
      await root.end();
    }
  });
  await root.query('CREATE SCHEMA ' + schema);
  const pool = new Pool({ connectionString, options: '-c search_path=' + schema + ',public' });
  const app = makeApp(pool);

  try {
    for (const migration of ['001_core.sql', '002_anthony_stripe.sql', '003_stripe_refunds.sql']) {
      await pool.query(await readFile(new URL('../db/migrations/' + migration, import.meta.url), 'utf8'));
    }

    const business = randomUUID();
    const otherBusiness = randomUUID();
    const branch = randomUUID();
    const sister = randomUUID();
    const otherBranch = randomUUID();
    const service = randomUUID();
    const otherService = randomUUID();
    const admin = randomUUID();
    const receptionist = randomUUID();
    const employee = randomUUID();
    const platform = randomUUID();
    const otherAdmin = randomUUID();

    await pool.query("INSERT INTO businesses VALUES ($1,'mibarberia503'),($2,'otro-negocio')", [business, otherBusiness]);
    await pool.query(
      "INSERT INTO branches VALUES ($1,$2,'Centro'),($1,$3,'Norte'),($4,$5,'Sur')",
      [business, branch, sister, otherBusiness, otherBranch],
    );
    await pool.query(
      "INSERT INTO services VALUES ($1,$2,$3,'Corte',1000,true),($1,$4,$3,'Corte',1000,true),($5,$6,$7,'Corte',1000,true)",
      [business, branch, service, sister, otherBusiness, otherBranch, otherService],
    );
    await pool.query(
      'INSERT INTO schedules (business_id,branch_id,weekday) SELECT $1,$2,weekday FROM generate_series(1,6) AS weekday',
      [business, branch],
    );
    await pool.query('INSERT INTO users (id) VALUES ($1),($2),($3),($4)',
      [admin, receptionist, employee, otherAdmin]);
    await pool.query('INSERT INTO users VALUES ($1,true)', [platform]);
    await pool.query(
      'INSERT INTO memberships (business_id,user_id) VALUES ($1,$2),($1,$3),($1,$4),($5,$6)',
      [business, admin, receptionist, employee, otherBusiness, otherAdmin],
    );
    await pool.query(
      "INSERT INTO branch_roles VALUES ($1,$2,$3,'admin'),($1,$2,$4,'receptionist'),($1,$2,$5,'employee'),($6,$7,$8,'admin')",
      [business, branch, admin, receptionist, employee, otherBusiness, otherBranch, otherAdmin],
    );

    async function token(user: string) {
      const secret = randomBytes(32).toString('base64url');
      await pool.query(
        "INSERT INTO access_tokens VALUES ($1,$2,now()+interval '1 day')",
        [createHash('sha256').update(secret).digest(), user],
      );
      return 'Bearer ' + secret;
    }

    const adminToken = await token(admin);
    const receptionistToken = await token(receptionist);
    const employeeToken = await token(employee);
    const platformToken = await token(platform);
    const otherAdminToken = await token(otherAdmin);

    const { rows: [{ day }] } = await pool.query<{ day: string }>(
      "SELECT to_char(date_trunc('week', (now() AT TIME ZONE 'UTC') - interval '6 hours') + interval '7 days', 'YYYY-MM-DD') AS day",
    );

    async function localTime(date: string, time: string): Promise<Date> {
      const { rows: [{ starts_at }] } = await pool.query<{ starts_at: Date }>(
        "SELECT (($1::date + $2::time) AT TIME ZONE 'America/El_Salvador') AS starts_at",
        [date, time],
      );
      return starts_at;
    }

    async function pastTime(): Promise<Date> {
      const { rows: [{ starts_at }] } = await pool.query<{ starts_at: Date }>(
        "SELECT ((date_trunc('hour', now() AT TIME ZONE 'America/El_Salvador') - interval '1 hour') AT TIME ZONE 'America/El_Salvador') AS starts_at",
      );
      return starts_at;
    }

    async function insertAppointment(params: {
      id: string;
      startsAt: Date;
      status: string;
      scope?: [string, string, string];
      first?: string;
      last?: string;
      priceMinor?: number;
    }) {
      const [businessId, branchId, serviceId] = params.scope ?? [business, branch, service];
      await pool.query(
        `INSERT INTO appointments
           (business_id,branch_id,id,service_id,first_name,last_name,price_minor,starts_at,status,expires_at,rescheduled)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NULL,false)`,
        [
          businessId,
          branchId,
          params.id,
          serviceId,
          params.first ?? 'Cliente',
          params.last ?? 'Prueba',
          params.priceMinor ?? 1000,
          params.startsAt,
          params.status,
        ],
      );
    }

    async function occupy(id: string, startsAt: Date, scope?: [string, string]) {
      const [businessId, branchId] = scope ?? [business, branch];
      await pool.query(
        'INSERT INTO occupations (business_id,branch_id,starts_at,appointment_id) VALUES ($1,$2,$3,$4)',
        [businessId, branchId, startsAt, id],
      );
    }

    const appt08 = randomUUID();
    const appt09 = randomUUID();
    const appt10 = randomUUID();
    const appt11 = randomUUID();
    const appt12 = randomUUID();
    const apptPast = randomUUID();
    const apptOther = randomUUID();

    const starts08 = await localTime(day, '08:00');
    const starts09 = await localTime(day, '09:00');
    const starts10 = await localTime(day, '10:00');
    const starts11 = await localTime(day, '11:00');
    const starts13 = await localTime(day, '13:00');
    const startsPast = await pastTime();
    const startsOther = await localTime(day, '08:00');

    await insertAppointment({ id: appt08, startsAt: starts08, status: 'confirmed', first: 'Ana', last: 'Pérez' });
    await insertAppointment({ id: appt09, startsAt: starts09, status: 'confirmed', first: 'Luis', last: 'Ramírez' });
    await insertAppointment({ id: appt10, startsAt: starts10, status: 'confirmed', first: 'Marta', last: 'López' });
    await insertAppointment({ id: appt11, startsAt: starts11, status: 'pending', first: 'Diego', last: 'Santos', priceMinor: 700 });
    await insertAppointment({ id: appt12, startsAt: starts13, status: 'confirmed', first: 'Elena', last: 'Vargas' });
    await insertAppointment({ id: apptPast, startsAt: startsPast, status: 'confirmed', first: 'Rosa', last: 'Antigua' });
    await insertAppointment({
      id: apptOther,
      startsAt: startsOther,
      status: 'confirmed',
      scope: [otherBusiness, otherBranch, otherService],
      first: 'Otro',
      last: 'Negocio',
    });

    for (const [id, startsAt] of [
      [appt08, starts08],
      [appt09, starts09],
      [appt10, starts10],
      [appt11, starts11],
      [appt12, starts13],
      [apptPast, startsPast],
    ] as const) {
      await occupy(id, startsAt);
    }
    await occupy(apptOther, startsOther, [otherBusiness, otherBranch]);

    const paidPayment = randomUUID();
    const pendingPayment = randomUUID();
    await pool.query(
      `INSERT INTO payments
         (business_id,branch_id,id,appointment_id,reference,status,recipient,amount_minor,method,requires_review)
       VALUES ($1,$2,$3,$4,'recibo-seed-paid','paid','branch',1000,'cash',true),
              ($1,$2,$5,$6,'recibo-seed-pending','pending','branch',700,'external',true)`,
      [business, branch, paidPayment, appt10, pendingPayment, appt11],
    );
    await pool.query(
      `INSERT INTO payment_reviews (business_id,branch_id,payment_id,reason)
       VALUES ($1,$2,$3,'duplicate'),($1,$2,$4,'pending')`,
      [business, branch, paidPayment, pendingPayment],
    );

    const adminUrl = `/admin/negocios/${business}/sucursales/${branch}`;
    const get = (path: string, authorization?: string, branchId = branch) =>
      app.inject({
        url: `/admin/negocios/${business}/sucursales/${branchId}${path}`,
        headers: authorization ? { authorization } : undefined,
      });
    const post = (
      path: string,
      authorization: string,
      payload?: object,
      idempotencyKey = randomUUID(),
    ) =>
      app.inject({
        method: 'POST',
        url: adminUrl + path,
        headers: { authorization, 'idempotency-key': idempotencyKey },
        payload,
      });
    const patch = (path: string, authorization: string, payload: object) =>
      app.inject({
        method: 'PATCH',
        url: adminUrl + path,
        headers: { authorization },
        payload,
      });

    await t.test('agenda: datos, autenticación y aislamiento', async () => {
      const agenda = await get(`/agenda?date=${day}`, employeeToken);
      assert.equal(agenda.statusCode, 200, agenda.body);
      const rows = agenda.json().appointments as Array<Record<string, unknown>>;
      assert.deepEqual(
        Object.keys(rows[0]).sort(),
        ['first_name', 'id', 'last_name', 'service_id', 'starts_at', 'status'].sort(),
      );
      const ids = new Set(rows.map(row => row.id));
      for (const id of [appt08, appt09, appt10, appt11, appt12]) {
        assert.ok(ids.has(id));
      }
      assert.equal(rows.find(row => row.id === appt08)?.status, 'confirmed');

      assert.equal((await get(`/agenda?date=${day}`)).statusCode, 401);
      assert.equal((await get(`/agenda?date=${day}`, 'Bearer invalid')).statusCode, 401);
      assert.equal((await get(`/agenda?date=no-es-fecha`, employeeToken)).statusCode, 400);
      assert.equal((await get(`/agenda?date=${day}`, employeeToken, sister)).statusCode, 403);
      assert.equal((await get(`/agenda?date=${day}`, platformToken, sister)).statusCode, 200);
      assert.equal(
        (await app.inject({
          url: `/admin/negocios/${otherBusiness}/sucursales/${otherBranch}/agenda?date=${day}`,
          headers: { authorization: employeeToken },
        })).statusCode,
        403,
      );
      assert.equal(
        (await app.inject({
          url: `/admin/negocios/${business}/sucursales/${branch}/agenda?date=${day}`,
          headers: { authorization: otherAdminToken },
        })).statusCode,
        403,
      );
    });

    await t.test('tarifas: solo roles autorizados y conserva precios de citas', async () => {
      assert.equal(
        (await patch(`/servicios/${service}/precio`, employeeToken, { priceMinor: 1200 })).statusCode,
        403,
      );
      assert.equal(
        (await patch(`/servicios/${service}/precio`, receptionistToken, { priceMinor: 1200 })).statusCode,
        200,
      );
      assert.equal(
        (await patch(`/servicios/${service}/precio`, adminToken, { priceMinor: 1300 })).statusCode,
        200,
      );
      assert.equal(
        (await patch(`/servicios/${service}/precio`, platformToken, { priceMinor: 1400 })).statusCode,
        200,
      );

      const { rows: [updatedService] } = await pool.query(
        'SELECT price_minor FROM services WHERE business_id=$1 AND branch_id=$2 AND id=$3',
        [business, branch, service],
      );
      assert.equal(updatedService.price_minor, '1400');
      const { rows: [appointment] } = await pool.query(
        'SELECT price_minor FROM appointments WHERE business_id=$1 AND branch_id=$2 AND id=$3',
        [business, branch, appt08],
      );
      assert.equal(appointment.price_minor, '1000');
      assert.equal(
        (await patch(`/servicios/${service}/precio`, adminToken, { priceMinor: -1 })).statusCode,
        400,
      );
    });

    await t.test('reprogramación: mueve la ocupación, es idempotente y respeta límites', async () => {
      const target = await localTime(day, '12:00');
      const key = randomUUID();
      const first = await post(`/reservas/${appt08}/reprogramacion`, employeeToken, {
        startsAt: target.toISOString(),
      }, key);
      assert.equal(first.statusCode, 200, first.body);
      assert.equal(first.json().status, 'confirmed');
      assert.equal(first.json().rescheduled, true);
      assert.equal(new Date(first.json().starts_at).toISOString(), target.toISOString());

      const replay = await post(`/reservas/${appt08}/reprogramacion`, employeeToken, {
        startsAt: target.toISOString(),
      }, key);
      assert.equal(replay.statusCode, 200);
      assert.deepEqual(replay.json(), first.json());

      assert.equal(
        (await post(`/reservas/${appt08}/reprogramacion`, employeeToken, {
          startsAt: (await localTime(day, '12:30')).toISOString(),
        }, key)).statusCode,
        409,
      );
      assert.equal(
        (await post(`/reservas/${appt08}/reprogramacion`, employeeToken, {
          startsAt: (await localTime(day, '13:00')).toISOString(),
        })).statusCode,
        409,
      );

      const { rows: occupations } = await pool.query(
        'SELECT starts_at FROM occupations WHERE business_id=$1 AND branch_id=$2 AND appointment_id=$3',
        [business, branch, appt08],
      );
      assert.equal(occupations.length, 1);
      assert.equal(new Date(occupations[0].starts_at).toISOString(), target.toISOString());
      assert.equal(
        (await post(`/reservas/${appt08}/reprogramacion`, otherAdminToken, {
          startsAt: target.toISOString(),
        })).statusCode,
        403,
      );
    });

    await t.test('inasistencia y completar: estados y liberación del espacio', async () => {
      const noShow = await post(`/reservas/${appt09}/inasistencia`, employeeToken);
      assert.equal(noShow.statusCode, 200, noShow.body);
      assert.equal(noShow.json().status, 'no_show');
      assert.equal(
        (await pool.query(
          'SELECT count(*)::int AS count FROM occupations WHERE business_id=$1 AND branch_id=$2 AND appointment_id=$3',
          [business, branch, appt09],
        )).rows[0].count,
        0,
      );
      assert.equal(
        (await post(`/reservas/${appt09}/inasistencia`, employeeToken)).statusCode,
        409,
      );

      const completed = await post(`/reservas/${apptPast}/completar`, employeeToken);
      assert.equal(completed.statusCode, 200, completed.body);
      assert.equal(completed.json().status, 'completed');
      assert.equal(
        (await post(`/reservas/${appt12}/completar`, employeeToken)).statusCode,
        409,
      );
      assert.equal(
        (await post(`/reservas/${appt09}/completar`, employeeToken)).statusCode,
        409,
      );
    });

    await t.test('pagos: importe, idempotencia, revisiones e ingresos', async () => {
      const payload = {
        reference: 'recibo-manual',
        recipient: 'branch',
        status: 'paid',
        amountMinor: 1000,
        method: 'cash',
      };
      assert.equal(
        (await post(`/reservas/${appt12}/pagos`, employeeToken, payload)).statusCode,
        403,
      );
      assert.equal(
        (await post(`/reservas/${appt12}/pagos`, receptionistToken, { ...payload, amountMinor: 999 })).statusCode,
        409,
      );

      const key = randomUUID();
      const recorded = await post(`/reservas/${appt12}/pagos`, receptionistToken, payload, key);
      assert.equal(recorded.statusCode, 200, recorded.body);
      assert.equal(recorded.json().status, 'paid');
      assert.equal(recorded.json().requires_review, false);
      const replay = await post(`/reservas/${appt12}/pagos`, receptionistToken, payload, key);
      assert.equal(replay.statusCode, 200);
      assert.deepEqual(replay.json(), recorded.json());
      assert.equal(
        (await post(`/reservas/${appt12}/pagos`, receptionistToken, { ...payload, amountMinor: 1001 }, key)).statusCode,
        409,
      );

      assert.equal((await get('/pagos/revisiones', employeeToken)).statusCode, 403);
      const reviews = await get('/pagos/revisiones', receptionistToken);
      assert.equal(reviews.statusCode, 200);
      assert.ok(
        (reviews.json().reviews as Array<{ reason: string }>).some(review => review.reason === 'duplicate'),
      );

      assert.equal((await get('/ingresos', employeeToken)).statusCode, 403);
      const income = await get('/ingresos', receptionistToken);
      assert.equal(income.statusCode, 200);
      const branchIncome = (income.json().income as Array<Record<string, string>>)
        .find(entry => entry.recipient === 'branch');
      assert.equal(branchIncome?.gross_minor, '2000');
      assert.equal(branchIncome?.refunded_minor, '0');
    });

    await t.test('reembolsos: autorización y emisión con roles separados', async () => {
      const refundPath = `/pagos/${paidPayment}/reembolso`;
      assert.equal((await post(`${refundPath}/autorizar`, receptionistToken)).statusCode, 403);
      assert.equal((await post(`${refundPath}/autorizar`, adminToken)).statusCode, 200);
      assert.equal((await post(`${refundPath}/emitir`, adminToken)).statusCode, 403);

      const key = randomUUID();
      const issued = await post(`${refundPath}/emitir`, receptionistToken, undefined, key);
      assert.equal(issued.statusCode, 200, issued.body);
      assert.equal(issued.json().status, 'manual');
      assert.ok(issued.json().issued_by);
      const replay = await post(`${refundPath}/emitir`, receptionistToken, undefined, key);
      assert.deepEqual(replay.json(), issued.json());

      const { rows: [review] } = await pool.query(
        "SELECT resolved_at FROM payment_reviews WHERE business_id=$1 AND branch_id=$2 AND payment_id=$3 AND reason='duplicate'",
        [business, branch, paidPayment],
      );
      assert.ok(review.resolved_at);

      const income = (await get('/ingresos', adminToken)).json().income as Array<Record<string, string>>;
      const branchIncome = income.find(entry => entry.recipient === 'branch');
      assert.equal(branchIncome?.refunded_minor, '1000');
    });
  } finally {
    await app.close();
    await pool.end();
  }
});
