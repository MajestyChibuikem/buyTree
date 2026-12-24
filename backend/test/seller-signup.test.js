// A new seller: an account on BuyTree's own site first, then a store.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { startTestApp } = require('./support/app');

let t;
const password = 'market-day-42';
const newEmail = () => `seller-${crypto.randomBytes(4).toString('hex')}@example.test`;
const store = (overrides = {}) => ({
  shopName: `Campus Kicks ${crypto.randomBytes(4).toString('hex')}`, categories: ['Fashion & Apparel'], bankCode: '999', accountNumber: '0123456789', ...overrides,
});

before(async () => { t = await startTestApp(); });
after(async () => { await t.close(); });

async function signUp() {
  const email = newEmail();
  const res = await t.request('POST', '/api/auth/signup', { body: { email, password, firstName: 'Ada' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { email, token: res.body.data.token, user: res.body.data.user };
}
const me = async (token) => (await t.request('GET', '/api/auth/me', { token })).body.data.user;

// The site sends a seller to store setup when `seller` is empty, and to the dashboard when it isn't.
test('a new seller has no store until they set one up, then login shows it', async () => {
  const { email, token, user } = await signUp();
  assert.equal(user.role, 'seller');
  assert.ok(!user.seller);
  assert.equal((await me(token)).seller, null);

  const created = await t.request('POST', '/api/sellers/register', { token, body: store() });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.data.accountName, 'ADA OBI');

  assert.equal((await me(token)).seller.shop_slug, created.body.data.seller.shop_slug);
  const login = await t.request('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(login.body.data.user.seller.shop_slug, created.body.data.seller.shop_slug);
  assert.equal((await t.request('GET', '/api/sellers/profile/me', { token })).status, 200);
});

test('a bank account that cannot be verified creates no store, and the seller can try again', async () => {
  const { token } = await signUp();
  const failed = await t.request('POST', '/api/sellers/register', { token, body: store({ accountNumber: '0000000000' }) });
  assert.equal(failed.status, 400);
  assert.match(failed.body.message, /Could not verify bank account/);
  assert.equal((await me(token)).seller, null);

  assert.equal((await t.request('POST', '/api/sellers/register', { token, body: store() })).status, 201);
});

test('one account cannot open a second store', async () => {
  const { token } = await signUp();
  assert.equal((await t.request('POST', '/api/sellers/register', { token, body: store() })).status, 201);
  const before = t.paystack.calls.subaccount;
  assert.equal((await t.request('POST', '/api/sellers/register', { token, body: store() })).status, 400);
  assert.equal(t.paystack.calls.subaccount, before);
});

test('a store name that is taken or has no web address is refused before Paystack is called', async () => {
  const first = await signUp();
  const taken = store();
  assert.equal((await t.request('POST', '/api/sellers/register', { token: first.token, body: taken })).status, 201);

  const { token } = await signUp();
  const before = t.paystack.calls.subaccount;
  const same = await t.request('POST', '/api/sellers/register', { token, body: store({ shopName: ` ${taken.shopName.toUpperCase()} ` }) });
  assert.equal(same.status, 409);
  assert.match(same.body.message, /already uses this name/);
  const symbols = await t.request('POST', '/api/sellers/register', { token, body: store({ shopName: '***' }) });
  assert.equal(symbols.status, 400);
  assert.match(symbols.body.message, /web address/);
  assert.equal(t.paystack.calls.subaccount, before);

  assert.equal((await t.request('POST', '/api/sellers/register', { token, body: store() })).status, 201);
});
