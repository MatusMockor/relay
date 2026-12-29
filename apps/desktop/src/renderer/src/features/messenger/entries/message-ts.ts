const partsOf = (ts: string): readonly [string, string] => {
  const [seconds = '', fraction = ''] = ts.split('.');
  return [seconds, fraction];
};

const compareText = (left: string, right: string): number => {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
};

export const compareTs = (left: string, right: string): number => {
  const [leftSeconds, leftFraction] = partsOf(left);
  const [rightSeconds, rightFraction] = partsOf(right);
  const width = Math.max(leftSeconds.length, rightSeconds.length);
  const order = compareText(leftSeconds.padStart(width, '0'), rightSeconds.padStart(width, '0'));
  return order === 0 ? compareText(leftFraction, rightFraction) : order;
};

export const isAfterTs = (ts: string, other: string): boolean => compareTs(ts, other) > 0;
