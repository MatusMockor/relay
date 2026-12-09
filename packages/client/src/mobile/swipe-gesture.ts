export type SwipeResult = 'done' | 'remind';

const EDGE_PX = 24;
const LOCK_PX = 10;
const HORIZONTAL_RATIO = 1.5;
const MIN_COMMIT_PX = 96;
const COMMIT_RATIO = 0.3;

export type SwipeLock = 'swipe' | 'scroll' | null;

export const startsAtEdge = (startX: number): boolean => {
  'worklet';
  return startX < EDGE_PX;
};

export const isMostlyHorizontal = (dx: number, dy: number): boolean => {
  'worklet';
  return Math.abs(dx) > HORIZONTAL_RATIO * Math.abs(dy);
};

export const swipeLock = (dx: number, dy: number): SwipeLock => {
  'worklet';
  if (Math.abs(dx) <= LOCK_PX && Math.abs(dy) <= LOCK_PX) {
    return null;
  }
  return isMostlyHorizontal(dx, dy) ? 'swipe' : 'scroll';
};

export const swipeResult = (dx: number, width: number): SwipeResult | null => {
  if (Math.abs(dx) < Math.max(MIN_COMMIT_PX, COMMIT_RATIO * width)) {
    return null;
  }
  return dx > 0 ? 'done' : 'remind';
};
