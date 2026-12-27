import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { Environment } from '../config/environment.js';
import { currentRequest } from '../logging/request-context.js';
import { PartnersService } from '../partners/partners.service.js';
import type { PartnerRequest } from './partner-request.js';
import { IS_PUBLIC } from './public.decorator.js';
import { isFresh, isValidSignature } from './request-signature.js';

/**
 * Runs before validation and the controllers: a request must come from a known
 * partner, be recent, be unchanged, and come from an allowed address.
 */
@Injectable()
export class PartnerAuthGuard implements CanActivate {
  private readonly logger = new Logger(PartnerAuthGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly partners: PartnersService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PartnerRequest>();
    const apiKey = request.get('x-api-key');
    const timestamp = request.get('x-timestamp');
    const signature = request.get('x-signature');
    if (!apiKey || !timestamp || !signature) {
      throw new UnauthorizedException(
        'X-Api-Key, X-Timestamp and X-Signature headers are required',
      );
    }

    const partner = this.partners.findByApiKey(apiKey);
    if (!partner) {
      this.logger.warn(`Unknown API key from ${request.ip}`);
      throw new UnauthorizedException('Invalid API key or signature');
    }

    const signedRequest = {
      timestamp,
      method: request.method,
      path: request.originalUrl,
      idempotencyKey: request.get('idempotency-key') ?? '',
      body: request.rawBody ?? Buffer.alloc(0),
    };
    if (!isValidSignature(signature, signedRequest, partner.secret)) {
      this.logger.warn(`Wrong signature for ${partner.id} from ${request.ip}`);
      throw new UnauthorizedException('Invalid API key or signature');
    }

    // From here on every log line of this request names the partner.
    const logContext = currentRequest();
    if (logContext) {
      logContext.partnerId = partner.id;
    }

    // Checked after the signature, so only real partners learn these details.
    const maxAge = this.config.get('SIGNATURE_MAX_AGE_SECONDS', {
      infer: true,
    });
    if (!isFresh(timestamp, new Date(), maxAge)) {
      this.logger.warn('Timestamp too far from the current time');
      throw new UnauthorizedException(
        `X-Timestamp must be Unix time in seconds, within ${maxAge} seconds of now`,
      );
    }
    if (!this.partners.mayCallFrom(partner, request.ip)) {
      this.logger.warn(`Blocked IP ${request.ip}`);
      throw new ForbiddenException('This IP address is not allowed');
    }

    request.partnerId = partner.id;
    return true;
  }
}
