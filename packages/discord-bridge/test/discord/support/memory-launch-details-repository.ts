import type {
  KeptLaunchDetails,
  LaunchDetails,
  LaunchDetailsRepository,
} from '../../../src/discord';

export class MemoryLaunchDetailsRepository implements LaunchDetailsRepository {
  refusal: Error | null = null;
  readonly pruned: KeptLaunchDetails[] = [];
  readonly saved = new Map<string, LaunchDetails>();

  save(details: LaunchDetails): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    this.saved.set(details.requestKey, structuredClone(details));
    return Promise.resolve();
  }

  prune(kept: KeptLaunchDetails): Promise<void> {
    this.pruned.push(kept);
    return Promise.resolve();
  }
}
