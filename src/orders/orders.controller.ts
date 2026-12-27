import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { PartnerId } from '../auth/partner-id.decorator.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { ListOrdersDto } from './dto/list-orders.dto.js';
import type {
  OrderListResponse,
  OrderResponse,
} from './dto/order-response.dto.js';
import { IdempotencyKey } from './idempotency-key.decorator.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  async create(
    @PartnerId() partnerId: string,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: CreateOrderDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<OrderResponse> {
    const { order, replayed } = await this.ordersService.create(
      partnerId,
      idempotencyKey,
      dto,
    );
    if (replayed) {
      response.setHeader('Idempotent-Replayed', 'true');
    }
    return order;
  }

  @Get()
  findAll(
    @PartnerId() partnerId: string,
    @Query() query: ListOrdersDto,
  ): Promise<OrderListResponse> {
    return this.ordersService.findAll(partnerId, query);
  }

  @Get(':id')
  findOne(
    @PartnerId() partnerId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderResponse> {
    return this.ordersService.findOne(partnerId, id);
  }
}
