import type {
  AgentLauncher,
  LaunchFailureReason,
  LaunchOutcome,
  LaunchRequest,
} from '@relay/agent-launch';

export const threadUrl = (environmentId: string, threadId: string): string =>
  `https://app.t3.codes/threads/${environmentId}/${threadId}`;

type StartedOutcome = Extract<LaunchOutcome, { status: 'started' }>;

export class MemoryAgentLauncher implements AgentLauncher {
  readonly requests: LaunchRequest[] = [];
  readonly threads = new Map<string, StartedOutcome>();
  outage: { reason: LaunchFailureReason; detail: string } | null = null;
  loseReply: Error | null = null;
  gate: Promise<unknown> = Promise.resolve();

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
    const started = this.createThread(request);
    return this.loseReply === null ? started : Promise.reject(this.loseReply);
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
