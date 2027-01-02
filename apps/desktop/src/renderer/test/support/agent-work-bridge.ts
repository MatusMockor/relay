import {
  type AgentWorkDecisionInput,
  type AgentWorkDetail,
  type AgentWorkDocument,
  type AgentWorkEvent,
  AgentWorkEventSchema,
  agentWorkKeyOf,
  type AgentWorkPage,
  type AgentWorkRef,
  AgentWorkRefSchema,
  type AgentWorkReplyInput,
  type AgentWorkResumeInput,
  type AgentWorkRetryInput,
  type AgentWorkSearch,
  type AgentWorkSearchInput,
  type AgentWorkSourceKind,
  type AgentWorkStartInput,
  type AgentWorkStopInput,
  type AgentWorkTargets,
  type AgentWorkTargetsInput,
  type AgentWorkWrite,
  type ApiErrorBody,
  NO_WORK_FACTS,
} from '@relay/shared';
import {
  type IpcInvokeChannel,
  ipcInvokeChannels,
  type IpcResult,
  type IpcStreamHandlers,
  type RelayBridge,
} from '@relay/shared/ipc';

const PREFIX = 'local.agentWork.';

export const HERMES_WORK: AgentWorkRef = {
  source: 'hermes',
  profile: 'default',
  sessionId: 'session-1',
};

export const PAPERCLIP_WORK: AgentWorkRef = {
  source: 'paperclip',
  companyId: '11111111-1111-4111-8111-111111111111',
  issueId: '22222222-2222-4222-8222-222222222222',
};

export const agentWorkDetail = (input: Partial<AgentWorkDetail> = {}): AgentWorkDetail => ({
  ref: PAPERCLIP_WORK,
  sourceKey: 'paperclip-1',
  title: 'Porovnanie dodávateľov',
  state: 'done',
  place: 'Ukážková firma',
  code: null,
  priority: null,
  startedAt: '2026-12-29T09:00:00.000Z',
  updatedAt: '2026-12-29T10:00:00.000Z',
  agent: null,
  entries: [],
  hasEarlier: false,
  requests: [],
  working: false,
  stopKey: null,
  reply: { allowed: true },
  replyKey: 'open',
  replyNotice: null,
  acceptsFiles: true,
  ...NO_WORK_FACTS,
  ...input,
});

interface Watcher {
  readonly ref: AgentWorkRef;
  readonly handlers: IpcStreamHandlers<AgentWorkEvent>;
}

interface RecordedWrites {
  readonly reply: AgentWorkReplyInput[];
  readonly decide: AgentWorkDecisionInput[];
  readonly retry: AgentWorkRetryInput[];
  readonly start: AgentWorkStartInput[];
  readonly stop: AgentWorkStopInput[];
  readonly resumeAgent: AgentWorkResumeInput[];
  readonly openFile: { readonly ref: AgentWorkRef; readonly fileId: string }[];
}

type Answers = {
  readonly [Name in keyof RecordedWrites]: () => unknown;
} & {
  readonly earlier: (input: { readonly ref: AgentWorkRef; readonly before: string }) => unknown;
  readonly document: (input: { readonly ref: AgentWorkRef; readonly key: string }) => unknown;
  readonly targets: (input: AgentWorkTargetsInput) => unknown;
  readonly search: (input: AgentWorkSearchInput) => unknown;
  readonly resolveLink: (input: { readonly ref: AgentWorkRef; readonly path: string }) => unknown;
};

export class AgentWorkBridgeStub {
  page: AgentWorkPage | Promise<AgentWorkPage> = { entries: [], hasEarlier: false };
  documents: Readonly<Record<string, AgentWorkDocument>> = {};
  links: Readonly<Record<string, AgentWorkRef>> = {};
  targets: AgentWorkTargets = { hermes: null, paperclip: null };
  found: Readonly<Record<AgentWorkSourceKind, AgentWorkSearch | Promise<AgentWorkSearch>>> = {
    hermes: { hits: [], complete: true },
    paperclip: { hits: [], complete: true },
  };
  readonly searches: AgentWorkSearchInput[] = [];
  targetsOf: ((source: AgentWorkSourceKind) => Promise<AgentWorkTargets>) | null = null;
  written: AgentWorkWrite<null> | Promise<AgentWorkWrite<null>> = { status: 'done', value: null };
  started: AgentWorkWrite<AgentWorkRef> | Promise<AgentWorkWrite<AgentWorkRef>> = {
    status: 'done',
    value: PAPERCLIP_WORK,
  };
  failure: ApiErrorBody | null = null;
  refusedStart: ApiErrorBody | Promise<ApiErrorBody> | null = null;
  reading: 'answers' | 'fails' = 'answers';
  holdDetails = false;
  readonly writes: RecordedWrites = {
    reply: [],
    decide: [],
    retry: [],
    start: [],
    stop: [],
    resumeAgent: [],
    openFile: [],
  };
  readonly asked: string[] = [];
  readonly before: string[] = [];
  private readonly details = new Map<string, AgentWorkDetail>();
  private readonly watchers = new Set<Watcher>();

  constructor(private readonly inner: RelayBridge | null = null) {}

  readonly bridge: RelayBridge = {
    invoke: async (channel, ...args) => {
      if (!channel.startsWith(PREFIX) && this.inner !== null) {
        return this.inner.invoke(channel, ...args);
      }
      return (await this.answer(channel, args[0])) as IpcResult<never>;
    },
    subscribe: (channel, handlers, ...args) => {
      if (channel !== 'local.agentWork.watch') {
        return this.inner?.subscribe(channel, handlers, ...args) ?? (() => undefined);
      }
      return this.watch({
        ref: AgentWorkRefSchema.parse(args[0]),
        handlers: handlers as unknown as IpcStreamHandlers<AgentWorkEvent>,
      });
    },
  };

  get watching(): readonly AgentWorkRef[] {
    return [...this.watchers].map(({ ref }) => ref);
  }

  setDetail(detail: AgentWorkDetail): void {
    this.details.set(agentWorkKeyOf(detail.ref), detail);
    this.publish(detail.ref, { type: 'detail', detail });
  }

  publish(ref: AgentWorkRef, event: AgentWorkEvent): void {
    const parsed = AgentWorkEventSchema.parse(event);
    this.watchersOf(ref).forEach(({ handlers }) => {
      handlers.onEvent(parsed);
    });
  }

  close(ref: AgentWorkRef, error: ApiErrorBody | null = null): void {
    this.watchersOf(ref).forEach((watcher) => {
      this.watchers.delete(watcher);
      if (error === null) {
        watcher.handlers.onEnd?.();
        return;
      }
      watcher.handlers.onError?.(error);
    });
  }

  private watchersOf(ref: AgentWorkRef): readonly Watcher[] {
    return [...this.watchers].filter(
      (watcher) => agentWorkKeyOf(watcher.ref) === agentWorkKeyOf(ref),
    );
  }

  private watch(watcher: Watcher): () => void {
    this.watchers.add(watcher);
    if (this.reading === 'fails') {
      queueMicrotask(() => {
        watcher.handlers.onEvent({
          type: 'problem',
          problem: { code: 'offline', message: 'Zdroj neodpovedá.' },
        });
      });
    }
    const detail = this.details.get(agentWorkKeyOf(watcher.ref));
    if (detail !== undefined && this.reading === 'answers' && !this.holdDetails) {
      queueMicrotask(() => {
        if (this.watchers.has(watcher)) {
          watcher.handlers.onEvent({ type: 'detail', detail });
        }
      });
    }
    return () => {
      this.watchers.delete(watcher);
    };
  }

  private async answer(channel: IpcInvokeChannel, input: unknown): Promise<IpcResult<unknown>> {
    const contract = ipcInvokeChannels[channel];
    const parsed = contract.input.safeParse(input);
    if (!parsed.success || !channel.startsWith(PREFIX)) {
      return { ok: false, error: { code: 'validation_failed', message: `Neplatné ${channel}` } };
    }
    const name = channel.slice(PREFIX.length) as keyof Answers;
    this.asked.push(name);
    this.record(name, parsed.data);
    const failure = (name === 'start' ? await this.refusedStart : null) ?? this.failure;
    if (failure !== null) {
      return { ok: false, error: failure };
    }
    const answer = this.answers[name] as (value: unknown) => unknown;
    return { ok: true, data: contract.output.parse(await answer(parsed.data)) };
  }

  private targetsFor(
    source: AgentWorkSourceKind | undefined,
  ): AgentWorkTargets | Promise<AgentWorkTargets> {
    if (source === undefined) {
      return this.targets;
    }
    return this.targetsOf?.(source) ?? this.targetsOnly(source);
  }

  private targetsOnly(source: AgentWorkSourceKind): AgentWorkTargets {
    const { problems, sourceKeys } = this.targets;
    return {
      hermes: null,
      paperclip: null,
      [source]: this.targets[source],
      problems: { [source]: problems?.[source] },
      sourceKeys: { [source]: sourceKeys?.[source] },
    };
  }

  private record(name: keyof Answers, input: unknown): void {
    if (Object.hasOwn(this.writes, name)) {
      (this.writes[name as keyof RecordedWrites] as unknown[]).push(input);
    }
  }

  private readonly answers: Answers = {
    earlier: ({ before }) => {
      this.before.push(before);
      return this.page;
    },
    document: ({ key }) => this.documents[key],
    targets: (input) => this.targetsFor(input?.source),
    search: (input) => {
      this.searches.push(input);
      return this.found[input.source];
    },
    resolveLink: ({ path }) => this.links[path] ?? null,
    reply: () => this.written,
    decide: () => this.written,
    retry: () => this.written,
    start: () => this.started,
    stop: () => ({ ok: true }),
    resumeAgent: () => ({ ok: true }),
    openFile: () => ({ ok: true }),
  };
}
