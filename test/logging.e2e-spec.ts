import type { NestExpressApplication } from '@nestjs/platform-express';
import { createApp } from './create-app.js';
import { alpha, send } from './partner-client.js';

const path = '/api/v1/orders';
const body = JSON.stringify({
  type: 'BUY',
  amount: 100,
  portfolio: [{ symbol: 'AAPL', weight: 100 }],
});

describe('Logging (e2e)', () => {
  let app: NestExpressApplication;
  let output: string;

  const start = async (settings: Record<string, string>) => {
    output = '';
    const capture = (chunk: unknown) => {
      output += String(chunk);
      return true;
    };
    vi.spyOn(process.stdout, 'write').mockImplementation(capture);
    vi.spyOn(process.stderr, 'write').mockImplementation(capture);
    app = await createApp(settings);
  };
  const jsonLines = () =>
    output
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as Record<string, unknown>);

  afterEach(async () => {
    vi.restoreAllMocks();
    await app.close();
  });

  it('puts the request and partner on every line of a request', async () => {
    await start({ LOG_FORMAT: 'json' });

    await Promise.all(
      ['request-a', 'request-b'].map((requestId) =>
        send(app, 'POST', path, {
          body,
          tamper: { 'X-Request-Id': requestId },
        })
          .expect(201)
          .expect('X-Request-Id', requestId),
      ),
    );

    for (const requestId of ['request-a', 'request-b']) {
      const lines = jsonLines().filter((line) => line.requestId === requestId);
      expect(lines.map(({ context }) => context)).toEqual([
        'OrdersService',
        'ResponseTime',
      ]);
      expect(lines.every(({ partnerId }) => partnerId === 'alpha')).toBe(true);
    }
  });

  it('does not name a partner that failed authentication', async () => {
    await start({ LOG_FORMAT: 'json' });
    await send(app, 'POST', path, {
      body,
      tamper: { 'X-Signature': '0'.repeat(64), 'X-Request-Id': 'request-a' },
    }).expect(401);

    const lines = jsonLines().filter((line) => line.requestId === 'request-a');
    expect(lines).toHaveLength(2);
    expect(lines.some((line) => 'partnerId' in line)).toBe(false);
  });

  it('replaces an unsafe request id', async () => {
    await start({});
    const response = await send(app, 'GET', path, {
      tamper: { 'X-Request-Id': 'fake" injected' },
    }).expect(200);
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each(['text', 'json'])(
    'never writes credentials in %s format',
    async (format) => {
      await start({ LOG_FORMAT: format, LOG_LEVEL: 'debug' });
      await send(app, 'POST', path, { body }).expect(201);
      await send(app, 'POST', path, {
        body,
        partner: { ...alpha, secret: 'x'.repeat(40) },
      }).expect(401);

      expect(output).toContain('created');
      expect(output).not.toContain(alpha.apiKey);
      expect(output).not.toContain(alpha.secret);
    },
  );

  it('hides normal messages at level warn', async () => {
    await start({ LOG_LEVEL: 'warn' });
    await send(app, 'POST', path, { body }).expect(201);
    expect(output).toBe('');
  });
});
