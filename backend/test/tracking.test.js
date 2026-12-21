const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/app');
const { createSeller, createProduct, guestDelivery } = require('./support/fixtures');

let t;
let first;
let second;
let buyer;

async function placePaidOrder(sellerId, productId, delivery) {
  const init = await t.request('POST', '/api/orders/create', {
    body: { orders: [{ sellerId, items: [{ productId, quantity: 1 }] }], deliveryDetails: delivery },
  });
  assert.equal(init.status, 200, JSON.stringify(init.body));
  t.paystack.markPaid(init.body.data.reference);
  const done = await t.request('GET', `/api/orders/verify/${init.body.data.reference}`);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return done.body.data.orders[0];
}

before(async () => {
  t = await startTestApp();
  const shopA = await createSeller(t.db);
  const shopB = await createSeller(t.db);
  const productA = await createProduct(t.db, shopA.id, { price: 5000, quantity_available: 10 });
  const productB = await createProduct(t.db, shopB.id, { price: 7000, quantity_available: 10 });
  buyer = guestDelivery();
  first = await placePaidOrder(shopA.id, productA.id, buyer);
  second = await placePaidOrder(shopB.id, productB.id, buyer);
});

after(async () => { await t.close(); });

test("a tracking link shows only its own order, not the buyer's other orders", async () => {
  const res = await t.request('GET', `/api/orders/track/${first.trackingToken}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.order.order_number, first.orderNumber);
  assert.equal(res.body.data.history, undefined);

  const body = JSON.stringify(res.body);
  assert.ok(!body.includes(second.trackingToken), "response leaks the other order's tracking link");
  assert.ok(!body.includes(second.orderNumber), 'response leaks the other order');
});

test("new tracking links are random and don't carry the buyer's email", async () => {
  assert.match(first.trackingToken, /^BT-[0-9a-f]{32}$/);
  assert.notEqual(first.trackingToken, second.trackingToken);
});

test('links in the old format still open their order', async () => {
  const legacy = 'BT-0123456789abcdef-1700120c0f0b1c1c4b17010b0b1b';
  await t.db.query('UPDATE orders SET tracking_token = $1 WHERE order_number = $2', [legacy, second.orderNumber]);
  const res = await t.request('GET', `/api/orders/track/${legacy}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.order.order_number, second.orderNumber);
});
