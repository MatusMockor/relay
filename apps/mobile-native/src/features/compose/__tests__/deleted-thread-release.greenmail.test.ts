import { localInvokeChannels } from '@relay/shared/ipc';
import type { ReplyRewrite } from '../../../../test/support/core-tap';
import { REPLY, seedReply, trashedReplyWorld } from '../../../../test/support/deleted-thread-world';
import type { Cleanups } from '../../../../test/support/send-world';

jest.setTimeout(90_000);

const DetailSchema = localInvokeChannels['local.threads.get'].output;

const withoutMessages: ReplyRewrite = (result) =>
  result.ok ? { ...result, data: { ...DetailSchema.parse(result.data), messages: [] } } : result;

describe('releasing sends after a deletion forever, against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('cancels the archive but keeps the references when the thread cannot be read', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'delivered');
    const before = await world.services.sends.journal.read(entry.id);
    world.tap.refuse('local.threads.get');

    await world.client.deleteThreadForever(thread.id);

    expect(await world.services.sends.journal.read(entry.id)).toEqual({
      ...before,
      replied: null,
      updatedAt: expect.any(String) as unknown,
    });
    expect(world.logs).toContain(
      `Sends replying to the deleted thread ${thread.id} kept their references, it could not be read`,
    );
  });

  it('releases the entries once the thread is confirmed gone', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');

    await world.client.deleteThreadForever(thread.id);

    expect(await world.services.sends.journal.read(entry.id)).toMatchObject({
      replied: null,
      thread: null,
      draft: { inReplyToThreadId: null, inReplyToMessageId: null },
    });
  });

  it('releases the entries when the thread is left without messages', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed', REPLY);
    world.tap.rewriteReplies('local.threads.get', withoutMessages);

    await world.client.deleteThreadForever(thread.id);

    expect(await world.services.sends.journal.read(entry.id)).toMatchObject({
      replied: null,
      thread: null,
      draft: { inReplyToThreadId: null, inReplyToMessageId: null },
    });
  });
});
