import type { SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Chevron } from '../../ui/Chevron';
import { SfSymbol } from '../../ui/SfSymbol';

export interface PickerActionProps {
  readonly label: string;
  readonly hint: string;
  readonly symbol: SFSymbol;
  readonly onPress: () => void;
  readonly opensScreen?: boolean;
}

export function PickerAction({
  label,
  hint,
  symbol,
  onPress,
  opensScreen = false,
}: PickerActionProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
    >
      <View style={styles.icon}>
        <SfSymbol name={symbol} color={palette.accent} size={16} weight="medium" />
      </View>
      <Text style={styles.label}>{label}</Text>
      {opensScreen ? (
        <View style={styles.chevron}>
          <Chevron size={7} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 20,
  },
  pressed: { backgroundColor: palette.raised },
  icon: { width: 16, alignItems: 'center' },
  label: { ...typography.body, flex: 1, color: palette.accent },
  chevron: { transform: [{ rotate: '-90deg' }] },
});
