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
import type { ResendAttempt } from '../journaled-send';

const resend: ResendAttempt = {
  draft: sampleDraft({ body: 'Znova' }),
  recipientText: '',
  subject: 'Ponuka',
  messageIdHeader: attemptId(2),
  replied: null,
};

describe('SendJournal discard and resend from a composer', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('discards only the attempt its composer holds', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('delivered', { state: 'delivered' }));
    await journal.write(newEntry('later', { state: 'reopened', messageIdHeader: attemptId(2) }));
    await journal.write(newEntry('reopened', { state: 'reopened' }));

    expect(await journal.discardIf('delivered', basisOf(['uncertain']))).toBe(false);
    expect(await journal.discardIf('later', basisOf(['pending']))).toBe(false);
    expect(await journal.discardIf('reopened', basisOf(['pending']))).toBe(true);
    expect(await journal.discardIf('missing', basisOf(['pending']))).toBe(false);

    const { entries } = await journal.list();
    expect(entries.map(({ id }) => id).sort()).toEqual(['delivered', 'later']);
  });

  it('never recreates or rewrites an entry that left its composer basis', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('delivered', { state: 'delivered' }));

    await expect(journal.resend('missing', resend, basisOf(['pending']))).rejects.toThrow(
      'is missing',
    );
    await expect(journal.resend('delivered', resend, basisOf(['uncertain']))).rejects.toThrow(
      'is not sent from this composer',
    );

    expect(await journal.read('missing')).toBeNull();
    expect((await journal.read('delivered'))?.messageIdHeader).toBe(attemptId(1));
  });

  it('removes the exact unreadable version even while it still cannot be read', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-ok'));
    await temp.folder.writeText('send-broken.3.json', 'nie je to JSON');
    temp.folder.refuseRead = (name) => name.startsWith('send-broken');

    expect((await journal.list()).unreadable).toEqual(['send-broken']);
    await journal.discardUnreadable('send-broken');

    expect(readdirSync(temp.folder.path)).toEqual(['send-ok.1.json']);
    expect((await journal.list()).unreadable).toEqual([]);
  });
});
