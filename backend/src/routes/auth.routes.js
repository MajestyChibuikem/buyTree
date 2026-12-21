const express = require('express');
const router = express.Router();
const { signup, login, getMe } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { limits } = require('../middleware/rateLimits');

// Public routes
router.post('/signup', limits.signup, signup);
router.post('/login', limits.loginPerIp, limits.loginPerEmail, login);

// Protected routes
router.get('/me', authenticateToken, getMe);

module.exports = router;
