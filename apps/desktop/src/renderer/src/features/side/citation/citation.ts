import {
  CHAT_QUOTE_CONTEXT,
  CHAT_QUOTE_TEXT_MAX,
  type ChatQuote,
  type ChatQuoteSource,
} from '@relay/shared';

export interface TextSpan {
  readonly start: number;
  readonly end: number;
}

interface CitedText extends TextSpan {
  readonly text: string;
  readonly before: string;
  readonly after: string;
}

export interface AnswerCitation extends CitedText {
  readonly turnId: number;
}

export interface SourceCitation extends CitedText {
  readonly source: ChatQuoteSource;
}

export type Citation = AnswerCitation | SourceCitation;

export const isFromSource = (citation: Citation): citation is SourceCitation =>
  'source' in citation;

const LEADING_LOW_SURROGATE = /^[\uDC00-\uDFFF]/;
const TRAILING_HIGH_SURROGATE = /[\uD800-\uDBFF]$/;

export const contextBefore = (displayed: string, start: number): string =>
  displayed
    .slice(Math.max(0, start - CHAT_QUOTE_CONTEXT), start)
    .replace(LEADING_LOW_SURROGATE, '');

export const contextAfter = (displayed: string, end: number): string =>
  displayed.slice(end, end + CHAT_QUOTE_CONTEXT).replace(TRAILING_HIGH_SURROGATE, '');

export const citationAt = (
  turnId: number,
  displayed: string,
  span: TextSpan,
): AnswerCitation | null => {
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

export const quoteOf = (citation: Citation): ChatQuote => {
  const { text, before, after } = citation;
  return { text, before, after, ...(isFromSource(citation) ? { source: citation.source } : {}) };
};

const originOf = (citation: Citation): string =>
  isFromSource(citation)
    ? `${citation.source.kind}:${citation.source.messageId}`
    : String(citation.turnId);

export const citationKey = (citation: Citation): string =>
  `${originOf(citation)}:${String(citation.start)}:${String(citation.end)}`;
