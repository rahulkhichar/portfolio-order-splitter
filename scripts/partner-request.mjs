// Example partner client. It signs a request and sends it:
//   npm run partner -- POST /orders '{"type":"BUY", ...}' [idempotency-key]
//   npm run partner -- GET '/orders?limit=10'
import { createHash, createHmac, randomUUID } from 'node:crypto';

const [method = 'GET', route = '/orders', body = '', key] =
  process.argv.slice(2);
const baseUrl =
  process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;
const [partner] = JSON.parse(process.env.PARTNERS);

const path = `/api/v1${route}`;
const timestamp = Math.floor(Date.now() / 1000).toString();
const idempotencyKey = method === 'POST' ? (key ?? randomUUID()) : '';
const bodyHash = createHash('sha256').update(body).digest('hex');
const signature = createHmac('sha256', partner.secret)
  .update([timestamp, method, path, idempotencyKey, bodyHash].join('\n'))
  .digest('hex');

const response = await fetch(baseUrl + path, {
  method,
  headers: {
    'X-Api-Key': partner.apiKey,
    'X-Timestamp': timestamp,
    'X-Signature': signature,
    ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
    ...(body && { 'Content-Type': 'application/json' }),
  },
  body: body || undefined,
});

console.log(`HTTP ${response.status}`);
if (idempotencyKey) {
  const replayed = response.headers.get('idempotent-replayed') === 'true';
  console.log(
    `Idempotency-Key: ${idempotencyKey}${replayed ? ' (replayed)' : ''}`,
  );
}
console.log(JSON.stringify(await response.json(), null, 2));
