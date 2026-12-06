import { primaryAccountOf } from '@relay/client';
import { useNavigation } from '@react-navigation/native';
import { Pressable, StyleSheet, View } from 'react-native';
import type { MainTabNavigation } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { useVisibleAccounts } from '../accounts/use-visible-accounts';
import { useComposerSessions } from '../compose/composer-sessions';
import { useAccountScope } from './use-account-scope';

export function ComposeButton() {
  const navigation = useNavigation<MainTabNavigation>();
  const { current } = useAccountScope();
  const accounts = useVisibleAccounts();
  const openNewMail = useComposerSessions((state) => state.openNewMail);
  const account = current ?? primaryAccountOf(accounts);
  if (account === null) {
    return null;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Nový mail"
      onPress={() => {
        navigation.navigate('Compose', { sessionId: openNewMail(account) });
      }}
      style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
    >
      <View importantForAccessibility="no-hide-descendants" style={styles.plus}>
        <View style={[styles.bar, styles.horizontal]} />
        <View style={[styles.bar, styles.vertical]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent,
  },
  pressed: { opacity: 0.8 },
  plus: { width: 16, height: 16 },
  bar: { position: 'absolute', borderRadius: 1, backgroundColor: palette.accentInk },
  horizontal: { top: 7, left: 0, width: 16, height: 2 },
  vertical: { top: 0, left: 7, width: 2, height: 16 },
});
