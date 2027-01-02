import {
  AgentSourceError,
  type AgentWorkSource,
  changedWork,
  ForbiddenCallError,
  UnconfirmedWorkError,
} from '@relay/agent-overview';
import type { Logger } from '@relay/engine';
import type { AgentWorkSourceKind } from '@relay/shared/domain';
import type { AgentWorkAccess } from './agent-work-access';
import { isUnexpected } from './agent-work-failures';
import { untilAborted } from './until-aborted';

const SOURCE_CHANGED_MESSAGE =
  'Nastavenie zdroja sa medzitým zmenilo, nič sa neodoslalo. Skontroluj ho a skús to znova.';
const NOT_CONFIGURED = '';

export type Write<Result> = (source: AgentWorkSource, signal: AbortSignal) => Promise<Result>;

export interface DispatchedWrite<Result> {
  readonly kind: AgentWorkSourceKind;
  readonly identity: string;
  readonly write: Write<Result>;
  readonly uncertain: () => Result;
}

export interface WriteDispatchDeps {
  readonly access: AgentWorkAccess;
  readonly refreshOverview: (source: AgentWorkSourceKind) => void;
  readonly logger: Logger;
  readonly timeoutMs: number;
}

const isKnownFailure = (error: unknown, deadline: AbortSignal): boolean => {
  if (error instanceof ForbiddenCallError) {
    return true;
  }
  if (error instanceof UnconfirmedWorkError) {
    return false;
  }
  return error instanceof AgentSourceError && !deadline.aborted;
};

export class WriteDispatch {
  constructor(private readonly deps: WriteDispatchDeps) {}

  async bind(kind: AgentWorkSourceKind, ...shownFrom: readonly string[]): Promise<string> {
    const identity = await this.deps.access.identity(kind);
    if (identity !== null && shownFrom.some((shown) => shown !== identity)) {
      throw changedWork(SOURCE_CHANGED_MESSAGE);
    }
    return identity ?? NOT_CONFIGURED;
  }

  async send<Result>({
    kind,
    identity,
    write,
    uncertain,
  }: DispatchedWrite<Result>): Promise<Result> {
    const entered = await this.deps.access.enter(kind);
    if (entered.identity !== identity || entered.signal.aborted) {
      throw changedWork(SOURCE_CHANGED_MESSAGE);
    }
    const timeout = AbortSignal.timeout(this.deps.timeoutMs);
    const deadline = AbortSignal.any([entered.signal, timeout]);
    try {
      return await untilAborted(deadline, () => write(entered.source, deadline));
    } catch (error) {
      this.deps.access.observe(kind, error);
      if (isKnownFailure(error, deadline)) {
        throw error;
      }
      if (isUnexpected(error)) {
        this.deps.logger.warn('Agent work write ended unexpectedly', { source: kind, error });
      }
      return uncertain();
    } finally {
      this.deps.refreshOverview(kind);
    }
  }
}
