import { ConsoleLogger, Injectable, type LogLevel } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Environment } from '../config/environment.js';
import { currentRequest } from './request-context.js';

const LEVELS: LogLevel[] = ['fatal', 'error', 'warn', 'log', 'debug'];

/**
 * Nest's logger plus the request id and partner id on every line, so callers
 * do not have to pass them around. Never log API keys, secrets, signatures or
 * request bodies.
 */
@Injectable()
export class AppLogger extends ConsoleLogger {
  constructor(config: ConfigService<Environment, true>) {
    const level = config.get('LOG_LEVEL', { infer: true });
    super({
      json: config.get('LOG_FORMAT', { infer: true }) === 'json',
      logLevels: LEVELS.slice(0, LEVELS.indexOf(level) + 1),
    });
  }

  protected override getJsonLogObject(
    ...args: Parameters<ConsoleLogger['getJsonLogObject']>
  ): ReturnType<ConsoleLogger['getJsonLogObject']> {
    return { ...super.getJsonLogObject(...args), ...currentRequest() };
  }

  protected override formatContext(context: string): string {
    const request = currentRequest();
    if (!request) {
      return super.formatContext(context);
    }
    const ids = [request.requestId, request.partnerId].filter(Boolean);
    return `${super.formatContext(context)}[${ids.join(' ')}] `;
  }
}
