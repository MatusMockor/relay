import { type DraftContent, MessageIdSchema } from '@relay/shared';
import {
  basisOf,
  journalOn,
  newEntry,
  sampleDraft,
  threadIdOf,
} from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';
import { JournalDraftSaver, systemTimers } from '../journal-draft-saver';
import type { DraftEdit } from '../journaled-send';
import { ReleasedThreads } from '../released-threads';

const GONE = MessageIdSchema.parse('msg_gone');
const KEPT = MessageIdSchema.parse('msg_kept');
const THREAD = threadIdOf('kept');

describe('JournalDraftSaver with released threads', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('releases the deleted parent from a queued edit whose composer already closed', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { draft: sampleDraft({ body: 'Pôvodný text' }) }));
    await journal.reopen('send-1', basisOf(['pending']));
    const releases = new ReleasedThreads((): readonly DraftContent[] => saver.queuedDrafts());
    const saver = new JournalDraftSaver(journal, systemTimers, () => undefined, releases);
    const stale: DraftEdit = {
      draft: sampleDraft({ body: 'Odpoveď', inReplyToThreadId: THREAD, inReplyToMessageId: GONE }),
      recipientText: '',
      subject: 'Ponuka',
    };

    saver.save('send-1', stale, basisOf(['pending']));
    releases.record({ threadId: THREAD, survivors: new Set([KEPT]) }, null);
    await saver.flush();

    expect((await journal.read('send-1'))?.draft).toMatchObject({
      body: 'Odpoveď',
      inReplyToThreadId: THREAD,
      inReplyToMessageId: null,
    });
  });
});
