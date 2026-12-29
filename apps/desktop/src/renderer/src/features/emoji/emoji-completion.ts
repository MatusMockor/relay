import type { CustomEmoji } from './custom-emoji';
import { allOptions, type EmojiOption, pickedName } from './emoji-options';
import { searchEmoji } from './emoji-search';
import type { SkinTone } from './skin-tone';

export const MAX_COMPLETIONS = 8;

export interface EmojiCompletion {
  readonly start: number;
  readonly end: number;
  readonly query: string;
  readonly options: readonly EmojiOption[];
}

export interface CompletedText {
  readonly text: string;
  readonly caret: number;
}

export type EmojiCompletionAction =
  | { readonly kind: 'move'; readonly active: number }
  | { readonly kind: 'pick'; readonly option: EmojiOption }
  | { readonly kind: 'close' };

const TYPED_NAME = /(?:^|[\s([{"'])(:([\p{L}\p{M}\p{N}_+-]{2,}))$/u;

export const completeEmoji = (
  text: string,
  caret: number,
  customEmoji: readonly CustomEmoji[],
): EmojiCompletion | null => {
  const [, typed, query] = TYPED_NAME.exec(text.slice(0, caret)) ?? [];
  if (typed === undefined || query === undefined) {
    return null;
  }
  const options = searchEmoji(allOptions(customEmoji), query).slice(0, MAX_COMPLETIONS);
  return options.length === 0 ? null : { start: caret - typed.length, end: caret, query, options };
};

export const applyEmojiCompletion = (
  text: string,
  completion: EmojiCompletion,
  option: EmojiOption,
  tone: SkinTone | null,
): CompletedText => {
  const rest = text.slice(completion.end);
  const gap = /^\s/.test(rest) ? '' : ' ';
  const before = `${text.slice(0, completion.start)}:${pickedName(option, tone)}:`;
  return { text: `${before}${gap}${rest}`, caret: before.length + 1 };
};

const MOVES: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

export const emojiCompletionAction = (
  key: string,
  active: number,
  { options }: EmojiCompletion,
): EmojiCompletionAction | null => {
  if (key === 'Escape') {
    return { kind: 'close' };
  }
  const option = options[active];
  if ((key === 'Enter' || key === 'Tab') && option !== undefined) {
    return { kind: 'pick', option };
  }
  const move = MOVES[key];
  if (move === undefined) {
    return null;
  }
  return { kind: 'move', active: (active + move + options.length) % options.length };
};
