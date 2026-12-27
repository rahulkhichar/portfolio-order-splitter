import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

/** A request after PartnerAuthGuard has accepted it. */
export type PartnerRequest = RawBodyRequest<Request> & { partnerId?: string };
