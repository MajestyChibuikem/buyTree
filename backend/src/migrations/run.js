const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const migrationsDir = __dirname;

const listMigrationFiles = () =>
  fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

/**
 * Run every pending .sql migration in filename order, each in its own transaction.
 * Usable from the CLI (`npm run migrate`) and from tests.
 *
 * @param {import('pg').Pool} pool
 * @param {{ log?: (msg: string) => void }} [options]
 * @returns {Promise<string[]>} names of the migrations that ran
 */
const runMigrations = async (pool, { log = console.log } = {}) => {
  const client = await pool.connect();
  const ran = [];

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    const files = listMigrationFiles();
    if (files.length === 0) {
      log(`No migration files found in ${migrationsDir}`);
      return ran;
    }

    const { rows } = await client.query('SELECT name FROM migrations');
    const executed = new Set(rows.map(r => r.name));

    for (const file of files) {
      if (executed.has(file)) continue;

      log(`Running migration: ${file}`);
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        ran.push(file);
      } catch (error) {
        await client.query('ROLLBACK');
        error.message = `Migration ${file} failed: ${error.message}`;
        throw error;
      }
    }

    log(ran.length ? `Applied ${ran.length} migration(s).` : 'Database is up to date.');
    return ran;
  } finally {
    client.release();
  }
};

module.exports = { runMigrations, listMigrationFiles };

if (require.main === module) {
  require('dotenv').config();
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  });

  runMigrations(pool)
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
