// Boots the real Express app against an isolated test database and a fake Paystack.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { createTestDatabase } = require('./db');
const { startFakePaystack } = require('./fake-paystack');

const PAYSTACK_SECRET_KEY = 'sk_test_buytree_fake';
const JWT_SECRET = 'test-jwt-secret';

/**
 * @param {{ rateLimits?: boolean }} [options] rate limits are off unless a test asks
 *   for them, so the rest of the suite isn't throttled.
 */
async function startTestApp({ rateLimits = false } = {}) {
  const database = await createTestDatabase();
  const paystack = await startFakePaystack();

  // Must be set before the app (and config/database.js) is first required.
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = process.env.LOG_LEVEL || 'ERROR';
  process.env.DATABASE_URL = database.url;
  process.env.PAYSTACK_BASE_URL = paystack.url;
  process.env.PAYSTACK_SECRET_KEY = PAYSTACK_SECRET_KEY;
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.FRONTEND_URL = 'http://localhost:5173';
  process.env.RATE_LIMITS = rateLimits ? 'on' : 'off';

  const app = require('../../src/app');
  const db = require('../../src/config/database');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  /** Call the API. Returns { status, body }. */
  const request = async (method, path, { body, token, headers = {}, raw } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined || raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = text; }
    return { status: res.status, body: parsed, headers: res.headers };
  };

  /** A seller or admin signed in to BuyTree. */
  const tokenFor = (userId) => jwt.sign({ id: userId }, JWT_SECRET, { expiresIn: '1h' });
  /** A buyer signed in at one shop. */
  const shopTokenFor = (userId, shopId) => jwt.sign({ id: userId, shop: shopId }, JWT_SECRET, { expiresIn: '1h' });

  /** Send a correctly signed Paystack webhook. */
  const sendWebhook = (event, { signature } = {}) => {
    const raw = JSON.stringify(event);
    const sig = signature ?? crypto.createHmac('sha512', PAYSTACK_SECRET_KEY).update(raw).digest('hex');
    return request('POST', '/api/payments/paystack/webhook', { raw, headers: { 'x-paystack-signature': sig } });
  };

  const close = async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.end();
    await paystack.close();
    await database.drop();
  };

  return { db, paystack, request, tokenFor, shopTokenFor, sendWebhook, close };
}

module.exports = { startTestApp };
