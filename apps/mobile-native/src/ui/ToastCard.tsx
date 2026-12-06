import type { ToastEntry } from '@relay/client/mobile';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';
import { spokenActionOf } from './toast-speech';
import { useReducedMotion } from './use-reduced-motion';

export interface ToastCardProps {
  readonly toast: ToastEntry;
  readonly onAction: (id: number) => void;
}

const ENTERING = FadeInDown.reduceMotion(ReduceMotion.Never);
const EXITING = FadeOutDown.reduceMotion(ReduceMotion.Never);

export function ToastCard({ toast: { id, message, action }, onAction }: ToastCardProps) {
  const reducedMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reducedMotion ? undefined : ENTERING}
      exiting={reducedMotion ? undefined : EXITING}
      style={styles.card}
    >
      <Text style={styles.message}>{message}</Text>
      {action === null ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spokenActionOf(action)}
          onPress={() => {
            onAction(id);
          }}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionLabel}>{action.label}</Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingLeft: 16,
    paddingRight: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.raised,
  },
  message: { ...typography.label, flex: 1, paddingVertical: 14, color: palette.fg },
  action: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  actionLabel: {
    ...typography.label,
    fontFamily: typography.title.fontFamily,
    color: palette.accent,
  },
});
