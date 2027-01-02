import { type AgentRunOpenRequest, ThreadIdSchema } from '@relay/shared/domain';
import type { NotificationOpened } from '@relay/shared/ipc';
import { describe, expect, it } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { AgentOpenRequests } from '../../src/main/native/agents/agent-open-requests';
import { ThreadOpenRequests } from '../../src/main/native/thread-open-requests';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { InMemoryIpc } from './in-memory-ipc';

const appMetadata = {
  name: 'Relay',
  version: '0.1.0',
  isPackaged: true,
  platform: 'darwin',
  electronVersion: '45.3.2',
};

let streamCounter = 0;
const nextStreamId = () => {
  streamCounter += 1;
  return `notification-stream-${String(streamCounter)}`;
};

const setup = () => {
  const threadOpens = new ThreadOpenRequests();
  const bridge = createRelayBridge(
    new InMemoryIpc(composeIpc({ app: appMetadata, threadOpens })),
    nextStreamId,
  );
  const received: NotificationOpened[] = [];
  const listen = () =>
    bridge.subscribe('app.notification.opened', {
      onEvent: (event) => {
        received.push(event);
      },
    });
  return { threadOpens, received, listen };
};

const settle = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

describe('opening an agent run from a notification over IPC', () => {
  it('keeps the last click until the window listens', async () => {
    const agentOpens = new AgentOpenRequests();
    const bridge = createRelayBridge(
      new InMemoryIpc(composeIpc({ app: appMetadata, agentOpens })),
      nextStreamId,
    );
    const received: AgentRunOpenRequest[] = [];
    agentOpens.request({ run: 't3:stroj/prve', work: null });
    agentOpens.request({ run: 't3:stroj/druhe', work: null });
    bridge.subscribe('local.agents.openRequested', { onEvent: (event) => received.push(event) });
    await settle();
    agentOpens.request({ run: null, work: null });
    await settle();

    expect(received).toEqual([
      { run: 't3:stroj/druhe', work: null },
      { run: null, work: null },
    ]);
  });
});

describe('opening a thread from a notification over IPC', () => {
  it('forwards a clicked notification to the subscribed renderer', async () => {
    const { threadOpens, received, listen } = setup();
    const unsubscribe = listen();
    await settle();
    threadOpens.request(ThreadIdSchema.parse('thr_1'));
    await settle();
    expect(received).toEqual([{ threadId: ThreadIdSchema.parse('thr_1') }]);
    unsubscribe();
  });

  it('keeps the last click until a renderer subscribes and delivers it once', async () => {
    const { threadOpens, received, listen } = setup();
    threadOpens.request(ThreadIdSchema.parse('thr_old'));
    threadOpens.request(ThreadIdSchema.parse('thr_new'));
    const first = listen();
    await settle();
    first();
    await settle();
    const second = listen();
    await settle();
    expect(received).toEqual([{ threadId: ThreadIdSchema.parse('thr_new') }]);
    second();
  });
});
