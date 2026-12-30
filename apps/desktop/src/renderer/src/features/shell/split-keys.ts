import type { SplitEntry } from '@relay/shared';

const RESERVED_G = new Set(['I', 'U', 'H', 'E', 'T', 'S', 'D', 'N', 'P', 'K']);

const lettersOf = (value: string): string[] =>
  Array.from(
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase(),
  );

export const UNIFIED_G = 'V';

export const splitGKey = (split: SplitEntry, unified: boolean): string | null =>
  lettersOf(split.name).find(
    (char) => /[A-Z]/.test(char) && !RESERVED_G.has(char) && !(unified && char === UNIFIED_G),
  ) ?? null;
