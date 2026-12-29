import { z } from 'zod';
import type { T3GrantedMode, T3RuntimeMode } from '../ports';

const MODES_FROM_LOWEST = [
  'read-only',
  'approval-required',
  'auto-accept-edits',
  'auto',
  'full-access',
] as const satisfies readonly T3GrantedMode[];

export const GrantedModeSchema = z.enum(MODES_FROM_LOWEST);

export const allowsMode = (granted: T3GrantedMode, needed: T3RuntimeMode): boolean =>
  MODES_FROM_LOWEST.indexOf(needed) <= MODES_FROM_LOWEST.indexOf(granted);

export const lowestMode = (first: T3GrantedMode, ...others: T3GrantedMode[]): T3GrantedMode =>
  others.reduce(
    (lowest, mode) =>
      MODES_FROM_LOWEST.indexOf(mode) < MODES_FROM_LOWEST.indexOf(lowest) ? mode : lowest,
    first,
  );

export const parseGrantedMode = (value: string): T3GrantedMode => {
  const parsed = GrantedModeSchema.safeParse(value);
  return parsed.success ? parsed.data : 'read-only';
};
