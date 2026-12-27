import { Injectable } from '@nestjs/common';

/**
 * Runs writes one at a time. sql.js has a single connection, so transactions
 * that overlap would share it, and one rolling back could undo another. With a
 * pooled database such as PostgreSQL this class can be removed.
 */
@Injectable()
export class WriteQueue {
  private last: Promise<unknown> = Promise.resolve();

  run<T>(write: () => Promise<T>): Promise<T> {
    const result = this.last.then(write);
    // A failed write must not block the ones after it.
    this.last = result.catch(() => undefined);
    return result;
  }
}
