import { journalOn, replyEntry } from '../../../../test/support/journal-entries';
import {
  tempJournalFolder,
  type TempJournalFolder,
} from '../../../../test/support/node-journal-folder';
import { replyStillWanted } from '../reply-still-wanted';

describe('replyStillWanted', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('allows the archive while the entry still holds its reply', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(replyEntry('send-1', 'replied'));

    expect(await replyStillWanted(journal, 'send-1')()).toBe(true);
  });

  it('keeps the thread once the reply was released from the entry', async () => {
    const journal = journalOn(temp.folder);
    await journal.write({ ...replyEntry('send-1', 'replied'), replied: null });

    expect(await replyStillWanted(journal, 'send-1')()).toBe(false);
  });

  it('keeps the thread when the entry cannot be read', async () => {
    const journal = journalOn(temp.folder);
    await journal.write({ ...replyEntry('send-1', 'replied'), replied: null });
    temp.folder.refuseRead = () => true;

    expect(await replyStillWanted(journal, 'send-1')()).toBe(false);
  });

  it('keeps the thread when the entry is no longer in the journal', async () => {
    const journal = journalOn(temp.folder);

    expect(await replyStillWanted(journal, 'send-1')()).toBe(false);
  });
});
