import { OPSQLite } from '@op-engineering/op-sqlite';
import type { QueueStall, SqliteDatabase } from '@relay/store-sqlite/expo';
import { openOpSqliteDatabase } from '@relay/store-sqlite/op-sqlite';
import { RELAY_DATABASE_NAME } from './open-worker-database';
import { toOpSqliteProxy } from './op-sqlite-proxy';

export const openInProcessDatabase = (
  onQueueStall: (stall: QueueStall) => void,
): SqliteDatabase => {
  const proxy = toOpSqliteProxy(OPSQLite);
  if (proxy === null) {
    throw new Error('op-sqlite is not installed on the React Native runtime');
  }
  return openOpSqliteDatabase(proxy.open({ name: RELAY_DATABASE_NAME }), { onQueueStall });
};
