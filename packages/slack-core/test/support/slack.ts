import type { SlackStub, SlackStubMessage } from '@relay/config/test-infra';
import type { ChatAccess, ChatLiveEvent, ChatLiveListener } from '@relay/engine';
import { slackConnectionId } from '@relay/shared/domain';
import {
  SlackChatProvider,
  type SlackChatProviderOptions,
  type SlackNetworkPolicy,
} from '../../src';
import { SlackWebClient, type SlackWebClientOptions } from '../../src/api/slack-web-client';

export const FAST_WEB: SlackWebClientOptions = {
  retryDelaysMs: [10, 10],
  backgroundIntervalMs: 0,
  sendPace: { channelIntervalMs: 0, workspaceIntervalMs: 0 },
};

export const stubNetwork = (stub: SlackStub): SlackNetworkPolicy => ({
  apiUrl: stub.apiUrl,
  isSocketUrl: (url) => url.protocol === 'ws:' && url.port === String(stub.socket.port),
  isFileUrl: (url) => url.origin === stub.url,
  isRedirectUrl: (url) => url.protocol === 'http:' && url.hostname === '127.0.0.1',
});

export const tokensOf = (stub: SlackStub) => ({
  userToken: stub.self.userToken,
  appToken: stub.self.appToken,
});

export const accessOf = (stub: SlackStub): ChatAccess => ({
  connectionId: slackConnectionId(stub.team.id, stub.self.userId),
  connectedAt: '2026-12-29T08:00:00.000Z',
  externalWorkspaceId: stub.team.id,
  selfMemberId: stub.self.userId,
  credentials: { provider: 'slack', ...tokensOf(stub) },
});

export const webClientFor = (stub: SlackStub, options: SlackWebClientOptions = {}) =>
  new SlackWebClient(stubNetwork(stub), { ...FAST_WEB, ...options });

export const providerFor = (stub: SlackStub, options: SlackChatProviderOptions = {}) =>
  new SlackChatProvider({
    network: stubNetwork(stub),
    web: FAST_WEB,
    socket: {
      helloTimeoutMs: 300,
      reconnect: { firstDelayMs: 10, maxDelayMs: 20, stableAfterMs: 0 },
    },
    ...options,
  });

export const slackUser = (id: string, displayName: string, extra: object = {}) => ({
  id,
  name: displayName.toLowerCase(),
  real_name: displayName,
  profile: { display_name: displayName, image_72: `https://avatars.slack.test/${id}.png` },
  ...extra,
});

export const channel = (id: string, name: string, extra: object = {}) => ({
  id,
  name,
  is_channel: true,
  is_member: true,
  ...extra,
});

export const directMessage = (id: string, user: string, extra: object = {}) => ({
  id,
  user,
  is_im: true,
  ...extra,
});

export const slackTs = (index: number): string => `1798540000.${String(index).padStart(6, '0')}`;

export const slackMessage = (index: number, extra: object = {}): SlackStubMessage => ({
  type: 'message',
  ts: slackTs(index),
  user: 'U1ALICE',
  text: `Správa ${index}`,
  ...extra,
});

export interface RecordedListener extends ChatLiveListener {
  readonly events: ChatLiveEvent[];
  readonly closed: (Error | null)[];
  readonly interruptions: Error[];
  readonly restored: { count: number };
}

export const recordingListener = (): RecordedListener => {
  const events: ChatLiveEvent[] = [];
  const closed: (Error | null)[] = [];
  const interruptions: Error[] = [];
  const restored = { count: 0 };
  return {
    events,
    closed,
    interruptions,
    restored,
    onEvent: (event) => {
      events.push(event);
    },
    onClosed: (error) => {
      closed.push(error);
    },
    onInterrupted: (error) => {
      interruptions.push(error);
    },
    onRestored: () => {
      restored.count += 1;
    },
  };
};
