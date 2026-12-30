import { chatLiteralText, type ChatReference, chatReferenceToken } from '@relay/shared';

export interface Mention {
  readonly start: number;
  readonly end: number;
  readonly reference: ChatReference;
}

export interface MentionText {
  readonly text: string;
  readonly mentions: readonly Mention[];
}

export interface TextRange {
  readonly start: number;
  readonly end: number;
}

export const NO_MENTIONS: readonly Mention[] = [];

export const plainMentionText = (text: string): MentionText => ({ text, mentions: NO_MENTIONS });

export const outgoingText = ({ text, mentions }: MentionText): string => {
  const parts: string[] = [];
  let position = 0;
  for (const { start, end, reference } of mentions) {
    parts.push(chatLiteralText(text.slice(position, start)), chatReferenceToken(reference));
    position = end;
  }
  return [...parts, chatLiteralText(text.slice(position))].join('');
};

export const joinMentionTexts = (texts: readonly MentionText[], separator = ''): MentionText =>
  texts.reduce<MentionText>((joined, next, index) => {
    const before = index === 0 ? '' : `${joined.text}${separator}`;
    const moved = next.mentions.map((mention) => ({
      ...mention,
      start: mention.start + before.length,
      end: mention.end + before.length,
    }));
    return { text: before + next.text, mentions: [...joined.mentions, ...moved] };
  }, plainMentionText(''));

export const overlaps = (left: TextRange, right: TextRange): boolean =>
  left.start < right.end && right.start < left.end;

export const replaceRange = (
  value: MentionText,
  range: TextRange,
  inserted: MentionText,
): MentionText => {
  const shift = inserted.text.length - (range.end - range.start);
  const kept = value.mentions.filter((mention) => !overlaps(range, mention));
  const before = kept.filter((mention) => mention.end <= range.start);
  const after = kept.filter((mention) => mention.end > range.start);
  return {
    text: value.text.slice(0, range.start) + inserted.text + value.text.slice(range.end),
    mentions: [
      ...before,
      ...inserted.mentions.map((mention) => ({
        ...mention,
        start: mention.start + range.start,
        end: mention.end + range.start,
      })),
      ...after.map((mention) => ({
        ...mention,
        start: mention.start + shift,
        end: mention.end + shift,
      })),
    ],
  };
};

const sharedLength = (limit: number, same: (offset: number) => boolean): number => {
  let length = 0;
  while (length < limit && same(length)) {
    length += 1;
  }
  return length;
};

export const typedText = (value: MentionText, text: string, caret: number): MentionText => {
  const { text: old } = value;
  const suffix = sharedLength(
    Math.min(old.length, text.length - caret),
    (offset) => old[old.length - 1 - offset] === text[text.length - 1 - offset],
  );
  const prefix = sharedLength(
    Math.min(old.length, text.length) - suffix,
    (offset) => old[offset] === text[offset],
  );
  return replaceRange(
    value,
    { start: prefix, end: old.length - suffix },
    plainMentionText(text.slice(prefix, text.length - suffix)),
  );
};
