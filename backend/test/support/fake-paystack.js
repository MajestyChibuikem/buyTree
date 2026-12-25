// A stand-in for the Paystack endpoints the backend calls. Tests decide what each
// transaction looks like when verified (paid, abandoned, wrong amount...). Bank
// accounts always resolve, except 0000000000.
const http = require('http');

async function startFakePaystack() {
  const transactions = new Map(); // reference -> { reference, amount, currency, email, status, id }
  const calls = { initialize: 0, verify: 0, subaccount: 0 };
  let nextId = 1000;
  let failInitialize = false;

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const send = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };

      if (req.method === 'POST' && req.url === '/transaction/initialize') {
        calls.initialize++;
        if (failInitialize) return send(500, { status: false, message: 'Paystack is down' });
        const data = JSON.parse(body);
        transactions.set(data.reference, {
          reference: data.reference,
          amount: data.amount,
          currency: data.currency || 'NGN',
          email: data.email,
          status: 'abandoned',
          id: nextId++,
          subaccount: data.subaccount ? { subaccount_code: data.subaccount } : {},
          request: data,
        });
        return send(200, {
          status: true,
          data: {
            authorization_url: `https://checkout.paystack.test/${data.reference}`,
            access_code: `ac_${data.reference}`,
            reference: data.reference,
          },
        });
      }

      const verify = req.url.match(/^\/transaction\/verify\/(.+)$/);
      if (req.method === 'GET' && verify) {
        calls.verify++;
        const tx = transactions.get(decodeURIComponent(verify[1]));
        if (!tx) return send(400, { status: false, message: 'Transaction reference not found' });
        return send(200, { status: true, data: { ...tx, request: undefined, paid_at: new Date().toISOString() } });
      }

      const url = new URL(req.url, 'http://paystack.test');
      if (req.method === 'GET' && url.pathname === '/bank') {
        return send(200, { status: true, data: [{ name: 'Test Bank', code: '001' }, { name: 'Market Bank', code: '999' }] });
      }
      if (req.method === 'GET' && url.pathname === '/bank/resolve') {
        if (url.searchParams.get('account_number') === '0000000000') {
          return send(422, { status: false, message: 'Could not resolve account name' });
        }
        return send(200, { status: true, data: { account_name: 'ADA OBI' } });
      }
      if (req.method === 'POST' && url.pathname === '/subaccount') {
        calls.subaccount++;
        return send(201, { status: true, data: { subaccount_code: `ACCT_fake_${nextId++}` } });
      }

      send(404, { status: false, message: 'not found' });
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    calls,
    transactions,
    /** Simulate the buyer completing payment, optionally with a different amount paid. */
    markPaid(reference, overrides = {}) {
      const tx = transactions.get(reference);
      if (!tx) throw new Error(`fake paystack: unknown reference ${reference}`);
      Object.assign(tx, { status: 'success' }, overrides);
    },
    setFailInitialize(value) { failInitialize = value; },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { startFakePaystack };
