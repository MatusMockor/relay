import { StyleSheet, View } from 'react-native';
import { palette } from '../theme/palette';

export function Chevron({ size = 8 }: { readonly size?: number }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.chevron, { width: size, height: size }]}
    />
  );
}

const styles = StyleSheet.create({
  chevron: {
    marginTop: -4,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: palette.fg2,
    transform: [{ rotate: '45deg' }],
  },
});
