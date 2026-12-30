import type { LaunchRecord, LaunchRecordRepository } from '@relay/agent-launch';
import type { BridgeLog } from '../logging';

export class ReportedLaunchRecords implements LaunchRecordRepository {
  constructor(
    private readonly records: LaunchRecordRepository,
    private readonly log: BridgeLog,
  ) {}

  find(requestKey: string): Promise<LaunchRecord | null> {
    return this.records.find(requestKey);
  }

  findBySource(sourceFingerprint: string): Promise<LaunchRecord[]> {
    return this.records.findBySource(sourceFingerprint);
  }

  async save(record: LaunchRecord): Promise<void> {
    await this.records.save(record);
    this.log.write({ event: 'launch-recorded' });
  }
}
