import type { ChatInline } from '@relay/shared/domain';
import { mergeText, PLAIN, textInline, type TextStyle } from './inlines';
import { type MarkCharacter, type MrkdwnToken, mrkdwnTokens } from './mrkdwn-tokens';
import type { SlackLabels } from './slack-labels';

const STYLE_OF: Record<MarkCharacter, 'bold' | 'italic' | 'strike'> = {
  '*': 'bold',
  _: 'italic',
  '~': 'strike',
};

const closerIndex = (
  tokens: readonly MrkdwnToken[],
  from: number,
  end: number,
  mark: MarkCharacter,
): number => {
  for (let index = from; index < end; index += 1) {
    const token = tokens[index];
    if (token?.kind === 'text' && token.text.includes('\n')) {
      return -1;
    }
    if (token?.kind === 'mark' && token.mark === mark && token.closes) {
      return index;
    }
  }
  return -1;
};

const renderToken = (token: MrkdwnToken, style: TextStyle): ChatInline => {
  if (token.kind === 'inline') {
    return token.inline;
  }
  if (token.kind === 'code') {
    return textInline(token.text, { ...style, code: true });
  }
  return textInline(token.kind === 'mark' ? token.mark : token.text, style);
};

const renderRange = (
  tokens: readonly MrkdwnToken[],
  start: number,
  end: number,
  style: TextStyle,
): ChatInline[] => {
  const inlines: ChatInline[] = [];
  const unmatchedUntil: Record<MarkCharacter, number> = { '*': start, _: start, '~': start };
  let index = start;
  while (index < end) {
    const token = tokens[index];
    if (token === undefined) {
      break;
    }
    if (token.kind === 'text' && token.text.includes('\n')) {
      unmatchedUntil['*'] = unmatchedUntil._ = unmatchedUntil['~'] = index;
    }
    const closer = openedUntil(tokens, index, end, style, unmatchedUntil);
    if (closer === null || token.kind !== 'mark') {
      inlines.push(renderToken(token, style));
      index += 1;
      continue;
    }
    const nested = { ...style, [STYLE_OF[token.mark]]: true };
    inlines.push(...renderRange(tokens, index + 1, closer, nested));
    index = closer + 1;
  }
  return inlines;
};

const openedUntil = (
  tokens: readonly MrkdwnToken[],
  index: number,
  end: number,
  style: TextStyle,
  unmatchedUntil: Record<MarkCharacter, number>,
): number | null => {
  const token = tokens[index];
  if (token?.kind !== 'mark' || !token.opens || style[STYLE_OF[token.mark]]) {
    return null;
  }
  if (unmatchedUntil[token.mark] > index) {
    return null;
  }
  const closer = closerIndex(tokens, index + 2, end, token.mark);
  if (closer === -1) {
    unmatchedUntil[token.mark] = end;
    return null;
  }
  return closer;
};

export const mrkdwnInlines = (text: string, labels: SlackLabels): ChatInline[] => {
  const tokens = mrkdwnTokens(text, labels);
  return mergeText(renderRange(tokens, 0, tokens.length, PLAIN));
};
