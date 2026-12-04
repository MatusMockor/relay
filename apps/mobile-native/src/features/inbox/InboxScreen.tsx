import { StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Screen } from '../../ui/Screen';

export function InboxScreen() {
  return (
    <Screen>
      <Text accessibilityRole="header" style={styles.title}>
        Doručená pošta
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: palette.fg, paddingHorizontal: 20, paddingTop: 12 },
});
