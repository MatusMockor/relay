export const ownEntry = <Value>(
  entries: Readonly<Record<string, Value>>,
  key: string | null | undefined,
): Value | undefined => (key && Object.hasOwn(entries, key) ? entries[key] : undefined);
