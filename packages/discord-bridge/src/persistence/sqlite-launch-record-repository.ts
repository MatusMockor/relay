import type { LaunchRecord, LaunchRecordRepository } from '@relay/agent-launch';
import { eq } from 'drizzle-orm';
import type { BridgeDb } from './bridge-database';
import { retryWhileBusy } from './retry-while-busy';
import { launchRecords } from './schema';

export class SqliteLaunchRecordRepository implements LaunchRecordRepository {
  constructor(private readonly db: BridgeDb) {}

  async find(requestKey: string): Promise<LaunchRecord | null> {
    const [record] = await this.db
      .select()
      .from(launchRecords)
      .where(eq(launchRecords.requestKey, requestKey));
    return record ?? null;
  }

  async findBySource(sourceFingerprint: string): Promise<LaunchRecord[]> {
    return this.db
      .select()
      .from(launchRecords)
      .where(eq(launchRecords.sourceFingerprint, sourceFingerprint));
  }

  async save(record: LaunchRecord): Promise<void> {
    const { requestKey, ...content } = record;
    await retryWhileBusy(() =>
      this.db
        .insert(launchRecords)
        .values({ requestKey, ...content })
        .onConflictDoUpdate({ target: launchRecords.requestKey, set: content })
        .run(),
    );
  }
}
