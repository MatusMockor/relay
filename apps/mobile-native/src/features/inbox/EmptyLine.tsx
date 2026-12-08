import { StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { useAnnouncement } from '../../ui/use-announcement';

export function EmptyLine({ text }: { readonly text: string }) {
  useAnnouncement(text);
  return (
    <Text testID="empty-line" accessibilityLiveRegion="polite" style={styles.line}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  line: { ...typography.body, color: palette.fg2, paddingHorizontal: 20, paddingTop: 16 },
});
