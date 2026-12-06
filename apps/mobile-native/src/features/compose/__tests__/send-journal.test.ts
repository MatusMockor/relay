import {
  attemptId,
  basisOf,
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
import type { ResendAttempt } from '../journaled-send';

const attempt = (number: number, changes: Partial<ResendAttempt> = {}): ResendAttempt => ({
  draft: sampleDraft({ body: `Verzia ${String(number)}` }),
  recipientText: '',
  subject: 'Ponuka',
  messageIdHeader: attemptId(number),
  replied: null,
  ...changes,
});

describe('SendJournal', () => {
  let temp: TempJournalFolder;

  beforeEach(() => {
    temp = tempJournalFolder();
  });

  afterEach(() => {
    temp.cleanup();
  });

  it('writes an entry atomically', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1'));

    temp.folder.crashBeforeRename = true;
    await expect(journal.transition('send-1', 'sending')).rejects.toThrow('killed');
    temp.folder.crashBeforeRename = false;

    const { entries, unreadable } = await journalOn(temp.folder, 'process-b').list();
    expect(unreadable).toEqual([]);
    expect(entries).toEqual([expect.objectContaining({ id: 'send-1', state: 'pending' })]);
  });

  it('keeps concurrent entries apart', async () => {
    const journal = journalOn(temp.folder);
    const ids = Array.from({ length: 10 }, (_, index) => `send-${String(index)}`);

    await Promise.all(
      ids.flatMap((id, index) => [
        journal.write(newEntry(id, { subject: `Predmet ${String(index)}` })),
        journal.transition(id, 'sending'),
      ]),
    );

    const { entries } = await journal.list();
    expect(entries).toHaveLength(10);
    ids.forEach((id, index) => {
      expect(entries.find((entry) => entry.id === id)).toMatchObject({
        state: 'sending',
        subject: `Predmet ${String(index)}`,
      });
    });
  });

  it('orders transitions of one entry', async () => {
    const journal = journalOn(temp.folder);

    await Promise.all([
      journal.write(newEntry('send-1')),
      journal.transition('send-1', 'sending'),
      journal.transition('send-1', 'uncertain'),
      journal.reopen('send-1', basisOf(['uncertain'])),
    ]);

    expect(await journal.read('send-1')).toMatchObject({
      state: 'reopened',
      earlierUncertain: [attemptId(1)],
      uncertainSeen: true,
    });
  });

  it('rewrites a resend as the next attempt in one atomic write', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1'));
    await journal.reopen('send-1', basisOf(['pending']));

    temp.folder.crashBeforeRename = true;
    await expect(journal.resend('send-1', attempt(2), basisOf(['pending']))).rejects.toThrow(
      'killed',
    );
    temp.folder.crashBeforeRename = false;
    const afterCrash = await journalOn(temp.folder, 'process-b').list();

    await journalOn(temp.folder, 'process-b').resend('send-1', attempt(2), basisOf(['pending']));
    const afterRename = await journalOn(temp.folder, 'process-c').list();

    expect(afterCrash.entries).toEqual([
      expect.objectContaining({ state: 'reopened', messageIdHeader: attemptId(1) }),
    ]);
    expect(afterRename.entries).toEqual([
      expect.objectContaining({ id: 'send-1', state: 'pending', messageIdHeader: attemptId(2) }),
    ]);
  });

  it('moves an uncertain attempt into earlierUncertain on reopen', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'uncertain' }));

    await journal.reopen('send-1', basisOf(['uncertain']));

    expect(await journal.read('send-1')).toMatchObject({
      state: 'reopened',
      owner: 'process-a',
      messageIdHeader: attemptId(1),
      earlierUncertain: [attemptId(1)],
      uncertainSeen: true,
    });
  });

  it('keeps the warning and the draft after more than 20 uncertain attempts', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1'));

    for (let number = 1; number <= 21; number += 1) {
      await journal.transition('send-1', 'uncertain');
      await journal.reopen('send-1', basisOf(['uncertain'], number));
      await journal.resend('send-1', attempt(number + 1), basisOf(['uncertain'], number));
    }

    const { entries } = await journalOn(temp.folder, 'process-b').list();
    const [entry] = entries;
    expect(entries).toHaveLength(1);
    expect(entry?.earlierUncertain).toEqual(
      Array.from({ length: 20 }, (_, index) => attemptId(index + 2)),
    );
    expect(entry?.earlierUncertain).not.toContain(attemptId(1));
    expect(entry).toMatchObject({ uncertainSeen: true, messageIdHeader: attemptId(22) });
    expect(entry?.draft.body).toBe('Verzia 22');
  });

  it("stores the new attempt's reply snapshot on resend", async () => {
    const journal = journalOn(temp.folder);
    const threadId = threadIdOf('reply');
    await journal.write(replyEntry('send-1', 'reply'));
    await journal.reopen('send-1', basisOf(['pending']));
    const remindAt = '2026-12-08T08:00:00.000Z';

    await journal.resend(
      'send-1',
      attempt(2, { replied: { threadId, remindAt, actedAfter: true } }),
      basisOf(['pending']),
    );

    expect((await journal.read('send-1'))?.replied).toEqual({
      threadId,
      remindAt,
      actedAfter: false,
    });
  });

  it('keeps unfinished recipient text with the draft', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1'));
    await journal.reopen('send-1', basisOf(['pending']));
    const draft = sampleDraft({ body: 'Upravený text' });

    await journal.saveDraft(
      'send-1',
      { draft, recipientText: 'jana@', subject: 'Ponuka' },
      basisOf(['pending']),
    );

    const { entries } = await journal.list();
    expect(entries[0]).toMatchObject({ recipientText: 'jana@', draft });
    expect(entries[0]?.draft.to).toEqual([{ name: null, email: 'jana@firma.sk' }]);
  });

  it('marks every reply entry of a thread as acted', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(replyEntry('pending-reply', 'shared'));
    await journal.write({ ...replyEntry('delivered-reply', 'shared', 2), state: 'delivered' });
    await journal.write(replyEntry('other-thread', 'other'));

    await journal.markActed(threadIdOf('shared'));

    const acted = async (id: string) => (await journal.read(id))?.replied?.actedAfter;
    expect(await acted('pending-reply')).toBe(true);
    expect(await acted('delivered-reply')).toBe(true);
    expect(await acted('other-thread')).toBe(false);
  });

  it('changes an entry only while it holds the looked-up attempt', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'uncertain' }));
    await journal.reopen('send-1', basisOf(['uncertain']));
    await journal.resend('send-1', attempt(2), basisOf(['uncertain']));
    const before = await journal.read('send-1');
    const earlier = { messageIdHeader: attemptId(1), state: 'uncertain' } as const;

    expect(await journal.transitionIf('send-1', earlier, 'delivered')).toBe(false);
    expect(await journal.removeIf('send-1', earlier)).toBe(false);
    expect(await journal.read('send-1')).toEqual(before);
    const current = { messageIdHeader: attemptId(2), state: 'pending' } as const;
    expect(await journal.transitionIf('send-1', current, 'sending')).toBe(true);
    expect(await journal.removeIf('send-1', { ...current, state: 'sending' })).toBe(true);
    expect(await journal.read('send-1')).toBeNull();
  });

  it("drops a failed attempt's Message-ID on reopen", async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'failed', error: 'Server odmietol mail' }));

    await journal.reopen('send-1', basisOf(['failed']));

    expect(await journal.read('send-1')).toMatchObject({
      state: 'reopened',
      earlierUncertain: [],
      uncertainSeen: false,
      error: null,
    });
  });

  it('keeps the uncertainty when an uncertain entry is resent after its reopen write failed', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'uncertain' }));
    temp.folder.makeReadOnly();
    expect(await journal.reopen('send-1', basisOf(['uncertain']))).toMatchObject({
      kind: 'unsaved',
    });
    temp.folder.makeWritable();

    await journal.resend('send-1', attempt(2), basisOf(['uncertain']));

    expect(await journal.read('send-1')).toMatchObject({
      state: 'pending',
      messageIdHeader: attemptId(2),
      earlierUncertain: [attemptId(1)],
      uncertainSeen: true,
    });
  });

  it('treats a sending attempt that is not in flight as uncertain on reopen', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'sending' }));

    await journal.reopen('send-1', basisOf(['sending']));

    expect(await journal.read('send-1')).toMatchObject({
      state: 'reopened',
      earlierUncertain: [attemptId(1)],
      uncertainSeen: true,
    });
  });

  it('keeps the Message-ID of a sending attempt when it is resent without a reopen', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(newEntry('send-1', { state: 'sending' }));

    await journal.resend('send-1', attempt(2), basisOf(['sending']));

    expect(await journal.read('send-1')).toMatchObject({
      state: 'pending',
      messageIdHeader: attemptId(2),
      earlierUncertain: [attemptId(1)],
      uncertainSeen: true,
    });
  });

  it('begins sending only the pending attempt and writes actions taken meanwhile', async () => {
    const journal = journalOn(temp.folder);
    await journal.write(replyEntry('send-1', 'reply'));
    await journal.write(replyEntry('send-2', 'reply'));
    await journal.reopen('send-2', basisOf(['pending']));

    expect(await journal.beginSending('send-1', attemptId(2), true)).toBe(false);
    expect(await journal.beginSending('send-2', attemptId(1), true)).toBe(false);
    expect(await journal.beginSending('send-1', attemptId(1), true)).toBe(true);

    expect(await journal.read('send-1')).toMatchObject({
      state: 'sending',
      replied: { actedAfter: true },
    });
    expect((await journal.read('send-2'))?.state).toBe('reopened');
  });
});
