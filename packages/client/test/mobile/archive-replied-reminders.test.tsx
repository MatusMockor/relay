import { afterEach, describe, expect, it } from 'vitest';
import { hold } from '../support/action-gates';
import { waitingFor } from '../support/archive-replied-gates';
import { advance, closeReplyWorlds, replyWorld, UNDO_MS } from '../support/archive-replied-world';

const NOW = new Date(2026, 10, 30, 10, 15);
const now = (): Date => NOW;

describe('archiving a replied thread after reminder actions', () => {
  afterEach(closeReplyWorlds);

  it('keeps a reminder that was cancelled and set to the same time again', async () => {
    const world = replyWorld({ now });
    const thread = await world.remindedThread();
    await world.sendReply(thread);
    world.returnToInbox(thread);
    await advance(100);
    expect(await world.stored(thread)).toMatchObject({ state: 'inbox' });
    world.undo(thread);
    await advance(100);
    expect(await world.stored(thread)).toMatchObject({
      state: 'reminder',
      remindAt: thread.remindAt,
    });
    await advance(UNDO_MS);
    expect(world.sent).toHaveLength(1);
    expect(world.types()).toEqual(['cancelReminder', 'remind']);
    expect(await world.stored(thread)).toMatchObject({
      state: 'reminder',
      remindAt: thread.remindAt,
    });
  });

  it('archives after a reminder that was set and undone', async () => {
    const world = replyWorld({ now });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    world.remindTomorrow(thread);
    await advance(100);
    world.undo(thread);
    await advance(UNDO_MS);
    expect(world.sent).toHaveLength(1);
    expect(world.types()).toEqual(['remind', 'cancelReminder', 'archive']);
    expect(await world.stored(thread)).toMatchObject({ state: 'done', remindAt: null });
  });

  it('waits for an undo that is still running, then archives', async () => {
    const gate = hold();
    const world = replyWorld({ now, intercept: waitingFor('cancelReminder', gate.released) });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    world.remindTomorrow(thread);
    await advance(100);
    world.undo(thread);
    await advance(UNDO_MS);
    expect(world.sent).toHaveLength(1);
    expect(world.types()).toEqual(['remind', 'cancelReminder']);
    gate.release();
    await advance(100);
    expect(world.types()).toEqual(['remind', 'cancelReminder', 'archive']);
    expect(await world.stored(thread)).toMatchObject({ state: 'done', remindAt: null });
  });

  it('waits for a slow reminder and keeps it', async () => {
    const gate = hold();
    const world = replyWorld({ now, intercept: waitingFor('remind', gate.released) });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    world.remindTomorrow(thread);
    await advance(UNDO_MS + 100);
    expect(world.sent).toHaveLength(1);
    expect(await world.stored(thread)).toMatchObject({ state: 'inbox' });
    expect(world.types()).toEqual(['remind']);
    gate.release();
    await advance(100);
    expect(await world.stored(thread)).toMatchObject({ state: 'reminder' });
    expect(world.types()).toEqual(['remind']);
  });

  it('archives after a slow reminder that fails', async () => {
    const gate = hold();
    const world = replyWorld({
      now,
      intercept: waitingFor('remind', gate.released, 'Pripomienka zlyhala'),
    });
    const thread = await world.inboxThread();
    await world.sendReply(thread);
    world.remindTomorrow(thread);
    await advance(UNDO_MS + 100);
    expect(world.sent).toHaveLength(1);
    expect(world.types()).toEqual(['remind']);
    gate.release();
    await advance(100);
    expect(world.types()).toEqual(['remind', 'archive']);
    expect(await world.stored(thread)).toMatchObject({ state: 'done', remindAt: null });
  });
});
