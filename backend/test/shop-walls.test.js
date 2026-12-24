// Each shop is walled off: its cart, its payment and nothing of any other shop.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/app');
const { createSeller, createProduct, createUser, guestDelivery } = require('./support/fixtures');

let t;
let ada; let tunde; let jacket; let tee; let powerBank;

before(async () => {
  t = await startTestApp();
  ada = await createSeller(t.db);
  tunde = await createSeller(t.db);
  jacket = await createProduct(t.db, ada.id, { price: 28000 });
  tee = await createProduct(t.db, ada.id, { price: 5000 });
  powerBank = await createProduct(t.db, tunde.id, { price: 9000 });
});
after(async () => { await t.close(); });

const cartAt = async (token, shop) => {
  const res = await t.request('GET', `/api/cart${shop ? `?shop=${shop.shop_slug}` : ''}`, { token });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.data.items.map((i) => i.product_id).sort();
};
const add = (token, product, quantity = 1) =>
  t.request('POST', '/api/cart/add', { token, body: { productId: product.id, quantity } });

const buyerWithBothCarts = async () => {
  const buyer = await createUser(t.db);
  const token = t.tokenFor(buyer.id);
  for (const p of [jacket, tee, powerBank]) {
    const res = await add(token, p);
    assert.equal(res.status, 200, JSON.stringify(res.body));
  }
  return token;
};

describe('a signed-in buyer shopping at two shops', () => {
  test('keeps a separate cart in each', async () => {
    const token = await buyerWithBothCarts();
    assert.deepEqual(await cartAt(token, ada), [jacket.id, tee.id].sort());
    assert.deepEqual(await cartAt(token, tunde), [powerBank.id]);
  });

  test("clearing one shop's cart leaves the other alone", async () => {
    const token = await buyerWithBothCarts();
    const res = await t.request('DELETE', `/api/cart/clear?shop=${ada.shop_slug}`, { token });
    assert.equal(res.status, 200);
    assert.deepEqual(await cartAt(token, ada), []);
    assert.deepEqual(await cartAt(token, tunde), [powerBank.id]);
  });

  test("paying one shop leaves the other shop's cart alone", async () => {
    const token = await buyerWithBothCarts();
    const init = await t.request('POST', '/api/orders/create', {
      token,
      body: {
        orders: [{ sellerId: tunde.id, items: [{ productId: powerBank.id, quantity: 1 }] }],
        deliveryDetails: guestDelivery(),
      },
    });
    assert.equal(init.status, 200, JSON.stringify(init.body));
    t.paystack.markPaid(init.body.data.reference);
    const done = await t.request('GET', `/api/orders/verify/${init.body.data.reference}`);
    assert.equal(done.status, 200);
    assert.deepEqual(await cartAt(token, tunde), []);
    assert.deepEqual(await cartAt(token, ada), [jacket.id, tee.id].sort());
  });
});

describe('one payment covers one shop', () => {
  test('two shops in one payment is refused', async () => {
    const res = await t.request('POST', '/api/orders/create', {
      body: {
        orders: [
          { sellerId: ada.id, items: [{ productId: jacket.id, quantity: 1 }] },
          { sellerId: tunde.id, items: [{ productId: powerBank.id, quantity: 1 }] },
        ],
        deliveryDetails: guestDelivery(),
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, 'MULTIPLE_SELLERS');
  });

  test("another shop's product can't be slipped into a shop's order", async () => {
    const res = await t.request('POST', '/api/orders/create', {
      body: {
        orders: [{ sellerId: ada.id, items: [{ productId: powerBank.id, quantity: 1 }] }],
        deliveryDetails: guestDelivery(),
      },
    });
    assert.equal(res.status, 404);
  });

  test('the payment result says which shop to return to, paid or not', async () => {
    const init = await t.request('POST', '/api/orders/create', {
      body: {
        orders: [{ sellerId: ada.id, items: [{ productId: jacket.id, quantity: 1 }] }],
        deliveryDetails: guestDelivery(),
      },
    });
    const { reference } = init.body.data;
    const unpaid = await t.request('GET', `/api/orders/verify/${reference}`);
    assert.equal(unpaid.status, 400);
    assert.equal(unpaid.body.data.shopSlug, ada.shop_slug);

    t.paystack.markPaid(reference);
    const paid = await t.request('GET', `/api/orders/verify/${reference}`);
    assert.equal(paid.status, 200);
    assert.equal(paid.body.data.shopSlug, ada.shop_slug);
  });
});
