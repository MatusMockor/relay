import {
  cancelSwipe,
  EDGE_PX,
  isMostlyHorizontal,
  LOCK_PX,
  moveSwipe,
  type SwipeState,
} from '../mail/swipe/swipe-gesture';

const BACK_PX = 96;

export const startEdge = (x: number): SwipeState =>
  x < EDGE_PX ? { phase: 'pending', dx: 0 } : cancelSwipe();

export const moveEdge = (state: SwipeState, dx: number, dy: number): SwipeState => {
  const next = moveSwipe(state, dx, dy);
  if (next.phase !== 'swiping') {
    return next;
  }
  const started = state.phase === 'swiping' || dx > 0;
  const turned = Math.abs(dy) > LOCK_PX && !isMostlyHorizontal(dx, dy);
  if (!started || turned) {
    return cancelSwipe();
  }
  return { phase: 'swiping', dx: Math.max(0, dx) };
};

export const goesBack = ({ phase, dx }: SwipeState): boolean =>
  phase === 'swiping' && dx >= BACK_PX;
