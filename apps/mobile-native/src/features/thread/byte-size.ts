const UNITS = ['B', 'kB', 'MB', 'GB'] as const;
const STEP = 1000;

export const formatByteSize = (bytes: number): string => {
  let value = bytes;
  let unit = 0;
  while (value >= STEP && unit < UNITS.length - 1) {
    value /= STEP;
    unit += 1;
  }
  const rounded = unit === 0 || value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${String(rounded).replace('.', ',')} ${UNITS[unit] ?? 'B'}`;
};
