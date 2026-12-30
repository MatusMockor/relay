import type { ChatQuote, ChatQuoteSource } from '@relay/shared/domain';
import type { PromptContext } from './prompt-spec';
import { QUOTE_TEXTS } from './quote-texts';
import { wrapUntrusted } from './untrusted-content';

interface SourcedQuote extends ChatQuote {
  readonly source: ChatQuoteSource;
}

const isSourced = (quote: ChatQuote): quote is SourcedQuote => quote.source !== undefined;

const originLines = (source: ChatQuoteSource): readonly string[] => {
  if (source.kind === 'mail') {
    return [`email: ${source.messageId}`, `subject: ${source.subject}`];
  }
  return [
    `slack_message: ${source.messageId}`,
    `conversation_id: ${source.conversationId}`,
    `conversation: ${source.conversation}`,
  ];
};

const renderOrigin = (source: ChatQuoteSource): string =>
  [...originLines(source), `from: ${source.author}`, `date: ${source.sentAt}`].join('\n');

function renderPassage(quote: ChatQuote, number: number, context: PromptContext): string {
  const texts = QUOTE_TEXTS[context.language];
  const wrap = (text: string): string => wrapUntrusted(text, context.nonce);
  const around = wrap(`${quote.before}[...]${quote.after}`);
  if (!isSourced(quote)) {
    return [
      `${texts.answer} ${String(number)}:`,
      wrap(quote.text),
      texts.answerContext,
      around,
    ].join('\n');
  }
  return [
    `${texts.source} ${String(number)}:`,
    wrap(quote.text),
    texts.sourceOrigin,
    wrap(renderOrigin(quote.source)),
    texts.sourceContext,
    around,
  ].join('\n');
}

export function quoteSection(quotes: readonly ChatQuote[], context: PromptContext): string[] {
  if (quotes.length === 0) {
    return [];
  }
  const texts = QUOTE_TEXTS[context.language];
  const tasks = [
    ...(quotes.every(isSourced) ? [] : [texts.answerTask]),
    ...(quotes.some(isSourced) ? [texts.sourceTask] : []),
  ];
  const passages = quotes.map((quote, index) => renderPassage(quote, index + 1, context));
  return [[...tasks, ...passages].join('\n')];
}

export function earlierQuotes(quotes: readonly ChatQuote[], context: PromptContext): string[] {
  const texts = QUOTE_TEXTS[context.language];
  const wrap = (text: string): string => wrapUntrusted(text, context.nonce);
  const answers = quotes.filter((quote) => !isSourced(quote)).map(({ text }) => wrap(text));
  const sources = quotes
    .filter(isSourced)
    .flatMap(({ text, source }) => [wrap(text), texts.sourceOrigin, wrap(renderOrigin(source))]);
  return [
    ...(answers.length === 0 ? [] : [texts.answerBefore, ...answers]),
    ...(sources.length === 0 ? [] : [texts.sourceBefore, ...sources]),
  ];
}
