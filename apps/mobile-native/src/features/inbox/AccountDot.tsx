import { StyleSheet, View } from 'react-native';

export function AccountDot({ color }: { readonly color: string }) {
  return <View style={[styles.dot, { backgroundColor: color }]} />;
}

const styles = StyleSheet.create({
  dot: { width: 8, height: 8, borderRadius: 4 },
});
