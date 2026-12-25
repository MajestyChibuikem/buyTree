const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/app');
const { createSeller, createProduct, createUser, guestDelivery } = require('./support/fixtures');

let t;
let seller;
let sellerToken;
let product;
let guestOrder; // { orderId, orderNumber, trackingToken }
let memberOrder;
let guest;
let member;

/** Place and pay for an order through the real checkout flow. */
async function placePaidOrder({ delivery, token, quantity = 1 }) {
  const init = await t.request('POST', '/api/orders/create', {
    token,
    body: {
      orders: [{ sellerId: seller.id, items: [{ productId: product.id, quantity }] }],
      deliveryDetails: delivery,
    },
  });
  assert.equal(init.status, 200, JSON.stringify(init.body));
  t.paystack.markPaid(init.body.data.reference);
  const done = await t.request('GET', `/api/orders/verify/${init.body.data.reference}`);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return done.body.data.orders[0];
}

before(async () => {
  t = await startTestApp();
  seller = await createSeller(t.db);
  sellerToken = t.tokenFor(seller.user.id);
  product = await createProduct(t.db, seller.id, { price: 5000, quantity_available: 50 });

  guest = guestDelivery({ name: 'Ngozi Guestbuyer' });
  guestOrder = await placePaidOrder({ delivery: guest });

  member = await createUser(t.db, { first_name: 'Tunde', last_name: 'Member' });
  memberOrder = await placePaidOrder({ delivery: guestDelivery({ email: undefined }), token: t.shopTokenFor(member.id, seller.id) });
});

after(async () => { await t.close(); });

describe('sellers see guest orders', () => {
  test('order list includes guest and signed-in buyers, with contact details', async () => {
    const res = await t.request('GET', '/api/orders/seller/orders', { token: sellerToken });
    assert.equal(res.status, 200);
    const byNumber = new Map(res.body.data.map((o) => [o.order_number, o]));

    const g = byNumber.get(guestOrder.orderNumber);
    assert.ok(g, 'guest order missing from seller list');
    assert.equal(g.first_name, 'Ngozi Guestbuyer');
    assert.equal(g.email, guest.email);
    assert.equal(g.is_guest, true);

    const m = byNumber.get(memberOrder.orderNumber);
    assert.ok(m, 'member order missing from seller list');
    assert.equal(m.first_name, 'Tunde');
    assert.equal(m.email, member.email);
    assert.equal(m.is_guest, false);
  });

  test('order list says what to pack and what the seller earns', async () => {
    const res = await t.request('GET', '/api/orders/seller/orders', { token: sellerToken });
    const g = res.body.data.find((o) => o.order_number === guestOrder.orderNumber);
    assert.deepEqual(
      g.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, subtotal: Number(i.subtotal) })),
      [{ product_id: product.id, quantity: 1, subtotal: 5000 }]
    );
    assert.equal(g.items[0].product_name, product.name);
    assert.equal(Number(g.total_amount), 5000);
    assert.equal(Number(g.platform_fee), 250);
    assert.equal(Number(g.seller_amount), 4750);
    assert.equal(g.payout_status, 'automatic');
  });

  test('buyers get an email for every step a seller moves an order to', async () => {
    const { sendOrderStatusUpdate } = require('../src/services/emailService');
    for (const status of ['ready_for_pickup', 'in_transit', 'delivered']) {
      const sent = await sendOrderStatusUpdate({
        status, order_number: 'BT-1', buyer_email: guest.email, delivery_name: guest.name, shop_name: seller.shop_name,
      });
      assert.equal(sent.success, true, `no email for ${status}`);
    }
  });

  test("seller's product list says each product is active", async () => {
    const res = await t.request('GET', '/api/products/my/products', { token: sellerToken });
    assert.equal(res.status, 200);
    const mine = res.body.data.products.find((p) => p.id === product.id);
    assert.equal(mine.is_active, true);
  });

  test('paginated list includes guests, and the total matches the search', async () => {
    const all = await t.request('GET', '/api/orders/seller/orders/all', { token: sellerToken });
    assert.equal(all.status, 200);
    assert.equal(all.body.data.pagination.total, 2);
    assert.equal(all.body.data.orders.length, 2);

    const search = await t.request('GET', '/api/orders/seller/orders/all?search=Ngozi', { token: sellerToken });
    assert.equal(search.status, 200);
    assert.equal(search.body.data.orders.length, 1);
    assert.equal(search.body.data.pagination.total, 1);
    assert.equal(search.body.data.orders[0].order_number, guestOrder.orderNumber);

    const byEmail = await t.request('GET', `/api/orders/seller/orders/all?search=${encodeURIComponent(guest.email)}`, { token: sellerToken });
    assert.equal(byEmail.body.data.pagination.total, 1);
  });

  test('analytics recent orders include guests', async () => {
    const res = await t.request('GET', '/api/analytics/seller', { token: sellerToken });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const text = JSON.stringify(res.body);
    assert.ok(text.includes(guestOrder.orderNumber), 'guest order missing from analytics');
  });

  test('admin order list includes guests and search works', async () => {
    const admin = await createUser(t.db, { role: 'admin' });
    const token = t.tokenFor(admin.id);

    const list = await t.request('GET', '/api/admin/orders', { token });
    assert.equal(list.status, 200, JSON.stringify(list.body));
    const g = list.body.data.orders.find((o) => o.order_number === guestOrder.orderNumber);
    assert.ok(g, 'guest order missing from admin list');
    assert.equal(g.buyer_email, guest.email);
    assert.equal(g.buyer_name, 'Ngozi Guestbuyer');

    const search = await t.request('GET', `/api/admin/orders?search=${encodeURIComponent(guest.email)}`, { token });
    assert.equal(search.status, 200, JSON.stringify(search.body));
    assert.equal(search.body.data.pagination.total, 1);
  });
});

describe('order status changes', () => {
  const setStatus = (orderId, status) =>
    t.request('PUT', `/api/orders/seller/${orderId}/status`, { token: sellerToken, body: { status } });

  test('seller moves a guest order through the workflow, with history recorded', async () => {
    for (const status of ['processing', 'ready_for_pickup', 'in_transit']) {
      const res = await setStatus(guestOrder.orderId, status);
      assert.equal(res.status, 200, `${status}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.data.status, status);
    }
    const { rows } = await t.db.query(
      `SELECT new_status FROM order_status_history WHERE order_id = $1 AND changed_by IS NOT NULL ORDER BY id`,
      [guestOrder.orderId]
    );
    assert.deepEqual(rows.map((r) => r.new_status), ['processing', 'ready_for_pickup', 'in_transit']);
  });

  test('skipping a step is rejected', async () => {
    const res = await setStatus(memberOrder.orderId, 'in_transit');
    assert.equal(res.status, 400);
  });

  test('a double click applies the change once', async () => {
    const [a, b] = await Promise.all([
      setStatus(memberOrder.orderId, 'processing'),
      setStatus(memberOrder.orderId, 'processing'),
    ]);
    assert.deepEqual([a.status, b.status].sort(), [200, 400]);
    const { rows } = await t.db.query(
      `SELECT COUNT(*)::int AS n FROM order_status_history
       WHERE order_id = $1 AND new_status = 'processing' AND changed_by IS NOT NULL`,
      [memberOrder.orderId]
    );
    assert.equal(rows[0].n, 1);
  });

  test('another seller cannot change the order', async () => {
    const other = await createSeller(t.db);
    const res = await t.request('PUT', `/api/orders/seller/${guestOrder.orderId}/status`, {
      token: t.tokenFor(other.user.id),
      body: { status: 'delivered' },
    });
    assert.equal(res.status, 404);
  });

  test("buyers are never sent BuyTree's fee or the seller's share", async () => {
    const tracked = await t.request('GET', `/api/orders/track/${guestOrder.trackingToken}`);
    const own = await t.request('GET', `/api/orders/${memberOrder.orderId}`, { token: t.tokenFor(member.id) });
    for (const [res, order] of [[tracked, tracked.body.data.order], [own, own.body.data]]) {
      assert.equal(res.status, 200);
      assert.equal(Number(order.total_amount), 5000);
      for (const key of ['platform_fee', 'seller_amount', 'payout_status', 'payout_date']) {
        assert.ok(!(key in order), `${key} was sent to a buyer`);
      }
    }
  });

  test('guest confirms delivery once, even with a double click', async () => {
    const path = `/api/orders/track/${guestOrder.trackingToken}/confirm-delivery`;
    const [a, b] = await Promise.all([
      t.request('POST', path, { body: {} }),
      t.request('POST', path, { body: {} }),
    ]);
    // Exactly one succeeds. The other is refused: 400 if it saw the order already
    // delivered, 409 if it lost the race inside the update.
    const [ok, refused] = [a.status, b.status].sort();
    assert.equal(ok, 200);
    assert.ok([400, 409].includes(refused), `unexpected status ${refused}`);

    const { rows } = await t.db.query('SELECT status, payout_status FROM orders WHERE id = $1', [guestOrder.orderId]);
    assert.equal(rows[0].status, 'delivered');
    assert.equal(rows[0].payout_status, 'automatic'); // paid by Paystack, whatever the delivery status

    const history = await t.db.query(
      `SELECT COUNT(*)::int AS n FROM order_status_history
       WHERE order_id = $1 AND new_status = 'delivered' AND notes = 'Guest buyer confirmed delivery'`,
      [guestOrder.orderId]
    );
    assert.equal(history.rows[0].n, 1);
  });
});
