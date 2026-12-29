import type { AddProjectOutcome, ProjectRegistry } from '@relay/agent-launch';

export class ClosedProjectRegistry implements ProjectRegistry {
  add(): Promise<AddProjectOutcome> {
    return Promise.resolve({ status: 'failed', reason: 'access-denied' });
  }
}
