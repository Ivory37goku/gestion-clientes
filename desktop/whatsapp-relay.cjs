const { createServer } = require('node:http');
const { timingSafeEqual } = require('node:crypto');

const origins = new Set(['https://ivory37goku.github.io', 'https://appassets.androidplatform.net']);

function startWhatsAppRelay(secret, port, getService, listIncoming, host = '127.0.0.1') {
  const expected = Buffer.from('Bearer ' + secret);
  return createServer(async (request, response) => {
    const origin = request.headers.origin;
    const respond = (status, data) => {
      response.writeHead(status, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    };
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Vary', 'Origin');
    if (request.method === 'GET' && request.url === '/health') return respond(200, { ok: true });
    if (!origins.has(origin)) return respond(403, {});
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (request.method === 'OPTIONS') return respond(200, {});
    const supplied = Buffer.from(request.headers.authorization || '');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return respond(401, {});
    try {
      const service = await getService();
      if (request.url === '/status' && request.method === 'GET') return respond(200, service.snapshot());
      if (request.url === '/messages' && request.method === 'GET') {
        return respond(200, { messages: listIncoming ? listIncoming() : [] });
      }
      if (request.url === '/connect' && request.method === 'POST') return respond(200, service.connect());
      if (['/send', '/pair'].includes(request.url) && request.method === 'POST') {
        const chunks = [];
        let length = 0;
        for await (const chunk of request) {
          length += chunk.length;
          if (length > 32000) { request.resume(); return respond(413, {}); }
          chunks.push(chunk);
        }
        let payload;
        try { payload = JSON.parse(Buffer.concat(chunks).toString()); }
        catch (_) { return respond(400, {}); }
        const { phone, message } = payload || {};
        if (typeof phone !== 'string' || !/^[1-9]\d{6,14}$/.test(phone)) return respond(400, {});
        if (request.url === '/pair') return respond(200, { code: await service.pair(phone) });
        if (typeof message !== 'string' || !message.trim() || message.length > 4000) return respond(400, {});
        return respond(200, { sent: await service.send(phone, message) });
      }
      return respond(404, {});
    } catch (_) {
      return respond(502, {});
    }
  }).listen(port, host);
}

module.exports = { startWhatsAppRelay };
