import { searchStubMessages } from './slack-stub-search';
import type { SlackStubMessage, SlackStubRecord, SlackStubState } from './slack-stub-types';

export type SlackStubParams = Readonly<Record<string, string>>;

const NOTIFYING = /<!(?:here|channel|everyone)(?:\|[^>]*)?>|<!subteam\^|<@[UW]/;

const failure = (error: string): SlackStubRecord => ({ ok: false, error });
const success = (body: SlackStubRecord = {}): SlackStubRecord => ({ ok: true, ...body });

const page = <Item>(items: readonly Item[], params: SlackStubParams, state: SlackStubState) => {
  const start = Number((params.cursor ?? 'next:0').replace('next:', ''));
  const size = Math.min(Number(params.limit ?? '100'), state.pageSize);
  const end = start + size;
  return {
    items: items.slice(start, end),
    response_metadata: { next_cursor: end < items.length ? `next:${String(end)}` : '' },
  };
};

const messagesOf = (state: SlackStubState, channel: string | undefined): SlackStubMessage[] => {
  const known = state.messages.get(channel ?? '');
  if (known !== undefined) {
    return known;
  }
  const created: SlackStubMessage[] = [];
  state.messages.set(channel ?? '', created);
  return created;
};

const within = (params: SlackStubParams) => (message: SlackStubMessage) => {
  const { oldest, latest } = params;
  const inclusive = params.inclusive === 'true';
  const afterOldest =
    oldest === undefined || message.ts > oldest || (inclusive && message.ts === oldest);
  const beforeLatest =
    latest === undefined || message.ts < latest || (inclusive && message.ts === latest);
  return afterOldest && beforeLatest;
};

const isReply = (message: SlackStubMessage): boolean =>
  typeof message.thread_ts === 'string' && message.thread_ts !== message.ts;

const history = (state: SlackStubState, params: SlackStubParams): SlackStubRecord => {
  const visible = messagesOf(state, params.channel)
    .filter((message) => !isReply(message) || message.subtype === 'thread_broadcast')
    .filter(within(params))
    .sort((left, right) => (left.ts < right.ts ? 1 : -1));
  const { items, response_metadata } = page(visible, params, state);
  return success({ messages: items, has_more: items.length < visible.length, response_metadata });
};

const replies = (state: SlackStubState, params: SlackStubParams): SlackStubRecord => {
  const all = messagesOf(state, params.channel);
  const target = all.find((message) => message.ts === params.ts);
  if (target === undefined) {
    return failure('thread_not_found');
  }
  const thread = isReply(target)
    ? [target]
    : all.filter((message) => message === target || message.thread_ts === target.ts);
  const ordered = thread
    .filter((message) => message === target || within(params)(message))
    .sort((left, right) => (left.ts < right.ts ? -1 : 1));
  const { items, response_metadata } = page(ordered, params, state);
  return success({ messages: items, response_metadata });
};

const post = (state: SlackStubState, params: SlackStubParams): SlackStubRecord => {
  const conversation = state.conversations.find(({ id }) => id === params.channel);
  if (conversation === undefined) {
    return failure('channel_not_found');
  }
  if (conversation.is_archived === true) {
    return failure('is_archived');
  }
  const messages = messagesOf(state, params.channel);
  state.sentCount += 1;
  const ts = `${String(state.sentAtSeconds)}.${String(state.sentCount).padStart(6, '0')}`;
  const text = params.text ?? '';
  const message: SlackStubMessage = {
    type: 'message',
    ts,
    text,
    user: state.self.userId,
    bot_id: 'BRELAY',
    bot_profile: { name: 'Relay osobne' },
    ...(params.thread_ts === undefined ? {} : { thread_ts: params.thread_ts }),
    ...(params.reply_broadcast === 'true' ? { subtype: 'thread_broadcast' } : {}),
  };
  messages.push(message);
  if (NOTIFYING.test(text)) {
    state.notifiedTexts.push(text);
  }
  return success({ channel: params.channel, ts, message });
};

const changeMessage = (
  state: SlackStubState,
  params: SlackStubParams,
  change: (messages: SlackStubMessage[], index: number) => SlackStubRecord,
): SlackStubRecord => {
  const messages = messagesOf(state, params.channel);
  const index = messages.findIndex(({ ts }) => ts === (params.ts ?? params.timestamp));
  return index === -1 ? failure('message_not_found') : change(messages, index);
};

const react = (state: SlackStubState, params: SlackStubParams, active: boolean): SlackStubRecord =>
  changeMessage(state, params, (messages, index) => {
    const message = messages[index] as SlackStubMessage;
    const reactions = (message.reactions ?? []) as { name: string; users: string[] }[];
    const mine = reactions.some(
      ({ name, users }) => name === params.name && users.includes(state.self.userId),
    );
    if (mine === active) {
      return failure(active ? 'already_reacted' : 'no_reaction');
    }
    const voters = reactions.find(({ name }) => name === params.name)?.users ?? [];
    const users = active
      ? [...voters, state.self.userId]
      : voters.filter((id) => id !== state.self.userId);
    const others = reactions.filter(({ name }) => name !== params.name);
    const changed = users.length === 0 ? [] : [{ name: params.name, count: users.length, users }];
    messages[index] = { ...message, reactions: [...others, ...changed] };
    return success();
  });

const conversations = (state: SlackStubState, params: SlackStubParams): SlackStubRecord => {
  const listed = state.conversations.filter(
    ({ muted }) => params.exclude_muted !== 'true' || muted !== true,
  );
  const { items, response_metadata } = page(listed, params, state);
  const channels = items.map(({ muted: _muted, is_member: _isMember, ...item }) => item);
  return success({ channels, response_metadata });
};

type Handler = (state: SlackStubState, params: SlackStubParams) => SlackStubRecord;

const found = (key: string, value: unknown, error: string): SlackStubRecord =>
  value === undefined ? failure(error) : success({ [key]: value });

export const SLACK_STUB_METHODS: Readonly<Record<string, Handler>> = {
  'auth.test': ({ team, self }) =>
    success({
      url: team.url,
      team: team.name,
      team_id: team.id,
      user: 'owner',
      user_id: self.userId,
    }),
  'chat.delete': (state, params) =>
    changeMessage(state, params, (messages, index) => {
      messages.splice(index, 1);
      return success({ channel: params.channel, ts: params.ts });
    }),
  'chat.getPermalink': ({ team }, params) =>
    success({
      permalink: `${team.url}archives/${params.channel ?? ''}/p${(params.message_ts ?? '').replace('.', '')}`,
    }),
  'chat.postMessage': post,
  'chat.update': (state, params) =>
    changeMessage(state, params, (messages, index) => {
      messages[index] = { ...(messages[index] as SlackStubMessage), text: params.text };
      if (NOTIFYING.test(params.text ?? '')) {
        state.notifiedTexts.push(params.text ?? '');
      }
      return success({ channel: params.channel, ts: params.ts, text: params.text });
    }),
  'conversations.history': history,
  'conversations.info': (state, params) =>
    found(
      'channel',
      state.conversations.find(({ id }) => id === params.channel),
      'channel_not_found',
    ),
  'conversations.mark': (state, params) => {
    state.readMarks.set(params.channel ?? '', params.ts ?? '');
    const conversation = state.conversations.find(({ id }) => id === params.channel);
    if (conversation !== undefined) {
      conversation.last_read = params.ts;
    }
    return success();
  },
  'conversations.replies': replies,
  'emoji.list': ({ emoji }) => success({ emoji }),
  'files.info': (state, params) =>
    found('file', state.fileInfo.get(params.file ?? ''), 'file_not_found'),
  'reactions.add': (state, params) => react(state, params, true),
  'reactions.remove': (state, params) => react(state, params, false),
  'search.messages': (state, params) => {
    const matches = searchStubMessages(state, params);
    return success({ messages: { total: matches.length, matches } });
  },
  'team.info': ({ team }) =>
    success({ team: { id: team.id, name: team.name, icon: { image_132: team.icon } } }),
  'usergroups.list': ({ usergroups }) => success({ usergroups }),
  'users.conversations': conversations,
  'users.info': (state, params) =>
    found(
      'user',
      state.users.find(({ id }) => id === params.user),
      'user_not_found',
    ),
  'users.list': (state, params) => {
    const { items, response_metadata } = page(state.users, params, state);
    return success({ members: items, response_metadata });
  },
};
