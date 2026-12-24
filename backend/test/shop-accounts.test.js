// Optional buyer accounts: one per email, usable at every shop, signed in to per shop.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { startTestApp } = require('./support/app');
const { createSeller, createProduct, guestDelivery } = require('./support/fixtures');

let t;
let ada; let tunde; let jacket; let powerBank;
const password = 'market-day-42';

before(async () => {
  t = await startTestApp();
  ada = await createSeller(t.db);
  tunde = await createSeller(t.db);
  jacket = await createProduct(t.db, ada.id, { price: 28000, quantity_available: 100 });
  powerBank = await createProduct(t.db, tunde.id, { price: 9000, quantity_available: 100 });
});
after(async () => { await t.close(); });

const account = (shop, action, body) => t.request('POST', `/api/shops/${shop.shop_slug}/account/${action}`, { body });
const newEmail = () => `buyer-${crypto.randomBytes(4).toString('hex')}@example.test`;
const ordersAt = (shop, token) => t.request('GET', `/api/orders/user/shop/${shop.shop_slug}`, { token });

async function buy(shop, product, { token, delivery = guestDelivery() } = {}) {
  const init = await t.request('POST', '/api/orders/create', {
    token,
    body: { orders: [{ sellerId: shop.id, items: [{ productId: product.id, quantity: 1 }] }], deliveryDetails: delivery },
  });
  assert.equal(init.status, 200, JSON.stringify(init.body));
  t.paystack.markPaid(init.body.data.reference);
  const done = await t.request('GET', `/api/orders/verify/${init.body.data.reference}`);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return { ...done.body.data.orders[0], delivery };
}

describe('signing up at a shop', () => {
  test('makes a buyer, not a seller, signed in at that shop only', async () => {
    const res = await account(ada, 'signup', { email: newEmail(), password, name: 'Chioma Eze' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { token, customer } = res.body.data;
    assert.equal(customer.firstName, 'Chioma');

    const { rows } = await t.db.query('SELECT role, registered_via_shop_id FROM users WHERE id = $1', [customer.id]);
    assert.deepEqual(rows[0], { role: 'buyer', registered_via_shop_id: ada.id });

    assert.equal((await t.request('GET', `/api/shops/${ada.shop_slug}/account/me`, { token })).status, 200);
    assert.equal((await t.request('GET', `/api/shops/${tunde.shop_slug}/account/me`, { token })).status, 401);
    assert.equal((await ordersAt(tunde, token)).status, 401);
  });

  test('with an email that has an account says so, without naming the other shop', async () => {
    const email = newEmail();
    assert.equal((await account(ada, 'signup', { email, password })).status, 201);

    const res = await account(tunde, 'signup', { email: email.toUpperCase(), password: 'something-else' });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'ACCOUNT_EXISTS');
    assert.match(res.body.message, /already has a BuyTree account/);
    assert.ok(res.body.message.includes(tunde.shop_name));
    assert.ok(!JSON.stringify(res.body).includes(ada.shop_name));

    // The same email and password then work here.
    const login = await account(tunde, 'login', { email, password });
    assert.equal(login.status, 200);
    assert.equal((await ordersAt(tunde, login.body.data.token)).status, 200);
    assert.equal((await account(tunde, 'login', { email, password: 'something-else' })).status, 401);
  });

  test('checks the email, the password and the shop', async () => {
    assert.equal((await account(ada, 'signup', { email: 'nope', password })).status, 400);
    assert.equal((await account(ada, 'signup', { email: newEmail(), password: 'short' })).status, 400);
    assert.equal((await account({ shop_slug: 'no-such-shop' }, 'signup', { email: newEmail(), password })).status, 404);
  });
});

describe('saving details after paying as a guest', () => {
  test('needs only a password, and keeps the order', async () => {
    const order = await buy(ada, jacket);
    const res = await account(ada, 'signup', { trackingToken: order.trackingToken, password, email: 'ignored@example.test' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const { token, customer } = res.body.data;
    assert.equal(customer.email, order.delivery.email);
    assert.deepEqual(customer.delivery, {
      name: order.delivery.name, phone: order.delivery.phone, address: order.delivery.address,
    });

    const orders = await ordersAt(ada, token);
    assert.deepEqual(orders.body.data.map((o) => o.tracking_token), [order.trackingToken]);

    const again = await account(ada, 'signup', { trackingToken: order.trackingToken, password });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'ORDER_SAVED');
  });

  test("another shop can't use the order's link", async () => {
    const order = await buy(ada, jacket);
    assert.equal((await account(tunde, 'signup', { trackingToken: order.trackingToken, password })).status, 404);
  });

  test('with an existing account, logging in keeps the order', async () => {
    const email = newEmail();
    await account(ada, 'signup', { email, password });
    const order = await buy(tunde, powerBank, { delivery: guestDelivery({ email }) });

    const refused = await account(tunde, 'signup', { trackingToken: order.trackingToken, password });
    assert.equal(refused.body.code, 'ACCOUNT_EXISTS');

    const login = await account(tunde, 'login', { email, password, trackingToken: order.trackingToken });
    const orders = await ordersAt(tunde, login.body.data.token);
    assert.deepEqual(orders.body.data.map((o) => o.tracking_token), [order.trackingToken]);
  });

  test("logging in never takes someone else's order", async () => {
    const email = newEmail();
    await account(ada, 'signup', { email, password });
    const order = await buy(ada, jacket); // a different email
    const login = await account(ada, 'login', { email, password, trackingToken: order.trackingToken });
    assert.equal(login.status, 200);
    assert.deepEqual((await ordersAt(ada, login.body.data.token)).body.data, []);
  });

  test('signing up with an email alone does not reveal orders placed with it', async () => {
    const order = await buy(ada, jacket);
    const res = await account(ada, 'signup', { email: order.delivery.email, password });
    assert.equal(res.status, 201);
    assert.deepEqual((await ordersAt(ada, res.body.data.token)).body.data, []);
    assert.equal(res.body.data.customer.delivery.address, '');
  });
});

describe('one account at two shops', () => {
  test('delivery details carry over, order history does not', async () => {
    const order = await buy(ada, jacket);
    await account(ada, 'signup', { trackingToken: order.trackingToken, password });

    const { body } = await account(tunde, 'login', { email: order.delivery.email, password });
    assert.equal(body.data.customer.delivery.address, order.delivery.address);
    assert.deepEqual((await ordersAt(tunde, body.data.token)).body.data, []);
  });

  test('being signed in at one shop makes you a guest at the other', async () => {
    const signedUp = await account(ada, 'signup', { email: newEmail(), password });
    const order = await buy(tunde, powerBank, { token: signedUp.body.data.token });
    const { rows } = await t.db.query('SELECT buyer_id, buyer_email FROM orders WHERE order_number = $1', [order.orderNumber]);
    assert.deepEqual(rows[0], { buyer_id: null, buyer_email: order.delivery.email });
  });
});

test('the main site only signs up sellers, and a store account can log in there to start selling', async () => {
  const email = newEmail();
  const signup = await t.request('POST', '/api/auth/signup', { body: { email, password, firstName: 'Ada', role: 'buyer' } });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.data.user.role, 'seller');

  const buyerEmail = newEmail();
  await account(ada, 'signup', { email: buyerEmail, password });
  const again = await t.request('POST', '/api/auth/signup', { body: { email: buyerEmail, password } });
  assert.equal(again.status, 400);
  assert.match(again.body.message, /Log in with it to set up your store/);
  assert.equal((await t.request('POST', '/api/auth/login', { body: { email: buyerEmail, password } })).status, 200);
});

test('a reset password works for the next login', async () => {
  const email = newEmail();
  const { body } = await account(ada, 'signup', { email, password });
  await t.db.query(
    `INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, 'reset-me', NOW() + INTERVAL '1 hour')`,
    [body.data.customer.id]
  );
  const reset = await t.request('POST', '/api/password-reset/reset', {
    body: { token: 'reset-me', newPassword: 'brand-new-pass', shopSlug: ada.shop_slug },
  });
  assert.equal(reset.status, 200, JSON.stringify(reset.body));
  assert.equal((await account(ada, 'login', { email, password })).status, 401);
  assert.equal((await account(ada, 'login', { email, password: 'brand-new-pass' })).status, 200);
});
