import { accountHue } from '@relay/client';
import { accountLabel, ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Chevron } from '../../ui/Chevron';
import { AccountDot } from '../inbox/AccountDot';
import { useAccountScope } from '../inbox/use-account-scope';

export function AccountControl() {
  const navigation = useNavigation<MainTabNavigation>();
  const { accounts, current } = useAccountScope();
  if (accounts.length < 2) {
    return null;
  }
  const label = current === null ? ALL_ACCOUNTS_LABEL : accountLabel(current, accounts);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Účet: ${label}`}
      accessibilityHint="Otvorí výber účtu"
      onPress={() => {
        navigation.navigate('AccountPicker');
      }}
      hitSlop={8}
      style={({ pressed }) => [styles.account, pressed ? styles.pressed : null]}
    >
      {current === null ? null : <AccountDot color={accountHue(current.color)} />}
      <Text numberOfLines={1} style={styles.label}>
        {label}
      </Text>
      <Chevron size={7} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  label: { ...typography.label, flexShrink: 1, color: palette.fg2 },
  pressed: { opacity: 0.7 },
});
