import { useClient } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import type { AccountId, MailAccount } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { Alert } from 'react-native';
import { useAppServices } from '../../app/app-services';
import type { RootNavigation } from '../../navigation/routes';
import { appToasts } from '../../ui/toasts';
import { describeActionFailure } from '../actions/action-failure';
import { discardAccountSends } from '../compose/discard-account-sends';
import { resetScopeIfRemoved } from '../inbox/use-inbox-scope';
import { accountsLeft } from './accounts-left';
import { evictAccount } from './evict-account';
import { useRemovalLog } from './removal-log';

export const REMOVAL_MESSAGE = 'Pošta tohto účtu sa z telefónu zmaže. Na serveri zostane.';

export interface RemoveAccount {
  readonly remove: (account: MailAccount) => void;
}

export const useRemoveAccount = (): RemoveAccount => {
  const client = useClient();
  const queryClient = useQueryClient();
  const removals = useRemovalLog();
  const navigation = useNavigation<RootNavigation>();
  const removing = useRef(new Set<AccountId>());
  const { sends } = useAppServices();
  const describeFailure = describeActionFailure(sends.log, 'Removing an account');

  const finish = async (accountId: AccountId): Promise<void> => {
    removals.remove(accountId);
    resetScopeIfRemoved(accountId);
    const [left] = await Promise.all([
      accountsLeft(client, queryClient, removals.removedInSession()),
      evictAccount(queryClient, accountId),
      discardAccountSends(sends, accountId),
    ]);
    if (left) {
      return;
    }
    navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  };

  const confirm = async ({ id }: MailAccount): Promise<void> => {
    if (removing.current.has(id)) {
      return;
    }
    removing.current.add(id);
    try {
      await client.removeAccount(id);
    } catch (error) {
      removing.current.delete(id);
      appToasts.show(`Účet sa nepodarilo odobrať: ${describeFailure(error)}`);
      return;
    }
    try {
      await finish(id);
    } finally {
      removing.current.delete(id);
    }
  };

  const remove = (account: MailAccount): void => {
    Alert.alert(`Odobrať účet ${account.email}?`, REMOVAL_MESSAGE, [
      { text: 'Zrušiť', style: 'cancel' },
      {
        text: 'Odobrať',
        style: 'destructive',
        onPress: () => {
          void confirm(account);
        },
      },
    ]);
  };

  return { remove };
};
