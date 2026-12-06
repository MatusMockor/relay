import { type AccountScope, accountHue } from '@relay/client';
import { accountLabel, ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../../navigation/routes';
import { AccountDot } from './AccountDot';
import { PickerChoice } from './PickerChoice';
import { PickerSheet } from './PickerSheet';
import { useAccountScope } from './use-account-scope';
import { useInboxScope } from './use-inbox-scope';

export function AccountPickerScreen() {
  const navigation = useNavigation<RootNavigation>();
  const { accounts, scope } = useAccountScope();
  const selectScope = useInboxScope((state) => state.selectScope);
  const choose = (next: AccountScope) => {
    selectScope(next);
    navigation.goBack();
  };
  return (
    <PickerSheet title="Účet">
      <PickerChoice
        label={ALL_ACCOUNTS_LABEL}
        icon={null}
        selected={scope === 'all'}
        onSelect={() => {
          choose('all');
        }}
      />
      {accounts.map((account) => (
        <PickerChoice
          key={account.id}
          label={accountLabel(account, accounts)}
          icon={<AccountDot color={accountHue(account.color)} />}
          selected={scope === account.id}
          onSelect={() => {
            choose(account.id);
          }}
        />
      ))}
      <PickerChoice
        label="Spravovať účty"
        selected={false}
        onSelect={() => {
          navigation.goBack();
          navigation.navigate('Accounts');
        }}
      />
    </PickerSheet>
  );
}
