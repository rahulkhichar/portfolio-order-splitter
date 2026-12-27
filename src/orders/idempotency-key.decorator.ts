import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

/** The partner's own unique id for this order, such as a UUID. */
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const key = context
      .switchToHttp()
      .getRequest<Request>()
      .get('idempotency-key');
    if (!key || !/^[\w.:-]{8,128}$/.test(key)) {
      throw new BadRequestException(
        'Idempotency-Key header is required: 8 to 128 letters, digits or . _ : -',
      );
    }
    return key;
  },
);
