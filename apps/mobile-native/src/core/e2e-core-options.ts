import type { MobileCoreOptions } from '@relay/mobile-core';
import Constants from 'expo-constants';
import { z } from 'zod';

const HELD_HISTORY_DELAY_MS = 3_600_000;

const HoldHistoryExtraSchema = z.object({ e2eHoldHistory: z.literal(true) });

export const e2eCoreOptionsOf = (extra: unknown): MobileCoreOptions => {
  if (!HoldHistoryExtraSchema.safeParse(extra).success) {
    return {};
  }
  return { historyCadence: { startDelayMs: HELD_HISTORY_DELAY_MS } };
};

export const e2eCoreOptions = (): MobileCoreOptions =>
  e2eCoreOptionsOf(Constants.expoConfig?.extra);
