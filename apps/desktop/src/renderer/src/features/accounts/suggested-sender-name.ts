import { suggestSenderName } from '@relay/client/accounts';
import { useAccounts } from '@relay/client/react';
import { useSessionStore } from '../../session/session-store';

export const useSuggestedSenderName = (): string => {
  const accounts = useAccounts();
  const user = useSessionStore((state) => state.user);
  return suggestSenderName(accounts.data ?? [], user?.displayName ?? null);
};
