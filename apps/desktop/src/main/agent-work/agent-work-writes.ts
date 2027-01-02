import { DeliveryUncertainError } from '@relay/engine';
import {
  type AgentWorkDecisionInput,
  agentWorkKeyOf,
  type AgentWorkRef,
  type AgentWorkReplyInput,
  type AgentWorkResumeInput,
  type AgentWorkRetryInput,
  type AgentWorkSourceKind,
  type AgentWorkStartInput,
  type AgentWorkStopInput,
  type AgentWorkWrite,
} from '@relay/shared/domain';
import { isChanged, readable } from './agent-work-failures';
import type { OpenRuns } from './open-runs';
import { readMarkedKey } from './source-mark';
import type { Write, WriteDispatch } from './write-dispatch';
import { writeFingerprint } from './write-fingerprint';
import { type KeyedWrite, WriteOutcomes } from './write-outcomes';

const UNCERTAIN_MESSAGE =
  'Spojenie sa prerušilo skôr, než prišla odpoveď. Najprv skontroluj, či sa to odoslalo.';
const UNCERTAIN_ACTION_MESSAGE =
  'Spojenie sa prerušilo skôr, než prišla odpoveď. Skontroluj, či sa zmena prejavila.';

export interface AgentWorkWritesDeps {
  readonly dispatch: WriteDispatch;
  readonly runs: Pick<OpenRuns, 'refresh'>;
}

interface RememberedWrite<Value> extends Omit<KeyedWrite<Value>, 'identity' | 'write'> {
  readonly outcomes: WriteOutcomes<Value>;
  readonly write: Write<AgentWorkWrite<Value>>;
  readonly uncertainMessage?: string;
}

interface RunAct {
  readonly key: readonly string[];
  readonly ref: AgentWorkRef;
  readonly shownFrom: readonly string[];
  readonly write: Write<void>;
}

export class AgentWorkWrites {
  private readonly sent = new WriteOutcomes<null>();
  private readonly started = new WriteOutcomes<AgentWorkRef>();
  private readonly acting = new Map<string, Promise<void>>();
  private readonly retrying = new Map<string, Promise<AgentWorkWrite<null>>>();

  constructor(private readonly deps: AgentWorkWritesDeps) {}

  reply(input: AgentWorkReplyInput): Promise<AgentWorkWrite<null>> {
    const { ref, sourceKey, text, files, requestKey } = input;
    const { shownFrom, key: replyKey } = readMarkedKey(input.replyKey);
    return this.toRun(ref, () =>
      this.keyed(ref.source, [sourceKey, shownFrom], {
        outcomes: this.sent,
        requestKey,
        fingerprint: writeFingerprint(['reply', agentWorkKeyOf(ref), text], files),
        write: (source, signal) => source.reply({ ...input, replyKey }, signal),
      }),
    );
  }

  decide(input: AgentWorkDecisionInput): Promise<AgentWorkWrite<null>> {
    const { ref, decision, requestKey } = input;
    const { shownFrom, key: requestId } = readMarkedKey(input.requestId);
    return this.toRun(ref, () =>
      this.keyed(ref.source, [shownFrom], {
        outcomes: this.sent,
        requestKey,
        fingerprint: writeFingerprint(['decide', agentWorkKeyOf(ref), requestId, decision]),
        write: (source, signal) => source.decide({ ...input, requestId }, signal),
      }),
    );
  }

  retry(input: AgentWorkRetryInput): Promise<AgentWorkWrite<null>> {
    const { ref, sourceKey, requestKey } = input;
    const key = JSON.stringify([agentWorkKeyOf(ref), input.retryKey]);
    const running = this.retrying.get(key);
    if (running !== undefined) {
      return running;
    }
    const { shownFrom, key: retryKey } = readMarkedKey(input.retryKey);
    const retry = this.toRun(ref, () =>
      this.keyed(ref.source, [sourceKey, shownFrom], {
        outcomes: this.sent,
        requestKey,
        fingerprint: writeFingerprint(['retry', agentWorkKeyOf(ref), retryKey]),
        write: (source, signal) => source.retry({ ref, retryKey, requestKey }, signal),
        uncertainMessage: UNCERTAIN_ACTION_MESSAGE,
      }),
    ).finally(() => {
      this.retrying.delete(key);
    });
    this.retrying.set(key, retry);
    return retry;
  }

  async start(input: AgentWorkStartInput): Promise<AgentWorkWrite<AgentWorkRef>> {
    const { files, ...work } = input.work;
    try {
      return await this.keyed(work.source, [input.sourceKey], {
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
    const { ref } = input;
    const { shownFrom, key: stopKey } = readMarkedKey(input.stopKey);
    return this.act({
      key: ['stop', input.stopKey],
      ref,
      shownFrom: [shownFrom],
      write: (source, signal) => source.stop({ ref, stopKey }, signal),
    });
  }

  resumeAgent(input: AgentWorkResumeInput): Promise<void> {
    const { ref, sourceKey, agentId } = input;
    return this.act({
      key: ['resume', sourceKey, agentId],
      ref,
      shownFrom: [sourceKey],
      write: (source, signal) => source.resumeAgent(input, signal),
    });
  }

  private async keyed<Value>(
    kind: AgentWorkSourceKind,
    shownFrom: readonly string[],
    {
      outcomes,
      requestKey,
      fingerprint,
      write,
      uncertainMessage = UNCERTAIN_MESSAGE,
    }: RememberedWrite<Value>,
  ): Promise<AgentWorkWrite<Value>> {
    const identity = await this.deps.dispatch.bind(kind, ...shownFrom);
    return outcomes.once({
      identity,
      requestKey,
      fingerprint,
      write: () =>
        this.deps.dispatch.send({
          kind,
          identity,
          write,
          uncertain: () => ({ status: 'uncertain', message: uncertainMessage }),
        }),
    });
  }

  private act({ key: name, ref, shownFrom, write }: RunAct): Promise<void> {
    const key = JSON.stringify([...name, agentWorkKeyOf(ref)]);
    const running = this.acting.get(key);
    if (running !== undefined) {
      return running;
    }
    const action = this.toRun(ref, () => this.once(ref.source, shownFrom, write)).finally(() => {
      this.acting.delete(key);
    });
    this.acting.set(key, action);
    return action;
  }

  private async once(
    kind: AgentWorkSourceKind,
    shownFrom: readonly string[],
    write: Write<void>,
  ): Promise<void> {
    const identity = await this.deps.dispatch.bind(kind, ...shownFrom);
    await this.deps.dispatch.send({
      kind,
      identity,
      write,
      uncertain: () => {
        throw new DeliveryUncertainError(UNCERTAIN_ACTION_MESSAGE);
      },
    });
  }

  private async toRun<Result>(ref: AgentWorkRef, write: () => Promise<Result>): Promise<Result> {
    try {
      return await write();
    } catch (error) {
      if (isChanged(error)) {
        this.deps.runs.refresh(ref);
      }
      throw readable(error);
    }
  }
}
