import { createDemoMailClient } from '@relay/client/demo';
import { type RealtimeEvent, ThreadIdSchema } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const MISSING = ThreadIdSchema.parse('thread-missing');

describe('demo mail client delete forever', () => {
  it('removes a trashed thread and announces it', async () => {
    const client = createDemoMailClient();
    const { items } = await client.listThreads({ view: 'inbox' });
    const [thread] = items;
    expect(thread).toBeDefined();
    const threadId = thread?.id ?? MISSING;
    const events: RealtimeEvent[] = [];
    client.subscribe((event) => events.push(event));
    await client.applyThreadAction(threadId, { type: 'trash' });

    const result = await client.deleteThreadForever(threadId);

    expect(result).toMatchObject({ threadId, kept: 0, unknown: 0, thread: null });
    expect(result.deleted).toBeGreaterThan(0);
    await expect(client.getThread(threadId)).rejects.toMatchObject({ code: 'not_found' });
    await Promise.resolve();
    expect(events.map((event) => event.type)).toContain('thread.removed');
  });

  it('refuses a thread that is not in Trash or Spam', async () => {
    const client = createDemoMailClient();
    const { items } = await client.listThreads({ view: 'inbox' });
    const threadId = items[0]?.id ?? MISSING;

    await expect(client.deleteThreadForever(threadId)).rejects.toMatchObject({
      code: 'validation_failed',
    });
    await expect(client.getThread(threadId)).resolves.toMatchObject({ thread: { id: threadId } });
  });
});
