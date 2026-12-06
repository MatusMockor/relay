import { EDGE_PX, LOCK_PX, type SwipeResult } from '@relay/client/mobile';
import { useCallback } from 'react';
import { useWindowDimensions, type ViewStyle } from 'react-native';
import { type PanGesture, usePanGesture } from 'react-native-gesture-handler';
import {
  type AnimatedStyle,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useReducedMotion } from '../../ui/use-reduced-motion';
import { type SwipeEnd, swipeCommit } from './swipe-commit';

export interface RowSwipe {
  readonly gesture: PanGesture;
  readonly style: AnimatedStyle<ViewStyle>;
  readonly offset: SharedValue<number>;
  readonly reset: () => void;
}

const SPRING = { duration: 250, dampingRatio: 1 } as const;
const SLIDE_MS = 180;
const DONE_HOLD_MS = 400;

const moveTo = (target: number, instant: boolean): number => {
  'worklet';
  return instant ? withTiming(target, { duration: 0 }) : withSpring(target, SPRING);
};

const slideOut = (target: number, instant: boolean): number =>
  withSequence(
    ReduceMotion.Never,
    withTiming(target, { duration: instant ? 0 : SLIDE_MS }),
    withDelay(DONE_HOLD_MS, moveTo(0, instant), ReduceMotion.Never),
  );

export const useRowSwipe = (onCommit: (result: SwipeResult) => void, testID: string): RowSwipe => {
  const { width } = useWindowDimensions();
  const instant = useReducedMotion();
  const offset = useSharedValue(0);
  const startX = useSharedValue(0);
  const handed = useSharedValue(false);

  const decide = (end: SwipeEnd): void => {
    if (end.canceled) {
      offset.set(moveTo(0, instant));
      return;
    }
    const result = swipeCommit(end);
    if (result === null) {
      offset.set(moveTo(0, instant));
      return;
    }
    if (result === 'done') {
      offset.set(slideOut(end.width, instant));
    }
    onCommit(result);
  };

  const gesture = usePanGesture({
    activeOffsetX: [-LOCK_PX, LOCK_PX],
    failOffsetY: [-LOCK_PX, LOCK_PX],
    hitSlop: { left: -EDGE_PX },
    testID,
    onBegin: (event) => {
      'worklet';
      startX.set(event.x);
      handed.set(false);
    },
    onUpdate: (event) => {
      'worklet';
      offset.set(event.translationX);
    },
    onDeactivate: (event) => {
      'worklet';
      handed.set(true);
      scheduleOnRN(decide, {
        startX: startX.get(),
        translationX: event.translationX,
        translationY: event.translationY,
        width,
        canceled: event.canceled,
      });
    },
    onFinalize: () => {
      'worklet';
      if (handed.get()) {
        return;
      }
      offset.set(moveTo(0, instant));
    },
  });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  const reset = useCallback(() => {
    offset.set(moveTo(0, instant));
  }, [offset, instant]);

  return { gesture, style, offset, reset };
};
