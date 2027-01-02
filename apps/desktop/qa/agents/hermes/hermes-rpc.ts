import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { HermesConversation } from './hermes-conversation';
import type { HermesDeskState } from './hermes-desk-state';

export interface HermesClient {
  readonly subscriptions: Set<string>;
  send(params: Readonly<Record<string, unknown>>): void;
}

class HermesRefusal {
  constructor(readonly reason: string) {}
}

const ParamsSchema = z.object({
  profile: z.string().default('work'),
  session_id: z.string().default(''),
  request_id: z.string().optional(),
  submission_id: z.string().default(''),
  subscription_id: z.string().default(''),
  prompt_id: z.string().default(''),
  execution_generation: z.number().optional(),
  text: z.string().default(''),
  scope: z.string().default('live'),
  query: z.string().optional(),
  limit: z.number().default(50),
  cursor: z.string().optional(),
  last_sequence: z.number().default(0),
  replay_epoch: z.string().optional(),
  name: z.string().default('subor'),
  filename: z.string().default('obrazok'),
  choice: z.string().optional(),
  answer: z.unknown().optional(),
});

type Params = z.infer<typeof ParamsSchema>;
type Method = (params: Params, client: HermesClient) => unknown;

const conversationIn = (state: HermesDeskState, { profile, session_id }: Params) =>
  state.conversations.find(
    (conversation) => conversation.id === session_id && conversation.profile === profile,
  );

const listed = (conversation: HermesConversation) => ({
  id: conversation.id,
  session_id: conversation.id,
  title: conversation.title,
  preview: '',
  last_reply: conversation.lastReply,
  source: 'tui',
  message_count: conversation.rows.length,
  started_at: conversation.startedAt,
  last_active_at: conversation.lastActiveAt,
  running: conversation.isRunning,
});

const attach = (conversation: HermesConversation, client: HermesClient) => {
  const subscription = randomUUID();
  conversation.isLive = true;
  conversation.follow(subscription, (params) => {
    client.send(params);
  });
  client.subscriptions.add(subscription);
  return {
    session_id: conversation.id,
    stored_session_id: conversation.id,
    subscription_id: subscription,
    running: conversation.isRunning,
    replay_epoch: conversation.epoch,
    last_sequence: conversation.sequence,
    execution_generation: conversation.generation,
    pending: conversation.pending,
    queue_held: false,
    prompts: conversation.prompts,
    open_requests: [],
    messages: [],
    info: { title: conversation.title, source: 'tui', started_at: conversation.startedAt },
  };
};

const create = (state: HermesDeskState, { profile, request_id }: Params, client: HermesClient) => {
  if (!state.profiles.has(profile)) {
    return new HermesRefusal('profile_mismatch');
  }
  const known = state.conversations.find(
    ({ requestId }) => request_id !== undefined && requestId === request_id,
  );
  const conversation =
    known ??
    new HermesConversation({
      profile,
      title: 'Nový rozhovor',
      startedAt: Date.now() / 1_000,
      ...(request_id === undefined ? {} : { requestId: request_id }),
    });
  if (known === undefined) {
    state.conversations.push(conversation);
  }
  return attach(conversation, client);
};

const submit = (conversation: HermesConversation, { submission_id, text }: Params) => {
  const known = conversation.admissions.find(({ input_id }) => input_id === submission_id);
  if (known !== undefined && known.text !== text) {
    return new HermesRefusal('admission_conflict');
  }
  return known ?? conversation.submit(submission_id, text);
};

const answer = (conversation: HermesConversation, params: Params, given: unknown) => {
  const isResolved = conversation.settle(params.prompt_id, { answer: given });
  return { status: isResolved ? 'resolved' : 'already_resolved', prompt_id: params.prompt_id };
};

const replay = (conversation: HermesConversation, params: Params) => {
  const isKnown =
    params.replay_epoch === conversation.epoch && params.last_sequence <= conversation.sequence;
  return {
    events: isKnown ? conversation.since(params.last_sequence) : [],
    latest_seq: conversation.sequence,
    replay_epoch: conversation.epoch,
    truncated: !isKnown,
    snapshot_required: !isKnown,
  };
};

const transcript = (conversation: HermesConversation, { limit, cursor }: Params) => {
  const end = cursor === undefined ? conversation.rows.length : Number(cursor);
  const start = Math.max(0, end - limit);
  return {
    session_id: conversation.id,
    rows: conversation.rows.slice(start, end),
    next_cursor: start === 0 ? null : String(start),
    reset: cursor === undefined,
  };
};

const interrupt = (conversation: HermesConversation, { execution_generation }: Params) => {
  if (execution_generation !== undefined && execution_generation !== conversation.generation) {
    return new HermesRefusal('stale_generation');
  }
  conversation.completes('interrupted');
  return { status: 'interrupted' };
};

const listing = (state: HermesDeskState, { profile, scope, query, cursor, limit }: Params) => {
  const isStored = scope === 'stored';
  if (!isStored && (query !== undefined || cursor !== undefined)) {
    return new HermesRefusal('invalid_params');
  }
  const wanted = query?.toLowerCase() ?? '';
  const matching = state
    .conversationsOf(profile, !isStored)
    .filter(({ id, title }) => `${id} ${title}`.toLowerCase().includes(wanted));
  const start = Number(cursor ?? 0);
  const end = start + limit;
  return {
    sessions: matching.slice(start, end).map(listed),
    scope,
    ...(isStored ? { next_cursor: end < matching.length ? String(end) : null } : {}),
  };
};

const listings = (state: HermesDeskState): Readonly<Record<string, Method>> => ({
  'profiles.list': () => ({
    profiles: [...state.profiles].map(([name, display_name]) => ({ name, display_name })),
  }),
  'session.active_list': ({ profile }) => ({
    sessions: state.conversationsOf(profile, true).map((conversation) => ({
      ...listed(conversation),
      status: conversation.status,
      last_active: conversation.lastActiveAt,
    })),
  }),
  'session.list': (params) => listing(state, params),
});

export const hermesMethods = (state: HermesDeskState): Readonly<Record<string, Method>> => {
  const inside =
    (work: (conversation: HermesConversation, params: Params, client: HermesClient) => unknown) =>
    (params: Params, client: HermesClient) => {
      const conversation = conversationIn(state, params);
      return conversation === undefined
        ? new HermesRefusal('not_found')
        : work(conversation, params, client);
    };
  return {
    ...listings(state),
    'session.create': (params, client) => create(state, params, client),
    'session.resume': inside((conversation, _params, client) => attach(conversation, client)),
    'session.detach': inside((conversation, { subscription_id }) => ({
      detached: conversation.leave(subscription_id),
    })),
    'session.transcript': inside(transcript),
    'session.events.since': inside(replay),
    'session.interrupt': inside(interrupt),
    'prompt.submit': inside(submit),
    'approval.respond': inside((conversation, params) =>
      answer(conversation, params, params.choice),
    ),
    'clarify.respond': inside((conversation, params) =>
      answer(conversation, params, params.answer),
    ),
    'file.attach': inside((_conversation, { name }) => ({ ref_text: `@file:/prilohy/${name}` })),
    'image.attach_bytes': inside((_conversation, { filename }) => ({
      path: `/prilohy/${filename}`,
      mime: 'image/png',
    })),
  };
};

const refusal = (reason: string) => ({
  error: { code: 4001, message: reason, data: { reason } },
});

export const callHermes = (
  methods: Readonly<Record<string, Method>>,
  method: string,
  params: unknown,
  client: HermesClient,
): Readonly<Record<string, unknown>> => {
  const { data } = ParamsSchema.safeParse(params ?? {});
  const run = methods[method];
  if (run === undefined) {
    return refusal('method_not_found');
  }
  if (data === undefined) {
    return refusal('invalid_params');
  }
  const result = run(data, client);
  return result instanceof HermesRefusal ? refusal(result.reason) : { result };
};
