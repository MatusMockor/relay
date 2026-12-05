import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export function PickerSheet({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.sheet}
      contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}
      bounces={false}
    >
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  sheet: { backgroundColor: palette.panel },
  title: {
    ...typography.label,
    color: palette.muted,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 8,
  },
});
