// Request limits, per client, for the whole API and tighter ones for the endpoints
// that cost money, send email, write data anyone can see, or guard a password.
//
// Most limits count per IP address. Many Nigerian mobile users share one public IP
// (carrier-grade NAT), so IP-only limits are kept generous, and where a request
// names an account (login, password reset) a second, tighter limit counts per
// email, so one person's typos can't lock out everyone on the same network.
//
// Counts are kept in memory: they reset when the server restarts and are not shared
// between instances. That is fine for one server; with several, move to a shared
// store (see backend/README.md, "Rate limits").
const { rateLimit } = require('express-rate-limit');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// Off only when explicitly asked for outside production (the test suite does
// this so hundreds of test requests from 127.0.0.1 aren't throttled).
const disabled =
  process.env.RATE_LIMITS === 'off' && process.env.NODE_ENV !== 'production';

const emailKey = (req) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return email ? `email:${email}` : `ip:${req.ip}`;
};

function limiter({ windowMs, limit, message, keyGenerator, skipSuccessfulRequests = false, skip }) {
  if (disabled) return (req, res, next) => next();
  return rateLimit({
    windowMs,
    limit,
    keyGenerator,
    skipSuccessfulRequests,
    skip,
    standardHeaders: 'draft-7', // RateLimit and Retry-After headers
    legacyHeaders: false,
    // Same shape as every other API error, so the frontend shows the message.
    message: { success: false, message },
  });
}

const tryAgain = (when) => `Too many requests. Please try again ${when}.`;

const limits = {
  // Everything under /api. About 40 requests a minute per IP, sustained: a shop
  // page makes 4–6 requests, so this only catches scripts and scrapers.
  general: limiter({
    windowMs: 15 * MINUTE,
    limit: 600,
    message: tryAgain('in a few minutes'),
    // Paystack's webhook must never be refused (it is signature-checked), and
    // uptime checks shouldn't use up anyone's allowance.
    skip: (req) => req.path === '/health' || req.path.startsWith('/payments/'),
  }),

  // Login: only failed attempts count, so signing in normally never uses it up.
  loginPerIp: limiter({
    windowMs: 15 * MINUTE,
    limit: 30,
    skipSuccessfulRequests: true,
    message: tryAgain('in 15 minutes'),
  }),
  loginPerEmail: limiter({
    windowMs: 15 * MINUTE,
    limit: 10,
    keyGenerator: emailKey,
    skipSuccessfulRequests: true,
    message: 'Too many failed sign-in attempts for this email. Please try again in 15 minutes, or reset your password.',
  }),
  signup: limiter({
    windowMs: HOUR,
    limit: 10,
    message: tryAgain('in an hour'),
  }),

  // Each request sends an email.
  passwordResetPerIp: limiter({
    windowMs: HOUR,
    limit: 10,
    message: tryAgain('in an hour'),
  }),
  passwordResetPerEmail: limiter({
    windowMs: HOUR,
    limit: 3,
    keyGenerator: emailKey,
    message: 'Too many reset emails requested for this address. Please check your inbox or try again in an hour.',
  }),
  passwordResetToken: limiter({
    windowMs: 15 * MINUTE,
    limit: 20,
    message: tryAgain('in 15 minutes'),
  }),

  // Each one starts a Paystack transaction.
  createOrder: limiter({
    windowMs: 15 * MINUTE,
    limit: 20,
    message: tryAgain('in a few minutes'),
  }),

  // Public pages reached with a tracking link.
  trackRead: limiter({
    windowMs: 15 * MINUTE,
    limit: 120,
    message: tryAgain('in a few minutes'),
  }),
  // Confirming delivery releases a payout; a dispute notifies the seller.
  trackWrite: limiter({
    windowMs: 15 * MINUTE,
    limit: 10,
    message: tryAgain('in 15 minutes'),
  }),

  // Guest reviews are public as soon as they're written.
  createReview: limiter({
    windowMs: HOUR,
    limit: 20,
    message: tryAgain('in an hour'),
  }),

  // Every image goes to Cloudinary. Mounted after login, so counted per account.
  upload: limiter({
    windowMs: HOUR,
    limit: 100,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`),
    message: 'Upload limit reached. Please try again in an hour.',
  }),

  // Every AI request is billed. Per account: a short burst limit, and a daily cap.
  aiBurst: limiter({
    windowMs: MINUTE,
    limit: 10,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`),
    message: 'Too many AI requests, please slow down.',
  }),
  aiDaily: limiter({
    windowMs: 24 * HOUR,
    limit: 200,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`),
    message: "You've reached today's limit for AI features. It resets within 24 hours.",
  }),
};

module.exports = { limits, rateLimitsDisabled: disabled };
