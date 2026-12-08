import { PRIORITY_NAME } from '@relay/client';
import { TASK_PRIORITIES, type TaskPriority } from '@relay/shared';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { PickerChoice } from '../inbox/PickerChoice';

export interface PriorityChoiceProps {
  readonly priority: TaskPriority;
  readonly onChange: (priority: TaskPriority) => void;
}

export function PriorityChoice({ priority, onChange }: PriorityChoiceProps) {
  return (
    <View>
      <Text accessibilityRole="header" style={styles.title}>
        Priorita
      </Text>
      {TASK_PRIORITIES.map((choice) => (
        <PickerChoice
          key={choice}
          label={PRIORITY_NAME[choice]}
          selected={choice === priority}
          onSelect={() => {
            onChange(choice);
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  title: {
    ...typography.caption,
    fontFamily: typography.label.fontFamily,
    color: palette.fg3,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 4,
  },
});
