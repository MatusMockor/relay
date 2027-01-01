import type {
  AgentWorkDecisionInput,
  AgentWorkDocument,
  AgentWorkEvent,
  AgentWorkPage,
  AgentWorkReplyInput,
  AgentWorkResumeInput,
  AgentWorkSourceKind,
  AgentWorkStartInput,
  AgentWorkStopInput,
  AgentWorkUpload,
  AgentWorkWrite,
  HermesNewWork,
  HermesWorkRef,
  HermesWorkTarget,
  PaperclipNewWork,
  PaperclipWorkRef,
  PaperclipWorkTarget,
} from '@relay/shared/domain';

export type AgentWorkListener = (event: AgentWorkEvent) => void;

interface AgentWorkShapes {
  readonly hermes: {
    readonly ref: HermesWorkRef;
    readonly targets: HermesWorkTarget[];
    readonly work: HermesNewWork;
  };
  readonly paperclip: {
    readonly ref: PaperclipWorkRef;
    readonly targets: PaperclipWorkTarget[];
    readonly work: PaperclipNewWork;
  };
}

export type AgentWorkRefOf<Kind extends AgentWorkSourceKind> = AgentWorkShapes[Kind]['ref'];

export type AgentWorkTargetsOf<Kind extends AgentWorkSourceKind> = AgentWorkShapes[Kind]['targets'];

export type AgentWorkReplyOf<Kind extends AgentWorkSourceKind> = AgentWorkReplyInput & {
  readonly ref: AgentWorkRefOf<Kind>;
};

export type AgentWorkDecisionOf<Kind extends AgentWorkSourceKind> = AgentWorkDecisionInput & {
  readonly ref: AgentWorkRefOf<Kind>;
};

export type AgentWorkStopOf<Kind extends AgentWorkSourceKind> = AgentWorkStopInput & {
  readonly ref: AgentWorkRefOf<Kind>;
};

export type AgentWorkResumeOf<Kind extends AgentWorkSourceKind> = AgentWorkResumeInput & {
  readonly ref: AgentWorkRefOf<Kind>;
};

export type AgentWorkStartOf<Kind extends AgentWorkSourceKind> = AgentWorkStartInput & {
  readonly work: AgentWorkShapes[Kind]['work'];
};

export interface AgentWorkSource<Kind extends AgentWorkSourceKind = AgentWorkSourceKind> {
  readonly kind: Kind;
  watch(ref: AgentWorkRefOf<Kind>, listener: AgentWorkListener, signal: AbortSignal): Promise<void>;
  earlier(ref: AgentWorkRefOf<Kind>, before: string, signal: AbortSignal): Promise<AgentWorkPage>;
  document(ref: AgentWorkRefOf<Kind>, key: string, signal: AbortSignal): Promise<AgentWorkDocument>;
  file(ref: AgentWorkRefOf<Kind>, fileId: string, signal: AbortSignal): Promise<AgentWorkUpload>;
  reply(input: AgentWorkReplyOf<Kind>, signal: AbortSignal): Promise<AgentWorkWrite<null>>;
  decide(input: AgentWorkDecisionOf<Kind>, signal: AbortSignal): Promise<AgentWorkWrite<null>>;
  stop(input: AgentWorkStopOf<Kind>, signal: AbortSignal): Promise<void>;
  resumeAgent(input: AgentWorkResumeOf<Kind>, signal: AbortSignal): Promise<void>;
  targets(signal: AbortSignal): Promise<AgentWorkTargetsOf<Kind>>;
  start(
    input: AgentWorkStartOf<Kind>,
    signal: AbortSignal,
  ): Promise<AgentWorkWrite<AgentWorkRefOf<Kind>>>;
  resolveLink(
    ref: AgentWorkRefOf<Kind>,
    path: string,
    signal: AbortSignal,
  ): Promise<AgentWorkRefOf<Kind> | null>;
}
