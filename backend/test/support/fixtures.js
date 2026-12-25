// Small helpers to insert realistic rows directly, for tests to build on.
const crypto = require('crypto');

const uid = () => crypto.randomBytes(4).toString('hex');

async function createUser(db, overrides = {}) {
  const { rows } = await db.query(
    `INSERT INTO users (email, password_hash, first_name, last_name, phone, role)
     VALUES ($1, 'not-a-real-hash', $2, $3, $4, $5) RETURNING *`,
    [
      overrides.email || `user-${uid()}@example.test`,
      overrides.first_name || 'Ada',
      overrides.last_name || 'Obi',
      overrides.phone || '08000000000',
      overrides.role || 'buyer',
    ]
  );
  return rows[0];
}

async function createSeller(db, overrides = {}) {
  const user = await createUser(db, { role: 'seller', ...(overrides.user || {}) });
  const name = overrides.shop_name || `Shop ${uid()}`;
  const { rows } = await db.query(
    `INSERT INTO sellers (user_id, shop_name, shop_slug, bank_code, account_number, account_name,
                          paystack_subaccount_code, is_verified)
     VALUES ($1, $2, $3, '058', '0123456789', 'Test Account', $4, true) RETURNING *`,
    [user.id, name, name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), `ACCT_fake_${uid()}`]
  );
  return { ...rows[0], user };
}

async function createProduct(db, sellerId, overrides = {}) {
  const name = overrides.name || `Product ${uid()}`;
  const { rows } = await db.query(
    `INSERT INTO products (seller_id, name, slug, price, quantity_available, category)
     VALUES ($1, $2, $3, $4, $5, 'general') RETURNING *`,
    [
      sellerId,
      name,
      name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      overrides.price ?? 5000,
      overrides.quantity_available ?? 10,
    ]
  );
  return rows[0];
}

const guestDelivery = (overrides = {}) => ({
  name: 'Chioma Guest',
  phone: '08011112222',
  address: '12 Allen Avenue, Ikeja, Lagos',
  email: `guest-${uid()}@example.test`,
  ...overrides,
});

module.exports = { createUser, createSeller, createProduct, guestDelivery };
