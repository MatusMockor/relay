export type ExpoSqliteBindValue = string | number | null | boolean | Uint8Array;

export type ExpoSqliteBindParams = Record<string, ExpoSqliteBindValue> | ExpoSqliteBindValue[];

export interface ExpoSqliteExecuteResult<Row> {
  readonly lastInsertRowId: number;
  readonly changes: number;
  getAllSync(): Row[];
  getFirstSync(): Row | null;
}

export interface ExpoSqliteStatement {
  executeSync(params: ExpoSqliteBindParams): ExpoSqliteExecuteResult<unknown>;
  executeForRawResultSync(params: ExpoSqliteBindParams): ExpoSqliteExecuteResult<unknown>;
}

export interface ExpoSqliteLike {
  execSync(source: string): void;
  prepareSync(source: string): ExpoSqliteStatement;
  isInTransactionSync(): boolean;
  closeSync(): void;
}
