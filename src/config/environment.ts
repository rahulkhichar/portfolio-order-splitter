import { plainToInstance } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  IsTimeZone,
  Matches,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export class Environment {
  @IsInt()
  @Min(0)
  @Max(65535)
  PORT: number = 3000;

  /** Decimal places allowed in a share quantity. */
  @IsInt()
  @Min(0)
  @Max(8)
  QUANTITY_DECIMAL_PLACES: number = 3;

  /** Price in USD used when the partner does not send one. */
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0.01)
  DEFAULT_STOCK_PRICE: number = 100;

  /** Decides which day and time it is for the market. */
  @IsTimeZone()
  MARKET_TIME_ZONE: string = 'America/New_York';

  /** Orders from this time on are executed on the next trading day. */
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'MARKET_CLOSE_TIME must be a time as HH:mm, for example 16:00',
  })
  MARKET_CLOSE_TIME: string = '16:00';

  /** JSON list of partners. No default, so the API can never start open. */
  @IsString()
  @IsNotEmpty({ message: 'PARTNERS is required, see .env.example' })
  PARTNERS: string;

  /** How far a request's timestamp may be from the server's clock. */
  @IsInt()
  @Min(1)
  @Max(3600)
  SIGNATURE_MAX_AGE_SECONDS: number = 300;

  /**
   * Number of proxies in front of the API. With 0, X-Forwarded-For is ignored,
   * because any caller could fake it to get past the IP check.
   */
  @IsInt()
  @Min(0)
  @Max(10)
  TRUSTED_PROXIES: number = 0;

  /** Response times are written at "log", so "warn" and "error" hide them. */
  @IsIn(['error', 'warn', 'log', 'debug'])
  LOG_LEVEL: 'error' | 'warn' | 'log' | 'debug' = 'log';

  /** "json" writes one object per line, for log collection tools. */
  @IsIn(['text', 'json'])
  LOG_FORMAT: 'text' | 'json' = 'text';
}

/** Stops the application at startup if a setting is invalid. */
export function validateEnvironment(raw: Record<string, unknown>): Environment {
  const environment = plainToInstance(Environment, raw, {
    enableImplicitConversion: true,
    exposeDefaultValues: true,
  });
  const errors = validateSync(environment);
  if (errors.length > 0) {
    const details = errors.flatMap((error) =>
      Object.values(error.constraints ?? {}),
    );
    throw new Error(`Invalid configuration: ${details.join('; ')}`);
  }
  return environment;
}
