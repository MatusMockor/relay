import type { LaunchRecord } from '@relay/agent-launch';
import { desc, gte, inArray } from 'drizzle-orm';
import type { LaunchDetails } from '../discord';
import type { BridgeDb } from './bridge-database';
import { rowsOrNone } from './older-schema';
import { launchDetails, launchRecords } from './schema';

export type RecordedLaunch = Pick<
  LaunchRecord,
  'requestKey' | 'container' | 'choice' | 'outcome' | 'createdAt'
>;

export interface LaunchHistoryEntry extends RecordedLaunch {
  readonly details: LaunchDetails | null;
}

export interface LaunchHistoryQuery {
  readonly since: Date;
  readonly limit: number;
}

export class SqliteLaunchHistoryRepository {
  constructor(private readonly db: BridgeDb) {}

  recent(query: LaunchHistoryQuery): LaunchHistoryEntry[] {
    const records = rowsOrNone(() => this.records(query));
    const details = rowsOrNone(() => this.details(records));
    const known = new Map(details.map((item) => [item.requestKey, item]));
    return records.map((record) => ({ ...record, details: known.get(record.requestKey) ?? null }));
  }

  private records({ limit, since }: LaunchHistoryQuery): RecordedLaunch[] {
    return this.db
      .select({
        requestKey: launchRecords.requestKey,
        container: launchRecords.container,
        choice: launchRecords.choice,
        outcome: launchRecords.outcome,
        createdAt: launchRecords.createdAt,
      })
      .from(launchRecords)
      .where(gte(launchRecords.createdAt, since.toISOString()))
      .orderBy(desc(launchRecords.createdAt))
      .limit(limit)
      .all();
  }

  private details(records: readonly RecordedLaunch[]): LaunchDetails[] {
    return this.db
      .select()
      .from(launchDetails)
      .where(
        inArray(
          launchDetails.requestKey,
          records.map(({ requestKey }) => requestKey),
        ),
      )
      .all();
  }
}
