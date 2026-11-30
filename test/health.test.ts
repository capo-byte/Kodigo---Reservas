import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import Stripe from 'stripe';
import { makeApp } from '../src/app.js';

test('health informa si PostgreSQL responde', async () => {
  let available = true;
  const pool = { query: async () => {
    if (!available) throw new Error('database unavailable');
    return { rows: [{ '?column?': 1 }] };
  } } as unknown as Pool;
  const app = makeApp(pool, new Stripe('sk_test_dummy'));
  try {
    const healthy = await app.inject('/health');
    assert.equal(healthy.statusCode, 200);
    assert.deepEqual(healthy.json(), { status: 'ok', db: 'connected' });
    const preflight = await app.inject({ method: 'OPTIONS', url: '/admin/negocios/test/sucursales/test/servicios/test/precio', headers: {
      origin: 'https://frontend.onrender.com', 'access-control-request-method': 'PATCH',
      'access-control-request-headers': 'authorization,content-type',
    } });
    assert.equal(preflight.statusCode, 204);
    assert.equal(preflight.headers['access-control-allow-origin'], 'https://frontend.onrender.com');
    assert.match(String(preflight.headers['access-control-allow-methods']), /\bPATCH\b/);
    assert.match(String(preflight.headers['access-control-allow-headers']), /authorization/);
    available = false;
    const unhealthy = await app.inject('/health');
    assert.equal(unhealthy.statusCode, 503);
    assert.deepEqual(unhealthy.json(), { status: 'error', db: 'disconnected' });
  } finally {
    await app.close();
  }
});
