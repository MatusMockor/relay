import { accountHue } from '@relay/client';
import { senderIn } from '@relay/client/mobile';
import { useAccounts } from '@relay/client/react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AccountId, MailAccount } from '@relay/shared';
import type { RootStackParamList } from '../../navigation/routes';
import { AccountDot } from '../inbox/AccountDot';
import { PickerChoice } from '../inbox/PickerChoice';
import { PickerSheet } from '../inbox/PickerSheet';
import { useComposerSession } from './composer-sessions';
import { useComposerEdit } from './edit-composer';
import { senderName } from './SenderField';

export type SenderPickerScreenProps = NativeStackScreenProps<RootStackParamList, 'SenderPicker'>;

const NO_ACCOUNTS: readonly MailAccount[] = [];

export function SenderPickerScreen({ route, navigation }: SenderPickerScreenProps) {
  const { sessionId } = route.params;
  const accounts = useAccounts().data ?? NO_ACCOUNTS;
  const composer = useComposerSession(sessionId);
  const update = useComposerEdit();
  const sender = composer === null ? null : senderIn(accounts, composer.session.content.accountId);
  const choose = (accountId: AccountId) => {
    if (composer !== null) {
      const { session } = composer;
      update(sessionId, { ...session, content: { ...session.content, accountId } });
    }
    navigation.goBack();
  };
  return (
    <PickerSheet title="Od">
      {accounts.map((account) => (
        <PickerChoice
          key={account.id}
          label={senderName(account)}
          icon={<AccountDot color={accountHue(account.color)} />}
          selected={account.id === sender?.id}
          onSelect={() => {
            choose(account.id);
          }}
        />
      ))}
    </PickerSheet>
  );
}
