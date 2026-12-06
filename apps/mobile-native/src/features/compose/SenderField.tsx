import { accountHue } from '@relay/client';
import type { AccountId, MailAccount } from '@relay/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Chevron } from '../../ui/Chevron';
import { AccountDot } from '../inbox/AccountDot';
import { composeStyles } from './compose-styles';
import { FieldProblem } from './FieldProblem';

export interface SenderFieldProps {
  readonly accounts: readonly MailAccount[];
  readonly accountId: AccountId;
  readonly sender: MailAccount | null;
  readonly onOpen: () => void;
}

export const senderName = ({ displayName, email }: MailAccount): string =>
  `${displayName} (${email})`;

const noteOf = (sender: MailAccount | null, accountId: AccountId): string | null => {
  if (sender === null) {
    return 'Nie je účet, z ktorého sa dá mail odoslať.';
  }
  if (sender.id === accountId) {
    return null;
  }
  return `Vybraný účet už neexistuje. Mail odíde z účtu ${senderName(sender)}.`;
};

function SenderValue({ sender }: { readonly sender: MailAccount }) {
  return (
    <View style={styles.value}>
      <AccountDot color={accountHue(sender.color)} />
      <Text numberOfLines={1} style={styles.name}>
        {sender.displayName}
      </Text>
      <Text numberOfLines={1} style={styles.email}>
        {sender.email}
      </Text>
    </View>
  );
}

export function SenderField({ accounts, accountId, sender, onOpen }: SenderFieldProps) {
  const note = noteOf(sender, accountId);
  const choosable = sender !== null && accounts.length > 1;
  return (
    <View style={composeStyles.field}>
      <Pressable
        accessibilityRole={choosable ? 'button' : 'text'}
        accessibilityLabel={sender === null ? 'Od' : `Od: ${senderName(sender)}`}
        accessibilityHint={choosable ? 'Otvorí výber odosielateľa' : undefined}
        disabled={!choosable}
        onPress={onOpen}
        style={({ pressed }) => [composeStyles.row, pressed ? composeStyles.pressed : null]}
      >
        <Text style={composeStyles.label}>Od</Text>
        {sender === null ? null : <SenderValue sender={sender} />}
        {choosable ? <Chevron size={7} /> : null}
      </Pressable>
      {note === null ? null : (
        <FieldProblem text={note} tone={sender === null ? 'problem' : 'notice'} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  value: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { ...typography.body, flexShrink: 1, color: palette.fg },
  email: { ...typography.caption, flexShrink: 2, color: palette.muted },
});
