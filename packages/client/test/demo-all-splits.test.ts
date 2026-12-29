import { createDemoMailClient } from '@relay/client/demo';
import { expect, it } from 'vitest';

it('lists every split of the demo inbox only when asked', async () => {
  const client = createDemoMailClient();
  const main = await client.listThreads({ view: 'inbox', limit: 200 });
  const every = await client.listThreads({ view: 'inbox', allSplits: true, limit: 200 });
  const ids = every.items.map((thread) => thread.id);

  expect(main.items.every((thread) => thread.splitIds.length === 0)).toBe(true);
  expect(every.items.some((thread) => thread.splitIds.length > 0)).toBe(true);
  expect(every.items.every((thread) => thread.state === 'inbox')).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toEqual(expect.arrayContaining(main.items.map((thread) => thread.id)));
});
