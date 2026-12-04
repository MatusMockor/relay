import type { QueueStall, SqliteDatabase } from '@relay/store-sqlite/expo';
import { openOpSqliteDatabase } from '@relay/store-sqlite/op-sqlite';
import { readOpSqliteProxy } from './op-sqlite-proxy';

export const RELAY_DATABASE_NAME = 'relay.sqlite';

export const openWorkerDatabase = (onQueueStall: (stall: QueueStall) => void): SqliteDatabase => {
  const proxy = readOpSqliteProxy();
  if (proxy === null) {
    throw new Error('op-sqlite is not installed on the core runtime');
  }
  return openOpSqliteDatabase(proxy.open({ name: RELAY_DATABASE_NAME }), { onQueueStall });
};
