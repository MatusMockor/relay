import { describe, expect, it } from 'vitest';
import { LOCAL_USER_ID } from '../../src';
import {
  bundledMigrations,
  createSqliteLocalStore,
  migrateBundled,
  openExpoDatabase,
} from '../../src/expo';
import { plainSnippet } from '../support/expo-test-database';
import { accountId, buildAccount } from '../support/fixtures';
import { nodeExpoSqlite } from '../support/node-expo-sqlite';

describe('createSqliteLocalStore on the expo driver', () => {
  it('writes through the unit of work and reads through the repositories', async () => {
    const database = openExpoDatabase(nodeExpoSqlite(':memory:'));
    migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
    const store = createSqliteLocalStore(database);

    await store.unitOfWork.run((repositories) => repositories.accounts.create(buildAccount()));
    const found = await store.repositories.accounts.findById(LOCAL_USER_ID, accountId('acc-1'));
    const referenced = await store.attachmentReferences.findReferenced([]);
    store.close();

    expect(found?.id).toBe(accountId('acc-1'));
    expect(referenced).toEqual([]);
  });
});
