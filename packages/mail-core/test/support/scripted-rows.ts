export type ScriptedFetchKind = 'source' | 'summary' | 'other';

export type LeadRow = 'flags' | 'size' | 'wrongSection' | 'badDate';

export interface StrayFlood {
  readonly rows: number;
  readonly when: RegExp;
}

export interface ScriptedRowOptions {
  readonly repeatRows?: number;
  readonly strayRowUid?: number;
  readonly reverseRows?: boolean;
  readonly omitRows?: Readonly<Partial<Record<ScriptedFetchKind, readonly number[]>>>;
  readonly leadRow?: LeadRow;
  readonly strayFlood?: StrayFlood;
}

export interface ScriptedRow {
  readonly uid: number;
  readonly lead: LeadRow | null;
}

const FLOOD_UID = 7;

const fetchKindOf = (items: string): ScriptedFetchKind => {
  if (/BODY\.PEEK\[\]/i.test(items)) {
    return 'source';
  }
  if (/BODYSTRUCTURE/i.test(items) && /HEADER/i.test(items)) {
    return 'summary';
  }
  return 'other';
};

const answerRows = (uid: number, options: ScriptedRowOptions): ScriptedRow[] => {
  const answers = Array.from({ length: options.repeatRows ?? 1 }, () => ({ uid, lead: null }));
  return options.leadRow === undefined ? answers : [{ uid, lead: options.leadRow }, ...answers];
};

const strayRows = (items: string, options: ScriptedRowOptions): ScriptedRow[] => {
  const single = options.strayRowUid === undefined ? [] : [options.strayRowUid];
  const flood = options.strayFlood;
  const flooded = flood?.when.test(items) === true ? flood.rows : 0;
  const uids = [...single, ...Array.from({ length: flooded }, () => FLOOD_UID)];
  return uids.map((uid) => ({ uid, lead: null }));
};

export const scriptedRows = (
  uids: readonly number[],
  items: string,
  options: ScriptedRowOptions,
): ScriptedRow[] => {
  const omitted = new Set(options.omitRows?.[fetchKindOf(items)] ?? []);
  const kept = uids.filter((uid) => !omitted.has(uid));
  const ordered = options.reverseRows === true ? [...kept].reverse() : kept;
  return [...strayRows(items, options), ...ordered.flatMap((uid) => answerRows(uid, options))];
};
