import { createSqliteRepositories, type SnippetBuilder, SqliteUnitOfWork } from '../../src';
import { bundledMigrations, migrateBundled, openExpoDatabase } from '../../src/expo';
import { nodeExpoSqlite } from './node-expo-sqlite';
import type { ScopeStore } from './unit-of-work-scope-cases';

export const plainSnippet: SnippetBuilder = (text, html) => text ?? html ?? '';

export const createExpoTestStore = (path = ':memory:'): ScopeStore => {
  const database = openExpoDatabase(nodeExpoSqlite(path));
  migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
  return {
    database,
    repositories: createSqliteRepositories(database),
    unitOfWork: new SqliteUnitOfWork(database),
  };
};
