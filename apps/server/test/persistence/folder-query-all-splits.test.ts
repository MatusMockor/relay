import type { ThreadFolderQuery } from '@relay/engine';
import type { Split, ThreadSummary } from '@relay/shared/domain';
import { beforeAll, describe, expect, it } from 'vitest';
import { at, newId, seedAccount, seedThread, type SeededAccount } from './support/fixtures';
import { usePgTestContext } from './support/pg-test-context';

const query = (overrides: Partial<ThreadFolderQuery>): ThreadFolderQuery => ({
  view: 'inbox',
  accountId: null,
  splitId: null,
  labelId: null,
  mailboxId: null,
  search: null,
  cursor: null,
  limit: 50,
  ...overrides,
});

describe('PgThreadRepository.queryFolder with every split', () => {
  const context = usePgTestContext();
  let work: SeededAccount;
  let home: SeededAccount;
  let news: Split;
  let jira: Split;
  let soft: Split;

  const buildSplit = (name: string, order: number, exclusive: boolean): Split => ({
    id: newId('split'),
    userId: work.user.id,
    accountId: null,
    name,
    order,
    match: 'any',
    exceptions: [],
    rules: [{ type: 'fromDomain', domain: 'news.sk' }],
    exclusive,
    hideTasks: false,
  });

  const subjects = async (overrides: Partial<ThreadFolderQuery>): Promise<string[]> =>
    (await context.repositories.threads.queryFolder(work.user.id, query(overrides))).items.map(
      (thread) => thread.subject,
    );

  const pagesOf = async (overrides: Partial<ThreadFolderQuery>): Promise<string[]> => {
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await context.repositories.threads.queryFolder(
        work.user.id,
        query({ ...overrides, cursor }),
      );
      seen.push(...page.items.map((thread) => thread.subject));
      cursor = page.nextCursor;
    } while (cursor !== null);
    return seen;
  };

  beforeAll(async () => {
    work = await seedAccount(context.repositories);
    home = await seedAccount(context.repositories, work.user);
    news = buildSplit('Newsletter', 0, true);
    jira = buildSplit('Jira', 1, true);
    soft = buildSplit('Faktúry', 2, false);
    await context.repositories.splits.replaceAll(work.user.id, [news, jira, soft]);
    const seed = (seeded: SeededAccount, subject: string, thread: Partial<ThreadSummary>) =>
      seedThread(context.repositories, seeded, { subject, lastMessageAt: at(10), ...thread });
    await seed(work, 'main', { unread: true });
    await seed(work, 'news', { splitIds: [news.id], unread: true });
    await seed(work, 'both', { splitIds: [news.id, jira.id], unread: false });
    await seed(home, 'soft', { splitIds: [soft.id], unread: false });
    await seed(home, 'home', { splitIds: [jira.id], unread: true, lastMessageAt: at(20) });
    await seed(work, 'done', { splitIds: [news.id], state: 'done', markedDone: true });
    await seed(work, 'trash', { splitIds: [news.id], state: 'trash' });
  });

  it('lists inbox threads of exclusive splits only when asked', async () => {
    const every = await subjects({ allSplits: true });

    expect(every[0]).toBe('home');
    expect([...every].sort()).toEqual(['both', 'home', 'main', 'news', 'soft']);
    expect((await subjects({})).sort()).toEqual(['main', 'soft']);
    expect((await subjects({ allSplits: false })).sort()).toEqual(['main', 'soft']);
  });

  it('walks every page once when threads share a time and several splits', async () => {
    const whole = await subjects({ allSplits: true });

    expect(await pagesOf({ allSplits: true, limit: 1 })).toEqual(whole);
    expect(await pagesOf({ allSplits: true, limit: 2 })).toEqual(whole);
  });

  it('combines with the account and unread filters', async () => {
    expect(await subjects({ allSplits: true, accountId: home.account.id })).toEqual([
      'home',
      'soft',
    ]);
    expect((await subjects({ allSplits: true, unread: true })).sort()).toEqual([
      'home',
      'main',
      'news',
    ]);
  });

  it('changes neither a picked split nor another folder', async () => {
    const queries: Partial<ThreadFolderQuery>[] = [
      { splitId: news.id },
      { splitId: soft.id },
      { view: 'done' },
      { view: 'trash' },
      { view: 'mailbox', mailboxId: work.mailboxes.inbox.id },
    ];
    for (const picked of queries) {
      const plain = await subjects(picked);
      expect(plain.length).toBeGreaterThan(0);
      expect(await subjects({ ...picked, allSplits: true })).toEqual(plain);
    }
  });
});
