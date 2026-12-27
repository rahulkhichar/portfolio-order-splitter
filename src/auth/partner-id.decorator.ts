import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { PartnerRequest } from './partner-request.js';

/** The authenticated partner. It is never read from the body or the URL. */
export const PartnerId = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string => {
    const { partnerId } = context.switchToHttp().getRequest<PartnerRequest>();
    if (!partnerId) {
      throw new Error('@PartnerId() was used on a route without a partner');
    }
    return partnerId;
  },
);
