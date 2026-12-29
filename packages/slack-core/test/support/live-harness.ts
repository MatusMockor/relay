import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import type { SlackChatProviderOptions } from '../../src';
import {
  accessOf,
  channel,
  directMessage,
  providerFor,
  type RecordedListener,
  recordingListener,
  slackMessage,
  slackUser,
} from './slack';

export interface LiveHarness {
  readonly stub: SlackStub;
  open(options?: SlackChatProviderOptions): Promise<RecordedListener>;
  closeSession(): Promise<void>;
  close(): Promise<void>;
}

export const messageEvent = (index: number, extra: object = {}) => ({
  channel: 'C1',
  channel_type: 'channel',
  ...slackMessage(index, extra),
});

export const startLiveHarness = async (): Promise<LiveHarness> => {
  const stub = await startSlackStub();
  stub.users.push(slackUser('U1ALICE', 'Alica'));
  stub.conversations.push(channel('C1', 'general'), directMessage('D1', 'U1ALICE'));
  const closers: (() => Promise<void>)[] = [];
  const closeSession = async () => {
    await Promise.all(closers.splice(0).map((close) => close()));
  };
  return {
    stub,
    open: async (options = {}) => {
      const listener = recordingListener();
      const session = await providerFor(stub, options).openLive(accessOf(stub), listener);
      closers.push(() => session.close());
      return listener;
    },
    closeSession,
    close: async () => {
      await closeSession();
      await stub.close();
    },
  };
};
