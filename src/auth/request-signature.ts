import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export interface SignedRequest {
  /** Unix time in seconds, exactly as sent. */
  timestamp: string;
  method: string;
  /** Path with its query string, for example /api/v1/orders?limit=10. */
  path: string;
  /** Empty when the request has none. */
  idempotencyKey: string;
  /** The exact bytes received. Parsing and re-encoding could change them. */
  body: Buffer;
}

/**
 * HMAC-SHA256 over everything that changes what a request does. The
 * idempotency key is included so that a captured request cannot be sent again
 * under a new key to create a second order.
 */
export function signRequest(request: SignedRequest, secret: string): string {
  const message = [
    request.timestamp,
    request.method,
    request.path,
    request.idempotencyKey,
    createHash('sha256').update(request.body).digest('hex'),
  ].join('\n');
  return createHmac('sha256', secret).update(message).digest('hex');
}

export function isValidSignature(
  signature: string,
  request: SignedRequest,
  secret: string,
): boolean {
  if (!/^[0-9a-f]{64}$/i.test(signature)) {
    return false;
  }
  return timingSafeEqual(
    Buffer.from(signature, 'hex'),
    Buffer.from(signRequest(request, secret), 'hex'),
  );
}

export function isFresh(
  timestamp: string,
  now: Date,
  maxAgeSeconds: number,
): boolean {
  if (!/^\d{1,12}$/.test(timestamp)) {
    return false;
  }
  // Both directions, because the partner's clock can also run ahead of ours.
  return Math.abs(now.getTime() / 1000 - Number(timestamp)) <= maxAgeSeconds;
}
