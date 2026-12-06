import { readdirSync } from 'node:fs';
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

describe('SendJournal records', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('keeps an unfinished recipient chip and a long subject readable', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1'));
    await journal.reopen('send-1', basisOf(['pending']));
    const subject = 'Ponuka '.repeat(200);
    const draft = sampleDraft({ to: [{ name: null, email: 'jana@' }], subject });

    await journal.saveDraft('send-1', { draft, recipientText: '', subject }, basisOf(['pending']));

    const { entries, unreadable } = await journalOn(temp.folder, 'process-b').list();
    expect(unreadable).toEqual([]);
    expect(entries).toEqual([expect.objectContaining({ id: 'send-1', draft, subject })]);
  });

  it('writes a new mail with a long subject as a readable entry', async () => {
    const journal = journalOn(temp.folder);
    const subject = 'x'.repeat(1_200);

    await journal.write(newEntry('send-1', { draft: sampleDraft({ subject }), subject }));

    const { entries, unreadable } = await journal.list();
    expect(unreadable).toEqual([]);
    expect(entries[0]?.draft.subject).toBe(subject);
  });

  it('never replaces a readable version with one it could not read', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1'));
    const unreadable = newEntry('send-1', { messageIdHeader: 'bez-zatvoriek' });
    const resend = {
      draft: sampleDraft(),
      recipientText: '',
      subject: 'Ponuka',
      messageIdHeader: 'bez-zatvoriek',
      replied: null,
    };

    await expect(journal.write(unreadable)).rejects.toThrow('would not be readable');
    await expect(journal.resend('send-1', resend, basisOf(['pending']))).rejects.toThrow(
      'would not be readable',
    );

    const listing = await journalOn(temp.folder, 'process-b').list();
    expect(listing.unreadable).toEqual([]);
    expect(listing.entries).toEqual([
      expect.objectContaining({ id: 'send-1', messageIdHeader: attemptId(1) }),
    ]);
    expect(readdirSync(temp.folder.path)).toEqual(['send-1.1.json']);
  });
});
