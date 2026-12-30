import { beforeEach, describe, expect, it } from 'vitest';
import type { RemoteChatMessage } from '../../src';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteMessage,
} from '../support/chat';

const DAY = 24 * 60;
const ENOUGH_CALLS = 300;

describe('chat thread paging', () => {
  let engine: ChatTestEngine;
  let cursors: (string | null)[];

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    cursors = [];
  });

  const answerWith = (messages: RemoteChatMessage[], nextOf: (cursor: string | null) => string) => {
    engine.provider.replies = (_access, { cursor }) => {
      cursors.push(cursor);
      return Promise.resolve({
        messages,
        incomplete: false,
        nextCursor: cursors.length < ENOUGH_CALLS ? nextOf(cursor) : null,
      });
    };
  };

  const open = async (root: RemoteChatMessage) => {
    const thread = await engine.services.messages.thread({
      conversationId: CHAT_CHANNEL_ID,
      threadTs: root.ts,
    });
    return thread.map(({ text }) => text);
  };

  it.each([
    ['repeats itself', () => 'a', [null, 'a']],
    ['goes around', (cursor: string | null) => (cursor === 'a' ? 'b' : 'a'), [null, 'a', 'b']],
  ])('ends when the cursor %s', async (_name, nextOf, expected) => {
    const root = remoteMessage(minutesBefore(40 * DAY), { text: 'koreň' });
    const reply = remoteMessage(minutesBefore(39 * DAY), { text: 'odpoveď', threadTs: root.ts });
    answerWith([root, reply], nextOf);

    expect(await open(root)).toEqual(['koreň', 'odpoveď']);
    expect(cursors).toEqual(expected);
  });

  it('keeps stored replies when it could not read the thread to its end', async () => {
    const root = remoteMessage(minutesBefore(9), { text: 'koreň' });
    const reply = remoteMessage(minutesBefore(8), { text: 'odpoveď', threadTs: root.ts });
    answerWith([root, reply], () => 'a');
    await open(root);
    engine.clock.advance(2 * 60_000);
    answerWith([root], () => 'a');

    expect(await open(root)).toEqual(['koreň', 'odpoveď']);
  });

  it('stops after a bounded number of pages', async () => {
    const root = remoteMessage(minutesBefore(9), { text: 'koreň' });
    answerWith([root], (cursor) => String(Number(cursor ?? '0') + 1));

    expect(await open(root)).toEqual(['koreň']);
    expect(cursors).toHaveLength(50);
  });
});
