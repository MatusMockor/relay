import type { LaunchRecord } from '@relay/agent-launch';

const createdAt = (record: LaunchRecord): number => Date.parse(record.createdAt);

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

export const withinLimit = <T extends LaunchRecord>(records: readonly T[], limit: number): T[] => {
  const starts = lastStarts(records);
  const isUnsettled = (record: T): boolean =>
    record.outcome.status === 'failed' &&
    record.outcome.reason === 'uncertain' &&
    createdAt(record) > (starts.get(record.sourceFingerprint) ?? 0);
  const settled = records.filter((record) => !isUnsettled(record));
  const dropped = new Set<T>(settled.slice(0, Math.max(0, records.length - limit)));
  return records.filter((record) => !dropped.has(record));
};
