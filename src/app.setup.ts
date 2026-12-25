import { INestApplication, ValidationPipe } from '@nestjs/common';
import { responseTime } from './common/response-time.middleware.js';

/** Shared by main.ts and the e2e tests, so both run the same setup. */
export function configureApp(app: INestApplication): void {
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
