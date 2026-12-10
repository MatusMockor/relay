import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import {
  createLocalInvokeHandlers,
  createLocalStreamHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
} from '@relay/local-runtime/ipc';
import {
  createGreenMailAccount,
  deliverMail as deliverToGreenMail,
  type GreenMailAccount,
  imapAccountBody,
  startLocalCore,
} from '@relay/local-runtime/testing';
import type { AccountId, ThreadId } from '@relay/shared';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { expect, vi } from 'vitest';
import { type Fault, faultyBridge } from './faulty-bridge';
import { createRouterBridge } from './router-bridge';

export const QUESTION = 'Otázka k ponuke';

export type Cleanups = (() => Promise<void> | void)[];

export interface LocalSendWorld {
  readonly client: MailClient;
  readonly faults: Map<string, Fault>;
  readonly accountId: AccountId;
  readonly threadId: ThreadId;
  readonly mailbox: GreenMailAccount;
}

const startClient = (cleanups: Cleanups) => {
  const harness = startLocalCore();
  cleanups.push(() => harness.close());
  const { core } = harness;
  const deps = {
    userId: LOCAL_USER_ID,
    services: core.services,
    sync: core.sync,
    history: core.history,
    hub: core.hub,
  };
  const { bridge, faults } = faultyBridge(
    createRouterBridge(
      new IpcInvokeRouter(createLocalInvokeHandlers(deps)),
      new IpcStreamRouter(createLocalStreamHandlers(core.hub)),
    ),
  );
  const client = createLocalMailClient(bridge);
  cleanups.push(() => {
    client.dispose();
  });
  return { client, faults };
};

export const startLocalSendWorld = async (cleanups: Cleanups): Promise<LocalSendWorld> => {
  const sender = await createGreenMailAccount();
  cleanups.push(() => sender.remove());
  const asker = await createGreenMailAccount();
  cleanups.push(() => asker.remove());
  await deliverToGreenMail(sender, { from: asker.email, subject: QUESTION, text: 'Platí to?' });
  const { client, faults } = startClient(cleanups);
  const account = await client.createAccount(imapAccountBody(sender));
  const threadId = await vi.waitFor(
    async () => {
      await client.syncNow(account.id);
      const { items } = await client.listThreads({ view: 'inbox' });
      const [thread] = items;
      expect(thread?.subject).toBe(QUESTION);
      return (thread as NonNullable<typeof thread>).id;
    },
    { timeout: 20_000, interval: 200 },
  );
  return { client, faults, accountId: account.id, threadId, mailbox: sender };
};
