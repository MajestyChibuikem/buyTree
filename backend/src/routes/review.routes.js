const express = require('express');
const router = express.Router();
const {
  createReview,
  getProductReviews,
  getBuyerReviews,
  updateReview,
  deleteReview,
  markReviewHelpful,
  addSellerResponse,
  getReviewableProducts,
} = require('../controllers/reviewController');
const { authenticateToken, authenticateBuyer, identifyBuyer } = require('../middleware/auth');
const { limits } = require('../middleware/rateLimits');

// Public routes
router.get('/product/:productId', getProductReviews); // Get reviews for a product (optionally authenticated)
router.post('/', limits.createReview, identifyBuyer, createReview); // Create a review

// Buyers signed in at a shop
router.get('/reviewable-products', authenticateBuyer, getReviewableProducts); // Get products buyer can review
router.post('/:reviewId/helpful', authenticateBuyer, markReviewHelpful); // Mark review as helpful

// Protected routes (requires authentication)
router.use(authenticateToken);

router.get('/my-reviews', getBuyerReviews); // Get buyer's reviews
router.put('/:reviewId', updateReview); // Update a review
router.delete('/:reviewId', deleteReview); // Delete a review
router.post('/:reviewId/seller-response', addSellerResponse); // Seller responds to review

module.exports = router;
