import { MailClientError } from '@relay/client';
import {
  createDemoChatClient,
  createDemoMailClient,
  demoChatIds,
  demoIds,
} from '@relay/client/demo';
import { LauncherSourceSchema, type MessageBodyResult } from '@relay/shared';
import { describe, expect, it } from 'vitest';
import { loadMailSource } from '../src/features/launcher/source/mail-source';
import { loadSlackSource } from '../src/features/launcher/source/slack-source';

const remoteMail = (body: () => Promise<MessageBodyResult>) => {
  const demo = createDemoMailClient({ aiStepMs: 0 });
  const client: typeof demo = {
    ...demo,
    getThread: async (threadId) => {
      const detail = await demo.getThread(threadId);
      return {
        ...detail,
        messages: detail.messages.map((message) => ({
          ...message,
          bodyState: 'remote' as const,
          textBody: null,
          htmlBody: null,
        })),
      };
    },
  };
  return loadMailSource(client, body, demoIds.thread('c-lunch'));
};

const firstMessage = async (chat = createDemoChatClient()) => {
  const page = await chat.listMessages({
    conversationId: demoChatIds.general,
    before: null,
    limit: 50,
  });
  const [message] = page.messages;
  expect(message).toBeDefined();
  return message as NonNullable<typeof message>;
};

describe('launcher source', () => {
  it('loads the bodies that are not stored on this device', async () => {
    const source = await remoteMail(() =>
      Promise.resolve({ status: 'ok', textBody: null, htmlBody: '<p>Celý text</p>' }),
    );

    expect(LauncherSourceSchema.safeParse(source).success).toBe(true);
    expect(source).toMatchObject({
      kind: 'mail',
      sender: { email: 'tomas.balaz@firma.sk' },
    });
    expect(source.messages[0]).toMatchObject({ htmlBody: '<p>Celý text</p>', complete: true });
  });

  it('marks a mail as incomplete when its body cannot be loaded', async () => {
    const offline = await remoteMail(() => Promise.resolve({ status: 'offline' }));
    const failed = await remoteMail(() => Promise.reject(new Error('IMAP')));

    expect(offline.messages[0]).toMatchObject({ textBody: null, complete: false });
    expect(failed.messages[0]).toMatchObject({ textBody: null, complete: false });
  });

  it('sends a Slack message without a link when Slack does not give one', async () => {
    const chat = createDemoChatClient();
    const message = await firstMessage(chat);
    const source = await loadSlackSource(
      { ...chat, getPermalink: () => Promise.reject(new Error('offline')) },
      message,
      'message',
    );

    expect(LauncherSourceSchema.safeParse(source).success).toBe(true);
    expect(source).toMatchObject({
      kind: 'slack',
      permalink: null,
      messages: [{ id: message.id }],
    });
  });

  it('refuses a message of a conversation that is gone', async () => {
    const chat = createDemoChatClient();
    const message = await firstMessage(chat);

    await expect(
      loadSlackSource(
        { ...chat, listConversations: () => Promise.resolve([]) },
        message,
        'message',
      ),
    ).rejects.toBeInstanceOf(MailClientError);
  });
});
