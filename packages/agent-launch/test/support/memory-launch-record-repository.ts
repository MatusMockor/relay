import type { LaunchRecord, LaunchRecordRepository } from '../../src';

export class MemoryLaunchRecordRepository implements LaunchRecordRepository {
  private refusal: Error | null = null;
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

  refuseNextSave(refusal: Error): void {
    this.refusal = refusal;
  }

  save(record: LaunchRecord): Promise<void> {
    const { refusal } = this;
    this.refusal = null;
    if (refusal !== null) {
      return Promise.reject(refusal);
    }
    this.records.set(record.requestKey, structuredClone(record));
    return Promise.resolve();
  }
}
