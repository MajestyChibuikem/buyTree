const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/app');
const { createSeller, createProduct, createUser, guestDelivery } = require('./support/fixtures');

let t; // test app

before(async () => { t = await startTestApp(); });
after(async () => { await t.close(); });

const checkout = (seller, items, delivery = guestDelivery(), token) =>
  t.request('POST', '/api/orders/create', {
    token,
    body: {
      orders: [{ sellerId: seller.id, items: items.map(([p, quantity]) => ({ productId: p.id, quantity })) }],
      deliveryDetails: delivery,
    },
  });

const verify = (reference) => t.request('GET', `/api/orders/verify/${reference}`);

const chargeSuccess = (reference) => ({ event: 'charge.success', data: { reference } });

const stockOf = async (product) =>
  (await t.db.query('SELECT quantity_available FROM products WHERE id = $1', [product.id])).rows[0].quantity_available;

const ordersFor = async (reference) =>
  (await t.db.query('SELECT * FROM orders WHERE paystack_reference = $1', [reference])).rows;

const intentFor = async (reference) =>
  (await t.db.query('SELECT * FROM payment_intents WHERE reference = $1', [reference])).rows[0];

describe('guest checkout, end to end', () => {
  test('pay, verify, and get exactly one correct order', async () => {
    const seller = await createSeller(t.db);
    const shirt = await createProduct(t.db, seller.id, { price: 2500, quantity_available: 5 });
    const delivery = guestDelivery();

    const init = await checkout(seller, [[shirt, 2]], delivery);
    assert.equal(init.status, 200, JSON.stringify(init.body));
    const { reference, authorization_url } = init.body.data;
    assert.match(authorization_url, /paystack/);

    // Paystack was asked for the server-computed amount, in whole kobo.
    const { amount, request } = t.paystack.transactions.get(reference);
    assert.equal(amount, 500000);
    // The seller's share goes to their own account; BuyTree keeps 5% and pays Paystack's fee.
    assert.equal(request.subaccount, seller.paystack_subaccount_code);
    assert.equal(request.transaction_charge, 25000);
    assert.equal(request.bearer, 'account');

    // Before the buyer pays, verification creates nothing.
    const early = await verify(reference);
    assert.equal(early.status, 400);
    assert.equal((await ordersFor(reference)).length, 0);
    assert.equal(await stockOf(shirt), 5);

    t.paystack.markPaid(reference);
    const done = await verify(reference);
    assert.equal(done.status, 200, JSON.stringify(done.body));
    assert.equal(done.body.data.orders.length, 1);
    assert.match(done.body.data.orders[0].trackingToken, /^BT-/);

    const [order] = await ordersFor(reference);
    assert.equal(order.buyer_id, null);
    assert.equal(order.buyer_email, delivery.email);
    assert.equal(order.payment_status, 'paid');
    assert.equal(order.status, 'pending');
    assert.equal(order.total_amount, '5000.00');
    assert.equal(order.platform_fee, '250.00');
    assert.equal(order.seller_amount, '4750.00');
    assert.equal(order.payout_status, 'automatic');
    assert.equal(await stockOf(shirt), 3);

    const items = (await t.db.query('SELECT * FROM order_items WHERE order_id = $1', [order.id])).rows;
    assert.equal(items.length, 1);
    assert.equal(items[0].quantity, 2);
    assert.equal(items[0].product_price, '2500.00');
    assert.equal(items[0].subtotal, '5000.00');

    assert.equal((await intentFor(reference)).status, 'completed');
  });

  test('verifying the same payment again returns the same order and takes stock once', async () => {
    const seller = await createSeller(t.db);
    const bag = await createProduct(t.db, seller.id, { price: 8000, quantity_available: 4 });
    const { body } = await checkout(seller, [[bag, 1]]);
    const { reference } = body.data;
    t.paystack.markPaid(reference);

    const first = await verify(reference);
    const second = await verify(reference);
    assert.equal(second.status, 200);
    assert.deepEqual(second.body.data.orders, first.body.data.orders);
    assert.equal((await ordersFor(reference)).length, 1);
    assert.equal(await stockOf(bag), 3);
  });

  test('prices are charged in exact kobo with no floating-point drift', async () => {
    const seller = await createSeller(t.db);
    const item = await createProduct(t.db, seller.id, { price: 4999.99 });
    const { status, body } = await checkout(seller, [[item, 3]]);
    assert.equal(status, 200, JSON.stringify(body));
    const amount = t.paystack.transactions.get(body.data.reference).amount;
    assert.ok(Number.isInteger(amount));
    assert.equal(amount, 1499997);
  });
});

describe('Paystack webhook', () => {
  test('creates the order when the buyer never returns to the site', async () => {
    const seller = await createSeller(t.db);
    const shoe = await createProduct(t.db, seller.id, { price: 12000, quantity_available: 2 });
    const { body } = await checkout(seller, [[shoe, 1]]);
    const { reference } = body.data;
    t.paystack.markPaid(reference);

    const res = await t.sendWebhook(chargeSuccess(reference));
    assert.equal(res.status, 200);
    assert.equal((await ordersFor(reference)).length, 1);
    assert.equal(await stockOf(shoe), 1);

    // The buyer's browser arriving later just reads the same order.
    const late = await verify(reference);
    assert.equal(late.status, 200);
    assert.equal((await ordersFor(reference)).length, 1);
    assert.equal(await stockOf(shoe), 1);
  });

  test('webhook and browser callback arriving at the same moment create one order', async () => {
    const seller = await createSeller(t.db);
    const watch = await createProduct(t.db, seller.id, { price: 20000, quantity_available: 3 });
    const { body } = await checkout(seller, [[watch, 1]]);
    const { reference } = body.data;
    t.paystack.markPaid(reference);

    const results = await Promise.all([
      verify(reference),
      t.sendWebhook(chargeSuccess(reference)),
      verify(reference),
      t.sendWebhook(chargeSuccess(reference)),
    ]);
    for (const r of results) assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await ordersFor(reference)).length, 1);
    assert.equal(await stockOf(watch), 2);
  });

  test('rejects a forged signature and creates nothing', async () => {
    const seller = await createSeller(t.db);
    const p = await createProduct(t.db, seller.id);
    const { body } = await checkout(seller, [[p, 1]]);
    const { reference } = body.data;
    t.paystack.markPaid(reference);

    const res = await t.sendWebhook(chargeSuccess(reference), { signature: 'deadbeef' });
    assert.equal(res.status, 401);
    assert.equal((await ordersFor(reference)).length, 0);
  });

  test('does not trust the webhook payload: an unpaid reference creates nothing', async () => {
    const seller = await createSeller(t.db);
    const p = await createProduct(t.db, seller.id);
    const { body } = await checkout(seller, [[p, 1]]);
    // Correctly signed, but Paystack's API says the transaction was not paid.
    const res = await t.sendWebhook(chargeSuccess(body.data.reference));
    assert.equal(res.status, 200);
    assert.equal((await ordersFor(body.data.reference)).length, 0);
  });

  test('acknowledges events it does not handle', async () => {
    const res = await t.sendWebhook({ event: 'transfer.success', data: {} });
    assert.equal(res.status, 200);
  });
});

describe('payments that cannot be fulfilled are recorded for refund, not lost', () => {
  test('two buyers pay for the last unit: one order, one refund, stock never negative', async () => {
    const seller = await createSeller(t.db);
    const last = await createProduct(t.db, seller.id, { price: 6000, quantity_available: 1 });

    const a = await checkout(seller, [[last, 1]]);
    const b = await checkout(seller, [[last, 1]]);
    assert.equal(a.status, 200);
    assert.equal(b.status, 200); // both saw stock available when they started
    t.paystack.markPaid(a.body.data.reference);
    t.paystack.markPaid(b.body.data.reference);

    const [ra, rb] = await Promise.all([verify(a.body.data.reference), verify(b.body.data.reference)]);
    const statuses = [ra.status, rb.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const loser = ra.status === 409 ? a : b;
    const loserRes = ra.status === 409 ? ra : rb;
    assert.equal(loserRes.body.code, 'NEEDS_REFUND');
    assert.match(loserRes.body.message, /refund/i);

    const intent = await intentFor(loser.body.data.reference);
    assert.equal(intent.status, 'needs_refund');
    assert.match(intent.failure_reason, /Out of stock/);
    assert.equal((await ordersFor(loser.body.data.reference)).length, 0);
    assert.equal(await stockOf(last), 0);
  });

  test('a payment for a different amount than priced is flagged for refund', async () => {
    const seller = await createSeller(t.db);
    const p = await createProduct(t.db, seller.id, { price: 5000 });
    const { body } = await checkout(seller, [[p, 1]]);
    t.paystack.markPaid(body.data.reference, { amount: 100 });

    const res = await verify(body.data.reference);
    assert.equal(res.status, 409);
    assert.equal((await intentFor(body.data.reference)).status, 'needs_refund');
    assert.equal((await ordersFor(body.data.reference)).length, 0);
  });
});

describe('paying the seller', () => {
  test('a shop with no real payout account cannot take payments', async () => {
    const seller = await createSeller(t.db);
    const cap = await createProduct(t.db, seller.id, { price: 5000, quantity_available: 5 });
    for (const code of [null, 'ACCT_test_1700000000000']) {
      await t.db.query('UPDATE sellers SET paystack_subaccount_code = $1 WHERE id = $2', [code, seller.id]);
      const before = t.paystack.calls.initialize;
      const res = await checkout(seller, [[cap, 1]]);
      assert.equal(res.status, 409);
      assert.match(res.body.message, /can't take payments/);
      assert.equal(t.paystack.calls.initialize, before);
    }
  });

  test('a payment Paystack did not split is kept as owed to the seller', async () => {
    const seller = await createSeller(t.db);
    const cap = await createProduct(t.db, seller.id, { price: 5000, quantity_available: 5 });
    const { reference } = (await checkout(seller, [[cap, 1]])).body.data;
    t.paystack.markPaid(reference, { subaccount: {} });
    assert.equal((await verify(reference)).status, 200);
    const [order] = await ordersFor(reference);
    assert.equal(order.payment_status, 'paid');
    assert.equal(order.payout_status, 'pending');
  });
});

describe('checkout validation', () => {
  let seller;
  let product;
  before(async () => {
    seller = await createSeller(t.db);
    product = await createProduct(t.db, seller.id, { price: 5000, quantity_available: 3 });
  });

  test('rejects zero, negative and fractional quantities', async () => {
    for (const quantity of [0, -2, 1.5, 'abc']) {
      const res = await checkout(seller, [[product, quantity]]);
      assert.equal(res.status, 400, `quantity ${quantity}`);
    }
  });

  test('rejects more than the stock available', async () => {
    const res = await checkout(seller, [[product, 4]]);
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'OUT_OF_STOCK');
  });

  test('counts repeated lines of the same product together against stock', async () => {
    const res = await checkout(seller, [[product, 2], [product, 2]]);
    assert.equal(res.status, 409);
  });

  test('enforces the ₦4,000 minimum', async () => {
    const cheap = await createProduct(t.db, seller.id, { price: 1500 });
    const res = await checkout(seller, [[cheap, 2]]);
    assert.equal(res.status, 400);
    assert.match(res.body.message, /Minimum/);
  });

  test('requires a valid email for guests', async () => {
    const res = await checkout(seller, [[product, 1]], guestDelivery({ email: 'not-an-email' }));
    assert.equal(res.status, 400);
  });

  test('rejects products that belong to another shop', async () => {
    const other = await createSeller(t.db);
    const theirs = await createProduct(t.db, other.id);
    const res = await checkout(seller, [[theirs, 1]]);
    assert.equal(res.status, 404);
  });

  test('one payment covers one shop', async () => {
    const other = await createSeller(t.db);
    const theirs = await createProduct(t.db, other.id);
    const res = await t.request('POST', '/api/orders/create', {
      body: {
        orders: [
          { sellerId: seller.id, items: [{ productId: product.id, quantity: 1 }] },
          { sellerId: other.id, items: [{ productId: theirs.id, quantity: 1 }] },
        ],
        deliveryDetails: guestDelivery(),
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'MULTIPLE_SELLERS');
  });

  test('does not leak internal error details to the client', async () => {
    t.paystack.setFailInitialize(true);
    try {
      const res = await checkout(seller, [[product, 1]]);
      assert.equal(res.status, 502);
      assert.equal(res.body.error, undefined);
      const { rows } = await t.db.query(
        `SELECT status FROM payment_intents ORDER BY id DESC LIMIT 1`
      );
      assert.equal(rows[0].status, 'failed');
    } finally {
      t.paystack.setFailInitialize(false);
    }
  });

  test('unknown payment reference is a 404', async () => {
    const res = await verify('BT-does-not-exist');
    assert.equal(res.status, 404);
  });
});

describe('signed-in buyers', () => {
  test('order is linked to the account and the email on file is used', async () => {
    const seller = await createSeller(t.db);
    const p = await createProduct(t.db, seller.id, { price: 4500 });
    const buyer = await createUser(t.db);

    const { status, body } = await checkout(seller, [[p, 1]], guestDelivery({ email: undefined }), t.shopTokenFor(buyer.id, seller.id));
    assert.equal(status, 200, JSON.stringify(body));
    t.paystack.markPaid(body.data.reference);
    await verify(body.data.reference);

    const [order] = await ordersFor(body.data.reference);
    assert.equal(order.buyer_id, buyer.id);
    assert.equal(order.buyer_email, buyer.email);
  });
});
