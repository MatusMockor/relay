import type { MobileCoreOptions } from '@relay/mobile-core';
import { HistoryHoldExtraSchema } from '@relay/shared';
import { googleSignInConfig } from '../platform/google-sign-in-config';

const HELD_HISTORY_DELAY_MS = 3_600_000;

const historyHoldOf = (extra: unknown): MobileCoreOptions => {
  if (!HistoryHoldExtraSchema.safeParse(extra).success) {
    return {};
  }
  return { historyCadence: { startDelayMs: HELD_HISTORY_DELAY_MS } };
};

export const mobileCoreOptions = (
  extra: unknown,
  nativeBundleIdentifier: string | undefined,
): MobileCoreOptions => {
  const google = googleSignInConfig(extra, nativeBundleIdentifier);
  return { ...historyHoldOf(extra), ...(google === undefined ? {} : { google }) };
};
