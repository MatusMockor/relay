import type { SqliteDatabase } from '../database/sqlite-database';
import { runAtomically, runDirect } from './run-atomically';
import { readInOpenTransaction, runInOpenTransaction } from './run-in-open-transaction';
import type { SqliteExecutor, SqliteOperation } from './sqlite-executor';

export class QueuedExecutor implements SqliteExecutor {
  constructor(private readonly database: SqliteDatabase) {}

  execute<Result>(operation: SqliteOperation<Result>): Promise<Result> {
    if (this.database.transactions.current() !== null) {
      return runInOpenTransaction(this.database, operation);
    }
    return this.database.queue.enqueue(() => runAtomically(this.database, operation), 'operation');
  }

  read<Result>(operation: SqliteOperation<Result>): Promise<Result> {
    if (this.database.transactions.current() !== null) {
      return readInOpenTransaction(this.database, operation);
    }
    return this.database.queue.enqueue(() => runDirect(this.database, operation), 'operation');
  }
}
