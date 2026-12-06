import { type ThreadActionId, threadActions } from '@relay/client/mobile';
import { useOwnEmails } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import type { ThreadOrigin } from '../../navigation/routes';

const NO_ACTIONS: readonly ThreadActionId[] = [];

export const useThreadBarActions = (
  detail: ThreadDetail | null,
  origin: ThreadOrigin,
): readonly ThreadActionId[] => {
  const { emails, ready } = useOwnEmails();
  if (detail === null || !ready) {
    return NO_ACTIONS;
  }
  return threadActions(detail, emails, origin);
};
