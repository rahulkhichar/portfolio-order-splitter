import { INestApplication, Logger } from '@nestjs/common';
import type {
  OrderListResponse,
  OrderResponse,
} from '../src/orders/dto/order-response.dto.js';
import { createApp } from './create-app.js';
import { send } from './partner-client.js';

const validOrder = {
  type: 'BUY',
  amount: 100,
  portfolio: [
    { symbol: 'AAPL', weight: 60 },
    { symbol: 'TSLA', weight: 40 },
  ],
};

describe('Orders (e2e)', () => {
  let app: INestApplication;

  // A new application per test also gives each test an empty database.
  beforeEach(async () => {
    app = await createApp();
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await app.close();
  });

  const post = (body: object) =>
    send(app, 'POST', '/api/v1/orders', { body: JSON.stringify(body) });
  const get = (path = '') => send(app, 'GET', `/api/v1/orders${path}`);

  describe('POST /orders', () => {
    it.each(['BUY', 'SELL'])('creates a %s order', async (type) => {
      const response = await post({ ...validOrder, type }).expect(201);

      expect(response.body).toEqual({
        id: expect.any(String),
        type,
        amount: 100,
        executionDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        createdAt: expect.any(String),
        lines: [
          { symbol: 'AAPL', weight: 60, amount: 60, price: 100, quantity: 0.6 },
          { symbol: 'TSLA', weight: 40, amount: 40, price: 100, quantity: 0.4 },
        ],
      });
    });

    it('moves a weekend order to Monday', async () => {
      vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-01-10T15:00:00Z'),
      });

      const response = await post(validOrder).expect(201);

      expect(response.body).toMatchObject({
        createdAt: '2026-01-10T15:00:00.000Z',
        executionDate: '2026-01-12',
      });
    });

    it('moves an order placed after the close to the next trading day', async () => {
      // Friday 20:00 in New York.
      vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-01-10T01:00:00Z'),
      });

      const response = await post(validOrder).expect(201);

      expect(response.body).toMatchObject({ executionDate: '2026-01-12' });
    });

    it('cleans up symbols', async () => {
      const response = await post({
        ...validOrder,
        portfolio: [{ symbol: ' brk.b ', weight: 100 }],
      }).expect(201);

      expect((response.body as OrderResponse).lines[0].symbol).toBe('BRK.B');
    });

    it.each([
      ['an empty body', {}],
      ['an unknown type', { ...validOrder, type: 'HOLD' }],
      ['a zero amount', { ...validOrder, amount: 0 }],
      ['a negative amount', { ...validOrder, amount: -5 }],
      ['a fraction of a cent', { ...validOrder, amount: 10.001 }],
      ['a text amount', { ...validOrder, amount: '100' }],
      ['an empty portfolio', { ...validOrder, portfolio: [] }],
      ['a null stock', { ...validOrder, portfolio: [null] }],
      ['an unknown field', { ...validOrder, currency: 'EUR' }],
      [
        'a zero weight',
        {
          ...validOrder,
          portfolio: [
            { symbol: 'AAPL', weight: 100 },
            { symbol: 'TSLA', weight: 0 },
          ],
        },
      ],
      [
        'a zero price',
        {
          ...validOrder,
          portfolio: [{ symbol: 'AAPL', weight: 100, price: 0 }],
        },
      ],
      [
        'a symbol that is not text',
        { ...validOrder, portfolio: [{ symbol: 42, weight: 100 }] },
      ],
    ])('returns 400 for %s', async (_name, body) => {
      await post(body).expect(400);
    });

    it.each([
      [
        'weights that do not add up to 100',
        [{ symbol: 'AAPL', weight: 90 }],
        /add up to 90/,
      ],
      [
        'the same stock in different letter case',
        [
          { symbol: 'AAPL', weight: 50 },
          { symbol: 'aapl', weight: 50 },
        ],
        /more than once/,
      ],
      [
        'an amount too small to trade',
        [{ symbol: 'AAPL', weight: 100, price: 1_000_000 }],
        /too small/,
      ],
    ])('returns 422 for %s', async (_name, portfolio, message) => {
      const response = await post({ ...validOrder, portfolio }).expect(422);

      expect((response.body as { message: string }).message).toMatch(message);
      const history = await get().expect(200);
      expect((history.body as OrderListResponse).total).toBe(0);
    });

    it('returns 400 for broken JSON', () =>
      send(app, 'POST', '/api/v1/orders', { body: '{"type":' }).expect(400));

    it('saves every order when many arrive at once', async () => {
      const responses = await Promise.all(
        Array.from({ length: 50 }, (_, index) =>
          post({ ...validOrder, amount: 100 + index }),
        ),
      );
      expect(responses.every(({ status }) => status === 201)).toBe(true);

      const history = (await get('?limit=100').expect(200))
        .body as OrderListResponse;
      expect(history.total).toBe(50);
      for (const order of history.data) {
        const sum = order.lines.reduce((total, line) => total + line.amount, 0);
        expect(order.lines).toHaveLength(2);
        expect(sum).toBeCloseTo(order.amount, 2);
      }
    });
  });

  describe('GET /orders', () => {
    it('is empty at first', () =>
      get().expect(200).expect({ data: [], total: 0, limit: 20, offset: 0 }));

    it('returns the newest orders first, page by page', async () => {
      for (const amount of [101, 102, 103]) {
        await post({ ...validOrder, amount }).expect(201);
      }
      const amounts = async (query: string) =>
        ((await get(query).expect(200)).body as OrderListResponse).data.map(
          (order) => order.amount,
        );

      expect(await amounts('?limit=2')).toEqual([103, 102]);
      expect(await amounts('?limit=2&offset=2')).toEqual([101]);
    });

    it.each(['?limit=0', '?limit=101', '?limit=abc', '?offset=-1'])(
      'returns 400 for %s',
      async (query) => {
        await get(query).expect(400);
      },
    );
  });

  describe('GET /orders/:id', () => {
    it('returns exactly what was created', async () => {
      const created = (await post(validOrder).expect(201))
        .body as OrderResponse;

      const found = await get(`/${created.id}`).expect(200);

      expect(found.body).toEqual(created);
    });

    it('returns 404 for an unknown order', async () => {
      await get('/3f0f7f0e-5f0c-4a53-9d5e-0d6f3c0e8a11').expect(404);
    });

    it('returns 400 for an id that is not a UUID', async () => {
      await get('/123').expect(400);
    });
  });

  it('logs the response time in milliseconds, also for errors', async () => {
    const log = vi.spyOn(Logger.prototype, 'log');

    await post(validOrder).expect(201);
    await post({}).expect(400);

    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^POST \/api\/v1\/orders 201 \d+\.\d{2} ms$/),
    );
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^POST \/api\/v1\/orders 400 \d+\.\d{2} ms$/),
    );
  });

  it('forgets all orders after a restart', async () => {
    await post(validOrder).expect(201);
    await app.close();

    app = await createApp();

    const history = await get().expect(200);
    expect((history.body as OrderListResponse).total).toBe(0);
  });
});
