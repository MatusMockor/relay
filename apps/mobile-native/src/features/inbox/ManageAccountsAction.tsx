import { Pressable, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { Chevron } from '../../ui/Chevron';

export const MANAGE_ACCOUNTS = 'Spravovať účty';

export function ManageAccountsAction({ onPress }: { readonly onPress: () => void }) {
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={MANAGE_ACCOUNTS}
        accessibilityHint="Otvorí zoznam účtov"
        onPress={onPress}
        style={({ pressed }) => [styles.action, pressed ? styles.pressed : null]}
      >
        <Text style={styles.label}>{MANAGE_ACCOUNTS}</Text>
        <View style={styles.chevron}>
          <Chevron size={7} />
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 20,
  },
  label: { ...typography.body, flex: 1, color: palette.accent },
  chevron: { transform: [{ rotate: '-90deg' }] },
  pressed: { backgroundColor: palette.raised },
});
