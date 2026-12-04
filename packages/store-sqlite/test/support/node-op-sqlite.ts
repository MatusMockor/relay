import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import type { OpSqliteDatabaseLike, OpSqliteScalar } from '../../src/op-sqlite';

interface ChangesRow {
  readonly rowsAffected: number;
  readonly insertId?: number;
}

const toInput = (value: OpSqliteScalar): SQLInputValue => {
  if (typeof value === 'boolean') {
    return value ? 1 : 0;
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  return value;
};

const toOutput = (value: unknown): unknown => {
  if (value instanceof Uint8Array) {
    return new Uint8Array(value).buffer;
  }
  return value;
};

const toObjectRow = (row: unknown): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(typeof row === 'object' && row !== null ? row : {}).map(([column, value]) => [
      column,
      toOutput(value),
    ]),
  );

const toRawRow = (row: unknown): unknown[] => (Array.isArray(row) ? row.map(toOutput) : []);

class NodeOpSqlite implements OpSqliteDatabaseLike {
  private readonly changes: StatementSync;

  constructor(private readonly database: DatabaseSync) {
    this.changes = database.prepare(
      'select changes() as rowsAffected, last_insert_rowid() as insertId',
    );
  }

  executeSync(query: string, params: OpSqliteScalar[] = []) {
    const rows = this.run(query, params, false).map(toObjectRow);
    return { ...this.readChanges(), rows };
  }

  executeRawSync(query: string, params: OpSqliteScalar[] = []) {
    const rawRows = this.run(query, params, true).map(toRawRow);
    return { ...this.readChanges(), rawRows };
  }

  inTransaction(): boolean {
    return this.database.isTransaction;
  }

  close(): void {
    this.database.close();
  }

  private run(query: string, params: OpSqliteScalar[], arrays: boolean): unknown[] {
    const statement = this.database.prepare(query);
    if (params.length === 0 && statement.columns().length === 0) {
      this.database.exec(query);
      return [];
    }
    statement.setReturnArrays(arrays);
    return statement.all(...params.map(toInput));
  }

  private readChanges(): ChangesRow {
    const row = this.changes.get();
    const rowsAffected = Number(row?.rowsAffected ?? 0);
    if (rowsAffected === 0) {
      return { rowsAffected };
    }
    return { rowsAffected, insertId: Number(row?.insertId ?? 0) };
  }
}

export const nodeOpSqlite = (path: string): OpSqliteDatabaseLike =>
  new NodeOpSqlite(new DatabaseSync(path));
