import {
  type AiRunRequest,
  api,
  CHAT_QUOTES_CAPABILITY,
  type ChatQuote,
  type ChatTurn,
} from '@relay/shared';
import type { HttpApi } from './HttpApi';

const QUESTION_MAX = 10_000;
const QUOTE_REQUEST =
  'Zopakuj doslovne časti svojich predchádzajúcich odpovedí, na ktoré sa chcem opýtať.';
const QUOTE_QUESTION =
  'Pýtam sa presne na časti, ktoré si v poslednej odpovedi zopakoval doslovne. Moja otázka: ';

const quoteTurns = (quotes: readonly ChatQuote[]): ChatTurn[] => [
  { role: 'user', text: QUOTE_REQUEST },
  { role: 'assistant', text: quotes.map((quote) => quote.text).join('\n\n') },
];

const questionAbout = (question: string): string => {
  const text = `${QUOTE_QUESTION}${question}`;
  return text.length > QUESTION_MAX ? question : text;
};

export const hasQuotes = ({ input }: AiRunRequest): boolean =>
  input.kind === 'chatAnswer' &&
  (input.quote !== undefined || input.history.some((turn) => turn.quote !== undefined));

const plainTurns = ({ role, text, quote }: ChatTurn): ChatTurn[] =>
  quote === undefined
    ? [{ role, text }]
    : [...quoteTurns(quote), { role, text: questionAbout(text) }];

export const requestForServer = async (
  http: HttpApi,
  request: AiRunRequest,
): Promise<AiRunRequest> => {
  const { input } = request;
  if (input.kind !== 'chatAnswer' || !hasQuotes(request)) {
    return request;
  }
  const health = await http.call(api.health.get, {}).catch(() => null);
  if (health?.capabilities?.includes(CHAT_QUOTES_CAPABILITY) === true) {
    return request;
  }
  const { quote, question, history, ...plain } = input;
  return {
    ...request,
    input: {
      ...plain,
      question: quote === undefined ? question : questionAbout(question),
      history: [...history.flatMap(plainTurns), ...(quote === undefined ? [] : quoteTurns(quote))],
    },
  };
};
