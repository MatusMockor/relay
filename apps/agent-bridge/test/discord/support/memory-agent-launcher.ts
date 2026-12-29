import {
  createSourceFingerprint,
  KeyedTurns,
  type AgentLauncher,
  type EarlierLaunches,
  type FailedLaunch,
  type LaunchFailureReason,
  type LaunchOutcome,
  type LaunchReconciler,
  type LaunchRequest,
  type LaunchSource,
  type StartedLaunch,
} from '@relay/agent-launch';

export const threadUrl = (environmentId: string, threadId: string): string =>
  `https://app.t3.codes/threads/${environmentId}/${threadId}`;

interface Attempt {
  request: LaunchRequest;
  thread: StartedLaunch;
  isSettled: boolean;
}

const UNCERTAIN: FailedLaunch = { status: 'failed', reason: 'uncertain', detail: '' };

export class MemoryAgentLauncher implements AgentLauncher, LaunchReconciler {
  readonly requests: LaunchRequest[] = [];
  readonly threads = new Map<string, StartedLaunch>();
  outage: { reason: LaunchFailureReason; detail: string } | null = null;
  loseReply: Error | null = null;
  gate: Promise<unknown> = Promise.resolve();
  reconcileGate: Promise<unknown> = Promise.resolve();
  isThreadListed = true;
  private readonly attempts = new Map<string, Attempt[]>();
  private readonly sources = new KeyedTurns();

  launch(request: LaunchRequest): Promise<LaunchOutcome> {
    this.requests.push(structuredClone(request));
    return this.sources.take(createSourceFingerprint(request), () => this.launchOnce(request));
  }

  async reconcile(source: LaunchSource): Promise<EarlierLaunches> {
    await this.reconcileGate;
    const attempts = this.attempts.get(createSourceFingerprint(source)) ?? [];
    const last = attempts.at(-1);
    if (last !== undefined && !last.isSettled && this.isThreadListed) {
      last.isSettled = true;
      const { choice, remember = false } = last.request;
      const started = { ...last.thread, isEarlier: true, recovered: { choice, remember } };
      return { started, unsettled: null };
    }
    const known = attempts.findLast(({ isSettled }) => isSettled);
    return {
      started: known === undefined ? null : { ...known.thread, isEarlier: true },
      unsettled: last === undefined || last.isSettled ? null : UNCERTAIN,
    };
  }

  private async launchOnce(request: LaunchRequest): Promise<LaunchOutcome> {
    await this.gate;
    const known = this.threads.get(request.requestKey);
    if (known !== undefined) {
      return known;
    }
    if (this.outage !== null) {
      return { status: 'failed', ...this.outage };
    }
    if (request.repeat === true) {
      return this.start(request);
    }
    const { started, unsettled } = await this.reconcile(request);
    return started ?? unsettled ?? this.start(request);
  }

  private start(request: LaunchRequest): Promise<LaunchOutcome> {
    const { environmentId } = request.choice;
    const threadId = `thread-${this.threads.size + 1}`;
    const url = threadUrl(environmentId, threadId);
    const thread: StartedLaunch = { status: 'started', environmentId, threadId, url };
    this.threads.set(request.requestKey, thread);
    const fingerprint = createSourceFingerprint(request);
    const attempt = { request, thread, isSettled: this.loseReply === null };
    this.attempts.set(fingerprint, [...(this.attempts.get(fingerprint) ?? []), attempt]);
    return this.loseReply === null ? Promise.resolve(thread) : Promise.reject(this.loseReply);
  }
}
