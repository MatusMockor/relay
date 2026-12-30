import { describe, expect, it } from 'vitest';
import { LOCAL_USER_ID } from '../../src';
import {
  bundledMigrations,
  createSqliteLocalStore,
  migrateBundled,
  openExpoDatabase,
} from '../../src/expo';
import { plainSnippet } from '../support/expo-test-database';
import { buildMessage, CONNECTION, seedDirectory, storeMessages } from '../support/chat-fixtures';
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

  it('stores and searches chat messages next to the mail repositories', async () => {
    const database = openExpoDatabase(nodeExpoSqlite(':memory:'));
    migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
    const store = createSqliteLocalStore(database);
    const message = buildMessage(1, { text: 'Žltý kôň' });

    await seedDirectory(store.chat);
    await storeMessages(store.chat, [message]);
    const found = await store.chat.messages.search({
      text: 'zlty kon',
      connectionIds: [CONNECTION],
      conversationId: null,
      limit: 5,
    });
    const pruned = await store.chat.messages.prune('2027-01-01T00:00:00.000Z');
    store.close();

    expect(found).toEqual([message]);
    expect(pruned).toBe(1);
    expect(Object.keys(store.repositories)).not.toContain('chat');
  });
});
