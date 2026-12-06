import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';

export interface ComposerHeaderProps {
  readonly title: string;
  readonly canSend: boolean;
  readonly onCancel: () => void;
  readonly onSend: () => void;
}

export function ComposerHeader({ title, canSend, onCancel, onSend }: ComposerHeaderProps) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Zrušiť"
        onPress={onCancel}
        style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
      >
        <Text style={styles.cancel}>Zrušiť</Text>
      </Pressable>
      <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Odoslať"
        accessibilityState={{ disabled: !canSend }}
        disabled={!canSend}
        onPress={onSend}
        style={({ pressed }) => [
          styles.action,
          styles.end,
          pressed ? styles.pressed : null,
          canSend ? null : styles.disabled,
        ]}
      >
        <Text style={styles.send}>Odoslať</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 56,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.line,
  },
  action: { minWidth: 72, minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  end: { alignItems: 'flex-end' },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
  cancel: { ...typography.label, color: palette.fg2 },
  send: { ...typography.label, fontFamily: fontFamily.semiBold, color: palette.accent },
  title: {
    ...typography.label,
    flex: 1,
    textAlign: 'center',
    fontFamily: fontFamily.semiBold,
    color: palette.fg,
  },
});
