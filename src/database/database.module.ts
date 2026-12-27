import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WriteQueue } from './write-queue.js';

/**
 * In-memory SQLite (sql.js): data must not survive an application restart,
 * so nothing is written to disk and the schema is rebuilt on every start.
 */
@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'sqljs',
      autoLoadEntities: true,
      synchronize: true,
    }),
  ],
  providers: [WriteQueue],
  exports: [WriteQueue],
})
export class DatabaseModule {}
