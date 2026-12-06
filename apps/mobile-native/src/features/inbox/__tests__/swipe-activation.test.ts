import { type GestureTouchEvent, PointerType, State } from 'react-native-gesture-handler';
import { settleSwipeActivation, type SwipeStateManager } from '../swipe-activation';

const ORIGIN = { x: 200, y: 300 };
const TAG = 7;

const touchAt = (dx: number, dy: number, state: GestureTouchEvent['state'] = State.BEGAN) =>
  ({
    handlerTag: TAG,
    numberOfTouches: 1,
    state,
    eventType: 2,
    allTouches: [{ id: 0, x: 0, y: 0, absoluteX: ORIGIN.x + dx, absoluteY: ORIGIN.y + dy }],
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
  it('waits on a diagonal start and activates once the drag is mostly horizontal', () => {
    const { manager, calls } = recordingManager();

    settleSwipeActivation(touchAt(11, 9), ORIGIN, manager);
    expect(calls).toEqual([]);

    settleSwipeActivation(touchAt(30, 9), ORIGIN, manager);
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
});
