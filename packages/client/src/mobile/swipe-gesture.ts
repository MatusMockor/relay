export interface SwipeState {
  readonly phase: 'idle' | 'pending' | 'swiping' | 'scrolling';
  readonly dx: number;
}

export type SwipeResult = 'done' | 'remind';

export interface SwipeEnd {
  readonly state: SwipeState;
  readonly result: SwipeResult | null;
}

export const EDGE_PX = 24;
export const LOCK_PX = 10;
const HORIZONTAL_RATIO = 1.5;
const MIN_COMMIT_PX = 96;
const COMMIT_RATIO = 0.3;

const IDLE: SwipeState = { phase: 'idle', dx: 0 };

export type SwipeLock = 'swipe' | 'scroll' | null;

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

export const startSwipe = (x: number): SwipeState =>
  x < EDGE_PX ? IDLE : { phase: 'pending', dx: 0 };

export const moveSwipe = (state: SwipeState, dx: number, dy: number): SwipeState => {
  if (state.phase === 'swiping') {
    return { phase: 'swiping', dx };
  }
  if (state.phase !== 'pending') {
    return state;
  }
  const lock = swipeLock(dx, dy);
  if (lock === 'swipe') {
    return { phase: 'swiping', dx };
  }
  return lock === 'scroll' ? { phase: 'scrolling', dx: 0 } : state;
};

export const endSwipe = ({ phase, dx }: SwipeState, width: number): SwipeEnd => ({
  state: IDLE,
  result: phase === 'swiping' ? swipeResult(dx, width) : null,
});

export const cancelSwipe = (): SwipeState => IDLE;
