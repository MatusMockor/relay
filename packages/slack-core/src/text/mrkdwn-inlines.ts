import type { ChatInline } from '@relay/shared/domain';
import { mergeText, PLAIN, textInline, type TextStyle } from './inlines';
import { type MarkCharacter, type MrkdwnToken, mrkdwnTokens } from './mrkdwn-tokens';
import type { SlackLabels } from './slack-labels';

const STYLE_OF: Record<MarkCharacter, 'bold' | 'italic' | 'strike'> = {
  '*': 'bold',
  _: 'italic',
  '~': 'strike',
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

const closerIndex = (tokens: readonly MrkdwnToken[], from: number, mark: MarkCharacter): number => {
  for (let index = from; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token?.kind === 'mark' && token.mark === mark && token.closes) {
      return index;
    }
  }
  return -1;
};

const renderTokens = (tokens: readonly MrkdwnToken[], style: TextStyle): ChatInline[] => {
  const inlines: ChatInline[] = [];
  const unmatched = new Set<MarkCharacter>();
  let skipUntil = 0;
  for (const [index, token] of tokens.entries()) {
    if (index < skipUntil) {
      continue;
    }
    if (
      token.kind !== 'mark' ||
      !token.opens ||
      style[STYLE_OF[token.mark]] ||
      unmatched.has(token.mark)
    ) {
      inlines.push(renderToken(token, style));
      continue;
    }
    const closer = closerIndex(tokens, index + 2, token.mark);
    if (closer === -1) {
      unmatched.add(token.mark);
      inlines.push(renderToken(token, style));
      continue;
    }
    const nested = { ...style, [STYLE_OF[token.mark]]: true };
    inlines.push(...renderTokens(tokens.slice(index + 1, closer), nested));
    skipUntil = closer + 1;
  }
  return inlines;
};

export const mrkdwnInlines = (text: string, labels: SlackLabels): ChatInline[] =>
  mergeText(
    text
      .split('\n')
      .flatMap((line, index) => [
        ...(index === 0 ? [] : [textInline('\n')]),
        ...renderTokens(mrkdwnTokens(line, labels), PLAIN),
      ]),
  );
