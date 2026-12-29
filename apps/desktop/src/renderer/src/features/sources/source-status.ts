import type { SourceStatus } from './merge-sources';

export interface SourceQuery {
  readonly data: unknown;
  readonly failureCount: number;
  readonly errorUpdateCount: number;
}

const hasFailed = (query: SourceQuery): boolean =>
  query.failureCount > 0 || query.errorUpdateCount > 0;

export const sourceStatusOf = (queries: readonly SourceQuery[]): SourceStatus => {
  const missing = queries.filter((query) => query.data === undefined);
  if (missing.length === 0) {
    return 'ready';
  }
  return missing.some(hasFailed) ? 'failed' : 'loading';
};
