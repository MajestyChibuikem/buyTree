// Runs once per `npm test`, before any test file.
//
// Provides a Postgres server and a fully migrated template database. Each test file
// then clones the template (see db.js), so files never see each other's data.
//
// - If TEST_DATABASE_URL is set (e.g. a Postgres service in CI), it is used as the
//   admin connection and must point at a database the user can CREATE DATABASE from.
// - Otherwise a throwaway Postgres 17 is started locally with embedded-postgres.

const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { Client, Pool } = require('pg');
const { runMigrations } = require('../../src/migrations/run');

const TEMPLATE_DB = 'buytree_template';
let embedded = null;
let dataDir = null;

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

const withDatabase = (url, database) => {
  const u = new URL(url);
  u.pathname = `/${database}`;
  return u.toString();
};

async function startEmbeddedPostgres() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const port = await freePort();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'buytree-test-pg-'));
  embedded = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: false,
    onLog: () => {},
    onError: () => {},
  });
  await embedded.initialise();
  await embedded.start();
  return `postgres://postgres:postgres@127.0.0.1:${port}/postgres`;
}

async function buildTemplate(adminUrl) {
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEMPLATE_DB}`);
  await admin.end();

  const pool = new Pool({ connectionString: withDatabase(adminUrl, TEMPLATE_DB) });
  try {
    await pool.query(fs.readFileSync(path.join(__dirname, 'supabase-shim.sql'), 'utf8'));
    await runMigrations(pool, { log: () => {} });
  } finally {
    await pool.end();
  }
}

async function globalSetup() {
  const adminUrl = process.env.TEST_DATABASE_URL || (await startEmbeddedPostgres());
  await buildTemplate(adminUrl);
  // Inherited by the test-file processes the runner spawns after this.
  process.env.BUYTREE_TEST_ADMIN_URL = adminUrl;
  process.env.BUYTREE_TEST_TEMPLATE_DB = TEMPLATE_DB;
}

async function globalTeardown() {
  if (embedded) {
    await embedded.stop();
    embedded = null;
  }
  if (dataDir) {
    fs.rmSync(dataDir, { recursive: true, force: true });
    dataDir = null;
  }
}

module.exports = { globalSetup, globalTeardown };
