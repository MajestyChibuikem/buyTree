const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { createTestDatabase } = require('./support/db');
const { listMigrationFiles } = require('../src/migrations/run');

let db;
let pool;

before(async () => {
  db = await createTestDatabase();
  pool = new Pool({ connectionString: db.url });
});

after(async () => {
  await pool.end();
  await db.drop();
});

test('every migration file is applied to a fresh database', async () => {
  const { rows } = await pool.query('SELECT name FROM migrations ORDER BY name');
  assert.deepEqual(rows.map(r => r.name), listMigrationFiles());
});

test('tables the app depends on exist', async () => {
  const required = [
    'users', 'sellers', 'products', 'carts', 'cart_items', 'orders', 'order_items',
    'disputes', 'reviews', 'review_helpful', 'order_status_history', 'order_seller_notes',
    'password_reset_tokens',
  ];
  const { rows } = await pool.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
  );
  const present = new Set(rows.map(r => r.table_name));
  for (const table of required) {
    assert.ok(present.has(table), `missing table: ${table}`);
  }
});

test('reviews support guest buyers (021 applied on top of 010a)', async () => {
  const { rows } = await pool.query(
    `SELECT is_nullable FROM information_schema.columns
     WHERE table_name = 'reviews' AND column_name = 'buyer_id'`
  );
  assert.equal(rows[0].is_nullable, 'YES');
});
