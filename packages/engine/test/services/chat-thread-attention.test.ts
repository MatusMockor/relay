import type { ChatTs } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import type { RemoteChatConversation, RemoteChatMessage } from '../../src';
import {
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  CHAT_DIRECT_ID,
  type ChatTestEngine,
  createChatTestEngine,
  minutesBefore,
  remoteConversation,
  remoteMessage,
  tsOf,
} from '../support/chat';

const OWNER = 'U1';
const ROOT_TS = tsOf(minutesBefore(50));

const root = (overrides: Partial<RemoteChatMessage> = {}) =>
  remoteMessage(minutesBefore(50), { text: 'začiatok', ...overrides });

const reply = (minutes: number, text: string, overrides: Partial<RemoteChatMessage> = {}) =>
  remoteMessage(minutesBefore(minutes), { text, threadTs: ROOT_TS, ...overrides });

describe('chat attention in threads', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: true });
  });

  const receive = async (...messages: readonly RemoteChatMessage[]) => {
    for (const message of messages) {
      await engine.sync.applyLive(CHAT_CONNECTION_ID, {
        type: 'message',
        change: 'created',
        message,
      });
    }
  };

  const attention = async () =>
    (await engine.services.messages.attention()).map(({ message, isMention }) => [
      message.text,
      isMention,
    ]);

  const openThread = () =>
    engine.services.messages.thread({ conversationId: CHAT_CHANNEL_ID, threadTs: ROOT_TS });

  const readUpTo = (ts: ChatTs) =>
    engine.services.messages.markThreadRead({
      conversationId: CHAT_CHANNEL_ID,
      threadTs: ROOT_TS,
      ts,
    });

  const relist = async (overrides: Partial<RemoteChatConversation>) => {
    engine.provider.directory = [remoteConversation(overrides)];
    await engine.sync.syncConversations(CHAT_CONNECTION_ID);
  };

  it('shows a mention in a thread of someone else and nothing else from it', async () => {
    await receive(
      root(),
      reply(9, 'medzi nami'),
      reply(8, 'čo na to ty?', { mentionsSelf: true }),
      reply(7, 'ešte dodatok'),
    );

    expect(await attention()).toEqual([['čo na to ty?', true]]);
  });

  it.each([
    ['the stored start is own', [root({ authorId: OWNER })], {}],
    ['the owner wrote in it', [root(), reply(20, 'moja odpoveď', { authorId: OWNER })], {}],
    ['only the reply knows who started it', [], { threadIsOwn: true }],
  ])('shows a plain reply when %s', async (_name, known, overrides) => {
    await receive(...known, reply(9, 'hotovo', overrides));

    expect(await attention()).toEqual([['hotovo', false]]);
  });

  it('shows a plain reply in a direct conversation', async () => {
    await receive(reply(9, 'vo vlákne', { externalId: 'D1' }));

    const [item] = await engine.services.messages.attention();
    expect(item?.message).toMatchObject({ conversationId: CHAT_DIRECT_ID, threadTs: ROOT_TS });
  });

  it('keeps one row for a thread and prefers the mention', async () => {
    await receive(
      root({ authorId: OWNER }),
      reply(9, 'zmienka', { mentionsSelf: true }),
      reply(8, 'novšia odpoveď'),
    );

    expect(await attention()).toEqual([['zmienka', true]]);
  });

  it('leaves the list when the thread is read here and returns with a newer reply', async () => {
    await receive(root({ authorId: OWNER }), reply(9, 'prvá'), reply(8, 'druhá'));
    const calls = engine.provider.calls.length;
    engine.events.clear();

    await readUpTo(tsOf(minutesBefore(9)));
    expect(await attention()).toEqual([['druhá', false]]);
    await readUpTo(tsOf(minutesBefore(8)));

    expect(await attention()).toEqual([]);
    expect(engine.provider.calls).toHaveLength(calls);
    expect(engine.events.published).toEqual([
      { type: 'conversation.changed', conversationId: CHAT_CHANNEL_ID },
      { type: 'conversation.changed', conversationId: CHAT_CHANNEL_ID },
    ]);
    await receive(reply(8, 'druhá'), reply(7, 'tretia'));
    expect(await attention()).toEqual([['tretia', false]]);
  });

  it('stays silent when there is nothing to read', async () => {
    await receive(root(), reply(9, 'medzi nami'));
    engine.events.clear();

    await readUpTo(tsOf(minutesBefore(9)));

    expect(engine.events.published).toEqual([]);
  });

  it('leaves the list when the owner answers in the thread here', async () => {
    await receive(root(), reply(9, 'čo ty?', { mentionsSelf: true }));
    expect(await attention()).toHaveLength(1);

    await engine.services.messages.send({
      conversationId: CHAT_CHANNEL_ID,
      threadTs: ROOT_TS,
      text: 'Súhlasím',
      alsoInChannel: false,
    });

    expect(await attention()).toEqual([]);
  });

  it('leaves the list after an answer from another client, also when it arrives first', async () => {
    await receive(
      root(),
      reply(9, 'čo ty?', { mentionsSelf: true }),
      reply(5, 'súhlasím', { authorId: OWNER }),
      reply(6, 'neskoro doručené', { mentionsSelf: true }),
    );

    expect(await attention()).toEqual([]);
  });

  it('keeps the thread after an answer elsewhere in the channel', async () => {
    await receive(
      root(),
      reply(9, 'čo ty?', { mentionsSelf: true }),
      remoteMessage(minutesBefore(5), { text: 'iná téma', authorId: OWNER }),
    );

    expect(await attention()).toEqual([['čo ty?', true]]);
  });

  it('follows the read position that comes with a loaded thread', async () => {
    const waiting = reply(9, 'čo ty?', { mentionsSelf: true });
    await receive(root(), waiting);
    engine.provider.messages = [root({ replyCount: 1 }), waiting];
    await openThread();
    expect(await attention()).toHaveLength(1);

    engine.clock.advance(2 * 60_000);
    engine.provider.messages = [root({ replyCount: 1, threadReadTs: waiting.ts }), waiting];
    await openThread();

    expect(await attention()).toEqual([]);
  });

  it('does not flood the list with replies loaded from the history of a thread', async () => {
    engine.provider.messages = [
      root({ authorId: OWNER, replyCount: 2 }),
      reply(40, 'stará odpoveď', { threadIsOwn: true }),
      reply(39, 'stará zmienka', { mentionsSelf: true }),
    ];

    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    await openThread();

    expect(await attention()).toEqual([]);
  });

  it('forgets a removed reply', async () => {
    const waiting = reply(9, 'čo ty?', { mentionsSelf: true });
    await receive(root(), waiting);

    await engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'messageRemoved',
      externalId: 'C1',
      ts: waiting.ts,
      threadTs: ROOT_TS,
    });

    expect(await attention()).toEqual([]);
  });

  it('keeps only mentions from a muted conversation', async () => {
    await relist({ muted: true });
    await receive(root({ authorId: OWNER }), reply(9, 'odpoveď'));
    expect(await attention()).toEqual([]);

    await receive(reply(8, 'zmienka', { mentionsSelf: true }));

    expect(await attention()).toEqual([['zmienka', true]]);
  });

  it('leaves out archived and hidden conversations', async () => {
    await receive(root(), reply(9, 'čo ty?', { mentionsSelf: true }));
    await engine.services.connections.update({ id: CHAT_CONNECTION_ID, showAll: false });
    expect(await attention()).toEqual([]);
    await engine.services.conversations.setVisible({ id: CHAT_CHANNEL_ID, visible: true });
    expect(await attention()).toHaveLength(1);

    await relist({ archived: true });

    expect(await attention()).toEqual([]);
  });

  it('follows the channel for a reply that was sent to it too', async () => {
    const shared = reply(9, 'aj do kanála', { alsoInChannel: true });
    await receive(root({ authorId: OWNER }), shared);
    expect(await attention()).toEqual([['aj do kanála', false]]);

    await engine.services.messages.markRead({ conversationId: CHAT_CHANNEL_ID, ts: shared.ts });

    expect(await attention()).toEqual([]);
  });
});
