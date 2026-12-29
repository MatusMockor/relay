import type { NotificationMode } from '@relay/shared/domain';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CHAT_CONNECTION,
  chatTs,
  type ChatNotifierSetup,
  setupChatNotifier,
} from './support/chat-notifier-harness';

describe('NewChatNotifier (SQLite)', () => {
  const opened: ChatNotifierSetup[] = [];

  const setup = async (mode: NotificationMode): Promise<ChatNotifierSetup> => {
    const created = await setupChatNotifier(mode);
    opened.push(created);
    return created;
  };

  afterEach(() => {
    opened.splice(0).forEach((created) => {
      created.close();
    });
  });

  it('shows the newest of the fresh direct messages once', async () => {
    const { addConversation, receive, shown, hub, time } = await setup('urgent');
    const direct = await addConversation('D1');
    await receive(direct, [-60]);
    await receive(direct, [10, 20]);
    hub.publish({ type: 'messages.changed', conversationId: direct, threadTs: null });
    await time.advance(0);

    expect(shown).toEqual([
      {
        title: 'Peter',
        body: 'Správa 20',
        threadId: null,
        conversation: { conversationId: direct, threadTs: null },
      },
    ]);
  });

  it('notifies about a channel only when the owner is mentioned', async () => {
    const { addConversation, receive, shown } = await setup('urgent');
    const channel = await addConversation('C1', { kind: 'channel', name: 'vyvoj' });
    await receive(channel, [10]);
    await receive(channel, [20], { mentionsSelf: true });

    expect(shown).toEqual([
      {
        title: 'Peter - #vyvoj',
        body: 'Správa 20',
        threadId: null,
        conversation: { conversationId: channel, threadTs: null },
      },
    ]);
  });

  it('notifies about a mention in a thread reply exactly once', async () => {
    const { addConversation, receive, shown, hub, time } = await setup('urgent');
    const channel = await addConversation('C1', { kind: 'channel', name: 'vyvoj' });
    await receive(channel, [10]);
    await receive(channel, [20], {
      threadTs: chatTs(10),
      mentionsSelf: true,
      alsoInChannel: true,
    });
    hub.publish({ type: 'messages.changed', conversationId: channel, threadTs: null });
    await time.advance(0);

    expect(shown).toEqual([
      expect.objectContaining({
        body: 'Správa 20',
        conversation: { conversationId: channel, threadTs: chatTs(10) },
      }),
    ]);
  });

  it('stays quiet for own, system and already read messages', async () => {
    const { addConversation, receive, shown, chat } = await setup('urgent');
    const direct = await addConversation('D1');
    await receive(direct, [10], { isOwn: true });
    await receive(direct, [20], { isSystem: true });
    await chat.conversations.recordActivity(direct, { lastReadTs: chatTs(30) });
    await receive(direct, [30]);

    expect(shown).toEqual([]);
  });

  it('respects muted, archived and hidden conversations', async () => {
    const { addConversation, receive, shown, chat } = await setup('urgent');
    const muted = await addConversation('D1', { muted: true });
    const archived = await addConversation('D2', { archived: true });
    const hidden = await addConversation('D3');
    await receive(muted, [10], { mentionsSelf: true });
    await receive(archived, [10]);
    await chat.connections.updatePreferences(CHAT_CONNECTION, {
      showAll: false,
      updatedAt: '2026-12-29T08:00:00.000Z',
    });
    await chat.conversations.setVisible(hidden, false);
    await receive(hidden, [10]);

    expect(shown).toEqual([]);
  });

  it('shows nothing while paused, when notifications are off or the feature is off', async () => {
    const { addConversation, receive, shown, pause, state } = await setup('urgent');
    const direct = await addConversation('D1');
    pause.pause('indefinite');
    await receive(direct, [10]);
    pause.resume();
    state.mode = 'off';
    await receive(direct, [20]);
    state.mode = 'urgent';
    state.enabled = false;
    await receive(direct, [30]);
    expect(shown).toEqual([]);

    state.enabled = true;
    await receive(direct, [40]);
    expect(shown.map((notification) => notification.body)).toEqual(['Správa 40']);
  });

  it('collects a digest and leaves out what was read before it is shown', async () => {
    const { addConversation, receive, shown, chat, time } = await setup('digest');
    const first = await addConversation('D1');
    const second = await addConversation('D2');
    await receive(first, [10, 20]);
    await receive(second, [15]);
    await chat.conversations.recordActivity(first, { lastReadTs: chatTs(10) });
    expect(shown).toEqual([]);
    await time.advance(60_000);

    expect(shown).toEqual([{ title: 'Slack', body: 'Máš 2 nové správy', threadId: null }]);
  });

  it('shows no digest after stop', async () => {
    const { addConversation, receive, shown, notifier, time } = await setup('digest');
    await receive(await addConversation('D1'), [10]);
    notifier.stop();
    await time.advance(60_000);

    expect(shown).toEqual([]);
  });

  it('describes a message without text by its attachment', async () => {
    const { addConversation, receive, shown } = await setup('urgent');
    await receive(await addConversation('D1'), [10], {
      text: ' ',
      files: [
        {
          id: 'F1',
          name: 'faktura.pdf',
          mimeType: 'application/pdf',
          sizeBytes: 10,
          isImage: false,
          externalUrl: null,
        },
      ],
    });

    expect(shown.map((notification) => notification.body)).toEqual(['Príloha']);
  });
});
