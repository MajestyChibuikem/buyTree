const express = require('express');
const paymentService = require('../services/paymentService');

const router = express.Router();

/**
 * Paystack webhook. Configure in the Paystack dashboard as:
 *   https://<api-host>/api/payments/paystack/webhook
 *
 * Mounted with express.raw() in app.js so the signature is checked against the
 * exact bytes Paystack sent.
 */
router.post('/paystack/webhook', async (req, res) => {
  const signature = req.get('x-paystack-signature');
  if (!paymentService.isValidWebhookSignature(req.body, signature)) {
    return res.status(401).json({ success: false, message: 'Invalid signature' });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid payload' });
  }

  if (event.event !== 'charge.success') {
    return res.sendStatus(200); // acknowledged; nothing to do
  }

  try {
    // completePayment re-verifies with Paystack's API rather than trusting the payload.
    const result = await paymentService.completePayment(event.data?.reference);
    if (result.outcome === 'unknown_reference') {
      console.warn('Paystack webhook for unknown reference:', event.data?.reference);
    }
    return res.sendStatus(200);
  } catch (error) {
    // Non-2xx makes Paystack retry later, which is what we want for transient failures.
    console.error('Paystack webhook processing failed:', error.message);
    return res.sendStatus(500);
  }
});

module.exports = router;
