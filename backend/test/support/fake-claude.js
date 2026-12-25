// A stand-in for the Claude API. Like the real one, it refuses a conversation that
// doesn't start with a user message. It keeps every request so tests can read them.
const http = require('http');

async function startFakeClaude() {
  const requests = [];

  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const send = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(payload));
      };
      if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) {
        return send(404, { type: 'error', error: { type: 'not_found_error', message: req.url } });
      }

      const data = JSON.parse(body);
      requests.push(data);
      if (data.messages?.[0]?.role !== 'user') {
        return send(400, {
          type: 'error',
          error: { type: 'invalid_request_error', message: 'messages: first message must use the "user" role' },
        });
      }
      send(200, {
        id: 'msg_fake',
        type: 'message',
        role: 'assistant',
        model: data.model,
        content: [{ type: 'text', text: 'Your order is on its way.' }],
        stop_reason: 'end_turn',
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { startFakeClaude };
