import type { LaunchRecord, LaunchRecordRepository } from '../../src';

export class MemoryLaunchRecordRepository implements LaunchRecordRepository {
  refusal: Error | null = null;
  private readonly records = new Map<string, LaunchRecord>();

  find(requestKey: string): Promise<LaunchRecord | null> {
    return Promise.resolve(structuredClone(this.records.get(requestKey) ?? null));
  }

  findBySource(sourceFingerprint: string): Promise<LaunchRecord[]> {
    const records = [...this.records.values()];
    return Promise.resolve(
      structuredClone(records.filter((record) => record.sourceFingerprint === sourceFingerprint)),
    );
  }

  save(record: LaunchRecord): Promise<void> {
    if (this.refusal !== null) {
      return Promise.reject(this.refusal);
    }
    this.records.set(record.requestKey, structuredClone(record));
    return Promise.resolve();
  }
}
