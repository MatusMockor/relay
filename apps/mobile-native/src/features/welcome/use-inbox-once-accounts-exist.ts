import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useEffect } from 'react';
import type { RootNavigation } from '../../navigation/routes';
import { useVisibleAccounts } from '../accounts/use-visible-accounts';

export const useInboxOnceAccountsExist = (): void => {
  const navigation = useNavigation<RootNavigation>();
  const focused = useIsFocused();
  const hasAccounts = useVisibleAccounts().length > 0;
  useEffect(() => {
    if (!focused || !hasAccounts) {
      return;
    }
    navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
  }, [focused, hasAccounts, navigation]);
};
