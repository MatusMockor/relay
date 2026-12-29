import type { SendChatMessageInput } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { DeliveryUncertainError, ProviderError } from '../../src';
import {
  CHAT_CHANNEL_ID,
  type ChatTestEngine,
  createChatTestEngine,
  remoteMessage,
} from '../support/chat';

const MESSAGE: SendChatMessageInput = {
  conversationId: CHAT_CHANNEL_ID,
  threadTs: null,
  text: 'Pozri, <@U2>, na *toto*',
  alsoInChannel: false,
};

const uncertain = new DeliveryUncertainError('Slack nepotvrdil odoslanie');

describe('chat sends whose confirmation was lost', () => {
  let engine: ChatTestEngine;

  beforeEach(async () => {
    engine = createChatTestEngine();
    await engine.connect();
  });

  it('finds a message whose confirmation was lost and does not send it again', async () => {
    engine.provider.lostReply = { delivered: true, error: uncertain };

    const result = await engine.services.messages.send(MESSAGE);

    expect(result).toMatchObject({ status: 'sent', message: { isOwn: true } });
    expect(engine.provider.count('send')).toBe(1);
  });

  it.each(['<@U2> <#C1> <!here> <!channel> <!everyone>', '<\\!channel> <@U404>'])(
    'finds %s among the sent messages when its confirmation was lost',
    async (text) => {
      engine.provider.lostReply = { delivered: true, error: uncertain };

      expect(await engine.services.messages.send({ ...MESSAGE, text })).toMatchObject({
        status: 'sent',
        message: { isOwn: true },
      });
      expect(engine.provider.count('send')).toBe(1);
    },
  );

  it('does not take a typed broadcast for a sent one', async () => {
    engine.provider.lostReply = { delivered: false, error: uncertain };
    engine.provider.gates.set('send', () => {
      engine.provider.messages.push(
        remoteMessage(engine.clock.now(), {
          authorId: 'U1',
          text: '@channel',
          blocks: [{ type: 'paragraph', content: [{ type: 'broadcast', range: 'channel' }] }],
        }),
      );
      return Promise.resolve();
    });

    expect(await engine.services.messages.send({ ...MESSAGE, text: '@channel' })).toEqual({
      status: 'uncertain',
    });
    expect(await engine.services.messages.send({ ...MESSAGE, text: '<!channel>' })).toMatchObject({
      status: 'sent',
    });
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

  it('stops waiting for a check that does not answer', async () => {
    engine.provider.lostReply = { delivered: true, error: uncertain };
    engine.provider.gates.set('history', () => new Promise(() => undefined));

    const sending = engine.services.messages.send(MESSAGE);
    await engine.timers.advance(0);
    await engine.timers.advance(15_000);

    expect(await sending).toEqual({ status: 'uncertain' });
  });
});
