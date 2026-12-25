const crypto = require('crypto');
const axios = require('axios');
const db = require('../config/database');
const emailService = require('./emailService');
const { generateTrackingToken } = require('../utils/trackingToken');

const MIN_ORDER_KOBO = 4000 * 100; // ₦4,000 minimum order
const PLATFORM_FEE_PERCENT = 5;
const MAX_QUANTITY_PER_ITEM = 1000;

const paystackBaseUrl = () => process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co';

const paystack = () =>
  axios.create({
    baseURL: paystackBaseUrl(),
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
    timeout: 15000,
  });

/** An error with an HTTP status and a message that is safe to show the buyer. */
class CheckoutError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Money is handled in whole kobo everywhere; naira only at the DB/display edge.
const nairaToKobo = (naira) => Math.round(Number(naira) * 100);
const koboToNaira = (kobo) => (kobo / 100).toFixed(2);

// Stores made with the old test bank have an invented code that Paystack doesn't know
const canBePaid = (subaccountCode) => Boolean(subaccountCode) && !subaccountCode.startsWith('ACCT_test_');
const platformFeeKobo = (orderKobo) => Math.round((orderKobo * PLATFORM_FEE_PERCENT) / 100);

const isEmail = (value) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/**
 * Validate the cart against the database, price it on the server, save a payment
 * intent, then initialize the Paystack transaction for exactly that amount. Paystack
 * splits the payment: the seller's share goes to their bank, the platform fee to BuyTree.
 *
 * One payment covers one shop: BuyTree storefronts are per-seller and the cart is
 * isolated per shop, and orders.paystack_reference is unique.
 */
async function initializeCheckout({ userId, orders, deliveryDetails }) {
  if (!Array.isArray(orders) || orders.length === 0) {
    throw new CheckoutError(400, 'Invalid order data');
  }
  if (orders.length > 1) {
    throw new CheckoutError(400, 'Please check out one shop at a time', 'MULTIPLE_SELLERS');
  }
  if (!deliveryDetails || !deliveryDetails.name || !deliveryDetails.phone || !deliveryDetails.address) {
    throw new CheckoutError(400, 'Delivery details are required');
  }

  let buyerEmail;
  if (userId) {
    const { rows } = await db.query('SELECT email FROM users WHERE id = $1', [userId]);
    if (rows.length === 0) throw new CheckoutError(404, 'User not found');
    buyerEmail = rows[0].email;
  } else {
    if (!isEmail(deliveryDetails.email)) {
      throw new CheckoutError(400, 'A valid email address is required for guest checkout');
    }
    buyerEmail = deliveryDetails.email;
  }
  buyerEmail = buyerEmail.toLowerCase().trim();

  const { sellerId, items } = orders[0];
  if (!Array.isArray(items) || items.length === 0) {
    throw new CheckoutError(400, 'Your cart is empty');
  }

  const sellerResult = await db.query('SELECT id, paystack_subaccount_code FROM sellers WHERE id = $1', [sellerId]);
  if (sellerResult.rows.length === 0) throw new CheckoutError(404, 'Shop not found');
  const subaccount = sellerResult.rows[0].paystack_subaccount_code;
  if (!canBePaid(subaccount)) {
    // Never take money for a seller who can't be paid
    throw new CheckoutError(409, "This shop can't take payments at the moment", 'SHOP_CANNOT_BE_PAID');
  }

  // Merge repeated lines for the same product and validate quantities.
  const quantities = new Map();
  for (const item of items) {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new CheckoutError(400, 'Invalid product in cart');
    }
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > MAX_QUANTITY_PER_ITEM) {
      throw new CheckoutError(400, 'Invalid quantity in cart');
    }
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }

  const { rows: products } = await db.query(
    `SELECT id, name, price, quantity_available
     FROM products
     WHERE id = ANY($1::int[]) AND seller_id = $2 AND deleted_at IS NULL`,
    [[...quantities.keys()], sellerId]
  );
  const byId = new Map(products.map((p) => [p.id, p]));

  let amountKobo = 0;
  const pricedItems = [];
  for (const [productId, quantity] of quantities) {
    const product = byId.get(productId);
    if (!product) throw new CheckoutError(404, `Product ${productId} not found`);
    if (product.quantity_available < quantity) {
      throw new CheckoutError(409, `Insufficient stock for ${product.name}`, 'OUT_OF_STOCK');
    }
    const unitKobo = nairaToKobo(product.price);
    amountKobo += unitKobo * quantity;
    pricedItems.push({ productId, productName: product.name, unitKobo, quantity });
  }

  if (amountKobo < MIN_ORDER_KOBO) {
    throw new CheckoutError(400, 'Minimum order value is ₦4,000');
  }

  const reference = `BT-${crypto.randomBytes(12).toString('hex')}`;

  // Save the intent BEFORE Paystack knows the reference, so a fast webhook can never
  // arrive for a payment we have no record of.
  await db.query(
    `INSERT INTO payment_intents
       (reference, buyer_id, buyer_email, seller_id, amount_kobo, items, delivery_details)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      reference,
      userId || null,
      buyerEmail,
      sellerId,
      amountKobo,
      JSON.stringify(pricedItems),
      JSON.stringify({
        name: deliveryDetails.name,
        phone: deliveryDetails.phone,
        address: deliveryDetails.address,
        notes: deliveryDetails.notes || null,
      }),
    ]
  );

  let response;
  try {
    response = await paystack().post('/transaction/initialize', {
      email: buyerEmail,
      amount: amountKobo,
      currency: 'NGN',
      reference,
      callback_url: `${process.env.FRONTEND_URL}/payment/callback`,
      subaccount,
      // Our share in kobo, so the split always matches the fee saved on the order
      transaction_charge: platformFeeKobo(amountKobo),
      bearer: 'account', // Paystack's own fee comes out of BuyTree's share
      metadata: { reference },
    });
  } catch (error) {
    await markIntentFailed(reference, `Paystack initialize failed: ${error.response?.data?.message || error.message}`);
    throw new CheckoutError(502, 'Could not start payment. Please try again.');
  }

  if (!response.data?.status) {
    await markIntentFailed(reference, `Paystack initialize refused: ${response.data?.message || 'unknown'}`);
    throw new CheckoutError(502, 'Could not start payment. Please try again.');
  }

  return {
    authorization_url: response.data.data.authorization_url,
    access_code: response.data.data.access_code,
    reference,
  };
}

async function markIntentFailed(reference, reason) {
  await db.query(
    `UPDATE payment_intents
     SET status = 'failed', failure_reason = $2, updated_at = CURRENT_TIMESTAMP
     WHERE reference = $1 AND status = 'initialized'`,
    [reference, reason]
  );
}

async function fetchVerifiedTransaction(reference) {
  try {
    const { data } = await paystack().get(`/transaction/verify/${encodeURIComponent(reference)}`);
    return data?.status ? data.data : null;
  } catch (error) {
    if (error.response?.status === 404 || error.response?.status === 400) return null;
    throw error; // network / Paystack outage: let the caller retry
  }
}

const loadOrdersForReference = async (client, reference) => {
  const { rows } = await client.query(
    `SELECT id, order_number, tracking_token FROM orders WHERE paystack_reference = $1 ORDER BY id`,
    [reference]
  );
  return rows.map((o) => ({ orderId: o.id, orderNumber: o.order_number, trackingToken: o.tracking_token }));
};

/**
 * Turn a verified Paystack payment into orders, exactly once.
 *
 * Safe to call any number of times, concurrently, from the browser callback and the
 * webhook: the intent row is locked for the duration, and a completed intent just
 * returns its existing orders.
 *
 * @returns {Promise<{ outcome: 'completed' | 'not_paid' | 'needs_refund' | 'unknown_reference',
 *                     orders?: object[], message?: string, shopSlug?: string }>}
 *          shopSlug is the shop being paid, so the buyer can be sent back to it.
 */
async function completePayment(reference) {
  if (typeof reference !== 'string' || reference.length === 0 || reference.length > 100) {
    return { outcome: 'unknown_reference' };
  }

  const intentCheck = await db.query(
    `SELECT s.shop_slug FROM payment_intents pi JOIN sellers s ON pi.seller_id = s.id WHERE pi.reference = $1`,
    [reference]
  );
  if (intentCheck.rows.length === 0) return { outcome: 'unknown_reference' };
  const shopSlug = intentCheck.rows[0].shop_slug;

  const transaction = await fetchVerifiedTransaction(reference);
  if (!transaction || transaction.status !== 'success') {
    return { outcome: 'not_paid', message: 'Payment was not completed', shopSlug };
  }

  let newOrder = null;

  const result = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      'SELECT * FROM payment_intents WHERE reference = $1 FOR UPDATE',
      [reference]
    );
    const intent = rows[0];

    if (intent.status === 'completed') {
      return { outcome: 'completed', orders: await loadOrdersForReference(client, reference) };
    }
    if (intent.status === 'needs_refund') {
      return { outcome: 'needs_refund', message: intent.failure_reason };
    }

    const needsRefund = async (reason, message) => {
      await client.query(
        `UPDATE payment_intents
         SET status = 'needs_refund', failure_reason = $2, paystack_transaction_id = $3,
             paid_at = $4, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1`,
        [intent.id, reason, transaction.id || null, transaction.paid_at || new Date()]
      );
      return { outcome: 'needs_refund', message };
    };

    // The amount actually paid must be exactly what we priced.
    if (Number(transaction.amount) !== Number(intent.amount_kobo) || (transaction.currency || 'NGN') !== intent.currency) {
      return needsRefund(
        `Amount mismatch: paid ${transaction.amount} ${transaction.currency}, expected ${intent.amount_kobo} ${intent.currency}`,
        'Your payment amount did not match your order. We will refund you.'
      );
    }

    const items = intent.items;
    const productIds = items.map((i) => i.productId).sort((a, b) => a - b);

    // Lock the product rows (in id order, to avoid deadlocks) and re-check stock now
    // that money has moved; another buyer may have taken the last unit meanwhile.
    const { rows: locked } = await client.query(
      `SELECT id, quantity_available FROM products
       WHERE id = ANY($1::int[]) AND deleted_at IS NULL
       ORDER BY id FOR UPDATE`,
      [productIds]
    );
    const stock = new Map(locked.map((p) => [p.id, p.quantity_available]));
    const short = items.filter((i) => (stock.get(i.productId) ?? 0) < i.quantity);
    if (short.length > 0) {
      return needsRefund(
        `Out of stock after payment: ${short.map((i) => i.productName).join(', ')}`,
        'Sorry, an item sold out while you were paying. We will refund you in full.'
      );
    }

    const delivery = intent.delivery_details;
    const orderKobo = Number(intent.amount_kobo);
    const feeKobo = platformFeeKobo(orderKobo);
    const estimatedDeliveryDate = new Date();
    estimatedDeliveryDate.setDate(estimatedDeliveryDate.getDate() + 7);
    const orderNumber = `ORD-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const trackingToken = generateTrackingToken();

    // 'automatic': Paystack pays the seller. 'pending': the whole payment came to
    // BuyTree, which owes the seller their share.
    const wasSplit = Boolean(transaction.subaccount?.subaccount_code);
    if (!wasSplit) console.error(`Payment ${reference} was not split: seller ${intent.seller_id} must be paid by hand`);

    const orderResult = await client.query(
      `INSERT INTO orders (
         order_number, buyer_id, seller_id, total_amount, platform_fee, seller_amount,
         status, payment_status, paystack_reference,
         delivery_name, delivery_phone, delivery_address, notes,
         estimated_delivery_date, buyer_email, tracking_token, payout_status
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', 'paid', $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING id`,
      [
        orderNumber,
        intent.buyer_id,
        intent.seller_id,
        koboToNaira(orderKobo),
        koboToNaira(feeKobo),
        koboToNaira(orderKobo - feeKobo),
        reference,
        delivery.name,
        delivery.phone,
        delivery.address,
        delivery.notes,
        estimatedDeliveryDate,
        intent.buyer_email,
        trackingToken,
        wasSplit ? 'automatic' : 'pending',
      ]
    );
    const orderId = orderResult.rows[0].id;

    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_price, quantity, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, item.productId, item.productName, koboToNaira(item.unitKobo), item.quantity, koboToNaira(item.unitKobo * item.quantity)]
      );
      await client.query(
        'UPDATE products SET quantity_available = quantity_available - $1 WHERE id = $2',
        [item.quantity, item.productId]
      );
    }

    if (intent.buyer_id) {
      await client.query(
        `DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = $1)
           AND product_id = ANY($2::int[])`,
        [intent.buyer_id, productIds]
      );
    }

    await client.query(
      `UPDATE payment_intents
       SET status = 'completed', paystack_transaction_id = $2, paid_at = $3,
           completed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [intent.id, transaction.id || null, transaction.paid_at || new Date()]
    );

    newOrder = { intent, orderNumber, trackingToken, orderKobo };
    return { outcome: 'completed', orders: [{ orderId, orderNumber, trackingToken }] };
  });

  if (newOrder) {
    // After COMMIT: an email problem must never undo a paid order.
    notifyNewOrder(newOrder).catch((error) => console.error('Order notification failed:', error.message));
  }

  return { ...result, shopSlug };
}

async function notifyNewOrder({ intent, orderNumber, trackingToken, orderKobo }) {
  const items = intent.items.map((i) => ({
    productName: i.productName,
    quantity: i.quantity,
    price: i.unitKobo / 100,
  }));

  await emailService.sendOrderConfirmation({
    buyerEmail: intent.buyer_email,
    buyerName: intent.delivery_details.name,
    orderNumber,
    items,
    subtotal: orderKobo / 100,
    deliveryFee: 0,
    totalAmount: orderKobo / 100,
    deliveryAddress: intent.delivery_details,
    trackingToken,
  });

  const { rows } = await db.query(
    `SELECT u.email, u.first_name, s.shop_name
     FROM sellers s JOIN users u ON s.user_id = u.id WHERE s.id = $1`,
    [intent.seller_id]
  );
  if (rows[0]) {
    await emailService.sendSellerNewOrderNotification({
      sellerEmail: rows[0].email,
      sellerName: rows[0].first_name || rows[0].shop_name,
      orderNumber,
      buyerName: intent.delivery_details.name,
      items,
      totalAmount: orderKobo / 100,
    });
  }
}

/**
 * Check a Paystack webhook signature: HMAC-SHA512 of the raw request body, keyed
 * with the secret key, sent hex-encoded in the x-paystack-signature header.
 */
function isValidWebhookSignature(rawBody, signature) {
  if (!rawBody || typeof signature !== 'string' || !process.env.PAYSTACK_SECRET_KEY) return false;
  const expected = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = {
  PLATFORM_FEE_PERCENT,
  CheckoutError,
  initializeCheckout,
  completePayment,
  isValidWebhookSignature,
  nairaToKobo,
  platformFeeKobo,
};
