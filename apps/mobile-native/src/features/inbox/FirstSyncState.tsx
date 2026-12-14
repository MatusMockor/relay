import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';
import { useAnnouncement } from '../../ui/use-announcement';

export const FIRST_SYNC_MESSAGES = {
  title: 'Načítavam tvoju poštu',
  line: 'Prvé načítanie môže chvíľu trvať. Správy sa budú zobrazovať postupne.',
} as const;

const ANNOUNCEMENT = `${FIRST_SYNC_MESSAGES.title}. ${FIRST_SYNC_MESSAGES.line}`;

export function FirstSyncState() {
  useAnnouncement(ANNOUNCEMENT);
  return (
    <View testID="first-sync-state" style={styles.center}>
      <ActivityIndicator color={palette.fg2} />
      <View style={styles.copy} accessibilityLiveRegion="polite">
        <Text accessibilityRole="header" style={styles.title}>
          {FIRST_SYNC_MESSAGES.title}
        </Text>
        <Text style={styles.line}>{FIRST_SYNC_MESSAGES.line}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 },
  copy: { alignItems: 'center', gap: 6, maxWidth: 300 },
  title: {
    ...typography.body,
    fontFamily: fontFamily.semiBold,
    color: palette.fg,
    textAlign: 'center',
  },
  line: {
    ...typography.label,
    fontFamily: fontFamily.regular,
    color: palette.fg3,
    textAlign: 'center',
  },
});
