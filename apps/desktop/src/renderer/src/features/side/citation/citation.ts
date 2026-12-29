import { CHAT_QUOTE_CONTEXT, CHAT_QUOTE_TEXT_MAX, type ChatQuote } from '@relay/shared';

export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

export interface Citation extends TextSpan {
  readonly turnId: number;
  readonly text: string;
  readonly before: string;
  readonly after: string;
}

const LEADING_LOW_SURROGATE = /^[\uDC00-\uDFFF]/;
const TRAILING_HIGH_SURROGATE = /[\uD800-\uDBFF]$/;

const contextBefore = (displayed: string, start: number): string =>
  displayed
    .slice(Math.max(0, start - CHAT_QUOTE_CONTEXT), start)
    .replace(LEADING_LOW_SURROGATE, '');

const contextAfter = (displayed: string, end: number): string =>
  displayed.slice(end, end + CHAT_QUOTE_CONTEXT).replace(TRAILING_HIGH_SURROGATE, '');

export const citationAt = (turnId: number, displayed: string, span: TextSpan): Citation | null => {
  const raw = displayed.slice(span.start, span.end);
  const text = raw.trim();
  if (text === '' || text.length > CHAT_QUOTE_TEXT_MAX) {
    return null;
  }
  const start = span.start + raw.length - raw.trimStart().length;
  const end = start + text.length;
  return {
    turnId,
    text,
    start,
    end,
    before: contextBefore(displayed, start),
    after: contextAfter(displayed, end),
  };
};

export const quoteOf = ({ text, before, after }: Citation): ChatQuote => ({ text, before, after });

export const citationKey = ({ turnId, start, end }: Citation): string =>
  `${String(turnId)}:${String(start)}:${String(end)}`;
