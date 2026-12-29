import {
  type ChatBlock,
  type ChatMessage,
  chatConversationId,
  chatMessageId,
  slackConnectionId,
} from '@relay/shared';

export const CONNECTION_ID = slackConnectionId('T1', 'U1');
export const CONVERSATION_ID = chatConversationId(CONNECTION_ID, 'C1');

export const tsAt = (date: Date, sequence = 0): string =>
  `${String(Math.floor(date.getTime() / 1000))}.${String(sequence).padStart(6, '0')}`;

export const paragraph = (text: string): ChatBlock => ({
  type: 'paragraph',
  content: [{ type: 'text', text, bold: false, italic: false, strike: false, code: false }],
});

export const chatMessage = (sentAt: Date, patch: Partial<ChatMessage> = {}): ChatMessage => {
  const ts = patch.ts ?? tsAt(sentAt);
  const text = patch.text ?? 'Ahoj';
  return {
    id: chatMessageId(CONVERSATION_ID, ts),
    conversationId: CONVERSATION_ID,
    ts,
    threadTs: null,
    authorId: 'U2',
    authorName: 'Jana Malá',
    authorAvatarUrl: null,
    sentAt: sentAt.toISOString(),
    editedAt: null,
    text,
    blocks: [paragraph(text)],
    reactions: [],
    files: [],
    replyCount: 0,
    latestReplyAt: null,
    isOwn: false,
    isSystem: false,
    alsoInChannel: false,
    ...patch,
  };
};
