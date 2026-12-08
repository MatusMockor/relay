import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';
import type { RootStackParamList } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';
import { Screen } from '../../ui/Screen';

export function WelcomeScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'Welcome'>) {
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
          Pripoj e-mailovú schránku cez IMAP. Nastavenia servera doplníme podľa adresy, ty len zadáš
          heslo.
        </Text>
      </View>
      <View style={styles.actions}>
        <Button
          label="Pridať IMAP účet"
          onPress={() => {
            navigation.navigate('AddAccount', { origin: 'welcome' });
          }}
        />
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
