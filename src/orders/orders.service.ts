import { randomUUID } from 'node:crypto';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Environment } from '../config/environment.js';
import { WriteQueue } from '../database/write-queue.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ListOrdersDto } from './dto/list-orders.dto.js';
import {
  OrderListResponse,
  OrderResponse,
  toOrderResponse,
} from './dto/order-response.dto.js';
import { Order } from './entities/order.entity.js';
import { getExecutionDate } from './execution-date.js';
import { fingerprintOrder } from './order-fingerprint.js';
import { InvalidOrderError, SplitLine, splitOrder } from './order-splitter.js';

export interface CreateOrderResult {
  order: OrderResponse;
  /** True when the order already existed and nothing new was saved. */
  replayed: boolean;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly writes: WriteQueue,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  /** Creates the order, or returns the one already saved under this key. */
  create(
    partnerId: string,
    idempotencyKey: string,
    dto: CreateOrderDto,
  ): Promise<CreateOrderResult> {
    const fingerprint = fingerprintOrder(dto);
    const findReplay = () =>
      this.findReplay(partnerId, idempotencyKey, fingerprint);

    return this.writes.run(async () => {
      const replay = await findReplay();
      if (replay) {
        return replay;
      }

      const order = this.build(partnerId, idempotencyKey, fingerprint, dto);
      try {
        await this.orders.save(order);
      } catch (error) {
        // Another instance may have saved the same key since the check above.
        const winner = await findReplay();
        if (winner) {
          return winner;
        }
        throw error;
      }
      this.logger.log(
        `Order ${order.id} created: ${order.type}, stocks: ${order.lines.length}, key ${idempotencyKey}`,
      );
      return { order: toOrderResponse(order), replayed: false };
    });
  }

  async findAll(
    partnerId: string,
    { limit, offset }: ListOrdersDto,
  ): Promise<OrderListResponse> {
    const [orders, total] = await this.orders.findAndCount({
      where: { partnerId },
      relations: { lines: true },
      order: { sequence: 'DESC' },
      take: limit,
      skip: offset,
    });
    return { data: orders.map(toOrderResponse), total, limit, offset };
  }

  async findOne(partnerId: string, id: string): Promise<OrderResponse> {
    const order = await this.orders.findOne({
      where: { id, partnerId },
      relations: { lines: true },
    });
    if (!order) {
      throw new NotFoundException(`Order ${id} not found`);
    }
    return toOrderResponse(order);
  }

  private async findReplay(
    partnerId: string,
    idempotencyKey: string,
    fingerprint: string,
  ): Promise<CreateOrderResult | undefined> {
    const order = await this.orders.findOne({
      where: { partnerId, idempotencyKey },
      relations: { lines: true },
    });
    if (!order) {
      return undefined;
    }
    if (order.fingerprint !== fingerprint) {
      this.logger.warn(`Key ${idempotencyKey} reused for a different order`);
      throw new UnprocessableEntityException(
        'This Idempotency-Key was already used for a different order',
      );
    }
    this.logger.log(`Order ${order.id} replayed, key ${idempotencyKey}`);
    return { order: toOrderResponse(order), replayed: true };
  }

  private build(
    partnerId: string,
    idempotencyKey: string,
    fingerprint: string,
    dto: CreateOrderDto,
  ): Order {
    const now = new Date();
    return this.orders.create({
      id: randomUUID(),
      partnerId,
      idempotencyKey,
      fingerprint,
      type: dto.type,
      amount: dto.amount.toString(),
      executionDate: getExecutionDate(now, {
        timeZone: this.config.get('MARKET_TIME_ZONE', { infer: true }),
        closeTime: this.config.get('MARKET_CLOSE_TIME', { infer: true }),
      }),
      createdAt: now,
      lines: this.split(dto).map((line) => ({
        symbol: line.symbol,
        weight: line.weight.toFixed(),
        amount: line.amount.toFixed(),
        price: line.price.toFixed(),
        quantity: line.quantity.toFixed(),
      })),
    });
  }

  private split(dto: CreateOrderDto): SplitLine[] {
    try {
      return splitOrder(dto.portfolio, dto.amount, {
        defaultPrice: this.config.get('DEFAULT_STOCK_PRICE', { infer: true }),
        quantityDecimalPlaces: this.config.get('QUANTITY_DECIMAL_PLACES', {
          infer: true,
        }),
      });
    } catch (error) {
      if (error instanceof InvalidOrderError) {
        this.logger.warn(`Order rejected: ${error.message}`);
        throw new UnprocessableEntityException(error.message);
      }
      throw error;
    }
  }
}
