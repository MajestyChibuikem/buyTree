const express = require('express');
const router = express.Router();
const {
  requestPasswordReset,
  verifyResetToken,
  resetPassword,
} = require('../controllers/passwordResetController');
const { limits } = require('../middleware/rateLimits');

// Request password reset (public)
router.post('/request', limits.passwordResetPerIp, limits.passwordResetPerEmail, requestPasswordReset);

// Verify reset token (public)
router.get('/verify/:token', limits.passwordResetToken, verifyResetToken);

// Reset password (public)
router.post('/reset', limits.passwordResetToken, resetPassword);

module.exports = router;
