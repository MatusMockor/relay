import {
  createSourceFingerprint,
  type AgentLauncher,
  type LaunchFailureReason,
  type LaunchOutcome,
  type LaunchReconciler,
  type LaunchRequest,
  type LaunchSource,
} from '@relay/agent-launch';

export const threadUrl = (environmentId: string, threadId: string): string =>
  `https://app.t3.codes/threads/${environmentId}/${threadId}`;

type StartedOutcome = Extract<LaunchOutcome, { status: 'started' }>;

const UNCERTAIN: LaunchOutcome = { status: 'failed', reason: 'uncertain', detail: '' };

export class MemoryAgentLauncher implements AgentLauncher, LaunchReconciler {
  readonly requests: LaunchRequest[] = [];
  readonly threads = new Map<string, StartedOutcome>();
  readonly unsettled = new Map<string, string>();
  outage: { reason: LaunchFailureReason; detail: string } | null = null;
  loseReply: Error | null = null;
  gate: Promise<unknown> = Promise.resolve();
  reconcileGate: Promise<unknown> = Promise.resolve();
  isThreadListed = true;

  async launch(request: LaunchRequest): Promise<LaunchOutcome> {
    this.requests.push(structuredClone(request));
    await this.gate;
    const known = this.threads.get(request.requestKey);
    if (known !== undefined) {
      return known;
    }
    if (this.outage !== null) {
      return { status: 'failed', ...this.outage };
    }
    const earlier = request.repeat === true ? null : await this.reconcile(request);
    if (earlier !== null) {
      return earlier;
    }
    const started = this.createThread(request);
    if (this.loseReply === null) {
      this.unsettled.delete(createSourceFingerprint(request));
      return started;
    }
    this.unsettled.set(createSourceFingerprint(request), request.requestKey);
    return Promise.reject(this.loseReply);
  }

  async reconcile(source: LaunchSource): Promise<LaunchOutcome | null> {
    await this.reconcileGate;
    const fingerprint = createSourceFingerprint(source);
    const requestKey = this.unsettled.get(fingerprint);
    if (requestKey === undefined) {
      return null;
    }
    const thread = this.threads.get(requestKey);
    if (thread === undefined || !this.isThreadListed) {
      return UNCERTAIN;
    }
    this.unsettled.delete(fingerprint);
    return { ...thread, isEarlier: true };
  }

  private createThread({ requestKey, choice }: LaunchRequest): StartedOutcome {
    const { environmentId } = choice;
    const threadId = `thread-${this.threads.size + 1}`;
    const url = threadUrl(environmentId, threadId);
    const outcome: StartedOutcome = { status: 'started', environmentId, threadId, url };
    this.threads.set(requestKey, outcome);
    return outcome;
  }
}
