import { Pressable, Text } from 'react-native';
import { unsentRowStyles as styles } from './unsent-row-styles';

export interface UnsentRowActionProps {
  readonly label: string;
  readonly about: string;
  readonly onPress: () => void;
}

export function UnsentRowAction({ label, about, onPress }: UnsentRowActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={about}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
    >
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}
