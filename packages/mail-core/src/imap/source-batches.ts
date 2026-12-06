export interface UidSize {
  readonly uid: number;
  readonly size: number;
}

export const sourceBatches = (sizes: readonly UidSize[], maxBatchBytes: number): number[][] => {
  const batches: number[][] = [];
  let current: number[] = [];
  let bytes = 0;
  for (const { uid, size } of [...sizes].sort((left, right) => left.uid - right.uid)) {
    if (current.length > 0 && bytes + size > maxBatchBytes) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(uid);
    bytes += size;
  }
  return current.length === 0 ? batches : [...batches, current];
};
