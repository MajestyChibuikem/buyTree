// The chat on a shop's pages, for buyers signed in at that shop.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startTestApp } = require('./support/app');
const { startFakeClaude } = require('./support/fake-claude');
const { createSeller, createProduct, createUser, guestDelivery } = require('./support/fixtures');

let t;
let claude;
let ada;
let tunde;
let buyer;
let adaOrders;
let tundeOrder;

// What the chat window sends: its own greeting, then what the buyer typed
const conversation = [
  { role: 'assistant', content: 'Hi! How can I help you today?' },
  { role: 'user', content: 'Where is my order?' },
];

const chatAt = (shop, messages = conversation) =>
  t.request('POST', '/api/ai/chat', { token: t.shopTokenFor(buyer.id, shop.id), body: { messages } });

async function placePaidOrder(shop, product) {
  const init = await t.request('POST', '/api/orders/create', {
    token: t.shopTokenFor(buyer.id, shop.id),
    body: {
      orders: [{ sellerId: shop.id, items: [{ productId: product.id, quantity: 1 }] }],
      deliveryDetails: guestDelivery({ email: undefined }),
    },
  });
  assert.equal(init.status, 200, JSON.stringify(init.body));
  t.paystack.markPaid(init.body.data.reference);
  const done = await t.request('GET', `/api/orders/verify/${init.body.data.reference}`);
  return done.body.data.orders[0].orderNumber;
}

before(async () => {
  claude = await startFakeClaude();
  // Must be set before the app, and so the Claude client, is first loaded
  process.env.ANTHROPIC_BASE_URL = claude.url;
  process.env.ANTHROPIC_API_KEY = 'sk-ant-test-fake';
  t = await startTestApp();

  ada = await createSeller(t.db, { shop_name: 'Ada Styles' });
  tunde = await createSeller(t.db, { shop_name: 'Tunde Gadgets' });
  buyer = await createUser(t.db, { first_name: 'Bisi' });
  const dress = await createProduct(t.db, ada.id, { name: 'Ankara Dress', quantity_available: 20 });
  const phone = await createProduct(t.db, tunde.id, { name: 'Phone Case', quantity_available: 20 });

  adaOrders = [];
  for (let i = 0; i < 6; i++) adaOrders.push(await placePaidOrder(ada, dress));
  tundeOrder = await placePaidOrder(tunde, phone);
});

after(async () => {
  await t.close();
  await claude.close();
});

describe('shop chat', () => {
  test('a signed-in buyer gets a real answer', async () => {
    const res = await chatAt(ada);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.reply, 'Your order is on its way.');
  });

  test("it knows the buyer's five latest orders at this shop, and none from another shop", async () => {
    const res = await chatAt(ada);
    assert.equal(res.body.data.reply, 'Your order is on its way.');
    const { system } = claude.requests.at(-1);
    assert.match(system, /Ada Styles/);
    assert.match(system, /Ankara Dress/);
    for (const number of adaOrders.slice(1)) assert.ok(system.includes(number), `${number} is missing`);
    assert.ok(!system.includes(adaOrders[0]), 'the sixth oldest order was included');
    assert.ok(!system.includes(tundeOrder), 'an order from another shop was included');
    assert.ok(!system.includes('Phone Case'), 'a product from another shop was included');
  });

  test('it works for a buyer with no orders at the shop', async () => {
    const newcomer = await createUser(t.db, { first_name: 'Kemi' });
    const res = await t.request('POST', '/api/ai/chat', {
      token: t.shopTokenFor(newcomer.id, ada.id),
      body: { messages: conversation },
    });
    assert.equal(res.body.data.reply, 'Your order is on its way.');
  });

  test('later messages keep the whole conversation, without contact details', async () => {
    await chatAt(ada, [
      ...conversation,
      { role: 'assistant', content: 'Which one?' },
      { role: 'user', content: 'The dress. I am on 08031234567 or bisi@example.test' },
    ]);
    const { messages } = claude.requests.at(-1);
    assert.deepEqual(messages.map((m) => m.role), ['user', 'assistant', 'user']);
    assert.equal(messages[0].content, 'Where is my order?');
    assert.equal(messages[2].content, 'The dress. I am on [phone] or [email]');
  });
});
