import { accountHue } from '@relay/client';
import { accountLabel, ALL_ACCOUNTS_LABEL, MAIL_VIEW_LABELS } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { RootNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Chevron } from '../../ui/Chevron';
import { AccountDot } from './AccountDot';
import { ComposeButton } from './ComposeButton';
import { useAccountScope } from './use-account-scope';
import { useInboxScope } from './use-inbox-scope';

function AccountControl({ onPress }: { readonly onPress: () => void }) {
  const { accounts, current } = useAccountScope();
  const label = current === null ? ALL_ACCOUNTS_LABEL : accountLabel(current, accounts);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Účet: ${label}`}
      accessibilityHint="Otvorí výber účtu"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.account, pressed ? styles.pressed : null]}
    >
      {current === null ? null : <AccountDot color={accountHue(current.color)} />}
      <Text numberOfLines={1} style={styles.accountLabel}>
        {label}
      </Text>
      <Chevron size={7} />
    </Pressable>
  );
}

export function InboxHeader() {
  const navigation = useNavigation<RootNavigation>();
  const view = useInboxScope((state) => state.view);
  const { accounts } = useAccountScope();
  const title = MAIL_VIEW_LABELS[view];
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Priečinok: ${title}`}
        accessibilityHint="Otvorí výber priečinka"
        onPress={() => {
          navigation.navigate('FolderPicker');
        }}
        style={({ pressed }) => [styles.folder, pressed ? styles.pressed : null]}
      >
        <Text numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        <Chevron />
      </Pressable>
      {accounts.length > 1 ? (
        <AccountControl
          onPress={() => {
            navigation.navigate('AccountPicker');
          }}
        />
      ) : null}
      <ComposeButton />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  folder: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    marginRight: 'auto',
  },
  title: { ...typography.title, flexShrink: 1, color: palette.fg },
  account: {
    maxWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: palette.raised,
  },
  accountLabel: { ...typography.label, flexShrink: 1, color: palette.fg2 },
  pressed: { opacity: 0.7 },
});
