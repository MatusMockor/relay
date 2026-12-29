import { type AiRunRequest, api, type ChatQuote, type ChatTurn } from '@relay/shared';
import type { HttpApi } from './HttpApi';

const LAST_VERSION_WITHOUT_QUOTES = [0, 1, 39] as const;
const QUESTION_MAX = 10_000;
const QUOTE_REQUEST =
  'Zopakuj doslovne časti svojich predchádzajúcich odpovedí, na ktoré sa chcem opýtať.';
const QUOTE_QUESTION =
  'Pýtam sa presne na časti, ktoré si v poslednej odpovedi zopakoval doslovne. Moja otázka: ';

const versionOf = (text: string): number[] | null => {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(text);
  return match === null ? null : match.slice(1).map(Number);
};

export const supportsChatQuotes = (version: string): boolean => {
  const parts = versionOf(version);
  if (parts === null) {
    return false;
  }
  const difference = LAST_VERSION_WITHOUT_QUOTES.map(
    (known, index) => (parts[index] ?? 0) - known,
  ).find((value) => value !== 0);
  return difference !== undefined && difference > 0;
};

const quoteTurns = (quotes: readonly ChatQuote[]): ChatTurn[] => [
  { role: 'user', text: QUOTE_REQUEST },
  { role: 'assistant', text: quotes.map((quote) => quote.text).join('\n\n') },
];

const questionAbout = (question: string): string => {
  const text = `${QUOTE_QUESTION}${question}`;
  return text.length > QUESTION_MAX ? question : text;
};

export const hasQuotes = ({ input }: AiRunRequest): boolean =>
  input.kind === 'chatAnswer' && input.quote !== undefined;

export const requestForServer = async (
  http: HttpApi,
  request: AiRunRequest,
): Promise<AiRunRequest> => {
  const { input } = request;
  if (input.kind !== 'chatAnswer' || input.quote === undefined) {
    return request;
  }
  const health = await http.call(api.health.get, {}).catch(() => null);
  if (health !== null && supportsChatQuotes(health.version)) {
    return request;
  }
  const { quote, ...plain } = input;
  return {
    ...request,
    input: {
      ...plain,
      question: questionAbout(input.question),
      history: [...input.history, ...quoteTurns(quote)],
    },
  };
};
