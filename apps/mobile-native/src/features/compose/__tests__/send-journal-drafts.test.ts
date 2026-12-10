import {
  attemptId,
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
import { JOURNAL_DRAFT_DEBOUNCE_MS, JournalDraftSaver, systemTimers } from '../journal-draft-saver';
import type { DraftEdit } from '../journaled-send';
import { ReleasedThreads } from '../released-threads';
import type { SendJournal } from '../send-journal';

const edit = (body: string): DraftEdit => ({
  draft: sampleDraft({ body }),
  recipientText: '',
  subject: 'Ponuka',
});

const PENDING = basisOf(['pending']);

const nextChange = (journal: SendJournal): Promise<void> =>
  new Promise((resolve) => {
    const stop = journal.subscribe(() => {
      stop();
      resolve();
    });
  });

const bodyOf = async (journal: SendJournal, id: string): Promise<string | undefined> =>
  (await journal.read(id))?.draft.body;

describe('JournalDraftSaver', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  });

  afterEach(() => {
    jest.useRealTimers();
    temp.cleanup();
  });

  const reopenedJournal = async (): Promise<SendJournal> => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { draft: sampleDraft({ body: 'Pôvodný text' }) }));
    await journal.reopen('send-1', basisOf(['pending']));
    return journal;
  };

  it('saves a reopened draft with a debounce', async () => {
    const journal = await reopenedJournal();
    const saver = new JournalDraftSaver(journal, systemTimers);
    let writes = 0;
    journal.subscribe(() => {
      writes += 1;
    });

    saver.save('send-1', edit('Prvý'), PENDING);
    await jest.advanceTimersByTimeAsync(200);
    saver.save('send-1', edit('Druhý'), PENDING);
    await jest.advanceTimersByTimeAsync(200);
    saver.save('send-1', edit('Tretí'), PENDING);
    expect(writes).toBe(0);
    await jest.advanceTimersByTimeAsync(JOURNAL_DRAFT_DEBOUNCE_MS);
    await saver.flush();

    expect(writes).toBe(1);
    expect(await bodyOf(journal, 'send-1')).toBe('Tretí');

    saver.save('send-1', edit('Hneď'), PENDING);
    await saver.flush();
    expect(await bodyOf(journal, 'send-1')).toBe('Hneď');
  });

  it('leaves an entry that was sent again as a later attempt unchanged', async () => {
    const journal = journalOn(temp.folder);
    const draft = sampleDraft({ body: 'Pôvodný text' });
    await journal.write(newEntry('send-1', { draft, messageIdHeader: attemptId(2) }));
    const failures: string[] = [];
    const saver = new JournalDraftSaver(journal, systemTimers, (id) => failures.push(id));

    saver.save('send-1', edit('Nový text'), PENDING);
    await saver.flush();

    const entry = await journal.read('send-1');
    expect(entry?.state).toBe('pending');
    expect(entry?.draft.body).toBe('Pôvodný text');
    expect(failures).toEqual([]);
  });

  it('writes nothing for edits inside the debounce window', async () => {
    const journal = await reopenedJournal();
    const saver = new JournalDraftSaver(journal, systemTimers);

    saver.save('send-1', edit('Staršia úprava'), PENDING);
    const written = nextChange(journal);
    await jest.advanceTimersByTimeAsync(JOURNAL_DRAFT_DEBOUNCE_MS + 100);
    await written;
    saver.save('send-1', edit('Čerstvá úprava'), PENDING);
    await jest.advanceTimersByTimeAsync(400);

    const relaunched = journalOn(temp.folder, 'process-b');
    expect(await bodyOf(relaunched, 'send-1')).toBe('Staršia úprava');
  });

  it('reports a draft write that failed', async () => {
    const journal = await reopenedJournal();
    const failures: string[] = [];
    const saver = new JournalDraftSaver(journal, systemTimers, (id) => failures.push(id));
    temp.folder.makeReadOnly();

    saver.save('send-1', edit('Neuložený text'), PENDING);
    await saver.flush();

    expect(failures).toEqual(['send-1']);
  });

  it('releases a deleted thread from an edit that was waiting for its debounce', async () => {
    const journal = await reopenedJournal();
    const releases = new ReleasedThreads();
    const saver = new JournalDraftSaver(journal, systemTimers, () => undefined, releases);
    const stale: DraftEdit = {
      ...edit('Odpoveď'),
      draft: sampleDraft({ body: 'Odpoveď', inReplyToThreadId: threadIdOf('gone') }),
    };

    saver.save('send-1', stale, PENDING);
    releases.record({ threadId: threadIdOf('gone'), survivors: null }, null);
    await saver.flush();

    expect((await journal.read('send-1'))?.draft).toMatchObject({
      body: 'Odpoveď',
      inReplyToThreadId: null,
    });
  });
});
