import type { LaunchRecord } from '@relay/agent-launch';
import { unsettledAmong } from './unsettled-records';

export const withinLimit = <T extends LaunchRecord>(records: readonly T[], limit: number): T[] => {
  const unsettled = unsettledAmong(records);
  const settled = records.filter((record) => !unsettled.has(record));
  const dropped = new Set<T>(settled.slice(0, Math.max(0, records.length - limit)));
  return records.filter((record) => !dropped.has(record));
};
