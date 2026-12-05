import { Pressable, StyleSheet, View } from 'react-native';
import { palette } from '../../theme/palette';

export function ThreadHeader({ onBack }: { readonly onBack: () => void }) {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Späť"
        onPress={onBack}
        style={({ pressed }) => [styles.back, pressed ? styles.pressed : null]}
      >
        <View importantForAccessibility="no-hide-descendants" style={styles.chevron} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingTop: 4 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  chevron: {
    width: 12,
    height: 12,
    marginLeft: 4,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: palette.fg,
    transform: [{ rotate: '45deg' }],
  },
});
