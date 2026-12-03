export type OpSqliteScalar = string | number | boolean | null | ArrayBuffer | ArrayBufferView;

export interface OpSqliteDatabaseLike {
  executeSync(
    query: string,
    params?: OpSqliteScalar[],
  ): { rowsAffected: number; insertId?: number; rows: Record<string, unknown>[] };
  executeRawSync(
    query: string,
    params?: OpSqliteScalar[],
  ): { rowsAffected: number; insertId?: number; rawRows: unknown[][] };
  inTransaction?: () => boolean;
  close(): void;
}
