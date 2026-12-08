import type { ThreadListParams } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadPage } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const ARCHIVE: ThreadListParams = { view: 'archive' };

const settledWithin = async (pending: Promise<ThreadPage>): Promise<boolean> => {
  const state = { settled: false };
  void pending.then(() => {
    state.settled = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  return state.settled;
};

describe('demo thread list gate', () => {
  it('answers after the gate opens and sees every request', async () => {
    const seen: ThreadListParams[] = [];
    const gate = { open: (): void => undefined };
    const opened = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const client = createDemoMailClient({
      threadList: {
        gate: (params) => {
          seen.push(params);
          return params.view === 'archive' ? opened : undefined;
        },
      },
    });
    const expected = await createDemoMailClient().listThreads(ARCHIVE);

    const held = client.listThreads(ARCHIVE);
    const inbox = await client.listThreads({ view: 'inbox' });

    expect(inbox.items.length).toBeGreaterThan(0);
    expect(await settledWithin(held)).toBe(false);
    gate.open();
    expect((await held).items.map(({ id }) => id)).toEqual(expected.items.map(({ id }) => id));
    expect(seen).toEqual([ARCHIVE, { view: 'inbox' }]);
  });

  it('answers from the state at the time the gate opens', async () => {
    const gate = { open: (): void => undefined };
    const opened = new Promise<void>((resolve) => {
      gate.open = resolve;
    });
    const client = createDemoMailClient({ threadList: { gate: () => opened } });
    const [account] = await client.listAccounts();
    expect(account).toBeDefined();
    if (account === undefined) {
      return;
    }

    const held = client.listThreads({ view: 'inbox', accountId: account.id });
    await client.removeAccount(account.id);
    gate.open();

    expect((await held).items).toEqual([]);
  });

  it('rejects when the gate rejects', async () => {
    const refusal = new Error('Jadro aplikácie nebeží.');
    const client = createDemoMailClient({ threadList: { gate: () => Promise.reject(refusal) } });

    await expect(client.listThreads(ARCHIVE)).rejects.toBe(refusal);
  });
});
