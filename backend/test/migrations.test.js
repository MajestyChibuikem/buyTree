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

test('migrations not yet recorded re-run cleanly over objects that already exist', async () => {
  // Mirrors production: only 001–018 are recorded in `migrations`, while 010a–010c
  // (and possibly 019–021) were applied by hand. Running the rest must not fail.
  const { runMigrations } = require('../src/migrations/run');
  await pool.query(`DELETE FROM migrations WHERE name > '018_fix_017_regressions.sql' OR name LIKE '010_\\_%' ESCAPE '\\'`);
  const { rows: before } = await pool.query('SELECT name FROM migrations ORDER BY name');
  assert.ok(before.every((r) => r.name <= '018_fix_017_regressions.sql'));
  assert.ok(!before.some((r) => /^010[abc]_/.test(r.name)));

  const ran = await runMigrations(pool, { log: () => {} });
  assert.deepEqual(ran, listMigrationFiles().filter((f) => /^010[abc]_/.test(f) || f > '018_fix_017_regressions.sql'));

  const { rows: after } = await pool.query('SELECT name FROM migrations ORDER BY name');
  assert.deepEqual(after.map((r) => r.name), listMigrationFiles());
});

test('reviews support guest buyers (021 applied on top of 010a)', async () => {
  const { rows } = await pool.query(
    `SELECT is_nullable FROM information_schema.columns
     WHERE table_name = 'reviews' AND column_name = 'buyer_id'`
  );
  assert.equal(rows[0].is_nullable, 'YES');
});

test('the public (anon) role can join the waitlist but never read it', async () => {
  const client = await pool.connect();
  const asAnon = async (sql, params) => {
    await client.query('BEGIN; SET LOCAL ROLE anon');
    try {
      return await client.query(sql, params);
    } finally {
      await client.query('ROLLBACK');
    }
  };
  const insert = 'INSERT INTO waitlist (email, name, shop_name, source) VALUES ($1, $2, $3, $4)';
  try {
    await asAnon(insert, ['ada@example.com', 'Ada', 'Ada Bakes', 'test']);
    await assert.rejects(asAnon('SELECT * FROM waitlist'), /permission denied/);
    await assert.rejects(asAnon('DELETE FROM waitlist'), /permission denied/);
    await assert.rejects(asAnon('UPDATE waitlist SET name = $1', ['x']), /permission denied/);
    await assert.rejects(asAnon(insert, ['not-an-email', 'A', null, 'test']), /waitlist_email_format/);

    // One entry per email, whatever the capitalisation.
    await client.query(insert, ['tolu@example.com', 'Tolu', null, 'test']);
    await assert.rejects(asAnon(insert, ['TOLU@example.com', 'Tolu', null, 'test']), /waitlist_email_lower_key/);
  } finally {
    client.release();
  }
});
