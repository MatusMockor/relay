import { describe, expect, it } from 'vitest';
import {
  ChatBlockSchema,
  ChatConnectionIdSchema,
  ChatConnectionSchema,
  ChatConversationIdSchema,
  ChatEventSchema,
  ChatInlineSchema,
  ChatMessageIdSchema,
  ChatMessageSchema,
  ChatReactionSchema,
  ChatTsSchema,
  chatConversationId,
  chatMention,
  chatMessageId,
  compareChatTs,
  ConnectChatInputSchema,
  isChatConversationShown,
  parseChatConversationId,
  parseChatMessageId,
  slackConnectionId,
  splitChatOutgoingText,
} from '../src/domain';

const connectionId = slackConnectionId('T0TEAM', 'U0SELF');
const conversationId = chatConversationId(connectionId, 'C0GENERAL');
const TS = '1767340800.000100';

const message = {
  id: chatMessageId(conversationId, TS),
  conversationId,
  ts: TS,
  threadTs: null,
  authorId: 'U0SELF',
  authorName: 'Jana',
  authorAvatarUrl: null,
  sentAt: '2026-01-02T08:00:00.000Z',
  editedAt: null,
  text: 'Ahoj',
  blocks: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Ahoj', bold: true, italic: false, strike: false, code: false },
      ],
    },
  ],
  reactions: [{ name: 'wave::skin-tone-3', count: 2, mine: true, memberIds: ['U0SELF'] }],
  files: [],
  replyCount: 0,
  latestReplyAt: null,
  isOwn: true,
  isSystem: false,
  alsoInChannel: false,
};

describe('chat ids', () => {
  it('derives nested ids and reads them back', () => {
    const messageId = chatMessageId(conversationId, TS);

    expect(connectionId).toBe('slack_T0TEAM_U0SELF');
    expect(conversationId).toBe('slack_T0TEAM_U0SELF:C0GENERAL');
    expect(messageId).toBe(`slack_T0TEAM_U0SELF:C0GENERAL:${TS}`);
    expect(parseChatConversationId(conversationId)).toEqual({
      connectionId,
      externalId: 'C0GENERAL',
    });
    expect(parseChatMessageId(messageId)).toEqual({
      connectionId,
      conversationId,
      externalId: 'C0GENERAL',
      ts: TS,
    });
  });

  it('keeps the three kinds of id apart', () => {
    const messageId = chatMessageId(conversationId, TS);

    expect(ChatConnectionIdSchema.safeParse(conversationId).success).toBe(false);
    expect(ChatConversationIdSchema.safeParse(connectionId).success).toBe(false);
    expect(ChatConversationIdSchema.safeParse(messageId).success).toBe(false);
    expect(ChatMessageIdSchema.safeParse(conversationId).success).toBe(false);
  });

  it('accepts a timestamp only as text of a fixed length', () => {
    expect(ChatTsSchema.safeParse(TS).success).toBe(true);
    expect(ChatTsSchema.safeParse(1767340800.0001).success).toBe(false);
    expect(ChatTsSchema.safeParse('1767340800.0001').success).toBe(false);
    expect(ChatTsSchema.safeParse(`${TS}\n`).success).toBe(false);
  });

  it('orders timestamps without losing precision', () => {
    const sorted = ['1767340800.000200', '1767340799.999999', '1767340800.000100'].sort(
      compareChatTs,
    );

    expect(sorted).toEqual(['1767340799.999999', '1767340800.000100', '1767340800.000200']);
    expect(compareChatTs(TS, TS)).toBe(0);
  });
});

describe('chat connection', () => {
  const connection = {
    id: connectionId,
    provider: 'slack',
    workspaceName: 'Ukážka',
    workspaceUrl: 'https://ukazka.example/',
    workspaceIconUrl: null,
    selfMemberId: 'U0SELF',
    selfName: 'Jana',
    status: 'ok',
    lastError: null,
    canWrite: false,
    agentAccess: false,
    showAll: true,
  };

  it('never carries tokens out of the main process', () => {
    const parsed = ChatConnectionSchema.parse({
      ...connection,
      userToken: 'xoxp-1',
      appToken: 'xapp-1',
    });

    expect(parsed).toEqual(connection);
  });

  it('accepts only a user token with an app token', () => {
    const valid = { provider: 'slack', userToken: ' xoxp-1-a ', appToken: 'xapp-1-B' };

    expect(ConnectChatInputSchema.parse(valid)).toEqual({
      provider: 'slack',
      userToken: 'xoxp-1-a',
      appToken: 'xapp-1-B',
    });
    ['xoxc-1-a', 'xoxb-1-a', 'xoxp-', 'xoxp-1 a', ''].forEach((userToken) => {
      expect(ConnectChatInputSchema.safeParse({ ...valid, userToken }).success).toBe(false);
    });
    expect(ConnectChatInputSchema.safeParse({ ...valid, appToken: 'xoxp-1-a' }).success).toBe(
      false,
    );
  });

  it('does not repeat a rejected token in the error', () => {
    const result = ConnectChatInputSchema.safeParse({
      provider: 'slack',
      userToken: 'xoxc-browser-value',
      appToken: 'browser-value',
    });

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).not.toContain('browser-value');
  });

  it('shows every conversation or only the picked ones', () => {
    expect(isChatConversationShown({ showAll: true }, { visible: false })).toBe(true);
    expect(isChatConversationShown({ showAll: false }, { visible: true })).toBe(true);
    expect(isChatConversationShown({ showAll: false }, { visible: false })).toBe(false);
  });
});

describe('chat message', () => {
  it('parses to the same value twice', () => {
    const once = ChatMessageSchema.parse(message);

    expect(once).toEqual(message);
    expect(ChatMessageSchema.parse(once)).toStrictEqual(once);
  });

  it('accepts every inline and block type', () => {
    const inlines = [
      { type: 'link', url: 'mailto:jana@example.com', text: 'Jana' },
      { type: 'member', memberId: 'U0OTHER', label: 'Tibor' },
      { type: 'conversation', externalId: 'C0GENERAL', label: 'general' },
      { type: 'group', label: 'vývoj' },
      { type: 'broadcast', range: 'here' },
      { type: 'emoji', name: 'wave', skinTone: 3 },
      { type: 'emoji', name: 'vlastné_emoji', skinTone: null },
    ];
    const blocks = [
      { type: 'quote', content: inlines },
      { type: 'code', text: 'const a = 1;' },
      { type: 'list', ordered: true, indent: 1, items: [inlines, []] },
      { type: 'image', url: 'https://example.com/a.png', alt: '' },
      { type: 'divider' },
    ];

    expect(blocks.map((block) => ChatBlockSchema.parse(block))).toEqual(blocks);
  });

  it('refuses links that could run code or read files', () => {
    ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x'].forEach((url) => {
      expect(ChatInlineSchema.safeParse({ type: 'link', url, text: 'x' }).success).toBe(false);
      expect(ChatBlockSchema.safeParse({ type: 'image', url, alt: 'x' }).success).toBe(false);
    });
  });

  it('accepts reaction names with an optional skin tone and without colons', () => {
    const reaction = { count: 1, mine: false, memberIds: [] };

    ['thumbsup', '+1', 'wave::skin-tone-6', 'účko'].forEach((name) => {
      expect(ChatReactionSchema.safeParse({ ...reaction, name }).success).toBe(true);
    });
    [':wave:', 'wave::skin-tone-9', 'a b', ''].forEach((name) => {
      expect(ChatReactionSchema.safeParse({ ...reaction, name }).success).toBe(false);
    });
  });
});

describe('outgoing chat text', () => {
  it('separates member mentions from everything the owner typed', () => {
    const text = `Ahoj ${chatMention('U0OTHER')}, <!channel> a <b>`;

    expect(splitChatOutgoingText(text)).toEqual([
      { type: 'text', text: 'Ahoj ' },
      { type: 'member', memberId: 'U0OTHER' },
      { type: 'text', text: ', <!channel> a <b>' },
    ]);
  });

  it('keeps plain, adjacent and empty input', () => {
    expect(splitChatOutgoingText('Ahoj')).toEqual([{ type: 'text', text: 'Ahoj' }]);
    expect(splitChatOutgoingText('<@U1><@U2>')).toEqual([
      { type: 'member', memberId: 'U1' },
      { type: 'member', memberId: 'U2' },
    ]);
    expect(splitChatOutgoingText('')).toEqual([]);
  });
});

describe('chat events', () => {
  it('accepts only the listed events with valid ids', () => {
    [
      { type: 'connection.changed', connectionId },
      { type: 'conversation.changed', conversationId },
      { type: 'messages.changed', conversationId, threadTs: null },
      { type: 'messages.changed', conversationId, threadTs: TS },
      { type: 'emoji.changed', connectionId },
      { type: 'reset' },
    ].forEach((event) => {
      expect(ChatEventSchema.parse(event)).toEqual(event);
    });
    expect(ChatEventSchema.safeParse({ type: 'thread.updated' }).success).toBe(false);
    expect(
      ChatEventSchema.safeParse({ type: 'conversation.changed', conversationId: connectionId })
        .success,
    ).toBe(false);
  });
});
