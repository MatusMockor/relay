import { createDemoMailClient } from '@relay/client/demo';
import { describe, expect, it } from 'vitest';

describe('demo mail client', () => {
  it('lists the demo inbox through the public entry', async () => {
    const { items } = await createDemoMailClient().listThreads({ view: 'inbox' });

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((thread) => thread.state === 'inbox')).toBe(true);
  });
});
