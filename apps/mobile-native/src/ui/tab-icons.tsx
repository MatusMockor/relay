import { StyleSheet, View } from 'react-native';

export interface TabIconProps {
  readonly color: string;
}

export function MailTabIcon({ color }: TabIconProps) {
  return (
    <View importantForAccessibility="no-hide-descendants" style={styles.frame}>
      <View style={[styles.envelope, { borderColor: color }]}>
        <View style={[styles.flap, { borderColor: color }]} />
      </View>
    </View>
  );
}

export function TasksTabIcon({ color }: TabIconProps) {
  return (
    <View importantForAccessibility="no-hide-descendants" style={styles.frame}>
      <View style={[styles.box, { borderColor: color }]}>
        <View style={[styles.tick, { borderColor: color }]} />
      </View>
    </View>
  );
}

export function SearchTabIcon({ color }: TabIconProps) {
  return (
    <View importantForAccessibility="no-hide-descendants" style={styles.frame}>
      <View style={[styles.lens, { borderColor: color }]} />
      <View style={[styles.handle, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  envelope: {
    width: 22,
    height: 16,
    borderWidth: 2,
    borderRadius: 3,
    alignItems: 'center',
    overflow: 'hidden',
  },
  flap: {
    width: 12,
    height: 12,
    marginTop: -8,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
  box: {
    width: 18,
    height: 18,
    borderWidth: 2,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tick: {
    width: 5,
    height: 9,
    marginTop: -2,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    transform: [{ rotate: '45deg' }],
  },
  lens: {
    position: 'absolute',
    top: 3,
    left: 3,
    width: 14,
    height: 14,
    borderWidth: 2,
    borderRadius: 7,
  },
  handle: {
    position: 'absolute',
    top: 16,
    left: 14,
    width: 7,
    height: 2,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
});
