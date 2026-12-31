const VOLATILE: readonly string[] = ['lastSyncedAt', 'status'];
const REPLACED = '/device/features';

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null;

export const lostValues = (before: unknown, after: unknown, path = ''): string[] => {
  if (path === REPLACED) {
    return [];
  }
  if (!isRecord(before)) {
    return Object.is(before, after)
      ? []
      : [`${path}: ${JSON.stringify(before)} became ${JSON.stringify(after)}`];
  }
  if (!isRecord(after)) {
    return [`${path} is gone`];
  }
  return Object.entries(before)
    .filter(([key]) => !VOLATILE.includes(key))
    .flatMap(([key, value]) => lostValues(value, after[key], `${path}/${key}`));
};
