import { isIP } from 'node:net';
import { plainToInstance } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  registerDecorator,
  validateSync,
} from 'class-validator';

export class Partner {
  @Matches(/^[a-z0-9][a-z0-9-]{1,49}$/)
  id: string;

  /** Says who is calling. Sent with every request. */
  @IsString()
  @MinLength(16)
  apiKey: string;

  /** Proves who is calling. Used to sign requests and never sent. */
  @IsString()
  @MinLength(32)
  secret: string;

  /** Addresses or CIDR ranges. Any address may call when it is missing. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsIpRange()
  allowedIps?: string[] | null;
}

/**
 * Reads the partner list from its JSON setting. Error messages name the field
 * but never repeat a value, because startup errors end up in logs.
 */
export function parsePartners(json: string): Partner[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('Invalid PARTNERS: it is not valid JSON');
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('Invalid PARTNERS: it must be a list with a partner');
  }

  const partners = raw.map((entry: unknown, index) => {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      throw new Error(`Invalid PARTNERS: entry ${index} is not an object`);
    }
    const partner = plainToInstance(Partner, entry);
    // Unknown fields are rejected, so a typo in "allowedIps" cannot silently
    // switch the IP check off.
    const errors = validateSync(partner, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    if (errors.length > 0) {
      const details = errors.flatMap((error) =>
        Object.values(error.constraints ?? {}),
      );
      throw new Error(
        `Invalid PARTNERS: entry ${index}: ${details.join('; ')}`,
      );
    }
    return partner;
  });

  assertUnique(partners, 'id');
  assertUnique(partners, 'apiKey');
  return partners;
}

function assertUnique(partners: Partner[], field: 'id' | 'apiKey'): void {
  if (new Set(partners.map((p) => p[field])).size !== partners.length) {
    throw new Error(`Invalid PARTNERS: two partners have the same ${field}`);
  }
}

function IsIpRange(): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'isIpRange',
      target: target.constructor,
      propertyName: propertyName as string,
      options: {
        each: true,
        message: 'each allowedIps value must be an IP address or CIDR range',
      },
      validator: { validate: isIpRange },
    });
}

function isIpRange(value: unknown): boolean {
  if (typeof value !== 'string') {
    return false;
  }
  const [address, prefix, ...rest] = value.split('/');
  const version = isIP(address);
  if (version === 0 || rest.length > 0) {
    return false;
  }
  return (
    prefix === undefined ||
    (/^\d{1,3}$/.test(prefix) && Number(prefix) <= (version === 4 ? 32 : 128))
  );
}
