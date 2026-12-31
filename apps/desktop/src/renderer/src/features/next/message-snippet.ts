import type { ChatInline, ChatMessage } from '@relay/shared';

export interface SnippetPart {
  readonly text: string;
  readonly isMe: boolean;
}

const OWN_MENTION = '@ty';

const inlinesOf = ({ blocks }: ChatMessage): readonly ChatInline[] =>
  blocks.flatMap((block) => {
    if (block.type === 'paragraph' || block.type === 'quote') {
      return block.content;
    }
    return block.type === 'list' ? block.items.flat() : [];
  });

const ownLabelsOf = (message: ChatMessage, selfId: string): string[] => [
  ...new Set(
    inlinesOf(message).flatMap((inline) =>
      inline.type === 'member' && inline.memberId === selfId && inline.label !== ''
        ? [`@${inline.label.replace(/^@/, '')}`]
        : [],
    ),
  ),
];

const plainOf = (message: ChatMessage): string => {
  const text = message.text.replace(/\s+/g, ' ').trim();
  if (text !== '') {
    return text;
  }
  const file = message.files[0];
  return file === undefined ? 'Správa bez textu' : `Príloha: ${file.name}`;
};

export const snippetOf = (message: ChatMessage, selfId: string): readonly SnippetPart[] =>
  ownLabelsOf(message, selfId).reduce<readonly SnippetPart[]>(
    (parts, label) =>
      parts.flatMap((part) =>
        part.isMe
          ? [part]
          : part.text
              .split(label)
              .flatMap((text, index) => [
                ...(index === 0 ? [] : [{ text: OWN_MENTION, isMe: true }]),
                ...(text === '' ? [] : [{ text, isMe: false }]),
              ]),
      ),
    [{ text: plainOf(message), isMe: false }],
  );
