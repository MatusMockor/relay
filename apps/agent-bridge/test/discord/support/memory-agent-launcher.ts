import {
  createSourceFingerprint,
  type Clock,
  KeyedTurns,
  type AgentLauncher,
  type EarlierLaunches,
  type FailedLaunch,
  type LaunchFailureReason,
  type LaunchFollowUp,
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
  launchedAt: string;
  isSettled: boolean;
  isFinished: boolean;
}

const UNCERTAIN: FailedLaunch = { status: 'failed', reason: 'uncertain', detail: '' };

const followUpOf = ({ launchedAt, request }: Attempt): LaunchFollowUp => {
  const { choice, remember = false, requestKey } = request;
  return { requestKey, launchedAt, choice, remember };
};

const withFollowUps = (thread: StartedLaunch, attempts: readonly Attempt[]): StartedLaunch => {
  const followUps = attempts
    .filter(({ isFinished, isSettled }) => isSettled && !isFinished)
    .map(followUpOf);
  return followUps.length === 0 ? thread : { ...thread, followUps };
};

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

  constructor(private readonly clock: Clock) {}

  launch(request: LaunchRequest): Promise<LaunchOutcome> {
    this.requests.push(structuredClone(request));
    return this.sources.take(createSourceFingerprint(request), () => this.launchOnce(request));
  }

  async reconcile(source: LaunchSource): Promise<EarlierLaunches> {
    await this.reconcileGate;
    const attempts = this.attempts.get(createSourceFingerprint(source)) ?? [];
    if (this.isThreadListed) {
      for (const attempt of attempts) {
        attempt.isSettled = true;
      }
    }
    const known = attempts.findLast(({ isSettled }) => isSettled);
    return {
      started:
        known === undefined ? null : withFollowUps({ ...known.thread, isEarlier: true }, attempts),
      unsettled: attempts.at(-1)?.isSettled === false ? UNCERTAIN : null,
    };
  }

  complete(requestKey: string): Promise<void> {
    const attempt = this.attemptOf(requestKey);
    if (attempt !== undefined) {
      attempt.isFinished = true;
    }
    return Promise.resolve();
  }

  private attemptOf(requestKey: string): Attempt | undefined {
    return [...this.attempts.values()]
      .flat()
      .find(({ request }) => request.requestKey === requestKey);
  }

  private async launchOnce(request: LaunchRequest): Promise<LaunchOutcome> {
    await this.gate;
    const known = this.attemptOf(request.requestKey);
    if (known !== undefined) {
      known.isSettled = true;
      return withFollowUps(known.thread, [known]);
    }
    if (this.outage !== null) {
      return { status: 'failed', ...this.outage };
    }
    if (request.repeat === true) {
      return this.start(request);
    }
    const { started, unsettled } = await this.reconcile(request);
    return unsettled ?? started ?? this.start(request);
  }

  private start(request: LaunchRequest): Promise<LaunchOutcome> {
    const { environmentId } = request.choice;
    const threadId = `thread-${this.threads.size + 1}`;
    const url = threadUrl(environmentId, threadId);
    const thread: StartedLaunch = { status: 'started', environmentId, threadId, url };
    this.threads.set(request.requestKey, thread);
    const fingerprint = createSourceFingerprint(request);
    const attempt: Attempt = {
      request,
      thread,
      launchedAt: this.clock.now().toISOString(),
      isSettled: this.loseReply === null,
      isFinished: false,
    };
    this.attempts.set(fingerprint, [...(this.attempts.get(fingerprint) ?? []), attempt]);
    return this.loseReply === null
      ? Promise.resolve(withFollowUps(thread, [attempt]))
      : Promise.reject(this.loseReply);
  }
}
