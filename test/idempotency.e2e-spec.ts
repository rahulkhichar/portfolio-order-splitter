import type { NestExpressApplication } from '@nestjs/platform-express';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  OrderListResponse,
  OrderResponse,
} from '../src/orders/dto/order-response.dto.js';
import { Order } from '../src/orders/entities/order.entity.js';
import { createApp } from './create-app.js';
import { alpha, beta, send, TestPartner } from './partner-client.js';

const path = '/api/v1/orders';
const order = {
  type: 'BUY',
  amount: 100,
  portfolio: [
    { symbol: 'AAPL', weight: 60 },
    { symbol: 'TSLA', weight: 40 },
  ],
};

describe('Idempotency and partner isolation (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createApp();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  const post = (
    idempotencyKey: string | undefined,
    body: object | string = order,
    partner: TestPartner = alpha,
  ) =>
    send(app, 'POST', path, {
      partner,
      idempotencyKey,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });
  const total = async (partner = alpha) =>
    (
      (await send(app, 'GET', path, { partner }).expect(200))
        .body as OrderListResponse
    ).total;

  it('returns the first order for a retry', async () => {
    const first = await post('order-0001').expect(201);
    const retry = await post('order-0001').expect(201);

    expect(first.headers).not.toHaveProperty('idempotent-replayed');
    expect(retry.headers).toHaveProperty('idempotent-replayed', 'true');
    expect(retry.body).toEqual(first.body);
    expect(await total()).toBe(1);
  });

  it('recognises the same order written differently', async () => {
    await post('order-0001').expect(201);
    await post(
      'order-0001',
      `{ "portfolio": [ {"weight": 60.0, "symbol": "aapl"}, {"weight": 40, "symbol": "TSLA", "price": null} ],
         "amount": 100.00, "type": "BUY" }`,
    ).expect(201);
    expect(await total()).toBe(1);
  });

  it('returns 422 when a key is reused for a different order', async () => {
    await post('order-0001').expect(201);
    await post('order-0001', { ...order, amount: 200 }).expect(422);
    expect(await total()).toBe(1);
  });

  it('creates one order when many retries arrive at once', async () => {
    const responses = await Promise.all(
      Array.from({ length: 20 }, () => post('order-0001')),
    );

    expect(responses.every(({ status }) => status === 201)).toBe(true);
    const ids = responses.map(({ body }) => (body as OrderResponse).id);
    expect(new Set(ids).size).toBe(1);
    expect(await total()).toBe(1);
  });

  it('is safe when another instance saves the key first', async () => {
    const first = await post('order-0001').expect(201);
    // The check finds nothing, as if the other instance had not saved yet, so
    // only the unique index is left to stop the duplicate.
    const orders = app.get<Repository<Order>>(getRepositoryToken(Order));
    vi.spyOn(orders, 'findOne').mockResolvedValueOnce(null);

    const second = await post('order-0001').expect(201);

    expect(second.body).toEqual(first.body);
    expect(second.headers).toHaveProperty('idempotent-replayed', 'true');
    expect(await total()).toBe(1);
  });

  it('allows a key again after its order was rejected', async () => {
    await post('order-0001', {
      ...order,
      portfolio: [{ symbol: 'AAPL', weight: 90 }],
    }).expect(422);
    await post('order-0001').expect(201);
  });

  it.each([undefined, 'short', 'has spaces in it', 'x'.repeat(129)])(
    'returns 400 for the key %o',
    async (key) => {
      await post(key).expect(400);
      expect(await total()).toBe(0);
    },
  );

  it('keeps partners apart', async () => {
    const mine = (await post('order-0001').expect(201)).body as OrderResponse;
    const theirs = (await post('order-0001', order, beta).expect(201))
      .body as OrderResponse;

    expect(theirs.id).not.toBe(mine.id);
    expect(await total(alpha)).toBe(1);
    expect(await total(beta)).toBe(1);
    await send(app, 'GET', `${path}/${mine.id}`).expect(200);
    await send(app, 'GET', `${path}/${mine.id}`, { partner: beta }).expect(404);
  });
});
