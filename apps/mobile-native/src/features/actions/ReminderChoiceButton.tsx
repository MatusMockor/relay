import { Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import type { ReminderChoice } from './reminder-choices';

export interface ReminderChoiceButtonProps {
  readonly choice: ReminderChoice;
  readonly onPick: (date: Date) => void;
}

export function ReminderChoiceButton({ choice, onPick }: ReminderChoiceButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={choice.spoken}
      onPress={() => {
        onPick(choice.date);
      }}
      style={({ pressed }) => [styles.choice, pressed ? styles.pressed : null]}
    >
      <Text numberOfLines={1} style={styles.label}>
        {choice.label}
      </Text>
      <Text style={styles.detail}>{choice.detail}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 20,
  },
  pressed: { backgroundColor: palette.raised },
  label: { ...typography.body, flex: 1, color: palette.fg2 },
  detail: { ...typography.caption, color: palette.muted, fontVariant: ['tabular-nums'] },
});
