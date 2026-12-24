const bcrypt = require('bcrypt');
const db = require('../config/database');
const { signShopToken } = require('../middleware/auth');

// Optional accounts for buyers, always used at one shop: /api/shops/:shopSlug/account.
//
// One email has one account, usable at every shop, but signing in at a shop signs the
// buyer in there and nowhere else. Buying never needs any of this.

class AccountError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizeEmail = (email) => (typeof email === 'string' ? email.trim().toLowerCase() : '');

const findShop = async (shopSlug) => {
  const { rows } = await db.query('SELECT id, shop_name, shop_slug FROM sellers WHERE shop_slug = $1', [shopSlug]);
  if (!rows[0]) throw new AccountError(404, 'Shop not found');
  return rows[0];
};

/** What the buyer typed for their latest order, at any shop, to fill in the next checkout. */
const savedDetails = async (user) => {
  const { rows } = await db.query(
    `SELECT delivery_name, delivery_phone, delivery_address
     FROM orders WHERE buyer_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
    [user.id]
  );
  const last = rows[0];
  return {
    name: last?.delivery_name || [user.first_name, user.last_name].filter(Boolean).join(' '),
    phone: last?.delivery_phone || user.phone || '',
    address: last?.delivery_address || '',
  };
};

const customerView = async (user) => ({
  id: user.id,
  email: user.email,
  firstName: user.first_name,
  delivery: await savedDetails(user),
});

const session = async (user, shop) => ({
  token: signShopToken(user.id, shop.id),
  customer: await customerView(user),
});

const splitName = (name) => {
  const [first = '', ...rest] = String(name || '').trim().split(/\s+/);
  return [first.slice(0, 100) || null, rest.join(' ').slice(0, 100) || null];
};

const handle = (action, fallback) => async (req, res) => {
  try {
    const { status = 200, data } = await action(req);
    res.status(status).json({ success: true, data });
  } catch (error) {
    if (error instanceof AccountError) {
      return res.status(error.status).json({ success: false, message: error.message, code: error.code });
    }
    console.error(`${fallback}:`, error);
    return res.status(500).json({ success: false, message: fallback });
  }
};

/**
 * Create an account at this shop. After a guest purchase, pass the order's trackingToken
 * and a password: the email and name come from the order, which is saved to the account.
 */
const signup = handle(async (req) => {
  const shop = await findShop(req.params.shopSlug);
  const { password, trackingToken } = req.body;
  let { email, name, phone } = req.body;
  let orderId = null;

  if (trackingToken) {
    const { rows } = await db.query(
      `SELECT id, buyer_id, buyer_email, delivery_name, delivery_phone
       FROM orders WHERE tracking_token = $1 AND seller_id = $2`,
      [String(trackingToken), shop.id]
    );
    const order = rows[0];
    if (!order) throw new AccountError(404, 'Order not found');
    if (order.buyer_id) throw new AccountError(409, 'This order is already saved to an account.', 'ORDER_SAVED');
    orderId = order.id;
    email = order.buyer_email;
    name = order.delivery_name;
    phone = order.delivery_phone;
  }

  email = normalizeEmail(email);
  if (!EMAIL.test(email) || email.length > 255) throw new AccountError(400, 'Please enter a valid email address');
  if (typeof password !== 'string' || password.length < 8) {
    throw new AccountError(400, 'Password must be at least 8 characters long');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const [firstName, lastName] = splitName(name);

  const user = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone, registered_via_shop_id, role)
       VALUES ($1, $2, $3, $4, $5, $6, 'buyer')
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, first_name, last_name, phone`,
      [email, passwordHash, firstName, lastName, phone ? String(phone).slice(0, 20) : null, shop.id]
    );
    if (!rows[0]) {
      // Says nothing about which shop the account came from.
      throw new AccountError(
        409,
        `This email already has a BuyTree account. Log in to use it at ${shop.shop_name}.`,
        'ACCOUNT_EXISTS'
      );
    }
    if (orderId) {
      await client.query('UPDATE orders SET buyer_id = $1 WHERE id = $2 AND buyer_id IS NULL', [rows[0].id, orderId]);
    }
    return rows[0];
  });

  return { status: 201, data: await session(user, shop) };
}, 'Failed to create account');

/** Sign in at this shop. With a trackingToken, also save that guest order to the account. */
const login = handle(async (req) => {
  const shop = await findShop(req.params.shopSlug);
  const { password, trackingToken } = req.body;
  const email = normalizeEmail(req.body.email);
  if (!email || typeof password !== 'string' || !password) {
    throw new AccountError(400, 'Email and password are required');
  }

  const { rows } = await db.query(
    'SELECT id, email, password_hash, first_name, last_name, phone FROM users WHERE email = $1',
    [email]
  );
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new AccountError(401, 'Invalid email or password');
  }

  if (trackingToken) {
    // Only an order placed with this account's own email, at this shop.
    await db.query(
      `UPDATE orders SET buyer_id = $1
       WHERE tracking_token = $2 AND seller_id = $3 AND buyer_id IS NULL AND lower(buyer_email) = $4`,
      [user.id, String(trackingToken), shop.id, email]
    );
  }

  return { data: await session(user, shop) };
}, 'Login failed');

const getMe = handle(async (req) => ({ data: { customer: await customerView(req.user) } }), 'Failed to load account');

module.exports = { signup, login, getMe };
