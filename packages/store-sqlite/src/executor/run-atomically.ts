import type { SqliteDatabase } from '../database/sqlite-database';
import type { SqliteOperation } from './sqlite-executor';
import { translateSqliteError } from './translate-sqlite-error';

export const runDirect = <Result>(
  database: SqliteDatabase,
  operation: SqliteOperation<Result>,
): Result => {
  try {
    return operation(database.db);
  } catch (error) {
    throw translateSqliteError(error);
  }
};

export const runDirectNow = <Result>(
  database: SqliteDatabase,
  operation: SqliteOperation<Result>,
): Promise<Result> =>
  new Promise((resolve) => {
    resolve(runDirect(database, operation));
  });

export const runAtomically = <Result>(
  database: SqliteDatabase,
  operation: SqliteOperation<Result>,
): Result => {
  try {
    return database.client.atomically(() => operation(database.db));
  } catch (error) {
    throw translateSqliteError(error);
  }
};

export const runAtomicallyNow = <Result>(
  database: SqliteDatabase,
  operation: SqliteOperation<Result>,
): Promise<Result> =>
  new Promise((resolve) => {
    resolve(runAtomically(database, operation));
  });
