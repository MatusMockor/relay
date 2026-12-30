import type { AccountScope } from '@relay/client';
import { useAccounts } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { useEffect } from 'react';
import { type Folder, INBOX, isMailFolder } from '../../state/folders';
import { setUi, useUiStore } from '../../state/ui-store';
import { appHistory } from '../history/app-history';
import { selectFolder, selectScope } from '../mail/navigation';

const isKnownScope = (scope: AccountScope, accounts: readonly MailAccount[]): boolean =>
  scope === 'all' || accounts.some((account) => account.id === scope);

const resetUnknownComposeScope = (accounts: readonly MailAccount[]): void => {
  const { overlay } = useUiStore.getState();
  if (overlay?.kind !== 'compose' || isKnownScope(overlay.scope, accounts)) {
    return;
  }
  setUi({ overlay: { ...overlay, scope: 'all' } });
};

const isKnownFolder = (folder: Folder, accounts: readonly MailAccount[]): boolean =>
  folder.kind !== 'mailbox' || accounts.some((account) => account.id === folder.accountId);

const useFolderValidation = (accounts: readonly MailAccount[] | undefined): void => {
  const folder = useUiStore((state) => state.folder);
  useEffect(() => {
    if (accounts === undefined || isKnownFolder(folder, accounts)) {
      return;
    }
    appHistory.quietly(() => {
      selectFolder(INBOX);
    });
  }, [accounts, folder]);
};

const leaveScope = (): void => {
  const { folder } = useUiStore.getState();
  if (isMailFolder(folder) || folder.kind === 'unified') {
    selectScope('all');
    return;
  }
  setUi({ scope: 'all', openThreadId: null, reply: null });
};

export const useScopeValidation = (): void => {
  const { data } = useAccounts();
  const scope = useUiStore((state) => state.scope);
  useFolderValidation(data);
  useEffect(() => {
    if (data === undefined) {
      return;
    }
    resetUnknownComposeScope(data);
    if (isKnownScope(scope, data)) {
      return;
    }
    appHistory.quietly(leaveScope);
  }, [data, scope]);
};
