import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';

export interface ButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  readonly variant?: 'primary' | 'quiet';
  readonly busy?: boolean;
  readonly disabled?: boolean;
  readonly accessibilityLabel?: string;
  readonly testID?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  busy = false,
  disabled = false,
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const primary = variant === 'primary';
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.quiet,
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      {busy ? <ActivityIndicator color={primary ? palette.accentInk : palette.fg} /> : null}
      <Text style={[styles.label, primary ? styles.primaryLabel : styles.quietLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  primary: { backgroundColor: palette.accent },
  quiet: { backgroundColor: palette.raised, borderWidth: 1, borderColor: palette.line },
  pressed: { opacity: 0.85 },
  inactive: { opacity: 0.75 },
  label: typography.label,
  primaryLabel: { color: palette.accentInk, fontFamily: typography.title.fontFamily },
  quietLabel: { color: palette.fg },
});
