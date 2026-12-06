import type { SwipeResult } from '@relay/client/mobile';
import { act, render, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { offsetOf, swipeGesture } from '../../../../test/support/swipe-driver';
import { useRowSwipe } from '../use-row-swipe';

const JEST_WINDOW_WIDTH = 750;
const HOLD_CHECK_MS = 200;

const systemMotion = jest.requireActual<{ useReducedMotion: () => boolean }>(
  'react-native-reanimated/lib/module/hook/useReducedMotion',
);
const { ReducedMotionManager } = jest.requireActual<{
  ReducedMotionManager: { setEnabled: (enabled: boolean) => void };
}>('react-native-reanimated/lib/module/ReducedMotion');

function SwipeHarness({ onCommit }: { readonly onCommit: (result: SwipeResult) => void }) {
  const { gesture, style } = useRowSwipe(onCommit, 'swipe-harness');
  return (
    <GestureHandlerRootView>
      <GestureDetector gesture={gesture}>
        <Animated.View testID="swipe-row-harness" style={style} />
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

const pause = (ms: number): Promise<void> =>
  act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }),
  );

describe('row swipe with reduce motion', () => {
  beforeEach(() => {
    jest.spyOn(systemMotion, 'useReducedMotion').mockReturnValue(true);
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    ReducedMotionManager.setEnabled(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    ReducedMotionManager.setEnabled(false);
  });

  it('slides a done row out at once, holds it and brings it back', async () => {
    const committed: SwipeResult[] = [];
    await render(<SwipeHarness onCommit={(result) => committed.push(result)} />);

    await swipeGesture('swipe-harness', { translationX: 300 });

    expect(committed).toEqual(['done']);
    await waitFor(() => {
      expect(offsetOf('swipe-row-harness')).toBe(JEST_WINDOW_WIDTH);
    });
    await pause(HOLD_CHECK_MS);
    expect(offsetOf('swipe-row-harness')).toBe(JEST_WINDOW_WIDTH);
    await waitFor(() => {
      expect(offsetOf('swipe-row-harness')).toBe(0);
    });
  });

  it('returns a short swipe at once', async () => {
    const committed: SwipeResult[] = [];
    await render(<SwipeHarness onCommit={(result) => committed.push(result)} />);

    await swipeGesture('swipe-harness', { translationX: 60 });

    expect(committed).toEqual([]);
    await waitFor(() => {
      expect(offsetOf('swipe-row-harness')).toBe(0);
    });
  });
});
