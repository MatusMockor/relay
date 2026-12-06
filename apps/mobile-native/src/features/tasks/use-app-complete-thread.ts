import { useCompleteThread } from '@relay/client/react';
import type { ThreadSummary } from '@relay/shared';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { useAppServices } from '../../app/app-services';
import { appToasts } from '../../ui/toasts';
import { describeActionFailure } from '../actions/action-failure';
import { appCompletions } from './completions';

export const useAppCompleteThread = (): ((thread: ThreadSummary) => void) => {
  const { now, sends } = useAppServices();
  const complete = useCompleteThread({
    toasts: appToasts,
    completions: appCompletions,
    now,
    describeFailure: describeActionFailure(sends.log, 'Completing a task thread'),
  });
  const latest = useRef(complete);
  useLayoutEffect(() => {
    latest.current = complete;
  });
  return useCallback((thread: ThreadSummary) => {
    latest.current(thread);
  }, []);
};
