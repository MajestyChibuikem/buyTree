const crypto = require('crypto');

// A tracking link is the only thing a guest buyer needs to see an order, confirm
// delivery or open a dispute, so it must be unguessable and say nothing about who
// the buyer is. Older links (BT-<random>-<obfuscated email>) still work: orders are
// looked up by the whole token, never by anything decoded from it.
const generateTrackingToken = () => `BT-${crypto.randomBytes(16).toString('hex')}`;

module.exports = { generateTrackingToken };
