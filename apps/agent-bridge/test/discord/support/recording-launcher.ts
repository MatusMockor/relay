import type { AgentLauncher, LaunchOutcome, LaunchRequest } from '@relay/agent-launch';

export const THREAD_URL = 'https://app.t3.codes/threads/env-local/thread-1';

export class RecordingLauncher implements AgentLauncher {
  readonly requests: LaunchRequest[] = [];
  outcome: LaunchOutcome = {
    status: 'started',
    environmentId: 'env-local',
    threadId: 'thread-1',
    url: THREAD_URL,
  };
  gate: Promise<unknown> = Promise.resolve();
  crash: Error | null = null;

  async launch(request: LaunchRequest): Promise<LaunchOutcome> {
    this.requests.push(structuredClone(request));
    await this.gate;
    return this.crash === null ? this.outcome : Promise.reject(this.crash);
  }
}
