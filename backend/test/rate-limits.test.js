const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/app');

let t;
const ORIGIN = 'http://localhost:5173';
const login = (email, password) =>
  t.request('POST', '/api/auth/login', { body: { email, password }, headers: { Origin: ORIGIN } });

before(async () => {
  t = await startTestApp({ rateLimits: true });
});

after(async () => { await t.close(); });

test('repeated failed logins for one email are refused, with a readable message', async () => {
  const email = 'target@example.test';
  for (let i = 0; i < 10; i++) {
    const res = await login(email, 'wrong-password');
    assert.equal(res.status, 401, `attempt ${i + 1}`);
  }
  const blocked = await login(email, 'wrong-password');
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.success, false);
  assert.match(blocked.body.message, /failed sign-in attempts/);
  assert.ok(blocked.headers.get('retry-after'), 'says when to retry');
  // The browser can only read the message if the reply carries CORS headers.
  assert.equal(blocked.headers.get('access-control-allow-origin'), ORIGIN);

  // Someone else on the same network (same IP) can still sign in.
  const other = await login('someone-else@example.test', 'wrong-password');
  assert.equal(other.status, 401);
});

test('successful logins never use up the allowance', async () => {
  const email = 'regular@example.test';
  const password = 'correct-horse-battery';
  const signup = await t.request('POST', '/api/auth/signup', {
    body: { email, password, firstName: 'Ada', lastName: 'Obi', phone: '08000000000' },
  });
  assert.equal(signup.status, 201, JSON.stringify(signup.body));
  for (let i = 0; i < 15; i++) {
    const res = await login(email, password);
    assert.equal(res.status, 200, `login ${i + 1}`);
  }
});

test('confirming delivery or disputing through a tracking link is limited', async () => {
  const url = '/api/orders/track/BT-doesnotexist/confirm-delivery';
  for (let i = 0; i < 10; i++) {
    const res = await t.request('POST', url, { body: {} });
    assert.equal(res.status, 404, `attempt ${i + 1}`);
  }
  const blocked = await t.request('POST', '/api/orders/track/BT-other/dispute', {
    body: { disputeType: 'not_received', description: 'x' },
  });
  assert.equal(blocked.status, 429, 'confirm and dispute share one allowance');
});

test("Paystack's webhook and the health check are never limited", async () => {
  const normal = await t.request('GET', '/api/products');
  assert.ok(normal.headers.get('ratelimit-policy') || normal.headers.get('ratelimit'), 'ordinary requests are counted');

  const health = await t.request('GET', '/api/health');
  assert.equal(health.headers.get('ratelimit'), null);

  const webhook = await t.sendWebhook({ event: 'charge.success', data: { reference: 'nothing-here' } });
  assert.notEqual(webhook.status, 429);
  assert.equal(webhook.headers.get('ratelimit'), null);
});
