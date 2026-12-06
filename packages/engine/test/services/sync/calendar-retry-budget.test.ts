import { describe, expect, it } from 'vitest';
import { RETRY_CALENDAR_PASS_BYTES } from '../../../src/services/sync/retry-schedule';
import { deliverMail, seedAccount } from '../../support/fixtures';
import {
  inviteGate,
  limitedEngine,
  receiveCapRejection,
  retryEntries,
  storedBySubject,
  syncAccount,
  touchInbox,
} from '../../support/source-limit';

const INVITES = 5;
const PART_FILL = 1_500_000;
const BACKED_OFF_PASSES = 3;

const subjectOf = (index: number): string => `Pozvánka ${String(index)}`;

const calendarPart = (index: number): string => `invite-${String(index)} ${'x'.repeat(PART_FILL)}`;

const partBytes = (index: number): number => new TextEncoder().encode(calendarPart(index)).length;

describe('calendar retries bounded by decoded bytes', () => {
  it('keeps each pass under the bound and applies every retry over later passes', async () => {
    const engine = limitedEngine();
    const { account, server } = await seedAccount(engine);
    expect((await syncAccount(engine, account)).ok).toBe(true);
    const indexes = Array.from({ length: INVITES }, (_, index) => index + 1);
    indexes.forEach((index) => {
      deliverMail(server, 'INBOX', {
        id: `invite-${String(index)}`,
        subject: subjectOf(index),
        headers: { 'X-Test-Calendar': calendarPart(index) },
      });
    });
    server.limits.calendarFault = receiveCapRejection();
    expect((await syncAccount(engine, account)).ok).toBe(true);
    server.limits.calendarFault = null;
    expect(retryEntries(engine)).toHaveLength(INVITES);
    retryEntries(engine).forEach((entry) => {
      engine.db.tables.syncRetries.set(`${entry.mailboxId}:${entry.kind}:${String(entry.uid)}`, {
        ...entry,
        passes: BACKED_OFF_PASSES,
      });
    });
    const totalBytes = indexes.reduce((total, index) => total + partBytes(index), 0);
    expect(totalBytes).toBeGreaterThan(RETRY_CALENDAR_PASS_BYTES);

    const claimedPerPass: number[] = [];
    for (let pass = 0; pass < INVITES && retryEntries(engine).length > 0; pass += 1) {
      const before = new Set(retryEntries(engine).map((entry) => entry.uid));
      touchInbox(server);
      expect((await syncAccount(engine, account)).ok).toBe(true);
      const left = new Set(retryEntries(engine).map((entry) => entry.uid));
      const claimed = indexes.filter((index) => {
        const invite = storedBySubject(engine, subjectOf(index));
        return before.has(invite.uid) && !left.has(invite.uid);
      });
      const bytes = claimed.reduce((total, index) => total + partBytes(index), 0);
      expect(bytes).toBeLessThanOrEqual(RETRY_CALENDAR_PASS_BYTES);
      claimedPerPass.push(claimed.length);
    }

    expect(claimedPerPass).toEqual([2, 2, 1]);
    expect(retryEntries(engine)).toEqual([]);
    indexes.forEach((index) => {
      expect(inviteGate(engine, storedBySubject(engine, subjectOf(index)).id)).not.toBeNull();
    });
  });
});
