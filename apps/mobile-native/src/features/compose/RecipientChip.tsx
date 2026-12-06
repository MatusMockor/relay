import type { RecipientEntry } from '@relay/client';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface RecipientChipProps {
  readonly entry: RecipientEntry;
  readonly onRemove: () => void;
}

const TOUCH_PT = 44;

export function RecipientChip({ entry, onRemove }: RecipientChipProps) {
  const { address, valid } = entry;
  const shown = address.name ?? address.email;
  return (
    <View testID="recipient-chip" style={styles.chip}>
      <View style={[styles.pill, valid ? null : styles.invalid]}>
        <Text
          numberOfLines={1}
          accessibilityLabel={valid ? undefined : `${shown}, neplatná adresa`}
          style={[styles.text, valid ? null : styles.invalidText]}
        >
          {shown}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Odstrániť ${address.email}`}
        onPress={onRemove}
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
  chip: { maxWidth: '100%', minHeight: TOUCH_PT, justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    paddingLeft: 12,
    paddingRight: TOUCH_PT,
    borderRadius: 16,
    backgroundColor: palette.raised,
    borderWidth: 1,
    borderColor: palette.line,
  },
  invalid: { borderColor: palette.bad },
  text: { ...typography.label, flexShrink: 1, color: palette.fg },
  invalidText: { color: palette.bad },
  remove: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: TOUCH_PT,
    height: TOUCH_PT,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
