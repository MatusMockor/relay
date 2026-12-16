import type { SwipeResult } from '@relay/client/mobile';
import { useCallback, useEffect, useRef } from 'react';
import { useWindowDimensions, type ViewStyle } from 'react-native';
import { GestureStateManager, type PanGesture, usePanGesture } from 'react-native-gesture-handler';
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
import { swipeOffsetOf, settleSwipeActivation, touchOriginOf } from './swipe-activation';
import { type SwipeEnd, swipeCommit } from './swipe-commit';

export interface RowSwipe {
  readonly gesture: PanGesture;
  readonly style: AnimatedStyle<ViewStyle>;
  readonly offset: SharedValue<number>;
  readonly reset: () => void;
  readonly snapZero: () => void;
}

const SPRING = { duration: 250, dampingRatio: 1, reduceMotion: ReduceMotion.Never } as const;
const SLIDE_MS = 180;
const DONE_HOLD_MS = 400;

const moveTo = (target: number, instant: boolean): number => {
  'worklet';
  return instant
    ? withTiming(target, { duration: 0, reduceMotion: ReduceMotion.Never })
    : withSpring(target, SPRING);
};

const slideOut = (target: number, instant: boolean): number =>
  withSequence(
    ReduceMotion.Never,
    withTiming(target, { duration: instant ? 0 : SLIDE_MS, reduceMotion: ReduceMotion.Never }),
    withDelay(DONE_HOLD_MS, moveTo(0, instant), ReduceMotion.Never),
  );

export const useRowSwipe = (
  onCommit: (result: SwipeResult) => void,
  testID: string,
  rowKey?: string,
): RowSwipe => {
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const activeKeyRef = useRef(rowKey);
  activeKeyRef.current = rowKey;
  const instant = useSharedValue(reducedMotion);
  const offset = useSharedValue(0);
  const startX = useSharedValue(0);
  const originX = useSharedValue(0);
  const originY = useSharedValue(0);
  const handed = useSharedValue(false);

  useEffect(() => {
    instant.set(reducedMotion);
  }, [instant, reducedMotion]);

  const decide = (end: SwipeEnd): void => {
    const stillSameRow = activeKeyRef.current === rowKey;
    if (end.canceled) {
      if (stillSameRow) {
        offset.set(moveTo(0, instant.get()));
      }
      return;
    }
    const result = swipeCommit(end);
    if (result === null) {
      if (stillSameRow) {
        offset.set(moveTo(0, instant.get()));
      }
      return;
    }
    if (result === 'done' && stillSameRow) {
      offset.set(slideOut(end.width, instant.get()));
    }
    onCommit(result);
  };

  const gesture = usePanGesture({
    manualActivation: true,
    testID,
    onTouchesDown: (event) => {
      'worklet';
      const origin = touchOriginOf(event);
      if (origin === null) {
        return;
      }
      originX.set(origin.x);
      originY.set(origin.y);
    },
    onTouchesMove: (event) => {
      'worklet';
      settleSwipeActivation(event, { x: originX.get(), y: originY.get() }, GestureStateManager);
    },
    onBegin: (event) => {
      'worklet';
      startX.set(event.x);
      handed.set(false);
    },
    onUpdate: (event) => {
      'worklet';
      offset.set(swipeOffsetOf(startX.get(), event.translationX));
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
      offset.set(moveTo(0, instant.get()));
    },
  });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  const reset = useCallback(() => {
    offset.set(moveTo(0, instant.get()));
  }, [offset, instant]);

  const snapZero = useCallback(() => {
    offset.set(0);
  }, [offset]);

  return { gesture, style, offset, reset, snapZero };
};
