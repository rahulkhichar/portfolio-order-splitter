import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Environment } from './config/environment.js';
import { AppLogger } from './logging/app-logger.js';
import { requestContext } from './logging/request-context.js';
import { responseTime } from './logging/response-time.middleware.js';

export const appOptions = {
  /** Signatures cover the exact bytes of the body, so Nest must keep them. */
  rawBody: true,
  /** Holds startup messages until AppLogger is ready to print them. */
  bufferLogs: true,
};

/** Shared by main.ts and the e2e tests, so both run the same setup. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Environment, true>>(ConfigService);
  app.set('trust proxy', config.get('TRUSTED_PROXIES', { infer: true }));
  app.useLogger(app.get(AppLogger));
  app.use(requestContext, responseTime);
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();
}
