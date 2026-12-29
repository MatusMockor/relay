import { type MentionOption, mentionOptions, type MentionSources } from './mention-options';
import { type MentionText, overlaps, replaceRange, type TextRange } from './mention-text';

export interface MentionCompletion extends TextRange {
  readonly options: readonly MentionOption[];
}

export interface CompletedMention {
  readonly value: MentionText;
  readonly caret: number;
}

const TYPED = /(?:^|[\s([{"'])(([@#])((?:[^\s@#]+(?: [^\s@#]+){0,3})?))$/u;

export const completeMention = (
  { text, mentions }: MentionText,
  caret: number,
  sources: MentionSources,
): MentionCompletion | null => {
  const [, typed, trigger, query] = TYPED.exec(text.slice(0, caret)) ?? [];
  if (typed === undefined || trigger === undefined || query === undefined) {
    return null;
  }
  const range = { start: caret - typed.length, end: caret };
  if (mentions.some((mention) => overlaps(mention, range))) {
    return null;
  }
  const options = mentionOptions(sources, trigger, query);
  return options.length === 0 ? null : { ...range, options };
};

export const applyMention = (
  value: MentionText,
  range: TextRange,
  { label, reference }: MentionOption,
): CompletedMention => {
  const gap = /^\s/.test(value.text.slice(range.end)) ? '' : ' ';
  return {
    value: replaceRange(value, range, {
      text: `${label}${gap}`,
      mentions: [{ start: 0, end: label.length, reference }],
    }),
    caret: range.start + label.length + 1,
  };
};
