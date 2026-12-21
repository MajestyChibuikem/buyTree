const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { limits, rateLimitsDisabled } = require('./middleware/rateLimits');
const requestLogger = require('./middleware/requestLogger');
const { logger } = require('./utils/logger');

const app = express();

// Behind a hosting proxy (Render, Railway, Fly…) every request arrives from the
// proxy's address, and the real client is in X-Forwarded-For. TRUST_PROXY says how
// many proxies to trust (usually 1); without it, rate limits would count all users
// as one. Leave it unset when nothing sits in front of the app, or clients could
// fake their address and get round the limits.
const trustProxy = process.env.TRUST_PROXY;
if (trustProxy) {
  app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);
}

// Security Headers - Helmet.js
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }, // Allow images from Cloudinary
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https://res.cloudinary.com"],
    },
  },
}));

// CORS
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));

// Rate limits come after CORS so a "too many requests" reply still carries CORS
// headers; otherwise the browser reports a network error instead of the message.
if (rateLimitsDisabled) logger.warn('Rate limits are switched off (RATE_LIMITS=off)');
app.use('/api', limits.general);

// Body parsers
// Paystack webhook needs the raw body for signature checks, so it is mounted
// before the JSON parser with its own raw parser.
app.use('/api/payments', express.raw({ type: 'application/json', limit: '1mb' }), require('./routes/payment.routes'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging (should be after body parsers)
app.use(requestLogger);

// Health check endpoint
app.get('/api/health', async (req, res) => {
  try {
    await require('./config/database').query('SELECT 1');

    res.json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      database: 'disconnected',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Routes
const authRoutes = require('./routes/auth.routes');
const sellerRoutes = require('./routes/seller.routes');
const productRoutes = require('./routes/product.routes');
const uploadRoutes = require('./routes/upload.routes');
const cartRoutes = require('./routes/cart.routes');
const orderRoutes = require('./routes/order.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const reviewRoutes = require('./routes/review.routes');
const passwordResetRoutes = require('./routes/passwordReset.routes');
const adminRoutes = require('./routes/admin.routes');
const aiRoutes = require('./routes/ai.routes');
const disputeRoutes = require('./routes/dispute.routes');

// Routes. Each router adds tighter limits to its sensitive endpoints
// (middleware/rateLimits.js); everything also falls under the general limit.
app.use('/api/auth', authRoutes);
app.use('/api/password-reset', passwordResetRoutes);
app.use('/api/sellers', sellerRoutes);
app.use('/api/products', productRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/disputes', disputeRoutes);

// API root endpoint
app.get('/api', (req, res) => {
  res.json({
    name: 'BuyTree API',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: '/api/health',
      auth: {
        signup: 'POST /api/auth/signup',
        login: 'POST /api/auth/login',
        me: 'GET /api/auth/me (protected)'
      },
      sellers: {
        register: 'POST /api/sellers/register (coming soon)',
        get: 'GET /api/sellers/:shopSlug (coming soon)'
      },
      products: {
        create: 'POST /api/products (coming soon)',
        list: 'GET /api/products (coming soon)',
        get: 'GET /api/products/:id (coming soon)'
      }
    },
    documentation: 'See BUILD_PLAN.md for implementation timeline'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.path} not found`,
    availableEndpoints: '/api'
  });
});

// Error handler
app.use((err, req, res, next) => {
  // Log error using logger
  logger.error('Unhandled error', err, {
    method: req.method,
    url: req.url,
    statusCode: err.statusCode || 500,
  });

  res.status(err.statusCode || 500).json({
    error: err.message || 'Internal Server Error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

module.exports = app;
