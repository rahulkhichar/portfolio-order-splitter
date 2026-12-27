import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { OrderType } from '../order-type.enum.js';
import { OrderLine } from './order-line.entity.js';

// Decimals are stored as text because SQLite would turn them into floats.
// The unique index is the final guard against duplicate orders.
@Entity('orders')
@Index(['partnerId', 'idempotencyKey'], { unique: true })
@Index(['partnerId', 'sequence'])
export class Order {
  /** Internal key. Gives history a stable order; never sent to the partner. */
  @PrimaryGeneratedColumn()
  sequence: number;

  @Index({ unique: true })
  @Column('varchar')
  id: string;

  @Column('varchar')
  partnerId: string;

  /** Chosen by the partner. A retry with the same key returns this order. */
  @Column('varchar')
  idempotencyKey: string;

  /** Hash of the request, to notice a key reused for a different order. */
  @Column('varchar')
  fingerprint: string;

  @Column('varchar')
  type: OrderType;

  @Column('varchar')
  amount: string;

  @Column('varchar')
  executionDate: string;

  @Column('datetime')
  createdAt: Date;

  @OneToMany(() => OrderLine, (line) => line.order, { cascade: ['insert'] })
  lines: Relation<OrderLine[]>;
}
