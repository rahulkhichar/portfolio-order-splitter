import { isFresh, isValidSignature, signRequest } from './request-signature.js';

const secret = 'demo-secret-change-me-before-production';
const request = {
  timestamp: '1798372800',
  method: 'POST',
  path: '/api/v1/orders',
  idempotencyKey: 'order-0001',
  body: Buffer.from('{"type":"BUY"}'),
};

describe('request signature', () => {
  // Computed with OpenSSL. If this fails, every partner's integration breaks.
  it('matches an independently computed value', () => {
    expect(signRequest(request, secret)).toBe(
      '24e331db26b218b2284e18e51a16bbc26c4445b4b9f1a16dc012bf88b00aa379',
    );
  });

  it('accepts its own signature', () => {
    const signature = signRequest(request, secret);
    expect(isValidSignature(signature, request, secret)).toBe(true);
    expect(isValidSignature(signature.toUpperCase(), request, secret)).toBe(
      true,
    );
  });

  it.each([
    { timestamp: '1798372801' },
    { method: 'PUT' },
    { path: '/api/v1/orders?limit=1' },
    { idempotencyKey: 'order-0002' },
    { body: Buffer.from('{"type":"SELL"}') },
  ])('rejects a request changed after signing: %o', (change) => {
    const signature = signRequest(request, secret);
    expect(isValidSignature(signature, { ...request, ...change }, secret)).toBe(
      false,
    );
  });

  it.each(['', 'abc', 'z'.repeat(64)])('rejects malformed %o', (signature) => {
    expect(isValidSignature(signature, request, secret)).toBe(false);
  });
});

describe('isFresh', () => {
  const now = new Date(1_000_000 * 1000);

  it.each([
    ['1000000', true],
    ['999700', true],
    ['1000300', true],
    ['999699', false],
    ['1000301', false],
    ['1000000000', false],
    ['abc', false],
    ['1e6', false],
    ['', false],
  ])('%s -> %s', (timestamp, expected) => {
    expect(isFresh(timestamp, now, 300)).toBe(expected);
  });
});
