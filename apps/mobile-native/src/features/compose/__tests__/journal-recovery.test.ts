import { attemptId, storedEntry } from '../../../../test/support/journal-entries';
import { recoveryPlan, uncertainRows } from '../journal-recovery';
import type { JournaledSend } from '../journaled-send';
import { type CheckAnswers, statusIn } from '../recovery-checks';

const idsOf = (entries: readonly JournaledSend[]): readonly string[] => entries.map(({ id }) => id);

describe('recoveryPlan', () => {
  it('leaves active entries alone', () => {
    const entries = [
      storedEntry('queued', { state: 'pending' }),
      storedEntry('in-flight', { state: 'sending' }),
      storedEntry('in-composer', { state: 'reopened' }),
      storedEntry('following-up', { state: 'delivered' }),
    ];

    const plan = recoveryPlan(entries, new Set(idsOf(entries)));

    expect(plan).toEqual({ unsent: [], check: [], finish: [] });
  });

  it('treats a pending entry of an earlier process as unsent', () => {
    const entry = storedEntry('pending', { state: 'pending' });

    expect(recoveryPlan([entry], new Set()).unsent).toEqual([entry]);
  });

  it('lists a pending entry of this process that is no longer queued or in flight', () => {
    const entry = storedEntry('dropped', { state: 'pending', owner: 'this-process' });

    expect(idsOf(recoveryPlan([entry], new Set(['other'])).unsent)).toEqual(['dropped']);
  });

  it('lists a reopened entry whose composer is closed', () => {
    const entry = storedEntry('closed-composer', { state: 'reopened' });

    expect(idsOf(recoveryPlan([entry], new Set()).unsent)).toEqual(['closed-composer']);
  });

  it('lists a failed entry as unsent', () => {
    const entry = storedEntry('rejected', { state: 'failed', error: 'Server odmietol mail' });

    expect(idsOf(recoveryPlan([entry], new Set()).unsent)).toEqual(['rejected']);
  });

  it('checks a sending entry of an earlier process at once', () => {
    const entry = storedEntry('interrupted', {
      state: 'sending',
      updatedAt: new Date().toISOString(),
    });

    expect(idsOf(recoveryPlan([entry], new Set()).check)).toEqual(['interrupted']);
  });

  it('checks every uncertain entry', () => {
    const entries = [
      storedEntry('first', { state: 'uncertain' }),
      storedEntry('second', { state: 'uncertain', uncertainSeen: true }),
    ];

    expect(idsOf(recoveryPlan(entries, new Set()).check)).toEqual(['first', 'second']);
  });

  it('finishes a delivered entry without a lookup', () => {
    const entry = storedEntry('delivered', { state: 'delivered' });

    expect(recoveryPlan([entry], new Set())).toEqual({ unsent: [], check: [], finish: [entry] });
  });
});

describe('uncertainRows', () => {
  const rowsOf = (entries: readonly JournaledSend[], answers: CheckAnswers = new Map()) =>
    uncertainRows(recoveryPlan(entries, new Set()), (entry) =>
      statusIn(answers, entry.id, entry.messageIdHeader),
    ).map(({ entry, kind }) => [entry.id, kind]);

  it('lists an unsent entry that may have left as maybe sent', () => {
    const entries = [
      storedEntry('resend', { state: 'pending', uncertainSeen: true }),
      storedEntry('plain', { state: 'pending' }),
    ];

    expect(rowsOf(entries)).toEqual([['resend', 'maybe-sent']]);
  });

  it('lists checked entries by their answer', () => {
    const entries = [
      storedEntry('missing', { state: 'uncertain', messageIdHeader: attemptId(1) }),
      storedEntry('unknown', { state: 'sending', messageIdHeader: attemptId(2) }),
    ];
    const answers: CheckAnswers = new Map([
      ['missing', { messageIdHeader: attemptId(1), status: 'not_found' }],
      ['unknown', { messageIdHeader: attemptId(2), status: 'unknown' }],
    ]);

    expect(rowsOf(entries, answers)).toEqual([
      ['missing', 'maybe-sent'],
      ['unknown', 'unknown'],
    ]);
  });

  it('shows an uncertain entry before its check answers but hides a sending one', () => {
    const entries = [
      storedEntry('uncertain', { state: 'uncertain' }),
      storedEntry('sending', { state: 'sending' }),
    ];

    expect(rowsOf(entries)).toEqual([['uncertain', 'maybe-sent']]);
  });

  it('ignores an answer for an earlier attempt', () => {
    const entries = [storedEntry('resent', { state: 'sending', messageIdHeader: attemptId(2) })];
    const answers: CheckAnswers = new Map([
      ['resent', { messageIdHeader: attemptId(1), status: 'unknown' }],
    ]);

    expect(rowsOf(entries, answers)).toEqual([]);
  });

  it('never lists a delivered entry', () => {
    expect(rowsOf([storedEntry('delivered', { state: 'delivered', uncertainSeen: true })])).toEqual(
      [],
    );
  });
});
