import type { EngineServices, Repositories } from '@relay/engine';
import type { LocalCore, MailAdapters } from '@relay/local-runtime';
import {
  createSqliteLocalStore,
  migrate,
  type NodeSqliteDatabase,
  openDatabase,
  type SqliteLocalStore,
} from '@relay/store-sqlite';
import { buildSnippet } from '@relay/mail-core';
import type { LocalPaths } from './local-paths';

export interface LocalEngine {
  readonly services: EngineServices;
  readonly repositories: Repositories;
  readonly mail: MailAdapters;
  readonly database: NodeSqliteDatabase;
  close(): void;
}

export interface LocalDatabase {
  readonly database: NodeSqliteDatabase;
  readonly store: SqliteLocalStore;
}

export const openLocalDatabase = (paths: LocalPaths): LocalDatabase => {
  const database = openDatabase(paths.database);
  migrate(database, {
    migrationsFolder: paths.migrations,
    snippetBuilder: buildSnippet,
  });
  return { database, store: createSqliteLocalStore(database) };
};

export const createLocalEngine = (
  local: LocalDatabase,
  core: Pick<LocalCore, 'services' | 'repositories' | 'mail'>,
): LocalEngine => ({
  services: core.services,
  repositories: core.repositories,
  mail: core.mail,
  database: local.database,
  close: () => {
    local.store.close();
  },
});
