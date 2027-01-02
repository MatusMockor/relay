const SEPARATOR = ',';

export const stopKeyOf = (runs: readonly { readonly id: string }[]): string | null =>
  runs.length === 0
    ? null
    : runs
        .map(({ id }) => id)
        .sort()
        .join(SEPARATOR);

export const runIdsOf = (stopKey: string): ReadonlySet<string> => new Set(stopKey.split(SEPARATOR));
