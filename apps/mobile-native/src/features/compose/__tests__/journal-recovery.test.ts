import { storedEntry } from '../../../../test/support/journal-entries';
import { recoveryPlan } from '../journal-recovery';
import type { JournaledSend } from '../journaled-send';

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
