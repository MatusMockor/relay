import type {
  AgentWorkListener,
  AgentWorkRefOf,
  AgentWorkReplyOf,
  AgentWorkResumeOf,
  AgentWorkRetryOf,
  AgentWorkSource,
  AgentWorkTargetsOf,
  SourceWorkDetail,
} from '@relay/agent-overview';
import {
  type AgentWorkDecisionInput,
  type AgentWorkPage,
  type AgentWorkRef,
  type AgentWorkSearch,
  type AgentWorkSourceKind,
  type AgentWorkStartInput,
  type AgentWorkStopInput,
  type AgentWorkUpload,
  type AgentWorkWrite,
  NO_WORK_FACTS,
} from '@relay/shared/domain';

export const HERMES_REF = {
  source: 'hermes',
  profile: 'default',
  sessionId: 'session-1',
} as const;

export const PAPERCLIP_REF = {
  source: 'paperclip',
  companyId: '11111111-1111-4111-8111-111111111111',
  issueId: '22222222-2222-4222-8222-222222222222',
} as const;

export const workDetail = (ref: AgentWorkRef, title = 'Porovnanie ponúk'): SourceWorkDetail => ({
  ref,
  title,
  state: 'working',
  place: null,
  code: null,
  priority: null,
  startedAt: null,
  updatedAt: '2026-12-29T10:00:00.000Z',
  agent: null,
  entries: [],
  hasEarlier: false,
  requests: [],
  working: true,
  stopKey: 'run-1',
  reply: { allowed: true },
  replyKey: 'open',
  replyNotice: null,
  acceptsFiles: true,
  ...NO_WORK_FACTS,
});

export interface StubConnection {
  readonly ref: AgentWorkRef;
  readonly signal: AbortSignal;
  readonly emit: AgentWorkListener;
  readonly drop: (error: Error) => void;
  readonly end: () => void;
}

type Answer<Value> = (signal: AbortSignal) => Promise<Value>;

const written: Answer<AgentWorkWrite<null>> = () =>
  Promise.resolve({ status: 'done', value: null });

export class StubAgentWork<Kind extends AgentWorkSourceKind> implements AgentWorkSource<Kind> {
  readonly connections: StubConnection[] = [];
  readonly replies: AgentWorkReplyOf<Kind>[] = [];
  readonly decisions: AgentWorkDecisionInput[] = [];
  readonly starts: AgentWorkStartInput[] = [];
  readonly stops: AgentWorkStopInput[] = [];
  readonly resumed: AgentWorkResumeOf<Kind>[] = [];
  readonly retries: AgentWorkRetryOf<Kind>[] = [];
  readonly searches: string[] = [];
  onRetry = written;
  onSearch: Answer<AgentWorkSearch> = () => Promise.resolve({ hits: [], complete: true });
  onReply = written;
  onDecide = written;
  onStop: Answer<void> = () => Promise.resolve();
  onStart: Answer<AgentWorkWrite<AgentWorkRefOf<Kind>>>;
  onTargets: Answer<AgentWorkTargetsOf<Kind>>;
  onEarlier: Answer<AgentWorkPage> = () => Promise.resolve({ entries: [], hasEarlier: false });
  onFile: Answer<AgentWorkUpload> = () =>
    Promise.resolve({
      name: 'ponuka.pdf',
      mimeType: 'application/pdf',
      bytes: new Uint8Array([1, 2]),
    });

  constructor(
    readonly kind: Kind,
    ref: AgentWorkRefOf<Kind>,
    targets: AgentWorkTargetsOf<Kind>,
  ) {
    this.onStart = () => Promise.resolve({ status: 'done', value: ref });
    this.onTargets = () => Promise.resolve(targets);
  }

  get live(): readonly StubConnection[] {
    return this.connections.filter(({ signal }) => !signal.aborted);
  }

  watch(
    ref: AgentWorkRefOf<Kind>,
    listener: AgentWorkListener,
    signal: AbortSignal,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.connections.push({ ref, signal, emit: listener, drop: reject, end: resolve });
    });
  }

  earlier(_ref: AgentWorkRefOf<Kind>, _before: string, signal: AbortSignal) {
    return this.onEarlier(signal);
  }

  document(_ref: AgentWorkRefOf<Kind>, key: string) {
    return Promise.resolve({ title: key, markdown: '# Návrh', at: null });
  }

  file(_ref: AgentWorkRefOf<Kind>, _fileId: string, signal: AbortSignal) {
    return this.onFile(signal);
  }

  reply(input: AgentWorkReplyOf<Kind>, signal: AbortSignal) {
    this.replies.push(input);
    return this.onReply(signal);
  }

  decide(input: AgentWorkDecisionInput, signal: AbortSignal) {
    this.decisions.push(input);
    return this.onDecide(signal);
  }

  stop(input: AgentWorkStopInput, signal: AbortSignal) {
    this.stops.push(input);
    return this.onStop(signal);
  }

  resumeAgent(input: AgentWorkResumeOf<Kind>) {
    this.resumed.push(input);
    return Promise.resolve();
  }

  retry(input: AgentWorkRetryOf<Kind>, signal: AbortSignal) {
    this.retries.push(input);
    return this.onRetry(signal);
  }

  search(query: string, signal: AbortSignal) {
    this.searches.push(query);
    return this.onSearch(signal);
  }

  targets(signal: AbortSignal) {
    return this.onTargets(signal);
  }

  start(input: AgentWorkStartInput, signal: AbortSignal) {
    this.starts.push(input);
    return this.onStart(signal);
  }

  resolveLink() {
    return Promise.resolve(null);
  }
}

export const stubHermesWork = () =>
  new StubAgentWork('hermes', HERMES_REF, [{ profile: 'default', label: 'Hlavný profil' }]);

export const stubPaperclipWork = () =>
  new StubAgentWork('paperclip', PAPERCLIP_REF, [
    { companyId: PAPERCLIP_REF.companyId, name: 'Ukážková firma', agents: [] },
  ]);
