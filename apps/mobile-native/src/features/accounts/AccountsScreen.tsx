import { useAccounts } from '@relay/client/react';
import { useNavigation } from '@react-navigation/native';
import type { MailAccount } from '@relay/shared';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { RootNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';
import { type AccountProblemKind, accountProblemsOf } from './account-problems';
import { AccountRow } from './AccountRow';
import { useRemoveAccount } from './use-remove-account';

const NO_ACCOUNTS: readonly MailAccount[] = [];

export function AccountsScreen() {
  const navigation = useNavigation<RootNavigation>();
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const { remove } = useRemoveAccount();
  const problems = useMemo(
    () =>
      new Map<string, AccountProblemKind>(
        accountProblemsOf(accounts).map(({ account, kind }) => [account.id, kind]),
      ),
    [accounts],
  );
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
              onFixPassword={() => {
                navigation.navigate('FixPassword', { accountId: account.id });
              }}
              onRemove={() => {
                remove(account);
              }}
            />
          ))}
        </View>
        <Button
          label="Pridať účet"
          variant="quiet"
          onPress={() => {
            navigation.navigate('AddAccount', { origin: 'accounts' });
          }}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 16 },
  title: { ...typography.title, color: palette.fg },
});
