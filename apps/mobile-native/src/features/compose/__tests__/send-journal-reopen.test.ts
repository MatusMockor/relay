import {
  attemptId,
  basisOf,
  journalOn,
  newEntry,
  sampleDraft,
} from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';
import type { DraftEdit } from '../journaled-send';

const edit = (body: string): DraftEdit => ({
  draft: sampleDraft({ body }),
  recipientText: '',
  subject: 'Ponuka',
});

describe('SendJournal reopening', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('answers the entry it reopened', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'uncertain' }));

    const outcome = await journal.reopen('send-1', basisOf(['uncertain']));

    expect(outcome).toEqual({ kind: 'reopened', entry: await journal.read('send-1') });
    expect(outcome).toMatchObject({ entry: { state: 'reopened', uncertainSeen: true } });
  });

  it('does not reopen an entry a lookup marked delivered meanwhile', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'uncertain' }));
    const looked = { messageIdHeader: attemptId(1), state: 'uncertain' } as const;
    await journal.transitionIf('send-1', looked, 'delivered');

    const outcome = await journal.reopen('send-1', basisOf(['uncertain', 'delivered']));

    expect(outcome).toEqual({ kind: 'stale' });
    expect((await journal.read('send-1'))?.state).toBe('delivered');
  });

  it('does not reopen a later attempt than the one it was asked for', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'failed', messageIdHeader: attemptId(2) }));

    expect(await journal.reopen('send-1', basisOf(['failed']))).toEqual({ kind: 'stale' });
    expect(await journal.reopen('missing', basisOf(['failed']))).toEqual({ kind: 'stale' });
    expect((await journal.read('send-1'))?.state).toBe('failed');
  });

  it('answers the entry it read when the reopen write fails', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'failed' }));
    temp.folder.makeReadOnly();

    const outcome = await journal.reopen('send-1', basisOf(['failed']));

    expect(outcome).toMatchObject({ kind: 'unsaved', entry: { id: 'send-1', state: 'failed' } });
  });

  it('refuses to send a delivered entry again', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'delivered' }));
    const resend = { ...edit('Znova'), messageIdHeader: attemptId(2), replied: null };

    await expect(
      journal.resend('send-1', resend, basisOf(['uncertain', 'delivered'])),
    ).rejects.toThrow('is not sent from this composer');

    expect(await journal.read('send-1')).toMatchObject({
      state: 'delivered',
      messageIdHeader: attemptId(1),
    });
  });

  it('reopens the entry with the first edit saved after a failed reopen', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'failed' }));
    temp.folder.makeReadOnly();
    await journal.reopen('send-1', basisOf(['failed']));
    temp.folder.makeWritable();

    await journal.saveDraft('send-1', edit('Upravený text'), basisOf(['failed']));

    expect(await journal.read('send-1')).toMatchObject({
      state: 'reopened',
      owner: 'process-a',
      draft: { body: 'Upravený text' },
    });
  });

  it('rejects an edit for an entry that no longer takes edits', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'delivered' }));

    await expect(
      journal.saveDraft('send-1', edit('Neskoro'), basisOf(['uncertain'])),
    ).rejects.toThrow('takes no edits');

    expect(await journal.read('send-1')).toMatchObject({
      state: 'delivered',
      draft: { body: 'Ahoj Jana' },
    });
  });
});
