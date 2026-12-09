import { type GestureTouchEvent, PointerType, State } from 'react-native-gesture-handler';
import { settleSwipeActivation, swipeOffsetOf, type SwipeStateManager } from '../swipe-activation';

const ORIGIN = { x: 200, y: 300 };
const TAG = 7;

const EDGE_ORIGIN = { x: 5, y: 300 };

const touchAt = (
  dx: number,
  dy: number,
  state: GestureTouchEvent['state'] = State.BEGAN,
  origin = ORIGIN,
) =>
  ({
    handlerTag: TAG,
    numberOfTouches: 1,
    state,
    eventType: 2,
    allTouches: [{ id: 0, x: 0, y: 0, absoluteX: origin.x + dx, absoluteY: origin.y + dy }],
    changedTouches: [],
    pointerType: PointerType.TOUCH,
  }) satisfies GestureTouchEvent;

const recordingManager = (): { manager: SwipeStateManager; calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    manager: {
      activate: (tag) => calls.push(`activate ${String(tag)}`),
      fail: (tag) => calls.push(`fail ${String(tag)}`),
    },
  };
};

describe('settleSwipeActivation', () => {
  it('fails a diagonal start for the whole gesture even after the drag straightens', () => {
    const { manager, calls } = recordingManager();

    settleSwipeActivation(touchAt(11, 9), ORIGIN, manager);
    settleSwipeActivation(touchAt(30, 9, State.FAILED), ORIGIN, manager);

    expect(calls).toEqual([`fail ${String(TAG)}`]);
  });

  it('waits inside the lock distance and activates a horizontal drag', () => {
    const { manager, calls } = recordingManager();

    settleSwipeActivation(touchAt(9, 6), ORIGIN, manager);
    expect(calls).toEqual([]);

    settleSwipeActivation(touchAt(16, 9), ORIGIN, manager);
    expect(calls).toEqual([`activate ${String(TAG)}`]);
  });

  it('fails a vertical start so the list can scroll', () => {
    const { manager, calls } = recordingManager();

    settleSwipeActivation(touchAt(4, 11), ORIGIN, manager);

    expect(calls).toEqual([`fail ${String(TAG)}`]);
  });

  it('leaves an already active swipe alone', () => {
    const { manager, calls } = recordingManager();

    settleSwipeActivation(touchAt(4, 40, State.ACTIVE), ORIGIN, manager);

    expect(calls).toEqual([]);
  });

  it('claims a horizontal drag from the left edge so the row press never fires', () => {
    const { manager, calls } = recordingManager();

    settleSwipeActivation(touchAt(30, 2, State.BEGAN, EDGE_ORIGIN), EDGE_ORIGIN, manager);

    expect(calls).toEqual([`activate ${String(TAG)}`]);
  });
});

describe('swipeOffsetOf', () => {
  it('keeps the row still for a drag that starts inside the left edge', () => {
    expect(swipeOffsetOf(10, 300)).toBe(0);
    expect(swipeOffsetOf(23, 300)).toBe(0);
    expect(swipeOffsetOf(24, 300)).toBe(300);
    expect(swipeOffsetOf(25, 300)).toBe(300);
  });
});
