import { startsAtEdge, swipeLock } from '@relay/client/mobile';
import { type GestureTouchEvent, State } from 'react-native-gesture-handler';

export interface SwipeStateManager {
  readonly activate: (handlerTag: number) => void;
  readonly fail: (handlerTag: number) => void;
}

export interface TouchOrigin {
  readonly x: number;
  readonly y: number;
}

export const touchOriginOf = (event: GestureTouchEvent): TouchOrigin | null => {
  'worklet';
  const [touch] = event.allTouches;
  return touch === undefined ? null : { x: touch.absoluteX, y: touch.absoluteY };
};

export const swipeOffsetOf = (startX: number, translationX: number): number => {
  'worklet';
  return startsAtEdge(startX) ? 0 : translationX;
};

export const settleSwipeActivation = (
  event: GestureTouchEvent,
  origin: TouchOrigin,
  manager: SwipeStateManager,
): void => {
  'worklet';
  const current = touchOriginOf(event);
  if (event.state !== State.BEGAN || current === null) {
    return;
  }
  const lock = swipeLock(current.x - origin.x, current.y - origin.y);
  if (lock === 'swipe') {
    manager.activate(event.handlerTag);
    return;
  }
  if (lock === 'scroll') {
    manager.fail(event.handlerTag);
  }
};
