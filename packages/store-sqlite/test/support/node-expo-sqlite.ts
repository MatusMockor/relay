import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import type {
  ExpoSqliteBindParams,
  ExpoSqliteBindValue,
  ExpoSqliteExecuteResult,
  ExpoSqliteLike,
  ExpoSqliteStatement,
} from '../../src/expo';

interface ChangesRow {
  readonly changes: number;
  readonly lastInsertRowId: number;
}

const toInput = (value: ExpoSqliteBindValue): SQLInputValue => {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  return value;
};

const toNamed = (params: Record<string, ExpoSqliteBindValue>): Record<string, SQLInputValue> =>
  Object.fromEntries(Object.entries(params).map(([name, value]) => [name, toInput(value)]));

const allRows = (statement: StatementSync, params: ExpoSqliteBindParams): unknown[] =>
  Array.isArray(params) ? statement.all(...params.map(toInput)) : statement.all(toNamed(params));

const readChanges = (changes: StatementSync): ChangesRow => {
  const row = changes.get();
  return {
    changes: Number(row?.changes ?? 0),
    lastInsertRowId: Number(row?.lastInsertRowId ?? 0),
  };
};

const result = (rows: unknown[], changes: ChangesRow): ExpoSqliteExecuteResult<unknown> => ({
  changes: changes.changes,
  lastInsertRowId: changes.lastInsertRowId,
  getAllSync: () => rows,
  getFirstSync: () => rows[0] ?? null,
});

class NodeExpoStatement implements ExpoSqliteStatement {
  constructor(
    private readonly statement: StatementSync,
    private readonly changes: StatementSync,
  ) {}

  executeSync(params: ExpoSqliteBindParams): ExpoSqliteExecuteResult<unknown> {
    return this.execute(params, false);
  }

  executeForRawResultSync(params: ExpoSqliteBindParams): ExpoSqliteExecuteResult<unknown> {
    return this.execute(params, true);
  }

  private execute(params: ExpoSqliteBindParams, arrays: boolean): ExpoSqliteExecuteResult<unknown> {
    this.statement.setReturnArrays(arrays);
    return result(allRows(this.statement, params), readChanges(this.changes));
  }
}

class NodeExpoSqlite implements ExpoSqliteLike {
  private readonly changes: StatementSync;

  constructor(private readonly database: DatabaseSync) {
    this.changes = database.prepare(
      'select changes() as changes, last_insert_rowid() as lastInsertRowId',
    );
  }

  execSync(source: string): void {
    this.database.exec(source);
  }

  prepareSync(source: string): ExpoSqliteStatement {
    return new NodeExpoStatement(this.database.prepare(source), this.changes);
  }

  isInTransactionSync(): boolean {
    return this.database.isTransaction;
  }

  closeSync(): void {
    this.database.close();
  }
}

export const nodeExpoSqlite = (path: string): ExpoSqliteLike =>
  new NodeExpoSqlite(new DatabaseSync(path));
