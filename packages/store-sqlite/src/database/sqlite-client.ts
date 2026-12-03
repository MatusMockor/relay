export interface SqliteClient {
  exec(sql: string): void;
  readonly inTransaction: boolean;
  atomically<Result>(work: () => Result): Result;
  close(): void;
}
