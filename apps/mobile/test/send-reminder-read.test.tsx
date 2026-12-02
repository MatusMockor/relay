import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { advance, UNDO_MS } from './support/composer';
import { hold } from './support/list-clients';
import {
  failingReads,
  heldReads,
  inboxThread,
  remindFromRow,
  sendReply,
  waitingFor,
} from './support/reply-reminder';
import { stubRowWidth } from './support/swipe';

describe('reading the replied thread before the archive', () => {
  beforeEach(stubRowWidth);

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reads again when a reminder starts during the read', async () => {
    const read = hold();
    const remind = hold();
    const reads = { held: false, count: 0 };
    const thread = await inboxThread();
    const { types, stored, sent } = await sendReply(thread, {
      intercept: waitingFor('remind', remind.released),
      wrap: heldReads(reads, read.released),
    });
    reads.held = true;
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(reads.count).toBe(1);
    remindFromRow(thread);
    await advance(0);
    read.release();
    await advance(100);
    expect(types()).toEqual(['remind']);
    remind.release();
    await advance(100);
    expect(types()).toEqual(['remind']);
    expect(await stored()).toMatchObject({ state: 'reminder' });
  });

  it('reads again when a reminder starts and finishes during the read', async () => {
    const read = hold();
    const reads = { held: false, count: 0 };
    const thread = await inboxThread();
    const { types, stored, sent } = await sendReply(thread, {
      wrap: heldReads(reads, read.released),
    });
    reads.held = true;
    await advance(UNDO_MS);
    expect(sent).toHaveLength(1);
    expect(reads.count).toBe(1);
    remindFromRow(thread);
    await advance(100);
    const { remindAt } = await stored();
    expect(remindAt).not.toBeNull();
    expect(types()).toEqual(['remind']);
    read.release();
    await advance(100);
    expect(reads.count).toBe(2);
    expect(types()).toEqual(['remind']);
    expect(await stored()).toMatchObject({ state: 'reminder', remindAt });
  });

  it('keeps a reminder set after the reply was queued when the thread cannot be read', async () => {
    const thread = await inboxThread();
    const reads = { fail: false };
    const { types, stored, replies } = await sendReply(thread, { wrap: failingReads(reads) });
    remindFromRow(thread);
    reads.fail = true;
    await advance(UNDO_MS + 100);
    expect(await replies()).toHaveLength(1);
    expect(types()).toEqual(['remind']);
    expect(await stored()).toMatchObject({ state: 'reminder' });
  });

  it('archives when the thread cannot be read and no action started after the reply', async () => {
    const thread = await inboxThread();
    const reads = { fail: false };
    const { types, stored, replies } = await sendReply(thread, { wrap: failingReads(reads) });
    reads.fail = true;
    await advance(UNDO_MS + 100);
    expect(await replies()).toHaveLength(1);
    expect(types()).toEqual(['archive']);
    expect(await stored()).toMatchObject({ state: 'done', remindAt: null });
  });
});
