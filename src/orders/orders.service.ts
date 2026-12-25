import { randomUUID } from 'node:crypto';
import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Environment } from '../config/environment.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ListOrdersDto } from './dto/list-orders.dto.js';
import {
  OrderListResponse,
  OrderResponse,
  toOrderResponse,
} from './dto/order-response.dto.js';
import { Order } from './entities/order.entity.js';
import { getExecutionDate } from './execution-date.js';
import { InvalidOrderError, SplitLine, splitOrder } from './order-splitter.js';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async create(dto: CreateOrderDto): Promise<OrderResponse> {
    const now = new Date();
    const lines = this.split(dto);

    const order = await this.orders.save(
      this.orders.create({
        id: randomUUID(),
        type: dto.type,
        amount: dto.amount.toString(),
        executionDate: getExecutionDate(
          now,
          this.config.get('MARKET_TIME_ZONE', { infer: true }),
        ),
        createdAt: now,
        lines: lines.map((line) => ({
          symbol: line.symbol,
          weight: line.weight.toFixed(),
          amount: line.amount.toFixed(),
          price: line.price.toFixed(),
          quantity: line.quantity.toFixed(),
        })),
      }),
    );
    return toOrderResponse(order);
  }

  async findAll({ limit, offset }: ListOrdersDto): Promise<OrderListResponse> {
    const [orders, total] = await this.orders.findAndCount({
      relations: { lines: true },
      order: { sequence: 'DESC' },
      take: limit,
      skip: offset,
    });
    return { data: orders.map(toOrderResponse), total, limit, offset };
  }

  async findOne(id: string): Promise<OrderResponse> {
    const order = await this.orders.findOne({
      where: { id },
      relations: { lines: true },
    });
    if (!order) {
      throw new NotFoundException(`Order ${id} not found`);
    }
    return toOrderResponse(order);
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
        throw new UnprocessableEntityException(error.message);
      }
      throw error;
    }
  }
}
