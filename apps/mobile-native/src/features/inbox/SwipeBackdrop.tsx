import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { palette } from '../../theme/palette';
import { fontFamily, typography } from '../../theme/typography';

export interface SwipeBackdropProps {
  readonly offset: SharedValue<number>;
}

function SwipeBackdropView({ offset }: SwipeBackdropProps) {
  const doneStyle = useAnimatedStyle(() => ({ opacity: offset.get() > 0 ? 1 : 0 }));
  const remindStyle = useAnimatedStyle(() => ({ opacity: offset.get() < 0 ? 1 : 0 }));
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Animated.View style={[styles.side, styles.done, doneStyle]}>
        <Text style={styles.label}>Hotovo</Text>
      </Animated.View>
      <Animated.View style={[styles.side, styles.remind, remindStyle]}>
        <Text style={styles.label}>Pripomenúť</Text>
      </Animated.View>
    </View>
  );
}

export const SwipeBackdrop = memo(SwipeBackdropView);

const styles = StyleSheet.create({
  side: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  done: { justifyContent: 'flex-start', backgroundColor: palette.ok },
  remind: { justifyContent: 'flex-end', backgroundColor: palette.warn },
  label: { ...typography.label, fontFamily: fontFamily.semiBold, color: palette.accentInk },
});
