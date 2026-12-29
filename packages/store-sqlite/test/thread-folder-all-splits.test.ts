import type { ThreadFolderQuery } from '@relay/engine';
import { type Split, SplitIdSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_USER_ID } from '../src';
import { accountId } from './support/fixtures';
import { addThread, folderIds, folderQuery } from './support/folder-scenario';
import { seedAccount, type SeededAccount } from './support/seed';
import { createTestStore, type TestStore } from './support/test-database';

const NEWS = SplitIdSchema.parse('spl-news');
const JIRA = SplitIdSchema.parse('spl-jira');
const SOFT = SplitIdSchema.parse('spl-soft');

const TIED = '2026-11-10T10:00:00.000Z';

const split = (id: Split['id'], order: number, exclusive: boolean): Split => ({
  id,
  userId: LOCAL_USER_ID,
  accountId: null,
  name: id,
  order,
  exclusive,
  hideTasks: false,
  match: 'any',
  exceptions: [],
  rules: [{ type: 'fromDomain', domain: 'news.sk' }],
});

const pagesOf = async (
  store: TestStore,
  query: Partial<ThreadFolderQuery>,
): Promise<readonly string[]> => {
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page = await store.repositories.threads.queryFolder(
      LOCAL_USER_ID,
      folderQuery({ ...query, cursor }),
    );
    seen.push(...page.items.map((thread) => thread.id));
    cursor = page.nextCursor;
  } while (cursor !== null);
  return seen;
};

describe('SqliteThreadRepository.queryFolder with every split', () => {
  let store: TestStore;
  let work: SeededAccount;
  let home: SeededAccount;

  beforeEach(async () => {
    store = createTestStore();
    work = await seedAccount(store.repositories);
    home = await seedAccount(store.repositories, {
      id: accountId('acc-home'),
      email: 'home@example.com',
    });
    await store.repositories.splits.replaceAll(LOCAL_USER_ID, [
      split(NEWS, 0, true),
      split(JIRA, 1, true),
      split(SOFT, 2, false),
    ]);
    await addThread(store, work, 't-1-main', { lastMessageAt: TIED, unread: true });
    await addThread(store, work, 't-2-news', {
      lastMessageAt: TIED,
      splitIds: [NEWS],
      unread: true,
    });
    await addThread(store, work, 't-3-both', {
      lastMessageAt: TIED,
      splitIds: [NEWS, JIRA],
      unread: false,
    });
    await addThread(store, home, 't-4-soft', {
      lastMessageAt: TIED,
      splitIds: [SOFT],
      unread: false,
    });
    await addThread(store, home, 't-5-home', {
      lastMessageAt: '2026-11-11T10:00:00.000Z',
      splitIds: [JIRA],
      unread: true,
    });
    await addThread(store, work, 't-6-done', { splitIds: [NEWS], state: 'done', markedDone: true });
    await addThread(store, work, 't-7-trash', { splitIds: [NEWS], state: 'trash' });
  });

  afterEach(() => {
    store.database.close();
  });

  it('lists inbox threads of exclusive splits only when asked', async () => {
    expect(await folderIds(store, { allSplits: true })).toEqual([
      't-5-home',
      't-4-soft',
      't-3-both',
      't-2-news',
      't-1-main',
    ]);
    expect(await folderIds(store, {})).toEqual(['t-4-soft', 't-1-main']);
    expect(await folderIds(store, { allSplits: false })).toEqual(['t-4-soft', 't-1-main']);
  });

  it('walks every page once when threads share a time and several splits', async () => {
    const whole = await folderIds(store, { allSplits: true });

    expect(await pagesOf(store, { allSplits: true, limit: 1 })).toEqual(whole);
    expect(await pagesOf(store, { allSplits: true, limit: 2 })).toEqual(whole);
  });

  it('combines with the account and unread filters', async () => {
    expect(await folderIds(store, { allSplits: true, accountId: home.account.id })).toEqual([
      't-5-home',
      't-4-soft',
    ]);
    expect(await folderIds(store, { allSplits: true, unread: true })).toEqual([
      't-5-home',
      't-2-news',
      't-1-main',
    ]);
  });

  it('changes neither a picked split nor another folder', async () => {
    const queries: Partial<ThreadFolderQuery>[] = [
      { splitId: NEWS },
      { splitId: SOFT },
      { view: 'done' },
      { view: 'trash' },
      { view: 'mailbox', mailboxId: work.inbox.id },
    ];
    for (const query of queries) {
      const plain = await folderIds(store, query);
      expect(plain.length).toBeGreaterThan(0);
      expect(await folderIds(store, { ...query, allSplits: true })).toEqual(plain);
    }
  });
});
