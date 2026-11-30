import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Pool } from 'pg';
import Stripe from 'stripe';
import { makeApp } from '../src/app.js';

const connectionString = process.env.TEST_DATABASE_URL;

test('webhook HTTP firmado: pago, reintento y pago tardío con PostgreSQL', { skip: !connectionString }, async t => {
  const schema = 'test_' + randomBytes(8).toString('hex');
  const root = new Pool({ connectionString });
  await root.query('CREATE SCHEMA ' + schema);
  const pool = new Pool({ connectionString, options: '-c search_path=' + schema + ',public' });
  const stripe = new Stripe('sk_test_dummy');
  const previousSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const secret = previousSecret || 'whsec_test_http_only';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  const app = makeApp(pool, stripe);
  t.after(async () => {
    if (previousSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = previousSecret;
    await app.close();
    await pool.end();
    try {
      await root.query('DROP SCHEMA ' + schema + ' CASCADE');
    } finally {
      await root.end();
    }
  });

  for (const name of ['001_core.sql', '002_anthony_stripe.sql', '003_stripe_refunds.sql']) {
    await pool.query(await readFile(new URL('../db/migrations/' + name, import.meta.url), 'utf8'));
  }
  const businessId = randomUUID();
  const branchId = randomUUID();
  const serviceId = randomUUID();
  await pool.query("INSERT INTO businesses (id, slug) VALUES ($1, 'mibarberia503')", [businessId]);
  await pool.query("INSERT INTO branches (business_id, id, name) VALUES ($1, $2, 'Centro')", [businessId, branchId]);
  await pool.query("INSERT INTO services (business_id, branch_id, id, name, price_minor) VALUES ($1, $2, $3, 'Corte', 1000)",
    [businessId, branchId, serviceId]);

  async function makeAppointment(expired: boolean) {
    const appointmentId = randomUUID();
    const intentId = 'pi_test_' + randomBytes(12).toString('hex');
    await pool.query(
      `INSERT INTO appointments (business_id,branch_id,id,service_id,first_name,last_name,price_minor,starts_at,status,expires_at)
       VALUES ($1,$2,$3,$4,'Ana','Pérez',1000,date_trunc('hour',now())+interval '1 day'+($6::integer * interval '30 minutes'),'confirmed',
         clock_timestamp()+($5::integer * interval '1 minute'))`,
      [businessId, branchId, appointmentId, serviceId, expired ? -1 : 15, expired ? 1 : 0],
    );
    await pool.query(
      `INSERT INTO occupations (business_id,branch_id,starts_at,appointment_id)
       SELECT business_id,branch_id,starts_at,id FROM appointments WHERE business_id=$1 AND branch_id=$2 AND id=$3`,
      [businessId, branchId, appointmentId],
    );
    await pool.query(
      `INSERT INTO stripe_payment_intents (business_id,branch_id,appointment_id,stripe_pi_id,amount_minor,currency,status,client_secret)
       VALUES ($1,$2,$3,$4,1000,'usd','requires_payment_method','test_secret')`,
      [businessId, branchId, appointmentId, intentId],
    );
    return { appointmentId, intentId };
  }

  const baseUrl = await app.listen({ host: '127.0.0.1', port: 0 });
  function payload(eventId: string, intentId: string, appointmentId: string) {
    return JSON.stringify({ id: eventId, type: 'payment_intent.succeeded', data: { object: {
      id: intentId, status: 'succeeded', amount: 1000, amount_received: 1000, currency: 'usd',
      metadata: { businessId, branchId, appointmentId },
    } } });
  }
  async function send(body: string, signingSecret = secret) {
    const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret: signingSecret });
    return fetch(baseUrl + '/webhooks/stripe', {
      method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': signature }, body,
    });
  }

  const active = await makeAppointment(false);
  const before = await pool.query('SELECT expires_at > clock_timestamp() AS active FROM appointments WHERE id=$1', [active.appointmentId]);
  assert.equal(before.rows[0].active, true);
  const eventId = 'evt_test_' + randomBytes(12).toString('hex');
  const body = payload(eventId, active.intentId, active.appointmentId);
  assert.equal((await send(body, 'whsec_wrong')).status, 400);
  const responses = await Promise.all([send(body), send(body)]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  const { rows: [appointment] } = await pool.query('SELECT status,expires_at FROM appointments WHERE id=$1', [active.appointmentId]);
  const { rows: [payments] } = await pool.query('SELECT count(*) AS total FROM payments WHERE appointment_id=$1 AND status=$2', [active.appointmentId, 'paid']);
  const { rows: [event] } = await pool.query('SELECT status,attempts FROM stripe_webhook_events WHERE event_id=$1', [eventId]);
  const { rows: [occupation] } = await pool.query('SELECT count(*) AS total FROM occupations WHERE appointment_id=$1', [active.appointmentId]);
  assert.equal(appointment.status, 'confirmed');
  assert.equal(appointment.expires_at, null);
  assert.equal(payments.total, '1');
  assert.equal(event.status, 'processed');
  assert.equal(event.attempts, 1);
  assert.equal(occupation.total, '1');
  console.log('Webhook HTTP: firma válida 200, firma inválida 400, expires_at NULL, pagos=1 tras dos solicitudes');

  const late = await makeAppointment(true);
  const lateResponse = await send(payload('evt_test_' + randomBytes(12).toString('hex'), late.intentId, late.appointmentId));
  assert.equal(lateResponse.status, 200);
  const { rows: [lateRow] } = await pool.query(
    `SELECT a.status,p.requires_review,r.reason,
            (SELECT count(*) FROM occupations o WHERE o.business_id=a.business_id AND o.branch_id=a.branch_id AND o.appointment_id=a.id) AS occupations
     FROM appointments a JOIN payments p ON (p.business_id,p.branch_id,p.appointment_id)=(a.business_id,a.branch_id,a.id)
     JOIN payment_reviews r ON (r.business_id,r.branch_id,r.payment_id)=(p.business_id,p.branch_id,p.id)
     WHERE a.id=$1`, [late.appointmentId],
  );
  assert.equal(lateRow.status, 'expired');
  assert.equal(lateRow.requires_review, true);
  assert.equal(lateRow.reason, 'late');
  assert.equal(lateRow.occupations, '0');
  console.log('Pago tardío: cita expirada, espacio liberado y pago en revisión');
});
