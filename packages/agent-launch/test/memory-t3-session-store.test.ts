import { describe, expect, it } from 'vitest';
import type { T3Session } from '../src';
import { FixedClock, MemoryT3SessionStore } from './support';

const session: T3Session = {
  accessToken: 'test-token',
  expiresAt: '2027-01-28T10:00:00.000Z',
  environmentId: 'env-1',
  resource: 'http://127.0.0.1:3773/mcp',
  grantedMode: 'approval-required',
};

describe('MemoryT3SessionStore', () => {
  it('loads what was saved and nothing after clear', async () => {
    const store = new MemoryT3SessionStore();
    expect(await store.load()).toBeNull();

    await store.save(session);
    expect(await store.load()).toEqual(session);

    await store.clear();
    expect(await store.load()).toBeNull();
  });

  it('can start with a session', async () => {
    expect(await new MemoryT3SessionStore(session).load()).toEqual(session);
  });
});

describe('FixedClock', () => {
  it('stands still until it is advanced', () => {
    const clock = new FixedClock('2026-12-29T10:00:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-12-29T10:00:00.000Z');
    expect(clock.now().toISOString()).toBe('2026-12-29T10:00:00.000Z');

    clock.advance(60_000);
    expect(clock.now().toISOString()).toBe('2026-12-29T10:01:00.000Z');
  });
});
