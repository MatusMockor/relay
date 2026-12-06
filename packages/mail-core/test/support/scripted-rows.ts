export type ScriptedFetchKind = 'source' | 'summary' | 'other';

export interface ScriptedRowOptions {
  readonly repeatRows?: number;
  readonly strayRowUid?: number;
  readonly reverseRows?: boolean;
  readonly omitRows?: Readonly<Partial<Record<ScriptedFetchKind, readonly number[]>>>;
}

const fetchKindOf = (items: string): ScriptedFetchKind => {
  if (/BODY\.PEEK\[\]/i.test(items)) {
    return 'source';
  }
  if (/BODYSTRUCTURE/i.test(items) && /HEADER/i.test(items)) {
    return 'summary';
  }
  return 'other';
};

export const scriptedRows = (
  uids: readonly number[],
  items: string,
  options: ScriptedRowOptions,
): number[] => {
  const omitted = new Set(options.omitRows?.[fetchKindOf(items)] ?? []);
  const kept = uids.filter((uid) => !omitted.has(uid));
  const ordered = options.reverseRows === true ? [...kept].reverse() : kept;
  const repeated = ordered.flatMap((uid) =>
    Array.from({ length: options.repeatRows ?? 1 }, () => uid),
  );
  return options.strayRowUid === undefined ? repeated : [options.strayRowUid, ...repeated];
};
