import type { LauncherSignInResult } from '@relay/shared';
import { useCallback, useEffect, useRef } from 'react';
import type { LauncherAccountClient } from '../launcher-client';

type TrackSignIn = (attempt: Promise<LauncherSignInResult>) => Promise<LauncherSignInResult>;

export const useAbandonedSignIn = (client: LauncherAccountClient): TrackSignIn => {
  const running = useRef<Promise<LauncherSignInResult> | null>(null);
  useEffect(
    () => () => {
      if (running.current === null) {
        return;
      }
      running.current = null;
      void client.cancelSignIn().catch(() => undefined);
    },
    [client],
  );
  return useCallback(async (attempt) => {
    running.current = attempt;
    try {
      return await attempt;
    } finally {
      if (running.current === attempt) {
        running.current = null;
      }
    }
  }, []);
};
