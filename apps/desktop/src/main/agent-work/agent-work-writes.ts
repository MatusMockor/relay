import { DeliveryUncertainError } from '@relay/engine';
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
import { isChanged, readable } from './agent-work-failures';
import type { AgentWorkTargetReader } from './agent-work-targets';
import type { OpenRuns } from './open-runs';
import type { Write, WriteDispatch } from './write-dispatch';
import { writeFingerprint } from './write-fingerprint';
import { type KeyedWrite, WriteOutcomes } from './write-outcomes';

const UNCERTAIN_MESSAGE =
  'Spojenie sa prerušilo skôr, než prišla odpoveď. Najprv skontroluj, či sa to odoslalo.';
const UNCERTAIN_ACTION_MESSAGE =
  'Spojenie sa prerušilo skôr, než prišla odpoveď. Skontroluj, či sa zmena prejavila.';

export interface AgentWorkWritesDeps {
  readonly dispatch: WriteDispatch;
  readonly runs: Pick<OpenRuns, 'shownFrom' | 'refresh'>;
  readonly targets: Pick<AgentWorkTargetReader, 'offeredFrom'>;
}

interface RememberedWrite<Value> extends Omit<KeyedWrite<Value>, 'identity' | 'write'> {
  readonly outcomes: WriteOutcomes<Value>;
  readonly write: Write<AgentWorkWrite<Value>>;
}

export class AgentWorkWrites {
  private readonly sent = new WriteOutcomes<null>();
  private readonly started = new WriteOutcomes<AgentWorkRef>();
  private readonly acting = new Map<string, Promise<void>>();

  constructor(private readonly deps: AgentWorkWritesDeps) {}

  reply(input: AgentWorkReplyInput): Promise<AgentWorkWrite<null>> {
    const { ref, text, files, requestKey } = input;
    return this.toRun(ref, (shownFrom) =>
      this.keyed(ref.source, shownFrom, {
        outcomes: this.sent,
        requestKey,
        fingerprint: writeFingerprint(['reply', agentWorkKeyOf(ref), text], files),
        write: (source, signal) => source.reply(input, signal),
      }),
    );
  }

  decide(input: AgentWorkDecisionInput): Promise<AgentWorkWrite<null>> {
    const { ref, requestId, decision, requestKey } = input;
    return this.toRun(ref, (shownFrom) =>
      this.keyed(ref.source, shownFrom, {
        outcomes: this.sent,
        requestKey,
        fingerprint: writeFingerprint(['decide', agentWorkKeyOf(ref), requestId, decision]),
        write: (source, signal) => source.decide(input, signal),
      }),
    );
  }

  async start(input: AgentWorkStartInput): Promise<AgentWorkWrite<AgentWorkRef>> {
    const { files, ...work } = input.work;
    try {
      return await this.keyed(work.source, this.deps.targets.offeredFrom(work.source), {
        outcomes: this.started,
        requestKey: input.requestKey,
        fingerprint: writeFingerprint(['start', work], files),
        write: (source, signal) => source.start(input, signal),
      });
    } catch (error) {
      throw readable(error);
    }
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

  private async keyed<Value>(
    kind: AgentWorkSourceKind,
    shownFrom: string | null,
    { outcomes, requestKey, fingerprint, write }: RememberedWrite<Value>,
  ): Promise<AgentWorkWrite<Value>> {
    const identity = await this.deps.dispatch.bind(kind, shownFrom);
    return outcomes.once({
      identity,
      requestKey,
      fingerprint,
      write: () =>
        this.deps.dispatch.send({
          kind,
          identity,
          write,
          uncertain: () => ({ status: 'uncertain', message: UNCERTAIN_MESSAGE }),
        }),
    });
  }

  private act(name: readonly string[], ref: AgentWorkRef, write: Write<void>): Promise<void> {
    const key = JSON.stringify([...name, agentWorkKeyOf(ref)]);
    const running = this.acting.get(key);
    if (running !== undefined) {
      return running;
    }
    const action = this.toRun(ref, (shownFrom) => this.once(ref.source, shownFrom, write)).finally(
      () => {
        this.acting.delete(key);
      },
    );
    this.acting.set(key, action);
    return action;
  }

  private async once(
    kind: AgentWorkSourceKind,
    shownFrom: string | null,
    write: Write<void>,
  ): Promise<void> {
    const identity = await this.deps.dispatch.bind(kind, shownFrom);
    await this.deps.dispatch.send({
      kind,
      identity,
      write,
      uncertain: () => {
        throw new DeliveryUncertainError(UNCERTAIN_ACTION_MESSAGE);
      },
    });
  }

  private async toRun<Result>(
    ref: AgentWorkRef,
    write: (shownFrom: string | null) => Promise<Result>,
  ): Promise<Result> {
    try {
      return await write(this.deps.runs.shownFrom(ref));
    } catch (error) {
      if (isChanged(error)) {
        this.deps.runs.refresh(ref);
      }
      throw readable(error);
    }
  }
}
