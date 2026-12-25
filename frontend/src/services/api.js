import axios from 'axios';
import { isDemoActive, registerRequestCache } from '../demo/storage';
import { removeShopData, shopToken, SHOP_SIGNED_OUT_EVENT } from '../utils/shopScope';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api';

// Create axios instance
const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// In demo mode ("See How It Works") every request is answered in the browser by
// demo/demoApi.js, so the demo works with no backend. The demo code is loaded
// only when demo mode is on.
const networkAdapter = axios.getAdapter(axios.defaults.adapter);
api.defaults.adapter = async (config) => {
  if (isDemoActive()) {
    const { demoAdapter } = await import('../demo/demoApi');
    return demoAdapter(config);
  }
  return networkAdapter(config);
};

// Requests made for a buyer at a shop carry { shopSlug } and use the login for that shop.
// All others use the seller portal's login. The two never stand in for each other.
const at = (shopSlug) => ({ shopSlug });

// Add token to requests if it exists
api.interceptors.request.use(
  (config) => {
    const token = config.shopSlug ? shopToken(config.shopSlug) : localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Handle response errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const { config } = error;
    // A 401 without a token is a wrong password or a page for signed-in users: nothing to sign out.
    if (error.response?.status === 401 && config?.headers?.Authorization && !isDemoActive()) {
      if (config.shopSlug) {
        // The buyer stays on the page, as a guest.
        removeShopData(config.shopSlug, 'session');
        cache.clear();
        window.dispatchEvent(new Event(SHOP_SIGNED_OUT_EVENT));
        return Promise.reject(error);
      }
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// --- GLOBAL IN-MEMORY CACHE FOR GET REQUESTS ---
// This solves the "slow loading when switching pages" by caching GET responses
// and instantly clearing the cache on any mutation (POST, PUT, DELETE).
const cache = new Map();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

const cachedGet = async (url, config = {}) => {
  // The same address can answer differently for each shop's login
  const key = `${config.shopSlug || ''} ${url}`;
  if (cache.has(key)) {
    const { data, timestamp } = cache.get(key);
    if (Date.now() - timestamp < CACHE_TTL) {
      // Simulate an axios response wrapper
      return data;
    }
  }
  const response = await api.get(url, config);
  cache.set(key, { data: response, timestamp: Date.now() });
  return response;
};

export const clearRequestCache = () => cache.clear();
registerRequestCache(clearRequestCache);

// Any mutation clears the global cache so the next GET fetches fresh data
const mutate = async (method, url, data, config = {}) => {
  cache.clear();
  return await api[method](url, data, config);
};


// Auth endpoints
export const authService = {
  signup: async (userData) => {
    const response = await mutate('post', '/auth/signup', userData);
    return response.data;
  },

  login: async (credentials) => {
    const response = await mutate('post', '/auth/login', credentials);
    return response.data;
  },

  getMe: async () => {
    const response = await cachedGet('/auth/me');
    return response.data;
  },
};

// Optional accounts for buyers. Each one signs the buyer in at one shop.
export const shopAccountService = {
  signUp: async (shopSlug, details) => {
    const response = await mutate('post', `/shops/${shopSlug}/account/signup`, details, at(shopSlug));
    return response.data;
  },

  logIn: async (shopSlug, details) => {
    const response = await mutate('post', `/shops/${shopSlug}/account/login`, details, at(shopSlug));
    return response.data;
  },

  getMe: async (shopSlug) => {
    const response = await api.get(`/shops/${shopSlug}/account/me`, at(shopSlug));
    return response.data;
  },
};

// With a shopSlug, the links in the emails lead back to that shop.
export const passwordResetService = {
  request: async (email, shopSlug) => (await mutate('post', '/password-reset/request', { email, shopSlug })).data,
  verify: async (token) => (await api.get(`/password-reset/verify/${token}`)).data,
  reset: async (token, newPassword, shopSlug) =>
    (await mutate('post', '/password-reset/reset', { token, newPassword, shopSlug })).data,
};

// Seller endpoints
export const sellerService = {
  registerSeller: async (sellerData) => {
    const response = await mutate('post', '/sellers/register', sellerData);
    return response.data;
  },

  getSellerProfile: async () => {
    const response = await cachedGet('/sellers/profile/me');
    return response.data;
  },

  getBanks: async () => {
    const response = await cachedGet('/sellers/banks');
    return response.data;
  },

  getSellerBySlug: async (shopSlug) => {
    const response = await cachedGet(`/sellers/${shopSlug}`);
    return response.data;
  },

  getAllShops: async (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    const response = await cachedGet(`/sellers/shops/all?${queryParams}`);
    return response.data;
  },
};

// Product endpoints
export const productService = {
  createProduct: async (productData) => {
    const response = await mutate('post', '/products', productData);
    return response.data;
  },

  getProducts: async (filters = {}) => {
    const queryParams = new URLSearchParams(filters).toString();
    const response = await cachedGet(`/products?${queryParams}`);
    return response.data;
  },

  getProductById: async (id) => {
    const response = await cachedGet(`/products/${id}`);
    return response.data;
  },

  trackProductView: async (id) => {
    const response = await mutate('post', `/products/${id}/view`);
    return response.data;
  },

  getMyProducts: async () => {
    const response = await cachedGet('/products/my/products');
    return response.data;
  },

  getProductsByShopSlug: async (shopSlug, filters = {}) => {
    const queryParams = new URLSearchParams(filters).toString();
    const response = await cachedGet(`/products/shop/${shopSlug}?${queryParams}`);
    return response.data;
  },

  updateProduct: async (id, productData) => {
    const response = await mutate('put', `/products/${id}`, productData);
    return response.data;
  },

  deleteProduct: async (id) => {
    const response = await mutate('delete', `/products/${id}`);
    return response.data;
  },

  searchProducts: async (params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    const response = await cachedGet(`/products/search?${queryParams}`);
    return response.data;
  },
};

// Upload endpoints
export const uploadService = {
  uploadImage: async (file) => {
    const formData = new FormData();
    formData.append('image', file);
    const response = await mutate('post', '/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  uploadMultipleImages: async (files) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    const response = await mutate('post', '/upload/images', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
};

// Cart endpoints
export const cartService = {
  getCart: async (shopSlug) => {
    const response = await cachedGet('/cart', at(shopSlug));
    return response.data;
  },

  addToCart: async (shopSlug, productId, quantity) => {
    const response = await mutate('post', '/cart/add', { productId, quantity }, at(shopSlug));
    return response.data;
  },

  updateCartItem: async (shopSlug, productId, quantity) => {
    const response = await mutate('put', '/cart/update', { productId, quantity }, at(shopSlug));
    return response.data;
  },

  removeFromCart: async (shopSlug, productId) => {
    cache.clear();
    const response = await api.delete(`/cart/remove/${productId}`, at(shopSlug));
    return response.data;
  },
};

// Order endpoints
export const orderService = {
  // Buyer endpoints
  createOrder: async (shopSlug, orderData) => {
    const response = await mutate('post', '/orders/create', orderData, at(shopSlug));
    return response.data;
  },

  verifyPayment: async (reference) => {
    const response = await cachedGet(`/orders/verify/${reference}`);
    return response.data;
  },

  getUserOrders: async () => {
    const response = await cachedGet('/orders/user');
    return response.data;
  },

  getUserOrdersByShop: async (shopSlug) => {
    const response = await cachedGet(`/orders/user/shop/${shopSlug}`, at(shopSlug));
    return response.data;
  },

  confirmDelivery: async (orderId, feedbackData = {}) => {
    const response = await mutate('post', `/orders/${orderId}/confirm-delivery`, feedbackData);
    return response.data;
  },

  getOrderByTrackingToken: async (trackingToken) => {
    const response = await cachedGet(`/orders/track/${trackingToken}`);
    return response.data;
  },

  confirmDeliveryByToken: async (trackingToken, feedbackData = {}) => {
    const response = await mutate('post', `/orders/track/${trackingToken}/confirm-delivery`, feedbackData);
    return response.data;
  },

  createDisputeByToken: async (trackingToken, disputeData) => {
    const response = await mutate('post', `/orders/track/${trackingToken}/dispute`, disputeData);
    return response.data;
  },

  // Shared endpoints (buyer and seller)
  getOrderDetails: async (orderId) => {
    const response = await cachedGet(`/orders/${orderId}`);
    return response.data;
  },

  getOrderHistory: async (orderId) => {
    const response = await cachedGet(`/orders/${orderId}/history`);
    return response.data;
  },

  // Seller endpoints - Dashboard & Management
  getSellerDashboardSummary: async () => {
    const response = await cachedGet('/orders/seller/dashboard-summary');
    return response.data;
  },

  getSellerOrders: async () => {
    const response = await cachedGet('/orders/seller/orders');
    return response.data;
  },

  getSellerOrdersByStatus: async (status, params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    const response = await cachedGet(`/orders/seller/orders/${status}?${queryParams}`);
    return response.data;
  },

  updateOrderStatus: async (orderId, statusData) => {
    const response = await mutate('put', `/orders/seller/${orderId}/status`, statusData);
    return response.data;
  },

  addSellerNote: async (orderId, note) => {
    const response = await mutate('post', `/orders/seller/${orderId}/notes`, { note });
    return response.data;
  },

  getSellerNotes: async (orderId) => {
    const response = await cachedGet(`/orders/seller/${orderId}/notes`);
    return response.data;
  },
};

// Analytics endpoints
export const analyticsService = {
  getSellerAnalytics: async () => {
    const response = await cachedGet('/analytics/seller');
    return response.data;
  },

  getProductViewAnalytics: async (period = '30') => {
    const response = await cachedGet(`/analytics/seller/views?period=${period}`);
    return response.data;
  },
};

// Review endpoints
export const reviewService = {
  createReview: async (shopSlug, reviewData) => {
    const response = await mutate('post', '/reviews', reviewData, at(shopSlug));
    return response.data;
  },

  getProductReviews: async (productId, params = {}) => {
    const queryParams = new URLSearchParams(params).toString();
    const response = await cachedGet(`/reviews/product/${productId}?${queryParams}`);
    return response.data;
  },

  getMyReviews: async () => {
    const response = await cachedGet('/reviews/my-reviews');
    return response.data;
  },

  getReviewableProducts: async (shopSlug) => {
    const response = await cachedGet('/reviews/reviewable-products', at(shopSlug));
    return response.data;
  },

  updateReview: async (reviewId, reviewData) => {
    const response = await mutate('put', `/reviews/${reviewId}`, reviewData);
    return response.data;
  },

  deleteReview: async (reviewId) => {
    const response = await mutate('delete', `/reviews/${reviewId}`);
    return response.data;
  },

  markReviewHelpful: async (shopSlug, reviewId) => {
    const response = await mutate('post', `/reviews/${reviewId}/helpful`, {}, at(shopSlug));
    return response.data;
  },

  addSellerResponse: async (reviewId, responseText) => {
    const response = await mutate('post', `/reviews/${reviewId}/seller-response`, { response: responseText });
    return response.data;
  },
};



// AI endpoints
export const aiService = {
  chat: async (messages, shopSlug) => {
    const response = await mutate('post', '/ai/chat', { messages }, at(shopSlug));
    return response.data;
  },

  generateDescription: async ({ name, price, category }) => {
    const response = await mutate('post', '/ai/generate-description', { name, price, category });
    return response.data;
  },

  suggestCategory: async ({ name, description }) => {
    const response = await mutate('post', '/ai/suggest-category', { name, description });
    return response.data;
  },
};

export default api;

// Admin endpoints. Never cached: these pages are for seeing what is happening now.
const adminGet = async (path, params) => (await api.get(`/admin${path}`, { params })).data.data;

export const adminService = {
  getDashboard: () => adminGet('/dashboard'),
  getSellers: (filters) => adminGet('/sellers', filters),
  getOrders: (filters) => adminGet('/orders', filters),
  getAnalytics: async ({ period }) => {
    const [revenue, products] = await Promise.all([
      adminGet('/analytics/revenue', { period }),
      adminGet('/analytics/top-products', { period }),
    ]);
    return { ...revenue, topProducts: products.topProducts };
  },
  approveSeller: async (sellerId, notes) => (await mutate('put', `/admin/sellers/${sellerId}/approve`, { notes })).data,
  suspendSeller: async (sellerId, reason) => (await mutate('put', `/admin/sellers/${sellerId}/suspend`, { reason })).data,
};
