import type Database from 'better-sqlite3';
import type { SqliteClient } from './sqlite-client';

export class BetterSqliteClient implements SqliteClient {
  constructor(private readonly sqlite: Database.Database) {}

  get inTransaction(): boolean {
    return this.sqlite.inTransaction;
  }

  exec(sql: string): void {
    this.sqlite.exec(sql);
  }

  atomically<Result>(work: () => Result): Result {
    return this.sqlite.transaction(work)();
  }

  close(): void {
    this.sqlite.close();
  }
}
