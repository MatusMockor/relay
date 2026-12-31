import { AccountIdSchema } from '@relay/shared/domain';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createSqliteChatRepositories,
  createSqliteRepositories,
  LOCAL_USER_ID,
  migrate,
  type NodeSqliteDatabase,
  openDatabase,
} from '../src';
import { bundledMigrations, migrateBundled } from '../src/expo';
import {
  buildConnection,
  buildMessage,
  CONNECTION,
  countRows,
  GENERAL,
  seedDirectory,
  storeMessages,
  tsAt,
} from './support/chat-fixtures';
import { insertLegacyChatMessage, seedLegacyChat } from './support/legacy-chat';
import { plainSnippet } from './support/expo-test-database';
import { buildMailbox } from './support/fixtures';
import { insertLegacyAccount } from './support/legacy-account';
import { insertLegacyMailbox } from './support/legacy-mailbox';
import { insertLegacyMessage } from './support/legacy-message';
import { writeMigrationsBefore } from './support/partial-migrations';
import { createTempDirectory, tempDatabasePath, type TempDirectory } from './support/test-database';

const UPGRADES: readonly (readonly [string, (database: NodeSqliteDatabase) => void])[] = [
  [
    'folder',
    (database) => {
      migrate(database);
    },
  ],
  [
    'bundled',
    (database) => {
      migrateBundled(database, { migrations: bundledMigrations, snippetBuilder: plainSnippet });
    },
  ],
];

const chatObjects = (database: NodeSqliteDatabase): string[] =>
  database.sqlite
    .prepare<[], { name: string }>("select name from sqlite_master where name like 'chat_%'")
    .all()
    .map(({ name }) => name);

const appliedMigrations = (database: NodeSqliteDatabase): number =>
  database.sqlite.prepare('select id from __drizzle_migrations').all().length;

const mailHits = (database: NodeSqliteDatabase): number =>
  database.sqlite.prepare("select rowid from messages_fts where messages_fts match 'vianoce'").all()
    .length;

describe('chat migrations', () => {
  const directories: TempDirectory[] = [];

  afterEach(() => {
    directories.splice(0).forEach((directory) => {
      directory.remove();
    });
  });

  it.each(UPGRADES)('upgrades a database at 0043 with the %s migrations', async (_, upgrade) => {
    const directory = createTempDirectory();
    directories.push(directory);
    const path = tempDatabasePath(directory);
    const old = openDatabase(path);
    migrate(old, { migrationsFolder: writeMigrationsBefore('0044_chat', directory.path) });
    const account = insertLegacyAccount(old, { id: AccountIdSchema.parse('acc-old') });
    const mailbox = buildMailbox({ accountId: account.id });
    insertLegacyMailbox(old, mailbox);
    insertLegacyMessage(old, {
      id: 'msg-old',
      userId: account.userId,
      mailbox,
      uid: 1,
      textBody: 'Vianoce',
    });
    expect(appliedMigrations(old)).toBe(44);
    expect(chatObjects(old)).toEqual([]);
    old.close();

    const database = openDatabase(path);
    upgrade(database);
    const chat = createSqliteChatRepositories(database);
    await seedDirectory(chat);
    await storeMessages(chat, [buildMessage(1, { text: 'Vianočný večierok' })]);

    expect(appliedMigrations(database)).toBe(bundledMigrations.journal.entries.length);
    expect(
      await createSqliteRepositories(database).accounts.findById(LOCAL_USER_ID, account.id),
    ).toMatchObject({ id: account.id });
    expect(mailHits(database)).toBe(1);
    expect(
      await chat.messages.search({
        text: 'vianocny',
        connectionIds: [CONNECTION],
        conversationId: null,
        limit: 5,
      }),
    ).toEqual([buildMessage(1, { text: 'Vianočný večierok' })]);
    expect(database.sqlite.pragma('foreign_key_check')).toEqual([]);
    database.close();
  });

  it.each(UPGRADES)(
    'indexes messages stored at 0044 with the %s migrations',
    async (_, upgrade) => {
      const directory = createTempDirectory();
      directories.push(directory);
      const path = tempDatabasePath(directory);
      const old = openDatabase(path);
      migrate(old, { migrationsFolder: writeMigrationsBefore('0045_chat_fts', directory.path) });
      await seedLegacyChat(old);
      const kept = buildMessage(1, { text: 'Vianočný večierok' });
      const edited = buildMessage(2, { text: 'Pôvodné znenie' });
      const removed = buildMessage(3, { text: 'Dočasný odkaz' });
      [kept, edited, removed].forEach((message) => {
        insertLegacyChatMessage(old, message);
      });
      old.close();

      const database = openDatabase(path);
      upgrade(database);
      const chat = createSqliteChatRepositories(database);
      const find = (text: string) =>
        chat.messages.search({ text, connectionIds: [CONNECTION], conversationId: null, limit: 5 });

      expect(await find('vianocny')).toEqual([kept]);
      expect(await find('bob')).toHaveLength(3);
      await storeMessages(chat, [{ ...edited, text: 'Opravené znenie' }]);
      await chat.messages.delete(removed.id);
      expect(await find('povodne')).toEqual([]);
      expect(await find('opravene')).toHaveLength(1);
      expect(await find('docasny')).toEqual([]);
      expect(countRows(database, 'chat_messages_fts')).toBe(2);
      database.close();
    },
  );

  it.each(UPGRADES)(
    'tracks replies only since the upgrade from 0045 with the %s migrations',
    async (_, upgrade) => {
      const directory = createTempDirectory();
      directories.push(directory);
      const path = tempDatabasePath(directory);
      const old = openDatabase(path);
      const before = '0046_chat_awaiting_replies';
      migrate(old, { migrationsFolder: writeMigrationsBefore(before, directory.path) });
      await seedLegacyChat(old);
      insertLegacyChatMessage(old, buildMessage(1, { isOwn: true }));
      insertLegacyChatMessage(old, buildMessage(2, { threadTs: tsAt(1), mentionsSelf: true }));
      old.close();

      const upgradedAt = Date.now();
      const database = openDatabase(path);
      upgrade(database);
      const { connections, messages, threadReads } = createSqliteChatRepositories(database);
      const since = Date.parse((await threadReads.trackedSince(GENERAL)) ?? '');

      expect(countRows(database, 'chat_thread_reads')).toBe(0);
      expect(since).toBeGreaterThanOrEqual(upgradedAt);
      expect(since).toBeLessThanOrEqual(Date.now());
      await connections.save(buildConnection());
      expect(Date.parse((await threadReads.trackedSince(GENERAL)) ?? '')).toBe(since);
      expect(await messages.awaitingReplies(10)).toEqual([]);
      expect(await messages.thread(GENERAL, tsAt(1))).toEqual([
        buildMessage(1, { isOwn: true }),
        buildMessage(2, { threadTs: tsAt(1), mentionsSelf: true }),
      ]);
      database.close();
    },
  );
});
