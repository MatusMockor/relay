import { type MailClient, MailClientError } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadId } from '@relay/shared';
import { journalOn, replyEntry, sampleDraft } from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';
import { releaseDeletedThread } from '../deleted-thread-release';
import { FollowUps } from '../follow-ups';
import { ReleasedThreads } from '../released-threads';

const trashedThreadId = async (client: MailClient): Promise<ThreadId | undefined> =>
  (await client.listThreads({ view: 'trash' })).items[0]?.id;

describe('releasing sends after a deletion forever', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('keeps the entries when the thread cannot be read for another reason', async () => {
    const base = createDemoMailClient();
    const threadId = await trashedThreadId(base);
    expect(threadId).toBeDefined();
    if (threadId === undefined) {
      return;
    }
    const journal = journalOn(temp.folder);
    await journal.write({
      ...replyEntry('send-1', 'x'),
      replied: { threadId, remindAt: null, actedAfter: false },
    });
    const before = await journal.read('send-1');
    const logs: string[] = [];
    const offline: MailClient = {
      ...base,
      getThread: () =>
        Promise.reject(new MailClientError({ code: 'provider_error', message: 'offline' })),
    };

    await releaseDeletedThread(
      offline,
      {
        journal,
        followUps: new FollowUps(),
        releases: new ReleasedThreads(),
        log: (line) => logs.push(line),
      },
      threadId,
      null,
    );

    expect(await journal.read('send-1')).toEqual(before);
    expect(logs).toHaveLength(1);
  });

  it('releases the entries once the thread is confirmed gone', async () => {
    const base = createDemoMailClient();
    const threadId = await trashedThreadId(base);
    expect(threadId).toBeDefined();
    if (threadId === undefined) {
      return;
    }
    const journal = journalOn(temp.folder);
    await journal.write({
      ...replyEntry('send-1', 'x'),
      replied: { threadId, remindAt: null, actedAfter: false },
    });
    await base.deleteThreadForever(threadId);

    await releaseDeletedThread(
      base,
      {
        journal,
        followUps: new FollowUps(),
        releases: new ReleasedThreads(),
        log: () => undefined,
      },
      threadId,
      null,
    );

    expect(await journal.read('send-1')).toMatchObject({ replied: null });
  });

  it('releases the entries when the thread is left without messages', async () => {
    const base = createDemoMailClient();
    const threadId = await trashedThreadId(base);
    expect(threadId).toBeDefined();
    if (threadId === undefined) {
      return;
    }
    const journal = journalOn(temp.folder);
    await journal.write({
      ...replyEntry('send-1', 'x'),
      replied: { threadId, remindAt: null, actedAfter: false },
      thread: { threadId, origin: 'mail' },
      draft: sampleDraft({ inReplyToThreadId: threadId }),
    });
    const emptied: MailClient = {
      ...base,
      getThread: async (id) => ({ ...(await base.getThread(id)), messages: [] }),
    };

    await releaseDeletedThread(
      emptied,
      {
        journal,
        followUps: new FollowUps(),
        releases: new ReleasedThreads(),
        log: () => undefined,
      },
      threadId,
      null,
    );

    expect(await journal.read('send-1')).toMatchObject({
      replied: null,
      thread: null,
      draft: { inReplyToThreadId: null },
    });
  });
});
