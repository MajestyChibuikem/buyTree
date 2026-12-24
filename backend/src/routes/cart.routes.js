const express = require('express');
const router = express.Router();
const {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
} = require('../controllers/cartController');
const { authenticateBuyer } = require('../middleware/auth');

// For buyers signed in at a shop; guests' carts stay in their browser
router.use(authenticateBuyer);

router.get('/', getCart); // Get cart with items
router.post('/add', addToCart); // Add item to cart
router.put('/update', updateCartItem); // Update item quantity
router.delete('/remove/:productId', removeFromCart); // Remove item from cart
router.delete('/clear', clearCart); // Clear items

module.exports = router;
