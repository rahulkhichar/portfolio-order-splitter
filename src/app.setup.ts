import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { responseTime } from './common/response-time.middleware.js';
import { Environment } from './config/environment.js';

/** Signatures cover the exact bytes of the body, so Nest must keep them. */
export const appOptions = { rawBody: true };

/** Shared by main.ts and the e2e tests, so both run the same setup. */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<Environment, true>>(ConfigService);
  app.set('trust proxy', config.get('TRUSTED_PROXIES', { infer: true }));
  app.use(responseTime);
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
