import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { appOptions, configureApp } from '../src/app.setup.js';
import { Environment, validateEnvironment } from '../src/config/environment.js';
import { partners } from './partner-client.js';

/** Settings come only from the test, never from the developer's .env file. */
export async function createApp(
  settings: Record<string, string> = {},
): Promise<NestExpressApplication> {
  const environment = validateEnvironment({
    PARTNERS: JSON.stringify(partners),
    ...settings,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ConfigService)
    .useValue({ get: (name: keyof Environment) => environment[name] })
    .compile();
  const app =
    moduleRef.createNestApplication<NestExpressApplication>(appOptions);
  configureApp(app);
  await app.init();
  return app;
}
