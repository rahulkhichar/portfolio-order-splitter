import { Order } from '../entities/order.entity.js';
import { OrderType } from '../order-type.enum.js';

export interface OrderLineResponse {
  symbol: string;
  weight: number;
  amount: number;
  price: number;
  quantity: number;
}

export interface OrderResponse {
  id: string;
  type: OrderType;
  amount: number;
  executionDate: string;
  createdAt: string;
  lines: OrderLineResponse[];
}

export interface OrderListResponse {
  data: OrderResponse[];
  total: number;
  limit: number;
  offset: number;
}

export function toOrderResponse(order: Order): OrderResponse {
  // Sorted here, not in the query: ordering by a joined column makes TypeORM
  // apply the page limit to order lines instead of orders.
  const lines = [...order.lines].sort((a, b) => a.id - b.id);
  return {
    id: order.id,
    type: order.type,
    amount: Number(order.amount),
    executionDate: order.executionDate,
    createdAt: order.createdAt.toISOString(),
    lines: lines.map((line) => ({
      symbol: line.symbol,
      weight: Number(line.weight),
      amount: Number(line.amount),
      price: Number(line.price),
      quantity: Number(line.quantity),
    })),
  };
}
