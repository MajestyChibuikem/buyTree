const crypto = require('crypto');
const { Client } = require('pg');

const adminUrl = () => {
  const url = process.env.BUYTREE_TEST_ADMIN_URL;
  if (!url) {
    throw new Error('BUYTREE_TEST_ADMIN_URL is not set. Run tests with `npm test`, which starts the test database.');
  }
  return url;
};

const withDatabase = (url, database) => {
  const u = new URL(url);
  u.pathname = `/${database}`;
  return u.toString();
};

/**
 * Create an isolated, fully migrated database for one test file by cloning the
 * template built in global-setup.js. Returns its connection string and a drop().
 */
async function createTestDatabase() {
  const name = `buytree_t_${crypto.randomBytes(6).toString('hex')}`;
  const admin = new Client({ connectionString: adminUrl() });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name} TEMPLATE ${process.env.BUYTREE_TEST_TEMPLATE_DB}`);
  await admin.end();

  return {
    url: withDatabase(adminUrl(), name),
    async drop() {
      const c = new Client({ connectionString: adminUrl() });
      await c.connect();
      await c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await c.end();
    },
  };
}

module.exports = { createTestDatabase };
