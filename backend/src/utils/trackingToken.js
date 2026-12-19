const crypto = require('crypto');

// NOTE: the email suffix is only obfuscated, not encrypted, and the key is in source.
// Kept as-is so existing tracking links keep working; replacing this scheme is part
// of Phase 2 in docs/LAUNCH_READINESS.md.
const secretKey = 'buytree_secret';

const encodeEmail = (email) => {
  if (!email) return '';
  const buffer = Buffer.from(email.toLowerCase().trim(), 'utf8');
  const encoded = buffer.map((b, i) => b ^ secretKey.charCodeAt(i % secretKey.length));
  return encoded.toString('hex');
};

const decodeEmail = (hex) => {
  try {
    if (!hex) return null;
    const buffer = Buffer.from(hex, 'hex');
    const decoded = buffer.map((b, i) => b ^ secretKey.charCodeAt(i % secretKey.length));
    return decoded.toString('utf8');
  } catch (e) {
    return null;
  }
};

const generateTrackingToken = (email) =>
  `BT-${crypto.randomBytes(8).toString('hex')}-${encodeEmail(email || '')}`;

module.exports = { encodeEmail, decodeEmail, generateTrackingToken };
