import type { LaunchRecord } from '@relay/agent-launch';

export const createdAt = (record: LaunchRecord): number => Date.parse(record.createdAt);

const lastStarts = (records: readonly LaunchRecord[]): ReadonlyMap<string, number> => {
  const starts = new Map<string, number>();
  for (const record of records) {
    if (record.outcome.status === 'started') {
      const known = starts.get(record.sourceFingerprint) ?? 0;
      starts.set(record.sourceFingerprint, Math.max(known, createdAt(record)));
    }
  }
  return starts;
};

export const unsettledAmong = <T extends LaunchRecord>(records: readonly T[]): ReadonlySet<T> => {
  const starts = lastStarts(records);
  return new Set(
    records.filter(
      (record) =>
        record.outcome.status === 'failed' &&
        record.outcome.reason === 'uncertain' &&
        createdAt(record) > (starts.get(record.sourceFingerprint) ?? 0),
    ),
  );
};
