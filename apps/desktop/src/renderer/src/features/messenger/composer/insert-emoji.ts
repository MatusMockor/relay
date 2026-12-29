import { emojiFor } from '../../emoji/emoji-for';

export interface TextInsertion {
  readonly text: string;
  readonly caret: number;
}

const emojiText = (name: string): string => {
  const emoji = emojiFor(name, []);
  return emoji.kind === 'character' ? emoji.character : `:${name}:`;
};

export const insertEmoji = (
  text: string,
  name: string,
  start: number,
  end: number,
): TextInsertion => {
  const inserted = emojiText(name);
  return {
    text: `${text.slice(0, start)}${inserted}${text.slice(end)}`,
    caret: start + inserted.length,
  };
};
