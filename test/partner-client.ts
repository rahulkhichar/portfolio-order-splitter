import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { signRequest } from '../src/auth/request-signature.js';

export interface TestPartner {
  id: string;
  apiKey: string;
  secret: string;
  allowedIps?: string[];
}

export const alpha: TestPartner = {
  id: 'alpha',
  apiKey: 'alpha-test-api-key',
  secret: 'alpha-test-secret-that-is-long-enough',
};
export const beta: TestPartner = {
  id: 'beta',
  apiKey: 'beta-test-api-key',
  secret: 'beta-test-secret-that-is-long-enough!',
};
export const partners = [alpha, beta];

export interface SendOptions {
  partner?: TestPartner;
  /** Pass undefined to leave the header out. */
  idempotencyKey?: string;
  body?: string;
  /** Sent in place of the body that was signed. */
  sentBody?: string;
  timestamp?: string;
  /** Headers changed after signing; undefined removes one. */
  tamper?: Record<string, string | undefined>;
}

/** Signs and sends a request the way a partner would. */
export function send(
  app: INestApplication,
  method: 'GET' | 'POST',
  path: string,
  options: SendOptions = {},
): request.Test {
  const partner = options.partner ?? alpha;
  const body = options.body ?? '';
  const idempotencyKey =
    'idempotencyKey' in options
      ? options.idempotencyKey
      : method === 'POST'
        ? randomUUID()
        : undefined;
  const timestamp =
    options.timestamp ?? Math.floor(Date.now() / 1000).toString();
  const headers: Record<string, string | undefined> = {
    'X-Api-Key': partner.apiKey,
    'X-Timestamp': timestamp,
    'X-Signature': signRequest(
      {
        timestamp,
        method,
        path,
        idempotencyKey: idempotencyKey ?? '',
        body: Buffer.from(body),
      },
      partner.secret,
    ),
    'Idempotency-Key': idempotencyKey,
    ...options.tamper,
  };

  const server = app.getHttpServer() as App;
  const call =
    method === 'POST' ? request(server).post(path) : request(server).get(path);
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) {
      void call.set(name, value);
    }
  }
  return body
    ? call
        .set('Content-Type', 'application/json')
        .send(options.sentBody ?? body)
    : call;
}
