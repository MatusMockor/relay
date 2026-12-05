import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';

export interface PickerChoiceProps {
  readonly label: string;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly icon?: ReactNode;
}

export function PickerChoice({ label, selected, onSelect, icon }: PickerChoiceProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onSelect}
      style={({ pressed }) => [styles.choice, pressed ? styles.pressed : null]}
    >
      {icon === undefined ? null : <View style={styles.icon}>{icon}</View>}
      <Text numberOfLines={1} style={[styles.label, selected ? styles.selected : null]}>
        {label}
      </Text>
      {selected ? <View style={styles.check} /> : null}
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
  icon: { width: 16, alignItems: 'center' },
  label: { ...typography.body, flex: 1, color: palette.fg2 },
  selected: { fontFamily: fontFamily.semiBold, color: palette.fg },
  check: {
    width: 7,
    height: 13,
    marginRight: 4,
    marginTop: -3,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: palette.accent,
    transform: [{ rotate: '45deg' }],
  },
});
