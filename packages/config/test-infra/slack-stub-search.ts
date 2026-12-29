import type {
  SlackStubConversation,
  SlackStubMessage,
  SlackStubRecord,
  SlackStubState,
} from './slack-stub-types';

interface StubQuery {
  readonly words: readonly string[];
  readonly place: string | null;
}

const queryOf = (query: string): StubQuery => {
  const parts = query.toLowerCase().split(/\s+/).filter(Boolean);
  const place = parts.find((part) => part.startsWith('in:'))?.slice('in:'.length) ?? null;
  return { words: parts.filter((part) => !part.startsWith('in:')), place };
};

const isPlace = ({ name, user }: SlackStubConversation, place: string | null): boolean =>
  place === null || place === name || place === `<@${String(user).toLowerCase()}>`;

const threadQueryOf = ({ ts, thread_ts }: SlackStubMessage, channel: string): string =>
  typeof thread_ts === 'string' && thread_ts !== ts ? `?thread_ts=${thread_ts}&cid=${channel}` : '';

const nameOf = (state: SlackStubState, { user }: SlackStubMessage): unknown =>
  state.users.find(({ id }) => id === user)?.name;

export const searchStubMessages = (
  state: SlackStubState,
  params: Readonly<Record<string, string>>,
): readonly SlackStubRecord[] => {
  if (state.searchMatches.length > 0) {
    return state.searchMatches;
  }
  const { words, place } = queryOf(params.query ?? '');
  return state.conversations
    .filter((conversation) => isPlace(conversation, place))
    .flatMap(({ id, name }) =>
      (state.messages.get(id) ?? [])
        .filter(({ text }) => words.every((word) => String(text).toLowerCase().includes(word)))
        .map((message) => ({
          channel: { id, name },
          ts: message.ts,
          user: message.user,
          username: nameOf(state, message),
          text: message.text,
          permalink: `${state.team.url}archives/${id}/p${message.ts.replace('.', '')}${threadQueryOf(message, id)}`,
        })),
    )
    .sort((left, right) => (left.ts < right.ts ? 1 : -1))
    .slice(0, Number(params.count ?? '20'));
};
