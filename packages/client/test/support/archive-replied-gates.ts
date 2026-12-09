import type { MailClient } from '@relay/client';
import type { ThreadAction } from '@relay/shared';

export interface Hold {
  readonly released: Promise<void>;
  readonly release: () => void;
}

export const hold = (): Hold => {
  const state = { release: (): void => undefined };
  const released = new Promise<void>((resolve) => {
    state.release = resolve;
  });
  return {
    released,
    release: () => {
      state.release();
    },
  };
};

export const waitingFor =
  (type: ThreadAction['type'], released: Promise<void>, error?: string) =>
  async (action: ThreadAction): Promise<void> => {
    if (action.type !== type) {
      return;
    }
    await released;
    await (error === undefined ? Promise.resolve() : Promise.reject(new Error(error)));
  };

export interface HeldReads {
  held: boolean;
  count: number;
}

export const heldReads =
  (reads: HeldReads, released: Promise<void>) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: async (id) => {
      const detail = structuredClone(await client.getThread(id));
      if (reads.held) {
        reads.count += 1;
        await released;
      }
      return detail;
    },
  });

export const failingReads =
  (reads: { fail: boolean }) =>
  (client: MailClient): MailClient => ({
    ...client,
    getThread: (id) => (reads.fail ? Promise.reject(new Error('Nejde to')) : client.getThread(id)),
  });
