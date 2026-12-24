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

// The same buyer, signed in at the shop given.
const at = (buyer, shop) => t.shopTokenFor(buyer.id, shop.id);
const cartAt = async (buyer, shop) => {
  const res = await t.request('GET', '/api/cart', { token: at(buyer, shop) });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.data.items.map((i) => i.product_id).sort();
};
const add = (buyer, shop, product, quantity = 1) =>
  t.request('POST', '/api/cart/add', { token: at(buyer, shop), body: { productId: product.id, quantity } });

const buyerWithBothCarts = async () => {
  const buyer = await createUser(t.db);
  for (const [shop, p] of [[ada, jacket], [ada, tee], [tunde, powerBank]]) {
    const res = await add(buyer, shop, p);
    assert.equal(res.status, 200, JSON.stringify(res.body));
  }
  return buyer;
};

describe('a signed-in buyer shopping at two shops', () => {
  test('keeps a separate cart in each', async () => {
    const buyer = await buyerWithBothCarts();
    assert.deepEqual(await cartAt(buyer, ada), [jacket.id, tee.id].sort());
    assert.deepEqual(await cartAt(buyer, tunde), [powerBank.id]);
  });

  test("clearing one shop's cart leaves the other alone", async () => {
    const buyer = await buyerWithBothCarts();
    const res = await t.request('DELETE', '/api/cart/clear', { token: at(buyer, ada) });
    assert.equal(res.status, 200);
    assert.deepEqual(await cartAt(buyer, ada), []);
    assert.deepEqual(await cartAt(buyer, tunde), [powerBank.id]);
  });

  test("paying one shop leaves the other shop's cart alone", async () => {
    const buyer = await buyerWithBothCarts();
    const init = await t.request('POST', '/api/orders/create', {
      token: at(buyer, tunde),
      body: {
        orders: [{ sellerId: tunde.id, items: [{ productId: powerBank.id, quantity: 1 }] }],
        deliveryDetails: guestDelivery(),
      },
    });
    assert.equal(init.status, 200, JSON.stringify(init.body));
    t.paystack.markPaid(init.body.data.reference);
    const done = await t.request('GET', `/api/orders/verify/${init.body.data.reference}`);
    assert.equal(done.status, 200);
    assert.deepEqual(await cartAt(buyer, tunde), []);
    assert.deepEqual(await cartAt(buyer, ada), [jacket.id, tee.id].sort());
  });
});

describe('a login at one shop', () => {
  const cartCall = (buyer, method, path, body) => t.request(method, `/api/cart${path}`, { token: at(buyer, ada), body });

  test("can't touch another shop's products or cart", async () => {
    const buyer = await buyerWithBothCarts();
    const productId = powerBank.id;
    assert.equal((await cartCall(buyer, 'POST', '/add', { productId, quantity: 1 })).status, 404);
    assert.equal((await cartCall(buyer, 'PUT', '/update', { productId, quantity: 3 })).status, 404);
    assert.equal((await cartCall(buyer, 'DELETE', `/remove/${productId}`)).status, 404);
    assert.deepEqual(await cartAt(buyer, tunde), [powerBank.id]);
  });

  test("doesn't open the seller portal, even for the shop's own owner", async () => {
    for (const path of ['/api/auth/me', '/api/orders/seller/orders', '/api/sellers/profile/me', '/api/orders/user']) {
      const res = await t.request('GET', path, { token: at(ada.user, ada) });
      assert.equal(res.status, 401, path);
    }
  });

  test('and a seller portal login is not a login at a shop', async () => {
    const res = await t.request('GET', '/api/cart', { token: t.tokenFor(ada.user.id) });
    assert.equal(res.status, 401);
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
