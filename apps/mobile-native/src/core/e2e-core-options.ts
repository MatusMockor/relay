import type { MobileCoreOptions } from '@relay/mobile-core';
import { HistoryHoldExtraSchema } from '@relay/shared';
import Constants from 'expo-constants';

const HELD_HISTORY_DELAY_MS = 3_600_000;

export const e2eCoreOptionsOf = (extra: unknown): MobileCoreOptions => {
  if (!HistoryHoldExtraSchema.safeParse(extra).success) {
    return {};
  }
  return { historyCadence: { startDelayMs: HELD_HISTORY_DELAY_MS } };
};

export const e2eCoreOptions = (): MobileCoreOptions =>
  e2eCoreOptionsOf(Constants.expoConfig?.extra);
