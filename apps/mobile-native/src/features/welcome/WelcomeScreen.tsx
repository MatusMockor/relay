import { StyleSheet, Text, View } from 'react-native';
import { AddAccountChoices } from '../accounts/AddAccountChoices';
import { useGoogleSignIn } from '../accounts/google/use-google-sign-in';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';
import { useInboxOnceAccountsExist } from './use-inbox-once-accounts-exist';

export function WelcomeScreen() {
  useInboxOnceAccountsExist();
  const google = useGoogleSignIn('welcome');
  return (
    <Screen>
      <View style={styles.body}>
        <View
          style={styles.mark}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={styles.markLetter}>R</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          Relay
        </Text>
        <Text style={styles.lead}>
          Prihlás sa cez Google alebo pripoj inú schránku cez IMAP. Nastavenia servera doplníme
          podľa adresy.
        </Text>
      </View>
      <View style={styles.actions}>
        <AddAccountChoices origin="welcome" google={google} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', paddingHorizontal: 28, gap: 14 },
  mark: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accent,
    marginBottom: 10,
  },
  markLetter: { ...typography.title, fontSize: 26, color: palette.accentInk },
  title: { ...typography.title, fontSize: 34, lineHeight: 40, color: palette.fg },
  lead: { ...typography.body, fontSize: 17, lineHeight: 25, color: palette.fg2 },
  actions: { paddingHorizontal: 20, paddingBottom: 12 },
});
