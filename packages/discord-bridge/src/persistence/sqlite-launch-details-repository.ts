import type { LaunchDetails, LaunchDetailsRepository } from '../discord';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { launchDetails } from './schema';

export class SqliteLaunchDetailsRepository implements LaunchDetailsRepository {
  constructor(private readonly db: BridgeDb) {}

  async save({ requestKey, ...content }: LaunchDetails): Promise<void> {
    await retryWhileBusy(() =>
      this.db
        .insert(launchDetails)
        .values({ requestKey, ...content })
        .onConflictDoUpdate({ target: launchDetails.requestKey, set: content })
        .run(),
    );
  }
}
