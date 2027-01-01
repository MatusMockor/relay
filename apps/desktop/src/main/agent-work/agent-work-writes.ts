import {
  AgentSourceError,
  type AgentWorkSource,
  ForbiddenCallError,
  UnconfirmedWorkError,
} from '@relay/agent-overview';
import { DeliveryUncertainError, type Logger } from '@relay/engine';
import {
  type AgentWorkDecisionInput,
  agentWorkKeyOf,
  type AgentWorkRef,
  type AgentWorkReplyInput,
  type AgentWorkResumeInput,
  type AgentWorkSourceKind,
  type AgentWorkStartInput,
  type AgentWorkStopInput,
  type AgentWorkWrite,
} from '@relay/shared/domain';
import type { AgentWorkAccess } from './agent-work-access';
import { isUnexpected, readable } from './agent-work-failures';
import { untilAborted } from './until-aborted';
import { writeFingerprint } from './write-fingerprint';
import { WriteOutcomes } from './write-outcomes';

const UNCERTAIN_MESSAGE =
  'Spojenie sa prerušilo skôr, než prišla odpoveď. Najprv skontroluj, či sa to odoslalo.';
const UNCERTAIN_ACTION_MESSAGE =
  'Spojenie sa prerušilo skôr, než prišla odpoveď. Skontroluj, či sa zmena prejavila.';

type Write<Result> = (source: AgentWorkSource, signal: AbortSignal) => Promise<Result>;

export interface AgentWorkWritesDeps {
  readonly access: AgentWorkAccess;
  readonly refreshOverview: (source: AgentWorkSourceKind) => void;
  readonly logger: Logger;
  readonly timeoutMs: number;
}

export class AgentWorkWrites {
  private readonly sent = new WriteOutcomes<null>();
  private readonly started = new WriteOutcomes<AgentWorkRef>();
  private readonly acting = new Map<string, Promise<void>>();

  constructor(private readonly deps: AgentWorkWritesDeps) {}

  reply(input: AgentWorkReplyInput): Promise<AgentWorkWrite<null>> {
    const { ref, text, files, requestKey } = input;
    return this.sent.once({
      requestKey,
      fingerprint: writeFingerprint(['reply', agentWorkKeyOf(ref), text], files),
      write: () => this.keyed(ref.source, (source, signal) => source.reply(input, signal)),
    });
  }

  decide(input: AgentWorkDecisionInput): Promise<AgentWorkWrite<null>> {
    const { ref, requestId, decision, requestKey } = input;
    return this.sent.once({
      requestKey,
      fingerprint: writeFingerprint(['decide', agentWorkKeyOf(ref), requestId, decision]),
      write: () => this.keyed(ref.source, (source, signal) => source.decide(input, signal)),
    });
  }

  start(input: AgentWorkStartInput): Promise<AgentWorkWrite<AgentWorkRef>> {
    const { files, ...work } = input.work;
    return this.started.once({
      requestKey: input.requestKey,
      fingerprint: writeFingerprint(['start', work], files),
      write: () => this.keyed(work.source, (source, signal) => source.start(input, signal)),
    });
  }

  stop(input: AgentWorkStopInput): Promise<void> {
    const { ref, stopKey } = input;
    return this.act(['stop', stopKey], ref, (source, signal) => source.stop(input, signal));
  }

  resumeAgent(input: AgentWorkResumeInput): Promise<void> {
    const { ref, agentId } = input;
    return this.act(['resume', agentId], ref, (source, signal) =>
      source.resumeAgent(input, signal),
    );
  }

  private keyed<Value>(
    kind: AgentWorkSourceKind,
    write: Write<AgentWorkWrite<Value>>,
  ): Promise<AgentWorkWrite<Value>> {
    return this.send(kind, write, () => ({ status: 'uncertain', message: UNCERTAIN_MESSAGE }));
  }

  private act(act: readonly string[], ref: AgentWorkRef, write: Write<void>): Promise<void> {
    const key = JSON.stringify([...act, agentWorkKeyOf(ref)]);
    const running = this.acting.get(key);
    if (running !== undefined) {
      return running;
    }
    const action = this.send(ref.source, write, () => {
      throw new DeliveryUncertainError(UNCERTAIN_ACTION_MESSAGE);
    }).finally(() => {
      this.acting.delete(key);
    });
    this.acting.set(key, action);
    return action;
  }

  private async send<Result>(
    kind: AgentWorkSourceKind,
    write: Write<Result>,
    uncertain: () => Result,
  ): Promise<Result> {
    const { source, signal } = await this.deps.access.enter(kind).catch((error: unknown) => {
      throw readable(error);
    });
    const timeout = AbortSignal.timeout(this.deps.timeoutMs);
    const deadline = AbortSignal.any([signal, timeout]);
    try {
      return await untilAborted(deadline, () => write(source, deadline));
    } catch (error) {
      if (this.isKnownFailure(error, deadline)) {
        throw readable(error);
      }
      if (isUnexpected(error)) {
        this.deps.logger.warn('Agent work write ended unexpectedly', { source: kind, error });
      }
      return uncertain();
    } finally {
      this.deps.refreshOverview(kind);
    }
  }

  private isKnownFailure(error: unknown, deadline: AbortSignal): boolean {
    if (error instanceof ForbiddenCallError) {
      return true;
    }
    if (error instanceof UnconfirmedWorkError) {
      return false;
    }
    return error instanceof AgentSourceError && !deadline.aborted;
  }
}
