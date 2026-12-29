import { ThreadListQuerySchema } from '@relay/shared/api';
import { SplitIdSchema } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { deliverMail, seedAccount } from '../support/fixtures';
import { createTestEngine, type TestEngine, USER_ID } from '../support/test-engine';

const PARTNERS = SplitIdSchema.parse('split_partners');

const subjectsOf = async (engine: TestEngine, raw: Record<string, string>): Promise<string[]> =>
  (
    await engine.services.inbox.list(
      USER_ID,
      ThreadListQuerySchema.parse({ view: 'inbox', ...raw }),
    )
  ).items
    .map((thread) => thread.subject)
    .sort();

describe('InboxQueryService with every split', () => {
  let engine: TestEngine;

  beforeEach(async () => {
    engine = createTestEngine();
    const { account, server } = await seedAccount(engine);
    await engine.repositories.splits.replaceAll(USER_ID, [
      {
        id: PARTNERS,
        userId: USER_ID,
        accountId: null,
        name: 'Partneri',
        order: 0,
        match: 'any',
        rules: [{ type: 'fromDomain', domain: 'partner.test' }],
        exceptions: [],
        exclusive: true,
        hideTasks: false,
      },
    ]);
    deliverMail(server, 'INBOX', { id: 'p1' });
    deliverMail(server, 'INBOX', { id: 'o1', from: { name: null, email: 'news@other.test' } });
    await engine.services.sync.syncAccount(USER_ID, account.id);
  });

  it('adds threads of exclusive splits only when the query asks for them', async () => {
    await expect(subjectsOf(engine, {})).resolves.toEqual(['Subject o1']);
    await expect(subjectsOf(engine, { allSplits: 'false' })).resolves.toEqual(['Subject o1']);
    await expect(subjectsOf(engine, { allSplits: 'true' })).resolves.toEqual([
      'Subject o1',
      'Subject p1',
    ]);
    await expect(subjectsOf(engine, { allSplits: 'true', splitId: PARTNERS })).resolves.toEqual([
      'Subject p1',
    ]);
  });
});
