import type { CustomEmoji } from '../../emoji/custom-emoji';
import { emojiFor } from '../../emoji/emoji-for';

export interface TextInsertion {
  readonly text: string;
  readonly caret: number;
}

const emojiText = (name: string, customEmoji: readonly CustomEmoji[]): string => {
  const emoji = emojiFor(name, customEmoji);
  return emoji.kind === 'character' ? emoji.character : `:${name}:`;
};

export const insertEmoji = (
  text: string,
  name: string,
  start: number,
  end: number,
  customEmoji: readonly CustomEmoji[],
): TextInsertion => {
  const inserted = emojiText(name, customEmoji);
  return {
    text: `${text.slice(0, start)}${inserted}${text.slice(end)}`,
    caret: start + inserted.length,
  };
};
