// An axios adapter that answers API requests from the demo shop in localStorage.
// It speaks the same URLs and response shapes as the backend, so pages don't
// know they are in the demo. Anything the demo doesn't cover gets a clear error.

import { AxiosError } from 'axios';
import { loadState, updateState, demoUser, announceDataChanged, announceNotice, nextId } from './storage';
import {
  DemoApiError,
  addProduct,
  updateProduct,
  liveProducts,
  placeOrder,
  sellerUpdateStatus,
  buyerConfirmDelivery,
  recordView,
  dayKey,
} from './engine';
import { DEMO_CATEGORIES } from './catalogues';
import { imageFileToDataUrl } from './images';

const ok = (data, extra = {}) => ({ status: 200, data: { success: true, ...extra, data } });
const created = (data, extra = {}) => ({ status: 201, data: { success: true, ...extra, data } });
const fail = (status, message, code) => {
  throw new DemoApiError(status, message, code);
};
const notInDemo = () => fail(400, 'That part of BuyTree is not in the demo yet.', 'NOT_IN_DEMO');

function requireState() {
  const state = loadState();
  if (!state) fail(410, 'The demo shop has not been set up.', 'NO_DEMO');
  return state;
}

// Like requireState + saveState, and tells open pages the data changed.
function change(fn) {
  const result = updateState(fn);
  announceDataChanged();
  return result;
}

const daysAgo = (iso) => (Date.now() - new Date(iso).getTime()) / 86400000;
const sum = (list, pick) => list.reduce((total, x) => total + Number(pick(x) || 0), 0);

function findProduct(state, id) {
  const product = state.products.find((p) => p.id === Number(id) && !p.deleted_at);
  if (!product) fail(404, 'Product not found', 'NOT_FOUND');
  return product;
}

function shopProduct(state, product) {
  const reviews = state.reviews.filter((r) => r.product_id === product.id);
  return {
    ...product,
    average_rating: reviews.length ? sum(reviews, (r) => r.rating) / reviews.length : 0,
    reviews_count: reviews.length,
  };
}

function sellerOrderRow(order) {
  return {
    id: order.id,
    order_number: order.order_number,
    total_amount: order.total_amount,
    platform_fee: order.platform_fee,
    seller_amount: order.seller_amount,
    status: order.status,
    payment_status: order.payment_status,
    delivery_name: order.delivery_name,
    delivery_phone: order.delivery_phone,
    delivery_address: order.delivery_address,
    notes: order.notes,
    estimated_delivery_date: null,
    created_at: order.created_at,
    first_name: order.buyer.first_name,
    last_name: order.buyer.last_name,
    email: order.buyer.email,
    phone: order.buyer.phone,
    is_guest: !!order.buyer.is_guest,
    items: order.items.map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      product_price: item.product_price,
      product_image: item.product_image,
      quantity: item.quantity,
      subtotal: item.subtotal,
    })),
  };
}

function buyerOrderView(state, order) {
  return {
    ...sellerOrderRow(order),
    shop_name: state.shop.shop_name,
    shop_slug: state.shop.shop_slug,
    delivered_at: order.delivered_at,
    delivery_confirmed_at: order.delivered_by === 'buyer' ? order.delivered_at : null,
    items: order.items.map((item) => ({ ...item, has_review: false })),
  };
}

function sellerAnalytics(state) {
  const orders = state.orders.filter((o) => o.payment_status === 'paid');
  const products = liveProducts(state);
  const countStatus = (status) => orders.filter((o) => o.status === status).length;

  const byDay = new Map();
  for (const order of orders.filter((o) => daysAgo(o.created_at) <= 30)) {
    const key = dayKey(new Date(order.created_at));
    const day = byDay.get(key) || { date: key, orders_count: 0, revenue: 0 };
    day.orders_count += 1;
    day.revenue += order.seller_amount;
    byDay.set(key, day);
  }

  const soldBy = new Map();
  for (const order of orders) {
    for (const item of order.items) {
      const entry = soldBy.get(item.product_id) || { units_sold: 0, revenue: 0 };
      entry.units_sold += item.quantity;
      entry.revenue += item.subtotal;
      soldBy.set(item.product_id, entry);
    }
  }

  return {
    overview: {
      total_orders: orders.length,
      total_revenue: sum(orders, (o) => o.seller_amount),
      average_order_value: orders.length ? sum(orders, (o) => o.total_amount) / orders.length : 0,
      pending_orders: countStatus('pending'),
      processing_orders: countStatus('processing'),
      shipped_orders: countStatus('in_transit'),
      delivered_orders: countStatus('delivered'),
      // A brand-new shop has no last month to compare with.
      order_growth_percentage: 0,
      revenue_growth_percentage: 0,
    },
    revenue_by_day: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    top_products: products
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        price: p.price,
        quantity_available: p.quantity_available,
        image_urls: p.image_urls,
        units_sold: soldBy.get(p.id)?.units_sold || 0,
        revenue: soldBy.get(p.id)?.revenue || 0,
      }))
      .sort((a, b) => b.units_sold - a.units_sold || b.revenue - a.revenue)
      .slice(0, 10),
    low_stock_products: products
      .filter((p) => p.quantity_available < 5)
      .sort((a, b) => a.quantity_available - b.quantity_available)
      .slice(0, 10)
      .map(({ id, name, slug, quantity_available, price, image_urls }) => ({ id, name, slug, quantity_available, price, image_urls })),
    recent_orders: orders.slice(0, 10).map((o) => ({
      id: o.id,
      order_number: o.order_number,
      total_amount: o.total_amount,
      seller_amount: o.seller_amount,
      status: o.status,
      created_at: o.created_at,
      first_name: o.buyer.first_name,
      last_name: o.buyer.last_name,
    })),
  };
}

function viewAnalytics(state, period) {
  const days = Math.max(1, parseInt(period, 10) || 30);
  const cutoff = dayKey(new Date(Date.now() - days * 86400000));
  const live = new Set(liveProducts(state).map((p) => p.id));
  const totals = new Map();
  const periodTotals = new Map();
  const daily = [];
  for (const [date, perProduct] of Object.entries(state.views)) {
    let dayViews = 0;
    for (const [id, count] of Object.entries(perProduct)) {
      const productId = Number(id);
      if (!live.has(productId)) continue;
      totals.set(productId, (totals.get(productId) || 0) + count);
      if (date >= cutoff) {
        periodTotals.set(productId, (periodTotals.get(productId) || 0) + count);
        dayViews += count;
      }
    }
    if (date >= cutoff && dayViews) daily.push({ date, views: dayViews });
  }
  return {
    totalViews: [...totals.values()].reduce((a, b) => a + b, 0),
    periodViews: [...periodTotals.values()].reduce((a, b) => a + b, 0),
    dailyViews: daily.sort((a, b) => b.date.localeCompare(a.date)),
    mostViewedProducts: liveProducts(state)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        price: p.price,
        image_urls: p.image_urls,
        quantity_available: p.quantity_available,
        total_views: totals.get(p.id) || 0,
        period_views: periodTotals.get(p.id) || 0,
      }))
      .sort((a, b) => b.period_views - a.period_views || b.total_views - a.total_views)
      .slice(0, 10),
  };
}

function dashboardSummary(state) {
  const orders = state.orders.filter((o) => o.payment_status === 'paid');
  const countStatus = (status) => orders.filter((o) => o.status === status).length;
  const delivered = orders.filter((o) => o.status === 'delivered');
  return {
    seller_id: state.shop.id,
    pending_orders: countStatus('pending'),
    processing_orders: countStatus('processing'),
    ready_for_pickup_orders: countStatus('ready_for_pickup'),
    in_transit_orders: countStatus('in_transit'),
    delivered_orders: delivered.length,
    cancelled_orders: countStatus('cancelled'),
    orders_last_24h: orders.filter((o) => daysAgo(o.created_at) <= 1).length,
    orders_last_7days: orders.filter((o) => daysAgo(o.created_at) <= 7).length,
    revenue_last_30days: sum(orders.filter((o) => daysAgo(o.created_at) <= 30), (o) => o.seller_amount),
    // No money moves in the demo, so nothing has been paid out.
    total_payouts_completed: 0,
    pending_payouts: sum(delivered, (o) => o.seller_amount),
  };
}

function validateProductInput(body, { partial = false } = {}) {
  if (!partial && (!body.name || !body.price || !body.category)) {
    fail(400, 'Name, price, and category are required', 'VALIDATION');
  }
  if (body.price !== undefined && !(Number(body.price) > 0)) fail(400, 'Price must be greater than 0', 'VALIDATION');
  if (body.category !== undefined && !DEMO_CATEGORIES.includes(body.category)) {
    fail(400, `Product category must be one of your shop categories: ${DEMO_CATEGORIES.join(', ')}`, 'VALIDATION');
  }
}

async function uploadedImage(file) {
  try {
    return await imageFileToDataUrl(file);
  } catch (error) {
    fail(400, error.message, 'VALIDATION');
  }
}

function cartItems(state) {
  return state.cart
    .map((line) => {
      const product = state.products.find((p) => p.id === line.product_id && !p.deleted_at);
      if (!product) return null;
      return {
        id: line.id,
        product_id: product.id,
        quantity: line.quantity,
        name: product.name,
        price: product.price,
        quantity_available: product.quantity_available,
        image_urls: product.image_urls,
        slug: product.slug,
        seller_id: state.shop.id,
        shop_name: state.shop.shop_name,
        shop_slug: state.shop.shop_slug,
      };
    })
    .filter(Boolean);
}

function suggestCategory(text) {
  const t = text.toLowerCase();
  const rules = [
    ['Electronics & Gadgets', /phone|headphone|earbud|watch|camera|laptop|charger|speaker|gadget/],
    ['Fashion & Apparel', /shirt|tee|dress|jacket|shoe|sneaker|bag|cap|jean|poncho|sunglass|wear/],
    ['Food & Snacks', /cookie|cake|snack|chop|food|drink|juice|brownie|chin|bread|meal/],
    ['Beauty & Personal Care', /makeup|cream|soap|perfume|hair|lip|skin|beauty|lotion/],
    ['Books & Stationery', /book|novel|pen|note|stationer|journal/],
    ['Sports & Fitness', /gym|yoga|fitness|ball|jersey|sport|dumbbell/],
    ['Home & Living', /pillow|curtain|candle|plate|cup|bed|kitchen|decor/],
    ['Art & Crafts', /art|paint|canvas|craft|bead/],
  ];
  const match = rules.find(([, pattern]) => pattern.test(t));
  return match ? { category: match[0], confidence: 'high' } : { category: null, confidence: 'low' };
}

// --- Routes --------------------------------------------------------------

const routes = [];
const on = (method, pattern, handler) => routes.push({ method, parts: pattern.split('/').filter(Boolean), handler });

on('get', '/auth/me', () => ok({ user: demoUser(requireState()) }));
on('post', '/auth/login', () => fail(400, 'You are in the demo. Exit the demo to sign in to a real account.', 'IN_DEMO'));
on('post', '/auth/signup', () => fail(400, 'You are in the demo. Exit the demo to create a real account.', 'IN_DEMO'));

on('get', '/sellers/profile/me', () => {
  const state = requireState();
  const paid = state.orders.filter((o) => o.payment_status === 'paid');
  return ok({ seller: { ...state.shop, total_orders: paid.length, total_sales: sum(paid, (o) => o.total_amount) } });
});
on('get', '/sellers/banks', () => ok([]));
on('get', '/sellers/shops/all', () => {
  const state = requireState();
  return ok({ shops: [state.shop] });
});
on('get', '/sellers/:slug', ({ params }) => {
  const state = requireState();
  if (params.slug !== state.shop.shop_slug) fail(404, 'Shop not found. In the demo, only your own shop exists.', 'NOT_FOUND');
  const paid = state.orders.filter((o) => o.payment_status === 'paid');
  // Buyers see only the categories the shop actually has products in.
  const categories = DEMO_CATEGORIES.filter((c) => liveProducts(state).some((p) => p.category === c));
  return ok({ seller: { ...state.shop, categories, total_orders: paid.length, total_sales: sum(paid, (o) => o.total_amount) } });
});

on('get', '/products/my/products', () => {
  const state = requireState();
  const products = [...liveProducts(state)]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => ({ ...p, is_active: p.is_active !== false }));
  return ok({ products });
});
on('get', '/products/shop/:slug', ({ params, query }) => {
  const state = requireState();
  if (params.slug !== state.shop.shop_slug) fail(404, 'Shop not found', 'NOT_FOUND');
  let products = liveProducts(state).filter((p) => p.quantity_available > 0);
  if (query.category) products = products.filter((p) => p.category === query.category);
  if (query.search) {
    const s = query.search.toLowerCase();
    products = products.filter((p) => p.name.toLowerCase().includes(s) || p.description.toLowerCase().includes(s));
  }
  if (query.minPrice) products = products.filter((p) => p.price >= Number(query.minPrice));
  if (query.maxPrice) products = products.filter((p) => p.price <= Number(query.maxPrice));
  products = products.sort((a, b) => b.created_at.localeCompare(a.created_at)).map((p) => shopProduct(state, p));
  return ok({ products, count: products.length, limit: Number(query.limit) || 50, offset: Number(query.offset) || 0 });
});
on('get', '/products/search', () => notInDemo());
on('get', '/products', () => {
  const state = requireState();
  return ok({ products: liveProducts(state).map((p) => shopProduct(state, p)) });
});
on('get', '/products/:id', ({ params }) => {
  const state = requireState();
  return ok({ product: shopProduct(state, findProduct(state, params.id)) });
});
on('post', '/products', ({ body }) => {
  validateProductInput(body);
  const product = change((state) => addProduct(state, body));
  return created({ product }, { message: 'Product created successfully' });
});
on('put', '/products/:id', ({ params, body }) => {
  validateProductInput(body, { partial: true });
  const product = change((state) => updateProduct(state, findProduct(state, params.id), body));
  return ok({ product }, { message: 'Product updated successfully' });
});
on('delete', '/products/:id', ({ params }) => {
  change((state) => {
    findProduct(state, params.id).deleted_at = new Date().toISOString();
    state.cart = state.cart.filter((line) => line.product_id !== Number(params.id));
  });
  return ok(null, { message: 'Product deleted successfully' });
});
on('post', '/products/:id/view', ({ params }) => {
  updateState((state) => recordView(state, findProduct(state, params.id).id));
  return ok(null, { message: 'Product view tracked successfully' });
});

on('post', '/upload/image', async ({ body }) => {
  const url = await uploadedImage(body?.get?.('image'));
  return ok({ url, publicId: `demo-${Date.now()}` }, { message: 'Image uploaded successfully' });
});
on('post', '/upload/images', async ({ body }) => {
  const files = body?.getAll?.('images') || [];
  const images = [];
  for (const file of files) images.push({ url: await uploadedImage(file), publicId: `demo-${Date.now()}` });
  return ok({ images }, { message: 'Images uploaded successfully' });
});

on('get', '/cart', () => {
  const state = requireState();
  return ok({ cart: { id: 1 }, items: cartItems(state) });
});
on('post', '/cart/add', ({ body }) => {
  const quantity = Math.max(1, parseInt(body.quantity, 10) || 1);
  change((state) => {
    const product = findProduct(state, body.productId);
    const line = state.cart.find((l) => l.product_id === product.id);
    const wanted = (line?.quantity || 0) + quantity;
    if (wanted > product.quantity_available) fail(400, `Only ${product.quantity_available} available`, 'OUT_OF_STOCK');
    if (line) line.quantity = wanted;
    else state.cart.push({ id: nextId(state), product_id: product.id, quantity });
  });
  return ok(null, { message: 'Item added to cart' });
});
on('put', '/cart/update', ({ body }) => {
  const quantity = parseInt(body.quantity, 10) || 0;
  change((state) => {
    const product = findProduct(state, body.productId);
    if (quantity > product.quantity_available) fail(400, `Only ${product.quantity_available} available`, 'OUT_OF_STOCK');
    state.cart = state.cart
      .map((l) => (l.product_id === product.id ? { ...l, quantity } : l))
      .filter((l) => l.quantity > 0);
  });
  return ok(null, { message: 'Cart updated' });
});
on('delete', '/cart/remove/:productId', ({ params }) => {
  change((state) => {
    state.cart = state.cart.filter((l) => l.product_id !== Number(params.productId));
  });
  return ok(null, { message: 'Item removed from cart' });
});
on('delete', '/cart/clear', () => {
  change((state) => {
    state.cart = [];
  });
  return ok(null, { message: 'Cart cleared' });
});

// Checkout: no Paystack in the demo. "Paying" goes straight to the callback page.
on('post', '/orders/create', ({ body }) => {
  const state = requireState();
  const groups = Array.isArray(body.orders) ? body.orders : [];
  if (groups.length !== 1) fail(400, 'Please check out one shop at a time.', 'MULTIPLE_SELLERS');
  const delivery = body.deliveryDetails || {};
  if (!delivery.name || !delivery.phone || !delivery.address) {
    fail(400, 'Delivery name, phone and address are required', 'VALIDATION');
  }
  const lines = (groups[0].items || []).map((i) => ({ product_id: Number(i.productId), quantity: Number(i.quantity) }));
  for (const line of lines) {
    const product = findProduct(state, line.product_id);
    if (product.quantity_available < line.quantity) {
      fail(409, `Only ${product.quantity_available} left of ${product.name}`, 'OUT_OF_STOCK');
    }
  }
  const reference = `BT-DEMO-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  change((s) => {
    s.intents[reference] = { lines, delivery, created_at: new Date().toISOString(), order_id: null };
  });
  return ok({
    authorization_url: `${window.location.origin}/payment/callback?reference=${reference}`,
    reference,
  });
});
on('get', '/orders/verify/:reference', ({ params }) => {
  const state = requireState();
  const intent = state.intents[params.reference];
  if (!intent) fail(404, 'Payment not found', 'UNKNOWN_REFERENCE');
  const { order, isNew } = change((s) => {
    const current = s.intents[params.reference];
    // The payment page may check more than once; the order is only created the first time.
    if (current.order_id) return { order: s.orders.find((o) => o.id === current.order_id), isNew: false };
    const [firstName, ...rest] = String(current.delivery.name).trim().split(/\s+/);
    const placed = placeOrder(s, {
      customer: {
        first_name: firstName,
        last_name: rest.join(' '),
        email: current.delivery.email || 'you@demo.buytree.app',
        phone: current.delivery.phone,
        address: current.delivery.address,
        area: current.delivery.address,
        is_guest: false,
        simulated: false,
      },
      lines: current.lines,
      notes: current.delivery.notes || null,
    });
    current.order_id = placed.id;
    const bought = new Set(current.lines.map((l) => l.product_id));
    s.cart = s.cart.filter((l) => !bought.has(l.product_id));
    return { order: placed, isNew: true };
  });
  if (isNew) announceNotice({
    kind: 'order',
    title: 'Your test order is in',
    message: `${order.order_number} is now in your Orders, just like a customer's would be.`,
    action: { label: 'View orders', to: '/seller/orders' },
  });
  return ok({
    reference: params.reference,
    shopSlug: state.shop.shop_slug,
    orders: [{ id: order.id, orderNumber: order.order_number, totalAmount: order.total_amount, trackingToken: order.tracking_token }],
  });
});

on('get', '/orders/user', () => ok([]));
on('get', '/orders/user/shop/:slug', () => ok([]));

on('get', '/orders/track/:token', ({ params }) => {
  const state = requireState();
  const order = state.orders.find((o) => o.tracking_token === params.token);
  if (!order) fail(404, 'Order not found', 'NOT_FOUND');
  return ok({ order: buyerOrderView(state, order) });
});
on('post', '/orders/track/:token/confirm-delivery', ({ params }) => {
  const order = change((state) => {
    const found = state.orders.find((o) => o.tracking_token === params.token);
    if (!found) fail(404, 'Order not found', 'NOT_FOUND');
    return buyerConfirmDelivery(state, found);
  });
  return ok({ order: { id: order.id, status: order.status } }, { message: 'Delivery confirmed' });
});
on('post', '/orders/track/:token/dispute', () => notInDemo());

on('get', '/orders/seller/dashboard-summary', () => ok(dashboardSummary(requireState())));
on('get', '/orders/seller/orders', () => {
  const state = requireState();
  return ok(state.orders.filter((o) => o.payment_status === 'paid').map(sellerOrderRow));
});
on('get', '/orders/seller/orders/:status', ({ params, query }) => {
  const state = requireState();
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  let orders = state.orders.filter((o) => o.payment_status === 'paid');
  if (params.status !== 'all') orders = orders.filter((o) => o.status === params.status);
  const total = orders.length;
  return ok({
    orders: orders.slice((page - 1) * limit, page * limit).map(sellerOrderRow),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});
on('put', '/orders/seller/:orderId/status', ({ params, body }) => {
  const order = change((state) => sellerUpdateStatus(state, params.orderId, body.status));
  return ok(sellerOrderRow(order), { message: 'Order status updated' });
});
on('get', '/orders/seller/:orderId/notes', ({ params }) => {
  const state = requireState();
  const order = state.orders.find((o) => o.id === Number(params.orderId));
  if (!order) fail(404, 'Order not found', 'NOT_FOUND');
  return ok(order.seller_notes);
});
on('post', '/orders/seller/:orderId/notes', ({ params, body }) => {
  const note = change((state) => {
    const order = state.orders.find((o) => o.id === Number(params.orderId));
    if (!order) fail(404, 'Order not found', 'NOT_FOUND');
    const entry = { id: nextId(state), note: String(body.note || ''), created_at: new Date().toISOString() };
    order.seller_notes.unshift(entry);
    return entry;
  });
  return created(note);
});
on('get', '/orders/:orderId/history', ({ params }) => {
  const state = requireState();
  const order = state.orders.find((o) => o.id === Number(params.orderId));
  if (!order) fail(404, 'Order not found', 'NOT_FOUND');
  return ok(order.history.map((h) => ({ old_status: h.from, new_status: h.to, created_at: h.at, changed_by_role: h.by })));
});
on('get', '/orders/:orderId', ({ params }) => {
  const state = requireState();
  const order = state.orders.find((o) => o.id === Number(params.orderId));
  if (!order) fail(404, 'Order not found', 'NOT_FOUND');
  return ok({ order: buyerOrderView(state, order) });
});
on('post', '/orders/:orderId/confirm-delivery', () => notInDemo());

on('get', '/analytics/seller', () => ok(sellerAnalytics(requireState())));
on('get', '/analytics/seller/views', ({ query }) => ok(viewAnalytics(requireState(), query.period)));

on('get', '/reviews/product/:productId', ({ params, query }) => {
  const state = requireState();
  const all = state.reviews.filter((r) => r.product_id === Number(params.productId));
  let reviews = query.rating ? all.filter((r) => r.rating === Number(query.rating)) : all;
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.max(1, parseInt(query.limit, 10) || 10);
  const total = reviews.length;
  reviews = reviews.slice((page - 1) * limit, page * limit).map((r) => ({
    ...r,
    images: [],
    is_verified_purchase: true,
    marked_helpful_by_user: false,
    seller_response: null,
    seller_response_at: null,
  }));
  const ratingBreakdown = [5, 4, 3, 2, 1]
    .map((rating) => ({ rating, count: all.filter((r) => r.rating === rating).length }))
    .filter((b) => b.count > 0);
  return ok({ reviews, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) }, ratingBreakdown });
});
on('get', '/reviews/reviewable-products', () => ok({ products: [] }));
on('get', '/reviews/my-reviews', () => ok({ reviews: [] }));
on('post', '/reviews/:reviewId/helpful', ({ params }) => {
  change((state) => {
    const review = state.reviews.find((r) => r.id === Number(params.reviewId));
    if (review) review.helpful_count += 1;
  });
  return ok(null, { message: 'Marked as helpful' });
});

on('post', '/ai/generate-description', ({ body }) => {
  const name = String(body.name || 'This product');
  const price = Number(body.price) ? ` for ₦${Number(body.price).toLocaleString('en-NG')}` : '';
  return ok({
    description: `${name}${price}. Carefully checked before it leaves us and delivered fast. Message us if you have any questions about sizes, colours or delivery.`,
  });
});
on('post', '/ai/suggest-category', ({ body }) => ok(suggestCategory(`${body.name || ''} ${body.description || ''}`)));
on('post', '/ai/chat', () => {
  const state = requireState();
  const top = liveProducts(state).filter((p) => p.quantity_available > 0).slice(0, 3);
  const list = top.map((p) => `${p.name} (₦${p.price.toLocaleString('en-NG')})`).join(', ');
  return ok({
    reply: `This is a demo shop, so I'm keeping answers short. ${list ? `Popular right now: ${list}. ` : ''}In a live shop, I answer buyers' questions about your products, prices and delivery any time of day.`,
  });
});

// Admin and anything else is outside the demo.
function matchRoute(method, path) {
  const parts = path.split('/').filter(Boolean);
  for (const route of routes) {
    if (route.method !== method || route.parts.length !== parts.length) continue;
    const params = {};
    const matched = route.parts.every((part, i) => {
      if (part.startsWith(':')) {
        params[part.slice(1)] = decodeURIComponent(parts[i]);
        return true;
      }
      return part === parts[i];
    });
    if (matched) return { handler: route.handler, params };
  }
  return null;
}

function parseBody(data) {
  if (typeof data === 'string') {
    try {
      return JSON.parse(data);
    } catch {
      return {};
    }
  }
  return data || {};
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function demoAdapter(config) {
  const url = new URL(config.url, 'http://demo.local');
  const query = Object.fromEntries(url.searchParams.entries());
  Object.assign(query, config.params || {});
  const method = (config.method || 'get').toLowerCase();

  // A short, realistic delay so loading states look like they do for real.
  await pause(120 + Math.random() * 160);

  const respond = (status, data) => ({ data, status, statusText: status < 400 ? 'OK' : 'Error', headers: {}, config, request: {} });
  try {
    const route = matchRoute(method, url.pathname);
    if (!route) notInDemo();
    const { status, data } = await route.handler({ params: route.params, query, body: parseBody(config.data) });
    return respond(status, data);
  } catch (error) {
    const status = error instanceof DemoApiError ? error.status : 500;
    const message = error instanceof DemoApiError ? error.message : error.message || 'Something went wrong in the demo';
    if (!(error instanceof DemoApiError)) console.error('Demo API error', error);
    const response = respond(status, { success: false, message, code: error.code });
    throw new AxiosError(message, status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST, config, {}, response);
  }
}

