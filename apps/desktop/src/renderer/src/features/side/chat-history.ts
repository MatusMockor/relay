import type { ChatTurn as HistoryTurn } from '@relay/shared';
import type { ChatTurn } from './chat-turn';
import { quoteOf } from './citation/citation';

export const CHAT_HISTORY_MAX_CHARS = 40_000;

const exchangeOf = ({ question, answer, citations }: ChatTurn): readonly HistoryTurn[] => [
  {
    role: 'user',
    text: question,
    ...(citations.length === 0 ? {} : { quote: citations.map(quoteOf) }),
  },
  { role: 'assistant', text: answer },
];

const sizeOf = (history: readonly HistoryTurn[]): number =>
  history
    .flatMap(({ text, quote }) => [text, ...(quote ?? []).map((item) => item.text)])
    .reduce((size, text) => size + text.length, 0);

export const historyOf = (turns: readonly ChatTurn[]): HistoryTurn[] => {
  const exchanges = turns
    .filter((turn) => turn.status === 'done' && turn.answer !== '')
    .map(exchangeOf);
  const dropped = exchanges.findLastIndex(
    (_, index) => sizeOf(exchanges.slice(index).flat()) > CHAT_HISTORY_MAX_CHARS,
  );
  return exchanges.slice(dropped + 1).flat();
};
