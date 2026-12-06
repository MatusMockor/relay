import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Button } from '../../ui/Button';

export const REMINDER_LOAD_FAILED = 'Mail sa nepodarilo načítať';

export function ReminderLoadFailed({ onRetry }: { readonly onRetry: () => void }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(REMINDER_LOAD_FAILED);
  }, []);
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <Text style={styles.message}>{REMINDER_LOAD_FAILED}</Text>
      <Button label="Skúsiť znova" variant="quiet" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingVertical: 16 },
  message: { ...typography.body, color: palette.fg2, textAlign: 'center' },
});
