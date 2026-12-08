import type { MailAccount } from '@relay/shared';
import { useNavigation } from '@react-navigation/native';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { DevRefreshTrigger } from '../../background/DevRefreshTrigger';
import { useAppServices } from '../../app/app-services';
import type { RootNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { type AccountProblemKind, accountProblemsOf, loginRepairOf } from './account-problems';
import { AccountRow } from './AccountRow';
import { AddAccountChoices } from './AddAccountChoices';
import { useGoogleRelogin } from './google/use-google-relogin';
import { useRemoveAccount } from './use-remove-account';
import { useVisibleAccounts } from './use-visible-accounts';

export function AccountsScreen() {
  const navigation = useNavigation<RootNavigation>();
  const accounts = useVisibleAccounts();
  const { remove } = useRemoveAccount();
  const relogin = useGoogleRelogin(accounts);
  const { backgroundRefresh } = useAppServices();
  const problems = useMemo(
    () =>
      new Map<string, AccountProblemKind>(
        accountProblemsOf(accounts).map(({ account, kind }) => [account.id, kind]),
      ),
    [accounts],
  );
  const fixLoginOf = (account: MailAccount): (() => void) | null => {
    const repair = loginRepairOf(account);
    if (repair === 'password') {
      return () => {
        navigation.navigate('FixPassword', { accountId: account.id });
      };
    }
    if (repair === 'google') {
      return () => {
        relogin.start(account);
      };
    }
    return null;
  };
  return (
    <Screen edges={['right', 'bottom', 'left']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Účty
        </Text>
        <View>
          {accounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              problem={problems.get(account.id) ?? null}
              onFixLogin={fixLoginOf(account)}
              fixStatus={
                relogin.accountId === account.id
                  ? { busy: relogin.busy, problem: relogin.problem }
                  : undefined
              }
              onRemove={() => {
                remove(account);
              }}
            />
          ))}
        </View>
        <AddAccountChoices origin="accounts" />
        {__DEV__ && backgroundRefresh !== undefined ? (
          <DevRefreshTrigger api={backgroundRefresh} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 16 },
  title: { ...typography.title, color: palette.fg },
});
