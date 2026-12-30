import { type ChatTs, compareChatTs } from '@relay/shared/domain';
import type { RemoteChatMessage } from '../../../src';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  minutesBefore,
  remoteMessage,
  tsOf,
} from './chat-fixtures';
import type { ChatTestEngine } from './chat-test-engine';

export const THREAD_OWNER = 'U1';
export const THREAD_ROOT_TS = tsOf(minutesBefore(50));

export const threadRoot = (overrides: Partial<RemoteChatMessage> = {}): RemoteChatMessage =>
  remoteMessage(minutesBefore(50), { text: 'začiatok', ...overrides });

export const threadReply = (
  minutes: number,
  text: string,
  overrides: Partial<RemoteChatMessage> = {},
): RemoteChatMessage =>
  remoteMessage(minutesBefore(minutes), { text, threadTs: THREAD_ROOT_TS, ...overrides });

export const threadSteps = (engine: () => ChatTestEngine) => {
  const deliver = async (change: 'created' | 'updated', messages: readonly RemoteChatMessage[]) => {
    for (const message of messages) {
      await engine().sync.applyLive(CHAT_CONNECTION_ID, { type: 'message', change, message });
    }
  };
  return {
    receive: (...messages: readonly RemoteChatMessage[]) => deliver('created', messages),
    edit: (...messages: readonly RemoteChatMessage[]) => deliver('updated', messages),
    attention: async () =>
      (await engine().services.messages.attention()).map(({ message, isMention }) => [
        message.text,
        isMention,
      ]),
    openThread: () =>
      engine().services.messages.thread({
        conversationId: CHAT_CHANNEL_ID,
        threadTs: THREAD_ROOT_TS,
      }),
    loadThread: (...messages: readonly RemoteChatMessage[]) => {
      const current = engine();
      current.clock.advance(2 * 60_000);
      current.provider.messages = [...messages].sort((left, right) =>
        compareChatTs(left.ts, right.ts),
      );
      return current.services.messages.thread({
        conversationId: CHAT_CHANNEL_ID,
        threadTs: THREAD_ROOT_TS,
      });
    },
    readUpTo: (ts: ChatTs) =>
      engine().services.messages.markThreadRead({
        conversationId: CHAT_CHANNEL_ID,
        threadTs: THREAD_ROOT_TS,
        ts,
      }),
  };
};
