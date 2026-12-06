import type { RecipientEntry } from '@relay/client';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface RecipientChipProps {
  readonly entry: RecipientEntry;
  readonly onRemove: () => void;
}

export function RecipientChip({ entry, onRemove }: RecipientChipProps) {
  const { address, valid } = entry;
  return (
    <View style={[styles.chip, valid ? null : styles.invalid]}>
      <Text numberOfLines={1} style={[styles.text, valid ? null : styles.invalidText]}>
        {address.name ?? address.email}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Odstrániť ${address.email}`}
        onPress={onRemove}
        hitSlop={6}
        style={({ pressed }) => [styles.remove, pressed ? styles.pressed : null]}
      >
        <View importantForAccessibility="no-hide-descendants" style={styles.cross}>
          <View style={[styles.bar, styles.forward]} />
          <View style={[styles.bar, styles.backward]} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    minHeight: 32,
    paddingLeft: 12,
    borderRadius: 16,
    backgroundColor: palette.raised,
    borderWidth: 1,
    borderColor: palette.line,
  },
  invalid: { borderColor: palette.bad },
  text: { ...typography.label, flexShrink: 1, color: palette.fg },
  invalidText: { color: palette.bad },
  remove: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  cross: { width: 10, height: 10 },
  bar: {
    position: 'absolute',
    top: 4,
    width: 10,
    height: 1.5,
    backgroundColor: palette.muted,
  },
  forward: { transform: [{ rotate: '45deg' }] },
  backward: { transform: [{ rotate: '-45deg' }] },
});
