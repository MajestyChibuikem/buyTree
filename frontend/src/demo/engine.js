// The demo shop's rules: creating the shop, placing and progressing orders, and
// the simulated customers. These mirror the real backend (same order workflow,
// same 5% platform fee, stock checked at payment) so the demo shows the real product.

import { nextId } from './storage';
import { CATALOGUES, DEMO_CATEGORIES } from './catalogues';
import { randomCustomer, randomReview } from './people';

export const PLATFORM_FEE_RATE = 0.05;

// Same transitions the backend allows a seller (orderController.updateOrderStatus).
const SELLER_WORKFLOW = {
  pending: ['processing'],
  processing: ['ready_for_pickup'],
  ready_for_pickup: ['in_transit'],
  in_transit: ['delivered'],
  delivered: [],
  cancelled: [],
};

const SECOND = 1000;
const between = (min, max) => min + Math.random() * (max - min);
const nowIso = () => new Date().toISOString();
const money = (n) => Math.round(n * 100) / 100;
const naira = (n) => `₦${Number(n).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
export const dayKey = (date = new Date()) => date.toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

const randomHex = (bytes) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export class DemoApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .slice(0, 60);
}

function uniqueProductSlug(state, name, exceptId) {
  const base = slugify(name) || 'product';
  let slug = base;
  let n = 2;
  while (state.products.some((p) => p.slug === slug && p.id !== exceptId && !p.deleted_at)) {
    slug = `${base}-${n++}`;
  }
  return slug;
}

export function addProduct(state, { name, description, price, quantity_available, category, image_urls }) {
  const product = {
    id: nextId(state),
    name: name.trim(),
    slug: uniqueProductSlug(state, name),
    description: description || '',
    price: Number(price),
    quantity_available: Math.max(0, parseInt(quantity_available, 10) || 0),
    category,
    image_urls: Array.isArray(image_urls) ? image_urls : [],
    is_active: true,
    created_at: nowIso(),
    updated_at: nowIso(),
    deleted_at: null,
  };
  state.products.push(product);
  return product;
}

export function updateProduct(state, product, changes) {
  if (changes.name !== undefined && changes.name.trim() !== product.name) {
    product.name = changes.name.trim();
    product.slug = uniqueProductSlug(state, product.name, product.id);
  }
  if (changes.description !== undefined) product.description = changes.description;
  if (changes.price !== undefined) product.price = Number(changes.price);
  if (changes.quantity_available !== undefined) {
    product.quantity_available = Math.max(0, parseInt(changes.quantity_available, 10) || 0);
  }
  if (changes.category !== undefined) product.category = changes.category;
  if (changes.image_urls !== undefined) product.image_urls = changes.image_urls;
  product.updated_at = nowIso();
  return product;
}

export function createShopState({ shopName, firstName, brandColor, logoUrl, catalogueId }) {
  const catalogue = CATALOGUES.find((c) => c.id === catalogueId);
  const now = Date.now();
  const state = {
    version: 1,
    created_at: nowIso(),
    seq: 0,
    owner: { firstName: firstName || 'there' },
    shop: null,
    products: [],
    orders: [],
    reviews: [],
    views: {},
    cart: [],
    intents: {},
    sim: {
      // The first customer arrives a few seconds after the dashboard opens.
      nextOrderAt: now + 8 * SECOND,
      nextViewAt: now + 4 * SECOND,
      ordersPlaced: 0,
      soldOutWarned: false,
    },
  };
  state.shop = {
    id: nextId(state),
    shop_name: shopName.trim(),
    shop_slug: slugify(shopName) || 'my-shop',
    shop_description: catalogue?.description || '',
    shop_logo_url: logoUrl || null,
    shop_cover_url: catalogue?.cover || null,
    brand_color: brandColor,
    categories: DEMO_CATEGORIES,
    is_verified: true,
    rating: 0,
    created_at: nowIso(),
    account_name: `${firstName || 'Demo'} (demo account)`,
    bank_code: null,
  };
  for (const item of catalogue?.products || []) {
    addProduct(state, {
      name: item.name,
      description: item.description,
      price: item.price,
      quantity_available: item.quantity,
      category: item.category,
      image_urls: [item.image],
    });
  }
  return state;
}

export const liveProducts = (state) => state.products.filter((p) => !p.deleted_at);

function addViews(state, productId, count) {
  const key = dayKey();
  state.views[key] = state.views[key] || {};
  state.views[key][productId] = (state.views[key][productId] || 0) + count;
}

export function recordView(state, productId) {
  addViews(state, productId, 1);
}

// Create a paid order. Stock is checked and taken in one step, as the backend does under row locks.
export function placeOrder(state, { customer, lines, notes = null }) {
  const merged = new Map();
  for (const line of lines) {
    const quantity = Number(line.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      throw new DemoApiError(400, 'Quantity must be a whole number between 1 and 1000', 'INVALID_QUANTITY');
    }
    merged.set(line.product_id, (merged.get(line.product_id) || 0) + quantity);
  }
  if (merged.size === 0) throw new DemoApiError(400, 'Your cart is empty', 'EMPTY_ORDER');

  const picked = [];
  for (const [productId, quantity] of merged) {
    const product = state.products.find((p) => p.id === Number(productId) && !p.deleted_at);
    if (!product) throw new DemoApiError(400, 'One of the products is no longer available', 'PRODUCT_UNAVAILABLE');
    if (product.quantity_available < quantity) {
      throw new DemoApiError(409, `Only ${product.quantity_available} left of ${product.name}`, 'OUT_OF_STOCK');
    }
    picked.push({ product, quantity });
  }

  const items = picked.map(({ product, quantity }) => {
    product.quantity_available -= quantity;
    return {
      id: nextId(state),
      product_id: product.id,
      product_name: product.name,
      product_price: product.price,
      product_image: product.image_urls[0] || null,
      quantity,
      subtotal: money(product.price * quantity),
    };
  });
  const total = money(items.reduce((sum, item) => sum + item.subtotal, 0));
  const fee = money(total * PLATFORM_FEE_RATE);
  const at = nowIso();
  const order = {
    id: nextId(state),
    order_number: `ORD-${Date.now()}-${randomHex(3).toUpperCase()}`,
    tracking_token: randomHex(16),
    buyer: customer,
    delivery_name: `${customer.first_name} ${customer.last_name}`.trim(),
    delivery_phone: customer.phone,
    delivery_address: customer.address,
    notes,
    total_amount: total,
    platform_fee: fee,
    seller_amount: money(total - fee),
    status: 'pending',
    payment_status: 'paid',
    created_at: at,
    updated_at: at,
    ready_for_pickup_at: null,
    shipped_at: null,
    delivered_at: null,
    delivered_by: null,
    buyer_confirm_at: null,
    review_at: null,
    reviewed: false,
    items,
    history: [{ from: null, to: 'pending', at, by: 'payment' }],
    seller_notes: [],
  };
  state.orders.unshift(order);
  return order;
}

function setStatus(order, status, by) {
  const at = nowIso();
  order.history.push({ from: order.status, to: status, at, by });
  order.status = status;
  order.updated_at = at;
  if (status === 'ready_for_pickup') order.ready_for_pickup_at = at;
  if (status === 'in_transit') order.shipped_at = at;
  if (status === 'delivered') {
    order.delivered_at = at;
    order.delivered_by = by;
    // Most happy buyers leave a review a little while after delivery.
    if (Math.random() < 0.7) order.review_at = Date.now() + between(15, 35) * SECOND;
  }
}

export function sellerUpdateStatus(state, orderId, status) {
  const order = state.orders.find((o) => o.id === Number(orderId));
  if (!order) throw new DemoApiError(404, 'Order not found', 'NOT_FOUND');
  const allowed = SELLER_WORKFLOW[order.status] || [];
  if (!allowed.includes(status)) {
    throw new DemoApiError(
      400,
      `Cannot change status from "${order.status}" to "${status}". Allowed transitions: ${allowed.join(', ') || 'none (terminal state)'}`,
      'INVALID_TRANSITION'
    );
  }
  setStatus(order, status, 'seller');
  // Once it's on its way, the (simulated) buyer confirms delivery shortly after.
  if (status === 'in_transit' && order.buyer.simulated) {
    order.buyer_confirm_at = Date.now() + between(20, 40) * SECOND;
  }
  return order;
}

export function buyerConfirmDelivery(state, order) {
  if (order.status !== 'in_transit') {
    throw new DemoApiError(409, 'This order is not on its way yet, so it cannot be confirmed as delivered', 'NOT_IN_TRANSIT');
  }
  setStatus(order, 'delivered', 'buyer');
  return order;
}

function refreshShopRating(state) {
  const ratings = state.reviews.map((r) => r.rating);
  state.shop.rating = ratings.length ? money(ratings.reduce((a, b) => a + b, 0) / ratings.length) : 0;
}

// --- Simulated customers -------------------------------------------------

function nextOrderDelay(ordersPlaced) {
  if (ordersPlaced <= 3) return between(18, 30) * SECOND;
  if (ordersPlaced <= 12) return between(40, 80) * SECOND;
  return between(180, 360) * SECOND;
}

function chooseLines(inStock) {
  const lineCount = Math.random() < 0.7 || inStock.length === 1 ? 1 : 2;
  const shuffled = [...inStock].sort(() => Math.random() - 0.5).slice(0, lineCount);
  return shuffled.map((product) => ({
    product_id: product.id,
    quantity: product.quantity_available >= 2 && Math.random() < 0.2 ? 2 : 1,
  }));
}

function describeItems(order) {
  const [first, ...rest] = order.items;
  const firstText = `${first.quantity > 1 ? `${first.quantity} × ` : ''}${first.product_name}`;
  return rest.length ? `${firstText} and ${rest.length} more` : firstText;
}

// Advance the simulation to `now`. Returns notices to show and whether pages should refresh.
export function simulate(state, now = Date.now()) {
  const notices = [];
  let changed = false;
  const sim = state.sim;

  // Shoppers browsing: a steady trickle of product views. Quiet, no refresh.
  if (now >= sim.nextViewAt) {
    const inStock = liveProducts(state).filter((p) => p.quantity_available > 0);
    if (inStock.length) {
      const product = inStock[Math.floor(Math.random() * inStock.length)];
      addViews(state, product.id, 1 + Math.floor(Math.random() * 3));
    }
    sim.nextViewAt = now + between(6, 14) * SECOND;
  }

  // A new customer order.
  if (now >= sim.nextOrderAt) {
    const inStock = liveProducts(state).filter((p) => p.quantity_available > 0);
    if (inStock.length === 0) {
      if (!sim.soldOutWarned && liveProducts(state).length > 0) {
        sim.soldOutWarned = true;
        notices.push({
          kind: 'warning',
          title: 'Everything is sold out',
          message: 'Customers are visiting but cannot buy. Restock a product to keep sales coming.',
          action: { label: 'Restock', to: '/seller/products' },
        });
      }
      sim.nextOrderAt = now + 20 * SECOND;
    } else {
      const customer = { ...randomCustomer(), simulated: true };
      const order = placeOrder(state, { customer, lines: chooseLines(inStock) });
      order.items.forEach((item) => addViews(state, item.product_id, 2 + Math.floor(Math.random() * 4)));
      sim.ordersPlaced += 1;
      sim.soldOutWarned = false;
      sim.nextOrderAt = now + nextOrderDelay(sim.ordersPlaced);
      changed = true;
      notices.push({
        kind: 'order',
        title: `New order · ${naira(order.total_amount)}`,
        message: `${customer.first_name} ${customer.last_name.charAt(0)}. in ${customer.area} bought ${describeItems(order)}. Paid, ready for you to process.`,
        action: { label: 'View orders', to: '/seller/orders' },
      });
    }
  }

  for (const order of state.orders) {
    // Buyers confirm delivery after the seller sends the order out.
    if (order.status === 'in_transit' && order.buyer_confirm_at && now >= order.buyer_confirm_at) {
      buyerConfirmDelivery(state, order);
      order.buyer_confirm_at = null;
      changed = true;
      notices.push({
        kind: 'delivered',
        title: `${order.buyer.first_name} received their order`,
        message: `${order.order_number} is confirmed delivered. Your share: ${naira(order.seller_amount)}.`,
        action: { label: 'View orders', to: '/seller/orders' },
      });
    }

    // Some buyers leave a review.
    if (order.status === 'delivered' && order.review_at && now >= order.review_at && !order.reviewed) {
      const item = order.items[0];
      const { rating, title, comment } = randomReview();
      state.reviews.unshift({
        id: nextId(state),
        product_id: item.product_id,
        order_id: order.id,
        rating,
        title,
        comment,
        reviewer_name: `${order.buyer.first_name} ${order.buyer.last_name.charAt(0)}.`,
        helpful_count: 0,
        created_at: nowIso(),
      });
      order.reviewed = true;
      order.review_at = null;
      refreshShopRating(state);
      changed = true;
      const product = state.products.find((p) => p.id === item.product_id && !p.deleted_at);
      notices.push({
        kind: 'review',
        title: `New ${'★'.repeat(rating)} review`,
        message: `${order.buyer.first_name} on ${item.product_name}: "${title}"`,
        action: {
          label: 'See it on your shop',
          to: product ? `/shop/${state.shop.shop_slug}/product/${product.slug}` : `/shop/${state.shop.shop_slug}`,
        },
      });
    }
  }

  return { notices, changed };
}
