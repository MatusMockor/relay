import type {
  ExpoSqliteBindParams,
  ExpoSqliteExecuteResult,
  ExpoSqliteLike,
  ExpoSqliteStatement,
} from '../expo/expo-sqlite-like';
import { bindParams } from './op-sqlite-bind';
import type { OpSqliteDatabaseLike } from './op-sqlite-database-like';

type TransactionAwareDatabase = OpSqliteDatabaseLike & { inTransaction: () => boolean };

interface OpSqliteChanges {
  readonly rowsAffected: number;
  readonly insertId?: number;
}

const readCell = (value: unknown): unknown =>
  value instanceof ArrayBuffer ? new Uint8Array(value) : value;

const readRow = (row: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(row).map(([column, value]) => [column, readCell(value)]));

const readRawRow = (row: unknown[]): unknown[] => row.map(readCell);

const executeResult = (
  changes: OpSqliteChanges,
  rows: unknown[],
): ExpoSqliteExecuteResult<unknown> => ({
  changes: changes.rowsAffected,
  lastInsertRowId: changes.insertId ?? 0,
  getAllSync: () => rows,
  getFirstSync: () => rows[0] ?? null,
});

const reportsTransactions = (db: OpSqliteDatabaseLike): db is TransactionAwareDatabase =>
  typeof db.inTransaction === 'function';

class OpSqliteStatement implements ExpoSqliteStatement {
  constructor(
    private readonly db: OpSqliteDatabaseLike,
    private readonly source: string,
  ) {}

  executeSync(params: ExpoSqliteBindParams): ExpoSqliteExecuteResult<unknown> {
    const result = this.db.executeSync(this.source, bindParams(params));
    return executeResult(result, result.rows.map(readRow));
  }

  executeForRawResultSync(params: ExpoSqliteBindParams): ExpoSqliteExecuteResult<unknown> {
    const result = this.db.executeRawSync(this.source, bindParams(params));
    return executeResult(result, result.rawRows.map(readRawRow));
  }
}

class OpSqliteExpoDatabase implements ExpoSqliteLike {
  constructor(private readonly db: TransactionAwareDatabase) {}

  execSync(source: string): void {
    this.db.executeSync(source);
  }

  prepareSync(source: string): ExpoSqliteStatement {
    return new OpSqliteStatement(this.db, source);
  }

  isInTransactionSync(): boolean {
    return this.db.inTransaction();
  }

  closeSync(): void {
    this.db.close();
  }
}

export const opSqliteAsExpo = (db: OpSqliteDatabaseLike): ExpoSqliteLike => {
  if (!reportsTransactions(db)) {
    throw new TypeError('The op-sqlite database does not report its transaction state');
  }
  return new OpSqliteExpoDatabase(db);
};
