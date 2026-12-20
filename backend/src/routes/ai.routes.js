const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const { limits } = require('../middleware/rateLimits');
const { chat, generateDescription, suggestCategory, triageDispute } = require('../controllers/aiController');

router.use(authenticateToken);
router.use(limits.aiBurst, limits.aiDaily);

router.post('/chat', chat);
router.post('/generate-description', generateDescription);
router.post('/suggest-category', suggestCategory);
router.post('/triage-dispute', triageDispute);

module.exports = router;
