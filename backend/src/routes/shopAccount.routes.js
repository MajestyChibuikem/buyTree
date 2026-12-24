const express = require('express');
const router = express.Router();
const { signup, login, getMe } = require('../controllers/shopAccountController');
const { authenticateBuyer } = require('../middleware/auth');
const { limits } = require('../middleware/rateLimits');

router.post('/:shopSlug/account/signup', limits.signup, signup);
router.post('/:shopSlug/account/login', limits.loginPerIp, limits.loginPerEmail, login);
router.get('/:shopSlug/account/me', authenticateBuyer, getMe);

module.exports = router;
