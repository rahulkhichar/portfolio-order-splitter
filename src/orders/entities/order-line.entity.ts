import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Order } from './order.entity.js';

@Entity('order_lines')
export class OrderLine {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @ManyToOne(() => Order, (order) => order.lines, { nullable: false })
  order: Relation<Order>;

  @Column('varchar')
  symbol: string;

  @Column('varchar')
  weight: string;

  @Column('varchar')
  amount: string;

  @Column('varchar')
  price: string;

  @Column('varchar')
  quantity: string;
}
