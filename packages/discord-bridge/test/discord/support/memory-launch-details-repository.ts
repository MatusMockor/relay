import type { LaunchDetails, LaunchDetailsRepository } from '../../../src/discord';

export class MemoryLaunchDetailsRepository implements LaunchDetailsRepository {
  refusal: Error | null = null;
  readonly saved = new Map<string, LaunchDetails>();

  save(details: LaunchDetails): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    this.saved.set(details.requestKey, structuredClone(details));
    return Promise.resolve();
  }
}
