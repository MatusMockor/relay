const UNITS = ['B', 'kB', 'MB', 'GB'] as const;
const STEP = 1000;

const roundedIn = (unit: number, value: number): number =>
  unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;

export const formatByteSize = (bytes: number): string => {
  let value = bytes;
  let unit = 0;
  while (roundedIn(unit, value) >= STEP && unit < UNITS.length - 1) {
    value /= STEP;
    unit += 1;
  }
  return `${String(roundedIn(unit, value)).replace('.', ',')} ${UNITS[unit] ?? 'B'}`;
};
