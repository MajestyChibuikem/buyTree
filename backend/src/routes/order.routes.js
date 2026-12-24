const express = require('express');
const router = express.Router();
const {
  createOrder,
  verifyPayment,
  getUserOrders,
  getUserOrdersByShop,
  getOrderDetails,
  getSellerOrders,
  updateOrderStatus,
  getSellerDashboardSummary,
  getSellerOrdersByStatus,
  addSellerNote,
  getSellerNotes,
  getOrderStatusHistory,
  confirmDelivery,
  getOrderByTrackingToken,
  confirmDeliveryByToken,
  createDisputeByToken,
} = require('../controllers/orderController');
const { authenticateToken, authenticateBuyer, identifyBuyer } = require('../middleware/auth');
const { limits } = require('../middleware/rateLimits');

// Public / Guest Buyer routes
router.post('/create', limits.createOrder, identifyBuyer, createOrder);
router.get('/verify/:reference', verifyPayment);
router.get('/track/:trackingToken', limits.trackRead, getOrderByTrackingToken);
router.post('/track/:trackingToken/confirm-delivery', limits.trackWrite, confirmDeliveryByToken);
router.post('/track/:trackingToken/dispute', limits.trackWrite, createDisputeByToken);

// A buyer signed in at a shop: their orders there, and nowhere else
router.get('/user/shop/:shopSlug', authenticateBuyer, getUserOrdersByShop);

// All routes below require seller or buyer authentication
router.use(authenticateToken);

// Authenticated Buyer routes
router.get('/user', getUserOrders);
router.post('/:orderId/confirm-delivery', confirmDelivery);

// Order details and history (both buyer and seller can access)
router.get('/:orderId', getOrderDetails);
router.get('/:orderId/history', getOrderStatusHistory);

// Seller routes - Dashboard & Order Management
router.get('/seller/dashboard-summary', getSellerDashboardSummary); // Performance optimized summary
router.get('/seller/orders', getSellerOrders); // All orders (legacy)
router.get('/seller/orders/:status', getSellerOrdersByStatus); // Orders by status with pagination
router.put('/seller/:orderId/status', updateOrderStatus); // Update order status
router.post('/seller/:orderId/notes', addSellerNote); // Add internal note
router.get('/seller/:orderId/notes', getSellerNotes); // Get all notes for order

module.exports = router;
