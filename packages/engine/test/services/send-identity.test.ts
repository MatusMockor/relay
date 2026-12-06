import { describe, expect, it } from 'vitest';
import { DeliveryUncertainError, ProviderError } from '../../src';
import { setupReply } from '../support/compose-setup';
import { present } from '../support/fixtures';
import { createTestEngine, USER_ID } from '../support/test-engine';

const CHOSEN = '<chosen-1@example.com>';

describe('send identity', () => {
  it('sends an inline mail with the chosen Message-ID', async () => {
    const engine = createTestEngine();
    const { reply, server } = await setupReply(engine);

    const response = await engine.services.compose.send(USER_ID, {
      source: 'inline',
      draft: reply,
      messageIdHeader: CHOSEN,
    });

    expect(response).toMatchObject({ status: 'sent', messageIdHeader: CHOSEN });
    expect(present(engine.sender.sent[0]).message.messageIdHeader).toBe(CHOSEN);
    expect(
      await engine.services.compose.lookupSent(USER_ID, {
        accountId: reply.accountId,
        messageIdHeader: CHOSEN,
      }),
    ).toEqual({ status: 'sent' });
    expect(server.mailbox('Sent').messages.size).toBe(1);
  });

  it('refuses to schedule a mail with a chosen Message-ID', async () => {
    const engine = createTestEngine();
    const { reply } = await setupReply(engine);

    await expect(
      engine.services.compose.send(USER_ID, {
        source: 'inline',
        draft: reply,
        messageIdHeader: CHOSEN,
        scheduledAt: '2026-11-15T12:00:00.000Z',
      }),
    ).rejects.toMatchObject({ code: 'validation_failed' });
    expect(await engine.services.compose.listScheduled(USER_ID)).toEqual([]);
    expect(await engine.services.compose.listDrafts(USER_ID)).toEqual([]);
    expect(engine.sender.sent).toEqual([]);
  });

  it('leaves the Message-ID to the sender without one', async () => {
    const engine = createTestEngine();
    const { reply } = await setupReply(engine);

    await engine.services.compose.send(USER_ID, { source: 'inline', draft: reply });

    expect(present(engine.sender.sent[0]).message.messageIdHeader).toBeUndefined();
  });

  it('keeps an uncertain delivery instead of wrapping it', async () => {
    const engine = createTestEngine();
    const { reply } = await setupReply(engine);
    const uncertain = new DeliveryUncertainError('SMTP send failed: Connection closed');
    engine.sender.rejectWith = uncertain;

    const sent = engine.services.compose.send(USER_ID, { source: 'inline', draft: reply });

    await expect(sent).rejects.toBe(uncertain);
    expect(uncertain).toBeInstanceOf(ProviderError);
    expect(uncertain).toMatchObject({ code: 'provider_error', delivery: 'uncertain' });
  });

  it('still wraps a definite rejection', async () => {
    const engine = createTestEngine();
    const { reply } = await setupReply(engine);
    engine.sender.failSend = '554 rejected';

    const sent = engine.services.compose.send(USER_ID, { source: 'inline', draft: reply });

    await expect(sent).rejects.toBeInstanceOf(ProviderError);
    await expect(sent).rejects.not.toBeInstanceOf(DeliveryUncertainError);
  });
});
