const jwt = require('jsonwebtoken');
const db = require('../config/database');

// There are two kinds of sign-in, and neither works in place of the other:
//
//   BuyTree  { id }        the seller and admin portal
//   Shop     { id, shop }  a buyer, at one shop only
//
// The account (email and password) is the same, but a buyer signs in to each shop
// separately, so a shop sign-in opens nothing at another shop or in the portal.

const signPortalToken = (userId) =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '7d' });

const signShopToken = (userId, shopId) =>
  jwt.sign({ id: userId, shop: shopId }, process.env.JWT_SECRET, { expiresIn: '7d' });

const bearerToken = (req) => req.headers.authorization?.split(' ')[1]; // "Bearer TOKEN"

const findUser = async (userId) => {
  const { rows } = await db.query(
    'SELECT id, email, first_name, last_name, phone, role FROM users WHERE id = $1',
    [userId]
  );
  return rows[0] || null;
};

const refuse = (res, message) => res.status(401).json({ success: false, message });

const handleTokenError = (error, res) => {
  if (error.name === 'TokenExpiredError') return refuse(res, 'Token expired. Please log in again.');
  if (error.name === 'JsonWebTokenError') return refuse(res, 'Invalid token');
  console.error('Authentication error:', error);
  return res.status(500).json({ success: false, message: 'Authentication failed' });
};

/** Requires a BuyTree portal sign-in. Sets req.user. */
const authenticateToken = async (req, res, next) => {
  try {
    const token = bearerToken(req);
    if (!token) return refuse(res, 'No token provided. Please log in.');

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.shop) return refuse(res, 'This login only works at the shop. Please log in to BuyTree.');

    const user = await findUser(decoded.id);
    if (!user) return refuse(res, 'User not found');

    req.user = user;
    return next();
  } catch (error) {
    return handleTokenError(error, res);
  }
};

/** The buyer and shop a shop token stands for, or null if it isn't one (or not for this shop). */
const resolveShopBuyer = async (req, token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (!decoded.shop) return null;

  const user = await findUser(decoded.id);
  const { rows } = await db.query('SELECT id, shop_name, shop_slug FROM sellers WHERE id = $1', [decoded.shop]);
  const shop = rows[0];
  if (!user || !shop) return null;
  if (req.params.shopSlug && req.params.shopSlug !== shop.shop_slug) return null;
  return { user, shop };
};

/** Requires a buyer signed in at a shop. Sets req.user and req.shop, the shop they are signed in at. */
const authenticateBuyer = async (req, res, next) => {
  try {
    const token = bearerToken(req);
    const buyer = token && (await resolveShopBuyer(req, token));
    if (!buyer) return refuse(res, 'Please log in at this shop.');

    Object.assign(req, buyer);
    return next();
  } catch (error) {
    return handleTokenError(error, res);
  }
};

/** Sets req.user and req.shop for a signed-in buyer, and lets everyone else through as a guest. */
const identifyBuyer = async (req, res, next) => {
  try {
    const token = bearerToken(req);
    if (token) Object.assign(req, await resolveShopBuyer(req, token));
  } catch (error) {
    if (!['TokenExpiredError', 'JsonWebTokenError'].includes(error.name)) {
      console.error('Could not identify buyer:', error);
    }
  }
  next();
};

module.exports = { authenticateToken, authenticateBuyer, identifyBuyer, signPortalToken, signShopToken };
