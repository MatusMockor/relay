export const selectedNextKey = (
  chosen: string | null,
  previous: readonly string[],
  current: readonly string[],
): string | null => {
  if (chosen === null || current.includes(chosen)) {
    return chosen ?? current[0] ?? null;
  }
  const index = previous.indexOf(chosen);
  const nearest = [
    ...previous.slice(index + 1),
    ...previous.slice(0, Math.max(0, index)).reverse(),
  ];
  return nearest.find((key) => current.includes(key)) ?? current[0] ?? null;
};

export const steppedNextKey = (
  selected: string | null,
  keys: readonly string[],
  step: 1 | -1,
): string | null => {
  const index = selected === null ? -1 : keys.indexOf(selected);
  if (index < 0) {
    return keys[0] ?? null;
  }
  return keys[Math.max(0, Math.min(keys.length - 1, index + step))] ?? null;
};
