const express = require('express');
const router = express.Router();
const { authenticateToken, authenticateBuyer } = require('../middleware/auth');
const { limits } = require('../middleware/rateLimits');
const { chat, generateDescription, suggestCategory, triageDispute } = require('../controllers/aiController');

// The shop's chat, for buyers signed in there
router.post('/chat', authenticateBuyer, limits.aiBurst, limits.aiDaily, chat);

router.use(authenticateToken);
router.use(limits.aiBurst, limits.aiDaily);

router.post('/generate-description', generateDescription);
router.post('/suggest-category', suggestCategory);
router.post('/triage-dispute', triageDispute);

module.exports = router;
