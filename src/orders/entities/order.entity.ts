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
@Entity('orders')
export class Order {
  /** Internal key. Gives history a stable order; never sent to the partner. */
  @PrimaryGeneratedColumn()
  sequence: number;

  @Index({ unique: true })
  @Column('varchar')
  id: string;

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
