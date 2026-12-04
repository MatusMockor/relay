declare module 'expo-sqlite' {
  import type {
    ExpoSqliteBindParams,
    ExpoSqliteLike,
    ExpoSqliteStatement,
  } from '@relay/store-sqlite/expo';

  export type SQLiteDatabase = ExpoSqliteLike;
  export type SQLiteStatement = ExpoSqliteStatement;
  export type SQLiteBindParams = ExpoSqliteBindParams;
  export interface SQLiteRunResult {
    readonly lastInsertRowId: number;
    readonly changes: number;
  }
}
