import { and, gte, notInArray } from 'drizzle-orm';
import type { KeptLaunchDetails, LaunchDetails, LaunchDetailsRepository } from '../discord';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { launchDetails, launchRecords } from './schema';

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

  async prune({ launching, since }: KeptLaunchDetails): Promise<void> {
    const shown = this.db
      .select({ requestKey: launchRecords.requestKey })
      .from(launchRecords)
      .where(gte(launchRecords.createdAt, since.toISOString()));
    await retryWhileBusy(() =>
      this.db
        .delete(launchDetails)
        .where(
          and(
            notInArray(launchDetails.requestKey, shown),
            notInArray(launchDetails.requestKey, [...launching()]),
          ),
        )
        .run(),
    );
  }
}
