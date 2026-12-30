import type { Claim } from './key-step';

export type KeyRun = (() => void) | null;

export const runOfKey = (runs: Readonly<Record<string, () => void>>, key: string): KeyRun =>
  runs[key] ?? (key.length === 1 ? runs[key.toLowerCase()] : undefined) ?? null;

export const claimRun = (run: KeyRun, claim: Claim): boolean => {
  if (run === null) {
    return false;
  }
  claim(run);
  return true;
};
