import { createHash } from 'node:crypto';
import type { CreateOrderDto } from './dto/create-order.dto.js';

/**
 * Identifies what was ordered, to notice an idempotency key that is reused for
 * a different order. Built from the validated fields, so spacing or field
 * order in the JSON does not matter.
 */
export function fingerprintOrder(dto: CreateOrderDto): string {
  const content = [
    dto.type,
    dto.amount,
    dto.portfolio.map(({ symbol, weight, price }) => [
      symbol,
      weight,
      price ?? null,
    ]),
  ];
  return createHash('sha256').update(JSON.stringify(content)).digest('hex');
}
