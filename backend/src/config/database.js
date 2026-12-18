const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

pool.on('error', (err) => {
  console.error('❌ Database connection error:', err);
});

/**
 * Run `fn` inside a real transaction on a single connection.
 *
 * Never send BEGIN/COMMIT through `pool.query`: each pool.query may run on a
 * different connection, so the statements in between are not actually inside
 * the transaction and a ROLLBACK undoes nothing.
 *
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn  receives the client to query with
 * @returns {Promise<T>} whatever fn returns, after COMMIT
 */
pool.withTransaction = async (fn) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

module.exports = pool;
