import type {
  SlackStubConversation,
  SlackStubMessage,
  SlackStubRecord,
  SlackStubState,
} from './slack-stub-types';

interface StubQuery {
  readonly words: readonly string[];
  readonly excluded: readonly string[];
  readonly modifiers: readonly string[];
  readonly place: string | null;
}

export interface SlackStubSearchPage {
  readonly matches: readonly SlackStubRecord[];
  readonly total: number;
  readonly paging: Readonly<Record<'count' | 'total' | 'page' | 'pages', number>>;
}

const TERM = /"([^"]*)"|\S+/g;

const queryOf = (query: string): StubQuery => {
  const terms = [...query.toLowerCase().matchAll(TERM)];
  const phrases = terms.flatMap(([, phrase]) => (phrase === undefined ? [] : [phrase]));
  const plain = terms.filter(([, phrase]) => phrase === undefined).map(([term]) => term);
  const words = plain.filter((term) => !term.includes(':') && !term.startsWith('-'));
  return {
    words: [...phrases, ...words],
    excluded: plain.filter((term) => term.startsWith('-')).map((term) => term.slice(1)),
    modifiers: plain.filter((term) => term.includes(':') && !term.startsWith('in:')),
    place: plain.find((term) => term.startsWith('in:'))?.slice('in:'.length) ?? null,
  };
};

const isMatch = (text: string, { words, excluded, modifiers }: StubQuery): boolean =>
  modifiers.length === 0 &&
  words.every((word) => text.includes(word)) &&
  !excluded.some((word) => text.includes(word));

const isPlace = ({ name, user }: SlackStubConversation, place: string | null): boolean =>
  place === null || place === name || place === `<@${String(user).toLowerCase()}>`;

const threadQueryOf = ({ ts, thread_ts }: SlackStubMessage, channel: string): string =>
  typeof thread_ts === 'string' && thread_ts !== ts ? `?thread_ts=${thread_ts}&cid=${channel}` : '';

const nameOf = (state: SlackStubState, { user }: SlackStubMessage): unknown =>
  state.users.find(({ id }) => id === user)?.name;

const allMatches = (state: SlackStubState, text: string): readonly SlackStubRecord[] => {
  if (state.searchMatches.length > 0) {
    return state.searchMatches;
  }
  const query = queryOf(text);
  return state.conversations
    .filter((conversation) => isPlace(conversation, query.place))
    .flatMap(({ id, name }) =>
      (state.messages.get(id) ?? [])
        .filter((message) => isMatch(String(message.text).toLowerCase(), query))
        .map((message) => ({
          channel: { id, name },
          ts: message.ts,
          user: message.user,
          username: nameOf(state, message),
          text: message.text,
          permalink: `${state.team.url}archives/${id}/p${message.ts.replace('.', '')}${threadQueryOf(message, id)}`,
        })),
    )
    .sort((left, right) => (left.ts < right.ts ? 1 : -1));
};

export const searchStubMessages = (
  state: SlackStubState,
  params: Readonly<Record<string, string>>,
): SlackStubSearchPage => {
  const found = allMatches(state, params.query ?? '');
  const count = Number(params.count ?? '20');
  const page = Number(params.page ?? '1');
  const total = found.length;
  return {
    matches: found.slice((page - 1) * count, page * count),
    total,
    paging: { count, total, page, pages: Math.ceil(total / count) },
  };
};
