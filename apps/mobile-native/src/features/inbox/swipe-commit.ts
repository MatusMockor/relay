import {
  isMostlyHorizontal,
  startsAtEdge,
  type SwipeResult,
  swipeResult,
} from '@relay/client/mobile';

export interface SwipeEnd {
  readonly startX: number;
  readonly translationX: number;
  readonly translationY: number;
  readonly width: number;
  readonly canceled: boolean;
}

export const swipeCommit = ({
  startX,
  translationX,
  translationY,
  width,
  canceled,
}: SwipeEnd): SwipeResult | null => {
  if (canceled || startsAtEdge(startX)) {
    return null;
  }
  if (!isMostlyHorizontal(translationX, translationY)) {
    return null;
  }
  return swipeResult(translationX, width);
};
