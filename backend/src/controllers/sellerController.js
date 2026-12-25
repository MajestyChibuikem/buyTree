const db = require('../config/database');
const axios = require('axios');
const { PLATFORM_FEE_PERCENT } = require('../services/paymentService');

// Paystack API configuration
const PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY;
const paystackAxios = axios.create({
  baseURL: process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co',
  headers: {
    Authorization: `Bearer ${PAYSTACK_SECRET_KEY}`,
    'Content-Type': 'application/json',
  },
});

// URL-friendly version of a shop name
const slugify = (name) => name
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

// Paystack's made-up bank for testing. A store on it could never be paid.
const TEST_BANK_CODE = '001';

const sendNameTaken = (res) => res.status(409).json({
  success: false,
  code: 'SHOP_NAME_TAKEN',
  message: 'Another store already uses this name. Please choose a different one.',
});

// Register as a seller
const registerSeller = async (req, res) => {
  try {
    const { categories, bankCode, accountNumber } = req.body;
    const shopName = String(req.body.shopName || '').trim();
    const userId = req.user.id;

    // Validation
    if (!shopName || !categories || !bankCode || !accountNumber) {
      return res.status(400).json({
        success: false,
        message: 'All fields are required: shopName, categories, bankCode, accountNumber',
      });
    }

    if (!Array.isArray(categories) || categories.length === 0 || categories.length > 3) {
      return res.status(400).json({
        success: false,
        message: 'Please select 1-3 categories',
      });
    }

    if (String(bankCode) === TEST_BANK_CODE) {
      return res.status(400).json({
        success: false,
        message: 'Please choose the bank you want to be paid into.',
      });
    }

    if (!/^\d{10}$/.test(String(accountNumber))) {
      return res.status(400).json({
        success: false,
        message: 'Account number must be 10 digits',
      });
    }

    // Check if user is already a seller
    const existingSeller = await db.query(
      'SELECT id FROM sellers WHERE user_id = $1',
      [userId]
    );

    if (existingSeller.rows.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'You are already registered as a seller',
      });
    }

    // Settle the name before Paystack is involved, so a refused name leaves nothing behind there
    const baseSlug = slugify(shopName);
    if (!baseSlug) {
      return res.status(400).json({
        success: false,
        message: 'Your store name needs at least one letter (A-Z) or number for its web address.',
      });
    }

    const nameCheck = await db.query(
      'SELECT id FROM sellers WHERE LOWER(shop_name) = LOWER($1)',
      [shopName]
    );
    if (nameCheck.rows.length > 0) return sendNameTaken(res);

    // Step 1: Verify bank account with Paystack
    let accountName;

    try {
      const verifyResponse = await paystackAxios.get('/bank/resolve', {
        params: { account_number: accountNumber, bank_code: bankCode },
      });
      accountName = verifyResponse.data.data.account_name;
    } catch (error) {
      console.error('Paystack verification error:', error.response?.data || error.message);

      if (error.response?.data?.message?.includes('daily limit')) {
        return res.status(503).json({
          success: false,
          message: "We can't check any more bank accounts today. Please try again tomorrow.",
        });
      }

      return res.status(400).json({
        success: false,
        message: 'Could not verify bank account. Please check your account number and bank.',
        error: error.response?.data?.message || 'Bank verification failed',
      });
    }

    // Step 2: Create the Paystack subaccount that receives the seller's share of each payment
    let subaccountCode;
    try {
      const subaccountResponse = await paystackAxios.post('/subaccount', {
        business_name: shopName,
        settlement_bank: bankCode,
        account_number: accountNumber,
        percentage_charge: PLATFORM_FEE_PERCENT, // BuyTree's share
        description: `BuyTree seller: ${shopName}`,
      });
      subaccountCode = subaccountResponse.data.data.subaccount_code;
    } catch (error) {
      console.error('Paystack subaccount error:', error.response?.data || error.message);
      return res.status(500).json({
        success: false,
        message: 'Failed to create payment account. Please try again.',
        error: error.response?.data?.message || 'Subaccount creation failed',
      });
    }

    // Step 3: Make the shop's address unique, with a number at the end if needed
    let shopSlug = baseSlug;
    let counter = 1;
    while (true) {
      const slugCheck = await db.query(
        'SELECT id FROM sellers WHERE shop_slug = $1',
        [shopSlug]
      );
      if (slugCheck.rows.length === 0) break;
      shopSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    // Step 4: Insert seller into database
    const result = await db.query(
      `INSERT INTO sellers
       (user_id, shop_name, shop_slug, categories, bank_code, account_number,
        account_name, paystack_subaccount_code, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
       RETURNING id, shop_name, shop_slug, categories`,
      [userId, shopName, shopSlug, categories, bankCode, accountNumber, accountName, subaccountCode]
    );

    // Step 5: Update user role to seller
    await db.query(
      'UPDATE users SET role = $1 WHERE id = $2',
      ['seller', userId]
    );

    res.status(201).json({
      success: true,
      message: 'Seller account created successfully',
      data: {
        seller: result.rows[0],
        accountName,
        shopUrl: `/shop/${shopSlug}`,
      },
    });
  } catch (error) {
    // Two sellers sent the same name at the same moment
    if (error.code === '23505' && error.constraint === 'sellers_shop_name_key') return sendNameTaken(res);

    console.error('Register seller error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to register as seller',
      error: error.message,
    });
  }
};

// Get seller profile
const getSellerProfile = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await db.query(
      `SELECT
        s.id, s.shop_name, s.shop_slug, s.categories, s.total_sales,
        s.rating, s.total_orders, s.is_verified, s.created_at,
        s.account_name, s.bank_code
      FROM sellers s
      WHERE s.user_id = $1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Seller profile not found',
      });
    }

    res.json({
      success: true,
      data: { seller: result.rows[0] },
    });
  } catch (error) {
    console.error('Get seller profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch seller profile',
      error: error.message,
    });
  }
};

// Get seller by shop slug (public)
const getSellerBySlug = async (req, res) => {
  try {
    const { shopSlug } = req.params;

    const result = await db.query(
      `SELECT
        s.id, s.shop_name, s.shop_slug, s.shop_description, s.shop_logo_url,
        s.categories, s.total_sales, s.rating, s.is_verified, s.created_at,
        COALESCE(COUNT(DISTINCT o.id), 0) as total_orders
      FROM sellers s
      LEFT JOIN orders o ON s.id = o.seller_id AND o.payment_status = 'paid'
      WHERE s.shop_slug = $1
      GROUP BY s.id`,
      [shopSlug]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Shop not found',
      });
    }

    res.json({
      success: true,
      data: { seller: result.rows[0] },
    });
  } catch (error) {
    console.error('Get seller by slug error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch shop',
      error: error.message,
    });
  }
};

// Get list of Nigerian banks from Paystack
const getBanks = async (req, res) => {
  try {
    const response = await paystackAxios.get('/bank?country=nigeria');

    const banks = response.data.data.filter((bank) => bank.code !== TEST_BANK_CODE);

    res.json({
      success: true,
      data: { banks },
    });
  } catch (error) {
    console.error('Get banks error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch banks',
      error: error.message,
    });
  }
};

// Get all sellers/shops for homepage
const getAllSellers = async (req, res) => {
  try {
    const { category, verified } = req.query;

    let query = `
      SELECT
        s.id, s.shop_name, s.shop_slug, s.shop_description, s.shop_logo_url,
        s.categories, s.total_sales, s.rating, s.is_verified, s.created_at,
        COALESCE(COUNT(DISTINCT o.id), 0) as total_orders,
        (
          SELECT json_agg(json_build_object('id', p.id, 'name', p.name, 'price', p.price, 'image_urls', p.image_urls))
          FROM (
            SELECT id, name, price, image_urls
            FROM products
            WHERE seller_id = s.id AND deleted_at IS NULL
            ORDER BY created_at DESC
            LIMIT 2
          ) p
        ) as sample_products
      FROM sellers s
      LEFT JOIN orders o ON s.id = o.seller_id AND o.payment_status = 'paid'
    `;

    const conditions = [];
    const values = [];

    // Filter by category if provided
    if (category && category !== 'All') {
      conditions.push(`$${values.length + 1} = ANY(s.categories)`);
      values.push(category);
    }

    // Filter by verification status if provided
    if (verified === 'true') {
      conditions.push('s.is_verified = true');
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += `
      GROUP BY s.id
      ORDER BY s.is_verified DESC, s.created_at DESC
    `;

    const result = await db.query(query, values);

    res.json({
      success: true,
      data: { shops: result.rows },
    });
  } catch (error) {
    console.error('Get all sellers error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch shops',
      error: error.message,
    });
  }
};

module.exports = {
  registerSeller,
  getSellerProfile,
  getSellerBySlug,
  getAllSellers,
  getBanks,
};
