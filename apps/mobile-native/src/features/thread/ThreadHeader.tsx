import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface ThreadHeaderProps {
  readonly onBack: () => void;
  readonly onAddTask?: () => void;
}

export function ThreadHeader({ onBack, onAddTask }: ThreadHeaderProps) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Späť"
        onPress={onBack}
        style={({ pressed }) => [styles.back, pressed ? styles.pressed : null]}
      >
        <View importantForAccessibility="no-hide-descendants" style={styles.chevron} />
      </Pressable>
      {onAddTask === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pridať úlohu"
          onPress={onAddTask}
          style={({ pressed }) => [styles.addTask, pressed ? styles.pressed : null]}
        >
          <Text style={styles.addTaskLabel}>Pridať úlohu</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 4,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  addTask: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  addTaskLabel: { ...typography.label, color: palette.accent },
  chevron: {
    width: 12,
    height: 12,
    marginLeft: 4,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: palette.fg,
    transform: [{ rotate: '45deg' }],
  },
});
