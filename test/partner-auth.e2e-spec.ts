import type { NestExpressApplication } from '@nestjs/platform-express';
import type { OrderListResponse } from '../src/orders/dto/order-response.dto.js';
import { createApp } from './create-app.js';
import { alpha, beta, send, SendOptions } from './partner-client.js';

const path = '/api/v1/orders';
const body = JSON.stringify({
  type: 'BUY',
  amount: 100,
  portfolio: [{ symbol: 'AAPL', weight: 100 }],
});
const now = () => Math.floor(Date.now() / 1000);

describe('Partner authentication (e2e)', () => {
  let app: NestExpressApplication;

  const start = async (settings?: Record<string, string>) => {
    app = await createApp(settings);
  };

  afterEach(async () => {
    await app.close();
  });

  it.each<[string, SendOptions]>([
    ['no API key', { tamper: { 'X-Api-Key': undefined } }],
    ['no timestamp', { tamper: { 'X-Timestamp': undefined } }],
    ['no signature', { tamper: { 'X-Signature': undefined } }],
    ['an unknown API key', { tamper: { 'X-Api-Key': 'unknown-api-key-000' } }],
    ["another partner's API key", { tamper: { 'X-Api-Key': beta.apiKey } }],
    ['a wrong secret', { partner: { ...alpha, secret: beta.secret } }],
    ['a changed signature', { tamper: { 'X-Signature': '0'.repeat(64) } }],
    ['a changed timestamp', { tamper: { 'X-Timestamp': `${now() - 1}` } }],
    [
      'a changed idempotency key',
      { tamper: { 'Idempotency-Key': 'another-key-1' } },
    ],
    ['an old request', { timestamp: `${now() - 400}` }],
    ['a request from the future', { timestamp: `${now() + 400}` }],
  ])('returns 401 for %s and saves nothing', async (_name, options) => {
    await start();
    await send(app, 'POST', path, { body, ...options }).expect(401);

    const history = await send(app, 'GET', path).expect(200);
    expect((history.body as OrderListResponse).total).toBe(0);
  });

  it('returns 401 when the body was changed after signing', async () => {
    await start();
    await send(app, 'POST', path, {
      body,
      sentBody: body.replace('"amount":100', '"amount":999'),
    }).expect(401);
  });

  it('checks who is calling before it checks the order', async () => {
    await start();
    await send(app, 'POST', path, {
      body: '{}',
      tamper: { 'X-Api-Key': undefined },
    }).expect(401);
  });

  it('protects the read routes and signs the query string', async () => {
    await start();
    await send(app, 'GET', path, {
      tamper: { 'X-Signature': undefined },
    }).expect(401);
    await send(app, 'GET', `${path}?limit=5`).expect(200);
  });

  it('refuses to start without partners', async () => {
    await start();
    await expect(createApp({ PARTNERS: '[]' })).rejects.toThrow(/PARTNERS/);
  });

  describe('IP check', () => {
    const restrictedTo = (...allowedIps: string[]) => ({
      PARTNERS: JSON.stringify([{ ...alpha, allowedIps }, beta]),
    });

    it('accepts a listed address', async () => {
      await start(restrictedTo('127.0.0.1', '::1'));
      await send(app, 'POST', path, { body }).expect(201);
    });

    it('returns 403 for other addresses, only for that partner', async () => {
      await start(restrictedTo('203.0.113.10'));
      await send(app, 'POST', path, { body }).expect(403);
      await send(app, 'POST', path, { body, partner: beta }).expect(201);
    });

    it('ignores X-Forwarded-For unless a proxy is trusted', async () => {
      const tamper = { 'X-Forwarded-For': '203.0.113.10' };
      await start(restrictedTo('203.0.113.10'));
      await send(app, 'POST', path, { body, tamper }).expect(403);
      await app.close();

      await start({ ...restrictedTo('203.0.113.10'), TRUSTED_PROXIES: '1' });
      await send(app, 'POST', path, { body, tamper }).expect(201);
    });
  });
});
