import { MessageIdSchema } from '@relay/shared';
import {
  journalOn,
  newEntry,
  replyEntry,
  sampleDraft,
  threadIdOf,
} from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';

const REPLIED = MessageIdSchema.parse('msg_replied');
const KEPT = MessageIdSchema.parse('msg_kept');

const replyDraftTo = (threadKey: string) =>
  sampleDraft({ inReplyToThreadId: threadIdOf(threadKey), inReplyToMessageId: REPLIED });

describe('SendJournal after a thread was deleted forever', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('drops every reference to a thread that is gone', async () => {
    const journal = journalOn(temp.folder);
    await journal.write({ ...replyEntry('send-1', 'gone'), draft: replyDraftTo('gone') });
    await journal.write(replyEntry('send-2', 'other'));

    await journal.releaseThread({ threadId: threadIdOf('gone'), survivors: null });

    expect(await journal.read('send-1')).toMatchObject({
      replied: null,
      thread: null,
      draft: { inReplyToThreadId: null, inReplyToMessageId: null, body: 'Ahoj Jana' },
    });
    expect(await journal.read('send-2')).toMatchObject({
      replied: { threadId: threadIdOf('other') },
      thread: { threadId: threadIdOf('other') },
    });
  });

  it('keeps a surviving thread but no archive and no deleted reply target', async () => {
    const journal = journalOn(temp.folder);
    await journal.write({ ...replyEntry('send-1', 'kept'), draft: replyDraftTo('kept') });

    await journal.releaseThread({ threadId: threadIdOf('kept'), survivors: new Set([KEPT]) });

    expect(await journal.read('send-1')).toMatchObject({
      replied: null,
      thread: { threadId: threadIdOf('kept') },
      draft: { inReplyToThreadId: threadIdOf('kept'), inReplyToMessageId: null },
    });
  });

  it('keeps a reply target that survived and leaves unrelated mail untouched', async () => {
    const journal = journalOn(temp.folder);
    await journal.write({ ...replyEntry('send-1', 'kept'), draft: replyDraftTo('kept') });
    await journal.write(newEntry('send-2'));
    const before = await journal.read('send-2');

    await journal.releaseThread({ threadId: threadIdOf('kept'), survivors: new Set([REPLIED]) });

    expect((await journal.read('send-1'))?.draft.inReplyToMessageId).toBe(REPLIED);
    expect(await journal.read('send-2')).toEqual(before);
  });

  it('does not read the entries an action excludes', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(replyEntry('send-1', 'acted'));
    await journal.write(replyEntry('send-2', 'acted'));
    temp.folder.refuseRead = (name) => name.includes('send-1');

    await journal.markActed(threadIdOf('acted'), new Set(['send-1']));

    temp.folder.refuseRead = null;
    expect(await journal.read('send-1')).toMatchObject({ replied: { actedAfter: false } });
    expect(await journal.read('send-2')).toMatchObject({ replied: { actedAfter: true } });
  });
});
