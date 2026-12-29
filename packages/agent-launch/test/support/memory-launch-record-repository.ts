import type { LaunchRecord, LaunchRecordRepository } from '../../src';

export class MemoryLaunchRecordRepository implements LaunchRecordRepository {
  private readonly records = new Map<string, LaunchRecord>();

  find(requestKey: string): Promise<LaunchRecord | null> {
    return Promise.resolve(structuredClone(this.records.get(requestKey) ?? null));
  }

  save(record: LaunchRecord): Promise<void> {
    this.records.set(record.requestKey, structuredClone(record));
    return Promise.resolve();
  }
}
