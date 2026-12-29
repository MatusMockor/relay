import type { SendChatMessageInput } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { DeliveryUncertainError, ForbiddenError, NotFoundError, ProviderError } from '../../src';
import {
  CHAT_ACCOUNT,
  CHAT_CHANNEL_ID,
  CHAT_CONNECTION_ID,
  type ChatTestEngine,
  createChatTestEngine,
  messageIdOf,
  minutesBefore,
  remoteMessage,
  tsOf,
} from '../support/chat';

const MESSAGE: SendChatMessageInput = {
  conversationId: CHAT_CHANNEL_ID,
  threadTs: null,
  text: 'Pozri, <@U2>, na *toto*',
  alsoInChannel: false,
};

const uncertain = new DeliveryUncertainError('Slack nepotvrdil odoslanie');

describe('chat writing', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  it('sends a message, stores it and announces it', async () => {
    const result = await engine.services.messages.send(MESSAGE);

    expect(result).toMatchObject({ status: 'sent', message: { isOwn: true, authorName: 'Alica' } });
    expect(engine.repositories.tables.messages.size).toBe(1);
    expect(engine.events.published).toContainEqual({
      type: 'messages.changed',
      conversationId: CHAT_CHANNEL_ID,
      threadTs: null,
    });
  });

  it('finds a message whose confirmation was lost and does not send it again', async () => {
    engine.provider.lostReply = { delivered: true, error: uncertain };

    const result = await engine.services.messages.send(MESSAGE);

    expect(result).toMatchObject({ status: 'sent', message: { isOwn: true } });
    expect(engine.provider.count('send')).toBe(1);
  });

  it('reports an uncertain send when the message is not in the history', async () => {
    engine.provider.lostReply = { delivered: false, error: uncertain };

    expect(await engine.services.messages.send(MESSAGE)).toEqual({ status: 'uncertain' });
    expect(engine.provider.count('send')).toBe(1);
  });

  it('does not mistake an earlier identical message for the lost one', async () => {
    await engine.services.messages.send(MESSAGE);
    engine.clock.advance(1_000);
    engine.provider.lostReply = { delivered: false, error: uncertain };

    expect(await engine.services.messages.send(MESSAGE)).toEqual({ status: 'uncertain' });
  });

  it('stays uncertain when the check of the history fails too', async () => {
    engine.provider.lostReply = { delivered: true, error: uncertain };
    engine.provider.failures.set('history', new ProviderError('Výpadok'));

    expect(await engine.services.messages.send(MESSAGE)).toEqual({ status: 'uncertain' });
  });

  it('treats an unknown provider failure as uncertain', async () => {
    engine.provider.lostReply = { delivered: false, error: new TypeError('boom') };

    expect(await engine.services.messages.send(MESSAGE)).toEqual({ status: 'uncertain' });
  });

  it('passes on a send that was certainly refused', async () => {
    engine.provider.failures.set('send', new ForbiddenError('Kanál je archivovaný'));

    await expect(engine.services.messages.send(MESSAGE)).rejects.toBeInstanceOf(ForbiddenError);
    expect(engine.provider.count('history')).toBe(0);
  });

  it('confirms a sent message even when its processing fails', async () => {
    engine.events.failure = new Error('okno je zavreté');

    expect(await engine.services.messages.send(MESSAGE)).toMatchObject({ status: 'sent' });
  });

  it('counts a reply on its root', async () => {
    const root = remoteMessage(minutesBefore(5));
    engine.provider.messages = [root];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    await engine.services.messages.send({ ...MESSAGE, threadTs: root.ts });

    expect(
      await engine.repositories.messages.findById(messageIdOf(CHAT_CHANNEL_ID, root.ts)),
    ).toMatchObject({ replyCount: 1, latestReplyAt: engine.clock.now().toISOString() });
    expect(engine.events.published).toContainEqual({
      type: 'messages.changed',
      conversationId: CHAT_CHANNEL_ID,
      threadTs: root.ts,
    });
  });

  it('edits an own message and keeps its reactions', async () => {
    const own = remoteMessage(minutesBefore(5), {
      authorId: 'U1',
      reactions: [{ name: 'tada', count: 1, memberIds: ['U2'] }],
    });
    engine.provider.messages = [own];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    const edited = await engine.services.messages.edit({
      messageId: messageIdOf(CHAT_CHANNEL_ID, own.ts),
      text: 'nový text',
    });

    expect(edited).toMatchObject({
      text: 'nový text',
      editedAt: engine.clock.now().toISOString(),
      reactions: [{ name: 'tada', count: 1, mine: false }],
    });
  });

  it('refuses to edit or remove messages of others before calling the provider', async () => {
    const foreign = remoteMessage(minutesBefore(5));
    engine.provider.messages = [foreign];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const messageId = messageIdOf(CHAT_CHANNEL_ID, foreign.ts);

    await expect(
      engine.services.messages.edit({ messageId, text: 'cudzia' }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(engine.services.messages.remove({ messageId })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(engine.provider.count('edit') + engine.provider.count('remove')).toBe(0);
  });

  it('checks the author at the provider when the message is not stored', async () => {
    const foreign = remoteMessage(minutesBefore(60 * 24 * 40));
    engine.provider.messages = [foreign];

    await expect(
      engine.services.messages.remove({ messageId: messageIdOf(CHAT_CHANNEL_ID, foreign.ts) }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      engine.services.messages.remove({
        messageId: messageIdOf(CHAT_CHANNEL_ID, tsOf(minutesBefore(1))),
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('keeps an own message when an unreadable page cannot confirm its removal', async () => {
    const own = remoteMessage(minutesBefore(5), { authorId: 'U1' });
    engine.provider.messages = [own];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.unreadable.add(own.ts);
    engine.provider.failures.set('remove', new NotFoundError('Slack', 'message_not_found'));
    const messageId = messageIdOf(CHAT_CHANNEL_ID, own.ts);

    await expect(engine.services.messages.remove({ messageId })).rejects.toBeInstanceOf(
      NotFoundError,
    );

    expect(await engine.repositories.messages.findById(messageId)).toMatchObject({ text: 'Ahoj' });
  });

  it('tells the provider which thread a reply belongs to', async () => {
    const root = remoteMessage(minutesBefore(5));
    const reply = remoteMessage(minutesBefore(4), { threadTs: root.ts, authorId: 'U1' });
    engine.provider.messages = [root, reply];
    await engine.services.messages.thread({ conversationId: CHAT_CHANNEL_ID, threadTs: root.ts });
    const messageId = messageIdOf(CHAT_CHANNEL_ID, reply.ts);
    const location = { externalId: 'C1', ts: reply.ts, threadTs: root.ts };

    await engine.services.messages.edit({ messageId, text: 'Oprava' });
    await engine.services.messages.remove({ messageId });

    expect(engine.provider.requests('edit')).toEqual([{ ...location, text: 'Oprava' }]);
    expect(engine.provider.requests('remove')).toEqual([location]);
  });

  it('removes an own message even when the provider no longer has it', async () => {
    const own = remoteMessage(minutesBefore(5), { authorId: 'U1' });
    engine.provider.messages = [own];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.messages = [];
    engine.provider.failures.set('remove', new NotFoundError('Slack', 'message_not_found'));

    await engine.services.messages.remove({ messageId: messageIdOf(CHAT_CHANNEL_ID, own.ts) });
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    expect(engine.repositories.tables.messages.size).toBe(0);
  });

  it('keeps a message that the provider refused to remove but still lists', async () => {
    const own = remoteMessage(minutesBefore(5), { authorId: 'U1' });
    engine.provider.messages = [own];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    engine.provider.failures.set('remove', new NotFoundError('Slack', 'channel_not_found'));
    const messageId = messageIdOf(CHAT_CHANNEL_ID, own.ts);

    await expect(engine.services.messages.remove({ messageId })).rejects.toBeInstanceOf(
      NotFoundError,
    );

    expect(await engine.repositories.messages.findById(messageId)).not.toBeNull();
  });

  it('confirms a message even when the workspace is disconnected meanwhile', async () => {
    engine.provider.gates.set('send', () =>
      engine.services.connections.disconnect({ id: CHAT_CONNECTION_ID }),
    );

    expect(await engine.services.messages.send(MESSAGE)).toMatchObject({ status: 'sent' });
  });

  it('stops waiting for a check that does not answer', async () => {
    engine.provider.lostReply = { delivered: true, error: uncertain };
    engine.provider.gates.set('history', () => new Promise(() => undefined));

    const sending = engine.services.messages.send(MESSAGE);
    await engine.timers.advance(0);
    await engine.timers.advance(15_000);

    expect(await sending).toEqual({ status: 'uncertain' });
  });

  it('does not count a reply twice when the history already includes it', async () => {
    const reply = remoteMessage(minutesBefore(2), { threadTs: tsOf(minutesBefore(5)) });
    const root = remoteMessage(minutesBefore(5), { replyCount: 1, latestReplyAt: reply.sentAt });
    engine.provider.messages = [root, reply];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);

    await engine.sync.applyLive(CHAT_CONNECTION_ID, {
      type: 'message',
      change: 'created',
      message: reply,
    });

    expect(
      await engine.repositories.messages.findById(messageIdOf(CHAT_CHANNEL_ID, root.ts)),
    ).toMatchObject({ replyCount: 1 });
  });

  it('adds and removes an own reaction only once', async () => {
    const message = remoteMessage(minutesBefore(5));
    engine.provider.messages = [message];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const input = { messageId: messageIdOf(CHAT_CHANNEL_ID, message.ts), name: 'eyes' };

    await engine.services.messages.react({ ...input, active: true });
    const twice = await engine.services.messages.react({ ...input, active: true });
    const none = await engine.services.messages.react({ ...input, active: false });

    expect(twice.reactions).toEqual([{ name: 'eyes', count: 1, mine: true, memberIds: ['U1'] }]);
    expect(none.reactions).toEqual([]);
  });

  it('refuses every write on a read-only connection', async () => {
    engine.provider.account = { ...CHAT_ACCOUNT, canWrite: false };
    await engine.connect();
    engine.provider.messages = [remoteMessage(minutesBefore(5), { authorId: 'U1' })];
    await engine.sync.syncConversation(CHAT_CHANNEL_ID);
    const ts = engine.provider.messages[0]?.ts ?? '';
    const messageId = messageIdOf(CHAT_CHANNEL_ID, ts);
    const { messages } = engine.services;

    await expect(messages.send(MESSAGE)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(messages.edit({ messageId, text: 'x' })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(messages.remove({ messageId })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(messages.react({ messageId, name: 'eyes', active: true })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(messages.markRead({ conversationId: CHAT_CHANNEL_ID, ts })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('keeps a reply that the provider refused to remove but still lists', async () => {
    const root = remoteMessage(minutesBefore(9));
    const reply = remoteMessage(minutesBefore(5), { authorId: 'U1', threadTs: root.ts });
    engine.provider.messages = [root, reply];
    const input = { conversationId: CHAT_CHANNEL_ID, threadTs: root.ts };
    await engine.services.messages.thread(input);
    engine.provider.failures.set('remove', new NotFoundError('Slack', 'channel_not_found'));

    await expect(
      engine.services.messages.remove({ messageId: messageIdOf(CHAT_CHANNEL_ID, reply.ts) }),
    ).rejects.toBeInstanceOf(NotFoundError);

    expect(await engine.repositories.messages.thread(CHAT_CHANNEL_ID, root.ts)).toHaveLength(2);
  });
});
