import { beforeEach, describe, expect, it } from 'vitest';
import type { RemoteChatMessage } from '../../src';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteMessage,
} from '../support/chat';

const ENOUGH_CALLS = 400;

describe('chat catch up over a broken cursor', () => {
  let engine: ChatTestEngine;
  let cursors: (string | null)[];

  const first = remoteMessage(minutesBefore(50), { text: 'prvá' });
  const second = remoteMessage(minutesBefore(40), { text: 'druhá' });
  const newest = remoteMessage(minutesBefore(5), { text: 'nová' });

  const catchUp = () => engine.sync.syncConversation(CHAT_CHANNEL_ID);

  const storedTexts = async () => {
    const page = await engine.repositories.messages.page({
      conversationId: CHAT_CHANNEL_ID,
      before: null,
      limit: 100,
    });
    return page.messages.map(({ text }) => text);
  };

  const position = async () =>
    (await engine.repositories.syncStates.find(CHAT_CHANNEL_ID))?.newestTs ?? null;

  const answerWith = (messages: RemoteChatMessage[], nextOf: (cursor: string | null) => string) => {
    const { provider } = engine;
    const history = provider.history.bind(provider);
    cursors = [];
    provider.history = (_access, { cursor }) => {
      cursors.push(cursor);
      const nextCursor = cursors.length < ENOUGH_CALLS ? nextOf(cursor) : null;
      return Promise.resolve({ messages, incomplete: false, nextCursor });
    };
    return () => {
      provider.history = history;
    };
  };

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    engine.provider.messages = [first, second];
    await catchUp();
  });

  it.each([
    ['repeats itself', () => 'a', [null, 'a']],
    ['goes around', (cursor: string | null) => (cursor === 'a' ? 'b' : 'a'), [null, 'a', 'b']],
  ])('ends when the cursor %s and removes nothing', async (_name, nextOf, expected) => {
    answerWith([newest], nextOf);

    expect(await catchUp()).toBe(expected.length);

    expect(cursors).toEqual(expected);
    expect(await storedTexts()).toEqual(['prvá', 'druhá', 'nová']);
    expect(await position()).toBe(second.ts);
  });

  it('fills the gap and removes what is gone once the cursor works again', async () => {
    const repair = answerWith([newest], () => 'a');
    await catchUp();
    repair();
    const missed = remoteMessage(minutesBefore(20), { text: 'zmeškaná' });
    engine.provider.messages = [first, missed, newest];

    await catchUp();

    expect(await storedTexts()).toEqual(['prvá', 'zmeškaná', 'nová']);
    expect(await position()).toBe(newest.ts);
  });

  it('stops after a bounded number of pages', async () => {
    answerWith([newest], (cursor) => String(Number(cursor ?? '0') + 1));

    expect(await catchUp()).toBe(200);
    expect(await storedTexts()).toEqual(['prvá', 'druhá', 'nová']);
  });
});
