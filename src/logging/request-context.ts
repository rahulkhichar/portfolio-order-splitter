import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RequestContext {
  requestId: string;
  /** Known once the request has been authenticated. */
  partnerId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** The request being handled, or undefined outside of one (startup). */
export function currentRequest(): RequestContext | undefined {
  return storage.getStore();
}

/**
 * Gives every request an id, which is added to its log lines and returned to
 * the partner. A partner may send its own id to match its logs with ours.
 */
export function requestContext(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const received = req.get('x-request-id');
  // Checked, because the value is written to the logs.
  const requestId =
    received && /^[\w.:-]{1,64}$/.test(received) ? received : randomUUID();
  res.setHeader('X-Request-Id', requestId);
  storage.run({ requestId }, next);
}
