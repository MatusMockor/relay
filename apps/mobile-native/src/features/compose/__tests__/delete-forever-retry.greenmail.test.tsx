import { z } from 'zod';
import {
  expectDelivered,
  sendUnsentReply,
  sentDrafts,
} from '../../../../test/support/deleted-thread-sends';
import { seedReply, trashedReplyWorld } from '../../../../test/support/deleted-thread-world';
import { launchApp } from '../../../../test/support/recovery-driver';
import { renderApp } from '../../../../test/support/render-app';
import { flushSends } from '../../../../test/support/send-driver';
import { type Cleanups, newAppProcess } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const SentThreadSchema = z.object({
  draft: z.object({ inReplyToThreadId: z.string().nullable() }),
});

describe('resending a reply without its deleted parent, against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('settles the rejected reply with its parent when the thread read never answers', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');
    await world.core.deleteThreadForever(thread.id);
    const app = newAppProcess(world.core, world.folder, world.logs, { survivorReadMs: 200 });
    await renderApp(app.client, app.services);
    const id = await sendUnsentReply(app);
    const held = world.tap.holdReply('local.threads.get');
    cleanups.push(held.release);

    await flushSends(app.services);
    await held.reached;

    expect(await app.services.sends.journal.read(id)).toMatchObject({
      state: 'failed',
      draft: { inReplyToMessageId: entry.draft.inReplyToMessageId },
    });
    expect(sentDrafts(trashed)).toHaveLength(1);
  });

  it('resends without the thread when it was deleted forever while its read ran', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world, thread } = trashed;
    await seedReply(trashed, 'failed');
    await world.core.deleteThreadForever(thread.id);
    const app = await launchApp(world);
    await sendUnsentReply(app);
    const held = world.tap.holdReply('local.threads.get');
    cleanups.push(held.release);

    const flushing = flushSends(app.services);
    await held.reached;
    app.services.sends.releases.record({ threadId: thread.id, survivors: null }, null);
    held.release();
    await flushing;

    await expectDelivered(trashed, app);
    const threads = world.tap
      .calls('local.send')
      .map((input) => SentThreadSchema.parse(input).draft.inReplyToThreadId);
    expect(threads).toEqual([thread.id, null]);
  });
});
