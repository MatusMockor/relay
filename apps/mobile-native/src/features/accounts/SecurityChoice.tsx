import type { ConnectionSecurity } from '@relay/client/accounts';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface SecurityChoiceProps {
  readonly protocol: 'IMAP' | 'SMTP';
  readonly value: ConnectionSecurity;
  readonly onChange: (next: ConnectionSecurity) => void;
}

const OPTIONS: readonly { readonly value: ConnectionSecurity; readonly label: string }[] = [
  { value: 'tls', label: 'TLS' },
  { value: 'starttls', label: 'STARTTLS' },
];

export function SecurityChoice({ protocol, value, onChange }: SecurityChoiceProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>Zabezpečenie</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={`Zabezpečenie ${protocol}`}
        style={styles.track}
      >
        {OPTIONS.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected }}
              testID={`security-${protocol.toLowerCase()}-${option.value}`}
              onPress={() => {
                onChange(option.value);
              }}
              style={[styles.option, selected && styles.selected]}
            >
              <Text style={[styles.optionLabel, selected && styles.selectedLabel]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { ...typography.caption, fontFamily: typography.label.fontFamily, color: palette.fg3 },
  track: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.panel,
  },
  option: {
    flex: 1,
    minHeight: 44,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: palette.line },
  optionLabel: { ...typography.label, color: palette.muted },
  selectedLabel: { color: palette.fg },
});
