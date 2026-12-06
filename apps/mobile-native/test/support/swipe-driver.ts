import type { ThreadId } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { State } from 'react-native-gesture-handler';
import {
  createGestureController,
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';
import { z } from 'zod';

export interface SwipeMove {
  readonly translationX: number;
  readonly translationY?: number;
  readonly startX?: number;
  readonly ending?: 'end' | 'cancel';
}

const ENDINGS = { end: State.END, cancel: State.CANCELLED } as const;

const AnimatedOffsetSchema = z.object({
  jestAnimatedStyle: z.object({
    value: z.object({ transform: z.tuple([z.object({ translateX: z.number() })]) }),
  }),
});

export const swipeTestIdOf = (threadId: ThreadId): string => `swipe-${threadId}`;

export const swipeRow = (threadId: ThreadId, move: SwipeMove): Promise<void> =>
  swipeGesture(swipeTestIdOf(threadId), move);

export const swipeGesture = async (
  testID: string,
  { translationX, translationY = 0, startX = 200, ending = 'end' }: SwipeMove,
): Promise<void> => {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(testID), [
      { state: State.BEGAN, x: startX, translationX: 0, translationY: 0 },
      {
        state: State.ACTIVE,
        x: startX,
        translationX: translationX / 2,
        translationY: translationY / 2,
      },
      { state: State.ACTIVE, x: startX + translationX, translationX, translationY },
      { state: ENDINGS[ending], x: startX + translationX, translationX, translationY },
    ]);
    await Promise.resolve();
  });
};

export interface HeldSwipe {
  readonly release: () => Promise<void>;
}

export const holdSwipe = async (
  threadId: ThreadId,
  { translationX, translationY = 0, startX = 200 }: SwipeMove,
): Promise<HeldSwipe> => {
  const drag = createGestureController(swipeTestIdOf(threadId));
  const moved = { x: startX + translationX, translationX, translationY };
  await act(async () => {
    drag.begin({ x: startX, translationX: 0, translationY: 0 });
    drag.activate({ x: startX, translationX: 0, translationY: 0 });
    drag.update(moved);
    await Promise.resolve();
  });
  return {
    release: () =>
      act(async () => {
        drag.end(moved);
        await Promise.resolve();
      }),
  };
};

export const offsetOf = (testID: string): number => {
  const row = screen.getByTestId(testID, { includeHiddenElements: true });
  return AnimatedOffsetSchema.parse(row.props).jestAnimatedStyle.value.transform[0].translateX;
};

export const rowOffsetOf = (threadId: ThreadId): number => offsetOf(`swipe-row-${threadId}`);

export const dismissSheet = async (title: string): Promise<void> => {
  await fireEvent(screen.getByRole('header', { name: title }), 'dismissed', {
    nativeEvent: { dismissCount: 1 },
  });
};
