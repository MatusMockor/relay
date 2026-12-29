import {
  type NotificationOpened,
  slackConnectionId,
  chatConversationId,
  ThreadIdSchema,
} from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { composeIpc } from '../../src/main/composition/compose-ipc';
import { ThreadOpenRequests } from '../../src/main/native/thread-open-requests';
import { createRelayBridge } from '../../src/preload/create-bridge';
import { createElectronPlatform } from '../../src/renderer/src/platform/ElectronPlatform';
import { InMemoryIpc } from '../main/in-memory-ipc';

const appMetadata = {
  name: 'Relay',
  version: '0.1.0',
  isPackaged: true,
  platform: 'darwin',
  electronVersion: '45.3.2',
};

let streams = 0;

const startDesktop = () => {
  const threadOpens = new ThreadOpenRequests();
  const bridge = createRelayBridge(
    new InMemoryIpc(composeIpc({ app: appMetadata, threadOpens })),
    () => {
      streams += 1;
      return `notification-open-${String(streams)}`;
    },
  );
  const received: string[] = [];
  const listener = (name: string) => (target: NotificationOpened) => {
    received.push(`${name}:${'threadId' in target ? target.threadId : JSON.stringify(target)}`);
  };
  return { threadOpens, platform: createElectronPlatform(bridge), received, listener };
};

const settle = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

const THREAD = ThreadIdSchema.parse('thr_clicked');

describe('notification clicks reaching the renderer over IPC', () => {
  it('delivers a click made before the window listened once a remounted listener is back', async () => {
    const { threadOpens, platform, received, listener } = startDesktop();
    threadOpens.request(THREAD);
    const strictModeCleanup = platform.subscribeToNotificationOpens(listener('first'));
    strictModeCleanup();
    const stop = platform.subscribeToNotificationOpens(listener('second'));
    await settle();
    expect(received).toEqual(['second:thr_clicked']);
    stop();
  });

  it('keeps a click that arrives between an unsubscribe and the next subscribe', async () => {
    const { threadOpens, platform, received, listener } = startDesktop();
    threadOpens.request(THREAD);
    platform.subscribeToNotificationOpens(listener('first'))();
    await settle();
    expect(received).toEqual([]);
    const stop = platform.subscribeToNotificationOpens(listener('second'));
    expect(received).toEqual(['second:thr_clicked']);
    stop();
  });

  it('forwards later clicks to the active listener only', async () => {
    const { threadOpens, platform, received, listener } = startDesktop();
    const stop = platform.subscribeToNotificationOpens(listener('shell'));
    await settle();
    threadOpens.request(THREAD);
    await settle();
    expect(received).toEqual(['shell:thr_clicked']);
    stop();
  });

  it('delivers a clicked chat message with its conversation and thread', async () => {
    const { threadOpens, platform, received, listener } = startDesktop();
    const target = {
      conversationId: chatConversationId(slackConnectionId('T1', 'U1'), 'C1'),
      threadTs: '1798531200.000100',
    };
    threadOpens.requestConversation(target);
    const stop = platform.subscribeToNotificationOpens(listener('shell'));
    await settle();
    expect(received).toEqual([`shell:${JSON.stringify(target)}`]);
    stop();
  });
});
