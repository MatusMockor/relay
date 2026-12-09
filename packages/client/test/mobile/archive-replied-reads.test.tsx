import { afterEach, describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { failingReads, heldReads, waitingFor } from '../support/archive-replied-gates';
import { advance, closeReplyWorlds, replyWorld, UNDO_MS } from '../support/archive-replied-world';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = (): Date => NOW;

describe('reading the replied thread before the archive', () => {
  afterEach(closeReplyWorlds);

  it('reads again when a reminder starts during the read', async () => {
    const read = hold();
    const remind = hold();
    const reads = { held: false, count: 0 };
    const world = replyWorld({
      now,
      intercept: waitingFor('remind', remind.released),
      wrap: heldReads(reads, read.released),
    });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    reads.held = true;
    await advance(UNDO_MS);
    expect(world.sent).toHaveLength(1);
    expect(reads.count).toBe(1);
    world.remindTomorrow(thread);
    await advance(0);
    read.release();
    await advance(100);
    expect(world.types()).toEqual(['remind']);
    remind.release();
    await advance(100);
    expect(world.types()).toEqual(['remind']);
    expect(await world.stored(thread)).toMatchObject({ state: 'reminder' });
  });

  it('reads again when a reminder starts and finishes during the read', async () => {
    const read = hold();
    const reads = { held: false, count: 0 };
    const world = replyWorld({ now, wrap: heldReads(reads, read.released) });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    reads.held = true;
    await advance(UNDO_MS);
    expect(world.sent).toHaveLength(1);
    expect(reads.count).toBe(1);
    world.remindTomorrow(thread);
    await advance(100);
    const { remindAt } = await world.stored(thread);
    expect(remindAt).not.toBeNull();
    expect(world.types()).toEqual(['remind']);
    read.release();
    await advance(100);
    expect(reads.count).toBe(2);
    expect(world.types()).toEqual(['remind']);
    expect(await world.stored(thread)).toMatchObject({ state: 'reminder', remindAt });
  });

  it('keeps a reminder set after the reply was queued when the thread cannot be read', async () => {
    const reads = { fail: false };
    const world = replyWorld({ now, wrap: failingReads(reads) });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    world.remindTomorrow(thread);
    reads.fail = true;
    await advance(UNDO_MS + 100);
    expect(world.sent).toHaveLength(1);
    expect(world.types()).toEqual(['remind']);
    expect(await world.stored(thread)).toMatchObject({ state: 'reminder' });
  });

  it('archives when the thread cannot be read and no action started after the reply', async () => {
    const reads = { fail: false };
    const world = replyWorld({ now, wrap: failingReads(reads) });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    reads.fail = true;
    await advance(UNDO_MS + 100);
    expect(world.sent).toHaveLength(1);
    expect(world.types()).toEqual(['archive']);
    expect(await world.stored(thread)).toMatchObject({ state: 'done', remindAt: null });
  });
});
