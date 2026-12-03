import type { SqliteClient } from '../database/sqlite-client';
import type { ExpoSqliteLike } from './expo-sqlite-like';

interface AtomicBoundary {
  readonly begin: string;
  readonly commit: string;
  readonly rollback: readonly string[];
}

const TRANSACTION: AtomicBoundary = { begin: 'BEGIN', commit: 'COMMIT', rollback: ['ROLLBACK'] };

const SAVEPOINT: AtomicBoundary = {
  begin: 'SAVEPOINT relay_atomically',
  commit: 'RELEASE relay_atomically',
  rollback: ['ROLLBACK TO relay_atomically', 'RELEASE relay_atomically'],
};

const isThenable = (value: unknown): boolean =>
  (typeof value === 'object' || typeof value === 'function') &&
  value !== null &&
  'then' in value &&
  typeof value.then === 'function';

export class ExpoSqliteClient implements SqliteClient {
  constructor(private readonly sqlite: ExpoSqliteLike) {}

  get inTransaction(): boolean {
    return this.sqlite.isInTransactionSync();
  }

  exec(sql: string): void {
    this.sqlite.execSync(sql);
  }

  atomically<Result>(work: () => Result): Result {
    const boundary = this.inTransaction ? SAVEPOINT : TRANSACTION;
    this.exec(boundary.begin);
    try {
      const result = work();
      if (isThenable(result)) {
        throw new TypeError('Transaction function cannot return a promise');
      }
      this.exec(boundary.commit);
      return result;
    } catch (error) {
      this.rollback(boundary);
      throw error;
    }
  }

  close(): void {
    this.sqlite.closeSync();
  }

  private rollback(boundary: AtomicBoundary): void {
    if (!this.inTransaction) {
      return;
    }
    boundary.rollback.forEach((statement) => {
      this.exec(statement);
    });
  }
}
