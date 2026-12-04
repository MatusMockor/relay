// @vitest-environment node
import type { MailClient } from '@relay/client';
import { blobAttachmentFile, createLocalMailClient } from '@relay/client/local';
import {
  createLocalMailHandlers,
  createLocalStreamHandlers,
  IpcInvokeRouter,
  IpcStreamRouter,
} from '@relay/local-runtime/ipc';
import { type LocalCoreHarness, startLocalCore } from '@relay/local-runtime/testing';
import { AccountIdSchema } from '@relay/shared/domain';
import type { RelayBridge } from '@relay/shared/ipc';
import type { RealtimeEvent } from '@relay/shared/realtime';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRouterBridge } from '../support/router-bridge';

const accountStatus: RealtimeEvent = {
  type: 'account.status',
  at: '2026-12-03T10:00:00.000Z',
  data: {
    accountId: AccountIdSchema.parse('acc_1'),
    status: 'syncing',
    lastSyncedAt: null,
    error: null,
  },
};

const RETRY_DELAYS_MS = [5, 10];

const settle = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

describe('local mail client event recovery', () => {
  let harness: LocalCoreHarness;
  let streams: IpcStreamRouter;
  let bridge: RelayBridge;
  let core: { running: boolean };
  let client: MailClient | null;

  beforeEach(() => {
    harness = startLocalCore();
    const { core: localCore } = harness;
    const deps = {
      userId: LOCAL_USER_ID,
      services: localCore.services,
      sync: localCore.sync,
      history: localCore.history,
      hub: localCore.hub,
    };
    streams = new IpcStreamRouter(createLocalStreamHandlers(localCore.hub));
    core = { running: true };
    bridge = {
      ...createRouterBridge(new IpcInvokeRouter(createLocalMailHandlers(deps)), streams),
      isRunning: () => core.running,
    };
    client = null;
  });

  afterEach(async () => {
    client?.dispose();
    await harness.close();
  });

  interface StartedClient {
    readonly baseline: number;
    readonly events: RealtimeEvent[];
    readonly reconnects: string[];
  }

  const startClient = async (): Promise<StartedClient> => {
    const baseline = harness.core.hub.listenerCount;
    const events: RealtimeEvent[] = [];
    const reconnects: string[] = [];
    client = createLocalMailClient(bridge, blobAttachmentFile, {
      eventRetryDelaysMs: RETRY_DELAYS_MS,
    });
    client.subscribe((event) => events.push(event));
    client.onRealtimeConnected(() => reconnects.push('connected'));
    await expect.poll(() => harness.core.hub.listenerCount).toBeGreaterThan(baseline);
    return { baseline, events, reconnects };
  };

  it('resubscribes after the events stream ends and announces the reconnect', async () => {
    const { baseline, events, reconnects } = await startClient();

    streams.cancelAll();
    await expect.poll(() => reconnects).toEqual(['connected']);

    await expect.poll(() => harness.core.hub.listenerCount).toBe(baseline + 1);
    harness.core.hub.publish(accountStatus);
    await expect.poll(() => events).toEqual([accountStatus]);
  });

  it('stops resubscribing once the bridge has halted', async () => {
    const { baseline, reconnects } = await startClient();

    core.running = false;
    streams.cancelAll();
    await settle(40);

    expect(harness.core.hub.listenerCount).toBe(baseline);
    expect(reconnects).toEqual([]);
  });

  it('cancels a pending resubscribe when the client is disposed', async () => {
    const { baseline, reconnects } = await startClient();

    streams.cancelAll();
    client?.dispose();
    client = null;
    await settle(40);

    expect(harness.core.hub.listenerCount).toBe(baseline);
    expect(reconnects).toEqual([]);
  });
});
